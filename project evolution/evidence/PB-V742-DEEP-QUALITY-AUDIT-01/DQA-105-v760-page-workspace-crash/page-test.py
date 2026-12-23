import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19222' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=15000)
 closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
def edit(p,oid,value):
 obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
 p.bring_to_front();p.mouse.move(1050,850);p.wait_for_timeout(650);obj.dblclick(position={'x':170,'y':15});e=p.locator('textarea[data-v18-inline-editor]:visible');expect(e).to_be_focused();e.fill(value);e.press('Control+Enter')
with sync_playwright() as pw:
 errors=[];natives=[]
 def launch():
  b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking']);c=b.new_context(viewport={'width':1920,'height':1080})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()));p.goto(origin+'/');route_projects(p)
  return b,c,p
 def wait(p,pred):
  deadline=time.monotonic()+15
  while time.monotonic()<deadline:
   if pred():return
   p.wait_for_timeout(80)
  raise AssertionError('condition timeout')
 b,c,p=launch();p.get_by_role('button',name='Add page',exact=True).first.click();art=p.locator('[data-v13-canvas-host] article:visible').first;pid=art.get_attribute('data-v13-page-id')
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.press('Enter');sel=art.locator('[data-v13-object-id].v13-is-selected').first;expect(sel).to_be_visible();oid=sel.get_attribute('data-v13-object-id');edit(p,oid,'QA V760 initial saved متن');expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible();assert next(x for x in page(pid)['visualObjects'] if x['id']==oid)['text']=='QA V760 initial saved متن';b.close()
 rows=[]
 for locale,scenario in [(l,f) for l in ['en','fa'] for f in ['before_dispatch','after_real_commit']]:
  b,c,p=launch();want='ltr' if locale=='en' else 'rtl'
  if p.locator('[data-pb-runtime-host]').get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
  expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir',want);expect(p.locator(f'[data-v13-canvas-host] article[data-v13-page-id="{pid}"]:visible')).to_be_visible()
  before=revision();frozen=sql_digest();original=page(pid);calls=[];pending=[];value='QA '+locale+' '+scenario+' متن'
  def intercept(r):
   if r.request.method!='PUT':r.fallback();return
   if scenario=='after_real_commit':
    response=r.fetch();calls.append({'upstream_status':response.status,'receipt':response.json()})
   else:calls.append({'upstream_status':None,'receipt':None})
   pending.append(r)
  p.route('**/api/v1/pages',intercept);edit(p,oid,value);wait(p,lambda:len(calls)>0)
  expect(p.locator('[data-pb-storage-state=saving]')).to_be_visible(timeout=5000);assert len(calls)==1
  p.screenshot(path=str(out/f'{locale}-{scenario}-pending.png'));committed=sql_digest();after=revision();saved=page(pid)
  if scenario=='before_dispatch':assert committed==frozen and saved==original and after==before
  else:
   assert calls[0]['upstream_status']==200 and calls[0]['receipt']['revision']==before+1 and after==before+1
   assert next(o for o in saved['visualObjects'] if o['id']==oid)['text']==value
  b.close();assert sql_digest()==committed and revision()==after and page(pid)==saved
  b,c,p=launch();expect(p.locator(f'[data-v13-canvas-host] article[data-v13-page-id="{pid}"]:visible')).to_be_visible();assert sql_digest()==committed and revision()==after and page(pid)==saved
  p.screenshot(path=str(out/f'{locale}-{scenario}-reopened.png'));rows.append({'locale':locale,'scenario':scenario,'beforeRevision':before,'afterRevision':after,'calls':calls,'abruptBrowserClose':True,'sqliteExactAfterReopen':True});print('PASS',locale,scenario,flush=True);b.close()
 assert not errors and all(x=='beforeunload' for x in natives)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'dqa105-page-proof.json').write_text(json.dumps({'task':'DQA-105 page save crash scope','version':'V760','sourceSha':'00144fda545f8e3c30332b0e9cccebc9cdd3b795','rows':rows,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS PAGE SAVE CRASH RECOVERY',flush=True)
