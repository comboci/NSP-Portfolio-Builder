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
 c.add_init_script("window.__qaXss=0; window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V758',exact=True).first).to_be_visible(timeout=30000)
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


 import fitz
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as q:
   row=q.execute("SELECT PagePayload FROM PB_Page WHERE Id=?",(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next((page for pf in json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0])['portfolios'] for page in pf['pages'] if page['id']==pid),None)
 def models_now():
  return {f["id"]:[page_at(pg["id"]) for pg in f["pages"]] for f in catalog()["portfolios"]}
 def wait(pred):
  end=time.monotonic()+15
  while time.monotonic()<end:
   v=pred()
   if v:return v
   p.wait_for_timeout(80)
  raise AssertionError('wait failed')
 def add_text(marker):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.click()
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick()
  edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  pid=article.get_attribute('data-v13-page-id')
  return wait(lambda:next((obj for obj in (page_at(pid) or {}).get('visualObjects',[]) if obj.get('text')==marker),None))
 def save_return():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300)

 marker='QA-SAFE <svg data-qa-xss="1" onload="window.__qaXss=1"></svg> پایان'
 name='QA-NAME <svg data-qa-xss="2" onload="window.__qaXss=2"></svg>'
 def safe():
  assert p.evaluate('window.__qaXss')==0
  assert p.locator('svg[data-qa-xss]').count()==0
  assert not errors and not natives
 first=catalog()['activePortfolioId'];ao=add_text(marker)
 obj=canvas.locator(f'[data-v13-object-id="{ao["id"]}"].v13-is-selected:visible')
 handle=obj.locator('[data-v13-resize="se"]');expect(handle).to_be_visible()
 box=handle.bounding_box();assert box
 x=box['x']+box['width']/2;y=box['y']+box['height']/2
 p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+185,y+140,steps=10);p.mouse.up()
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 p.screenshot(path=str(out/'designer-literal-en.png'));safe();save_return()
 assert marker==next(o['text'] for pp in models_now()[first] for o in pp['visualObjects'] if o['id']==ao['id'])
 p.get_by_role('button',name='+ Portfolio',exact=True).first.click()
 dlg=p.get_by_role('dialog').last
 dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill(name)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 second=wait(lambda:next((x['id'] for x in catalog()['portfolios'] if x['name']==name),None));safe()
 expect(p.get_by_text(name,exact=True).first).to_be_visible();p.screenshot(path=str(out/'portfolio-literal-en.png'))
 frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 expect(p.get_by_text(name,exact=True).first).to_be_visible();safe();assert dbhash()==frozen;p.screenshot(path=str(out/'portfolio-literal-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 p.locator('.v223-pf-tools > summary:visible').first.click();p.get_by_role('button',name='Print / PDF',exact=True).first.click()
 deadline=time.monotonic()+25
 while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==0:
  warn=p.get_by_role('dialog').last
  if warn.count() and warn.is_visible():
   btn=warn.get_by_role('button',name='Confirm',exact=True)
   if btn.is_visible():btn.click()
  p.wait_for_timeout(100)
 if p.evaluate('window.__pbTestPrintInvocations')!=1:
  p.screenshot(path=str(out/'print-block.png'));print('print notices',p.get_by_role('dialog').all_text_contents(),p.locator('.ant-alert:visible').all_text_contents(),flush=True)
 assert p.evaluate('window.__pbTestPrintInvocations')==1
 expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
 safe();pdf=out/'literal.pdf';p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))")
 expect(p.locator('[data-pb-print-document-preview]:visible')).to_contain_text(marker);safe()
 p.screenshot(path=str(out/'literal-print-preview.png'))
 with fitz.open(pdf) as d:
  txt=''.join(z.get_text() for z in d);print('PDF TEXT',repr(txt),flush=True);assert 'QA-SAFE' in txt
  d[0].get_pixmap().save(out/'literal-pdf.png')
 assert dbhash()==frozen and catalog()['activePortfolioId']==first
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'xss-proof.json').write_text(json.dumps({'version':'V758','authoredPortfolioName':name,'authoredObjectText':marker,'executedMarker':p.evaluate('window.__qaXss'),'parsedProbeNodes':p.locator('svg[data-qa-xss]').count(),'sqliteExactAfterLocaleAndPrint':True,'pdfExtractedText':txt,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS LITERAL HTML PROBE',flush=True);b.close()
