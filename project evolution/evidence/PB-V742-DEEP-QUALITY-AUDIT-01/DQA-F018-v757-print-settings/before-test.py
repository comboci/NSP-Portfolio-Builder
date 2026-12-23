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
 print('visible settings',p.locator('.v82-preflight:visible').count(),p.locator('.v82-preflight:visible').all_text_contents(),flush=True)
 print('visible headings',p.get_by_role('heading').all_text_contents(),flush=True)
 assert page()==model
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('native',natives,'errors',errors,flush=True)
 b.close()
