import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18944' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=30000)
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
 add=p.get_by_role('button',name='Add page',exact=True).first
 add.press('Enter')
 thumbs=p.locator('.v85-page-item[data-v85-page]:visible')
 expect(thumbs).to_have_count(2)
 first,second=thumbs.evaluate_all('es=>es.map(e=>e.dataset.v85Page)')
 assert first==pg
 def activate(pid):
  thumbs.locator(f'xpath=self::*[@data-v85-page="{pid}"]').press('Enter')
  expect(p.locator('[data-v287-active=true]:visible').first).to_have_attribute('data-v287-page',pid)
 activate(first)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 def model(pid=None):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   if not pid:return w
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next(x for x in w['pages'] if x['id']==pid)
 def poll(fn):
  for i in range(120):
   r=fn()
   if r:return r
   p.wait_for_timeout(70)
  raise AssertionError('no expected persistence')
 def openNumber():
  tool=p.locator('button[data-number-tool]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  form=p.locator('[data-number-properties]:visible')
  expect(form).to_be_visible();return form
 # Two distinct named definitions assigned to different actual pages.
 natives=[];p.on('dialog',lambda a:(natives.append({'type':a.type,'message':a.message}),a.dismiss()))
 def create(name):
  form=openNumber();form.get_by_role('textbox',name='نام',exact=True).fill(name)
  form.get_by_role('button',name='ذخیره',exact=True).press('Enter')
  return poll(lambda:next((v for v in model().get('pageNumberControls',[]) if v['name']==name),None))
 A=create('QA شماره A');assert model(first)['pageNumberControlId']==A['id']
 activate(second);B=create('QA شماره B');assert model(second)['pageNumberControlId']==B['id'] and A['id']!=B['id']
 assert len(model()['pageNumberControls'])==2
 def mark(pid,item):
  return p.locator(f'[data-v13-canvas-host] article[data-v13-page-id="{pid}"] [data-v13-object-id="shared-page-number-{item["id"]}"]:visible')
 expect(mark(second,B)).to_be_visible()
 p.screenshot(path=str(out/'number-two-definitions.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 tray=p.locator('[data-nsp-tray]:visible')
 def edit(item):
  tray.locator('[data-nsp-page-number="'+item['id']+'"]:visible').press('Enter')
  form=p.locator('[data-number-properties]:visible');expect(form).to_be_visible();return form
 # Distinct formatting on B, independent from A or the UI locale.
 form=edit(B)
 digits=form.locator('select[name=pageNumberDigits]')
 if digits.is_visible():digits.select_option('fa')
 else:
  form.locator('select[name=pageNumberDigits] + .pb-ant-island').get_by_role('combobox').press('Enter')
  p.locator('.ant-select-dropdown:visible').get_by_text('Persian — ۱۲۳',exact=True).click()
 position=form.locator('select[name=pageNumberPosition]')
 if position.is_visible():position.select_option('top-left')
 else:
  form.locator('select[name=pageNumberPosition] + .pb-ant-island').get_by_role('combobox').press('Enter')
  p.locator('.ant-select-dropdown:visible').get_by_text('Top left',exact=True).click()
 form.get_by_role('button',name='Save',exact=True).press('Enter')
 revised=poll(lambda:next((x for x in model()['pageNumberControls'] if x['id']==B['id'] and x['pageNumberDigits']=='fa' and x['pageNumberPosition']=='top-left'),None))
 assert next(x for x in model()['pageNumberControls'] if x['id']==A['id'])==A
 expect(mark(second,B)).to_have_text('۲')
 p.screenshot(path=str(out/'number-second-persian-digit-en.png'))
 activate(first);expect(mark(first,A)).to_have_text('1')
 p.screenshot(path=str(out/'number-first-english-digit-en.png'))
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();firstModel=model(first);secondModel=model(second)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 expect(mark(first,A)).to_have_text('1')
 assert dbhash()==frozen and model(first)==firstModel and model(second)==secondModel
 trigger=p.locator('[data-v222-print-preview]:visible')
 if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
 trigger.press('Enter')
 preview=p.get_by_role('dialog',name='پیش‌نمایش چاپ',exact=True);expect(preview).to_be_visible()
 expect(preview.locator(f'article[data-v13-page-id="{first}"] [data-v13-object-id="shared-page-number-{A["id"]}"]')).to_have_text('1')
 expect(preview.locator(f'article[data-v13-page-id="{second}"] [data-v13-object-id="shared-page-number-{B["id"]}"]')).to_have_text('۲')
 p.screenshot(path=str(out/'number-mixed-format-preview-fa.png'))
 assert dbhash()==frozen and not natives
 import fitz
 inv=p.evaluate('window.__pbTestPrintInvocations');printer=preview.locator('[data-v222-print-from-preview]:visible')
 if not printer.count():printer=preview.get_by_role('button',name='چاپ / PDF',exact=True).first
 printer.click();end=time.monotonic()+25
 while time.monotonic()<end and p.evaluate('window.__pbTestPrintInvocations')==inv:
  warn=p.get_by_role('dialog').last
  if warn.count() and warn.is_visible():
   btn=warn.get_by_role('button',name=re.compile(r'^(Confirm|تأیید)$'))
   if btn.count() and btn.is_visible():btn.click()
  p.wait_for_timeout(100)
 assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
 expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
 pdf=out/'number-mixed.pdf';p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))")
 with fitz.open(pdf) as doc:
  assert len(doc)==2
  texts=[page.get_text().strip() for page in doc];print('PDF text',texts,flush=True);assert '1' in texts[0] and '۲' in texts[1]
  for i,pg in enumerate(doc):pg.get_pixmap().save(out/f'number-page-{i+1}.png')
 assert dbhash()==frozen and model(first)==firstModel and model(second)==secondModel and not natives
 (out/'number-pdf-proof.json').write_text(json.dumps({'version':'V760','pages':2,'texts':texts,'numberIds':[A['id'],B['id']],'pdfSHA':hashlib.sha256(pdf.read_bytes()).hexdigest(),'sqliteExact':True,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS PAGE NUMBER PDF',flush=True);b.close()
