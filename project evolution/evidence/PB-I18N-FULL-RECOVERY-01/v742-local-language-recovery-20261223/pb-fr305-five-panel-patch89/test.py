import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19150' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/')
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 canvas=p.locator('[data-v13-canvas-host]');art=canvas.locator('article:visible').first
 pg=art.get_attribute('data-v13-page-id')
 def page():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pg)
 def snap(test):
  end=time.monotonic()+8
  while time.monotonic()<end:
   a=page()
   if test(a):return a
   time.sleep(.05)
  raise AssertionError(a)
 def dock(n):
  p.locator(f'[data-v16-tab={n}]:visible,[data-v16-edge={n}]:visible').first.click()

 errors=[];natives=[];samples=[];photos={}
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 dock('toolbox')
 p.locator('[data-v13-type=text][data-v13-action=add]:visible').first.press('Enter')
 saved=snap(lambda d:len(d['visualObjects'])==1)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()

 names=('properties','layers','history','toolbox','pages')
 panels={id:p.locator(f'[data-v16-panel="{id}"]:visible') for id in names}
 def prefs():return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles'))?.profiles?.page??null")
 def move(id,target):
  cur=prefs()['side'][id]
  if cur==target:return
  command=p.locator(f'[data-v16-tab="{id}"]:visible').first
  expect(command).to_be_visible()
  src=command.bounding_box();x=src['x']+src['width']/2;y=src['y']+src['height']/2
  p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+18,y+3,steps=6)
  drop=p.locator(f'[data-v218-drop-side={target}]:visible');expect(drop).to_be_visible()
  z=drop.bounding_box();p.mouse.move(z['x']+z['width']/2,z['y']+z['height']/2,steps=18);p.mouse.move(z['x']+z['width']/2+3,z['y']+z['height']/2+2,steps=3);p.mouse.up()
  assert prefs()['side'][id]==target
 def pin_panel(id):
  box=panels[id]
  if not box.count():dock(id)
  expect(box).to_have_count(1)
  if not (prefs() or {}).get('pinned',{}).get(id,False):box.locator(f'[data-v16-pin="{id}"]:visible').press('Enter')
  assert prefs()['pinned'][id]
  expect(box).to_be_visible()
 def setLayout(locale,val):
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()
  p.wait_for_timeout(150)
 obs=[];photos={}
 host=p.locator('[data-pb-runtime-host]')
 # Each of the four movable panels paired across opposite sides; Pages is still legacy and separately observed.
 for pair in [('toolbox','properties'),('layers','history'),('pages','toolbox')]:
  for arrangement in ('normal','reversed'):
   ids=pair if arrangement=='normal' else pair[::-1]
   for id,side in zip(ids,('left','right')):
    pin_panel(id);move(id,side);pin_panel(id)
   for locale,dir in [('en','ltr'),('fa','rtl')]:
    if host.get_attribute('dir')!=dir:p.keyboard.press('Alt+Shift+L')
    expect(host).to_have_attribute('dir',dir)
    for id in ids:
     if not panels[id].count():dock(id)
    pref=prefs()
    for layout in ('side','top'):
     setLayout(locale,layout)
     boxes={id:panels[id].bounding_box() for id in ids}
     assert all(boxes.values()),boxes
     delta=abs(boxes[ids[0]]['y']-boxes[ids[1]]['y'])
     overlap=boxes[ids[0]]['x']+boxes[ids[0]]['width']>boxes[ids[1]]['x']+1
     pages=p.locator('.v85-pages-bar:visible')
     rec={'panels':ids,'arrangement':arrangement,'locale':locale,'layout':layout,'boxes':boxes,'topDelta':delta,'overlap':overlap,'prefsUnchanged':prefs()==pref,'pageUnchanged':page()==saved,'sqliteUnchanged':dbhash()==frozen,'legacyPagesHeaderVisible':pages.count()>0,'sharedPagesFrameCount':p.locator('[data-v16-panel=pages]').count(),'legacySlotCount':p.locator('.v283-pages-slot').count(),'pass':delta<=2 and not overlap and prefs()==pref and page()==saved and dbhash()==frozen}
     obs.append(rec);print(rec,flush=True)
     if arrangement=='normal' and locale=='fa':
      f=out/f'{pair[0]}-{layout}-fa.png';p.screenshot(path=str(f));photos[f.name]=hashlib.sha256(f.read_bytes()).hexdigest()
 assert not errors and not natives
 proof={'observations':obs,'photos':photos,'browser':b.version,'passed':sum(x['pass'] for x in obs),'total':len(obs),'pagesUnified':all(o['sharedPagesFrameCount']==1 and o['legacySlotCount']==0 for o in obs)}
 (out/'dock-matrix.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));print('RESULT',proof['passed'],proof['total'],flush=True)

 assert proof['pagesUnified'] and proof['passed']==proof['total']
