import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19068' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=json.loads((base/'repo/project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json').read_text())['office']['projects']
eligible=sorted([r for r in fixture if r['useInPortfolio'] and not r['isArchived'] and not r['isPartyOnly'] and not r['mergedIntoProjectId']],key=lambda r:r['id'])
def cat():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
def registry():return cat().get('globalQueries',[])
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[];records=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V768',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()

 root.locator('[role="menuitem"][data-menu-id$="-image-library"]:visible').click()
 explorer=p.locator('[data-v222-explorer]:visible');expect(explorer).to_be_visible()
 def albums():
  w=cat();return w.get('globalImageAlbums',[])+w.get('imageAlbums',[])
 def wait_album(name):
  deadline=time.monotonic()+15
  while time.monotonic()<deadline:
   found=[x for x in albums() if x['name']==name]
   if len(found)==1:return found[0]
   p.wait_for_timeout(80)
  raise AssertionError('folder not persisted')
 def create(parent,name,lang):
  more=explorer.locator('[data-v222-more=""]:visible') if not parent else explorer.locator('[data-v222-more][data-pb-v222-folder-label='+json.dumps(parent,ensure_ascii=False)+']:visible')
  expect(more).to_have_count(1);more.click();p.locator('[data-v222-menu-action="new-folder"]:visible').click()
  dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible();dlg.get_by_role('textbox').fill(name)
  dlg.get_by_role('button',name='Confirm' if lang=='en' else 'تأیید',exact=True).click();expect(dlg).not_to_be_visible()
  return wait_album(name)
 parent=create(None,'QA Parent Folder','en');assert parent.get('parentId') is None and not parent.get('imageIds')

 from PIL import Image
 child=create('QA Parent Folder','QA Destination','en')
 assert child['parentId']==parent['id']
 def more_for(name):return explorer.locator('[data-v222-more][data-pb-v222-folder-label='+json.dumps(name,ensure_ascii=False)+']:visible')
 def select_folder(name):explorer.locator('[data-v222-folder] .v222-folder-name').get_by_text(name,exact=True).click()

 files=[];originals=[]
 for i,color in enumerate([(220,40,30),(40,80,220),(30,180,80),(220,160,10)]):
  f=out/f'QA batch {i+1}.png';Image.new('RGB',(40+i,30+i),color).save(f);files.append(str(f));originals.append(hashlib.sha256(f.read_bytes()).hexdigest())
 select_folder('QA Parent Folder');frozen=dbhash();more_for('QA Parent Folder').click()
 with p.expect_file_chooser() as got:p.locator('[data-v222-menu-action="upload"]:visible').click()
 got.value.set_files([]);assert dbhash()==frozen
 more_for('QA Parent Folder').click()
 with p.expect_file_chooser() as got:p.locator('[data-v222-menu-action="upload"]:visible').click()
 got.value.set_files(files)
 deadline=time.monotonic()+30
 while time.monotonic()<deadline:
  dlg=p.get_by_role('dialog').last
  if dlg.count() and dlg.is_visible():
   btn=dlg.get_by_role('button',name='Confirm',exact=True)
   if btn.count() and btn.is_enabled():btn.click()
  actual=wait_album('QA Parent Folder')
  if len(actual.get('imageIds',[]))==4:break
  p.wait_for_timeout(200)
 else:raise AssertionError('upload membership not persisted')
 ids=actual['imageIds'];records=[x for x in cat().get('globalImageLibrary',[]) if x['id'] in ids];assert len(records)==len(set(ids))==4
 assert sorted(x['name'] for x in records)==[f'QA batch {i+1}.png' for i in range(4)]
 select_folder('QA Parent Folder');expect(explorer.locator('.v222-image-card:visible')).to_have_count(4);p.screenshot(path=str(out/'batch-en.png'))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  actual_hashes=[x[0].lower() for x in q.execute('SELECT Sha256 FROM PB_Asset')]
  assert set(originals).issubset(set(actual_hashes))
  assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)

 frozen=dbhash()
 def previews(lang):
  for n in range(1,5):
   card=explorer.locator(f'[data-v222-image-name="QA batch {n}.png"]:visible')
   img=card.locator('img');expect(img).to_be_visible();assert img.evaluate('img=>img.complete && img.naturalWidth>0')
   card.locator('[data-v222-view-image]').click();panel=p.locator('.v222-lightbox-panel:visible');expect(panel).to_be_visible()
   preview=panel.locator('img');expect(preview).to_be_visible()
   deadline=time.monotonic()+5
   while time.monotonic()<deadline and not preview.evaluate('img=>img.complete && img.naturalWidth>0'):p.wait_for_timeout(100)
   assert preview.evaluate('img=>img.complete && img.naturalWidth>0')
   if n==1:p.screenshot(path=str(out/f'preview-{lang}.png'))
   p.keyboard.press('Escape');expect(panel).not_to_be_visible();assert dbhash()==frozen
 previews('en');p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');previews('fa')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');p.reload();expect(p.get_by_text('V768',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert dbhash()==frozen and wait_album('QA Parent Folder')==actual
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'preview-proof.json').write_text(json.dumps({'version':'V768','thumbnailCount':4,'previewCount':8,'originalHashesPresent':True,'sqliteExact':True,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},indent=2)+'\n')
 print('PASS EIGHT MEDIA PREVIEWS',flush=True);b.close()
