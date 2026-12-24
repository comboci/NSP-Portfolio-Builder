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
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V781',exact=True).first).to_be_visible(timeout=30000)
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
 a=add('shape');b0=add('shape')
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
 choose(b0);panel.get_by_role('tab',name='General',exact=True).press('Enter');raw=panel.locator('[data-v13-property=x]');field=raw if raw.is_visible() else panel.locator('[data-v13-property=x] + .pb-ant-island').get_by_role('spinbutton')
 field.fill('340');field.press('Enter');field.press('Tab');snap(lambda a:any(x['id']==b0 and abs(x['x']-340)<.01 for x in a['visualObjects']));p.locator('[data-pb-storage-state=saved]').wait_for()
 before={id:o(id) for id in [a,b0]}
 obj(a).click(no_wait_after=True);obj(b0).click(modifiers=['Control'],no_wait_after=True)
 expect(obj(a)).to_have_class(re.compile('v13-is-selected'));expect(obj(b0)).to_have_class(re.compile('v13-is-selected'))
 p.keyboard.press('Control+g')
 outmodel=snap(lambda d:len(d['visualObjects'])==2 and all(x.get('groupId') for x in d['visualObjects']))
 group=outmodel['visualObjects'][0]['groupId'];assert group and all(x.get('groupId')==group for x in outmodel['visualObjects'])
 assert all(all(o(id)[k]==before[id][k] for k in ['id','x','y','w','h','type']) for id in [a,b0])
 p.locator('[data-pb-storage-state=saved]').wait_for();p.screenshot(path=str(out/'group-en.png'));frozen=dbhash();model=page()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert page()==model and dbhash()==frozen;p.screenshot(path=str(out/'group-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert dbhash()==frozen

 thumb=p.locator(f'.v85-page-item[data-v85-page="{pg}"]:visible')
 expect(thumb).to_be_visible();thumb.click(button='right',position={'x':14,'y':14})
 p.locator('[data-pb-page-command="copy"]:visible').click()
 def pages():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages']
 end=time.monotonic()+15
 while time.monotonic()<end and len(pages())!=2:p.wait_for_timeout(80)
 pp=pages();assert len(pp)==2
 clone=next(x for x in pp if x['id']!=pg);assert page()==model
 originals=model['visualObjects'];copies=clone['visualObjects'];assert len(copies)==2
 assert set(x['id'] for x in copies).isdisjoint({x['id'] for x in originals})
 gid=copies[0]['groupId'];assert gid and gid!=group and all(x['groupId']==gid for x in copies)
 assert all(all(x.get(k)==y.get(k) for k in ['x','y','w','h','type','background','stroke','name']) for x,y in zip(originals,copies))
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash()
 p.screenshot(path=str(out/'group-copy-en.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert pages()==pp and dbhash()==frozen
 p.screenshot(path=str(out/'group-copy-fa.png'))
 p.reload();expect(p.get_by_text('V781',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert pages()==pp and dbhash()==frozen
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'group-copy-proof.json').write_text(json.dumps({'version':'V781','originalPage':pg,'clonePage':clone['id'],'originalGroup':group,'cloneGroup':gid,'originalIds':[x['id'] for x in originals],'cloneIds':[x['id'] for x in copies],'geometryExact':True,'sourceExact':True,'localeSQLiteExact':True,'reloadExact':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n')
 print('PASS GROUP PAGE COPY',flush=True);b.close()
