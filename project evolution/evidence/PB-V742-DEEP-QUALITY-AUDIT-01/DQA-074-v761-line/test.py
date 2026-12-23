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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V761',exact=True).first).to_be_visible(timeout=30000)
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
 tool=p.locator('[data-v13-type=line][data-v13-action=add]:visible')
 if not tool.count():dock('toolbox')
 tool.first.click()
 obj0=snap(lambda a:len(a['visualObjects'])==1)['visualObjects'][0]
 oid=obj0['id'];assert obj0['type']=='line'
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
 def o():return next(x for x in page()['visualObjects'] if x['id']==oid)
 def wait_prop(k,v):return snap(lambda a:any(x['id']==oid and x.get(k)==v for x in a['visualObjects']))
 def exact_geom():
  assert all(o()[k]==obj0[k] for k in ['id','type','x','y','w','h'])
 def rendered():
  return canvas.locator(f'[data-v13-object-id="{oid}"] .v20-line-stroke:visible').first.evaluate('e=>({style:getComputedStyle(e).borderTopStyle,width:getComputedStyle(e).borderTopWidth,color:getComputedStyle(e).borderTopColor})')
 def choose_style(value,label):
  native=panel.locator('[data-v13-property=strokeStyle]')
  if native.is_visible():native.select_option(value)
  else:
   select=panel.locator('[data-v13-property=strokeStyle] + .pb-ant-island').get_by_role('combobox');expect(select).to_be_visible();select.press('ArrowDown')
   option=p.locator('.ant-select-item-option-content:visible').filter(has_text=re.compile('^'+re.escape(label)+'$'));expect(option).to_be_visible();option.click()
  wait_prop('strokeStyle',value);exact_geom()
 def width(value):
  native=panel.locator('[data-v13-property=strokeWidth]')
  ui=native if native.is_visible() else panel.locator('[data-v13-property=strokeWidth] + .pb-ant-island').get_by_role('spinbutton')
  expect(ui).to_be_visible();ui.fill(str(value));ui.press('Enter');ui.press('Tab');wait_prop('strokeWidth',value);exact_geom()
 def set_color(value,loc):
  field=panel.locator('.v18-color-field[data-v18-for="property:strokeColor"]');field.locator('.v18-color-toggle:visible').click();box=field.locator('.v18-color-panel:visible');expect(box).to_be_visible()
  hx=box.get_by_role('textbox',name='Hex color code' if loc=='en' else 'کد رنگ',exact=True);hx.fill(value);hx.press('Enter');wait_prop('strokeColor',value);exact_geom()
 proofs=[]
 for loc,styles,wid,col,rgb in [('en',[('dashed','Dashed'),('solid','Solid')],7,'#123456','rgb(18, 52, 86)'),('fa',[('dotted','نقطه‌چین'),('dashed','خط‌چین')],12,'#abcdef','rgb(171, 205, 239)')]:
  if loc=='fa':
   p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert dbhash()==frozen
  for value,label in styles:
   choose_style(value,label);assert rendered()['style']==value,rendered()
  width(wid);set_color(col,loc);p.locator('[data-pb-storage-state=saved]').wait_for()
  r=rendered();assert r=={'style':styles[-1][0],'width':str(wid)+'px','color':rgb},r
  p.screenshot(path=str(out/f'{loc}-line.png'))
  proofs.append({'locale':loc,'model':o(),'rendered':r})
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen
 p.reload();expect(p.get_by_text('V761',exact=True).first).to_be_visible(timeout=30000)
 p.locator('[data-pb-storage-state=saved]').wait_for();assert o()==proofs[-1]['model'] and dbhash()==frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'line-proof.json').write_text(json.dumps({'version':'V761','cases':proofs,'reloadExact':True,'geometryExact':True,'localeSQLiteExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS LINE STYLE WIDTH COLOR PERSISTENCE',flush=True);b.close()
