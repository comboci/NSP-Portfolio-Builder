import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19008' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V766',exact=True).first).to_be_visible(timeout=30000)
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






 panel=p.locator('[data-v16-panel=properties]:visible')
 def add(typ):
  tool=p.locator(f'[data-v13-type={typ}][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  old=len(page()['visualObjects']);tool.first.press('Enter')
  return snap(lambda a:len(a['visualObjects'])==old+1)['visualObjects'][-1]['id']
 layers=p.locator('[data-v16-panel=layers]:visible')
 if not layers.count():dock('layers')
 pin=layers.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(700,300);p.wait_for_timeout(350)
 baseline=page();prior=baseline.get('layers') or [];beforeIds={x['id'] for x in prior}
 made=[];ids=[]
 for n in range(1,4):
  if not layers.count():dock('layers')
  button=layers.locator('[data-v13-action=new-layer]:visible');expect(button).to_be_enabled();button.click()
  model=snap(lambda d:len(d.get('layers',[]))==len(prior)+n)
  layer=next(x for x in model['layers'] if x['id'] not in beforeIds and x['id'] not in {i['id'] for i in made});made.append(layer)
  oid=add('shape');ids.append(oid);snap(lambda d:any(x['id']==oid and x['layerId']==layer['id'] for x in d['visualObjects']))
  close=p.locator('[data-v16-panel=toolbox]:visible [data-pb-dock-header-action=close]:visible');
  if close.count():close.first.click()
  p.mouse.move(1050,600);p.wait_for_timeout(350)
 p.locator('[data-pb-storage-state=saved]').wait_for();initial=page();frozen=dbhash()
 if not layers.count():dock('layers')
 def row(layer):return layers.locator('[data-v20-layer-row*="'+layer['id']+'"]:visible')
 def header(layer):return row(layer).locator('[data-v20-layer-header]')
 initialOrder=initial['layerOrder'];print('BEFORE_ORDER',initialOrder,flush=True)
 token1=next(t for t in initialOrder if made[0]['id'] in t);token3=next(t for t in initialOrder if made[2]['id'] in t)
 expected=[t for t in initialOrder if t!=token1];expected.insert(expected.index(token3)+1,token1)
 p.screenshot(path=str(out/'order-before-en.png'))
 # Start from the visible row heading blank/number area; target the upper half of its peer heading.
 src=header(made[0]);dst=header(made[2]);sb=src.bounding_box();tb=dst.bounding_box();print('DRAG BOX',sb,tb,flush=True)
 src.drag_to(dst, source_position={'x':sb['width']-12,'y':sb['height']/2},target_position={'x':tb['width']/2,'y':4})
 reordered=snap(lambda d:d.get('layerOrder')==expected)
 assert reordered['visualObjects']==initial['visualObjects'] and reordered['layers']==initial['layers']
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'order-after-en.png'));frozen2=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert page()==reordered and dbhash()==frozen2;p.screenshot(path=str(out/'order-after-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert page()==reordered and dbhash()==frozen2
 undo=p.locator('[data-v13-action=undo]:visible').first;undo.press('Enter');snap(lambda d:d==initial)
 redo=p.locator('[data-v13-action=redo]:visible').first;redo.press('Enter');snap(lambda d:d==reordered)
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.reload();expect(p.get_by_text('V766',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page()==reordered and dbhash()==frozen
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'layer-order-proof.json').write_text(json.dumps({'version':'V766','initialOrder':initialOrder,'afterOrder':expected,'objectIds':ids,'layerIds':[l['id'] for l in made],'objectsExact':True,'localeSQLiteExact':True,'undoRedoExact':True,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS LAYER ORDER DRAG UNDO REDO',flush=True);b.close()
