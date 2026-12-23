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
 tool=p.locator('[data-v13-type=vectorPath][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.press('Enter')
 initial=snap(lambda a:len(a['visualObjects'])==1)['visualObjects'][0];oid=initial['id'];assert initial['type']=='vectorPath'
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
 def o():return next(x for x in page()['visualObjects'] if x['id']==oid)
 def wait_prop(k,v):return snap(lambda a:any(x['id']==oid and x.get(k)==v for x in a['visualObjects']))
 def exact_geom():assert all(o()[k]==initial[k] for k in ['id','type','x','y','w','h'])
 def rendered():
  obj=canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible').first
  path=obj.locator('svg path:visible').first;expect(path).to_be_visible()
  return path.evaluate('e=>({d:e.getAttribute("d"),fill:getComputedStyle(e).fill,stroke:getComputedStyle(e).stroke,strokeWidth:getComputedStyle(e).strokeWidth})')
 def vector_data(value):
  text=panel.locator('textarea[data-v13-property=pathData]')
  if not text.is_visible():text=panel.locator('[data-v13-property=pathData] + .pb-ant-island').get_by_role('textbox')
  expect(text).to_be_visible();text.fill(value);text.press('Tab');wait_prop('pathData',value);exact_geom()
 def set_flag(key,wanted):
  field=panel.locator(f'[data-v13-property={key}]')
  if not field.is_visible():field=panel.locator(f'[data-v13-property={key}] + .pb-ant-island').get_by_role('checkbox')
  expect(field).to_be_visible();field.set_checked(wanted);wait_prop(key,wanted);exact_geom()
 def color(key,value,loc):
  field=panel.locator(f'.v18-color-field[data-v18-for="property:{key}"]');field.locator('.v18-color-toggle:visible').click();box=field.locator('.v18-color-panel:visible');expect(box).to_be_visible()
  hx=box.get_by_role('textbox',name='Hex color code' if loc=='en' else 'کد رنگ',exact=True);hx.fill(value);hx.press('Enter');wait_prop(key,value);exact_geom()
 def width(value):
  native=panel.locator('[data-v13-property=strokeWidth]')
  ui=native if native.is_visible() else panel.locator('[data-v13-property=strokeWidth] + .pb-ant-island').get_by_role('spinbutton')
  expect(ui).to_be_visible();ui.fill(str(value));ui.press('Enter');ui.press('Tab');wait_prop('strokeWidth',value);exact_geom()

 def heading():return panel.locator('[data-v18-inspector-target]:visible')
 assert initial['name']=='مسیر برداری جدید' and initial['pbGeneratedBuiltinName']=={'v':1,'id':oid,'kind':'vectorPath'}
 expect(heading()).to_contain_text('New vector path');p.screenshot(path=str(out/'default-en.png'))
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(heading()).to_contain_text('مسیر برداری جدید');assert dbhash()==frozen;p.screenshot(path=str(out/'default-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');expect(heading()).to_contain_text('New vector path');assert dbhash()==frozen
 layer=p.locator('[data-v16-panel=layers]:visible')
 if not layer.count():dock('layers')
 expect(layer.locator('[data-pb-layer-generated-en="New vector path"]:visible')).to_contain_text('New vector path');p.screenshot(path=str(out/'layer-en.png'))
 # Rename through the existing Properties control and ensure user naming clears generated provenance.
 if not panel.is_visible():dock('properties')
 p.mouse.move(1050,600);p.wait_for_timeout(650)
 panel.get_by_role('tab',name='General',exact=True).press('Enter')
 field=panel.locator('[data-v13-property=name]')
 if not field.is_visible():field=panel.locator('[data-v13-property=name] + .pb-ant-island').get_by_role('textbox')
 expect(field).to_be_visible();authored='مسیر اختصاصی QA';field.fill(authored);field.press('Tab');wait_prop('name',authored);assert 'pbGeneratedBuiltinName' not in o()
 expect(heading()).to_contain_text(authored);p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.screenshot(path=str(out/'authored-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(heading()).to_contain_text(authored);assert dbhash()==frozen
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen
 assert not errors and not natives
 (out/'name-proof.json').write_text(json.dumps({'version':'V763','default':initial,'authored':o(),'englishLabel':'New vector path','persianLabel':'مسیر برداری جدید','authoredPreserved':True,'layerLabelVerified':True,'localeSQLiteExact':True,'nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS VECTOR FRESH NAME PROVENANCE AND AUTHORED',flush=True);b.close()
