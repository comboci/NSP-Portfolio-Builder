import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19336' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V778',exact=True).first).to_be_visible(timeout=15000)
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
 if leave.count():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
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
 baseText='QA early متن اولیه'
 addText(baseText)
 a=page_at(pageB);oj=a['visualObjects'][0]['id']
 def alter(text):
  x=art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')
  x.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused();e.fill(text);e.press('Control+Enter')
  expect(x).to_contain_text(text)
  return check(lambda w:page_at(pageB) if page_at(pageB)['visualObjects'][0].get('text')==text else None)



 protectedLive=page_at(pageA);before=page_at(pageB);records=[]


 host=p.locator('[data-pb-runtime-host]')
 pinPanel=p.locator('[data-v16-panel=properties]:visible')
 x=art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')
 if 'v13-is-selected' not in (x.get_attribute('class') or ''):x.click()
 if not pinPanel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
 expect(pinPanel).to_be_visible()
 pin=pinPanel.locator('[data-v16-pin]:visible')
 if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
 assert before['visualObjects'][0]['name']=='متن جدید' and before['visualObjects'][0]['pbGeneratedTextName']['id']==oj
 def namefield(lang):
  tab=pinPanel.get_by_role('tab',name='General' if lang=='en' else 'عمومی',exact=True)
  if tab.get_attribute('aria-selected')!='true':tab.press('Enter')
  expect(tab).to_have_attribute('aria-selected','true')
  field=pinPanel.locator('#object-prop-name + .pb-ant-island').get_by_role('textbox')
  expect(field).to_be_visible()
  return field
 records=[]
 for lang in ['en','fa','en']:
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  field=namefield(lang);expect(field).to_have_value('New text' if lang=='en' else 'متن جدید');field.focus();field.press('Tab');value=field.input_value();heading=pinPanel.locator('[data-v18-inspector-target]').inner_text()
  assert page_at(pageB)==before and page_at(pageA)==protectedLive
  records.append({'locale':lang,'value':value,'heading':heading,'rawName':before['visualObjects'][0]['name'],'marker':before['visualObjects'][0]['pbGeneratedTextName']})
  p.screenshot(path=str(out/f'name-after-{lang}.png'))
 # Explicit user rename to distinct then back to same Persian spelling: provenance must no longer exist.
 field=namefield('en');field.fill('QA authored نام شخصی');print('RENAME UI',field.input_value(),flush=True);expect(field).to_have_value('QA authored نام شخصی');field.press('Tab')
 a=check(lambda w:page_at(pageB) if page_at(pageB)['visualObjects'][0]['name']=='QA authored نام شخصی' else None)
 assert 'pbGeneratedTextName' not in a['visualObjects'][0]
 field=namefield('en');field.fill('متن جدید');expect(field).to_have_value('متن جدید');field.press('Tab')
 a=check(lambda w:page_at(pageB) if page_at(pageB)['visualObjects'][0]['name']=='متن جدید' else None)
 assert 'pbGeneratedTextName' not in a['visualObjects'][0]
 for lang in ['en','fa']:
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  field=namefield(lang);expect(field).to_have_value('متن جدید');assert page_at(pageB)==a and page_at(pageA)==protectedLive
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'object-name-proof.json').write_text(json.dumps({'version':'V778','records':records,'authoredExact':True,'protectedExact':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 print('PASS V778 GENERATED NAME',records,flush=True);b.close()
