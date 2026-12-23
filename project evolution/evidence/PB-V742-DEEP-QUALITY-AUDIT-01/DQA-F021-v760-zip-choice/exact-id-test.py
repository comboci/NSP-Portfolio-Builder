import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()

archive=base/'pb-release758-fresh-zip-export/fresh-project.zip'
source=json.loads((base/'pb-release758-fresh-zip-export/exported-project.json').read_text())
marker='QA-ZIP-NEW متن جدید'
source_page=source['project']['data']['portfolios'][0]['pages'][0]
source_objects=source_page['visualObjects']
assert any(o.get('text')==marker for o in source_objects)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(15000);errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 for _ in range(root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 frozen=digest()
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  oldid,oldname=q.execute('SELECT Id,Name FROM PB_Project').fetchone();oldport=q.execute('SELECT Id,Name FROM PB_Portfolio WHERE ProjectId=? ORDER BY Id',(oldid,)).fetchall();assert q.execute('SELECT count(*) FROM PB_Page').fetchone()==(0,)
 assert oldid!=source['project']['workspaceId']
 def open_zip(lang):
  op=p.get_by_role('button',name='Open a JSON or ZIP project file' if lang=='en' else 'باز کردن پروژه',exact=True)
  if not op.count():op=p.locator('button[title*="JSON"]:visible').first
  expect(op).to_be_visible()
  with p.expect_response(lambda r:'/api/v1/transport/zip/import' in r.url) as resp:
   with p.expect_file_chooser() as fc:op.click()
   fc.value.set_files(archive)
  assert resp.value.status==200
 cases=[]
 for lang in ['en','fa']:
  if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  open_zip(lang);dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
  label='A project with the same name but a different ID already exists. Enter a new name for the incoming file only; the existing project will not change.' if lang=='en' else 'پروژه‌ای همنام با شناسه متفاوت وجود دارد. نام جدید فقط برای فایل ورودی است؛ پروژه موجود تغییر نمی‌کند.'
  expect(dlg.get_by_text(label,exact=True).first).to_be_visible()
  assert digest()==frozen;p.screenshot(path=str(out/f'choice-{lang}.png'))
  dlg.get_by_role('button',name='Cancel' if lang=='en' else 'انصراف',exact=True).click();expect(dlg).not_to_be_visible();assert digest()==frozen
  cases.append(lang+' cancellation exact SQLite')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr')
 open_zip('en');dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('textbox').first.fill(source['project']['name']);dlg.get_by_role('button',name='Confirm',exact=True).click()
 expect(p.get_by_text('This name is already in use. Enter a different name for the imported file.',exact=True).first).to_be_visible(timeout=8000)
 dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible();assert digest()==frozen;cases.append('invalid duplicate name no mutation')
 dlg.get_by_role('textbox').first.fill('QA incoming only متن تازه');dlg.get_by_role('button',name='Confirm',exact=True).click();expect(dlg).not_to_be_visible()
 deadline=time.monotonic()+30
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def find_page():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   for row in q.execute('SELECT PagePayload FROM PB_Page where PagePayload is not null'):
    pg=json.loads(row[0])
    if any(o.get('text')==marker for o in pg.get('visualObjects',[])):return pg
   w=workspace()
   return next((pg for v in [w]+[q['data'] for q in w.get('projectWorkspaces',[]) if q.get('data')] for f in v.get('portfolios',[]) for pg in f.get('pages',[]) if any(o.get('text')==marker for o in pg.get('visualObjects',[]))),None)
 found=None
 while time.monotonic()<deadline:
  found=find_page()
  if found:break
  assert not p.locator('[role=dialog]:visible').count(), 'Unexpected further confirmation during distinct-ID import'
  p.wait_for_timeout(120)
 assert found, 'Imported marker not found'
 assert any(o.get('text')==marker for o in found['visualObjects'])
 # IDs and object/content model compare, ignoring project identity if duplicate rename created a new project.
 expected=source_objects[0];actual=next(o for o in found['visualObjects'] if o.get('text')==marker)
 assert {k:v for k,v in actual.items() if k!='id'}=={k:v for k,v in expected.items() if k!='id'}, (actual,expected)
 assert found['id']==source_page['id'] and actual['id']==expected['id']
 w=workspace();assert w.get('activeWorkspaceName')=='QA incoming only متن تازه';assert w.get('activeWorkspaceId')==source['project']['workspaceId'];assert len(w.get('projectWorkspaces',[]))==1 and w['projectWorkspaces'][0]['name']==source['project']['name'];assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
  assert q.execute('SELECT Id,Name FROM PB_Project WHERE Id=?',(oldid,)).fetchone()==(oldid,oldname)
  assert q.execute('SELECT Id,Name FROM PB_Portfolio WHERE ProjectId=? ORDER BY Id',(oldid,)).fetchall()==oldport
 p.screenshot(path=str(out/'fresh-zip-import.png'))
 (out/'zip-import-proof.json').write_text(json.dumps({'version':'V760','archiveSHA':hashlib.sha256(archive.read_bytes()).hexdigest(),'marker':marker,'pageId':found['id'],'objectId':actual['id'],'collisionCases':cases,'incomingNameOnly':True,'existingNamePreserved':True,'sourceObjectExact':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
 import zipfile
 imported_id=w['activeWorkspaceId'];target=p.locator(f'tr[data-row-key="{imported_id}"]').get_by_role('button',name='Export ZIP',exact=True)
 with p.expect_download(timeout=40000) as dl:
  target.click()
  end=time.monotonic()+15
  while time.monotonic()<end:
   dlg=p.get_by_role('dialog').last
   if dlg.count() and dlg.is_visible():
    for name in ['Export ZIP','Confirm','Continue','Download']:
     btn=dlg.get_by_role('button',name=name,exact=True)
     if btn.count() and btn.first.is_visible() and btn.first.is_enabled():btn.first.click();break
   p.wait_for_timeout(250)
   if not dlg.count():break
 archive=out/'exact-id.zip';dl.value.save_as(archive)
 with zipfile.ZipFile(archive) as z:
  data=json.loads(z.read(next(n for n in z.namelist() if n.endswith('project.json'))));assert data['project']['workspaceId']==imported_id and data['project']['name']=='QA incoming only متن تازه'
 frozen2=digest();open_zip('en');dlg=p.get_by_role('dialog',name='Confirm action',exact=True);expect(dlg).to_be_visible();expect(dlg.get_by_text('This will overwrite current changes and private resources.',exact=False)).to_be_visible()
 p.screenshot(path=str(out/'exact-id-confirm.png'));dlg.get_by_role('button',name='Cancel',exact=True).click();expect(dlg).not_to_be_visible();assert digest()==frozen2;assert not errors and not natives
 (out/'confirm-proof.json').write_text(json.dumps({'version':'V760','exactID':imported_id,'sameName':data['project']['name'],'confirmShown':True,'cancelExactSQLite':True,'nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
 print('PASS EXACT ID CONFIRM CANCEL',flush=True);b.close()
