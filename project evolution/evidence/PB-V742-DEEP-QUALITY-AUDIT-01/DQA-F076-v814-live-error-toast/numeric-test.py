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
 (out/'persian-number-proof.json').write_text(json.dumps({'version':'V814','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V814',exact=True).first).to_be_visible(timeout=15000)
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
 c.grant_permissions(['clipboard-read','clipboard-write'],origin=origin)
 for lang in ['en','fa']:
  switch(lang);set_num('verticalMargin',45)
  for raw,expected in [('12',12),('0',0),('12.5',12.5),('۱۲',12),('۰',0),('۱۲٫۵',12.5),('١٢٫٥',12.5),('1,5',None),('1,2,3',None),('۱٬۰۰۰',None),('۱۲٬۳',None),('0,012',12),('۰٬۰۱۲',12)]:
   for method in ['insert','paste']:
    set_num('margin',37);before=page_at();hash0=dbhash();d=open_props();f=field(d,'margin');f.click();f.press('Control+A')
    if method=='insert':p.keyboard.insert_text(raw)
    else:
     p.evaluate("(s)=>navigator.clipboard.writeText(s)",raw);f.press('Control+V')
    entered=f.input_value();f.press('Enter');f.press('Tab')
    warning=p.get_by_text('Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.',exact=True).last
    notified=warning.is_visible()
    p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(250)
    after=page_at();display=field(open_props(),'margin').input_value();actual=after.get('pageStyleOverrides',{}).get('margin')
    otherExact={x:y for x,y in before.items() if x!='pageStyleOverrides'}=={x:y for x,y in after.items() if x!='pageStyleOverrides'} and before['pageStyleOverrides'].get('verticalMargin')==after['pageStyleOverrides'].get('verticalMargin')
    assert otherExact
    sqliteExact=dbhash()==hash0
    outcome='correct' if expected is not None and actual==expected else 'safe_reject' if actual==37 and sqliteExact and notified else 'unexpected'
    record={'lang':lang,'raw':raw,'method':method,'entered':entered,'display':display,'expected':expected,'actual':actual,'notificationObserved':notified,'objectExact':before==after,'sqliteExact':sqliteExact,'otherContentExact':otherExact,'outcome':outcome}
    # Undo/Redo only a recorded actual mutation; no artificial keyboard or source bypass.
    if actual!=37:
     p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
     p.locator('[data-v13-action=redo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==after
     record['undoRedoExact']=True
    rows.append(record);save();print('PERSIAN NUMBER',record,flush=True)
    p.screenshot(path=str(out/f'{lang}-{raw}-{method}.png'))
    assert outcome==('correct' if expected is not None else 'safe_reject'),record
    if expected is not None:assert float(display)==expected and not notified,record
    if notified:expect(warning).not_to_be_visible(timeout=10000)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED PERSIAN NUMBER',len(rows),flush=True);b.close()
