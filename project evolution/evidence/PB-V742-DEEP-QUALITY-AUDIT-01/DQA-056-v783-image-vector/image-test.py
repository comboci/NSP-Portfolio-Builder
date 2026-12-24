import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19398' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V783',exact=True).first).to_be_visible(timeout=15000)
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
 requests=[];writes=[];c.on('request',lambda r:requests.append(r.url));c.on('response',lambda r:writes.append({'url':r.url.replace(origin,''),'status':r.status,'method':r.request.method}) if r.request.method=='PUT' and '/api/v1/' in r.url else None)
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
   return next((p for w in [x]+[q['data'] for q in x.get('projectWorkspaces',[]) if q.get('data')] for pf in w.get('portfolios',[]) for p in pf['pages'] if p['id']==pid),None)
 def openPortfolio(index):
  nav('v76projects')
  expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
  buttons=main.get_by_role('button',name='Open',exact=True)
  if not buttons.count():main.locator('.pb-project-link').first.click()
  buttons.nth(index).press('Enter')
 def addText(value):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  tool.first.click()
  r=p.locator('[data-v13-canvas-host]:visible [data-v13-object-id].v13-editable:visible').first
  r.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused()
  e.fill(value);e.press('Control+Enter');expect(r).to_contain_text(value)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 nav('v76projects')
 openPortfolio(0)
 addPage=main.get_by_role('button',name='Add page',exact=True).first
 addPage.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible')
 art=canvas.locator('article[data-v13-page-id]:visible').first
 pageA=art.get_attribute('data-v13-page-id')
 first=check(lambda w: next((x for x in w['portfolios'] if any(a['id']==pageA for a in x['pages'])),None))
 addText('QA Protected unrelated متن پورتفولیو دیگر')
 nav('v76projects')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.count():leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 protected=page_at(pageA)
 assert protected['visualObjects'][0]['text']=='QA Protected unrelated متن پورتفولیو دیگر'
 originalWorkspace=workspace()['activeWorkspaceId']
 newProject='QA Timeline workspace فضای جدا'
 main.get_by_role('button',name=re.compile('Add project',re.I)).click()
 dlg=p.get_by_role('dialog').last
 dlg.get_by_role('textbox',name='New project name:',exact=True).fill(newProject)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 wid=check(lambda w:w.get('activeWorkspaceId') if w.get('activeWorkspaceName')==newProject else None)
 assert wid!=originalWorkspace
 targetRow=main.locator(f'tr[data-row-key="{wid}"]')
 targetRow.get_by_role('button',name='+ Portfolio',exact=True).click()
 dlg=p.get_by_role('dialog').last;pf='QA Timeline portfolio شاخه'
 dlg.get_by_role('textbox',name='New portfolio name:',exact=True).fill(pf)
 dlg.get_by_role('button',name='Confirm',exact=True).click()
 targetPF=check(lambda w:next((x for x in w['portfolios'] if x['name']==pf),None))
 # Real local synthetic image added through the Library UI before opening project B.
 nav('image-library');lib=p.locator('[data-v222-explorer]:visible');expect(lib).to_be_visible()
 stream=io.BytesIO();img=Image.new('RGB',(26,19),(224,137,45));img.putpixel((0,0),(44,9,65));img.save(stream,format='PNG');png=stream.getvalue();sha=hashlib.sha256(png).hexdigest();imageName='QA synthetic group عکس.png'
 lib.locator('[data-v222-more=""]:visible').click()
 with p.expect_file_chooser(timeout=8000) as ev:p.get_by_role('menuitem',name='Add image',exact=True).click()
 ev.value.set_files({'name':imageName,'mimeType':'image/png','buffer':png});dlg=p.get_by_role('dialog',name='Confirm action',exact=True);expect(dlg.get_by_text('Add these images to the shared library?',exact=True)).to_be_visible();dlg.get_by_role('button',name='Confirm',exact=True).click()
 card=lib.locator('.v222-image-card:visible').filter(has_text=imageName);expect(card).to_be_visible(timeout=14000)
 public=check(lambda w:next((x for x in w.get('globalImageLibrary',[]) if x['name']==imageName),None));assetfile=db.parent.parent/'assets'/sha[:2]/(sha+'.png');assert assetfile.read_bytes()==png
 card.get_by_role('button',name='Add to project',exact=True).click();private=check(lambda w:next((x for x in w.get('imageLibrary',[]) if x.get('addedFromPublic')==public['id']),None));assert private['id']!=public['id']
 nav('v76projects')
 targetRow=main.locator(f'tr[data-row-key="{wid}"]')
 if not main.get_by_text(pf,exact=True).count():targetRow.locator('.pb-project-link').click()
 card=main.get_by_text(pf,exact=True).locator("xpath=ancestor::div[contains(@class,'v223-pf-item')][1]")
 card.get_by_role('button',name='Open',exact=True).press('Enter')
 addPage.press('Enter')
 pageB=art.get_attribute('data-v13-page-id')
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 protectedLive=page_at(pageA);records=[]
 def toolbox():
  panel=p.locator('[data-v16-panel=toolbox]:visible')
  if not panel.is_visible():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  expect(panel).to_be_visible()
  pin=panel.locator('[data-v16-pin]:visible')
  if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
  for details in panel.locator('details:not([open]):visible').all():details.locator('summary').click()
  return panel
 def saved():
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
  assert page_at(pageA)==protectedLive
 def insert(t,once=False):
  panel=toolbox();action='add-once' if once else 'add';button=panel.locator(f'[data-v13-action="{action}"][data-v13-type="{t}"]:visible')
  expect(button).to_have_count(1);expect(button).to_be_enabled()
  prior=page_at(pageB);ids={o['id'] for o in prior['visualObjects']}
  button.click()
  now=check(lambda w:page_at(pageB) if len(page_at(pageB)['visualObjects'])==len(ids)+1 else None)
  new=[o for o in now['visualObjects'] if o['id'] not in ids];assert len(new)==1 and new[0]['type']==t,(t,new)
  assert bool(new[0].get('once',False))==once,(t,new[0].get('once'))
  saved()
  return prior,now,new[0]



 host=p.locator('[data-pb-runtime-host]')
 if host.get_attribute('lang')!='en':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang','en')
 for _ in range(3):
  _,_,new=insert('image',False);oid=new['id']
  panel=p.locator('[data-v16-panel=properties]:visible')
  if not panel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
  expect(panel).to_be_visible();panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
  choose=panel.locator('[data-v13-action=choose-object-image]:visible');expect(choose).to_be_visible();choose.press('Enter')
  picker=p.locator('.v222-picker[role=dialog]:visible');choice=picker.get_by_role('button',name=imageName,exact=True);expect(choice).to_have_count(1)
  chosenId=choice.get_attribute('data-v222-pick-image');assert chosenId in (private['id'],public['id']);choice.press('Enter');expect(picker).not_to_be_visible()
  bound=check(lambda w:next((o for o in page_at(pageB)['visualObjects'] if o['id']==oid and o.get('assetId')==chosenId),None));assert bound['imageFileName']==imageName
  saved()
 assert assetfile.read_bytes()==png
 orig=page_at(pageB);ids=[x['id'] for x in orig['visualObjects']];assert len(ids)==3
 surface=art.locator('[data-v13-surface]:visible');box=surface.bounding_box()
 surface.click(button='right',position={'x':min(400,int(box['width'])-20),'y':15})
 menu=p.get_by_role('menuitem',name='Select all',exact=True);expect(menu).to_be_visible();menu.click()
 selected=art.locator('[data-v13-object-id].v13-is-selected:visible');expect(selected).to_have_count(3)
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
 expect(panel).to_be_visible();pin=panel.locator('[data-v16-pin]:visible')
 if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
 for lang,width,style,label in [('en',42,'contain','Fit'),('fa',80,'fill','کشیده'),('en',100,'cover','Fill frame')]:
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  # Check the selection and exact numeric/enum behavior.
  expect(panel.get_by_text(re.compile(r'^[3۳] (objects selected|عنصر انتخاب‌شده)$'))).to_be_visible(timeout=5000)
  # Same type supports specific controls.
  panel.get_by_role('tab',name='Specific' if lang=='en' else 'اختصاصی',exact=True).click()
  snap=panel.aria_snapshot();print('MIXED AX',lang,snap,flush=True)
  if lang=='en':assert not re.search(r'[\u0600-\u06ff]',snap),snap
  prior=page_at(pageB)
  control=panel.locator('input[data-v13-multi-property=opacity] + .pb-ant-island').get_by_role('spinbutton')
  expect(control).to_be_visible();control.fill(str(width));control.press('Tab')
  after=check(lambda w:page_at(pageB) if all(abs(o.get('opacity',1)-width/100)<1e-8 for o in page_at(pageB)['visualObjects']) else None)
  assert all(all(o.get(k)==next(z for z in prior['visualObjects'] if z['id']==o['id']).get(k) for k in ['id','type','text','x','y','w','h','background']) for o in after['visualObjects'])
  assert page_at(pageA)==protectedLive
  p.screenshot(path=str(out/(lang+'-'+str(width)+'.png')))
  undo=p.locator('[data-v13-action=undo]:visible').first;expect(undo).to_be_enabled();undo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==prior else None)
  redo=p.locator('[data-v13-action=redo]:visible').first;expect(redo).to_be_enabled();redo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==after else None)
  expect(selected).to_have_count(3)
  specific=panel.get_by_role('tab',name='Specific' if lang=='en' else 'اختصاصی',exact=True)
  if specific.get_attribute('aria-selected')!='true':specific.press('Enter')
  combo=panel.locator('select[data-v13-multi-property=objectFit] + .pb-ant-island').get_by_role('combobox')
  expect(combo).to_be_enabled();combo.press('ArrowDown');expect(combo).to_have_attribute('aria-expanded','true')
  print('IMAGE FIT OPTIONS',lang,p.locator('.ant-select-dropdown:visible').aria_snapshot(),flush=True)
  p.locator('.ant-select-dropdown:visible .ant-select-item-option').get_by_text(label,exact=True).click()
  afterStyle=check(lambda w:page_at(pageB) if all(o.get('objectFit')==style for o in page_at(pageB)['visualObjects']) else None)
  assert all(all(o.get(k)==next(z for z in after['visualObjects'] if z['id']==o['id']).get(k) for k in ['id','type','text','x','y','w','h','background','opacity','assetId','imageFileName']) for o in afterStyle['visualObjects'])
  undo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==after else None)
  redo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==afterStyle else None)
  assert page_at(pageA)==protectedLive
  p.mouse.move(1100,500);p.keyboard.press('Escape');p.screenshot(path=str(out/(lang+'-'+str(width)+'-'+style+'.png')))
  records.append({'locale':lang,'aria':snap,'opacityPercent':width,'style':style,'otherGeometryExact':True,'undoRedoExact':True,'protectedExact':True})
  (out/'mixed-group-proof.json').write_text(json.dumps({'version':'V783','records':records,'types':[x['type'] for x in orig['visualObjects']],'protectedExact':True,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))

 final=page_at(pageB)
 assert assetfile.read_bytes()==png
 assert all(o.get('assetId') in (public['id'],private['id']) for o in final['visualObjects'])
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('OBSERVED IMAGE GROUP',flush=True);b.close()
