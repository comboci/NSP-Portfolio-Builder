import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19060' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 files=[]
 for n,color in [('QA image red.png',(220,40,30)),('QA image blue.png',(40,80,220))]:
  f=out/n;Image.new('RGB',(40,30),color).save(f);files.append(str(f))
 select_folder('QA Parent Folder');more_for('QA Parent Folder').click()
 with p.expect_file_chooser() as got:p.locator('[data-v222-menu-action="upload"]:visible').click()
 got.value.set_files(files)
 # Follow the ordinary upload confirmation if shown.
 deadline=time.monotonic()+20
 while time.monotonic()<deadline:
  dlg=p.get_by_role('dialog').last
  if dlg.count() and dlg.is_visible():
   btn=dlg.get_by_role('button',name='Confirm',exact=True)
   if btn.count() and btn.is_enabled():btn.click()
  actual=wait_album('QA Parent Folder')
  if len(actual.get('imageIds',[]))==2:break
  p.wait_for_timeout(200)
 else:raise AssertionError('upload membership not persisted')
 before_ids=actual['imageIds'];assets=cat().get('globalImageLibrary',[]);assetrecords=[x for x in assets if x['id'] in before_ids];assert len(assetrecords)==2
 select_folder('QA Parent Folder');explorer.locator('[data-v222-action="all"]:visible').click();expect(explorer.locator('[data-v222-selection-count="2"]:visible')).to_be_visible()
 p.screenshot(path=str(out/'move-before.png'));more_for('QA Destination').click();p.locator('[data-v222-menu-action="move-selected"]:visible').click()
 deadline=time.monotonic()+15
 while time.monotonic()<deadline:
  src=wait_album('QA Parent Folder');dst=wait_album('QA Destination')
  if not src['imageIds'] and set(dst['imageIds'])==set(before_ids):break
  p.wait_for_timeout(100)
 else:raise AssertionError('move membership not persisted')
 assert [x for x in cat().get('globalImageLibrary',[]) if x['id'] in before_ids]==assetrecords
 p.screenshot(path=str(out/'move-after.png'))

 select_folder('QA Destination');explorer.locator('[data-v222-action="none"]:visible').click()
 target=explorer.locator('[data-v222-image-name="QA image red.png"]:visible');expect(target).to_have_count(1);target.locator('input[type=checkbox]').check()
 before=dbhash();explorer.locator('[data-v222-action="delete"]:visible').click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible();p.screenshot(path=str(out/'delete-confirm.png'))
 dlg.get_by_role('button',name='Cancel',exact=True).click();expect(dlg).not_to_be_visible();assert dbhash()==before
 explorer.locator('[data-v222-action="delete"]:visible').click();dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 approve=dlg.get_by_role('button',name=re.compile('^(Delete|Confirm)$'));expect(approve).to_have_count(1);approve.click();expect(dlg).not_to_be_visible()
 deadline=time.monotonic()+15
 while time.monotonic()<deadline:
  current=cat().get('globalImageLibrary',[])
  remaining=[a for a in current if a.get('name')=='QA image blue.png' and not a.get('catalogArchived')]
  removed=[a for a in current if a.get('name')=='QA image red.png' and not a.get('catalogArchived')]
  if len(remaining)==1 and not removed:break
  p.wait_for_timeout(100)
 else:raise AssertionError('delete not confirmed')
 assert remaining[0]==next(a for a in assetrecords if a['name']=='QA image blue.png')
 membership=wait_album('QA Destination')['imageIds']
 assert remaining[0]['id'] in membership
 expect(explorer.locator('[data-v222-image-name="QA image red.png"]:visible')).to_have_count(0)
 expect(explorer.locator('[data-v222-image-name="QA image blue.png"]:visible')).to_have_count(1)
 badge=explorer.locator('.v222-tree-row').filter(has=p.get_by_text('QA Destination',exact=True)).locator('.v222-folder small').inner_text()
 assert badge=='1' and len(membership)==2;print('FOLDER BADGE',badge,'VISIBLE ACTIVE',1,flush=True)
 p.screenshot(path=str(out/'delete-after.png'));frozen=dbhash();p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert dbhash()==frozen;expect(explorer.locator('.v222-tree-row').filter(has=p.get_by_text('QA Destination',exact=True)).locator('.v222-folder small')).to_have_text('1');p.screenshot(path=str(out/'delete-after-fa.png'))
 p.reload();expect(p.get_by_text('V768',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert dbhash()==frozen and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'delete-proof.json').write_text(json.dumps({'version':'V768','cancelExact':True,'targetRemovedFromActiveCatalog':True,'otherAssetExact':True,'archivedMembershipRetained':len(membership)==2,'folderBadge':badge,'visibleActiveCount':1,'reloadExact':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives,'scope':'Ordinary confirm/cancel removal of synthetic unreferenced image only; other asset and folder preserved.'},indent=2)+'\n')
 print('PASS ARCHIVE BADGE ACTIVE COUNT',flush=True);b.close()
