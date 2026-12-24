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
 c=b.new_context(viewport={'width':1600,'height':900})
 # Synthetic Office-like host, using exact compiled production module and real isolated API.
 html='''<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8"><style>body{margin:0;background:#eee}#portfolio-root{width:1100px;margin:12px 0 0 20px;outline:1px solid #999}#host-action{position:fixed;right:12px;bottom:12px;z-index:1;padding:12px}#host-action:focus-visible{outline:3px solid #ff7100}</style></head><body><button id="host-action">Host action</button><div id="portfolio-root"></div><script type="module">import {mountPortfolio} from '/qa-module.js';window.hostClicks=0;document.querySelector('#host-action').onclick=()=>window.hostClicks++;const session=await(await fetch('/api/v1/session')).json();window.qaHandle=mountPortfolio(document.querySelector('#portfolio-root'),{baseUrl:location.origin+'/',databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>session.role==='manager'},standalone:false});</script></body></html>'''

 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 c.route(origin+'/qa-host',lambda r:r.fulfill(status=200,content_type='text/html',body=html))
 c.route(origin+'/qa-module.js',lambda r:r.fulfill(status=200,content_type='application/javascript',path=str(out/'qa-host-module.js')))
 p=c.new_page();p.set_default_timeout(30000)
 p.on('pageerror',lambda e:print('STARTUP PAGE ERROR',e,flush=True))
 p.on('console',lambda e:print('STARTUP CONSOLE',e.type,e.text[:500],flush=True) if e.type=='error' else None)
 p.on('requestfailed',lambda r:print('STARTUP REQUEST FAILED',r.url,r.failure,flush=True))
 p.on('response',lambda r:print('STARTUP RESPONSE',r.status,r.url,flush=True) if r.status>=400 else None)
 p.goto(origin+'/qa-host')
 try:expect(p.locator('[data-pb-runtime-host]')).to_be_visible(timeout=15000)
 except AssertionError:
  p.screenshot(path=str(out/'startup-failure.png'));raise
 print('EMBEDDED HOST MOUNTED',p.locator('[data-pb-runtime-host]').count(),flush=True)
 expect(p.get_by_text('V817',exact=True).first).to_be_visible(timeout=15000)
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




 results=[];baseline=page_at(pageB)
 def trayControls():
  return p.locator('[data-nsp-tray]:visible [data-nsp-control]:visible')
 for kind in ['hotels','logo','systems']:
  pane=toolbox();before=trayControls().count()
  button=pane.locator(f'[data-nsp-add-control="{kind}"]:visible');expect(button).to_have_count(1);button.press('Enter')
  expect(trayControls()).to_have_count(before+1);saved()
 assert trayControls().count()==3
 saved();pageBaseline=page_at(pageB);afterControls=dbhash()
 ids=[x.get_attribute('data-nsp-control') for x in trayControls().all()];assert len(set(ids))==3
 for locale in ['en','fa']:
  if host.get_attribute('lang')!=locale:
   # Host-owned focus deliberately does not route module keyboard shortcuts.
   # Explicitly focus the module-owned Language control before switching.
   p.locator('.pb-header').get_by_role('button',name=re.compile(r'Language|زبان')).focus()
   p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',locale)
  for width in [768,766]:
   p.locator('#portfolio-root').evaluate('(e,w)=>{e.style.width=w+"px"}',width)
   expect(host).to_have_attribute('lang',locale)
   tray=p.locator('[data-nsp-tray]:visible');expect(tray).to_be_visible()
   trayPin=tray.locator('[data-tray-pin]')
   if trayPin.get_attribute('aria-pressed')!='true':trayPin.press('Enter')
   tray.locator('[data-nsp-tray-resize]').press('End')
   expect(tray.locator('[data-nsp-control]:visible')).to_have_count(3)
   trigger=p.locator('.pb-mobile-trigger')
   if width==766:
    expect(trigger).to_be_visible();trigger.click()
    drawer=p.locator('.pb-navigation-drawer:visible');expect(drawer).to_be_visible()
    p.keyboard.press('Escape');expect(drawer).not_to_be_visible();expect(trigger).to_be_focused()
   else:
    expect(trigger).not_to_be_visible()
    expect(p.locator('.pb-sidebar')).to_be_visible()
   geometry=tray.evaluate("e=>{const a=e.getBoundingClientRect(),c=e.closest('.pb-imperative').getBoundingClientRect();return {tray:{x:a.x,y:a.y,w:a.width,h:a.height,right:a.right,bottom:a.bottom},editor:{x:c.x,y:c.y,w:c.width,h:c.height,right:c.right,bottom:c.bottom}}}")
   assert geometry['tray']['x']>=geometry['editor']['x']-2 and geometry['tray']['right']<=geometry['editor']['right']+2 and geometry['tray']['bottom']<=geometry['editor']['bottom']+2,geometry
   h=p.locator('#host-action');before=p.evaluate('window.hostClicks')
   rect=h.evaluate("e=>{const r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x,y:r.y,hit:hit?.id,tag:hit?.tagName}}")
   p.screenshot(path=str(out/f'{locale}-{width}-before-host-click.png'))
   h.click(timeout=3000);assert p.evaluate('window.hostClicks')==before+1,(locale,width,rect)
   p.keyboard.press('Tab');p.keyboard.press('Shift+Tab');expect(h).to_be_focused();assert h.evaluate('e=>e.matches(":focus-visible")')
   p.keyboard.press('Enter');assert p.evaluate('window.hostClicks')==before+2
   expect(h).to_be_focused()
   saved();assert page_at(pageB)==pageBaseline and page_at(pageA)==protectedLive
   assert dbhash()==afterControls
   results.append(dict(locale=locale,width=width,viewport=p.viewport_size,hostHit=rect,geometry=geometry,clicks=2,drawerFocusRestored=width==766,sqliteUnchanged=True))
   p.screenshot(path=str(out/f'{locale}-{width}-after-host-click.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'embedded-tray.json').write_text(json.dumps(dict(records=results,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
 print('EMBEDDED TRAY',len(results),'PASS')
