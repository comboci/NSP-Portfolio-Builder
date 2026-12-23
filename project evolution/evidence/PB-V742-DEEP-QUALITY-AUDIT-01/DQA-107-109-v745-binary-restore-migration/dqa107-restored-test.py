import os,json,sqlite3,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19240' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
asset=json.loads((base/'pb-release745-dqa107-asset/asset-proof.json').read_text())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
before=digest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.goto(origin+'/');p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000)
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for()
 for _ in range(r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click()
 p.locator('main.pb-content').get_by_role('button',name='Open',exact=True).nth(1).click()
 canvas=p.locator('[data-v13-canvas-host]');expect(canvas.locator('article:visible').first).to_have_attribute('data-v13-page-id',asset['pageB'])
 display=canvas.get_by_role('img',name='QA Portfolio link عکس مشترک.png',exact=True);expect(display).to_be_visible()
 result=display.evaluate("""async e=>{const href=e instanceof HTMLImageElement?e.src:e.querySelector('image')?.getAttribute('href');if(!href)throw Error('Missing local asset');const u=new URL(href,location.href);if(u.origin!==location.origin&&!href.startsWith('data:image/png;'))throw Error('Unexpected nonlocal image URL');const image=new Image();image.src=href;await image.decode();return [image.naturalWidth,image.naturalHeight]}""")
 assert result==[26,19] and digest()==before
 p.screenshot(path=str(out/'restored-actual-image.png'))
 proof={'task':'DQA-108 actual restored asset page','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','actualPageId':asset['pageB'],'renderedImageDimensions':result,'sqliteUnchanged':True,'photoSHA256':hashlib.sha256((out/'restored-actual-image.png').read_bytes()).hexdigest()}
 (out/'restore-ui-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True);b.close()
