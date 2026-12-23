import os,json,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
malformed=base/'pb-release754-embedded-pdf/malformed-layer-order.zip'
valid=base/'pb-release754-embedded-pdf/synthetic-embedded.zip'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 for _ in range(root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 frozen=digest();records=[]
 def import_zip(file):
  op=p.locator('[data-v277-open-project]:visible')
  if not op.count():op=p.get_by_role('button',name='Open a JSON or ZIP project file' if p.locator('[data-pb-runtime-host]').get_attribute('dir')=='ltr' else 'ورود فایل پروژه JSON یا ZIP به سرور',exact=True)
  if not op.count():op=p.locator('button').filter(has_text='Open project' if p.locator('[data-pb-runtime-host]').get_attribute('dir')=='ltr' else 'باز کردن پروژه').first
  expect(op).to_be_visible()
  with p.expect_response(lambda r:'/api/v1/transport/zip/import' in r.url) as resp:
   with p.expect_file_chooser() as fc:op.click()
   fc.value.set_files(file)
  assert resp.value.status==200,resp.value.status
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  import_zip(malformed)
  expected='Project import failed: Page order contains an invalid composite identifier.' if lang=='en' else 'ورود پروژه انجام نشد: صفحه؛ ترتیب شناسهٔ ترکیبی معتبر ندارد.'
  notice=p.get_by_text(expected,exact=True);expect(notice).to_be_visible(timeout=15000);p.screenshot(path=str(out/f'{lang}-malformed-rejected.png'))
  assert digest()==frozen and not p.get_by_role('button',name='QA Embedded PDF fixture',exact=True).count()
  records.append({'locale':lang,'notice':notice.inner_text(),'sqliteExact':True,'httpZipDecode':200})
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 import_zip(valid)
 link=p.get_by_role('button',name='QA Embedded PDF fixture',exact=True);expect(link).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'valid-import.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'import-order-proof.json').write_text(json.dumps({'version':'V767','records':records,'validProjectImported':True,'sqliteUnchangedOnRejection':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS IMPORT ORDER LOCALE',flush=True);b.close()
