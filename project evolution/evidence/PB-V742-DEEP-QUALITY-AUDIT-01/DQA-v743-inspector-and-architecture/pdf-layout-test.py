import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19192' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V743',exact=True).first).to_be_visible(timeout=15000)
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
 p.keyboard.press('Alt+Shift+L')
 expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 def rendered(pid):return art.locator(f'[data-v13-object-id="{pid}"].v13-editable:visible').first
 def addAuthored(text):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  x=art.locator('[data-v13-object-id].v13-is-selected').first
  expect(x).to_be_visible();oid=x.get_attribute('data-v13-object-id')
  r=rendered(oid);r.dblclick();e=art.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused();e.fill(text);e.press('Control+Enter')
  return next(o for o in snap(lambda a:any(o['id']==oid and o.get('text')==text for o in a['visualObjects']))['visualObjects'] if o['id']==oid)
 safeText='QAvisible123'
 hideText='QAlayerhidden123'
 safe=addAuthored(safeText);target=addAuthored(hideText)
 # Keep independently rendered test markers on different lines in the output.
 props=p.locator('[data-v16-panel=properties]:visible')
 if not props.count():dock('properties')
 ybox=props.locator('[data-v13-property="y"] + .pb-ant-island').get_by_role('spinbutton')
 if not ybox.count():ybox=props.locator('[data-v13-property="y"]:visible')
 expect(ybox.first).to_be_visible(timeout=5000)
 ybox.first.fill(str(round(safe['y']+95)))
 ybox.first.press('Enter')
 ybox.first.press('Tab')
 adjusted=snap(lambda d:any(o['id']==target['id'] and o['y']>=safe['y']+70 for o in d['visualObjects']))
 target=next(o for o in adjusted['visualObjects'] if o['id']==target['id'])
 assert next(o for o in adjusted['visualObjects'] if o['id']==safe['id'])==safe

 expect(rendered(safe['id'])).to_be_visible();expect(rendered(target['id'])).to_be_visible()
 errors=[];natives=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 hidden=adjusted
 def preview(visible,locale,layout):
  en=locale=="en"
  p.locator('[data-pb-storage-state=saved]').wait_for()
  frozen=dbhash()
  trigger=p.locator('[data-v222-print-preview]:visible')
  if not trigger.count():p.locator('details.v284-main:visible > summary').press('Enter')
  expect(trigger).to_be_visible();trigger.press('Enter')
  dlg=p.get_by_role('dialog',name='Print preview' if en else 'پیش‌نمایش چاپ',exact=True)
  expect(dlg).to_be_visible()
  expect(dlg.get_by_text(safeText,exact=True).first).to_be_visible()
  match=dlg.get_by_text(hideText,exact=True)
  if visible:expect(match.first).to_be_visible()
  else:expect(match).to_have_count(0)
  invocations=p.evaluate('window.__pbTestPrintInvocations')
  printer=dlg.locator('[data-v222-print-from-preview]:visible')
  if not printer.count():printer=dlg.get_by_role('button',name='Print / PDF' if en else 'چاپ / PDF',exact=True).first
  expect(printer).to_be_visible(timeout=5000)
  printer.click()
  warning=p.get_by_text(re.compile('print preflight warning|continue printing' if en else 'هشدار پیش‌بررسی چاپ.*با این وضعیت چاپ ادامه',re.I)).last
  deadline=time.monotonic()+14
  while time.monotonic()<deadline and p.evaluate('window.__pbTestPrintInvocations')==invocations:
   if warning.is_visible():
    p.get_by_role('dialog').last.get_by_role('button',name='Confirm' if en else 'تأیید',exact=True).click()
   p.wait_for_timeout(80)
  assert p.evaluate('window.__pbTestPrintInvocations')==invocations+1,p.locator('body').aria_snapshot()[:5800]
  live=p.locator('body > #v37-print-snapshot.pb-standalone-print')
  assert live.count()==1
  assert safeText in live.text_content() and (hideText in live.text_content())==visible
  photo=out/(locale+'-'+layout+'-output.pdf')
  p.pdf(path=str(photo),prefer_css_page_size=True,print_background=True)
  p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  dlg.get_by_role('button',name=re.compile('^Close' if en else '^بستن')).last.click()
  expect(dlg).not_to_be_visible()
  assert dbhash()==frozen
  return photo

 def setLayout(locale,value):
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={value}]').check()
  expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',value)
  dlg.locator(f'input[value={value}]').press('Escape');expect(dlg).not_to_be_visible()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash()
 generated=[]
 generated.append(preview(True,'fa','side'))
 setLayout('fa','top');assert page()==hidden and dbhash()==frozen
 generated.append(preview(True,'fa','top'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 assert page()==hidden and dbhash()==frozen
 generated.append(preview(True,'en','top'))
 setLayout('en','side');assert page()==hidden and dbhash()==frozen
 generated.append(preview(True,'en','side'))
 assert page()==hidden and dbhash()==frozen and not errors and not natives
 import subprocess
 from PIL import Image,ImageChops
 files={};rasters=[];sizes=[]
 for f in generated:
  info=subprocess.check_output(['pdfinfo',str(f)],text=True)
  pages=re.search(r'^Pages:\s+(\d+)$',info,re.M).group(1)
  size=re.search(r'^Page size:\s+(.+)$',info,re.M).group(1)
  assert pages=='1'
  sizes.append(size)
  text=subprocess.check_output(['pdftotext',str(f),'-'],text=True)
  assert safeText in text and hideText in text
  subprocess.run(['pdftoppm','-png','-r','96','-singlefile',str(f),str(f.with_suffix(''))],check=True)
  rasters.append(Image.open(f.with_suffix('.png')).convert('RGB'))
  files[f.name]={'pdfSHA256':hashlib.sha256(f.read_bytes()).hexdigest(),'rasterSHA256':hashlib.sha256(f.with_suffix('.png').read_bytes()).hexdigest(),'size':size}
 diffs=[ImageChops.difference(rasters[0],a).getbbox() if a.size==rasters[0].size else 'size mismatch' for a in rasters]
 assert len(set(sizes))==1
 proof={'files':files,'pixelDifferenceBounds':diffs,'pixelIdentical':all(d is None for d in diffs),'pageSize':sizes[0],'rasterSize':rasters[0].size,'sqliteUnchanged':dbhash()==frozen,'documentUnchanged':page()==hidden,'browser':b.version,'printCalls':p.evaluate('window.__pbTestPrintInvocations')}
 (out/'pdf-layout.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));print(proof,flush=True)
 assert proof['pixelIdentical']
