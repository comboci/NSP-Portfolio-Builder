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
 (out/'page-style-margin-proof.json').write_text(json.dumps({'version':'V798','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V798',exact=True).first).to_be_visible(timeout=15000)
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
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row and row[0];return json.loads(row[0])
 def open_props():
  r=canvasRect();p.mouse.click(r['x']+r['width']/2,r['y']+r['height']/2)
  props=panel('properties')
  if not props.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=props.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  return props
 def field(d,k):
  native=d.locator(f'input[data-v18-style-property={k}]')
  return native if native.is_visible() else d.locator(f'input[data-v18-style-property={k}] + .pb-ant-island').get_by_role('spinbutton')
 def set_num(k,v,method='Enter'):
  d=open_props();f=field(d,k);expect(f).to_be_visible(timeout=10000);f.fill(str(v));f.press(method);p.locator('[data-pb-storage-state=saved]').wait_for()
 for lang in ['en','fa']:
  switch(lang);set_num('margin',37);set_num('verticalMargin',45)
  for k in ['margin','verticalMargin']:
   original=37 if k=='margin' else 45
   for bad in ['201','-1','']:
    for method in ['Enter','Tab']:
     set_num(k,original);before=page_at();hash0=dbhash();d=open_props();f=field(d,k);f.fill(bad);f.press(method)
     warning=p.get_by_text('Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.',exact=True).last
     expect(warning).to_be_visible(timeout=5000)
     p.screenshot(path=str(out/f'{lang}-{k}-{bad or "blank"}-{method}-warning.png'))
     p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(200)
     after=page_at();display=field(open_props(),k).input_value()
     rows.append({'lang':lang,'field':k,'bad':bad,'method':method,'notificationObserved':True,'objectExact':before==after,'sqliteExact':dbhash()==hash0,'display':display,'before':before,'after':after});save();print('PAGE MARGIN',lang,k,bad,method,before==after,display,flush=True)
     p.screenshot(path=str(out/f'{lang}-{k}-{bad or "blank"}-{method}.png'))
     assert before==after and dbhash()==hash0 and display==str(original), rows[-1]
   for valid in [0,200]:
    set_num(k,original);before=page_at();set_num(k,valid);after=page_at()
    assert after['pageStyleOverrides'][k]==valid and {x:y for x,y in before.items() if x!='pageStyleOverrides'}=={x:y for x,y in after.items() if x!='pageStyleOverrides'}
    assert all(after['pageStyleOverrides'].get(x)==y for x,y in before['pageStyleOverrides'].items() if x!=k)
    p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
    p.locator('[data-v13-action=redo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==after
    rows.append({'lang':lang,'field':k,'valid':valid,'undoRedoExact':True,'objectExactExceptMargin':True,'display':field(open_props(),k).input_value()})
    save()
   set_num(k,original)
   before=page_at()
   reset=open_props().locator(f'[data-v18-reset-style={k}]')
   expect(reset).to_be_enabled();reset.click();p.locator('[data-pb-storage-state=saved]').wait_for()
   after=page_at();assert k not in after.get('pageStyleOverrides',{}) and {x:y for x,y in before.items() if x!='pageStyleOverrides'}=={x:y for x,y in after.items() if x!='pageStyleOverrides'}
   rows.append({'lang':lang,'field':k,'reset':True,'objectExactExceptMargin':True,'display':field(open_props(),k).input_value()});save()

 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED PAGE STYLE MARGIN',len(rows),flush=True);b.close()
