import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19348' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
version=int(os.environ['TEST_VERSION']);names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];transitions=[];errors=[];natives=[]
def save():
 (out/'browser-proof.json').write_text(json.dumps({'version':version,'scope':'Pairwise initial layouts from synthetic saved preference fixture; live language and menu changes, tab and flyout clicks, separate real user operations; not exhaustive reachability.','cases':rows,'transitions':transitions,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text(f'V{version}',exact=True).first).to_be_visible(timeout=15000)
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
  expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible()
  expect(p.locator('[data-v16-panel]')).to_have_count(5)
 def layout(locale,val):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==val:return
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()
 def seed(classes):
  pref={'pinned':{i:classes[i].endswith('-pinned') for i in names},'side':{i:'right' if classes[i].startswith('right') else 'left' for i in names},'visible':{i:classes[i]!='hidden' for i in names},'activeBySide':{s:next((i for i in names if classes[i]==s+'-pinned'),None) for s in ['left','right']}}
  p.evaluate("([key,pref])=>{const s=JSON.parse(localStorage.getItem(key)||'{\"version\":4,\"profiles\":{}}');s.profiles.page=pref;localStorage.setItem(key,JSON.stringify(s));}",[key,pref])
  return pref
 def geom():
  return p.locator('[data-v16-panel]').evaluate_all("""els=>els.map(e=>{let b=e.getBoundingClientRect(),s=getComputedStyle(e),body=e.querySelector('.v16-panel-body');return {id:e.dataset.v16Panel,hidden:e.hidden,aria:e.getAttribute('aria-hidden'),inert:e.inert,pin:e.classList.contains('v16-is-pinned'),side:e.closest('[data-v16-side]')?.dataset.v16Side||e.closest('.v16-dock-side')?.dataset.v218Side||e.parentElement.parentElement.className,x:b.x,y:b.y,w:b.width,h:b.height,dir:getComputedStyle(body).direction}})""")
 def visible():return {x['id']:x for x in geom() if not x['hidden'] and x['w']>0}
 def click(id,kind):
  p.locator(f'[data-v16-{kind}="{id}"]:visible').click()
 def validate(index,lang,mode,classes,expected):
  g=visible();actual=set(g);ok=actual==set(expected) and all(x['dir']==('ltr' if lang=='en' else 'rtl') and x['aria']=='false' and not x['inert'] for x in g.values()) and dbhash()==frozen
  r={'index':index,'lang':lang,'layout':mode,'classes':classes,'expectedVisible':expected,'actual':g,'sqliteExact':dbhash()==frozen,'pass':ok};rows.append(r);save()
  if not ok: p.screenshot(path=str(out/f'fail-{index}-{lang}-{mode}.png'));print('FAIL',r,flush=True)
  else:print('PASS',index,lang,mode,expected,flush=True)
 nav(True);click('toolbox','edge');p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()

 def pref():return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles')).profiles.page")
 def openpanel(id):
  if id not in visible():
   p.locator(f'[data-v16-tab={id}]:visible,[data-v16-edge={id}]:visible').first.click()
  return p.locator(f'[data-v16-panel={id}]:visible')
 def drag(id,target):
  cur=pref()['side'][id]
  if cur==target:return
  # Move away from the rail, dismiss a hover-opened flyout and confirm the actual draggable header hit.
  p.mouse.move(960,650);p.keyboard.press('Escape')
  command=p.locator(f'[data-v16-panel="{id}"]:visible .v16-tool-title strong[draggable=true]').first
  if not command.is_visible():command=p.locator(f'[data-v16-tab="{id}"]:visible,[data-v16-edge="{id}"]:visible').first
  expect(command).to_be_visible();command.click(trial=True)
  src=command.bounding_box();x=src['x']+src['width']/2;y=src['y']+src['height']/2
  hit=command.evaluate("(e,xy)=>{const r=e.getRootNode(),h=r.elementFromPoint(xy[0],xy[1]);return h?.closest('[data-v218-drag-pane]')?.dataset.v218DragPane}",[x,y])
  assert hit==id,(id,hit)
  # Browser dragover is asynchronous. Wait for the observable accepted drop target, not an arbitrary pointer path.
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+18,y+3,steps=6)
  drop=p.locator(f'[data-v218-drop-side={target}]:visible');expect(drop).to_be_visible()
  z=drop.bounding_box();dx=z['x']+z['width']/2;dy=z['y']+z['height']/2
  p.mouse.move(dx,dy,steps=18);p.mouse.move(dx+3,dy+2,steps=3)
  try:
   expect(drop).to_have_class(re.compile('v218-drop-over'),timeout=2000)
  except Exception:
   # The pointer may intersect the side root instead of overlay, check real hit target.
   p.mouse.move(dx-3,dy+3,steps=3)
   expect(p.locator(f'[data-v218-drop-side={target}].v218-drop-over,[data-v218-side={target}].v218-drop-over').first).to_be_visible(timeout=5000)
  p.mouse.up()
  end=time.monotonic()+5
  while pref()['side'][id]!=target and time.monotonic()<end:p.wait_for_timeout(60)
  assert pref()['side'][id]==target, (id,target,pref())
 def pin(id,want):
  box=openpanel(id)
  control=box.locator(f'[data-v16-pin={id}]:visible');
  if (control.get_attribute('aria-pressed')=='true')!=want:control.press('Enter')
  assert pref()['pinned'][id]==want
 def mark(stage,lang,id,**kw):
  rec={'stage':stage,'lang':lang,'id':id,'prefs':pref(),'visible':list(visible()),'sqliteExact':dbhash()==frozen,**kw};transitions.append(rec);save();print(stage,lang,id,kw,flush=True);assert rec['sqliteExact']
 def show(id,lang):
  t=p.locator(f'[data-v219-toggle-pane={id}]')
  if not t.is_visible():
   # v284 places v219 panel toggles in nested Main Menu / Menus dropdown.
   outer=p.locator('.v284-main > summary:visible')
   expect(outer).to_be_visible();outer.click()
   inner=p.locator('.v284-main .v219-view > summary:visible')
   expect(inner).to_be_visible()
   inner.hover()
   if not t.is_visible():inner.press('Space')
  expect(t).to_be_visible();t.click();assert pref()['visible'][id]

 def measure(id,lang,side,multiple=False):
  box=openpanel(id);header=box.locator('.v16-tool-title:visible');expect(header).to_be_visible()
  root=box.locator("xpath=ancestor::aside[@data-v218-side][1]")
  strip=root.locator('.v16-dock-tabs');tabs=strip.locator('[data-v16-tab]:visible')
  h=header.bounding_box();well=root.locator('.v16-dock-well').bounding_box()
  title=header.locator('strong');pin=header.locator('[data-v16-pin]:visible');close=header.locator('[data-v219-close]:visible')
  expect(title).to_be_visible();expect(pin).to_be_visible();expect(close).to_be_visible()
  add=header.locator('[data-v137-action=new-page]:visible')
  assert add.count()==(1 if id=='pages' else 0)
  assert box.evaluate("e=>!!e.getRootNode().getElementById(e.getAttribute('aria-labelledby'))")
  if version>=782 and not multiple:
   assert not strip.is_visible() and tabs.count()==0 and abs(h['y']-well['y'])<=2,(h,well,strip.is_visible(),tabs.count())
   assert box.get_attribute('aria-labelledby')==title.get_attribute('id')
  if version>=782 and multiple:
   assert strip.is_visible() and tabs.count()==1 and tabs.first.get_attribute('data-v16-tab')!=id
   assert box.get_attribute('aria-labelledby')==title.get_attribute('id')
  titleX=title.bounding_box()['x'];pinX=pin.bounding_box()['x'];assert (titleX<pinX)==(lang=='en')
  rec={'id':id,'lang':lang,'side':side,'multiple':multiple,'tabsVisible':tabs.count(),'title':title.inner_text(),'headerTopDelta':h['y']-well['y'],'headerWidth':h['width'],'ariaLabelledBy':box.get_attribute('aria-labelledby'),'controls':2+add.count(),'sqliteExact':dbhash()==frozen}
  rows.append(rec);save();print('HEADER',rec,flush=True)
  assert rec['sqliteExact']
  assert root.locator(f'[data-v16-tab={id}]:visible').count()==0 if version>=782 else True
  if id=='pages' or multiple:p.screenshot(path=str(out/f'{lang}-{id}-{side}-{"multiple" if multiple else "single"}.png'))
 # Baseline: default pages alone on right, actual visible duplicate; only measure and retain.
 if version==781:
  for lang in ['en','fa']:
   if lang=='fa':p.keyboard.press('Alt+Shift+L')
   expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
   measure('pages',lang,'right')
  assert all(r['tabsVisible']==1 and r['headerTopDelta']>20 for r in rows)
  save();b.close()
 else:
  pin('pages',False);p.keyboard.press('Escape')
  for lang in ['en','fa']:
   if lang=='fa':p.keyboard.press('Alt+Shift+L')
   expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
   for id in names:
    openpanel(id);pin(id,True)
    # With one pinned pane, drag via its surviving header rather than a hidden tab.
    for side in ['left','right']:
     drag(id,side);measure(id,lang,side)
    pin(id,False);p.keyboard.press('Escape')
   # Multiple panes on one side retain actual tab navigation.
   for id in ['pages','toolbox']:
    openpanel(id);drag(id,'right');pin(id,True)
   measure('toolbox',lang,'right',True)
   p.locator('[data-v16-tab=pages]:visible').press('Enter');measure('pages',lang,'right',True)
   expect(p.locator('[data-v16-pin=pages]:visible')).to_be_focused()
   # Close active pane; remaining toolbox's extra tab must disappear.
   openpanel('pages').locator('[data-v219-close=pages]:visible').click();assert not pref()['visible']['pages']
   measure('toolbox',lang,'right');show('pages',lang);measure('pages',lang,'right',True)
   pin('pages',False);p.keyboard.press('Escape');pin('toolbox',False);p.keyboard.press('Escape')
  assert not errors and not natives
  save();b.close()
