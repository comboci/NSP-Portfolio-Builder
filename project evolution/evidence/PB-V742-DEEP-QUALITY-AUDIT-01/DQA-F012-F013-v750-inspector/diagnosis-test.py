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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V750',exact=True).first).to_be_visible(timeout=30000)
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

 change('opacity',42,.42)
 p.evaluate("""()=>{const root=document.querySelector('#portfolio-root').shadowRoot;window.qaNumberEvents=[];for(const type of ['input','change','keydown','keyup','focusout'])root.addEventListener(type,e=>{const n=e.composedPath()[0];if(n.matches?.('input')&&(n.getAttribute('aria-label')?.includes('Opacity')||n.dataset.v13Property==='opacity'))window.qaNumberEvents.push({type,value:n.value,key:e.key,original:n.dataset.v13Property||null,prevented:e.defaultPrevented})},true)}""")
 def sample(label):
  x={'step':label,'visible':input_ui('opacity').input_value(),'native':panel.locator('input[data-v13-property=opacity]').input_value(),'persisted':page()['visualObjects'][0]['opacity'],'events':p.evaluate('window.qaNumberEvents')};records.append(x);print(x,flush=True)
  (out/'number-diagnosis.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n')
 ui=input_ui('opacity');ui.focus();sample('before-arrow');ui.press('ArrowUp');sample('after-arrow');ui.press('Tab');stable();sample('after-blur');p.screenshot(path=str(out/'arrow.png'))
 ui=input_ui('opacity');ui.fill('');sample('blank-input');ui.press('Tab');stable();sample('blank-blur');p.screenshot(path=str(out/'blank.png'))
 print('completed actual diagnosis',flush=True);b.close()
