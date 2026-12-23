import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18841' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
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



 errors=[];natives=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 dock('toolbox')
 p.locator('[data-v13-type=block][data-v13-action=add]:visible').first.click()
 reg=snap(lambda d:len(d['visualObjects'])==1)['visualObjects'][0]
 rid=reg['id']
 assert reg['type']=='block' and reg['blockResizeMode']=='frame'
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.is_visible():dock('properties')
 pin=panel.get_by_role('button',name=re.compile('^Pin panel'))
 if pin.count():pin.click()
 def tab(i):
  t=panel.get_by_role('tab').nth(i)
  if t.get_attribute('aria-selected')!='true':t.click()
 tab(1)
 toolbar=panel.locator('.v89-block-tools:visible')
 childMenu=toolbar.get_by_role('button',name='+ Rectangle',exact=True)
 expect(childMenu).to_be_visible(timeout=5000)
 childMenu.click()
 initial=snap(lambda d:len(d['visualObjects'])==2)
 child=next(o for o in initial['visualObjects'] if o['id']!=rid)
 assert child['blockId']==rid and child['w']>200 and reg['w']>200

 def select_region():
  box=canvas.locator('[data-v13-object-id="'+rid+'"]').first.bounding_box()
  p.mouse.click(box['x']+8,box['y']+8)
  expect(canvas.locator('.v13-is-selected[data-v13-object-id="'+rid+'"]')).to_have_count(1)
  tab(1)
 select_region()
 toolbar.get_by_role('button',name='+ Rectangle',exact=True).click()
 snap(lambda d:len(d['visualObjects'])==3)
 select_region()
 al=panel.locator('details[data-ge06-panel][data-ge06-id="'+rid+'"]')
 if not al.is_visible():
  for i in range(panel.get_by_role('tab').count()):
   tab(i)
   if al.is_visible():break
 expect(al).to_be_visible()
 al.locator('summary').click()
 # Visible Ant Design input if projected; otherwise the native field.
 gap=al.locator('[data-ge06-field=gap]')
 if not gap.is_visible():gap=al.locator('[data-ge06-field=gap] + .pb-ant-island').get_by_role('spinbutton')
 expect(gap).to_be_visible();gap.fill('1000');gap.press('Tab')
 # Use real visible action, including projected button if present.
 pre=al.locator('[data-ge06-action=preview]')
 if not pre.is_visible():pre=al.locator('[data-ge06-action=preview] + .pb-ant-island').get_by_role('button')
 pre.click()
 result=al.locator('[data-ge06-result]').inner_text()
 print('OVERFLOW PREVIEW',result,flush=True)
 prepic=out/'overflow-preview-en.png';p.screenshot(path=str(prepic))
 p.locator('[data-pb-storage-state=saved]').wait_for(); frozen=dbhash(); initial=page()
 cont=al.locator('[data-ge06-action=continue]')
 if not cont.is_visible():cont=al.locator('[data-ge06-action=continue] + .pb-ant-island').get_by_role('button')

 def all_pages():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   workspace=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   base_pages={x['id']:x for x in workspace.get('pages',[])}
   return {pid:(json.loads(payload) if payload else base_pages[pid]) for pid,payload in q.execute('SELECT Id,PagePayload FROM PB_Page')}
 start=all_pages()
 host=p.locator('[data-pb-runtime-host]')
 samples=[];photos={}

 # Real double click on continuation action must show exactly one dialog.
 cont.dblclick(delay=60)
 modal=p.locator('[role=dialog]:visible');expect(modal).to_have_count(1)
 expect(modal.get_by_text('Create 1 separate overflow continuation page?',exact=False)).to_be_visible()
 p.keyboard.press('Escape');expect(modal).to_have_count(0)
 assert all_pages()==start and dbhash()==frozen and page()==initial
 # Reopen and double click Confirm: one and only one new page.
 if al.get_attribute('open') is None:al.locator('summary').click()
 gap=al.locator('[data-ge06-field=gap]')
 if not gap.is_visible():gap=al.locator('[data-ge06-field=gap] + .pb-ant-island').get_by_role('spinbutton')
 gap.fill('1000');gap.press('Tab');al.locator('[data-ge06-action=preview]').click()
 cont=al.locator('[data-ge06-action=continue]');cont.dblclick(delay=50)
 expect(modal).to_have_count(1)
 confirm=modal.get_by_role('button',name='Confirm',exact=True)
 b1=confirm.bounding_box();p.mouse.dblclick(b1['x']+b1['width']/2,b1['y']+b1['height']/2,delay=40)
 expect(modal).to_have_count(0)
 until=time.monotonic()+10
 while time.monotonic()<until:
  after=all_pages()
  if len(after)==len(start)+1:break
  time.sleep(.1)
 p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(1000)
 after=all_pages()
 assert len(after)==len(start)+1 and all(after[k]==v for k,v in start.items()),(len(start),len(after))
 extra=next(iter(set(after)-set(start)))
 assert len(after[extra]['visualObjects'])==2
 assert not natives and not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 pic=out/'doubleclick-result.png';p.screenshot(path=str(pic))
 proof={'task':'DQA-160','version':'V770','scope':'V770 actual double activation of overflow command then Escape cancellation, actual double click Confirm commits once; source pages exact, SQLite integrity, no native dialog/JS errors','browser':b.version,'cancelExact':True,'newPages':1,'newPageId':extra,'sourceExact':True,'sqliteIntegrity':True,'photos':{pic.name:hashlib.sha256(pic.read_bytes()).hexdigest()}}
 (out/'doubleclick-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print(proof,flush=True)
 b.close()
