import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19158' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V742',exact=True).first).to_be_visible(timeout=15000)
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


 # Inspect the actual visual chrome, not the canvas or a stored document's own direction.
 frozen=dbhash();before=page();host=p.locator('[data-pb-runtime-host]')
 rows=[];names=['properties','toolbox','layers','history','pages']
 for lang in ['en','fa']:
  want='ltr' if lang=='en' else 'rtl'
  if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir',want)
  for name in names:
   box=p.locator(f'[data-v16-panel="{name}"]:visible')
   if not box.count():dock(name)
   expect(box).to_be_visible()
   pin=box.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   p.mouse.move(900,600)
   expect(box).to_be_visible()
   def audit():
    return box.evaluate("""e=>{const c=x=>{const s=getComputedStyle(x);return {tag:x.tagName,cls:typeof x.className==='string'?x.className:'',text:(x.innerText||x.getAttribute('aria-label')||'').trim().slice(0,100),dir:s.direction,align:s.textAlign,role:x.getAttribute('role'),rect:Math.round(x.getBoundingClientRect().width)}};const visible=x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden'&&!x.closest('[data-pb-original],[data-v13-canvas-host],.paper,.v85-thumb-inner,[contenteditable=true]');return {frame:c(e),body:c(e.querySelector('.v16-panel-body')||e),controls:[...e.querySelectorAll('button,label,summary,h1,h2,h3,h4,[role=tab],[role=group],input,select,textarea,.v18-property-label,.v16-tool-title,.v85-sidebar-head,.v16-panel-body,.object-inspector,.object-property-grid')].filter(visible).map(c)}}""")
   data=audit();print('DOCK',lang,name,data['frame']['dir'],data['body']['dir'],len(data['controls']),flush=True)
   assert data['body']['dir']==want,(lang,name,data['body'])
   if name=='toolbox':
    buttons=box.locator('.nsp-group button.btn:visible')
    assert buttons.count()>=10
    bchecks=buttons.evaluate_all("""els=>els.map(e=>{const icon=e.querySelector('.v221-tool-graphic,svg'),label=e.querySelector('.v221-tool-text,bdi');return {text:e.innerText,dir:getComputedStyle(e).direction,align:getComputedStyle(e).textAlign,icon:icon?.getBoundingClientRect().x??null,label:label?.getBoundingClientRect().x??null}})""")
    print("TOOLBOX BUTTONS",lang,bchecks,flush=True)
    assert all(x['dir']==want and x['align']=='start' for x in bchecks),bchecks
    paired=[x for x in bchecks if x['icon'] is not None and x['label'] is not None]
    assert len(paired)>=5
    assert all((x['icon']<x['label']) if lang=='en' else (x['icon']>x['label']) for x in paired),paired
    data['buttonDirections']=bchecks
   if name=='layers':
    rootLabel=box.locator('[data-pb-layer-root]')
    expect(rootLabel).to_have_text('Page · Page 1' if lang=='en' else 'صفحه · صفحه 1')
    expect(box.locator('[data-pb-layer-count]')).to_have_text('1 layer · 1 selected' if lang=='en' else '۱ لایه · ۱ انتخاب')
    assert all(c['dir']==want and c['align']=='start' for c in data['controls'] if ('v20-layer-select' in c['cls'] or 'v20-object-select' in c['cls']))
   rows.append({'lang':lang,'panel':name,'mode':'specific' if name=='properties' else 'default','geometry':data})
   p.screenshot(path=str(out/f'{lang}-{name}.png'))
   if name=='properties':
    t=box.get_by_role('tab').filter(has_text=re.compile('^General$' if lang=='en' else '^عمومی$'));expect(t).to_be_visible();t.click()
    data=audit();rows.append({'lang':lang,'panel':name,'mode':'general','geometry':data})
    print('DOCK',lang,name,'general',len(data['controls']),flush=True);p.screenshot(path=str(out/f'{lang}-{name}-general.png'))
    t=box.get_by_role('tab').filter(has_text=re.compile('^Specific$' if lang=='en' else '^اختصاصی$'));t.click()
   assert page()==before and dbhash()==frozen
 proof={'task':'I18N-FR-037/038/218','scope':'Real dock interface computed direction, text alignment and visible control inventory with synthetic shape; both languages, five panels and both inspector tabs. Canvas and user content excluded. Direction mismatches are review candidates, not automatically defects.','browser':b.version,'sqliteExact':True,'observations':rows,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'direction-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');assert not errors;b.close()
