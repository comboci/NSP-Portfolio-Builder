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
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V763',exact=True).first).to_be_visible(timeout=30000)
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
 tool=p.locator('[data-v13-type=block][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.press('Enter')
 initial=snap(lambda a:len(a['visualObjects'])==1)['visualObjects'][0];bid=initial['id'];assert initial['type']=='block'
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 def o(oid):return next(x for x in page()['visualObjects'] if x['id']==oid)
 def choose(oid):
  elm=canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible').first
  if 'v13-is-selected' not in (elm.get_attribute('class') or ''):elm.click(position={'x':4,'y':4},no_wait_after=True)
  expect(elm).to_have_class(re.compile('v13-is-selected'))
 def paneltab(name):panel.get_by_role('tab',name=name,exact=True).press('Enter')
 def field(key):
  raw=panel.locator(f'[data-v13-property={key}]');return raw if raw.is_visible() else panel.locator(f'[data-v13-property={key}] + .pb-ant-island').get_by_role('spinbutton')
 def set_num(oid,key,value):
  choose(oid);paneltab('General');ui=field(key);expect(ui).to_be_visible();ui.fill(str(value));ui.press('Enter');ui.press('Tab');snap(lambda a:any(x['id']==oid and abs(x[key]-value)<.01 for x in a['visualObjects']))
 def add_child(parent,typ):
  choose(parent);paneltab('Specific');btn=panel.locator(f'[data-v13-action=block-add-child][data-v13-type={typ}]:visible');expect(btn).to_be_visible();n=len(page()['visualObjects']);btn.press('Enter');after=snap(lambda a:len(a['visualObjects'])==n+1)
  child=after['visualObjects'][-1];assert child['type']==typ and child['blockId']==parent;return child['id']
 child=add_child(bid,'shape');before=o(child);b0=o(bid);p.locator('[data-pb-storage-state=saved]').wait_for()
 set_num(bid,'x',b0['x']+20);moved=o(child);assert abs(moved['x']-before['x']-20)<.01 and moved['y']==before['y'] and moved['w']==before['w'] and moved['h']==before['h'];assert moved['blockId']==bid
 p.screenshot(path=str(out/'frame-move.png'))
 choose(bid);paneltab('Specific');sel=panel.locator('[data-v13-property=blockResizeMode]')
 if sel.is_visible():sel.select_option('proportional')
 else:
  cb=panel.locator('[data-v13-property=blockResizeMode] + .pb-ant-island').get_by_role('combobox');cb.press('ArrowDown');opt=p.locator('.ant-select-item-option-content:visible').filter(has_text=re.compile('Frame and|proportion',re.I));expect(opt).to_be_visible();opt.click()
 snap(lambda a:any(x['id']==bid and x.get('blockResizeMode')=='proportional' for x in a['visualObjects']))
 b1=o(bid);c1=o(child);set_num(bid,'w',b1['w']+40);b2=o(bid);c2=o(child);sx=b2['w']/b1['w'];assert abs(c2['w']-c1['w']*sx)<.02 and abs(c2['x']-(b2['x']+(c1['x']-b1['x'])*sx))<.02 and c2['y']==c1['y'] and c2['h']==c1['h'];p.locator('[data-pb-storage-state=saved]').wait_for()
 p.screenshot(path=str(out/'proportional.png'))
 frozen=dbhash();model=page();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert page()==model and dbhash()==frozen;p.screenshot(path=str(out/'region-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen
 p.reload();expect(p.get_by_text('V763',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page()==model and dbhash()==frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'region-proof.json').write_text(json.dumps({'version':'V763','parentId':bid,'childId':child,'initialChild':before,'movedChild':moved,'scaledChild':c2,'parentBeforeScale':b1,'parentAfterScale':b2,'frameMoveExact':True,'proportionalScaleExact':True,'reloadExact':True,'localeSQLiteExact':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS REGION PARENT CHILD MOVE SCALE PERSISTENCE',flush=True);b.close()
