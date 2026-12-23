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
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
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


 import fitz
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as q:
   row=q.execute("SELECT PagePayload FROM PB_Page WHERE Id=?",(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next((page for w in [json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0])]+[x['data'] for x in json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0]).get('projectWorkspaces',[]) if x.get('data')] for pf in w.get('portfolios',[]) for page in pf['pages'] if page['id']==pid),None)
 def models_now():
  return {f["id"]:[page_at(pg["id"]) for pg in f["pages"]] for f in catalog()["portfolios"]}
 def wait(pred):
  end=time.monotonic()+15
  while time.monotonic()<end:
   v=pred()
   if v:return v
   p.wait_for_timeout(80)
  raise AssertionError('wait failed')
 def add_text(marker):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.click()
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick()
  edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  pid=article.get_attribute('data-v13-page-id')
  return wait(lambda:next((obj for obj in (page_at(pid) or {}).get('visualObjects',[]) if obj.get('text')==marker),None))
 def save_return():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300)


 ida=catalog()['activeWorkspaceId'];ao=add_text('QA original protected content متن');save_return();a_model=page_at(pg)
 def nav_projects():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
  p.get_by_role('button',name=re.compile('Add project|افزودن پروژه')).wait_for()
 def project_names(w):
  return {w['activeWorkspaceId']:w['activeWorkspaceName'],**{x['id']:x['name'] for x in w.get('projectWorkspaces',[])}}
 nav_projects();base_names=project_names(catalog());baseline=dbhash()
 p.get_by_role('button',name=re.compile('Add project')).click()
 dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox').first.fill('QA cancelled project');dlg.get_by_role('button',name='Cancel',exact=True).click();expect(dlg).not_to_be_visible()
 assert dbhash()==baseline
 made=[]
 for lang,name in [('en','QA New English پروژه 27'),('fa','پروژه تازه English 42')]:
  if lang=='fa':
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  p.get_by_role('button',name=re.compile('Add project' if lang=='en' else 'افزودن پروژه')).click()
  dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox').first.fill(name);dlg.get_by_role('button',name='Confirm' if lang=='en' else 'تأیید',exact=True).click()
  ident=wait(lambda:catalog().get('activeWorkspaceId') if catalog().get('activeWorkspaceName')==name else None)
  assert ident not in base_names and ident not in [x['id'] for x in made]
  expect(p.locator(f'tr[data-row-key="{ident}"] .pb-project-link')).to_have_text(name)
  p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at(pg)==a_model
  made.append({'id':ident,'name':name,'locale':lang,'portfolios':len(catalog()['portfolios'])});p.screenshot(path=str(out/f'new-{lang}.png'))
 assert all(project_names(catalog())[x['id']]==x['name'] for x in made) and all(project_names(catalog())[k]==v for k,v in base_names.items())
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 frozen=dbhash();p.reload();expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert dbhash()==frozen and page_at(pg)==a_model and all(project_names(catalog())[x['id']]==x['name'] for x in made)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'create-proof.json').write_text(json.dumps({'version':'V767','initialProjects':base_names,'newProjects':made,'cancelExact':True,'protectedExact':True,'reloadExact':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
 print('PASS FRESH PROJECTS EN FA CANCEL',flush=True);b.close()
