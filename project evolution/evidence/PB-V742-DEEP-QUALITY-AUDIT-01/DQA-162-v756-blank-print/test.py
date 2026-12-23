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
 assert len(page()['visualObjects'])==0
 frozen=dbhash();records=[]
 import subprocess
 from PIL import Image,ImageChops
 for lang in ['en','fa']:
  en=lang=='en'
  if not en:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True);expect(dlg).to_be_visible()
  art=dlg.locator('article[data-v13-page-id]');expect(art).to_have_count(1)
  assert art.locator('[data-v13-object-id]').count()==0
  p.screenshot(path=str(out/f'{lang}-blank-preview.png'))
  pf=dlg.get_by_role('button',name='Preflight' if en else 'پیش‌بررسی',exact=True);expect(pf).to_be_visible();pf.click()
  status=dlg.get_by_role('status');expect(status).to_be_visible(timeout=20000);p.wait_for_timeout(300)
  summary=status.inner_text();print(lang,'PREFLIGHT',summary,flush=True);p.screenshot(path=str(out/f'{lang}-blank-preflight.png'))
  inv=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+16;confirmed=0
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==inv:
   if warning.is_visible():
    btn=p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True)
    if btn.is_visible():btn.click();confirmed+=1
   p.wait_for_timeout(100)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1,(lang,summary)
  pdf=out/f'{lang}-blank.pdf';live=p.locator('body > #v37-print-snapshot.pb-standalone-print');assert live.count()==1
  p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True)
  p.evaluate("window.dispatchEvent(new Event('afterprint'))");dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click();expect(dlg).not_to_be_visible()
  info=subprocess.check_output(['pdfinfo',str(pdf)],text=True);assert re.search(r'^Pages:\s+1$',info,re.M)
  txt=subprocess.check_output(['pdftotext',str(pdf),'-'],text=True);assert not txt.strip(),txt
  subprocess.run(['pdftoppm','-f','1','-l','1','-png','-r','72','-singlefile',str(pdf),str(out/f'{lang}-blank-page')],check=True)
  im=Image.open(out/f'{lang}-blank-page.png').convert('RGB')
  bbox=ImageChops.difference(im,Image.new('RGB',im.size,'white')).getbbox();assert bbox is None,bbox
  assert dbhash()==frozen and len(page()['visualObjects'])==0
  records.append({'locale':lang,'preflightSummary':summary,'warningsConfirmed':confirmed,'pageCount':1,'pixelsWhite':True,'pdfSHA':hashlib.sha256(pdf.read_bytes()).hexdigest(),'sqliteExact':True})
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'blank-print-proof.json').write_text(json.dumps({'version':'V756','records':records,'pageErrors':errors,'nativeDialogs':natives,'sqliteExact':digest()==frozen if False else dbhash()==frozen},ensure_ascii=False,indent=2)+'\n')
 print('PASS BLANK PRINT',flush=True);b.close()
