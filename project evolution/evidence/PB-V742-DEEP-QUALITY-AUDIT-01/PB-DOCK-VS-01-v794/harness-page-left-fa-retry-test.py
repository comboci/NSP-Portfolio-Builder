import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19242' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];natives=[]
def save():
 (out/'page-matrix-proof.json').write_text(json.dumps({'version':'V794','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V794',exact=True).first).to_be_visible(timeout=15000)
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('dir')!='ltr':p.keyboard.press('Alt+Shift+L')
  # If previously top, restore side via public Appearance.
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')=='top':layout('en','side')
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  p.locator('[data-pb-storage-state=saved]').wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  p.locator('.pb-project-link').first.click()
  p.get_by_role('button',name='Open',exact=True).first.click()
  if first:p.get_by_role('button',name='Add page',exact=True).first.click()
  expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible(timeout=30000)
  expect(p.locator('[data-v16-panel]')).to_have_count(5)
 def layout(locale,val):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==val:return
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()

 def prefFixture(side,pinned):
  pref={'pinned':{i:i in pinned for i in names},'side':{i:side for i in names},'visible':{i:True for i in names},'activeBySide':{side:next((i for i in names if i in pinned),'properties'),'right' if side=='left' else 'left':'pages'}}
  p.evaluate("""([key,pref])=>{const s=JSON.parse(localStorage.getItem(key)||'{"version":4,"profiles":{}}');s.profiles.page=pref;localStorage.setItem(key,JSON.stringify(s));}""",[key,pref])
 def pref():
  return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles')).profiles.page")
 def switch(lang):
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
 def frames():
  return p.locator('[data-v16-panel]').evaluate_all("""els=>els.map(e=>{let b=e.getBoundingClientRect();return {id:e.dataset.v16Panel,hidden:e.hidden,aria:e.getAttribute('aria-hidden'),inert:e.inert,pin:e.classList.contains('v16-is-pinned'),side:e.closest('[data-v218-side]').dataset.v218Side,x:b.x,y:b.y,w:b.width,h:b.height}})""")
 def active():
  return {x['id']:x for x in frames() if x['aria']=='false' and not x['inert'] and not x['hidden']}
 def canvasRect():
  return p.locator('[data-v13-canvas-host] article:visible').first.bounding_box()
 def stable(a,b,tol=1.5):
  return all(abs(a[k]-b[k])<=tol for k in ['x','y','width','height'])
 def state(expected):
  end=time.monotonic()+3
  while time.monotonic()<end:
   x=active()
   if set(x)==set(expected):return x
   p.wait_for_timeout(40)
  raise AssertionError(('visible',list(active()),expected,frames()))
 def edge(id):return p.locator(f'[data-v16-edge={id}]:visible')
 def panel(id):return p.locator(f'[data-v16-panel={id}]')
 def tab(id):return p.locator(f'[data-v16-tab={id}]:visible')
 def pinAction(id):
  # Wait for the actual flyout animation and a hit-testable Pin button,
  # then place the real pointer on it before clicking. No forced DOM click.
  target=panel(id).locator(f'[data-v16-pin={id}]')
  target.evaluate('''e=>new Promise((resolve,reject)=>{let end=performance.now()+8000,prev=null,stable=0;function check(){let r=e.getBoundingClientRect(),root=e.getRootNode();let hit=root.elementFromPoint?.(r.x+r.width/2,r.y+r.height/2)||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);let key=[r.x,r.y,r.width,r.height].join(',');if(r.width&&r.height&&(hit===e||e.contains(hit))&&key===prev)stable++;else stable=0;prev=key;if(stable>=2)resolve(true);else if(performance.now()>end)reject(Error("Pin not visibly clickable"));else requestAnimationFrame(check)}check()})''')
  target.hover(timeout=15000);target.click(timeout=15000)

 def hover(id,expected):
  edge(id).hover()
  return state(expected)
 def leave(expected):
  c=canvasRect();p.mouse.move(c['x']+c['width']/2,c['y']+c['height']/2);return state(expected)
 def record(kind,side,lang,**data):
  rows.append({'kind':kind,'side':side,'lang':lang,**data,'sqliteExact':dbhash()==frozen});save();assert rows[-1]['sqliteExact']
 nav(True)
 p.locator('[data-v16-edge=toolbox]:visible').click();p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click();p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()
 for side in ['left']:
  prefFixture(side,[]);nav();state([])
  for lang in ['fa']:
   switch(lang);baseRect=canvasRect()
   for first in names:
    for second in names:
     if first==second:continue
     hover(first,[first]);q=hover(second,[second])
     assert panel(first).evaluate('e=>e.hidden') and stable(baseRect,canvasRect()),(side,lang,first,second,frames())
     leave([]);assert stable(baseRect,canvasRect())
     record('auto-auto',side,lang,first=first,second=second,previousHidden=True,canvasExact=True)
   if side=='left':hover('toolbox',['toolbox']);p.screenshot(path=str(out/f'{lang}-auto-only.png'));leave([])
   # Real pin/unpin per panel: test every ordered pair as pinned/auto while preserving the canvas rectangle.
   for pinned in names:
    hover(pinned,[pinned]);pinAction(pinned);state([pinned])
    ref=canvasRect()
    for other in names:
     if other==pinned:continue
     both=hover(other,[pinned,other]);a,overlay=both[pinned],both[other]
     assert abs(a['y']-overlay['y'])<=3 and stable(ref,canvasRect()),(side,lang,pinned,other,a,overlay,ref,canvasRect())
     leave([pinned]);assert stable(ref,canvasRect())
     record('pinned-auto',side,lang,pinned=pinned,auto=other,overlayTopExact=True,canvasExact=True)
    if side=='left' and pinned=='properties':
     hover('toolbox',[pinned,'toolbox']);p.screenshot(path=str(out/f'{lang}-overlay.png'));leave([pinned])
    pinAction(pinned);assert pref()['pinned'][pinned] is False
    hover(pinned,[pinned]);leave([]);state([])
   # Pin all five through real UI; after each new pin assert all selectors and one active full header.
   chosen=[]
   for id in names:
    hover(id,chosen[-1:]+[id]);pinAction(id);chosen.append(id);state([id])
    if len(chosen)>1:
     allTabs=p.locator('[data-v16-tab]:visible');expect(allTabs).to_have_count(len(chosen))
     assert set(allTabs.evaluate_all('es=>es.map(e=>e.dataset.v16Tab)'))==set(chosen)
     expect(tab(id)).to_have_attribute('aria-selected','true')
     expect(p.locator('[data-v16-panel]:not([hidden]) > .v16-tool-title:visible')).to_have_count(1)
     assert panel(id).locator('.v16-tool-title').is_visible()
     record('pinned-group',side,lang,count=len(chosen),active=id,tabCount=allTabs.count(),headerCount=1)
   if side=='left':p.screenshot(path=str(out/f'{lang}-all-pinned.png'))
   ref=canvasRect()
   for id in names:
    tab(id).click();state([id]);expect(tab(id)).to_have_attribute('aria-selected','true');assert stable(ref,canvasRect())
    assert panel(id).locator(f'[data-v16-pin={id}]').is_visible() and panel(id).locator(f'[data-v219-close={id}]').is_visible()
    record('tab-selection',side,lang,id=id,canvasExact=True)
   tab('properties').click();tab('properties').press('End');state(['pages']);expect(tab('pages')).to_be_focused()
   tab('pages').press('Home');state(['properties']);expect(tab('properties')).to_be_focused()
   record('keyboard',side,lang,homeEnd=True,focusExact=True)
   # Check all five unpin actions leave the remaining panel preferences unchanged.
   for id in names:
    tab(id).click() if len(chosen)>1 else None
    state([id])
    pinAction(id);chosen.remove(id)
    assert pref()['pinned'][id] is False and all(pref()['pinned'][a] is True for a in chosen)
    expectedPinned=chosen[:1] if chosen else []
    hover(id,expectedPinned+[id]);leave(expectedPinned)
    record('unpin-isolated',side,lang,id=id)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED PAGE DOCK MATRIX',len(rows),flush=True);b.close()
