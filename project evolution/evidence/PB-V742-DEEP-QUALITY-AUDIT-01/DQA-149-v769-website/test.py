import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18868' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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

 dock('toolbox');p.locator('[data-v13-type=ourWebsite][data-v13-action=add]:visible').first.click()
 created=snap(lambda d:len(d['visualObjects'])==1)
 obj=created['visualObjects'][0];oid=obj['id'];assert obj['type']=='ourWebsite'
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.count():dock('properties')
 pin=panel.locator('[data-v16-pin=properties]:visible');expect(pin).to_be_visible()
 if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
 expect(panel).to_be_visible()
 specific=panel.get_by_role('tab',name='Specific',exact=True);specific.click()
 fs=panel.locator('fieldset.nsp-property').filter(has=p.locator('[data-v13-property="website.url"]'));expect(fs).to_be_visible()
 def field(key):return fs.locator('[data-v13-property="website.'+key+'"]')
 def set_text(key,value):
  n=field(key)
  if not n.is_visible():n=fs.locator('[data-v13-property="website.'+key+'"] + .pb-ant-island').locator('input').first
  n.fill(value);n.press('Tab')
  return snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid)['websiteOptions'][key]==value)
 def saved_object():return next(o for o in page()['visualObjects'] if o['id']==oid)
 def set_check(key,val):
  n=field(key)
  if not n.is_visible():n=fs.locator('[data-v13-property="website.'+key+'"] + .pb-ant-island').get_by_role('checkbox')
  n.set_checked(val)
  return snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid)['websiteOptions'][key]==val)
 text='NSP QA وب‌سایت آزمایشی'
 set_text('url','https://example.invalid/demo')
 set_text('displayText',text)
 set_check('showGlobe',False)
 c1=saved_object();assert c1['websiteOptions']['url']=='https://example.invalid/demo' and c1['websiteOptions']['displayText']==text
 rendered=canvas.locator('[data-nsp-website]:visible');expect(rendered.locator('[data-nsp-website-caption]')).to_have_text(text)
 expect(rendered.locator('[data-nsp-website-globe]')).to_have_count(0)
 set_check('showGlobe',True);expect(rendered.locator('[data-nsp-website-globe]')).to_be_visible()

 # Exercise every website option through the actual visible controls.
 def expect_option(key,val):
  return snap(lambda d:next(o for o in d['visualObjects'] if o['id']==oid)['websiteOptions'][key]==val)
 def num(key,label,val):
  n=fs.get_by_role('spinbutton',name=label,exact=True);expect(n).to_be_visible();n.fill(str(val));n.press('Tab');return expect_option(key,val)
 def choice(key,label,value,name):
  combo=fs.get_by_role('combobox',name=label,exact=True);expect(combo).to_be_visible();fs.locator('[data-v13-property="website.'+key+'"] + .pb-ant-island .ant-select-selection-item:visible').click()
  opt=p.locator('.ant-select-dropdown:visible .ant-select-item-option').filter(has_text=re.compile('^'+name+'$'))
  expect(opt).to_have_count(1)
  opt.click();return expect_option(key,value)
 set_text('displayText','')
 set_check('showWWW',False);expect(rendered.locator('[data-nsp-website-caption]')).to_have_text('example.invalid/demo')
 set_check('showWWW',True);expect(rendered.locator('[data-nsp-website-caption]')).to_have_text('www.example.invalid/demo')
 set_text('displayText',text);expect(rendered.locator('[data-nsp-website-caption]')).to_have_text(text)
 set_text('fontFamily','Tahoma')
 num('fontSize','Font Size',24);num('iconSize','Icon Size',30);num('spacing','Icon/Text Spacing',12);num('opacity','Opacity',0.7)
 for value,direction in [('right','row-reverse'),('top','column'),('bottom','column-reverse'),('left','row')]:
  choice('iconPosition','Globe Icon Position',value,value.title())
  assert rendered.evaluate("e=>getComputedStyle(e).flexDirection")==direction
 for value in ('left','right','center'):
  choice('alignment','Text Alignment',value,value.title())
  assert rendered.locator('[data-nsp-website-caption]').evaluate("e=>getComputedStyle(e).textAlign")==value
 def color(key,label,new):
  root=fs.locator('[data-v18-for="property:website.'+key+'"]');root.get_by_role('button',name=re.compile('^Choose '+label)).click()
  hexfield=root.get_by_role('textbox',name='Hex color code',exact=True);expect(hexfield).to_be_visible();hexfield.fill(new)
  root.get_by_role('button',name='Apply',exact=True).click();return expect_option(key,new.lower())
 color('fontColor','font color','#336699');color('iconColor','icon color','#AA5522')
 opt=saved_object()['websiteOptions'];print('FINAL WEBSITE OPTIONS',opt,flush=True)
 assert opt['fontFamily']=='Tahoma' and opt['fontSize']==24 and opt['iconSize']==30 and opt['spacing']==12 and opt['opacity']==.7 and opt['fontColor']=='#336699' and opt['iconColor']=='#aa5522'
 p.locator('[data-pb-storage-state=saved]').wait_for();frozen=dbhash();model=page()
 en=out/'en-website-functional.png';p.screenshot(path=str(en))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 fa=out/'fa-website-functional.png';p.screenshot(path=str(fa))
 assert dbhash()==frozen and page()==model
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 assert dbhash()==frozen and page()==model and not errors and not natives
 proof={'task':'DQA-149','version':'V769','scope':'Actual V769 all 13 website properties (URL, authored display, globe, www, four positions, font, sizes, two colors, spacing, three aligns, opacity) tested on synthetic source through visible UI, exact model and SQLite during language switches. No real web navigation.','browser':b.version,'options':opt,'sourceExact':True,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in (en,fa)}}
 (out/'website-functional-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print(proof,flush=True)
 b.close()
