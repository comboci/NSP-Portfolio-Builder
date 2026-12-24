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
 (out/'interaction-proof.json').write_text(json.dumps({'version':'V794','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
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
 def hover(id,expected):
  edge(id).hover()
  return state(expected)
 def leave(expected):
  c=canvasRect();p.mouse.move(c['x']+c['width']/2,c['y']+c['height']/2);return state(expected)
 def record(kind,side,lang,**data):
  rows.append({'kind':kind,'side':side,'lang':lang,**data,'sqliteExact':dbhash()==frozen});save();assert rows[-1]['sqliteExact']
 def show(id):
  t=p.locator(f'[data-v219-toggle-pane={id}]')
  if not t.is_visible():
   p.locator('.v284-main > summary:visible').click()
   inner=p.locator('.v284-main .v219-view > summary:visible')
   expect(inner).to_be_visible();inner.hover()
   if not t.is_visible():inner.press('Space')
  expect(t).to_be_visible();t.click();assert pref()['visible'][id]
 nav(True)
 p.locator('[data-v16-edge=toolbox]:visible,[data-v16-tab=toolbox]:visible').first.click()
 p.locator('[data-v13-type=text][data-v13-action=add]:visible').first.click()
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 frozen=dbhash()
 for side in ['left','right']:
  prefFixture(side,[]);nav();state([])
  for lang in ['en','fa']:
   switch(lang);obj=p.locator('[data-v13-canvas-host] [data-v13-object-id].v13-editable:visible').first
   obj.click()
   hover('properties',['properties'])
   tr=panel('properties').locator('[data-nsp-font-picker]:visible')
   if not tr.count():panel('properties').get_by_role('tab',name='Specific' if lang=='en' else 'اختصاصی',exact=True).press('Enter')
   expect(tr).to_be_enabled();tr.first.click()
   modal=p.get_by_role('dialog').last;expect(modal).to_be_visible()
   field=modal.get_by_role('textbox',name=re.compile('Font family|نام خانواده'))
   if not field.count():field=modal.locator('input:visible').first
   field.fill('Arial');box=canvasRect();p.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);p.wait_for_timeout(450)
   expect(modal).to_be_visible();p.screenshot(path=str(out/f'{side}-{lang}-font.png'))
   modal.get_by_role('button',name='Cancel' if lang=='en' else 'انصراف',exact=True).click();expect(modal).not_to_be_visible()
   hover('toolbox',['toolbox']);leave([]);record('font-cancel-overlay',side,lang,modalRetained=True,oldPaneClosed=True)
   hover('pages',['pages'])
   thumb=p.locator('.v85-page-item[data-v85-page]:visible').first;thumb.click(button='right',position={'x':14,'y':14})
   menu=p.locator('[data-pb-page-context-menu]:visible');expect(menu).to_be_visible()
   r=menu.bounding_box();p.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);p.wait_for_timeout(450);expect(menu).to_be_visible()
   p.screenshot(path=str(out/f'{side}-{lang}-page-context.png'));p.keyboard.press('Escape');expect(menu).not_to_be_visible()
   hover('toolbox',['toolbox']);leave([]);record('page-context-overlay',side,lang,menuRetained=True)
   # Demonstrate the three actual states; no simulated animation or substituted image.
   hover('toolbox',['toolbox']);p.wait_for_timeout(350)
   if side=='left' and lang=='en':p.screenshot(path=str(out/'demo-1-auto.png'))
   panel('toolbox').locator('[data-v16-pin=toolbox]').click();state(['toolbox']);ref=canvasRect()
   hover('properties',['toolbox','properties']);assert stable(ref,canvasRect());p.wait_for_timeout(350)
   if side=='left' and lang=='en':p.screenshot(path=str(out/'demo-2-overlay.png'))
   leave(['toolbox'])
   chosen=['toolbox']
   for id in ['properties','layers','history','pages']:
    hover(id,[chosen[-1],id]);panel(id).locator(f'[data-v16-pin={id}]').click();state([id]);chosen.append(id)
   if side=='left' and lang=='en':p.screenshot(path=str(out/'demo-3-tabs.png'))
   # Narrow group: every tab remains keyboard accessible and appears in viewport after selection.
   p.set_viewport_size({'width':1024,'height':740})
   for id in chosen:
    t=tab(id);t.click();state([id]);expect(t).to_have_attribute('aria-selected','true')
    r=t.bounding_box();assert r['x']>=-2 and r['x']+r['width']<=1026,(id,r)
   p.screenshot(path=str(out/f'{side}-{lang}-narrow.png'));p.set_viewport_size({'width':1920,'height':1080})
   record('narrow-tab-group',side,lang,tabs=5)
   for id in chosen:
    tab(id).click() if len(chosen)>1 else None
    state([id]);prior=pref()
    panel(id).locator(f'[data-v219-close={id}]').press('Enter')
    assert pref()['visible'][id] is False and all(pref()['visible'][other]==prior['visible'][other] and pref()['pinned'][other]==prior['pinned'][other] for other in names if other!=id)
    show(id);assert pref()['visible'][id] is True
    record('close-isolated',side,lang,id=id)
   expected=pref();nav();switch(lang);assert pref()==expected,(pref(),expected)
   record('reload-persistence',side,lang,preferencesExact=True)
   # Clear group with actual UI for next language/context
   for id in chosen:
    tab(id).click() if tab(id).count() else None
    panel(id).locator(f'[data-v16-pin={id}]').click()
    edge(id).hover();leave([pref()['activeBySide'][side]] if any(pref()['pinned'].values()) else [])
 assert dbhash()==frozen and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED INTERACTIONS',len(rows),flush=True);c.close();b.close()
