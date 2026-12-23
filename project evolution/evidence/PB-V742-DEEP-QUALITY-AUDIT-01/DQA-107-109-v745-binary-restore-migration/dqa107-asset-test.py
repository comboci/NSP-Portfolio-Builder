import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19238' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000)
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

 p.locator('[data-pb-storage-state=saved]').wait_for()
 assert persistedBytes.read_bytes()==png
 p.screenshot(path=str(out/'real-image-on-page.png'))
 proof={'task':'DQA-107 binary asset seed and UI reference','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','assetSha256':sha,'imageBytes':len(png),'renderedSize':[26,19],'publicId':public['id'],'privateId':private['id'],'pageAUnchanged':True,'pageB':pageB,'imageObjectId':oid,'realImageOnPage':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'asset-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));print(json.dumps(proof,ensure_ascii=False),flush=True);b.close()
