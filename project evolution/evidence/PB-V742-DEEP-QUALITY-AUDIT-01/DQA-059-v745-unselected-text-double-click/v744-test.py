import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19216' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def sql_digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def revision():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('select Revision from PB_Workspace').fetchone()[0]
def page(pid):
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  row=q.execute('select PagePayload from PB_Page where Id=?',(pid,)).fetchone()
  assert row and row[0];return json.loads(row[0])
def route_projects(p):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.get_by_text('V744',exact=True).first).to_be_visible(timeout=15000)
 closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
def edit(p,oid,value):
 obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
 p.bring_to_front();p.mouse.move(1050,850);p.wait_for_timeout(650);obj.dblclick(position={'x':170,'y':15});e=p.locator('textarea[data-v18-inline-editor]:visible');expect(e).to_be_focused();e.fill(value);e.press('Control+Enter')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 errors=[];natives=[]
 def browser():
  c=b.new_context(viewport={'width':1920,'height':1080})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.on('pageerror',lambda e:errors.append(str(e)))
  def dialog(d):
   natives.append(d.type)
   if d.type=='beforeunload':d.accept()
   else:d.dismiss()
  p.on('dialog',dialog);p.goto(origin+'/');route_projects(p)
  return c,p
 c,p=browser();p.get_by_role('button',name='Add page',exact=True).first.click()
 art=p.locator('[data-v13-canvas-host] article:visible').first;pid=art.get_attribute('data-v13-page-id')
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.press('Enter');sel=art.locator('[data-v13-object-id].v13-is-selected').first;expect(sel).to_be_visible();oid=sel.get_attribute('data-v13-object-id')
 edit(p,oid,'QA baseline text');expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 assert next(x for x in page(pid)['visualObjects'] if x['id']==oid)['text']=='QA baseline text'
 c2,q=browser()
 expect(q.locator('[data-v13-canvas-host] article:visible').first).to_have_attribute('data-v13-page-id',pid)
 expect(q.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first).to_contain_text('QA baseline text')
 baseline=sql_digest();rows=[]
 def probe(q,locale,delay,selected):
  obj=q.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
  art=q.locator('[data-v13-canvas-host] article:visible').first
  # Reset with a real blank-page click, not through the model.
  rect=art.bounding_box();q.mouse.click(rect['x']+rect['width']*.75,rect['y']+rect['height']*.65)
  expect(obj).not_to_have_class(re.compile('v13-is-selected'))
  if selected:obj.click(position={'x':145,'y':20});expect(obj).to_have_class(re.compile('v13-is-selected'))
  text=obj.locator('.v13-object-text');expect(text).to_be_visible();box=text.bounding_box()
  x=box['x']+box['width']*.78;y=box['y']+box['height']*.5
  q.evaluate("""() => {let host=document.querySelector('[data-pb-module-root]')||[...document.querySelectorAll('*')].find(x=>x.shadowRoot?.querySelector('[data-pb-runtime-host]')); let root=host.shadowRoot; if(!window.__qaProbeEvents){window.__qaProbeEvents=[];for(let t of ['pointerdown','pointerup','pointercancel','lostpointercapture','dblclick','click'])root.addEventListener(t,e=>window.__qaProbeEvents.push({type:e.type,x:e.clientX,y:e.clientY,target:e.composedPath()[0]?.className,token:e.composedPath()[0]?.closest?.('[data-v13-object-token]')?.getAttribute('data-v13-object-token'),at:performance.now()}),true)}window.__qaProbeEvents.length=0}""")
  q.mouse.dblclick(x,y,delay=delay);q.wait_for_timeout(350)
  e=q.locator('textarea[data-v18-inline-editor]:visible');events=q.evaluate('window.__qaProbeEvents')
  row={'locale':locale,'selectedInitially':selected,'delay':delay,'open':e.count()>0,'events':events}
  print('MATRIX',json.dumps(row,ensure_ascii=False),flush=True);rows.append(row)
  q.screenshot(path=str(out/f'{locale}-{delay}-{selected}.png'))
  if e.count():e.press('Escape')
 for locale in ['en','fa']:
  if q.locator('[data-pb-runtime-host]').get_attribute('dir')!=('ltr' if locale=='en' else 'rtl'):q.keyboard.press('Alt+Shift+L')
  expect(q.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if locale=='en' else 'rtl')
  for delay in [40,120,240]:
   for selected in [False,True]:probe(q,locale,delay,selected)
 assert sql_digest()==baseline
 (out/'matrix-proof.json').write_text(json.dumps({'version':'V744','sourceSha':'a1fc71701521ab7d338f9ab3e33c5ed0c01eb015','results':rows,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
