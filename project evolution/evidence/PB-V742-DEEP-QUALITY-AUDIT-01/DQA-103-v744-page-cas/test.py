import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19212' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def sql_digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def revision():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('select Revision from PB_Workspace').fetchone()[0]
def page(pid):
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  row=q.execute('select PagePayload from PB_Page where Id=?',(pid,)).fetchone()
  assert row and row[0];return json.loads(row[0])
def route_projects(p):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.get_by_text('V744',exact=True).first).to_be_visible(timeout=15000)
 closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
def edit(p,oid,value):
 obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
 p.bring_to_front();obj.dblclick(position={'x':170,'y':15});e=p.locator('textarea[data-v18-inline-editor]:visible');expect(e).to_be_focused();e.fill(value);e.press('Control+Enter')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 errors=[];natives=[]
 def browser():
  c=b.new_context(viewport={'width':1366,'height':768})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.on('pageerror',lambda e:errors.append(str(e)))
  def dialog(d):
   natives.append(d.type)
   if d.type=='beforeunload':d.accept()
   else:d.dismiss()
  p.on('dialog',dialog);p.goto(origin+'/');route_projects(p)
  return c,p
 c,p=browser();p.get_by_role('button',name='Add page',exact=True).first.click()
 art=p.locator('[data-v13-canvas-host] article:visible').first;pid=art.get_attribute('data-v13-page-id')
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.press('Enter');sel=art.locator('[data-v13-object-id].v13-is-selected').first;expect(sel).to_be_visible();oid=sel.get_attribute('data-v13-object-id')
 edit(p,oid,'QA baseline text');expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 assert next(x for x in page(pid)['visualObjects'] if x['id']==oid)['text']=='QA baseline text'
 c2,q=browser()
 expect(q.locator('[data-v13-canvas-host] article:visible').first).to_have_attribute('data-v13-page-id',pid)
 expect(q.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first).to_contain_text('QA baseline text')
 q.keyboard.press('Alt+Shift+L');expect(q.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 before=revision()
 with p.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/pages')) as good:edit(p,oid,'QA saved first متن اول')
 assert good.value.status==200;expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 saved=page(pid);frozen=sql_digest();assert revision()==before+1
 obj=q.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
 q.bring_to_front();obj.click(position={'x':170,'y':15});control=q.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first;control.press('Enter')
 panel=q.locator('[data-v16-panel=properties]:visible');expect(panel).to_be_visible()
 pin=panel.locator('[data-v16-pin]:visible')
 if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
 panel.get_by_role('tab',name='عمومی',exact=True).press('Enter')
 raw=panel.locator('input[data-v13-property=name]');field=raw if raw.is_visible() else panel.locator('[data-v13-property=name] + .pb-ant-island').get_by_role('textbox')
 expect(field).to_be_visible();field.fill('QA stale name')
 with q.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/pages')) as bad:field.press('Tab')
 assert bad.value.status==409;expect(q.locator('[data-pb-storage-state=recovery]')).to_be_visible(timeout=15000)
 assert page(pid)==saved and sql_digest()==frozen
 alerts=q.locator('[role=alert],.ant-notification-notice,.ant-message-notice').all_inner_texts()
 print('CONCURRENT PAGE ALERTS',alerts,flush=True)
 assert any('WRITE_CONFLICT' in x for x in alerts)
 q.screenshot(path=str(out/'fa-page-conflict.png'))
 q.reload();expect(q.locator('[data-pb-storage-state=saved]')).to_be_visible()
 # Re-open same page through current visible route; switch language only after confirming retained locale.
 if q.locator('[data-v13-canvas-host] article:visible').count()==0:
  if q.locator('[data-pb-runtime-host]').get_attribute('dir')=='rtl':q.keyboard.press('Alt+Shift+L')
  route_projects(q)
 expect(q.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first).to_contain_text('QA saved first متن اول')
 assert sql_digest()==frozen and page(pid)==saved and not errors and all(x=='beforeunload' for x in natives)
 q.screenshot(path=str(out/'reloaded-page.png'))
 proof={'task':'DQA-103 page scoped CAS','version':'V744','sourceSha':'a1fc71701521ab7d338f9ab3e33c5ed0c01eb015','api':[good.value.status,bad.value.status],'originalRevision':before,'finalRevision':revision(),'samePageId':True,'exactSqliteAfterRejectedStaleWrite':True,'assertedPersistedText':'QA saved first متن اول','alerts':alerts,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa103-page-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));print(json.dumps(proof,ensure_ascii=False));b.close()
