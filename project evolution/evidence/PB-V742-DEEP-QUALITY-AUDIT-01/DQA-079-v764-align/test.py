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
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V764',exact=True).first).to_be_visible(timeout=30000)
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
 ids=[add('shape') for _ in range(3)]
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 def o(oid):return next(x for x in page()['visualObjects'] if x['id']==oid)
 def obj(oid):return canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible').first
 def choose(oid):
  e=obj(oid)
  if 'v13-is-selected' not in (e.get_attribute('class') or ''):e.click(no_wait_after=True)
  expect(e).to_have_class(re.compile('v13-is-selected'))
 def num(oid,key,value):
  raw=panel.locator(f'[data-v13-property={key}]')
  field=raw if raw.is_visible() else panel.locator(f'[data-v13-property={key}] + .pb-ant-island').get_by_role('spinbutton')
  expect(field).to_be_visible();field.fill(str(value));field.press('Enter');field.press('Tab')
  snap(lambda a:any(x['id']==oid and abs((x.get(key) or 0)-value)<.01 for x in a['visualObjects']))
 # Work from last added shape to avoid overlap of the original default rectangles.
 for oid,x,y in reversed(list(zip(ids,[60,220,420],[100,180,260]))):
  choose(oid);panel.get_by_role('tab',name='General',exact=True).press('Enter')
  num(oid,'w',70);num(oid,'h',60);num(oid,'x',x);num(oid,'y',y)
 p.locator('[data-pb-storage-state=saved]').wait_for();initial=page()
 print('INITIAL',[(o(i)['x'],o(i)['y'],o(i)['w'],o(i)['h']) for i in ids],flush=True)
 obj(ids[0]).click(no_wait_after=True)
 for oid in ids[1:]:obj(oid).click(modifiers=['Control'],no_wait_after=True)
 for oid in ids:expect(obj(oid)).to_have_class(re.compile('v13-is-selected'))
 def menu():
  outer=p.locator('details.v284-dropdown').filter(has=p.locator('[data-v96-align-menu]'))
  if outer.get_attribute('open') is None:outer.locator(':scope > summary').click()
  d=outer.locator('[data-v96-align-menu]')
  if d.get_attribute('open') is None:d.locator(':scope > summary').click()
  return d
 def command(op):
  d=menu();ref=d.locator('[data-v96-align-reference]');print('REFERENCE',ref.input_value(),flush=True);assert ref.input_value()=='selection'
  d=menu();button=d.locator(f'[data-v96-align-run={op}]');expect(button).to_be_enabled();button.click()
 command('distributeX')
 dist=snap(lambda d:any(x['id']==ids[1] and abs(x['x']-240)<.01 for x in d['visualObjects']))
 assert o(ids[0])['x']==60 and o(ids[2])['x']==420 and o(ids[1])['x']==240
 command('top');aligned=snap(lambda d:all(abs(x['y']-100)<.01 for x in d['visualObjects']))
 p.locator('[data-pb-storage-state=saved]').wait_for();assert [(o(i)['x'],o(i)['w'],o(i)['h']) for i in ids]==[(60,70,60),(240,70,60),(420,70,60)]
 p.screenshot(path=str(out/'aligned-en.png'));frozen=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert page()==aligned and dbhash()==frozen;p.screenshot(path=str(out/'aligned-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen
 undo=p.locator('[data-v13-action=undo]:visible').first;expect(undo).to_be_enabled();undo.press('Enter');snap(lambda d:page()==dist)
 redo=p.locator('[data-v13-action=redo]:visible').first;expect(redo).to_be_enabled();redo.press('Enter');snap(lambda d:page()==aligned)
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 p.reload();expect(p.get_by_text('V764',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page()==aligned and dbhash()==frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'align-proof.json').write_text(json.dumps({'version':'V764','ids':ids,'initial':initial,'distributed':dist,'aligned':aligned,'equalGap':110,'localeSQLiteExact':True,'undoRedoExact':True,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS ALIGN DISTRIBUTE UNDO REDO',flush=True);b.close()
