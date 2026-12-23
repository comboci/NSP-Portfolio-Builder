import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18998' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V765',exact=True).first).to_be_visible(timeout=30000)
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
 sid=add('shape')
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin]:visible').first
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 p.mouse.move(1050,600);p.wait_for_timeout(650);expect(pin).to_have_attribute('aria-pressed','true')
 def o(oid):return next(x for x in page()['visualObjects'] if x['id']==oid)
 def obj(oid):return canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible').first
 def select(oid):
  e=obj(oid);e.click(no_wait_after=True);expect(e).to_have_class(re.compile('v13-is-selected'))
 panel.get_by_role('tab',name='General',exact=True).press('Enter')
 def num(key,value):
  raw=panel.locator(f'[data-v13-property={key}]')
  field=raw if raw.is_visible() else panel.locator(f'[data-v13-property={key}] + .pb-ant-island').get_by_role('spinbutton')
  expect(field).to_be_visible();field.fill(str(value));field.press('Enter');field.press('Tab')
  snap(lambda a:any(x['id']==sid and abs((x.get(key) or 0)-value)<.01 for x in a['visualObjects']))
 num('w',90);num('h',60);num('x',80);num('y',120)
 p.locator('[data-pb-storage-state=saved]').wait_for();initial=page();original=o(sid);select(sid)
 cid=sid;clone=original
 def duplicate_selected():
  duplicate=p.locator('[data-v13-action=duplicate]:visible').first
  if not duplicate.count():
   outer=p.locator('details.v284-dropdown').filter(has=p.locator('[data-v13-action=duplicate]'))
   outer.locator(':scope > summary').click()
   duplicate=outer.locator('[data-v13-action=duplicate]:visible').first
  expect(duplicate).to_be_enabled();duplicate.click()
 def heading():return panel.locator('[data-v18-inspector-target]:visible')
 def generated(oid,name,count):
  v=o(oid);assert v['name']==name and v['pbGeneratedBuiltinName']=={'v':1,'id':oid,'kind':'shape','copyCount':count},v
  return v
 duplicate_selected()
 d1=snap(lambda d:len(d['visualObjects'])==2);did=next(x['id'] for x in d1['visualObjects'] if x['id']!=sid);assert o(sid)==original and all(o(did)[k]==original[k] for k in ['w','h','type'])
 dup=generated(did,'مستطیل جدید — کپی',1);expect(heading()).to_have_text('Rectangle · New rectangle — Copy')
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'duplicate-en.png'));frozen=dbhash()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(heading()).to_contain_text('مستطیل جدید — کپی');assert dbhash()==frozen;p.screenshot(path=str(out/'duplicate-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');expect(heading()).to_have_text('Rectangle · New rectangle — Copy');assert dbhash()==frozen
 duplicate_selected()
 d2=snap(lambda d:len(d['visualObjects'])==3);did2=next(x['id'] for x in d2['visualObjects'] if x['id'] not in [sid,did]);dup2=generated(did2,'مستطیل جدید — کپی — کپی',2);expect(heading()).to_have_text('Rectangle · New rectangle — Copy — Copy')
 # Actual clipboard via context menu, preserving derived default provenance.
 obj(did2).click(button='right',position={'x':80,'y':50})
 menu=p.locator('#v137-menu:visible,.pb-context-menu:visible').last
 print('OBJECT MENU',menu.aria_snapshot(),flush=True)
 copy=menu.get_by_role('menuitem',name=re.compile('^Copy$'));expect(copy).to_be_enabled();copy.click()
 surface=art.locator('.v13-page-surface:visible');surface.click(button='right',position={'x':300,'y':250})
 menu=p.locator('#v137-menu:visible,.pb-context-menu:visible').last;paste=menu.get_by_role('menuitem',name=re.compile('Paste object$'));expect(paste).to_be_enabled();paste.click()
 d3=snap(lambda d:len(d['visualObjects'])==4);cid=next(x['id'] for x in d3['visualObjects'] if x['id'] not in [sid,did,did2]);pasted=generated(cid,dup2['name'],2);assert abs(pasted['x']-300)<2 and abs(pasted['y']-250)<2
 expect(heading()).to_have_text('Rectangle · New rectangle — Copy — Copy');p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'paste-en.png'))
 # Rename the selected pasted object to an actual authored name identical to default text.
 panel.get_by_role('tab',name='General',exact=True).press('Enter');raw=panel.locator('[data-v13-property=name]');field=raw if raw.is_visible() else panel.locator('[data-v13-property=name] + .pb-ant-island input').first
 expect(field).to_be_visible();field.fill('مستطیل جدید');field.press('Enter');field.press('Tab');snap(lambda d:any(x['id']==cid and x['name']=='مستطیل جدید' for x in d['visualObjects']))
 assert not o(cid).get('pbGeneratedBuiltinName');expect(heading()).to_have_text('Rectangle · مستطیل جدید')
 duplicate_selected()
 d4=snap(lambda d:len(d['visualObjects'])==5);aid=next(x['id'] for x in d4['visualObjects'] if x['id'] not in [sid,did,did2,cid]);authored=o(aid);assert authored['name']=='مستطیل جدید — کپی' and not authored.get('pbGeneratedBuiltinName');expect(heading()).to_have_text('Rectangle · مستطیل جدید — کپی')
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'authored-en.png'))
 # Use actual visible Properties delete command rather than a key while toolbar retains focus.
 delete=panel.locator('[data-v13-action=delete-object]:visible').first
 if not delete.count():delete=panel.get_by_role('button',name='Delete',exact=True).first
 expect(delete).to_be_enabled();delete.click()
 deleted=snap(lambda d:len(d['visualObjects'])==4 and all(x['id']!=aid for x in d['visualObjects']))
 assert o(sid)==original and o(did)==dup and o(did2)==dup2
 p.locator('[data-pb-storage-state=saved]').wait_for();undo=p.locator('[data-v13-action=undo]:visible').first;undo.press('Enter');snap(lambda d:d['visualObjects']==d4['visualObjects']);redo=p.locator('[data-v13-action=redo]:visible').first;redo.press('Enter');snap(lambda d:d['visualObjects']==deleted['visualObjects'])
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();model=page()
 p.reload();expect(p.get_by_text('V765',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page()==model and dbhash()==frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'duplicate-proof.json').write_text(json.dumps({'version':'V765','source':original,'duplicate':dup,'repeated':dup2,'pasted':pasted,'authoredDuplicate':authored,'sourceExact':True,'localeSQLiteExact':True,'undoRedoExact':True,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');print('PASS DUPLICATE PROVENANCE COPY PASTE DELETE',flush=True);b.close()
