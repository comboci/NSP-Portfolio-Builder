import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19284' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 browser=os.environ['PB_BROWSER'];assert browser in ['firefox','webkit'];b=getattr(pw,browser).launch(headless=True,timeout=30000)
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V772',exact=True).first).to_be_visible(timeout=15000)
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



 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('lang','en')
 slots=p.locator('.v287-page-slot:visible')
 for _ in range(2):
  count=slots.count()
  p.get_by_role('button',name='Add page',exact=True).first.click()
  expect(slots).to_have_count(count+1)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
 ids=[slots.nth(i).get_attribute('data-v287-page') for i in range(3)]
 assert len(set(ids))==3
 before={pid:page_at(pid) for pid in ids};prot=page_at(pageA);records=[]
 active=lambda:p.locator('.v287-page-slot[data-v287-active=true]:visible').get_attribute('data-v287-page')
 for lang in ['en','fa']:
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  current=active();target=next(i for i in ids if i!=current)
  scroll=p.locator('.v13-canvas-scroll.v287-continuous:visible')
  rect=scroll.bounding_box();assert rect
  old=scroll.evaluate('e=>e.scrollTop')
  # Scroll without activating any passive page. Wheel is a real browser action.
  p.mouse.move(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
  p.mouse.wheel(0,-2000 if old>10 else 2000)
  end=time.monotonic()+5
  while scroll.evaluate('e=>e.scrollTop')==old and time.monotonic()<end:p.wait_for_timeout(50)
  assert scroll.evaluate('e=>e.scrollTop')!=old
  assert active()==current and all(page_at(i)==v for i,v in before.items())
  records.append({'locale':lang,'action':'wheel','old':old,'new':scroll.evaluate('e=>e.scrollTop'),'activeUnchanged':True})
  passive=p.locator(f'.v287-page-slot[data-v287-page="{target}"][data-v287-active=false]:visible')
  passive.scroll_into_view_if_needed();assert active()==current
  passive.click()
  expect(p.locator(f'.v287-page-slot[data-v287-page="{target}"]')).to_have_attribute('data-v287-active','true',timeout=10000)
  assert all(page_at(i)==v for i,v in before.items()) and page_at(pageA)==prot
  records.append({'locale':lang,'action':'passive-click','target':target,'dataExact':True})
  nextid=next(i for i in ids if i!=target)
  pass2=p.locator(f'.v287-page-slot[data-v287-page="{nextid}"][data-v287-active=false]:visible')
  pass2.scroll_into_view_if_needed()
  pass2.press('Enter')
  expect(p.locator(f'.v287-page-slot[data-v287-page="{nextid}"]')).to_have_attribute('data-v287-active','true',timeout=10000)
  assert all(page_at(i)==v for i,v in before.items()) and page_at(pageA)==prot
  records.append({'locale':lang,'action':'passive-enter','target':nextid,'dataExact':True})
  p.screenshot(path=str(out/f'{browser}-continuous-{lang}.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/f'{browser}-continuous-proof.json').write_text(json.dumps({'version':'V772','browser':browser,'records':records,'protectedExact':True,'pageErrors':errors,'nativeDialogs':natives},indent=2))
 print('PASS V772 CONTINUOUS CANVAS REGRESSION',flush=True);b.close()
