import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19132' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V752',exact=True).first).to_be_visible(timeout=30000)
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
 dock('toolbox')
 p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click()
 rg=snap(lambda a:len(a['visualObjects'])==1)['visualObjects'][0]['id']
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.is_visible():dock('properties')
 pin=panel.get_by_role('button',name=re.compile('^Pin panel'))
 if pin.count():pin.click()
 def tab(i):
  t=panel.get_by_role('tab').nth(i)
  if t.get_attribute('aria-selected')!='true':t.click()
 def obj(id):
  return canvas.locator('[data-v13-object-id="'+id+'"]').first
 tab(1)
 initial=page()['visualObjects'][0]; assert initial['type']=='shape'
 errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
 def change(key,value,model):
  k=f'input[data-v13-property={key}]'
  native=panel.locator(k)
  ui=native if native.is_visible() else panel.locator(k+' + .pb-ant-island').get_by_role('spinbutton')
  ui.fill(str(value));ui.press('Tab')
  o=snap(lambda a:abs((a['visualObjects'][0].get(key) or 0)-model)<.001)['visualObjects'][0]
  assert all(o[d]==initial[d] for d in ('id','x','y','w','h','type'))
  return ui.aria_snapshot()

 def field():
  return panel.locator('.v18-color-field[data-v18-for="property:background"]')
 def button():
  return field().locator('.v18-color-toggle:visible')
 def open_palette():
  t=button();expect(t).to_be_visible();t.click();box=field().locator('.v18-color-panel:visible');expect(box).to_be_visible();return box

 records=[]
 def input_ui(key):
  k=f'input[data-v13-property={key}]';native=panel.locator(k)
  return native if native.is_visible() else panel.locator(k+' + .pb-ant-island').get_by_role('spinbutton')
 def stable():
  p.locator('[data-pb-storage-state=saved]').wait_for();return page()
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  change('opacity',42,.42);change('shadowX',12,12)
  for key,initialValue,entry,expected in [('opacity',.42,'137',1),('shadowX',12,'-140',-100)]:
   ui=input_ui(key);ui.fill(entry);ui.press('Tab');state=snap(lambda a:abs((a['visualObjects'][0].get(key) or 0)-expected)<.001)
   stable();records.append({'locale':lang,'key':key,'entry':entry,'expected':expected,'actual':state['visualObjects'][0][key],'inputValue':input_ui(key).input_value()})
  change('opacity',42,.42);stable();old=page();before=dbhash()
  ui=input_ui('opacity');ui.fill('');stable();assert page()==old and dbhash()==before
  ui.press('Tab');stable()
  actual=page();records.append({'locale':lang,'key':'opacity','entry':'blank','expected':.42,'actual':actual['visualObjects'][0]['opacity'],'inputValue':input_ui('opacity').input_value(),'sqliteExact':dbhash()==before,'pageExact':actual==old})
  print('BLANK',records[-1],flush=True); (out/'partial-proof.json').write_text(json.dumps(records,ensure_ascii=False,indent=2))
  assert actual==old and dbhash()==before and input_ui('opacity').input_value()=='42',records[-1]
  p.screenshot(path=str(out/f'{lang}-blank-opacity.png'))
  change('opacity',0,0);stable();assert page()['visualObjects'][0]['opacity']==0
  records.append({'locale':lang,'key':'opacity','entry':'explicit zero','expected':0,'actual':0})
  change('opacity',42,.42);stable()
  for key,value in [('ArrowUp',.43),('ArrowDown',.42)]:
   ui=input_ui('opacity');ui.focus();ui.press(key);ui.press('Tab')
   actual=snap(lambda a:abs(a['visualObjects'][0]['opacity']-value)<.001);stable()
   assert all(actual['visualObjects'][0][k]==initial[k] for k in ('x','y','w','h','id','type'))
   records.append({'locale':lang,'key':'opacity','entry':key,'expected':value,'actual':actual['visualObjects'][0]['opacity'],'geometryExact':True})
  ui=input_ui('opacity');ui.fill('37');ui.press('Enter');actual=snap(lambda a:abs(a['visualObjects'][0]['opacity']-.37)<.001);stable();records.append({'locale':lang,'key':'opacity','entry':'Enter 37','expected':.37,'actual':actual['visualObjects'][0]['opacity']})
  p.screenshot(path=str(out/f'{lang}-keyboard.png'))
  tab(0);start=page()['visualObjects'][0]
  ui=input_ui('x');ui.focus();ui.press('ArrowUp');ui.press('Tab');state=snap(lambda a:abs(a['visualObjects'][0]['x']-(start['x']+1))<.001);stable()
  assert all(state['visualObjects'][0][k]==start[k] for k in ('y','w','h','id','type'))
  records.append({'locale':lang,'key':'x','entry':'ArrowUp','expected':start['x']+1,'actual':state['visualObjects'][0]['x'],'otherGeometryExact':True})
  ui=input_ui('x');ui.focus();ui.press('ArrowDown');ui.press('Tab');state=snap(lambda a:abs(a['visualObjects'][0]['x']-start['x'])<.001);stable()
  assert state['visualObjects'][0]==start;records.append({'locale':lang,'key':'x','entry':'ArrowDown','expected':start['x'],'actual':state['visualObjects'][0]['x'],'otherGeometryExact':True})
  tab(1);actual=page()
  assert all(actual['visualObjects'][0][k]==initial[k] for k in ('x','y','w','h','id','type'))
  color=page()['visualObjects'][0]['background'];box=open_palette();hx=box.get_by_role('textbox',name='Hex color code' if lang=='en' else 'کد رنگ',exact=True);hx.fill('#654321');hx.press('Enter');changed=snap(lambda a:a['visualObjects'][0]['background']=='#654321');stable()
  if box.is_visible():hx.press('Escape')
  undo=p.locator('[data-v13-action=undo]:visible').first;expect(undo).to_be_enabled();undo.click()
  undone=snap(lambda a:a['visualObjects'][0]['background']==color);stable();assert undone==actual
  p.screenshot(path=str(out/f'{lang}-color-undo.png'));records.append({'locale':lang,'key':'background','entry':'color undo','expected':color,'actual':undone['visualObjects'][0]['background'],'pageExact':undone==actual})
 assert not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'numeric-boundary-proof.json').write_text(json.dumps({'version':'V752','browser':b.version,'records':records,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(records,ensure_ascii=False),flush=True);b.close()
