import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19242' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
version=int(os.environ['TEST_VERSION']);names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];transitions=[];errors=[];natives=[]
def save():
 (out/'browser-proof.json').write_text(json.dumps({'version':version,'scope':'Pairwise initial layouts from synthetic saved preference fixture; live language and menu changes, tab and flyout clicks, separate real user operations; not exhaustive reachability.','cases':rows,'transitions':transitions,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text(f'V{version}',exact=True).first).to_be_visible(timeout=15000)
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('dir')!='ltr':p.keyboard.press('Alt+Shift+L')
  # If previously top, restore side via public Appearance.
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')=='top':layout('en','side')
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  p.locator('[data-pb-storage-state=saved]').wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  p.locator('.pb-project-link').first.click()
  p.get_by_role('button',name='Open',exact=True).first.click()
  expect(p.locator('.v16-empty-dock-grid')).to_be_visible()
  expect(p.locator('[data-v16-panel]')).to_have_count(1)

 nav()
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 panel=p.locator('[data-v16-panel=pages]');edge=p.locator('[data-v16-edge=pages]');restore=p.locator('[data-v16-empty-restore=pages]');header=panel.locator('.v16-tool-title')
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L')
  expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
  expect(panel).to_be_visible();expect(header.locator('[data-v16-pin=pages]')).to_have_attribute('aria-pressed','true')
  assert p.locator('[data-v16-tab=pages]:visible').count()==0 and header.locator('[data-v219-close=pages]:visible').count()==1 and header.locator('[data-v137-action=new-page]:visible').count()==1
  p.screenshot(path=str(out/f'{lang}-empty-pinned.png'))
  header.locator('[data-v219-close=pages]').press('Enter');expect(panel).not_to_be_visible()
  print('RESTORE GEOMETRY',restore.evaluate("(e)=>{let a=[];while(e&&e.nodeType===1){const r=e.getBoundingClientRect(),s=getComputedStyle(e);a.push({tag:e.tagName,c:e.className,w:r.width,h:r.height,x:r.x,y:r.y,hidden:e.hidden,display:s.display,visibility:s.visibility});e=e.parentElement}return a}"),flush=True)
  p.screenshot(path=str(out/f'{lang}-empty-closed.png'))
  visibleRestore=p.get_by_role('button',name='Show pages' if lang=='en' else 'نمایش صفحات',exact=True)
  expect(visibleRestore).to_be_visible()
  print('RESTORE FOCUS',visibleRestore.evaluate('(e)=>({focused:e.getRootNode().activeElement===e,html:e.outerHTML})'),flush=True)
  expect(visibleRestore).to_be_focused()
  assert not restore.get_attribute('data-pb-original')
  visibleRestore.press('Enter');expect(panel).to_be_visible();expect(visibleRestore).not_to_be_visible();expect(header.locator('[data-v16-pin=pages]')).to_be_focused()
  header.locator('[data-v16-pin=pages]').press('Enter');expect(edge).to_be_visible();expect(edge).to_be_focused()
  p.keyboard.press('Escape');expect(panel).not_to_be_visible();edge.press('Enter');expect(panel).to_be_visible()
  expect(header.locator('[data-v16-pin=pages]')).to_have_attribute('aria-pressed','false')
  p.screenshot(path=str(out/f'{lang}-empty-flyout.png'))
  header.locator('[data-v16-pin=pages]').press('Enter');expect(panel).to_be_visible();expect(header.locator('[data-v16-pin=pages]')).to_have_attribute('aria-pressed','true')
  assert dbhash()==frozen
  rows.append({'lang':lang,'singleHeader':True,'closeRestoreFocus':True,'edgeEscapeReopen':True,'repin':True,'sqliteExact':True});save()
 # Verify the same Add control transitions from empty workspace to actual editor.
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 header.locator('[data-v137-action=new-page]').press('Enter')
 expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible(timeout=15000)
 expect(p.locator('[data-v16-panel]')).to_have_count(5)
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 assert dbhash()!=frozen
 p.screenshot(path=str(out/'created-page.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 print('EMPTY PAGES REGRESSION PASS',flush=True);b.close()
