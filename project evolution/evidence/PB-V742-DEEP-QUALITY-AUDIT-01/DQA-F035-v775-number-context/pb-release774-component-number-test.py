import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19310' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def counts():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  ww=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
  return [q.execute('SELECT count(*) FROM '+table).fetchone()[0] for table in ['PB_Project','PB_Portfolio','PB_Page']]+[len(ww['templates'])]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 c.add_init_script("window.__pbTestPrintInvocations=0;window.print=()=>{window.__pbTestPrintInvocations++}");p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V774',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 dashboard=root.locator('[role="menuitem"][data-menu-id$="-dashboard"]:visible')
 def open_dashboard():
  dashboard.click();expect(p.locator('.pb-statistics')).to_be_visible()
 def check(lang,expected):
  titles=p.locator('.pb-statistics .ant-statistic-title').all_text_contents()
  assert titles==(['Projects','Portfolios','Pages','Templates'] if lang=='en' else ['پروژه‌ها','پورتفولیوها','صفحه‌ها','قالب‌ها']),titles
  vals=p.locator('.pb-statistics .ant-statistic-content').all_text_contents()
  assert [int(x.replace(',','').replace('٬','')) for x in vals]==expected,vals
  if lang=='fa':assert all(not any('0'<=ch<='9' for ch in v) for v in vals),vals
  return vals
 open_dashboard();before=counts();assert check('en',before)
 p.screenshot(path=str(out/'dashboard-before-en.png'))
 p.get_by_role('button',name='Template library',exact=True).click()
 lib=p.locator('.v206-library:visible');expect(lib).to_be_visible()
 group=lib.locator('.v206-tree-scroll details.v206-small-menu > summary:visible').first
 group.press('Enter');creation=p.get_by_role('menuitem',name=re.compile('New template',re.I)).first
 expect(creation).to_be_visible();creation.press('Enter')
 n=p.get_by_role('dialog',name='Enter value',exact=True);expect(n).to_be_visible()
 n.get_by_role('textbox',name='New template name:',exact=True).fill('QA Template شمارنده')
 n.get_by_role('textbox').press('Enter');expect(n).to_have_count(0)
 canvas=p.locator('[data-v13-canvas-host]:visible');expect(canvas).to_be_visible(timeout=14000)

 p.get_by_role('button',name='Save and return',exact=True).press('Enter');expect(lib).to_be_visible(timeout=15000)
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 btn=root.locator('[role="menuitem"][data-menu-id$="-nsp-component-editor"]:visible');btn.press('Enter')
 main=p.locator('main.pb-content');expect(main.get_by_role('heading',name='Component Editor',exact=True)).to_be_visible()
 source=main.get_by_role('row').filter(has_text=re.compile('Hotel Grid')).first
 source.get_by_role('button',name='Duplicate',exact=True).press('Enter');field=p.get_by_role('textbox',name='Duplicate name:',exact=True);expect(field).to_be_visible();field.fill('QA Component page number');field.press('Enter')
 draft=main.get_by_role('row').filter(has_text='QA Component page number');expect(draft).to_be_visible()
 def read():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0]);return next(o for o in w['customComponents'] if o['name']=='QA Component page number')
 prior=read();print('COMPONENT BASE',prior['width'],prior['height'],len(prior['objects']),flush=True)
 draft.get_by_role('button',name='Edit',exact=True).press('Enter');expect(canvas).to_be_visible(timeout=15000)
 panel=p.locator('[data-v16-panel=toolbox]:visible')
 if not panel.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 expect(panel).to_be_visible()
 b0=canvas.locator('[data-v13-object-id]:visible').count()
 tool=panel.locator('[data-v13-action="add"][data-v13-type="pageNumber"]:visible');expect(tool).to_be_enabled();tool.click()
 expect(canvas.locator('[data-v13-object-id]:visible')).to_have_count(b0+1)
 p.screenshot(path=str(out/'number-component-before-save.png'))
 print('NUMBER ADDED',b0,b0+1,flush=True)
 p.get_by_role('button',name='Save and return',exact=True).press('Enter')

 expected=p.get_by_text(re.compile('Only basic|فقط عناصر پایه|Only primitive',re.I)).first
 try:expect(expected).to_be_visible(timeout=6000)
 except Exception:
  print('NOTICE TEXT',p.locator('[role=alert]:visible').all_text_contents(),flush=True)
  p.screenshot(path=str(out/'number-component-other-outcome.png'))
  raise
 p.screenshot(path=str(out/'number-component-save-refused.png'))
 after=read()
 assert after==prior and canvas.locator('[data-v13-object-id]:visible').count()==b0+1 and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'component-number-proof.json').write_text(json.dumps({'version':'V774','before':prior,'after':after,'saveRefused':True,'canvasDraftAdded':True,'notice':expected.inner_text(),'errors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 print('COMPONENT NUMBER SAVE REFUSED',expected.inner_text(),flush=True)
 b.close()
