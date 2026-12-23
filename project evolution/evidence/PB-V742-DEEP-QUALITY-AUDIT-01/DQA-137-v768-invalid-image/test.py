import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19066' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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


 # An ordinary unreadable local image file (no crafted executable content).
 invalid=out/'QA unreadable.png';invalid.write_bytes(b'not an image')
 select_folder('QA Parent Folder');frozen=dbhash()
 more_for('QA Parent Folder').click()
 with p.expect_file_chooser() as got:p.locator('[data-v222-menu-action="upload"]:visible').click()
 got.value.set_files(str(invalid))
 deadline=time.monotonic()+15
 notices=[]
 while time.monotonic()<deadline:
  dlg=p.get_by_role('dialog').last
  if dlg.count() and dlg.is_visible():
   notices.append(dlg.inner_text());p.screenshot(path=str(out/'unreadable.png'))
   button=dlg.get_by_role('button',name=re.compile('^(OK|Confirm|Close)$'))
   if button.count() and button.first.is_enabled():button.first.click();break
  p.wait_for_timeout(100)
 assert notices,'No diagnostic dialog observed'
 assert dbhash()==frozen and not wait_album('QA Parent Folder')['imageIds']
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'invalid-proof.json').write_text(json.dumps({'version':'V768','diagnosticShown':True,'sqliteExact':True,'noMembership':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives},indent=2)+'\n')
 print('PASS UNREADABLE IMAGE DIAGNOSTIC',flush=True);b.close()
