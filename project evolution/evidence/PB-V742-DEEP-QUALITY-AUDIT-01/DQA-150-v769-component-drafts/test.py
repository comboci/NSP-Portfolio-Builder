import os,json,sqlite3,hashlib,time,re,io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18847' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 errors=[];natives=[];answers=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value})
  if not answers:d.dismiss();return
  reply=answers.pop(0)
  if reply is None:d.dismiss()
  else:d.accept(reply)
 p.on('dialog',onDialog)
 main=p.locator('main.pb-content')
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
 r=p.locator('.pb-project-link').first;expect(r).to_be_visible()
 if not p.get_by_role('button',name='Open',exact=True).count():r.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 existingPage=p.locator('[data-v13-canvas-host] article[data-v13-page-id]:visible').first.get_attribute('data-v13-page-id')
 btn=root.locator('[role="menuitem"][data-menu-id$="-nsp-component-editor"]:visible')
 btn.press('Enter')
 header=main.get_by_role('heading',name='Component Editor',exact=True)
 expect(header).to_be_visible()
 source=main.get_by_role('row').filter(has_text=re.compile('Hotel Names')).first
 expect(source).to_be_visible()
 oldSource=source.inner_text()
 dupe=source.get_by_role('button',name='Duplicate',exact=True)
 def state():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 before=state()
 dupe.press('Enter');field=main.page.get_by_role('textbox',name='Duplicate name:',exact=True)
 expect(field).to_be_visible()
 old='QA Designer baseline پایه'
 field.fill(old);field.press('Enter')
 draft=main.get_by_role('row').filter(has_text=old)
 expect(draft).to_be_visible()
 def wait(f):
  deadline=time.monotonic()+12
  while time.monotonic()<deadline:
   x=state()
   if f(x):return x
   p.wait_for_timeout(75)
  raise AssertionError([t['name'] for t in x.get('customComponents',[])])
 frozen=wait(lambda w:any(o['name']==old for o in w['customComponents']))
 original=next(o for o in frozen['customComponents'] if o['name']==old)
 def tables():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   names=[x[0] for x in q.execute("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE '%asset%' OR name LIKE '%page%')")]
   return {n:q.execute('SELECT * FROM "'+n+'" ORDER BY 1').fetchall() for n in names}
 untouched=tables()
 targetName='QA disposable definition پیش‌نویس موقت'
 dupe.press('Enter');expect(field).to_be_visible()
 field.fill(targetName);field.press('Enter')
 registry=wait(lambda w:any(o['name']==targetName for o in w['customComponents']))
 target=next(o for o in registry['customComponents'] if o['name']==targetName)
 assert target['id']!=original['id'] and target['nspStatus']=='draft' and original['nspStatus']=='draft'
 assert not any(target['id'] in json.dumps(value,ensure_ascii=False) for key,value in registry.items() if key!='customComponents')
 control=main.locator(f'[data-nsp-def-row="{original["id"]}"]')
 targetRow=main.locator(f'[data-nsp-def-row="{target["id"]}"]')
 remove=targetRow.get_by_role('button',name='Delete',exact=True)
 expect(remove).to_be_enabled()
 before=dbhash();records=[]
 def choose(locale,action):
  delete=targetRow.get_by_role('button',name='Delete' if locale=='en' else 'حذف',exact=True)
  delete.press('Enter')
  dlg=p.get_by_role('dialog',name='Delete component draft' if locale=='en' else 'حذف پیش‌نویس کامپوننت',exact=True)
  expect(dlg).to_be_visible()
  expect(dlg).to_contain_text(targetName)
  assert dlg.get_attribute('aria-modal')=='true'
  cancel=dlg.get_by_role('button',name='Cancel' if locale=='en' else 'انصراف',exact=True)
  expect(cancel).to_be_focused()
  ax=dlg.aria_snapshot()
  photo=f'{locale}-component-draft-delete-modal-{action}.png';p.screenshot(path=str(out/photo))
  if action=='escape':p.keyboard.press('Escape')
  if action=='safe-enter':p.keyboard.press('Enter')
  if action=='confirm':
   okay=dlg.get_by_role('button',name='Delete' if locale=='en' else 'حذف',exact=True)
   okay.press('Enter')
  expect(dlg).not_to_be_visible()
  if action!='confirm':
   expect(delete).to_be_focused();assert dbhash()==before
  records.append({'locale':locale,'action':action,'ax':ax,'photo':photo,'sha256':hashlib.sha256((out/photo).read_bytes()).hexdigest()})
 choose('en','escape');choose('en','safe-enter')
 p.keyboard.press('Alt+Shift+L')
 expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 assert dbhash()==before
 choose('fa','escape');choose('fa','safe-enter');choose('fa','confirm')
 revised=wait(lambda w:all(x['id']!=target['id'] for x in w['customComponents']))
 assert revised['customComponents']==[o for o in registry['customComponents'] if o['id']!=target['id']]
 assert revised['pages']==registry['pages'] and tables()==untouched
 expect(control).to_be_visible();expect(targetRow).to_have_count(0)
 p.reload();p.locator('[data-pb-storage-state=saved]').wait_for()
 if not control.is_visible():
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  btn.press('Enter')
 expect(control).to_be_visible();expect(targetRow).to_have_count(0)
 assert state()['customComponents']==revised['customComponents'] and not natives and not errors
 afterPhoto='fa-component-draft-deleted-after-reopen.png';p.screenshot(path=str(out/afterPhoto))
 proof={'task':'DQA-150','version':'V769','status':'IN_PROGRESS','scenarioOutcome':'SCOPED_LOCAL_PASS','sourceSha':'93f97cc1c20e6f07b0ceeefb367d714045da2737','candidateTree':'514955257815a28652aecc92485dc7010bddbf67','scope':'Independent candidate. Named EN/FA Ant draft delete modal; safe Cancel focused; Escape and unmodified Enter Cancel restore exact opener and leave SQLite unchanged; explicit FA Delete target-only including after live reload.','deletedId':target['id'],'protectedId':original['id'],'beforeCancelSqlHash':before,'browser':b.version,'keyboardResults':records,'afterReloadImage':{'name':afterPhoto,'sha256':hashlib.sha256((out/afterPhoto).read_bytes()).hexdigest()}}
 (out/'component-draft-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
 b.close()
