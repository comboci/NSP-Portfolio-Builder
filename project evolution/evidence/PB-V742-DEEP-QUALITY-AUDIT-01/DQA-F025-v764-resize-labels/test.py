import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18990' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V764',exact=True).first).to_be_visible(timeout=30000)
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




 errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))






 panel=p.locator('[data-v16-panel=properties]:visible')
 tool=p.locator('[data-v13-type=shape][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.press('Enter');initial=snap(lambda a:len(a['visualObjects'])==1)['visualObjects'][0];oid=initial['id']
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 panel.get_by_role('tab',name='General',exact=True).press('Enter')
 def o():return next(x for x in page()['visualObjects'] if x['id']==oid)
 def obj():return canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible').first
 def num(key,value):
  raw=panel.locator(f'[data-v13-property={key}]');field=raw if raw.is_visible() else panel.locator(f'[data-v13-property={key}] + .pb-ant-island').get_by_role('spinbutton')
  expect(field).to_be_visible();field.fill(str(value));field.press('Enter');field.press('Tab');snap(lambda a:any(x['id']==oid and abs((x.get(key) or 0)-value)<.01 for x in a['visualObjects']))
 # Start centrally so rotation and resize remain inside page.
 num('x',160);num('y',200);num('w',180);num('h',120);p.locator('[data-pb-storage-state=saved]').wait_for();before=page()
 # Real pointer drag on east resize handle, compare against measured CSS scale.
 p.mouse.move(1050,600);obj().click();handle=obj().locator('[data-v13-resize=e]');expect(handle).to_be_visible()
 dirs={'nw':('بالا چپ','top left'),'n':('بالا','top'),'ne':('بالا راست','top right'),'e':('راست','right'),'se':('پایین راست','bottom right'),'s':('پایین','bottom'),'sw':('پایین چپ','bottom left'),'w':('چپ','left')}
 def titles(en):
  d={}
  for k,(fa,eng) in dirs.items():
   e=obj().locator(f'[data-v13-resize="{k}"]')
   wanted='Resize from '+eng if en else 'تغییر اندازه از '+fa
   expect(e).to_have_attribute('title',wanted)
   d[k]=e.get_attribute('title')
  return d
 titleEn=titles(True)
 hb=handle.bounding_box();ob=obj().bounding_box();scale=ob['width']/180
 print('HANDLE',hb,'OBJECT',ob,'SCALE',scale,'HIT',handle.evaluate('e=>{const r=e.getBoundingClientRect();const root=e.getRootNode();const q=root.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {target:q?.outerHTML?.slice(0,450),handle:e.outerHTML,pointer:getComputedStyle(e).pointerEvents,overflow:getComputedStyle(e.parentElement).overflow,root:root.nodeName}}'),flush=True);p.screenshot(path=str(out/'pointer-before.png'))
 p.mouse.move(hb['x']+hb['width']/2,hb['y']+hb['height']/2);p.wait_for_timeout(500);p.keyboard.down('Alt');p.mouse.down();p.mouse.move(hb['x']+hb['width']/2+40*scale,hb['y']+hb['height']/2,steps=12);p.mouse.up();p.keyboard.up('Alt')
 p.wait_for_timeout(1500);print('AFTER',o(),flush=True);p.screenshot(path=str(out/'pointer-after.png'));resized=snap(lambda a:any(x['id']==oid and abs(x['w']-220)<2 for x in a['visualObjects']))
 result=o();assert abs(result['w']-220)<2 and result['x']==160 and result['y']==200 and result['h']==120,result
 p.locator('[data-pb-storage-state=saved]').wait_for();titleAfter=titles(True);p.screenshot(path=str(out/'pointer-en.png'));frozen=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert page()==resized and dbhash()==frozen;titleFa=titles(False);p.screenshot(path=str(out/'pointer-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');titleAgain=titles(True);assert titleAgain==titleEn==titleAfter and dbhash()==frozen
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'pointer-proof.json').write_text(json.dumps({'version':'V764','before':before,'after':resized,'scale':scale,'expectedWidth':220,'actualWidth':result['w'],'titlesEN':titleEn,'titlesAfterResize':titleAfter,'titlesFA':titleFa,'titlesENAgain':titleAgain,'localeSQLiteExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS POINTER RESIZE',flush=True);b.close()
