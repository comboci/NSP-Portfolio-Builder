import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19160' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V742',exact=True).first).to_be_visible(timeout=15000)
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
 frozen=dbhash();rows=[];host=p.locator('[data-pb-runtime-host]')
 for size in [(1920,1080),(390,844)]:
  p.set_viewport_size({'width':size[0],'height':size[1]})
  for lang in ('en','fa'):
   want='ltr' if lang=='en' else 'rtl'
   if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
   expect(host).to_have_attribute('dir',want)
   zoom=p.locator('.v284-zoom-menu>summary:visible')
   expect(zoom).to_be_visible();zoom.click()
   popup=p.locator('.v284-zoom-menu[open]>.v284-menu-body:visible')
   expect(popup).to_be_visible()
   data=popup.evaluate("""e=>({dir:getComputedStyle(e).direction,rect:{left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right},buttons:[...e.querySelectorAll('button')].map(b=>({text:b.innerText,dir:getComputedStyle(b).direction,align:getComputedStyle(b).textAlign,labels:[...b.querySelectorAll('.v284-action-label')].map(l=>({text:l.innerText,dir:getComputedStyle(l).direction,align:getComputedStyle(l).textAlign}))}))})""")
   assert data['dir']==want and all(x['dir']==want and x['align']=='start' for x in data['buttons']),data
   assert 0<=data['rect']['left'] and data['rect']['right']<=size[0]
   assert p.locator('.v284-toolbar .v92-view-controls:visible').evaluate("e=>getComputedStyle(e).direction")=='ltr'
   print(size,lang,data,flush=True)
   rows.append({'lang':lang,'viewport':size,'popup':data,'expected':want})
   p.screenshot(path=str(out/f'{lang}-{size[0]}-zoom.png'))
   zoom.click();assert dbhash()==frozen
 (out/'zoom-direction-proof.json').write_text(json.dumps({'observations':rows,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
