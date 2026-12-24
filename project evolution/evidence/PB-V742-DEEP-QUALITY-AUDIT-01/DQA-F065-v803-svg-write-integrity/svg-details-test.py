import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19248' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];natives=[]
def save():
 (out/'svg-safety-proof.json').write_text(json.dumps({'version':'V803','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V803',exact=True).first).to_be_visible(timeout=15000)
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
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone();assert row and row[0];return json.loads(row[0])
 def choose_layer(oid,add=False):
  for opened in p.locator('details.v284-dropdown[open]:visible').all():
   opened.locator(':scope > summary').click()
  layers=panel('layers')
  if 'layers' not in active():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.click()
  expect(layers).to_have_attribute('aria-hidden','false')
  pin=layers.locator('[data-v16-pin=layers]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  expect(pin).to_have_attribute('aria-pressed','true')
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible')
  expect(row).to_have_count(1);row.click(modifiers=['Control'] if add else [])
 def props():
  pane=panel('properties')
  if 'properties' not in active():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
  pin=pane.locator('[data-v16-pin=properties]')
  if pin.get_attribute('aria-pressed')!='true':pin.click()
  tab=pane.get_by_role('tab',name=re.compile(r'^(General|عمومی)$'))
  if tab.get_attribute('aria-selected')!='true':tab.click()
  return pane
 def field(d,k):
  return d.locator(f'input[data-v13-property="{k}"]:visible').or_(d.locator(f'input[data-v13-property="{k}"] + .pb-ant-island input[role=spinbutton]:visible')).first
 def set_num(oid,key,value):
  choose_layer(oid);p.mouse.move(1100,550);p.keyboard.press('Escape');d=props();f=field(d,key);expect(f).to_be_visible();f.fill(str(value));f.press('Enter');f.press('Tab');p.locator('[data-pb-storage-state=saved]').wait_for()
  assert next(o for o in page_at()['visualObjects'] if o['id']==oid)[key]==value,(key,value,page_at())
 ids=[]
 for x in [200]:
  if not panel('toolbox').is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  p.locator('[data-v13-type=vectorPath][data-v13-action=add]:visible').first.click();p.locator('[data-pb-storage-state=saved]').wait_for()
  oid=next(o['id'] for o in page_at()['visualObjects'] if o['id'] not in ids);ids.append(oid)
  for key,val in [('w',60),('h',40),('x',x),('y',100)]:set_num(oid,key,val)



 requests=[]
 p.on('request',lambda r:requests.append(r.url) if not r.url.startswith(origin+'/') else None)
 valid='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><g transform="translate(2 3)"><rect x="1" y="2" width="30" height="20" fill="#087b80"/><path d="M5 5 L20 5 L20 20 Z" fill="#f7931e"/></g></svg>'
 bad={
  'number':'<rect width="oops" height="20"/>',
  'negative':'<rect width="-2" height="20"/>',
  'transform':'<g transform="translate(oops)"><rect width="10" height="10"/></g>',
  'opacity':'<rect width="20" height="20" opacity="2"/>',
  'fill-rule':'<rect width="20" height="20" fill-rule="weird"/>',
  'coordinates':'<polygon points="1 2 3"/>',
  'bad-transform':'<g transform="warp(2)"><rect width="10" height="10"/></g>',
  'line-join':'<rect width="20" height="20" stroke-linejoin="weird"/>'
 }
 def importer():
  choose_layer(ids[0]);d=props();specific=d.get_by_role('tab',name=re.compile(r'^(Specific|اختصاصی)$'))
  if specific.get_attribute('aria-selected')!='true':specific.click()
  btn=d.locator('[data-nsp-import-svg]:visible');expect(btn).to_be_visible();return btn
 def load_svg(svg,name):
  btn=importer()
  with p.expect_file_chooser() as fc:btn.click()
  fc.value.set_files({'name':name+'.svg','mimeType':'image/svg+xml','buffer':svg.encode()})
 def warning_for():
  return p.get_by_text(re.compile('Import SVG|وارد.*SVG|SVG.*پشتیبانی|SVG.*معتبر|declaration|unsupported|invalid|failed',re.I)).all_text_contents()
 for lang in ['en','fa']:
  switch(lang)
  for key,body in bad.items():
   before=page_at();h=dbhash();requests.clear()
   svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect width="10" height="10"/>'+body+'</svg>' if body is not None else ('<!DOCTYPE svg [<!ENTITY x "QA">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><rect width="10" height="10"/></svg>' if key=='declaration' else '<svg xmlns="http://www.w3.org/2000/svg"><rect>')
   load_svg(svg,key);p.wait_for_timeout(650);p.locator('[data-pb-storage-state=saved]').wait_for()
   visible=warning_for();messages=[m for m in visible if m.startswith('Could not import SVG:') or m.startswith('ورود فایل SVG انجام نشد:')]
   assert messages,(lang,key,visible)
   message=messages[-1]
   if lang=='en':
    assert message.startswith('Could not import SVG:') and not re.search('[\u0600-\u06ff]',message),(lang,key,message)
   else:assert message.startswith('ورود فایل SVG انجام نشد:'),(lang,key,message)
   if key=='paint':assert 'url(https://invalid.example/qa-svg-canary.svg)' in message
   if key in ['number','transform']:assert 'oops' in message
   modal=p.locator('.ant-modal:visible')
   rows.append({'lang':lang,'kind':key,'pageExact':before==page_at(),'sqliteExact':h==dbhash(),'canary':p.evaluate('()=>window.__qaSvgCanary||0'),'outsideRequests':requests[:],'warnings':visible,'currentWarning':message,'localized':True});save();print('SVG SAFETY',rows[-1],flush=True);p.screenshot(path=str(out/f'{lang}-{key}.png'))
   assert rows[-1]['pageExact'] and rows[-1]['sqliteExact'] and not rows[-1]['canary'] and not requests,rows[-1]
   if modal.count():modal.get_by_role('button',name=re.compile('^(OK|باشه|تأیید|متوجه شدم)$')).first.click()
  before=page_at();load_svg(valid,'valid');p.locator('[data-pb-svg-import-status]:visible').wait_for(timeout=10000);p.locator('[data-pb-storage-state=saved]').wait_for()
  after=page_at();obj=after['visualObjects'][0];assert obj['svgData']['viewBox']==[0,0,100,80] and obj['id']==ids[0]
  assert obj['svgData']['nodes'][0]['children'][0]['children'][0]['attrs']['fill']=='#087b80'
  assert not p.evaluate('()=>window.__qaSvgCanary||0')
  rows.append({'lang':lang,'kind':'valid','viewBox':obj['svgData']['viewBox'],'identityExact':True,'status':p.locator('[data-pb-svg-import-status]:visible').text_content()});save();p.screenshot(path=str(out/f'{lang}-valid.png'))
  p.locator('[data-v13-action=undo]:visible').first.press('Enter');p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at()==before
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 print('OBSERVED SVG SAFETY',len(rows),flush=True);b.close()
