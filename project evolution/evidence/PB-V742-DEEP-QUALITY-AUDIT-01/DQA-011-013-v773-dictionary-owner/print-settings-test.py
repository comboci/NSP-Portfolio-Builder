import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19290' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V773',exact=True).first).to_be_visible(timeout=30000)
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
 tool.first.click();model=snap(lambda d:len(d['visualObjects'])==1)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300);model=page();p.screenshot(path=str(out/'after-navigation.png'))
 if not p.locator('.v223-pf-tools > summary:visible').count():p.locator('.pb-project-link').first.click()
 more=p.locator('.v223-pf-tools > summary:visible').first
 expect(more).to_be_visible()
 more.click();p.get_by_role('button',name='Print / PDF',exact=True).first.click()
 def wait_print():
  limit=time.monotonic()+20
  while time.monotonic()<limit and not p.locator('body > #v37-print-snapshot.pb-standalone-print').count():
   warning=p.get_by_text(re.compile('print preflight warning|continue printing',re.I)).last
   if warning.is_visible():
    btn=p.get_by_role('dialog').last.get_by_role('button',name='Confirm',exact=True)
    if btn.is_visible():btn.click()
   p.wait_for_timeout(100)
  expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
 wait_print();p.pdf(path=str(out/'project-list-original.pdf'),prefer_css_page_size=True,print_background=True)
 p.evaluate("window.dispatchEvent(new Event('afterprint'))")
 p.screenshot(path=str(out/'project-list-print-settings-en.png'))

 import fitz
 from PIL import Image,ImageChops
 records=[]
 def opts():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0]).get('printOptions',{})
 def waitopt(key,value):
  deadline=time.monotonic()+10
  while time.monotonic()<deadline:
   if opts().get(key)==value:return
   p.wait_for_timeout(100)
  raise AssertionError((key,value,opts()))
 def check_ui(lang):
  en=lang=='en'
  heading='Preview entire document — Version 773' if en else 'پیش‌نمایش کل سند — نسخه ۷۷۳'
  expect(p.get_by_role('heading',name=heading,exact=True)).to_be_visible()
  for text in (['Professional print and browser PDF preflight','Image quality target','Physical punch side (inside trim)','Punch clearance (mm)','Extend solid background beyond trim','Bleed per edge (mm)'] if en else ['پیش‌بررسی چاپ حرفه‌ای و PDF مرورگر','هدف کیفیت تصویر','جهت فیزیکی پانچ (داخل خط برش)','فاصلهٔ پانچ (میلی‌متر)','بزرگ‌تر کردن برگه با امتداد رنگ تخت','اضافه‌برش از هر لبه (میلی‌متر)']):
   expect(p.get_by_text(text,exact=True).and_(p.locator(":visible")).first).to_be_visible()
  help=p.locator('[data-pb-print-help]:visible');expect(help).to_have_count(1)
  assert help.evaluate('n=>!!n.closest(".pb-content")')
  assert p.locator('.pb-workspace').evaluate('n=>n.getBoundingClientRect().width')>1000
  btn=p.get_by_role('button',name='Check print errors' if en else 'بررسی خطاهای چاپ',exact=True)
  btn.click();status=p.locator('.ant-alert-success:visible').filter(has_text='Print preflight: 0 errors, 0 warnings' if en else 'پیش‌بررسی چاپ: ۰ خطا و ۰ هشدار')
  expect(status).to_be_visible(timeout=20000)
  expect(status.get_by_text('No detectable issues were found. Check the printed result in the destination application.' if en else 'خطای قابل‌تشخیصی در این بررسی پیدا نشد. بررسی نتیجه چاپ در نرم‌افزار مقصد همچنان لازم است.',exact=True)).to_be_visible()
  assert not p.get_by_text(re.compile('Unknown command|فرمان شناخته نشد')).count();p.screenshot(path=str(out/f'{lang}-print-settings-success.png'))
 check_ui('en')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 check_ui('fa')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 # Actual projected form controls, not direct function invocations.
 print('inputs',p.get_by_role('spinbutton').count(),'combos',p.get_by_role('combobox').count(),flush=True)
 margin=p.get_by_label('Safe print margin (mm)',exact=True)
 margin.fill('15');margin.press('Tab');waitopt('safeMarginMm',15)
 p.get_by_role('combobox',name='Image quality target',exact=True).press('ArrowDown');p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').filter(has_text=re.compile(r'^300 DPI$')).click();waitopt('qualityDpi',300)
 binder=p.get_by_role('combobox',name='Physical punch side (inside trim)',exact=True);binder.press('ArrowDown');expect(p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').filter(has_text=re.compile(r'^Off$'))).to_be_visible();p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').filter(has_text=re.compile(r'^Left$')).click();waitopt('binderSide','left')
 # The native projection commits via visible checkbox click.
 bleed=p.get_by_label('Bleed per edge (mm)',exact=True)
 bleed.fill('3');bleed.press('Tab');waitopt('bleedMm',3)
 check=p.get_by_role('checkbox',name='Extend solid background beyond trim',exact=True)
 expect(check).to_be_visible();check.check();waitopt('bleedEnabled',True)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 print('print options',opts(),flush=True)
 assert page()==model
 record_before=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 expect(p.get_by_role('heading',name='پیش‌نمایش کل سند — نسخه ۷۷۳',exact=True)).to_be_visible()
 p.screenshot(path=str(out/'fa-print-options-bleed.png'))
 assert dbhash()==record_before
 # Test actual fresh preflight and Print/PDF after saved setting change.
 for lang in ['fa','en']:
  en=lang=='en'
  if en:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
  trigger=p.get_by_role('button',name='Print / Save PDF' if en else 'چاپ / ذخیره PDF',exact=True)
  expect(trigger).to_be_visible();trigger.click()
  until=time.monotonic()+20
  while time.monotonic()<until and not p.locator('body > #v37-print-snapshot.pb-standalone-print').count():
   warn=p.get_by_role('dialog').last
   if warn.count() and warn.is_visible():
    confirm=warn.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True)
    if confirm.is_visible():confirm.click()
   p.wait_for_timeout(100)
  expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
  pdf=out/f'{lang}-bleed.pdf';p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
  p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  with fitz.open(pdf) as d:
   assert len(d)==1
   size=[d[0].rect.width,d[0].rect.height]
   print(lang,'BLEED SIZE',size,flush=True)
   assert all(abs(pt*25.4/72-mm)<1 for pt,mm in zip(size,[216,303])),size
   picture=out/f'{lang}-bleed.png';d[0].get_pixmap().save(picture)
   records.append({'lang':lang,'points':size,'sha':hashlib.sha256(pdf.read_bytes()).hexdigest()})
  assert dbhash()==record_before and page()==model
 assert ImageChops.difference(Image.open(out/'en-bleed.png'),Image.open(out/'fa-bleed.png')).getbbox() is None
 assert not p.get_by_text(re.compile('Unknown command|فرمان شناخته نشد')).count()
 assert not errors and not natives
 (out/'print-settings-proof.json').write_text(json.dumps({'version':'V773','options':opts(),'pdfRecords':records,'localeSwitchExact':True,'pageExact':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS SETTINGS',flush=True);b.close()
