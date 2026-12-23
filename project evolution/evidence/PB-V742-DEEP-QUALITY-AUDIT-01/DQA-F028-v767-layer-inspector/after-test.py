import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19004' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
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
 made=[]
 for n in range(1,3):
  button=layers.locator('[data-v13-action=new-layer]:visible');expect(button).to_be_enabled();button.click()
  model=snap(lambda d:len(d.get('layers',[]))==len(prior)+n)
  layer=next(x for x in model['layers'] if x['id'] not in beforeIds and x['id'] not in {i['id'] for i in made});made.append(layer)
  assert layer['visible'] is True and layer['pbGeneratedLayerName']['id']==layer['id']
  ord=layer['pbGeneratedLayerName']['ordinal'];assert layer['name']=='لایهٔ '+str(ord)
  row=layers.locator('[data-v20-layer-row*="'+layer['id']+'"]:visible');expect(row).to_have_class(re.compile('is-active'));expect(row.locator('[data-v13-action=select-layer] span')).to_have_text('Layer '+str(ord))
  print('NEW LAYER',layer,flush=True)

 first,second=made;name=first['name'];literal=second['name'];lid=first['id'];peer=second['id']
 def layer(ident,d):return next(x for x in d['layers'] if x['id']==ident)
 def caption(ident):return layers.locator('[data-v20-layer-row*="'+ident+'"]:visible [data-v13-action=select-layer] span')
 def edit_layer(ident,text):
  layers.locator('[data-v20-layer-row*="'+ident+'"]:visible [data-v13-action=select-layer]').press('Enter')
  if not panel.count():dock('properties')
  print('LAYER PROPERTIES',panel.aria_snapshot(),flush=True)
  expect(panel.locator('[data-pb-inspector-kind]')).to_have_text('Layer')
  if layer(ident,page()).get('pbGeneratedLayerName'):
   expect(panel.locator('[data-pb-inspector-name-en]')).to_have_text('Layer '+str(layer(ident,page())['pbGeneratedLayerName']['ordinal']))
  expect(panel.locator('.v20-layer-properties .v13-check')).to_have_text('Show layer')
  expect(panel.locator('.v20-layer-properties p')).to_have_text('New objects are added to this layer. Hiding the layer does not change the individual visibility of its objects.')
  raw=panel.locator('[data-v20-layer-name]')
  field=raw if raw.is_visible() else panel.locator('[data-v20-layer-name] + .pb-ant-island input').first
  expect(field).to_be_visible();field.fill(text);field.press('Enter');field.press('Tab')
  return snap(lambda d:layer(ident,d)['name']==text)
 before=page();p.screenshot(path=str(out/'names-default-en.png'))
 changed=edit_layer(first['id'],'QA لایه اختصاصی English 27')
 expect(panel.locator('[data-v18-inspector-target]')).to_have_text('Layer · QA لایه اختصاصی English 27')
 assert not layer(lid,changed).get('pbGeneratedLayerName') and layer(peer,changed)==second
 authored=edit_layer(lid,literal)
 expect(panel.locator('[data-v18-inspector-target]')).to_have_text('Layer · '+literal)
 assert layer(lid,authored)['name']==literal and not layer(lid,authored).get('pbGeneratedLayerName') and layer(peer,authored)==second
 if not layers.count():dock('layers')
 expect(caption(lid)).to_have_text(literal);expect(caption(peer)).to_have_text('Layer '+str(second['pbGeneratedLayerName']['ordinal']))
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();p.screenshot(path=str(out/'names-authored-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(caption(lid)).to_have_text(literal);expect(caption(peer)).to_have_text(literal);expect(panel.locator('[data-v18-inspector-target]')).to_have_text('لایه · '+literal);expect(panel.locator('.v20-layer-properties .v13-check')).to_have_text('نمایش لایه');expect(panel.locator('.v20-layer-properties p')).to_have_text('عناصر جدید به این لایه افزوده می‌شوند. پنهان‌کردن لایه، وضعیت نمایش مستقل عناصرش را تغییر نمی‌دهد.');assert page()==authored and dbhash()==frozen;p.screenshot(path=str(out/'names-authored-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');expect(caption(lid)).to_have_text(literal);expect(caption(peer)).to_have_text('Layer '+str(second['pbGeneratedLayerName']['ordinal']));assert dbhash()==frozen
 p.reload();expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page()==authored and dbhash()==frozen
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'authored-proof.json').write_text(json.dumps({'version':'V767','before':before,'changed':changed,'authored':authored,'authoredId':lid,'systemId':peer,'literal':literal,'localeSQLiteExact':True,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS AUTHORED LAYER NAME COLLISION',flush=True);b.close()
