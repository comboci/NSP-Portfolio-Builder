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
 p=c.new_page();p.set_default_timeout(30000);p.add_init_script('window.__qaPrintCalls=0; window.print=()=>{window.__qaPrintCalls++}');p.goto(origin+'/');expect(p.get_by_text('V817',exact=True).first).to_be_visible(timeout=15000)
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
   # The requested Projects route belongs to File, not unrelated menu groups.
   assert tab=='v76projects',tab
   group=root.locator('[role="menuitem"][data-menu-id$="-group-file"]:visible')
   expect(group).to_have_count(1)
   if group.get_attribute('aria-expanded')=='false':
    group.press('Enter')
   expect(button).to_be_visible()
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
 def insert(t,once=False):
  panel=toolbox();action='add-once' if once else 'add';button=panel.locator(f'[data-v13-action="{action}"][data-v13-type="{t}"]:visible')
  expect(button).to_have_count(1);expect(button).to_be_enabled()
  prior=page_at(pageB);ids={o['id'] for o in prior['visualObjects']}
  button.press('Enter')
  now=check(lambda w:page_at(pageB) if len(page_at(pageB)['visualObjects'])==len(ids)+1 else None)
  new=[o for o in now['visualObjects'] if o['id'] not in ids];assert len(new)==1 and new[0]['type']==t,(t,new)
  assert bool(new[0].get('once',False))==once,(t,new[0].get('once'))
  saved()
  return prior,now,new[0]



 host=p.locator('[data-pb-runtime-host]')
 if host.get_attribute('lang')!='en':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang','en')




 # Capture the actual checked print snapshot using Chromium's native PDF output.
 # Only the OS print-dialog boundary is intercepted, not the app rendering or preflight.
 import subprocess
 from PIL import ImageChops
 records=[]
 prior,m,new=insert('text')
 obj=canvas.locator(f'[data-v13-object-id="{new["id"]}"].v13-editable:visible')
 obj.dblclick(no_wait_after=True)
 edit=p.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused()
 edit.fill('V817 Mixed النص فارسی ۱۲۳ English 456');edit.press('Control+Enter')
 expect(obj).to_contain_text('English 456');saved()
 # The production tray must exist and be populated before checking its absence in print.
 tray=p.locator('[data-nsp-tray]:visible');expect(tray).to_be_visible()
 for kind in ['hotels','logo','systems']:
  pane=toolbox();before=tray.locator('[data-nsp-control]:visible').count()
  button=pane.locator(f'[data-nsp-add-control="{kind}"]:visible');expect(button).to_have_count(1);button.press('Enter')
  expect(tray.locator('[data-nsp-control]:visible')).to_have_count(before+1);saved()
 expect(tray.locator('[data-nsp-control]:visible')).to_have_count(3)
 pageBaseline=page_at(pageB);protectedBaseline=page_at(pageA)
 def changeLayout(mode):
  p.get_by_role('button',name=re.compile(r'^(Appearance|ظاهر)$')).click()
  dialog=p.locator('.pb-appearance-modal:visible');expect(dialog).to_be_visible()
  dialog.locator(f'input[type=radio][value="{mode}"]').check()
  dialog.get_by_role('button',name=re.compile(r'^(Close|بستن)$')).click()
  expect(dialog).not_to_be_visible()
  expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',mode)
 def export_pdf(label):
  prev=p.locator('[data-v222-print-preview]').first
  if not prev.is_visible():
   for summary in p.locator('details:visible').all():
    # Open only the ancestor disclosure for the actual preview control.
    if summary.locator('[data-v222-print-preview]').count():
     summary.locator(':scope>summary').click()
  expect(prev).to_be_visible();prev.click()
  dialog=p.locator('.pb-print-preview-dialog:visible');expect(dialog).to_be_visible()
  p.screenshot(path=str(out/f'{label}-preview.png'))
  calls=p.evaluate('window.__qaPrintCalls')
  button=dialog.get_by_role('button',name='Print / PDF' if host.get_attribute('lang')=='en' else 'چاپ / PDF',exact=True);expect(button).to_have_count(1);expect(button).to_be_enabled();button.press('Enter')
  # A real preflight warning may require an explicit user-equivalent continuation;
  # do not bypass fatal validation, and do not claim a native OS dialog was tested.
  deadline=time.monotonic()+30
  confirmed=False
  while time.monotonic()<deadline and p.evaluate('window.__qaPrintCalls')<=calls:
   warning=p.get_by_text(re.compile(r'Continue printing[?]|چاپ ادامه پیدا کند[؟]'))
   if not confirmed and warning.count() and warning.last.is_visible():
    warningDialog=p.locator('.ant-modal:visible').filter(has=warning.last)
    expect(warningDialog).to_have_count(1)
    p.screenshot(path=str(out/f'{label}-preflight-warning.png'))
    confirm=warningDialog.get_by_role('button',name='Confirm' if host.get_attribute('lang')=='en' else 'تأیید',exact=True)
    expect(confirm).to_have_count(1);confirm.press('Enter');confirmed=True
    print('Observed and confirmed preflight warning',label,flush=True)
   p.wait_for_timeout(100)
  if p.evaluate('window.__qaPrintCalls')<=calls:
   p.screenshot(path=str(out/f'{label}-print-blocked.png'))
   print('PRINT BLOCKED',p.locator('.ant-modal:visible').all_text_contents(),flush=True)
   raise AssertionError('Actual print callback did not start; investigate preflight')
  snap=p.locator('body > #v37-print-snapshot.pb-standalone-print');expect(snap).to_have_count(1)
  expect(snap.locator('[data-nsp-tray],[data-nsp-tray-menu],[data-nsp-tray-resize]')).to_have_count(0)
  p.emulate_media(media='print')
  expect(p.locator('[data-nsp-tray]:visible,[data-nsp-tray-menu]:visible,[data-nsp-tray-resize]:visible')).to_have_count(0)
  file=out/f'{label}.pdf';p.pdf(path=str(file),print_background=True,prefer_css_page_size=True)
  p.emulate_media(media='screen')
  if snap.count():p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  expect(snap).to_have_count(0)
  close=dialog.get_by_role('button',name=re.compile(r'^(Close|بستن)( ×)?$'))
  if close.count():close.last.click()
  expect(dialog).not_to_be_visible()
  saved();assert page_at(pageB)==pageBaseline and page_at(pageA)==protectedBaseline
  info=subprocess.check_output(['pdfinfo',str(file)],text=True)
  text=subprocess.check_output(['pdftotext',str(file),'-'],text=True)
  assert 'English 456' in text and 'V817 Mixed' in text,(label,text)
  subprocess.run(['pdftoppm','-png','-r','96',str(file),str(out/(label+'-page'))],check=True)
  pages=sorted(out.glob(label+'-page-*.png'));assert pages
  records.append(dict(label=label,pdfSha256=hashlib.sha256(file.read_bytes()).hexdigest(),pdfinfo=info,extracted=text,rasters=[q.name for q in pages]))
 for locale in ['en','fa']:
  if host.get_attribute('lang')!=locale:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',locale)
  for mode in ['side','top']:
   changeLayout(mode);export_pdf(locale+'-'+mode)
 reference=records[0]
 for q in records[1:]:
  assert len(q['rasters'])==len(reference['rasters'])
  for a,b in zip(reference['rasters'],q['rasters']):
   im=Image.open(out/a).convert('RGB');jm=Image.open(out/b).convert('RGB')
   assert im.size==jm.size and ImageChops.difference(im,jm).getbbox() is None,(a,b,im.size,jm.size)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'pdf-regression.json').write_text(json.dumps(dict(records=records,zeroPixelDifference=True,populatedTrayExcludedFromPrint=True,authoredLinkedLogos='NOT_RUN_IN_THIS_LANE',pageErrors=errors,nativeDialogs=natives,sqliteIntegrity='ok',nativePrintDialog='NOT_RUN'),ensure_ascii=False,indent=2))
 print('PDF REGRESSION',len(records),'PASS')
