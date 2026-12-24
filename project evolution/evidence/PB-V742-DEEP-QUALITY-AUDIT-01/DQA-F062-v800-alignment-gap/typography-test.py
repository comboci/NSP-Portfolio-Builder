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
 (out/'typography-proof.json').write_text(json.dumps({'version':'V800','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V800',exact=True).first).to_be_visible(timeout=15000)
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
 p.locator('[data-v13-type=text][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row and row[0];return json.loads(row[0])
 def open_typography():
  obj=p.locator('[data-v13-canvas-host] [data-v13-object-id].v13-editable:visible').first;obj.click()
  props=panel('properties')
  if not props.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=props.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  tabs=props.get_by_role('tab')
  if tabs.nth(1).get_attribute('aria-selected')!='true':tabs.nth(1).click()
  panel7=props.locator('details.ge07-paragraph:visible')
  # React may replace the inspector immediately after object selection/save.
  # Wait for the actual visible field, reopening only if the real details element is closed.
  for attempt in range(4):
   panel7.wait_for(state='visible',timeout=10000)
   if panel7.get_attribute('open') is None:panel7.locator('summary').click()
   try:
    expect(field(panel7,'wordSpacing')).to_be_visible(timeout=2200)
    return panel7
   except AssertionError:
    print('HARNESS inspector details reopen after render',attempt,flush=True)
  expect(field(panel7,'wordSpacing')).to_be_visible(timeout=10000)
  return panel7
 def field(d,k):
  raw=d.locator(f'input[data-ge07-paragraph={k}]:visible')
  ant=d.locator(f'input[data-ge07-paragraph={k}] + .pb-ant-island input[role=spinbutton]:visible')
  return raw.or_(ant).first
 vals={'wordSpacing':5,'latinTracking':2,'baselineStep':20}
 def apply(d,values):
  for k,v in values.items():field(d,k).fill(str(v))
  d.locator('[data-ge07-paragraph-apply]').click();p.locator('[data-pb-storage-state=saved]').wait_for()
 for lang in ['en','fa']:
  switch(lang);d=open_typography();apply(d,vals)
  assert page_at()['visualObjects'][0]['geTypography']==vals
  cases=[('wordSpacing','31'),('latinTracking','-3'),('baselineStep','101'),('wordSpacing',''),('latinTracking','13'),('baselineStep','-1')]
  for k,bad in cases:
   for method in ['Apply','Enter']:
    d=open_typography();before=page_at();hash0=dbhash();dialog0=len(natives)
    # Stage another valid field first; invalid final field must block the whole Apply.
    other='latinTracking' if k!='latinTracking' else 'wordSpacing'
    field(d,other).fill('7')
    field(d,k).fill(bad)
    if method=='Enter':field(d,k).press('Enter')
    d.locator('[data-ge07-paragraph-apply]').click()
    warning=p.get_by_text('Enter a number within the allowed range.' if lang=='en' else 'عددی در محدوده مجاز وارد کنید.',exact=True).last
    expect(warning).to_be_visible(timeout=5000)
    p.screenshot(path=str(out/f'{lang}-{k}-{bad or "blank"}-{method}-warning.png'))
    p.locator('[data-pb-storage-state=saved]').wait_for()
    after=page_at();same=after==before
    actual=field(d,k).input_value()
    rec={'lang':lang,'field':k,'bad':bad,'method':method,'objectExact':same,'sqliteExact':dbhash()==hash0,'nativeDialog':natives[dialog0:],'notificationObserved':warning.is_visible(),'restoredDisplay':actual,'beforeTypography':before['visualObjects'][0].get('geTypography'),'afterTypography':after['visualObjects'][0].get('geTypography')}
    rows.append(rec);save();print('TYPOGRAPHY INVALID',rec,flush=True)
    assert same and dbhash()==hash0 and float(actual.replace(',',''))==vals[k] and len(natives)==dialog0,rec
    d=open_typography();apply(d,vals);assert page_at()['visualObjects'][0]['geTypography']==vals
  # Use actual non-ASCII input in the staged editor, not just language chrome.
  for raw,expected in [('۱۲٫۵',12.5),('۰',0)]:
   d=open_typography();apply(d,vals);before=page_at();d=open_typography()
   field(d,'wordSpacing').click();field(d,'wordSpacing').press('Control+A');p.keyboard.insert_text(raw)
   entered=field(d,'wordSpacing').input_value();d.locator('[data-ge07-paragraph-apply]').click();p.locator('[data-pb-storage-state=saved]').wait_for()
   new=page_at();actual=new['visualObjects'][0].get('geTypography',{});wanted={**vals,'wordSpacing':expected};wanted={k:v for k,v in wanted.items() if v}
   assert actual==wanted,(raw,entered,actual,wanted)
   p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
   p.locator('[data-v13-action=redo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==new
   rows.append({'lang':lang,'localizedNumber':raw,'entered':entered,'actual':actual,'undoRedoExact':True});save()
   p.screenshot(path=str(out/f'{lang}-localized-{raw}.png'))
  # The documented edges and explicit zero remain valid in real editor.
  for values in [{'wordSpacing':-2,'latinTracking':12,'baselineStep':100},{'wordSpacing':30,'latinTracking':-2,'baselineStep':0},{'wordSpacing':0,'latinTracking':0,'baselineStep':0}]:
   d=open_typography();old=page_at();apply(d,values);new=page_at()
   actual=new['visualObjects'][0].get('geTypography',{});expected={k:v for k,v in values.items() if v}
   assert actual==expected,(actual,expected)
   assert all(new['visualObjects'][0][k]==old['visualObjects'][0][k] for k in ['id','type','x','y','w','h','text'])
   p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==old
   p.locator('[data-v13-action=redo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==new
   rows.append({'lang':lang,'valid':values,'actual':actual,'geometryExact':True,'undoRedoExact':True});save()
   p.screenshot(path=str(out/f'{lang}-valid-{values["wordSpacing"]}.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 save();print('OBSERVED TYPOGRAPHY',len(rows),flush=True);b.close()
