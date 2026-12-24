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

 def add_child():
  d=open_layout();props=panel('properties');specific=props.get_by_role('tab',name=re.compile(r'^(Specific|اختصاصی)$'))
  if specific.get_attribute('aria-selected')!='true':specific.click()
  btn=props.locator('[data-v13-action=block-add-child][data-v13-type=shape]:visible').first
  n=len(page_at()['visualObjects']);btn.click();p.locator('[data-pb-storage-state=saved]').wait_for();assert len(page_at()['visualObjects'])==n+1
 def expected(counts,lang):
  a,b,c=counts
  if lang=='en':return f"{a} {'member' if a==1 else 'members'} · {b} overflow · {c} locked, rotated or grouped"
  cv=lambda v:str(v).translate(str.maketrans('0123456789','۰۱۲۳۴۵۶۷۸۹'))
  return f"{cv(a)} عضو · {cv(b)} سرریز · {cv(c)} عضو قفل، چرخیده یا گروهی"
 def observe(case,n,blocked=None,overflow=None,modify=None):
  switch('en');d=open_layout();before=page_at();h=dbhash()
  if modify:modify(d)
  action(d,'preview').click();status=d.locator('[data-ge06-result]')
  expect(status).to_have_attribute('data-pb-ge06-counts',re.compile(r'^\d+,\d+,\d+$'))
  counts=list(map(int,status.get_attribute('data-pb-ge06-counts').split(',')))
  assert counts[0]==n and (blocked is None or counts[2]==blocked) and (overflow is None or counts[1]==overflow),counts
  for i,lang in enumerate(['en','fa','en']):
   switch(lang);d=open_layout();status=d.locator('[data-ge06-result]')
   expect(status).to_have_text(expected(counts,lang),timeout=5000)
   assert page_at()==before and dbhash()==h
   assert status.get_attribute('data-pb-ge06-counts')==','.join(map(str,counts))
   preview=p.locator('[data-ge06-preview]').count()
   # Switching locale can rebuild the non-persisted visual overlay; count is stable.
   if i==0:assert preview==(0 if counts[1] or counts[2] else 1)
   row=dict(case=case,lang=lang,counts=counts,countResult=status.inner_text(),pageExact=True,sqliteExact=True,preview=preview)
   rows.append(row);p.screenshot(path=str(out/f'{case}-{lang}-{i}-preview.png'));print('COUNTS',row,flush=True)
  return counts
 baseline();observe('zero',0,0,0)
 add_child();baseline();observe('one',1,0,0)
 add_child();add_child();baseline();observe('three',3,0)
 # Set one child locked using the real Layers control; preview must report a blocked member.
 child=next(o for o in page_at()['visualObjects'] if o['id']!=bid)
 layers=panel('layers')
 if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.click()
 lock=layers.locator(f'[data-v13-action=toggle-object-lock][data-v13-id*="{child["id"]}"]:visible');expect(lock).to_have_count(1);lock.click()
 p.locator('[data-pb-storage-state=saved]').wait_for();assert next(o for o in page_at()['visualObjects'] if o['id']==child['id'])['locked'] is True
 # Lock leaves the Layers flyout open over the pinned Properties panel.
 # Exit the temporary overlay by normal pointer movement before inspector interaction.
 p.mouse.move(1100,550);p.keyboard.press('Escape');expect(layers).to_have_attribute('aria-hidden','true',timeout=5000)
 observe('blocked',3,1)
 # Ensure a new invalid command replaces the count metadata rather than displaying stale numbers.
 d=open_layout();before=page_at();h=dbhash();field(d,'columns').fill('0');action(d,'preview').click()
 status=d.locator('[data-ge06-result]');expect(status).to_have_text('Invalid Auto Layout setting.')
 assert status.get_attribute('data-pb-ge06-counts') is None and page_at()==before and dbhash()==h
 rows.append(dict(case='invalid-not-stale-count',lang='en',pageExact=True,sqliteExact=True))
 assert not errors and not natives
 (out/'preview-locale-proof.json').write_text(json.dumps(dict(version='V814',rows=rows,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
