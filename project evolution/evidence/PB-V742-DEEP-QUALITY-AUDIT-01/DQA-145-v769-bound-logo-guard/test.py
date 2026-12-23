import os,json,sqlite3,hashlib,time,re,io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18932' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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



 def controls():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  return next(x.get('nspDataControls',[]) for x in w['portfolios'] if x['id']==w['activePortfolioId'])
 def control_wait(pred):
  end=time.monotonic()+25
  while time.monotonic()<end:
   ss=controls()
   if ss and pred(ss[0]):return ss[0]
   p.wait_for_timeout(80)
  raise AssertionError(ss)
 # Upload a tiny synthetic image through the actual Image Library route.
 def nav(tab):
  button=root.locator(f'[role="menuitem"][data-menu-id$="-{tab}"]:visible')
  if not button.count():
   closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
   for _ in range(closed.count()):
    if closed.count():closed.first.click()
  button.press('Enter')
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 nav('image-library')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.count():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 lib=p.locator('[data-v222-explorer]:visible');expect(lib).to_be_visible()
 png=io.BytesIO();image=Image.new('RGB',(31,17),(32,100,190));image.putpixel((0,0),(220,20,60));image.save(png,format='PNG');raw=png.getvalue()
 imageName='QA icon نشان آزمایشی.png';sha=hashlib.sha256(raw).hexdigest()
 lib.locator('[data-v222-more=""]:visible').click()
 with p.expect_file_chooser(timeout=8000) as choose:p.get_by_role('menuitem',name='Add image',exact=True).click()
 choose.value.set_files({'name':imageName,'mimeType':'image/png','buffer':raw})
 modal=p.get_by_role('dialog',name='Confirm action',exact=True)
 expect(modal.get_by_text('Add these images to the shared library?',exact=True)).to_be_visible()
 modal.get_by_role('button',name='Confirm',exact=True).click()
 expect(lib.locator('.v222-image-card:visible').filter(has_text=imageName)).to_be_visible(timeout=14000)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 ass=next(x for x in workspace()['globalImageLibrary'] if x['name']==imageName)
 assert (db.parent.parent/'assets'/sha[:2]/(sha+'.png')).read_bytes()==raw
 p.screenshot(path=str(out/'synthetic-logo-upload.png'))
 nav('v76projects')
 expect(p.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 buttons=p.get_by_role('button',name='Open',exact=True)
 if not buttons.count():p.locator('.pb-project-link').first.click()
 buttons.first.press('Enter')
 expect(canvas).to_be_visible()
 assert art.get_attribute('data-v13-page-id')==pg
 def asset_select(panel,kind,eid):
  entry=panel.locator('[data-nsp-entry="'+eid+'"]:visible')
  field=entry.locator('select[data-nsp-entry-field="assetId"]')
  if field.is_visible():field.select_option(ass['id'])
  else:
   entry.locator('select[data-nsp-entry-field="assetId"] + .pb-ant-island .ant-select-selector:visible').click()
   option=p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').get_by_text(imageName,exact=True)
   expect(option).to_be_visible();option.click()
  return findctrl(kind,lambda x:any(e['id']==eid and e['assetId']==ass['id'] for e in x['entries']))
 # Actual Toolbox data controls: Hotel Logos and System Logos, with authored names.
 def findctrl(kind,pred=lambda x:True):
  end=time.monotonic()+10
  while time.monotonic()<end:
   for x in controls():
    if x['type']==kind and pred(x):return x
   p.wait_for_timeout(60)
  raise AssertionError(controls())
 def create(kind,tool):
  dock('toolbox');p.locator('[data-nsp-add-control='+tool+']:visible').first.press('Enter')
  item=findctrl(kind)
  panel=p.locator('[data-v16-panel=properties]:visible')
  if not panel.count():dock('properties')
  expect(panel).to_be_visible()
  pin=panel.locator('[data-v16-pin=properties]:visible')
  if pin.count() and pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
  return item,panel
 def add(panel,kind,title):
  form=panel.get_by_role('textbox',name='Display name',exact=True).first
  expect(form).to_be_visible();form.fill(title)
  panel.get_by_role('button',name='+ Add',exact=True).click()
  return findctrl(kind,lambda x:any(e['name']==title for e in x['entries']))
 logo,panel=create('logo','logo')
 logo=add(panel,'logo','QA لوگو A');assert len(logo['entries'])==1
 lid=logo['id'];le=logo['entries'][0]['id'];logo=asset_select(panel,'logo',le)
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 en1=panel.aria_snapshot();print('LOGO EN',en1,flush=True)
 p.screenshot(path=str(out/'hotel-logo-en.png'))
 system,panel=create('systems','systems')
 system=add(panel,'systems','QA سیستم A');assert len(system['entries'])==1
 sid=system['id'];eid=system['entries'][0]['id']
 entry=panel.locator('[data-nsp-entry="'+eid+'"]:visible')
 def edit(label,value,key):
  field=entry.get_by_role('textbox',name=label,exact=True)
  expect(field).to_be_visible();field.fill(value);field.press('Tab')
  return findctrl('systems',lambda x:x['entries'][0][key]==value)
 edit('Persian name','سامانهٔ آزمایشی','nameFa')
 system=edit('English name','QA System A','nameEn');system=asset_select(panel,'systems',eid)
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 en2=panel.aria_snapshot();print('SYSTEM EN',en2,flush=True)
 p.locator('[data-pb-storage-state=saved]').wait_for();before=controls();frozen=dbhash()
 p.screenshot(path=str(out/'system-logo-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert controls()==before and dbhash()==frozen
 expect(panel.get_by_role('combobox',name='تصویر کتابخانه',exact=True)).to_have_count(1)
 fa2=panel.aria_snapshot();print('SYSTEM FA',fa2,flush=True)
 p.screenshot(path=str(out/'system-logo-fa.png'))
 tray=p.locator('[data-nsp-tray]:visible')
 tray.get_by_role('button',name='نشان هتل‌ها',exact=True).click()
 expect(panel.get_by_text('QA لوگو A · '+le,exact=True)).to_be_visible()
 assert controls()==before and dbhash()==frozen
 expect(panel.get_by_role('combobox',name='تصویر کتابخانه',exact=True)).to_have_count(1)
 fa1=panel.aria_snapshot();print('LOGO FA',fa1,flush=True)
 p.screenshot(path=str(out/'hotel-logo-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 expect(panel.get_by_role('combobox',name='Library image',exact=True)).to_have_count(1)
 assert controls()==before and dbhash()==frozen
 p.screenshot(path=str(out/'hotel-logo-en-return.png'))
 # Insert image and use real Data Control source binding.
 dock('toolbox');p.locator('[data-v13-type=image][data-v13-action=add]:visible').first.press('Enter')
 state=snap(lambda x:any(o.get('type')=='image' for o in x['visualObjects']))
 oid=next(o['id'] for o in state['visualObjects'] if o.get('type')=='image')
 if not panel.count():dock('properties')
 panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
 source=panel.locator('select[data-nsp-image-source]')
 if source.is_visible():source.select_option('control')
 else:
  # Use actual keyboard interaction rather than clicking underneath the hover flyout.
  p.mouse.move(700,300)
  combo=panel.locator('select[data-nsp-image-source] + .pb-ant-island').get_by_role('combobox')
  expect(combo).to_be_visible();combo.press('ArrowDown')
  choice=p.locator('.ant-select-dropdown:visible .ant-select-item-option-content').get_by_text('Data Control',exact=True)
  expect(choice).to_be_visible()
  print('ACTUAL SOURCE OPTIONS',p.locator('.ant-select-dropdown:visible').inner_text(),flush=True)
  p.screenshot(path=str(out/'image-source-dropdown.png'))
  choice.click()
  print('SELECTED SOURCE',source.input_value(),flush=True)
 state=snap(lambda x:any(o.get('id')==oid and o.get('nspBinding',{}).get('controlId')==lid and o.get('nspBinding',{}).get('variantId')==le for o in x['visualObjects']))
 bound=next(o for o in state['visualObjects'] if o['id']==oid)
 assert not bound.get('assetId') and not bound.get('src')
 target=canvas.locator('[data-v13-object-id="'+oid+'"]:visible')
 expect(target).to_be_visible()
 display=target.get_by_role('img').first
 expect(display).to_be_visible()
 dimensions=display.evaluate("async e=>{const href=e instanceof HTMLImageElement?e.src:e.querySelector('image')?.getAttribute('href');if(!href)throw Error('Missing local painted asset');const u=new URL(href,location.href);if(u.origin!==location.origin&&!href.startsWith('data:image/png;'))throw Error('Unexpected nonlocal image URL');const image=new Image();image.src=href;await image.decode();return [image.naturalWidth,image.naturalHeight]}")
 assert dimensions==[31,17]
 p.locator('[data-pb-storage-state=saved]').wait_for()
 p.screenshot(path=str(out/'logo-bound-en.png'))
 model=page();frozen=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert page()==model and dbhash()==frozen and controls()==before
 p.screenshot(path=str(out/'logo-bound-fa.png'))
 # Bound logo must never be deleted. Observe native versus application dialog.
 tray=p.locator('[data-nsp-tray]:visible')
 tray.get_by_role('button',name='نشان هتل‌ها',exact=True).click()
 p.locator('[data-pb-storage-state=saved]').wait_for();beforeDelete=dbhash();beforeControls=controls();beforePage=page()
 warnings=[]
 def exercise(label,message,loc):
  previous=len(natives)
  panel.get_by_role('button',name=label,exact=True).click()
  toast=p.get_by_text(message,exact=True).last;expect(toast).to_be_visible(timeout=5000)
  warnings.append({'surface':'app notification','message':message})
  p.screenshot(path=str(out/loc))
  assert len(natives)==previous and controls()==beforeControls and page()==beforePage and dbhash()==beforeDelete
 exercise('حذف ورودی','این مورد در صفحه‌ها یا هتل‌ها استفاده شده است. ابتدا اتصال را جدا کنید.','fa-bound-entry-guard.png')
 exercise('حذف کنترل','کنترل وابستگی دارد؛ ابتدا اتصال را جدا کنید.','fa-bound-control-guard.png')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 assert controls()==beforeControls and page()==beforePage and dbhash()==beforeDelete
 exercise('Delete entry','Used by pages or hotels. Unlink first.','en-bound-entry-guard.png')
 exercise('Delete control','Control has dependencies. Unlink first.','en-bound-control-guard.png')
 print('BOUND DELETE WARNINGS',warnings,flush=True)
 p.screenshot(path=str(out/'bound-logo-after-rejection.png'))
 proof={'task':'DQA-145','version':'V769','scope':'Actual bound Hotel Logo entry and control deletion denied with warning; exact source, image/page and SQL retained. Native vs app dialog recorded, not final acceptance.','sourceExact':True,'sqliteExact':True,'browser':b.version,'warnings':warnings,'nativeDialogs':natives,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'bound-logo-delete-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
 assert not errors
 print('BOUND LOGO DELETE GUARDS VERIFIED',flush=True);b.close()
