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
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking']);c=b.new_context(viewport={'width':1920,'height':1080})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort());p=c.new_page();p.set_default_timeout(12000);errors=[];dialogs=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(dialogs.append(d.type),d.dismiss()));p.goto(origin+'/');route_projects(p)
 p.get_by_role('button',name='Add page',exact=True).first.click();art=p.locator('[data-v13-canvas-host] article:visible').first;pid=art.get_attribute('data-v13-page-id');tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.press('Enter');sel=art.locator('[data-v13-object-id].v13-is-selected').first;expect(sel).to_be_visible();oid=sel.get_attribute('data-v13-object-id');edit(p,oid,'QA V760 initial saved متن');expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible();rows=[]
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  frozen=sql_digest();before=revision();prior=page(pid);draft='QA unsent '+lang+' متن تازه';obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
  p.mouse.move(1050,850);p.wait_for_timeout(650);obj.dblclick(position={'x':170,'y':15});editor=p.locator('textarea[data-v18-inline-editor]:visible');expect(editor).to_be_focused();editor.fill(draft);assert sql_digest()==frozen
  count=len(dialogs)
  try:p.reload(wait_until='commit',timeout=4000)
  except Exception as exc:print('reload canceled by browser:',str(exc)[:240],flush=True)
  assert dialogs[count:]==['beforeunload'],dialogs
  expect(editor).to_have_value(draft);assert sql_digest()==frozen and page(pid)==prior and revision()==before;p.screenshot(path=str(out/f'{lang}-draft-kept.png'))
  editor.press('Control+Enter');expect(editor).not_to_be_visible();expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible();assert revision()==before+1 and next(o for o in page(pid)['visualObjects'] if o['id']==oid)['text']==draft
  after=sql_digest();p.screenshot(path=str(out/f'{lang}-draft-saved.png'));rows.append({'locale':lang,'nativeBeforeunload':True,'cancelKeptExactDraft':True,'cancelSQLiteExact':True,'saveExactlyOneRevision':True,'savedDigest':after});print('PASS',lang,flush=True)
 assert not errors and all(x=='beforeunload' for x in dialogs)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'draft-proof.json').write_text(json.dumps({'version':'V760','rows':rows,'sqliteIntegrity':'ok','nativeDialogs':dialogs,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS UNSENT DRAFT BEFOREUNLOAD',flush=True);b.close()
