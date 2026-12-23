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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V752',exact=True).first).to_be_visible(timeout=30000)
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
 observations=[]
 for lang,new in [('en','#aabbcc'),('fa','#123456')]:
  if lang=='fa':
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  want='ltr' if lang=='en' else 'rtl'
  labels=panel.evaluate("""e=>[...e.querySelectorAll('.v18-property-label,summary,h4')].filter(x=>x.getClientRects().length&&x.checkVisibility()).map(x=>({text:(x.innerText||'').trim().slice(0,120),direction:getComputedStyle(x).direction,align:getComputedStyle(x).textAlign}))""")
  print('LABEL DIRECTION',lang,labels,flush=True)
  assert labels and all(x['direction']==want and x['align'] in ('start','left' if lang=='en' else 'right') for x in labels)
  values={'opacity':(42,.42),'shadowX':(-12,-12),'shadowY':(15,15),'shadowBlur':(7,7),'shadowStrength':(35,35)} if lang=='en' else {'opacity':(88,.88),'shadowX':(12,12),'shadowY':(-15,-15),'shadowBlur':(9,9),'shadowStrength':(45,45)}
  numeric={}
  for key,(uiValue,modelValue) in values.items():
   ax=change(key,uiValue,modelValue);numeric[key]={'input':uiValue,'model':page()['visualObjects'][0][key],'accessibility':ax}
  p.locator('[data-pb-storage-state=saved]').wait_for();visual=obj(rg).evaluate('e=>({opacity:getComputedStyle(e).opacity,shadow:getComputedStyle(e).boxShadow})')
  assert abs(float(visual['opacity'])-values['opacity'][1])<.001,visual
  print('NUMERIC',lang,numeric,visual,flush=True);p.screenshot(path=str(out/f'{lang}-numeric.png'))
  box=open_palette();ax=box.aria_snapshot();print('PALETTE',lang,ax,flush=True)
  count=box.locator('.v18-color-swatch:visible').count();assert count==24
  expect(box.get_by_role('slider',name='Hue' if lang=='en' else 'طیف رنگ',exact=True)).to_be_visible()
  initial_color=page()['visualObjects'][0]['background'];before=dbhash()
  hx=box.get_by_role('textbox',name='Hex color code' if lang=='en' else 'کد رنگ',exact=True)
  expect(hx).to_be_visible();hx.fill('#ZZZZZZ');hx.press('Enter')
  err=box.locator('.v18-color-error:visible');expect(err).to_be_visible();error=err.inner_text();print('INVALID',lang,error,flush=True)
  assert dbhash()==before
  err.scroll_into_view_if_needed();p.screenshot(path=str(out/f'{lang}-invalid.png'))
  hx.press('Escape');expect(box).not_to_be_visible()
  assert dbhash()==before
  box=open_palette();hx=box.get_by_role('textbox',name='Hex color code' if lang=='en' else 'کد رنگ',exact=True)
  hx.fill('#ABC' if lang=='en' else '#123456');hx.press('Enter')
  state=snap(lambda a:a['visualObjects'][0].get('background','').lower()==new)
  p.locator('[data-pb-storage-state=saved]').wait_for()
  assert state['visualObjects'][0]['id']==rg and all(state['visualObjects'][0][k]==initial[k] for k in ('x','y','w','h','type'))
  css=obj(rg).evaluate('e=>getComputedStyle(e).backgroundColor')
  print('COLOR',lang,new,css,flush=True)
  assert css==('rgb(170, 187, 204)' if lang=='en' else 'rgb(18, 52, 86)')
  p.screenshot(path=str(out/f'{lang}-applied.png'))
  box=open_palette();hue=box.get_by_role('slider',name='Hue' if lang=='en' else 'طیف رنگ',exact=True)
  expect(hue).to_be_visible();hue.press('ArrowRight')
  hueState=snap(lambda a:a['visualObjects'][0].get('background','').lower()!=new)['visualObjects'][0]
  p.locator('[data-pb-storage-state=saved]').wait_for()
  assert all(hueState[k]==initial[k] for k in ('id','x','y','w','h','type'))
  hueColor=hueState['background'];hueCss=obj(rg).evaluate('e=>getComputedStyle(e).backgroundColor')
  assert hueCss=='rgb('+', '.join(str(int(hueColor[i:i+2],16)) for i in (1,3,5))+')'
  print('KEYBOARD HUE',lang,hueColor,hueCss,flush=True)
  if box.is_visible():hue.press('Escape');expect(box).not_to_be_visible()
  p.screenshot(path=str(out/f'{lang}-hue-keyboard.png'))
  observations.append({'hueKeyboardColor':hueColor,'hueKeyboardCSS':hueCss,'locale':lang,'labels':labels,'numeric':numeric,'canvasComputed':visual,'ax':ax,'swatchCount':count,'invalidError':error,'color':new,'css':css,'previousColor':initial_color,'sqlNoInvalidMutation':True})
 assert not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 proof={'task':'DQA-026/027/052/053/057','scope':'Actual shape inspector labels direction, numeric effects persistence + canvas, actual palette keyboard/invalid and valid hex, isolated SQLite and geometry.','browser':b.version,'observations':observations,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'color-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');b.close()
