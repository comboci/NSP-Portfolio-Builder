import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V756',exact=True).first).to_be_visible(timeout=30000)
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

 tool=p.locator('[data-v13-type=shape][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.click()
 model=snap(lambda d:len(d['visualObjects'])==1)
 obj=model['visualObjects'][0]
 oid=obj['id']
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()
 import fitz
 from PIL import Image,ImageChops
 records=[];images=[]
 zoom=p.locator('[data-v92-zoom]:visible').first
 def set_zoom(action,target):
  ctl=p.locator(f'[data-v92-action={action}]:visible').first
  for count in range(10):
   if zoom.inner_text().strip()==target:break
   ctl.click()
  expect(zoom).to_have_text(target)
 for index,(lang,target) in enumerate([('en','50%'),('en','200%'),('fa','50%'),('fa','200%')]):
  en=lang=='en'
  if index==2:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  set_zoom('zoom-out' if target=='50%' else 'zoom-in',target)
  p.screenshot(path=str(out/f'{lang}-{target[:-1]}-designer.png'))
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True);expect(dlg).to_be_visible()
  inv=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+16
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==inv:
   if warning.is_visible():
    btn=p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True)
    if btn.is_visible():btn.click()
   p.wait_for_timeout(100)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
  live=p.locator('body > #v37-print-snapshot.pb-standalone-print')
  expect(live).to_have_count(1)
  p.emulate_media(media='print')
  diagnostic=live.evaluate("""(el,oid)=>{let a=el.querySelector('article'),s=a.querySelector('.v13-page-surface'),o=a.querySelector('[data-v13-object-id="'+oid+'"]'),r=o.getBoundingClientRect(),ar=a.getBoundingClientRect();return {article:ar.toJSON(),surface:s.getBoundingClientRect().toJSON(),object:r.toJSON(),physicalScale:a.style.getPropertyValue('--v13-print-scale'),logicalWidth:a.style.getPropertyValue('--v13-width'),logicalHeight:a.style.getPropertyValue('--v13-height')}}""",oid)
  pdf=out/f'{lang}-{target[:-1]}.pdf';p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True,scale=1)
  p.emulate_media(media='screen');p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click();expect(dlg).not_to_be_visible()
  expect(zoom).to_have_text(target)
  assert dbhash()==frozen and page()==model
  with fitz.open(pdf) as doc:
   assert len(doc)==1
   pg0=doc[0];size=[pg0.rect.width,pg0.rect.height];assert abs(size[0]*25.4/72-210)<1 and abs(size[1]*25.4/72-297)<1,size
   paths=[d for d in pg0.get_drawings() if d.get('fill') and min(d['fill'])<.95]
   assert paths,pg0.get_drawings()
   box=paths[-1]['rect'];expected=diagnostic['object'];article=diagnostic['article'];x=expected['x']-article['x'];y=expected['y']-article['y'];coords=[x*.75,y*.75,(x+expected['width'])*.75,(y+expected['height'])*.75]
   print(lang,target,'PDF',list(box),'CSS',coords, 'physicalScale',diagnostic['physicalScale'],'article',diagnostic['article'],flush=True)
   assert all(abs(a-b)<1.6 for a,b in zip(box,coords)),(list(box),coords)
   pix=pg0.get_pixmap();png=out/f'{lang}-{target[:-1]}-pdf.png';pix.save(png);images.append(Image.open(png).convert('RGB'))
   records.append({'lang':lang,'designerZoom':target,'pdfPagePoints':size,'pdfShapeRectPoints':list(box),'cssExpectedPoints':coords,'scale':diagnostic['physicalScale'],'sqliteExact':True})
 assert all(ImageChops.difference(images[0],im).getbbox() is None for im in images[1:])
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'print-scale-proof.json').write_text(json.dumps({'version':'V756','records':records,'pageErrors':errors,'nativeDialogs':natives,'pixelIdentical':True,'browserNativePrintDialog':'NOT_RUN'},ensure_ascii=False,indent=2)+'\n')
 print('PASS PRINT SCALE',flush=True);b.close()
