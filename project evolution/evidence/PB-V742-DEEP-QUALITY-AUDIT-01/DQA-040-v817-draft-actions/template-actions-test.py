import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19478' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V817',exact=True).first).to_be_visible(timeout=15000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 errors=[];natives=[];answers=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value})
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
 nav('v76projects')
 openPortfolio(0)
 addPage=main.get_by_role('button',name='Add page',exact=True).first
 addPage.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible')
 art=canvas.locator('article[data-v13-page-id]:visible').first
 pageA=art.get_attribute('data-v13-page-id')
 first=check(lambda w: next((x for x in w['portfolios'] if any(a['id']==pageA for a in x['pages'])),None))
 addText('QA Protected unrelated متن پورتفولیو دیگر')
 nav('v76projects')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 projectHeading=main.get_by_role('heading',name='Projects and portfolios',exact=True)
 expect(leave.or_(projectHeading).first).to_be_visible(timeout=15000)
 if leave.is_visible():
  print('HARNESS observed real Save page changes dialog',flush=True)
  leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(projectHeading).to_be_visible(timeout=30000)
 protected=page_at(pageA)
 assert protected['visualObjects'][0]['text']=='QA Protected unrelated متن پورتفولیو دیگر'
 originalWorkspace=workspace()['activeWorkspaceId']
 newProject='QA Timeline workspace فضای جدا'
 main.get_by_role('button',name=re.compile('Add project',re.I)).click()
 dlg=p.get_by_role('dialog').last
 dlg.get_by_role('textbox',name='New project name:',exact=True).fill(newProject)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 wid=check(lambda w:w.get('activeWorkspaceId') if w.get('activeWorkspaceName')==newProject else None)
 assert wid!=originalWorkspace
 targetRow=main.locator(f'tr[data-row-key="{wid}"]')
 targetRow.get_by_role('button',name='+ Portfolio',exact=True).click()
 dlg=p.get_by_role('dialog').last;pf='QA Timeline portfolio شاخه'
 dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill(pf)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 targetPF=check(lambda w:next((x for x in w['portfolios'] if x['name']==pf),None))
 card=main.get_by_text(pf,exact=True).locator("xpath=ancestor::div[contains(@class,'v223-pf-item')][1]")
 card.get_by_role('button',name='Open',exact=True).press('Enter')
 addPage.press('Enter')
 pageB=art.get_attribute('data-v13-page-id')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 protectedLive=page_at(pageA);records=[]
 def toolbox():
  p.keyboard.press('Escape');p.mouse.move(1100,550)
  fly=p.locator('[data-v16-panel].v16-is-flyout[aria-hidden=false]:visible')
  if fly.count():
   control=fly.locator('[data-v16-close]:visible');
   if control.count():control.first.press('Enter')
  panel=p.locator('[data-v16-panel=toolbox]:visible')
  opener=p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first
  if opener.is_visible():opener.press('Enter')
  elif not panel.is_visible():raise AssertionError('Toolbox opener not visible')
  expect(panel).to_be_visible()
  pin=panel.locator('[data-v16-pin]:visible')
  if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
  for details in panel.locator('details:not([open]):visible').all():details.locator('summary').click()
  return panel
 def saved():
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
  assert page_at(pageA)==protectedLive
 rows=[];host=p.locator('[data-pb-runtime-host]');baseline=page_at(pageB);defs=workspace().get('templates',[])
 if host.get_attribute('lang')!='en':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang','en')
 route=root.get_by_role('menuitem',name='Template designer',exact=True);expect(route).to_be_visible();route.press('Enter')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.is_visible():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 # Create the missing synthetic template via the actual group menu.
 group=p.get_by_role('button',name='Cover',exact=True).locator('xpath=..')
 print('GROUP DOM',group.evaluate('(e)=>e.outerHTML.slice(0,6000)'),flush=True)
 group.locator('[data-pb-template-menu-trigger],summary').first.click()
 create=p.get_by_role('menuitem',name='＋ New template',exact=True)
 expect(create).to_be_visible();answers.append('QA template fixture');create.click()
 dialog=p.get_by_role('dialog').last
 if dialog.is_visible():
  box=dialog.get_by_role('textbox').first;box.fill('QA template fixture');dialog.get_by_role('button',name='Confirm',exact=True).click();answers.clear()
 editor=p.locator('[data-v13-editor]:visible');item=p.locator('[data-v137-action=open-template]:visible').first
 expect(editor.or_(item).first).to_be_visible(timeout=20000)
 if not editor.is_visible():item.click()
 expect(editor).to_be_visible(timeout=20000)
 expect(p.get_by_role('textbox',name='Template name',exact=True)).to_have_value('QA template fixture')
 defs=workspace().get('templates',[])
 templateId=next(x['id'] for x in defs if x['name']=='QA template fixture');inserted=[]
 for locale in ('en','fa'):
  if host.get_attribute('lang')!=locale:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',locale)
  pane=toolbox()
  for kind in ('text','image'):
   tool=pane.locator(f'[data-v13-action=add-once][data-v13-type={kind}]:visible');expect(tool).to_be_enabled()
   objects=p.locator('[data-v13-canvas-host]:visible [data-v13-object-id].v13-editable:visible');before={a.get_attribute('data-v13-object-id') for a in objects.all()};tool.click();expect(objects).to_have_count(len(before)+1)
   after={a.get_attribute('data-v13-object-id') for a in objects.all()};new=after-before;assert len(new)==1;inserted.append(dict(locale=locale,type=kind,id=next(iter(new))))
  p.screenshot(path=str(out/f'{locale}-template-once.png'))
  assert page_at(pageB)==baseline and page_at(pageA)==protectedLive
 if host.get_attribute('lang')!='en':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang','en')
 p.get_by_role('button',name='Save',exact=True).click()
 persisted=check(lambda w: next((x for x in w.get('templates',[]) if x['id']==templateId and len(x.get('objects',[]))==4),None))
 assert all(o.get('once') is True for o in persisted['objects']),persisted
 assert {o['id'] for o in persisted['objects']}=={r['id'] for r in inserted},persisted
 saved();assert page_at(pageB)==baseline and page_at(pageA)==protectedLive
 p.get_by_role('button',name='Save and return',exact=True).click();expect(main.get_by_role('heading',name='Template designer',exact=True)).to_be_visible(timeout=20000)
 p.locator('[data-v137-action=open-template]:visible').first.click();expect(p.locator('[data-v13-editor]:visible')).to_be_visible(timeout=20000)
 expect(p.locator('[data-v13-canvas-host]:visible [data-v13-object-id].v13-editable:visible')).to_have_count(4)
 assert next(x for x in workspace().get('templates',[]) if x['id']==templateId)['objects']==persisted['objects'];assert page_at(pageB)==baseline and page_at(pageA)==protectedLive
 p.screenshot(path=str(out/'reopen-template.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'template-actions-proof.json').write_text(json.dumps(dict(version='V817',rows=inserted,templateId=templateId,oncePersisted=True,reopenExact=True,protectedOtherPage=True,pageErrors=errors,nativeDialogs=natives,sqliteIntegrity='ok'),ensure_ascii=False,indent=2));b.close()
