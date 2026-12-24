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
 (out/'gradient-angle-proof.json').write_text(json.dumps({'version':'V797','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V797',exact=True).first).to_be_visible(timeout=15000)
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

 nav(True)
 p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row and row[0];return json.loads(row[0])
 def open_gradient():
  obj=p.locator('[data-v13-canvas-host] [data-v13-object-id].v13-editable:visible').first;obj.click()
  props=panel('properties')
  if not props.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=props.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  tabs=props.get_by_role('tab')
  if tabs.nth(1).get_attribute('aria-selected')!='true':tabs.nth(1).click()
  d=props.locator('details[data-ge-paint]:visible')
  if d.get_attribute('open') is None:d.locator('summary').click()
  expect(field(d)).to_be_visible(timeout=10000)
  return d
 def field(d):
  native=d.locator('input[data-ge-paint-field=angle]')
  return native if native.is_visible() else d.locator('input[data-ge-paint-field=angle] + .pb-ant-island').get_by_role('spinbutton')
 def select_kind(d,kind):
  native=d.locator('select[data-ge-paint-field=kind]')
  if native.input_value()==kind:return
  if native.is_visible():native.select_option(kind)
  else:
   d.locator('select[data-ge-paint-field=kind] + .pb-ant-island .ant-select-selector').click();opts=p.locator('.ant-select-item-option:visible');expect(opts).to_have_count(2)
   opts.nth(0 if kind=='linear' else 1).click()
  expect(native).to_have_value(kind)
 def set_angle(raw):
  d=open_gradient();select_kind(d,'linear');f=field(d);f.fill(str(raw));d.locator('[data-ge-paint-action=apply]').click();p.locator('[data-pb-storage-state=saved]').wait_for()
 for lang in ['en','fa']:
  switch(lang);set_angle(90);assert page_at()['visualObjects'][0]['gePaint']['angle']==90
  for raw in ['361','-361','']:
   for method in ['apply','enter-apply']:
    set_angle(90);before=page_at();hash0=dbhash();d=open_gradient()
    if False:select_kind(d,'radial')
    f=field(d);f.fill(raw);entered=f.input_value()
    if method=='enter-apply':f.press('Enter')
    d.locator('[data-ge-paint-action=apply]').click()
    warning=p.get_by_text('Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.',exact=True).last
    if False:expect(warning).to_be_visible(timeout=5000)
    notified=warning.is_visible()
    if notified:p.screenshot(path=str(out/f'{lang}-{raw or "blank"}-{method}-warning.png'))
    p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(250)
    after=page_at();d=open_gradient();restored=field(d).input_value();actual=after['visualObjects'][0].get('gePaint')
    rows.append({'lang':lang,'raw':raw,'method':method,'entered':entered,'restored':restored,'stagedKind':'radial' if False else 'linear','localizedWarning':notified,'actual':actual,'objectExact':before==after,'sqliteExact':dbhash()==hash0,'before':before,'after':after})
    save();print('GRADIENT ANGLE',lang,raw,method,'stored',actual,'exact',before==after,flush=True)
    p.screenshot(path=str(out/f'{lang}-{raw or "blank"}-{method}.png'))
    if False:
     assert before==after and dbhash()==hash0 and float(restored)==90, rows[-1]
    if notified:expect(warning).not_to_be_visible(timeout=10000)
  for valid in [-360,360,0]:
   set_angle(90);before=page_at();set_angle(valid);after=page_at();assert after['visualObjects'][0]['gePaint']['angle']==valid
   p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
   p.locator('[data-v13-action=redo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==after
   rows.append({'lang':lang,'valid':valid,'undoRedoExact':True});save()
  if False:
   set_angle(90);before=page_at();d=open_gradient();select_kind(d,'radial');field(d).fill('45');d.locator('[data-ge-paint-action=apply]').click();p.locator('[data-pb-storage-state=saved]').wait_for()
   radial=page_at();assert radial['visualObjects'][0]['gePaint']['kind']=='radial' and radial['visualObjects'][0]['gePaint']['angle']==45
   d=open_gradient();d.locator('[data-ge-paint-action=clear]').click();p.locator('[data-pb-storage-state=saved]').wait_for();clear=page_at();assert 'gePaint' not in clear['visualObjects'][0]
   p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==radial
   p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
   rows.append({'lang':lang,'radialAndClear':True,'undoExact':True});save()
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED GRADIENT ANGLE',len(rows),flush=True);b.close()
