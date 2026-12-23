import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()

archive=base/'pb-release760-linked-zip-export/linked-project-a.zip'
source=json.loads((base/'pb-release760-linked-zip-export/exported-project.json').read_text())
marker='QA-LINKED-A متن';proof=json.loads((base/'pb-release760-linked-zip-export/linked-export-proof.json').read_text());imageName=proof['imageName'];assetSHA=proof['assetSHA']
source_page=source['project']['data']['portfolios'][0]['pages'][0]
source_objects=source_page['visualObjects']
assert any(o.get('text')==marker for o in source_objects)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);errors=[];natives=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.message),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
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
 open_zip('en');dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible();assert digest()==frozen
 dlg.get_by_role('textbox').first.fill('QA linked incoming');dlg.get_by_role('button',name='Confirm',exact=True).click();expect(dlg).not_to_be_visible()
 cases=['distinct incoming name']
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
 expected=next(o for o in source_objects if o.get('text')==marker);actual=next(o for o in found['visualObjects'] if o.get('text')==marker)
 assert {k:v for k,v in actual.items() if k!='id'}=={k:v for k,v in expected.items() if k!='id'}, (actual,expected)
 assert found['id']==source_page['id'] and actual['id']==expected['id']
 w=workspace();assert w.get('activeWorkspaceName')=='QA linked incoming';assert w.get('activeWorkspaceId')==source['project']['workspaceId'];assert len(w.get('projectWorkspaces',[]))==1 and w['projectWorkspaces'][0]['name']==source['project']['name'];assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
  assert q.execute('SELECT Id,Name FROM PB_Project WHERE Id=?',(oldid,)).fetchone()==(oldid,oldname)
  assert q.execute('SELECT Id,Name FROM PB_Portfolio WHERE ProjectId=? ORDER BY Id',(oldid,)).fetchall()==oldport
 imageSource=next(o for o in source_objects if o.get('type')=='image');imageActual=next(o for o in found['visualObjects'] if o.get('type')=='image');assert imageActual['id']==imageSource['id'] and imageActual['imageFileName']==imageName
 # Public asset IDs are deliberately rebound on import (importBackupDependencies); require the new reference to resolve to the original bytes.
 assert imageSource['assetId'].startswith('public-') and imageActual['assetId'].startswith('public-') and imageActual['assetId']!=imageSource['assetId']
 assert all(imageActual[k]==imageSource[k] for k in ['x','y','w','h','objectFit'])
 assert (db.parent.parent/'assets'/assetSHA[:2]/(assetSHA+'.png')).is_file();assert hashlib.sha256((db.parent.parent/'assets'/assetSHA[:2]/(assetSHA+'.png')).read_bytes()).hexdigest()==assetSHA
 assert any(a['id']==imageActual['assetId'] and a['name']==imageName and a.get('repositorySource',{}).get('sourceHash')==assetSHA for a in w.get('globalImageLibrary',[]))
 row=p.locator(f'tr[data-row-key="{w["activeWorkspaceId"]}"]');item=row.locator('xpath=following-sibling::tr[1]').locator('.v223-pf-item:visible')
 if not item.count():row.locator('.pb-project-link').click()
 item.get_by_role('button',name='Open',exact=True).click();canvas=p.locator('[data-v13-canvas-host]');expect(canvas.locator(f'article[data-v13-page-id="{found["id"]}"]:visible')).to_be_visible();expect(canvas.get_by_text(marker,exact=True)).to_be_visible()
 display=canvas.get_by_role('img',name=imageName,exact=True);expect(display).to_be_visible();assert display.evaluate("""async e=>{const href=e instanceof HTMLImageElement?e.src:e.querySelector('image')?.getAttribute('href');if(!href)throw Error('Missing local painted asset');const u=new URL(href,location.href);if(u.origin!==location.origin&&!href.startsWith('data:image/png;'))throw Error('Unexpected nonlocal image URL');const image=new Image();image.src=href;await image.decode();return [image.naturalWidth,image.naturalHeight]}""")==[26,19]
 assert not errors and not natives;p.screenshot(path=str(out/'linked-import-reopen.png'))
 (out/'linked-import-proof.json').write_text(json.dumps({'version':'V767','archiveSHA':hashlib.sha256(archive.read_bytes()).hexdigest(),'assetSHA':assetSHA,'sourceProjectId':source['project']['workspaceId'],'sourcePageId':found['id'],'textObjectExact':True,'imageId':imageActual['id'],'sourceAssetId':imageSource['assetId'],'assetId':imageActual['assetId'],'publicAssetRebound':True,'assetBytesExact':True,'imageGeometryExact':True,'imageRendered26x19':True,'existingNamePreserved':True,'sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n')
 print('PASS LINKED ASSET ZIP IMPORT',flush=True);b.close()
