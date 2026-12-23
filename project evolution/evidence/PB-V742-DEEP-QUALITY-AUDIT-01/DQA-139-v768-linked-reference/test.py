import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19070' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 requests=[];c.on('request',lambda r:requests.append(r.url))
 def nav(tab):
  button=root.locator(f'[role="menuitem"][data-menu-id$="-{tab}"]:visible')
  if not button.count():
   closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
   for _ in range(closed.count()):
    if closed.count():closed.first.click()
  button.press('Enter')
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def check(pred):
  end=time.monotonic()+14
  while time.monotonic()<end:
   x=workspace();found=pred(x)
   if found:return found
   p.wait_for_timeout(80)
  raise AssertionError((x.get('activePortfolioId'),[(k.get('name'),len(k.get('pages',[]))) for k in x.get('portfolios',[])]))
 def models():
  return {x['id']:x for x in workspace().get('portfolios',[])}
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   x=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   return next((p for pf in x['portfolios'] for p in pf['pages'] if p['id']==pid),None)
 def openPortfolio(index):
  nav('v76projects')
  expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
  buttons=main.get_by_role('button',name='Open',exact=True)
  if not buttons.count():main.locator('.pb-project-link').first.click()
  buttons.nth(index).press('Enter')
 nav('v76projects')
 openPortfolio(0)
 addPage=main.get_by_role('button',name='Add page',exact=True).first
 addPage.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible')
 art=canvas.locator('article[data-v13-page-id]:visible').first
 pageA=art.get_attribute('data-v13-page-id')
 first=check(lambda w: next((x for x in w['portfolios'] if any(a['id']==pageA for a in x['pages'])),None))
 nav('v76projects')
 main.get_by_role('button',name='+ Portfolio',exact=True).first.click()
 pfName='QA Image target پورتفولیو مقصد'
 dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill(pfName)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 expect(main.get_by_text(pfName,exact=True)).to_be_visible()
 pfB=check(lambda w: next((x for x in w['portfolios'] if x['name']==pfName),None))
 assert first['id']!=pfB['id']
 openPortfolio(1)
 addPage.press('Enter')
 pageB=art.get_attribute('data-v13-page-id')
 assert pageB!=pageA
 check(lambda w:w.get('activePortfolioId')==pfB['id'] and any(x['id']==pageB for x in w.get('pages',[])))
 frozenA=page_at(pageA);frozenB=page_at(pageB)
 nav('image-library')
 lib=p.locator('[data-v222-explorer]:visible')
 expect(lib).to_be_visible()
 stream=io.BytesIO();img=Image.new('RGB',(26,19),(224,137,45));img.putpixel((0,0),(44,9,65));img.save(stream,format='PNG');png=stream.getvalue()
 sha=hashlib.sha256(png).hexdigest();imageName='QA Portfolio link عکس مشترک.png'
 lib.locator('[data-v222-more=""]:visible').click()
 with p.expect_file_chooser(timeout=8000) as ev:p.get_by_role('menuitem',name='Add image',exact=True).click()
 ev.value.set_files({'name':imageName,'mimeType':'image/png','buffer':png})
 confirm=p.get_by_role('dialog',name='Confirm action',exact=True)
 expect(confirm.get_by_text('Add these images to the shared library?',exact=True)).to_be_visible()
 confirm.get_by_role('button',name='Confirm',exact=True).click()
 card=lib.locator('.v222-image-card:visible').filter(has_text=imageName)
 expect(card).to_be_visible(timeout=14000)
 public=check(lambda w:next((x for x in w['globalImageLibrary'] if x['name']==imageName),None))
 persistedBytes=db.parent.parent/'assets'/sha[:2]/(sha+'.png')
 assert persistedBytes.read_bytes()==png
 add=card.get_by_role('button',name='Add to project',exact=True)
 expect(add).to_be_visible()
 commandPhoto=out/'en-image-add-to-project-action.png';p.screenshot(path=str(commandPhoto))
 add.press('Enter')
 private=check(lambda w:next((x for x in w.get('imageLibrary',[]) if x.get('addedFromPublic')==public['id']),None))
 assert private['id']!=public['id'] and private['name']==public['name']==imageName and private['src']==public['src']
 assert page_at(pageA)==frozenA and page_at(pageB)==frozenB
 assert next(x for x in workspace()['globalImageLibrary'] if x['id']==public['id'])==public
 openPortfolio(1)
 expect(art).to_have_attribute('data-v13-page-id',pageB)
 pick=p.locator('[data-v13-type=image][data-v13-action=add]:visible')
 if not pick.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 pick.first.click()
 obj=canvas.locator('.v13-editable[data-v13-object-id]:visible').first
 oid=obj.get_attribute('data-v13-object-id')
 p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
 main.get_by_role('tab',name='Specific',exact=True).press('Enter')
 choose=p.locator('[data-v13-action=choose-object-image]:visible')
 expect(choose).to_be_visible();choose.press('Enter')
 picker=p.locator('.v222-picker[role=dialog]:visible')
 expect(picker).to_be_visible()
 print('ACTUAL IMAGE PICKER',picker.aria_snapshot(),flush=True)
 choice=picker.get_by_role('button',name=imageName,exact=True)
 expect(choice).to_have_count(1)
 chosenId=choice.get_attribute('data-v222-pick-image')
 assert chosenId in (private['id'],public['id'])
 choice.press('Enter');expect(picker).not_to_be_visible()
 bind=check(lambda w:next((o for o in (page_at(pageB) or {}).get('visualObjects',[]) if o['id']==oid and o.get('assetId')==chosenId),None))
 assert bind['imageFileName']==imageName and page_at(pageA)==frozenA
 display=canvas.get_by_role('img',name=imageName,exact=True)
 expect(display).to_be_visible()
 assert display.evaluate("""async e=>{const href=e instanceof HTMLImageElement?e.src:e.querySelector('image')?.getAttribute('href');if(!href)throw Error('Missing local painted asset');const u=new URL(href,location.href);if(u.origin!==location.origin&&!href.startsWith('data:image/png;'))throw Error('Unexpected nonlocal image URL');const image=new Image();image.src=href;await image.decode();return [image.naturalWidth,image.naturalHeight]}""")==[26,19]

 nav('v76projects')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.count():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 savedTarget=page_at(pageB)
 nav('image-library')
 host=p.locator('[data-pb-runtime-host]')


 baseline=dbhash(); originalA=page_at(pageA); originalB=page_at(pageB)
 card.get_by_role('checkbox',name='Select',exact=True).check()
 command=lib.locator('[data-v222-action=delete]:visible')
 if not command.count():command=lib.get_by_role('button',name=re.compile('Delete selected'))
 expect(command).to_be_enabled()

 command.press('Enter')
 modal=p.get_by_role('dialog',name='Delete selected images',exact=True);expect(modal).to_be_visible()
 expect(modal.get_by_role('button',name='Cancel',exact=True)).to_be_focused()
 expect(modal.get_by_text('Delete 1 selected image? Images in use will be kept.',exact=True)).to_be_visible()
 en=out/'en-bulk-delete-modal.png';p.screenshot(path=str(en))
 p.keyboard.press('Escape');expect(modal).not_to_be_visible();expect(command).to_be_focused()
 assert dbhash()==baseline and page_at(pageA)==originalA and page_at(pageB)==originalB
 command.press('Enter');modal=p.get_by_role('dialog');expect(modal).to_be_visible()
 p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','rtl')
 expect(modal.get_by_role('button',name='انصراف',exact=True)).to_be_focused()
 expect(modal.get_by_text('۱ تصویر انتخاب‌شده حذف شود؟ تصاویر در حال استفاده حفظ می‌شوند.',exact=True)).to_be_visible()
 fa=out/'fa-bulk-delete-modal.png';p.screenshot(path=str(fa))
 modal.get_by_role('button',name='انصراف',exact=True).press('Enter');expect(modal).not_to_be_visible();expect(command).to_be_focused()
 assert dbhash()==baseline and page_at(pageA)==originalA and page_at(pageB)==originalB
 command.press('Enter');expect(modal).to_be_visible()
 modal.get_by_role('button',name='حذف',exact=True).click();expect(modal).not_to_be_visible()
 archived=check(lambda w:next((x for x in w['globalImageLibrary'] if x['id']==public['id'] and x.get('catalogArchived')),None))
 assert archived==dict(public,catalogArchived=True)
 assert next(x for x in workspace()['imageLibrary'] if x['id']==private['id'])==private
 p.locator('[data-pb-storage-state=saved]').wait_for()
 assert page_at(pageA)==originalA and page_at(pageB)==originalB and persistedBytes.read_bytes()==png
 expect(lib.locator('[data-v222-view-image="'+public['id']+'"]:visible')).to_have_count(0)
 # The separate private record intentionally shares the same authored filename.
 shownPrivate=lib.locator('[data-v222-view-image="'+private['id']+'"]:visible').count()
 print('EXACT PUBLIC HIDDEN, PRIVATE CARD VISIBLE',shownPrivate,flush=True)
 pic=out/'fa-bulk-delete-result.png';p.screenshot(path=str(pic))
 assert not natives and not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)


 # Actual UI: change existing linked page image from archived public to the same-name private asset.
 p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir','ltr')
 openPortfolio(1);expect(art).to_have_attribute('data-v13-page-id',pageB)
 target=canvas.locator('[data-v13-object-id="'+oid+'"]:visible');expect(target).to_be_visible();target.click()
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.count():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.click()
 specific=main.get_by_role('tab',name='Specific',exact=True);specific.press('Enter')
 choose=p.locator('[data-v13-action=choose-object-image]:visible');expect(choose).to_be_visible();choose.press('Enter')
 picker=p.locator('.v222-picker[role=dialog]:visible');expect(picker).to_be_visible()
 privateChoice=picker.locator('[data-v222-pick-image="'+private['id']+'"]:visible')
 expect(privateChoice).to_be_visible();privateChoice.press('Enter');expect(picker).not_to_be_visible()
 check(lambda w:next((o for o in (page_at(pageB) or {}).get('visualObjects',[]) if o['id']==oid and o.get('assetId')==private['id']),None))
 nav('v76projects');leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.count():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 protected=page_at(pageB);assert page_at(pageA)==originalA
 nav('image-library')
 selected=lib.locator('[data-v222-check="'+private['id']+'"]:visible');expect(selected).to_be_visible();selected.check()
 command=lib.locator('[data-v222-action=delete]:visible');expect(command).to_be_enabled()
 frozen=dbhash();photos={}
 for locale,dir in [('en','ltr'),('fa','rtl')]:
  if host.get_attribute('dir')!=dir:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('dir',dir)
  if not selected.is_checked():selected.check()
  command.press('Enter');modal=p.get_by_role('dialog');expect(modal).to_be_visible()
  modal.get_by_role('button',name='Delete' if locale=='en' else 'حذف',exact=True).click()
  expect(modal).not_to_be_visible()
  warning=p.get_by_text('Selected images are in use and cannot be deleted.' if locale=='en' else 'تصاویر انتخاب‌شده در پروژه استفاده شده‌اند و قابل حذف نیستند.',exact=True)
  expect(warning).to_be_visible()
  pic=out/f'{locale}-linked-private-delete-blocked.png';p.screenshot(path=str(pic));photos[pic.name]=hashlib.sha256(pic.read_bytes()).hexdigest()
  assert dbhash()==frozen and page_at(pageB)==protected and page_at(pageA)==originalA and persistedBytes.read_bytes()==png
  assert next(x for x in workspace()['imageLibrary'] if x['id']==private['id'])==private
 assert not natives and not errors
 proof={'task':'I18N-FR-080','relatedTask':'I18N-FR-257','scope':'Patch57 actual linked private image deletion blocked in EN/FA after attaching it through actual designer picker; SQLite and pages/binary exact.','browser':b.version,'privateAssetId':private['id'],'privatePreserved':True,'sqliteExact':True,'pagesExact':True,'photos':photos}
 (out/'private-reference-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print(proof,flush=True)
 b.close()
