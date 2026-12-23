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
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=30000)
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

 import fitz
 records=[];inv=0
 def nav_projects():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  expect(p.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 def print_button(target):
  target.click();p.get_by_role('button',name='Print / PDF',exact=True).first.click()
 def capture(label,marker,mm=None):
  global inv
  end=time.monotonic()+25
  while time.monotonic()<end and p.evaluate('window.__pbTestPrintInvocations')==inv:
   warn=p.get_by_role('dialog').last
   if warn.count() and warn.is_visible():
    btn=warn.get_by_role('button',name=re.compile(r'^(Confirm|تأیید)$'))
    if btn.is_visible():btn.click()
   p.wait_for_timeout(100)
  assert p.evaluate('window.__pbTestPrintInvocations')==inv+1
  inv+=1
  expect(p.locator('body > #v37-print-snapshot.pb-standalone-print')).to_have_count(1)
  pdf=out/(label+'.pdf');p.pdf(path=str(pdf),prefer_css_page_size=True,print_background=True);p.evaluate("window.dispatchEvent(new Event('afterprint'))")
  with fitz.open(pdf) as d:
   assert len(d)==1
   txt=d[0].get_text();assert marker in txt,(label,txt)
   d[0].get_pixmap().save(out/(label+'.png'))
   size=[round(d[0].rect.width*25.4/72,2),round(d[0].rect.height*25.4/72,2)]
   if mm:assert all(abs(a-b)<1 for a,b in zip(size,mm)),size
   records.append({'label':label,'workspace':catalog()['activeWorkspaceId'],'marker':marker,'sizeMm':size,'options':catalog().get('printOptions',{}),'pdfSHA':hashlib.sha256(pdf.read_bytes()).hexdigest()})
   print(label,size,marker,flush=True)
 def set_bleed(value):
  spin=p.get_by_label('Bleed per edge (mm)',exact=True);spin.fill(str(value));spin.press('Tab')
  wait(lambda:catalog().get('printOptions',{}).get('bleedMm')==value)
  ck=p.get_by_role('checkbox',name='Extend solid background beyond trim',exact=True)
  if not ck.is_checked():ck.check()
  wait(lambda:catalog().get('printOptions',{}).get('bleedEnabled') is True)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 def again():
  p.get_by_role('button',name='Print / Save PDF',exact=True).click()
 import io,zipfile
 from PIL import Image
 markA='QA-LINKED-A متن';markB='QA-PRIVATE-B مستقل';ida=catalog()['activeWorkspaceId'];ao=add_text(markA);save_return()
 def nav(key):root.locator(f'[role="menuitem"][data-menu-id$="-{key}"]:visible').click()
 nav('image-library');lib=p.locator('[data-v222-explorer]:visible');expect(lib).to_be_visible()
 stream=io.BytesIO();img=Image.new('RGB',(26,19),(224,137,45));img.putpixel((0,0),(44,9,65));img.save(stream,format='PNG');png=stream.getvalue();sha=hashlib.sha256(png).hexdigest();imageName='QA synthetic linked عکس.png'
 lib.locator('[data-v222-more=""]:visible').click()
 with p.expect_file_chooser(timeout=8000) as ev:p.get_by_role('menuitem',name='Add image',exact=True).click()
 ev.value.set_files({'name':imageName,'mimeType':'image/png','buffer':png});dlg=p.get_by_role('dialog',name='Confirm action',exact=True);expect(dlg.get_by_text('Add these images to the shared library?',exact=True)).to_be_visible();dlg.get_by_role('button',name='Confirm',exact=True).click()
 card=lib.locator('.v222-image-card:visible').filter(has_text=imageName);expect(card).to_be_visible(timeout=14000)
 public=wait(lambda:next((x for x in catalog().get('globalImageLibrary',[]) if x['name']==imageName),None));assert (db.parent.parent/'assets'/sha[:2]/(sha+'.png')).read_bytes()==png
 card.get_by_role('button',name='Add to project',exact=True).click();private=wait(lambda:next((x for x in catalog().get('imageLibrary',[]) if x.get('addedFromPublic')==public['id']),None));assert private['id']!=public['id']
 nav_projects();row=p.locator(f'tr[data-row-key="{ida}"]');item=row.locator('xpath=following-sibling::tr[1]').locator('.v223-pf-item:visible')
 if not item.count():row.locator('.pb-project-link').click()
 item.get_by_role('button',name='Open',exact=True).click();expect(canvas.locator(f'article[data-v13-page-id="{pg}"]:visible')).to_be_visible()
 pick=p.locator('[data-v13-type=image][data-v13-action=add]:visible')
 if not pick.count():dock('toolbox')
 pick.first.click();obj=canvas.locator('[data-v13-object-id].v13-is-selected').first;oid=obj.get_attribute('data-v13-object-id');dock('properties');p.get_by_role('tab',name='Specific',exact=True).first.click();choose=p.locator('[data-v13-action=choose-object-image]:visible');expect(choose).to_be_visible();choose.click()
 picker=p.locator('.v222-picker[role=dialog]:visible');choice=picker.get_by_role('button',name=imageName,exact=True);expect(choice).to_have_count(1);chosenId=choice.get_attribute('data-v222-pick-image');assert chosenId in (private['id'],public['id']);choice.press('Enter');expect(picker).not_to_be_visible()
 bound=wait(lambda:next((o for o in (page_at(pg) or {}).get('visualObjects',[]) if o['id']==oid and o.get('assetId')==chosenId),None));assert bound['imageFileName']==imageName
 expect(canvas.get_by_role('img',name=imageName,exact=True)).to_be_visible();p.screenshot(path=str(out/'a-linked-image.png'));save_return();a_model=page_at(pg)
 nav_projects();p.get_by_role('button',name=re.compile('Add project',re.I)).click();dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New project name:',exact=True).fill('QA Independent B');dlg.get_by_role('button',name='Confirm',exact=True).click()
 idb=wait(lambda:catalog().get('activeWorkspaceId') if catalog().get('activeWorkspaceName')=='QA Independent B' else None);assert ida!=idb
 p.locator(f'tr[data-row-key="{idb}"]').get_by_role('button',name='+ Portfolio',exact=True).click();dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill('QA Portfolio B');dlg.get_by_role('button',name='Confirm',exact=True).click()
 card=p.get_by_text('QA Portfolio B',exact=True).locator("xpath=ancestor::div[contains(@class,'v223-pf-item')][1]");card.get_by_role('button',name='Open',exact=True).click();p.get_by_role('button',name='Add page',exact=True).first.click();pgb=canvas.locator('article[data-v13-page-id]:visible').first.get_attribute('data-v13-page-id');bo=add_text(markB);save_return();b_model=page_at(pgb)
 frozen=dbhash();target=p.locator(f'tr[data-row-key="{ida}"]').get_by_role('button',name='Export ZIP',exact=True)
 with p.expect_download(timeout=40000) as dl:
  target.click();end=time.monotonic()+15
  while time.monotonic()<end:
   dlg=p.get_by_role('dialog').last
   if dlg.count() and dlg.is_visible():
    for name in ['Export ZIP','Confirm','Continue','Download']:
     btn=dlg.get_by_role('button',name=name,exact=True)
     if btn.count() and btn.first.is_visible() and btn.first.is_enabled():btn.first.click();break
   p.wait_for_timeout(250)
   if not dlg.count():break
 archive=out/'linked-project-a.zip';dl.value.save_as(archive)
 with zipfile.ZipFile(archive) as z:
  assert z.testzip() is None;data=json.loads(z.read(next(n for n in z.namelist() if n.endswith('project.json'))));assert data['project']['workspaceId']==ida and markA in json.dumps(data,ensure_ascii=False) and markB not in json.dumps(data,ensure_ascii=False)
  assert any(hashlib.sha256(z.read(n)).hexdigest()==sha for n in z.namelist() if n.startswith('Image/'));assert len([n for n in z.namelist() if n.startswith('Image/')])>=1
  (out/'exported-project.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
 assert dbhash()==frozen and page_at(pg)==a_model and page_at(pgb)==b_model and catalog()['activeWorkspaceId']==idb and not errors and not natives
 (out/'linked-export-proof.json').write_text(json.dumps({'version':'V760','archiveSHA':hashlib.sha256(archive.read_bytes()).hexdigest(),'assetSHA':sha,'imageName':imageName,'assetId':chosenId,'objectId':oid,'sourceProjectId':ida,'sourcePageId':pg,'protectedProjectId':idb,'protectedPageId':pgb,'markerA':markA,'markerBAbsent':True,'exactSQLite':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2)+'\n');p.screenshot(path=str(out/'export-complete.png'))
 print('PASS LINKED ASSET ZIP EXPORT',flush=True);b.close()
