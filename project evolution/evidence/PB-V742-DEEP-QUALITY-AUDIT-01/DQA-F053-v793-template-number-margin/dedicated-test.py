import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18942' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V793',exact=True).first).to_be_visible(timeout=30000)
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
 add=p.get_by_role('button',name='Add page',exact=True).first
 add.press('Enter')
 thumbs=p.locator('.v85-page-item[data-v85-page]:visible')
 expect(thumbs).to_have_count(2)
 first,second=thumbs.evaluate_all('es=>es.map(e=>e.dataset.v85Page)')
 assert first==pg
 def activate(pid):
  thumbs.locator(f'xpath=self::*[@data-v85-page="{pid}"]').press('Enter')
  expect(p.locator('[data-v287-active=true]:visible').first).to_have_attribute('data-v287-page',pid)
 activate(first)
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 def model(pid=None):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   if not pid:return w
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next(x for x in w['pages'] if x['id']==pid)
 def poll(fn):
  for i in range(120):
   r=fn()
   if r:return r
   p.wait_for_timeout(70)
  raise AssertionError('no expected persistence')
 def openNumber():
  tool=p.locator('button[data-number-tool]:visible')
  if not tool.count():dock('toolbox')
  tool.first.press('Enter')
  form=p.locator('[data-number-properties]:visible')
  expect(form).to_be_visible();return form
 natives=[];p.on('dialog',lambda a:(natives.append({'type':a.type,'message':a.message}),a.dismiss()))
 records=[]
 for lang,pid,value in [('fa',first,250),('en',second,300)]:
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  activate(pid)
  name=f'QA independent number {lang}'
  form=openNumber();form.get_by_role('textbox',name='نام' if lang=='fa' else 'Name',exact=True).fill(name)
  field=form.locator('input[name=fontSize] + .pb-ant-island').get_by_role('spinbutton')
  if not field.is_visible():field=form.locator('input[name=fontSize]:visible')
  expect(field).to_be_visible();field.click();field.press('Control+A');field.press_sequentially(str(value),delay=60);field.press('Tab')
  expect(field).to_have_value(str(value))
  margin=0 if lang=='fa' else 300
  marginField=form.locator('input[name=pageNumberMargin] + .pb-ant-island').get_by_role('spinbutton')
  if not marginField.is_visible():marginField=form.locator('input[name=pageNumberMargin]:visible')
  expect(marginField).to_be_visible();marginField.click();marginField.press('Control+A');marginField.press_sequentially(str(margin),delay=60);marginField.press('Tab')
  expect(marginField).to_have_value(str(margin));p.screenshot(path=str(out/f'{lang}-margin-{margin}.png'))
  form.get_by_role('button',name='ذخیره' if lang=='fa' else 'Save',exact=True).press('Enter')
  item=poll(lambda:next((v for v in model().get('pageNumberControls',[]) if v['name']==name),None))
  print('DEDICATED ITEM',lang,item,flush=True)
  assert item.get('fontSize')==value or item.get('definition',{}).get('fontSize')==value,item
  assert model(pid)['pageNumberControlId']==item['id'] and item.get('pageNumberMargin')==margin
  records.append({'locale':lang,'validFontSize':value,'validMargin':margin,'persistedExact':True,'assignedExact':True,'id':item['id']})
 assert len(model()['pageNumberControls'])==2 and all(r['id'] in [v['id'] for v in model()['pageNumberControls']] for r in records)
 assert not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'dedicated-number-proof.json').write_text(json.dumps({'version':'V793','records':records,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 print('OBSERVED DEDICATED NUMBER RANGE',flush=True);b.close()
