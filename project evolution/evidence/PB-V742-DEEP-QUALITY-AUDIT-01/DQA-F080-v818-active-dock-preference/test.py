import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19578' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V818',exact=True).first).to_be_visible(timeout=15000)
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


 import random
 session=p.context.new_cdp_session(p)
 evidence=out/'standard-toolbox-sequences.jsonl'
 assert not evidence.exists(),'Use a new fixture directory for a new seed range'
 start=int(os.environ.get('PB_SEED_START','816000'));count=int(os.environ.get('PB_SEED_COUNT','100'));assert count>0
 total=0;begin=time.monotonic();metrics=[]
 browserSession=b.new_browser_cdp_session()
 def sample(seed):
  raw=session.send('Memory.getDOMCounters');heap=session.send('Runtime.getHeapUsage')
  processes=[]
  for info in browserSession.send('SystemInfo.getProcessInfo').get('processInfo',[]):
   pid=int(info['id'])
   try:
    status=Path(f'/proc/{pid}/status').read_text();rss=re.search(r'^VmRSS:\s+(\d+) kB',status,re.M)
    if rss:processes.append({'pid':pid,'type':info['type'],'rssKiB':int(rss.group(1))})
   except (FileNotFoundError,PermissionError):pass
  metrics.append(dict(seed=seed,documents=raw['documents'],nodes=raw['nodes'],listeners=raw['jsEventListeners'],heapRaw=heap,processes=processes,elapsedSeconds=round(time.monotonic()-begin,3),forcedGC=False))
 def same(m):
  saved();assert page_at(pageB)==m and page_at(pageA)==protectedLive and [a['id'] for a in m['visualObjects']]==[a['id'] for a in dict((x['id'],x) for x in m['visualObjects']).values()]
 def action(name,expected):
  p.mouse.move(1100,550);p.keyboard.press('Escape')
  u=p.locator(f'[data-v13-action={name}]:visible').first
  expect(u).to_be_enabled();u.press('Enter')
  check(lambda w:page_at(pageB) if page_at(pageB)==expected else None);same(expected)
 def langchange(expected):
  lang=host.get_attribute('lang');new='fa' if lang=='en' else 'en'
  p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',new);same(expected);return new
 baseline=page_at(pageB);records=[]
 ids=['toolbox','properties','layers','history','pages']
 def pref():return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles'))?.profiles?.page")
 def frame(k):return p.locator(f'[data-v16-panel={k}]')
 def openEdge(k):return p.locator(f'[data-v16-edge={k}]:visible').first
 def openTab(k):return p.locator(f'[data-v16-tab={k}]:visible').first
 def visible(k):return frame(k).get_attribute('aria-hidden')=='false'
 def canvasRect():
  x=p.locator('[data-v13-canvas-host]:visible').bounding_box();return [round(x[a],2) for a in ('x','y','width','height')]
 def equal(a,b):return all(abs(v-w)<=2 for v,w in zip(a,b))
 def unpin(k):
  if 'v16-is-pinned' in (frame(k).get_attribute('class') or ''):
   if openTab(k).is_visible():
    # A temporary flyout legitimately covers the pinned group; dismiss it before selecting a pinned tab.
    closeAllFlyouts();openTab(k).click()
   f=frame(k);expect(f).to_have_attribute('aria-hidden','false');f.locator('[data-v16-pin]:visible').first.click();expect(openEdge(k)).to_be_visible()
 def hover(k):
  expect(openEdge(k)).to_be_visible();openEdge(k).hover();expect(frame(k)).to_have_attribute('aria-hidden','false',timeout=8000)
 def mouseaway():
  p.mouse.move(700,20)
  print('LEAVE',p.evaluate("()=>({focused:document.hasFocus(),active:document.activeElement?.outerHTML.slice(0,200),point:document.elementFromPoint(700,20)?.outerHTML.slice(0,200)})"),flush=True)
  for k in ids:
   if openEdge(k).is_visible():expect(frame(k)).to_have_attribute('aria-hidden','true',timeout=8000)
 def sideOf(k):return frame(k).evaluate("e=>e.closest('[data-v218-side]').dataset.v218Side")
 def pin(k):
  if 'v16-is-pinned' not in (frame(k).get_attribute('class') or ''):
   hover(k);frame(k).locator('[data-v16-pin]:visible').first.click();expect(frame(k)).to_have_class(re.compile('v16-is-pinned'))
 def activate(k):
  if openTab(k).is_visible():
   closeAllFlyouts();openTab(k).click()
  expect(frame(k)).to_have_attribute('aria-hidden','false')
 def drag(k,side):
  activate(k);source=frame(k).locator(f'strong[data-v218-drag-pane={k}]:visible').first;expect(source).to_be_visible();r=source.bounding_box();x=r['x']+r['width']/2;y=r['y']+r['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+12,y,steps=4)
  zone=p.locator(f'[data-v218-drop-side={side}]:visible');expect(zone).to_be_visible(timeout=5000);z=zone.bounding_box();dx=z['x']+z['width']/2;dy=z['y']+z['height']/2
  p.mouse.move(dx,dy,steps=12);p.mouse.move(dx+1,dy);p.mouse.up()
  expect(frame(k)).to_have_attribute('aria-hidden','false');assert sideOf(k)==side,(k,side,sideOf(k));assert pref()['side'][k]==side and pref()['pinned'][k]
  same(baseline);records.append(dict(locale=host.get_attribute('lang'),state='drag',panel=k,side=side));print('DRAG',host.get_attribute('lang'),k,side,flush=True)
 def verifyGroup(side,count):
  members=[k for k in ids if sideOf(k)==side and 'v16-is-pinned' in (frame(k).get_attribute('class') or '')];assert len(members)==count,(side,count,members)
  if count==1:assert not openTab(members[0]).is_visible();return
  strip=p.locator(f'[data-v218-side={side}] .v16-dock-tabs:visible');expect(strip).to_be_visible();assert strip.locator('[role=tab]:visible').count()==count
  for k in members:
   activate(k);assert [v for v in members if visible(v)]==[k],(k,members)
   bar=strip.bounding_box();t=openTab(k).bounding_box();assert t['x']>=bar['x']-2 and t['x']+t['width']<=bar['x']+bar['width']+2,(k,bar,t)
   heading=frame(k).locator('.v16-tool-title:visible');expect(heading).to_have_count(1);expect(heading.locator('[data-v16-pin]:visible')).to_have_count(1)
   records.append(dict(locale=host.get_attribute('lang'),state='pinned-group',side=side,count=count,active=k));same(baseline)
  p.screenshot(path=str(out/f'{host.get_attribute("lang")}-{side}-{count}-group.png'));print('GROUP',host.get_attribute('lang'),side,count,flush=True)
 def show(k):
  # The designer's overflow contains the legacy Menus toggle in the live React surface.
  print('TOOLBAR',p.get_by_role('toolbar',name='Design tools').count(),p.locator('.v284-main>summary:visible').count(),flush=True)
  if p.locator('.v284-main>summary:visible').count():
   m=p.locator('.v284-main>summary:visible').first
   if m.locator('xpath=..').get_attribute('open') is None:m.click()
  else:
   buttons=p.locator('[role=toolbar]:visible button:visible').evaluate_all("els=>els.map(e=>({label:e.getAttribute('aria-label'),title:e.title,text:e.textContent.trim(),html:e.outerHTML.slice(0,350)}))");print('BUTTONS',buttons,flush=True)
   over=p.get_by_role('button',name=re.compile('^(More|Main menu|Designer menu|منوی اصلی|بیشتر)',re.I)).first;expect(over).to_be_visible();over.click()
  inner=p.locator('.v219-view>summary:visible').first
  if inner.is_visible():
   inner.hover()
   if inner.locator('xpath=..').get_attribute('open') is None:inner.press('Enter')
   print('MENUS',inner.locator('xpath=..').evaluate('(e)=>e.outerHTML.slice(0,3500)'),flush=True)
  t=p.locator(f'[data-v219-toggle-pane={k}]:visible').first
  if not t.is_visible():
   name={'toolbox':'Toolbox','properties':'Properties','layers':'Layers','history':'History','pages':'Pages'}[k] if host.get_attribute('lang')=='en' else {'toolbox':'جعبه‌ابزار','properties':'ویژگی‌ها','layers':'لایه‌ها','history':'تاریخچه','pages':'صفحات'}[k]
   t=p.get_by_role('menuitem',name=name,exact=True)
  expect(t).to_be_visible(timeout=5000);t.click();expect(frame(k)).to_have_attribute('aria-hidden','false');assert pref()['visible'][k]
  p.keyboard.press('Escape')
 def hide(k):
  if not pref()['visible'][k]:return
  activate(k);close=frame(k).locator(f'[data-v219-close={k}]:visible').first;expect(close).to_be_visible();close.click();expect(frame(k)).to_have_attribute('aria-hidden','true');assert not pref()['visible'][k];assert not openTab(k).is_visible() and not openEdge(k).is_visible()

 journal=out/'mixed-rows.jsonl'
 already={(r['locale'],r['placement'],tuple(r['states'])) for r in (json.loads(l) for l in journal.read_text().splitlines())} if journal.exists() else set()
 places=[23,8]
 from itertools import product
 def ternary_gray(n):
  if not n:return [()]
  tail=ternary_gray(n-1)
  return [(i,)+t for i in range(3) for t in (tail if i%2==0 else tail[::-1])]
 def closeAllFlyouts():
  p.keyboard.press('Escape');p.mouse.move(700,20)
  for k in ids:
   if pref()['visible'][k] and not pref()['pinned'][k]:expect(frame(k)).to_have_attribute('aria-hidden','true',timeout=8000)
 def change(k,wanted):
  state=pref()
  if wanted==0:
   if state['visible'][k]:
    if not state['pinned'][k]:hover(k)
    hide(k)
   return
  if not state['visible'][k]:show(k)
  if wanted==1:unpin(k)
  else:pin(k)
 def verify(locale,place,states):
  closeAllFlyouts()
  x=pref()
  assert all(x['visible'][k]==(v!=0) and (v==0 or x['pinned'][k]==(v==2)) for k,v in zip(ids,states)),(states,x)
  assert all(x['side'][k]==('right' if place&(1<<i) else 'left') for i,k in enumerate(ids))
  actual=[k for k in ids if visible(k)]
  for side in ('left','right'):
   members=[k for k,v in zip(ids,states) if v==2 and sideOf(k)==side]
   shown=[k for k in actual if sideOf(k)==side]
   assert len(shown)==(1 if members else 0) and all(k in members for k in shown),(locale,place,states,actual,members)
   if shown:
    if x['activeBySide'][side]!=shown[0]:
     diagnostic=dict(locale=locale,place=place,states=states,side=side,shown=shown,actual=actual,pref=x)
     print('ACTIVE MISMATCH',json.dumps(diagnostic),flush=True)
     p.screenshot(path=str(out/'resume-active-mismatch.png'))
     (out/'resume-active-mismatch.json').write_text(json.dumps(diagnostic,indent=2))
     p.wait_for_timeout(500)
     print('ACTIVE MISMATCH AFTER 500MS',json.dumps(dict(pref=pref(),actual=[k for k in ids if visible(k)])),flush=True)
    assert x['activeBySide'][side]==shown[0]
    h=frame(shown[0]).locator('.v16-tool-title:visible');expect(h).to_have_count(1)
  for k,v in zip(ids,states):
   if v==0:assert not openEdge(k).is_visible() and not openTab(k).is_visible()
   if v==1:expect(openEdge(k)).to_be_visible()
  same(baseline)
  row=dict(locale=locale,placement=place,states=states,active=actual,canvas=canvasRect(),protectedOtherPage=True)
  key=(locale,place,tuple(states))
  assert key not in already
  with journal.open('a') as f:f.write(json.dumps(row)+'\n');f.flush();os.fsync(f.fileno())
  already.add(key)
  print('MIXED',locale,place,states,flush=True)
  if states in [(0,)*5,(1,)*5,(2,)*5,(0,1,2,1,2)]:p.screenshot(path=str(out/f'{locale}-{place}-{"".join(map(str,states))}.png'))
 for locale in ('en','fa'):
  if pref() is None:
   for k in ids:pin(k)
  if host.get_attribute('lang')!=locale:langchange(baseline)
  for place in places:
   if all((locale,place,st) in already for st in ternary_gray(5)):continue
   for k in ids:change(k,2)
   for i,k in enumerate(ids):
    side='right' if place&(1<<i) else 'left'
    if sideOf(k)!=side:drag(k,side)
   for states in [(0,1,1,2,2),(2,2,2,2,2),(1,1,1,2,2),(0,0,0,2,2),(2,0,0,2,2),(0,2,0,2,2),(0,0,2,2,2),(0,0,0,0,2),(0,0,0,2,0)]:
    if (locale,place,states) in already:continue
    for k,v in zip(ids,states):change(k,v)
    verify(locale,place,states)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 rows=[json.loads(line) for line in journal.read_text().splitlines()];assert len(rows)==36 and len({(r['locale'],r['placement'],tuple(r['states'])) for r in rows})==36
 (out/'dock-mixed-proof.json').write_text(json.dumps(dict(version='V818',count=len(rows),pageErrors=errors,nativeDialogs=natives,sqliteIntegrity='ok',scope='36 targeted active persistence regression states across both sides and languages'),indent=2));b.close()
