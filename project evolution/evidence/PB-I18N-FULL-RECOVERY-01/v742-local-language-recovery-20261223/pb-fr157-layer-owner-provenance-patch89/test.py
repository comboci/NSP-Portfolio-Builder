import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19148' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080})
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
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pid)
 first=page_at(pg);assert first.get('pbDefaultName') and first['title']=='صفحه 1'
 thumbs=p.locator('.v85-page-item[data-v85-page]:visible')
 p.get_by_role('button',name='Add page',exact=True).first.click();expect(thumbs).to_have_count(2)
 secondId=thumbs.nth(1).get_attribute('data-v85-page');assert secondId!=pg
 thumb=thumbs.nth(1);thumb.click(button='right',position={'x':15,'y':60})
 p.locator('[data-pb-page-command=rename]:visible').click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 edit=dlg.get_by_role('textbox');expect(edit).to_have_value('Page 2')
 edit.fill(first['title']);dlg.get_by_role('button',name='Confirm',exact=True).click()
 end=time.monotonic()+10
 while time.monotonic()<end:
  second=page_at(secondId)
  if second['title']==first['title'] and not second.get('pbDefaultName'):break
  time.sleep(.05)
 else:raise AssertionError(second)
 assert page_at(pg)==first
 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash();rows=[];host=p.locator('[data-pb-runtime-host]')
 for locale in ('en','fa'):
  want='ltr' if locale=='en' else 'rtl'
  if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir',want)
  for pid,kind in ((pg,'generated'),(secondId,'authored')):
   p.locator(f'.v85-page-item[data-v85-page="{pid}"]:visible').click()
   expect(canvas.locator(f'article[data-v13-page-id="{pid}"]:visible')).to_be_visible()
   panel=p.locator('[data-v16-panel=layers]:visible')
   if not panel.count():dock('layers')
   expect(panel).to_be_visible()
   pin=panel.locator('[data-v16-pin]:visible')
   if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
   p.mouse.move(900,600)
   label=panel.locator('[data-pb-layer-root]')
   expected=('Page · '+('Page 1' if kind=='generated' else 'صفحه 1')) if locale=='en' else 'صفحه · صفحه 1'
   expect(label).to_have_text(expected)
   marker=label.get_attribute('data-pb-layer-owner-en')
   if kind=='generated':assert marker=='Page 1'
   else:assert marker is None
   print(locale,kind,label.inner_text(),marker,flush=True)
   rows.append({'lang':locale,'kind':kind,'label':label.inner_text(),'marker':marker})
   p.screenshot(path=str(out/f'{locale}-{kind}.png'))
   assert page_at(pg)==first and page_at(secondId)==second and dbhash()==frozen
 (out/'owner-provenance-proof.json').write_text(json.dumps({'observations':rows,'sqliteExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},ensure_ascii=False,indent=2));b.close()
