import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19190' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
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
 dock('toolbox')
 p.locator('[data-v13-type=image][data-v13-action=add]:visible').first.press('Enter')
 saved=snap(lambda d:any(o['type']=='image' for o in d['visualObjects']))
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 host=p.locator('[data-pb-runtime-host]');records=[]
 for locale in ('en','fa'):
  want='ltr' if locale=='en' else 'rtl'
  if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir',want)
  placeholder=canvas.locator('[data-pb-editor-image-empty]:visible').first
  expect(placeholder).to_have_text('No image selected' if locale=='en' else 'تصویر انتخاب نشده')
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if locale=='en' else 'پیش‌نمایش چاپ',exact=True)
  expect(dlg).to_be_visible()
  preview=dlg.locator('.v13-image-placeholder')
  print(locale,'preview placeholders',preview.count(),flush=True)
  assert preview.count()>0
  assert all(t=='تصویر انتخاب نشده' for t in preview.all_text_contents())
  assert dlg.locator('[data-pb-editor-image-empty]').count()==0
  p.screenshot(path=str(out/f'{locale}-preview.png'))
  invocations=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if locale=='en' else 'چاپ / PDF',exact=True).first
  expect(printer).to_be_visible(timeout=5000)
  pf=dlg.get_by_role('button',name='Preflight' if locale=='en' else 'پیش‌بررسی',exact=True)
  expect(pf).to_be_visible();pf.press('Enter')

  # Missing required image is an intentional preflight error. It must not be bypassed.
  p.wait_for_timeout(600)
  # The Ant Design status owns the visible preflight count.
  err=dlg.get_by_role('status').locator('strong').first
  expect(err).to_be_visible(timeout=25000)
  summary=err.inner_text()
  assert re.search(r'[1-9۱-۹][0-9۰-۹]*\s*(?:error|خطا)',summary,re.I),summary
  count=1
  detail=dlg.get_by_role('listitem').first.inner_text()
  assert ('not found in the project or public library' in detail if locale=='en' else 'کتابخانه' in detail),detail
  printer.press('Enter');p.wait_for_timeout(1200)
  assert p.evaluate('window.__pbTestPrintInvocations')==invocations
  # The preview retains the exact document text; editor-only marker is absent.
  assert dlg.locator('[data-pb-editor-image-empty]').count()==0
  print(locale,'preflight errors',count,summary,flush=True)
  p.screenshot(path=str(out/f'{locale}-preflight.png'))
  # Close any information alert if present without forcing print.
  if p.get_by_role('dialog').count()>1:
   close=p.get_by_role('dialog').last.get_by_role('button',name=re.compile('^(OK|باشه|تأیید|Close|بستن)$',re.I))
   if close.count():close.first.click()
  dlg.get_by_role('button',name=re.compile('^Close' if locale=='en' else '^بستن')).last.click()
  expect(dlg).not_to_be_visible()
  assert page()==saved and dbhash()==frozen
  records.append({'locale':locale,'previewText':'تصویر انتخاب نشده','preflightErrors':count,'printCalls':p.evaluate('window.__pbTestPrintInvocations')})
 (out/'empty-image-print-block-proof.json').write_text(json.dumps({'observations':records,'sqliteExact':dbhash()==frozen,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
