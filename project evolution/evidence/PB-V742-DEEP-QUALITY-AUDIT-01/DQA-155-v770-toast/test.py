import os,json,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18998' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
fixture=out/'synthetic-truncated.json';fixture.write_text('{"app":"NSP Portfolio Builder",')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 frozen=dbhash();found={}
 for locale in ('en','fa'):
  if locale=='fa':
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  opener=p.get_by_role('button',name='Open a JSON or ZIP project file' if locale=='en' else 'ورود فایل پروژه JSON یا ZIP به سرور',exact=True)
  expect(opener).to_be_visible()
  with p.expect_file_chooser() as fc:opener.click()
  fc.value.set_files(fixture)
  toast=p.locator('.ant-message-notice:visible').last;expect(toast).to_be_visible(timeout=8000)
  found[locale]=toast.inner_text();print(locale,'ERROR',found[locale],flush=True)
  assert found[locale]==('Project import failed: The file is not valid JSON.' if locale=='en' else 'ورود پروژه انجام نشد: محتوای JSON معتبر نیست.')
  p.screenshot(path=str(out/f'json-import-error-{locale}.png'))
  assert dbhash()==frozen
  expect(toast).not_to_be_visible(timeout=10000)
 assert not errors and not natives
 proof={'task':'DQA-155','version':'V770','scope':'Actual truncated synthetic JSON project input, error toast EN/FA and SQLite unchanged; stable localized syntax error and no raw parser payload.','sourceExact':True,'sqliteExact':True,'browser':b.version,'messages':found,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'json-import-error-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('JSON ERROR OBSERVED',flush=True);b.close()
