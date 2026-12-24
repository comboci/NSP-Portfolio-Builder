import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19468' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=15000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 errors=[];natives=[];answers=[];approvedReload={'value':False}
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value});print('BROWSER DIALOG',natives[-1],flush=True)
  if d.type=='beforeunload' and approvedReload['value']:d.accept();return
  if not answers:d.dismiss();return
  reply=answers.pop(0)
  if reply is None:d.dismiss()
  else:d.accept(reply)
 p.on('dialog',onDialog)
 main=p.locator('main.pb-content')
 requests=[];writes=[];c.on('request',lambda r:requests.append(r.url));c.on('response',lambda r:writes.append({'url':r.url.replace(origin,''),'status':r.status,'method':r.request.method}) if r.request.method=='PUT' and '/api/v1/' in r.url else None)
 def nav(tab):
  button=root.locator(f'[role="menuitem"][data-menu-id$="-{tab}"]:visible')
  if not button.count():
   closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
   for _ in range(closed.count()):
    if closed.count():closed.first.click()
  button.press('Enter')
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def check(pred):
  end=time.monotonic()+14
  while time.monotonic()<end:
   x=workspace();found=pred(x)
   if found:return found
   p.wait_for_timeout(80)
  raise AssertionError((x.get('activePortfolioId'),[(k.get('name'),len(k.get('pages',[]))) for k in x.get('portfolios',[])]))
 def models():
  return {x['id']:x for x in workspace().get('portfolios',[])}
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   x=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   return next((p for w in [x]+[q['data'] for q in x.get('projectWorkspaces',[]) if q.get('data')] for pf in w.get('portfolios',[]) for p in pf['pages'] if p['id']==pid),None)
 def openPortfolio(index):
  nav('v76projects')
  expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
  buttons=main.get_by_role('button',name='Open',exact=True)
  if not buttons.count():main.locator('.pb-project-link').first.click()
  buttons.nth(index).press('Enter')
 def addText(value):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  tool.first.click()
  r=p.locator('[data-v13-canvas-host]:visible [data-v13-object-id].v13-editable:visible').first
  r.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused()
  e.fill(value);e.press('Control+Enter');expect(r).to_contain_text(value)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()

 nav('v76projects');openPortfolio(0)
 main.get_by_role('button',name='Add page',exact=True).first.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible');art=canvas.locator('article[data-v13-page-id]:visible').first
 pid=art.get_attribute('data-v13-page-id');addText('QA original text before network failure')
 before=dbhash();model=page_at(pid);
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:priorRevision=q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]
 assert model['visualObjects'][0]['text']=='QA original text before network failure'
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang','fa')
 routeFailures=[]
 def abort_write(r):
  if r.request.method=='PUT' and '/api/v1/pages' in r.request.url:
   reply=r.fetch();assert reply.status==200;routeFailures.append({'route':r.request.url.replace(origin,''),'committedHTTP':reply.status,'body':reply.json()});r.abort('internetdisconnected')
  else:r.continue_()
 p.route('**/api/v1/pages',abort_write)
 o=canvas.locator('[data-v13-object-id].v13-editable:visible').first;o.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible');expect(e).to_be_focused()
 e.fill('QA unsaved network text تغییر آزمایشی');e.press('Control+Enter')
 status=p.locator('[data-pb-storage-state]')
 expect(status).to_have_attribute('data-pb-storage-state','recovery',timeout=20000)
 assert routeFailures and dbhash()!=before and page_at(pid)['visualObjects'][0]['text']=='QA unsaved network text تغییر آزمایشی'
 committed=page_at(pid);committedHash=dbhash()
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]==priorRevision+1
 expect(o).to_contain_text('QA unsaved network text')
 p.screenshot(path=str(out/'en-disconnected-save.png'));print('INTERRUPTED',status.inner_text(),routeFailures,flush=True)
 p.unroute('**/api/v1/pages',abort_write)
 alert=p.locator('.ant-modal:visible')
 if alert.count():
  print('ALERT',alert.inner_text(),flush=True)
  alert.get_by_role('button').last.click()
 recover=p.locator('[data-v107-recover]:visible')
 print('RECOVERY COUNT',recover.count(),flush=True)
 if not recover.count():
  print('VISIBLE BUTTONS',p.get_by_role('button').all_text_contents()[:100],flush=True)
 expect(recover).to_be_visible(timeout=10000)
 dlg=p.locator('.ant-modal:visible')
 frozenRecovery=dbhash();recover.click();expect(dlg).to_be_visible();print('CANCEL FIRST',dlg.inner_text(),flush=True);dlg.get_by_role('button',name='انصراف',exact=True).click();expect(dlg).not_to_be_visible();assert dbhash()==frozenRecovery;expect(status).to_have_attribute('data-pb-storage-state','recovery')
 recover.click();expect(dlg).to_be_visible();print('CONFIRM1',dlg.inner_text(),flush=True)
 with p.expect_download(timeout=20000) as di:dlg.get_by_role('button',name='تأیید',exact=True).click()
 local=out/'unsaved-recovery-draft.json';di.value.save_as(str(local));draft=json.loads(local.read_text());assert 'QA unsaved network text' in json.dumps(draft,ensure_ascii=False)
 expect(dlg).to_be_visible();print('CANCEL SECOND',dlg.inner_text(),flush=True);dlg.get_by_role('button',name='انصراف',exact=True).click();expect(dlg).not_to_be_visible();assert dbhash()==frozenRecovery;expect(status).to_have_attribute('data-pb-storage-state','recovery')
 recover.click();expect(dlg).to_be_visible()
 with p.expect_download(timeout=20000) as di:dlg.get_by_role('button',name='تأیید',exact=True).click()
 di.value.save_as(str(local));assert 'QA unsaved network text' in json.dumps(json.loads(local.read_text()),ensure_ascii=False)
 expect(dlg).to_be_visible();print('CONFIRM2',dlg.inner_text(),flush=True)
 p.screenshot(path=str(out/'en-recovery-confirm.png'));approvedReload['value']=True;dlg.get_by_role('button',name='تأیید',exact=True).click()
 expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=20000);expect(status).to_have_attribute('data-pb-storage-state','saved',timeout=20000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 if not p.locator('[data-v13-canvas-host] article:visible').count():openPortfolio(0)
 else:print('RECOVERED ACTIVE DESIGNER',flush=True)
 p.screenshot(path=str(out/'en-reopened.png'))
 expect(p.locator('[data-v13-canvas-host]:visible [data-v13-object-id]:visible').first).to_contain_text('QA unsaved network text')
 assert page_at(pid)==committed
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]==priorRevision+1
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 rows=[dict(case='save-committed-response-lost',serverCommitObserved=True,revisionExactlyOne=True,unsavedTextPreserved=True,recoveryRequired=True,locale='fa',cancelFirstExact=True,cancelSecondExact=True,exportedDraftHash=hashlib.sha256(local.read_bytes()).hexdigest(),reopenCommittedExact=True,aborted=routeFailures)]
 (out/'save-interrupt-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=natives,writes=writes),ensure_ascii=False,indent=2))
 print('SAVE INTERRUPT',rows,errors,natives,flush=True)
