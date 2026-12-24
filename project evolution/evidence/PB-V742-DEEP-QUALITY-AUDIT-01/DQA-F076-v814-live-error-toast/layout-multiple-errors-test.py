import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19244' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];natives=[]
def save():
 (out/'autolayout-columns-proof.json').write_text(json.dumps({'version':'V814','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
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
 p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 p.locator('[data-v13-type=block][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row and row[0];return json.loads(row[0])

 bid=page_at()['visualObjects'][0]['id'];assert page_at()['visualObjects'][0]['type']=='block'
 def choose_layer(oid):
  obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
  if 'v13-is-selected' in (obj.get_attribute('class') or ''):return
  layers=panel('layers')
  if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.click()
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible')
  expect(row).to_have_count(1);row.click()
  expect(obj).to_have_class(re.compile('v13-is-selected'))
  p.mouse.move(1100,550);p.keyboard.press('Escape')
 def open_layout():
  choose_layer(bid)
  props=panel('properties')
  if not props.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=props.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  tabs=props.get_by_role('tab')
  general=props.get_by_role('tab',name=re.compile(r'^(General|عمومی)$'))
  if general.get_attribute('aria-selected')!='true':general.click()
  d=props.locator(f'details[data-ge06-panel][data-ge06-id="{bid}"]')
  for attempt in range(4):
   d.wait_for(state='visible',timeout=10000)
   if d.get_attribute('open') is None:d.locator('summary').click()
   try:
    expect(field(d,'columns')).to_be_visible(timeout=2200);return d
   except AssertionError:print('HARNESS Auto Layout reopen after render',attempt,flush=True)
  expect(field(d,'columns')).to_be_visible(timeout=10000);return d
 def field(d,key):
  native=d.locator(f'input[data-ge06-field="{key}"]:visible')
  ant=d.locator(f'input[data-ge06-field="{key}"] + .pb-ant-island input[role=spinbutton]:visible')
  return native.or_(ant).first
 def action(d,key):
  btn=d.locator(f'[data-ge06-action="{key}"]')
  return btn if btn.is_visible() else d.locator(f'[data-ge06-action="{key}"] + .pb-ant-island').get_by_role('button')
 def mode_grid(d):
  native=d.locator('select[data-ge06-field=mode]')
  if native.input_value()=='grid':return
  if native.is_visible():native.select_option('grid')
  else:
   d.locator('select[data-ge06-field=mode] + .pb-ant-island .ant-select-selector').click()
   p.locator('.ant-select-item-option:visible').nth(2).click()
  expect(native).to_have_value('grid')
 def config():
  return next(x for x in page_at()['visualObjects'] if x['id']==bid).get('geAutoLayout')
 def baseline():
  d=open_layout();mode_grid(d);field(d,'columns').fill('2');field(d,'gap').fill('4')
  action(d,'apply').click();p.locator('[data-pb-storage-state=saved]').wait_for()
  assert config()['columns']==2 and config()['gap']==4, config()
 d=open_layout();props=panel('properties');specific=props.get_by_role('tab',name=re.compile(r'^(Specific|اختصاصی)$'))
 if specific.get_attribute('aria-selected')!='true':specific.click()
 btn=props.locator('[data-v13-action=block-add-child][data-v13-type=shape]:visible').first
 btn.click();p.locator('[data-pb-storage-state=saved]').wait_for();assert len(page_at()['visualObjects'])==2



 def revision():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('SELECT PageRevision FROM PB_Page WHERE Id=?',(pid,)).fetchone()[0]
 def assert_mark(key,lang,marked=True):
  f=field(d,key)
  if not marked:
   assert f.get_attribute('aria-invalid') in (None,'false') and not f.get_attribute('aria-describedby');return
  expect(f).to_have_attribute('aria-invalid','true')
  desc=f.get_attribute('aria-describedby');assert desc
  hint=p.locator(f'[id="{desc}"]');expect(hint).to_be_visible()
  expect(hint).to_have_text('Correct this value.' if lang=='en' else 'این مقدار را اصلاح کنید.')
  assert f.evaluate("e=>!!e.closest('.ant-input-number-status-error')")
  return desc
 for lang in ['en','fa']:
  switch(lang);baseline();before=page_at();h=dbhash();rev=revision();d=open_layout()
  f=field(d,'columnGap');f.fill('');f.press('Tab');expect(d.locator('[data-pb-layout-invalid]')).to_have_count(1)
  assert_mark('columnGap',lang)
  f=field(d,'columns');f.fill('0');f.press('Enter');expect(d.locator('[data-pb-layout-invalid]')).to_have_count(2)
  assert assert_mark('columnGap',lang)!=assert_mark('columns',lang)
  assert page_at()==before and dbhash()==h and revision()==rev
  # The user's Tab navigation must leave the rejected input rather than trap focus.
  f=field(d,'columns');f.press('Tab');assert not f.evaluate('e=>e.getRootNode().activeElement===e')
  alert=p.get_by_text('Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.',exact=True).last
  expect(alert).not_to_be_visible(timeout=10000)
  assert_mark('columns',lang);assert_mark('columnGap',lang);p.screenshot(path=str(out/f'{lang}-two-errors.png'))
  f=field(d,'columnGap');f.fill('9');f.press('Tab')
  expect(d.locator('[data-pb-layout-invalid]')).to_have_count(1)
  assert_mark('columnGap',lang,False);assert_mark('columns',lang);action(d,'apply').click()
  assert page_at()==before and dbhash()==h and revision()==rev
  p.screenshot(path=str(out/f'{lang}-one-error.png'))
  f=field(d,'columns');f.fill('3');f.press('Tab');expect(d.locator('[data-pb-layout-invalid]')).to_have_count(0)
  assert_mark('columnGap',lang,False);assert_mark('columns',lang,False)
  assert page_at()==before and revision()==rev
  action(d,'apply').click();p.locator('[data-pb-storage-state=saved]').wait_for()
  assert config()['columns']==3 and config()['columnGap']==9 and revision()==rev+1,(config(),revision(),rev)
  assert not errors and not natives;p.screenshot(path=str(out/f'{lang}-corrected.png'))
  rows.append(dict(lang=lang,twoIndependentErrors=True,tabNotTrapped=True,oneCorrectionLeavesOther=True,atomicRetry=True,appliedRevisionDelta=revision()-rev))
  print('MULTIPLE ERRORS',rows[-1],flush=True)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'multiple-errors-proof.json').write_text(json.dumps(dict(version='V814',rows=rows,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
