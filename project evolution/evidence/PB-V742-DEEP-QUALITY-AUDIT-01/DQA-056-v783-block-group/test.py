import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19418' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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

 parents=[];childIds=[]
 def dock_properties():
  pane=p.locator('[data-v16-panel=properties]:visible')
  if not pane.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
  expect(pane).to_be_visible();pin=pane.locator('[data-v16-pin]:visible')
  if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
  p.mouse.move(1100,550);p.keyboard.press('Escape')
  return pane
 for pos in [30,30]:
  _,_,block=insert('block',False);bid=block['id'];parents.append(bid)
  panel=dock_properties();panel.get_by_role('tab',name='General',exact=True).press('Enter')
  ctrl=panel.locator('[data-v13-property=x] + .pb-ant-island').get_by_role('spinbutton')
  if not ctrl.is_visible():ctrl=panel.locator('[data-v13-property=x]:visible')
  ctrl.fill(str(pos));ctrl.press('Tab');check(lambda w:next((o for o in page_at(pageB)['visualObjects'] if o['id']==bid and o['x']==pos),None))
  if len(parents)==2:
   ycontrol=panel.locator('[data-v13-property=y] + .pb-ant-island').get_by_role('spinbutton')
   if not ycontrol.is_visible():ycontrol=panel.locator('[data-v13-property=y]:visible')
   ycontrol.fill('360');ycontrol.press('Tab');check(lambda w:next((o for o in page_at(pageB)['visualObjects'] if o['id']==bid and o['y']==360),None))
  panel.get_by_role('tab',name='Specific',exact=True).press('Enter')
  child=panel.locator('[data-v13-action=block-add-child][data-v13-type=shape]:visible');expect(child).to_be_visible();child.press('Enter')
  found=check(lambda w:next((o for o in page_at(pageB)['visualObjects'] if o.get('blockId')==bid and o['type']=='shape'),None));childIds.append(found['id']);saved()
 # Use actual layer rows to select parents without selecting their children.
 layers=p.locator('[data-v16-panel=layers]:visible')
 if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.press('Enter')
 expect(layers).to_be_visible()
 for i,id in enumerate(parents):
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{id}"]:visible');expect(row).to_have_count(1)
  row.click(modifiers=['Control'] if i else [])
 panel=dock_properties()
 def count_selection(lang):expect(panel.get_by_text(re.compile(r'^[2۲] (objects selected|عنصر انتخاب‌شده)$'))).to_be_visible(timeout=5000)
 def model():return {o['id']:o for o in page_at(pageB)['visualObjects']}
 def same_except(a,b,keys):return all(a.get(k)==b.get(k) for k in set(a)|set(b) if k not in keys)
 for lang,width,mode,label in [('en',300,'proportional','Scale frame and members'),('fa',320,'frame','فقط کادر'),('en',340,'proportional','Scale frame and members')]:
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  count_selection(lang)
  panel.get_by_role('tab',name='Specific' if lang=='en' else 'اختصاصی',exact=True).press('Enter')
  snap=panel.aria_snapshot();print('BLOCK AX',lang,snap,flush=True)
  prior=page_at(pageB);combo=panel.locator('select[data-v13-multi-property=blockResizeMode] + .pb-ant-island').get_by_role('combobox');expect(combo).to_be_enabled();combo.press('ArrowDown');expect(combo).to_have_attribute('aria-expanded','true')
  print('BLOCK OPTIONS',lang,p.locator('.ant-select-dropdown:visible').aria_snapshot(),flush=True)
  p.locator('.ant-select-dropdown:visible .ant-select-item-option').get_by_text(label,exact=True).click()
  afterMode=check(lambda w:page_at(pageB) if all(model()[id].get('blockResizeMode')==mode for id in parents) else None)
  assert all(same_except(o,next(v for v in prior['visualObjects'] if v['id']==o['id']),{'blockResizeMode'}) for o in afterMode['visualObjects'])
  panel.get_by_role('tab',name='General' if lang=='en' else 'عمومی',exact=True).press('Enter')
  ctrl=panel.locator('input[data-v13-multi-property=w] + .pb-ant-island').get_by_role('spinbutton');expect(ctrl).to_be_visible();ctrl.fill(str(width));ctrl.press('Tab')
  after=check(lambda w:page_at(pageB) if all(model()[id]['w']==width for id in parents) else None)
  old={o['id']:o for o in afterMode['visualObjects']};new=model()
  for parent,child in zip(parents,childIds):
   a=old[parent];afterParent=new[parent];c=old[child];z=new[child];assert z['blockId']==parent
   if mode=='proportional':
    sx=afterParent['w']/a['w'];assert abs(z['w']-c['w']*sx)<.05 and abs(z['x']-(afterParent['x']+(c['x']-a['x'])*sx))<.05,(c,z)
   else:assert z==c
   assert z['y']==c['y'] and z['h']==c['h']
  undo=p.locator('[data-v13-action=undo]:visible').first;redo=p.locator('[data-v13-action=redo]:visible').first
  undo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==afterMode else None);redo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==after else None)
  undo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==afterMode else None);undo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==prior else None)
  redo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==afterMode else None);redo.press('Enter');check(lambda w:page_at(pageB) if page_at(pageB)==after else None)
  assert page_at(pageA)==protectedLive
  p.mouse.move(1100,550);p.keyboard.press('Escape');p.screenshot(path=str(out/f'{lang}-{width}-{mode}.png'))
  records.append({'locale':lang,'width':width,'mode':mode,'childGeometryExact':True,'undoRedoExact':True,'protectedExact':True})
  (out/'block-group-proof.json').write_text(json.dumps({'version':'V783','records':records,'parents':parents,'children':childIds,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 print('OBSERVED BLOCK GROUP',flush=True);b.close()
