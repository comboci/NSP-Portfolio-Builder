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
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V770',exact=True).first).to_be_visible(timeout=30000)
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
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 matcher=p.locator('.v85-page-item[data-v85-page]:visible')
 for _ in range(5):
  old=matcher.count();p.get_by_role('button',name='Add page',exact=True).first.click();expect(matcher).to_have_count(old+1)
 p.locator('[data-pb-storage-state=saved]').wait_for()
 ids=[matcher.nth(i).get_attribute('data-v85-page') for i in range(6)]
 before=dbhash()
 trace_script="""el=>{const root=el.getRootNode();window.__qaMenuTrace=[];const label=n=>n && n.nodeType===1?{tag:n.tagName,cls:String(n.className),page:n.dataset?.v85Page}:null;const record=e=>window.__qaMenuTrace.push({t:performance.now(),type:e.type,button:e.button,target:label(e.target),path:e.composedPath().slice(0,6).map(label),x:e.clientX,y:e.clientY,stackTop:root.querySelector('.v85-page-stack')?.scrollTop,stackLeft:root.querySelector('.v85-page-stack')?.scrollLeft,targetTop:e.target?.scrollTop,targetLeft:e.target?.scrollLeft});for(const ev of ['scroll','pointerdown','contextmenu','mouseup','click'])root.addEventListener(ev,record,true);const obs=new MutationObserver(m=>{for(const x of m){for(const node of [...x.addedNodes,...x.removedNodes])if(node.nodeType===1&&node.matches('.v235-page-context,[data-pb-page-context-menu]'))window.__qaMenuTrace.push({t:performance.now(),type:[...x.addedNodes].includes(node)?'added':'removed',node:label(node)})}});obs.observe(root,{childList:true,subtree:true});return true}"""
 matcher.first.evaluate(trace_script)
 records=[]
 def visible_point(target):
  r=target.locator('.v85-thumb-meta').bounding_box()
  outer=target.locator('xpath=ancestor::div[contains(@class,"v16-panel-body")]').bounding_box()
  assert r and outer
  x=r['x']+12;y=r['y']+12
  if not (outer['x']<x<outer['x']+outer['width'] and outer['y']<y<outer['y']+outer['height']):
   return None
  return x,y
 def attempt(pid,lang,kind):
  target=p.locator(f'.v85-page-item[data-v85-page="{pid}"]:visible')
  if p.locator('[data-pb-page-context-menu]:visible').count():p.keyboard.press('Escape')
  p.evaluate('window.__qaMenuTrace=[]')
  if kind=='auto':
   target.click(button='right',position={'x':14,'y':14})
  elif kind=='settled':
   target.scroll_into_view_if_needed();p.wait_for_timeout(350)
   point=visible_point(target);assert point,('not visible',pid)
   p.mouse.click(*point,button='right')
  else:
   target.scroll_into_view_if_needed()
   point=visible_point(target);assert point
   p.mouse.click(*point,button='right')
  p.wait_for_timeout(350)
  menu=p.locator('[data-pb-page-context-menu]:visible')
  ok=menu.count()==1
  if ok:
   assert menu.locator('[data-pb-page-group=paper]:visible').count()==1
   p.screenshot(path=str(out/f'{lang}-{kind}-{len(records)}.png'))
   p.keyboard.press('Escape');expect(menu).to_have_count(0)
  else:p.screenshot(path=str(out/f'{lang}-{kind}-{len(records)}-failure.png'))
  records.append({'locale':lang,'kind':kind,'page':pid,'menuVisible':ok,'trace':p.evaluate('window.__qaMenuTrace')})
  (out/'page-menu-proof.json').write_text(json.dumps({'version':'V770','task':'DQA-154','records':records,'pageErrors':errors,'nativeDialogs':natives,'sqliteExact':dbhash()==before},ensure_ascii=False,indent=2)+'\n')
  print(lang,kind,pid,ok,flush=True)
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  for kind in ['auto','immediate','settled']:
   for i in [0,5,0,5]:
    attempt(ids[i],lang,kind)
  # A genuine wheel movement after menu creation must still dismiss it.
  for i,dy in [(0,250),(5,-250)]:
   target=p.locator(f'.v85-page-item[data-v85-page="{ids[i]}"]:visible')
   target.scroll_into_view_if_needed();p.wait_for_timeout(300)
   point=visible_point(target);assert point
   p.evaluate('window.__qaMenuTrace=[]')
   p.mouse.click(*point,button='right');menu=p.locator('[data-pb-page-context-menu]:visible');expect(menu).to_be_visible()
   stack=p.locator('.v85-page-stack:visible');rect=stack.bounding_box();mr=menu.bounding_box();oldtop=stack.evaluate('e=>e.scrollTop')
   pts=[(rect['x']+rect['width']*fx,rect['y']+rect['height']*fy) for fx in [0.01,0.03,0.08,0.5,0.92,0.97,0.99] for fy in [0.01,0.03,0.08,0.5,0.92,0.97,0.99]]
   valid=[(x,y) for x,y in pts if not (mr['x']<=x<=mr['x']+mr['width'] and mr['y']<=y<=mr['y']+mr['height']) and stack.evaluate('(el,pt)=>el.contains(el.getRootNode().elementFromPoint(...pt))',[x,y])]
   assert valid,('no exposed scroll target',rect,mr)
   p.mouse.move(*valid[0]);p.mouse.wheel(0,dy);expect(menu).to_have_count(0);p.wait_for_timeout(200)
   newtop=stack.evaluate('e=>e.scrollTop');assert oldtop!=newtop,(oldtop,newtop)
   records.append({'locale':lang,'kind':'real-wheel-after-open','page':ids[i],'menuVisible':False,'expectedClosed':True,'oldTop':oldtop,'newTop':newtop,'trace':p.evaluate('window.__qaMenuTrace')})
   p.screenshot(path=str(out/f'{lang}-real-wheel-{i}.png'))
   (out/'page-menu-proof.json').write_text(json.dumps({'version':'V770','task':'DQA-154','records':records,'pageErrors':errors,'nativeDialogs':natives,'sqliteExact':dbhash()==before},ensure_ascii=False,indent=2)+'\n')
   print(lang,'real wheel closed',oldtop,newtop,flush=True)
 assert all(x['menuVisible'] or x.get('expectedClosed') for x in records),[(x['locale'],x['kind']) for x in records if not x['menuVisible'] and not x.get('expectedClosed')]
 assert len(records)==28 and dbhash()==before and not errors and not natives
 print('PAGE MENU MATRIX DONE',flush=True);b.close()
