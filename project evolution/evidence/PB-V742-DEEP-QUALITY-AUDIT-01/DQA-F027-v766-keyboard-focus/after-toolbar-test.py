import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19002' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 def focus():
  return p.evaluate("""()=>{let e=document.activeElement;while(e?.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;return {tag:e?.tagName,html:e?.outerHTML?.slice(0,300)}}""")
 result=[]
 for en in [True,False]:
  if not en:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  select(sid);p.wait_for_timeout(300)
  outer=p.locator('details.v284-dropdown').filter(has=p.locator('[data-v13-action=duplicate]'))
  if outer.get_attribute('open') is None:outer.locator(':scope > summary').click()
  duplicate=outer.locator('[data-v13-action=duplicate]:visible').first;expect(duplicate).to_be_enabled();duplicate.click()
  d=snap(lambda d:len(d['visualObjects'])==2);cid=next(x['id'] for x in d['visualObjects'] if x['id']!=sid);expect(obj(cid)).to_have_class(re.compile('v13-is-selected'))
  p.locator('[data-pb-storage-state=saved]').wait_for();f=focus();assert f['tag']=='DIV' and 'v13-canvas-scroll' in f['html'],f;p.keyboard.press('Delete');p.wait_for_timeout(1000)
  immediate=len(page()['visualObjects'])==1;print('TOOLBAR',en,f,immediate,flush=True)
  p.screenshot(path=str(out/('toolbar-'+str(en)+'.png')));assert immediate,('Delete after duplicate failed',f)
  if not immediate:
   # Ensure pointer selection moves actual focus from toolbar to canvas before retry.
   obj(cid).click(position={'x':80,'y':50},no_wait_after=True);expect(obj(cid)).to_have_class(re.compile('v13-is-selected'));p.wait_for_timeout(250);canvasFocus=focus();p.keyboard.press('Delete');snap(lambda d:len(d['visualObjects'])==1)
  else:canvasFocus=None
  assert o(sid)==original;result.append({'locale':'en' if en else 'fa','toolbarFocus':f,'deleteAfterToolbar':immediate,'canvasFocus':canvasFocus,'sourceExact':True})
 # Native text inputs must retain Delete semantics; no object mutation.
 select(sid);panel.get_by_role('tab',name='General' if False else 'عمومی',exact=True).press('Enter')
 raw=panel.locator('[data-v13-property=name]');field=raw if raw.is_visible() else panel.locator('[data-v13-property=name] + .pb-ant-island input').first
 expect(field).to_be_visible();field.click();field.press('Home');field.press('Delete');assert len(page()['visualObjects'])==1
 field.press('Escape');print('TOOLBAR_RESULTS',result,flush=True)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'toolbar-proof.json').write_text(json.dumps({'version':'V766','results':result,'inputDeleteDidNotDeleteObject':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');b.close()
