import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19468' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V809',exact=True).first).to_be_visible(timeout=15000)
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
 projectHeading=main.get_by_role('heading',name='Projects and portfolios',exact=True)
 expect(leave.or_(projectHeading).first).to_be_visible(timeout=15000)
 if leave.is_visible():
  print('HARNESS observed real Save page changes dialog',flush=True)
  leave.get_by_role('button',name='Save and return',exact=True).press('Enter')
 expect(projectHeading).to_be_visible(timeout=30000)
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

 objects=[]
 for i,width in enumerate([20,30,40]):
  _,_,new=insert('text',False);oid=new['id'];objects.append(oid)
  p.mouse.move(1100,550);p.keyboard.press('Escape')
  panel=p.locator('[data-v16-panel=properties]:visible')
  if not panel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
  expect(panel).to_be_visible();pin=panel.locator('[data-v16-pin]:visible')
  if pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
  gen=panel.get_by_role('tab',name='Specific',exact=True)
  if gen.get_attribute('aria-selected')!='true':gen.press('Enter')
  ctrl=panel.locator('[data-v13-property=fontSize] + .pb-ant-island').get_by_role('spinbutton')
  if not ctrl.is_visible():ctrl=panel.locator('[data-v13-property=fontSize]:visible')
  expect(ctrl).to_be_visible();ctrl.fill(str(width));ctrl.press('Tab')
  check(lambda w:next((o for o in page_at(pageB)['visualObjects'] if o['id']==oid and o['fontSize']==width),None));saved()
 orig=page_at(pageB);originalThird=next(o for o in orig['visualObjects'] if o['id']==objects[2]);chosen=objects[:2]
 layers=p.locator('[data-v16-panel=layers]:visible')
 if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.press('Enter')
 expect(layers).to_be_visible()
 for i,oid in enumerate(chosen):
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible');expect(row).to_have_count(1);row.click(modifiers=['Control'] if i else [])
 p.mouse.move(1100,550);p.keyboard.press('Escape')
 panel=p.locator('[data-v16-panel=properties]:visible')
 if not panel.is_visible():p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first.press('Enter')
 expect(panel.get_by_text(re.compile(r'^[2۲] (objects selected|عنصر انتخاب‌شده)$'))).to_be_visible()
 selected=art.locator('[data-v13-object-id].v13-is-selected:visible');expect(selected).to_have_count(2)
 assert set(selected.evaluate_all('els=>els.map(e=>e.dataset.v13ObjectId)'))==set(chosen)





 rows=[]
 stable=page_at(pageB)
 toolbar=p.locator('[data-v16-panel=toolbar]:visible')
 def alignMenu():
  menu=p.locator('[data-v96-align-menu]:visible')
  if not menu.count():
   # The shell exposes the legacy toolbar via its own Alignment dropdown.
   butt=p.locator('.v284-toolbar summary:visible').filter(has_text=re.compile(r'^Align'))
   print('ALIGN BUTTONS',butt.count(),p.locator('.v284-toolbar summary:visible').all_text_contents(),flush=True)
   butt.first.press('Enter')
   menu=p.locator('[data-v96-align-menu]:visible')
  expect(menu).to_have_count(1)
  summary=menu.locator('summary:visible')
  if summary.count() and menu.get_attribute('open') is None:summary.first.press('Enter')
  return menu
 menu=alignMenu()
 ref=menu.locator('[data-v96-align-reference]:visible')
 if ref.count():ref.select_option('page')
 else:
  combo=menu.get_by_role('combobox').first;combo.press('Enter');combo.press('ArrowDown');combo.press('ArrowDown');combo.press('Enter');print('REFERENCE',menu.locator('.ant-select-selection-item').all_text_contents(),flush=True);assert 'page' in ' '.join(menu.locator('.ant-select-selection-item').all_text_contents()).lower()
 b=menu.locator('[data-v96-align-run=left]:visible');expect(b).to_be_enabled();b.press('Enter')
 aligned=check(lambda w:page_at(pageB) if page_at(pageB)!=stable else None)
 assert aligned!=stable;saved()
 # Real three-object distribution requires no optional gap.
 p.mouse.move(1100,550);p.keyboard.press('Escape')
 layers=p.locator('[data-v16-panel=layers]:visible')
 if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.press('Enter')
 for i,oid in enumerate(objects):
  row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible');expect(row).to_have_count(1);row.click(modifiers=['Control'] if i else [])
 p.mouse.move(1100,550);p.keyboard.press('Escape')
 expect(art.locator('[data-v13-object-id].v13-is-selected:visible')).to_have_count(3)
 menu=alignMenu()
 print('DISTRIBUTE BEFORE',[(o['x'],o['y'],o['w'],o['h']) for o in page_at(pageB)['visualObjects']],menu.locator('.ant-select-selection-item').all_text_contents(),flush=True)
 if 'page' not in ' '.join(menu.locator('.ant-select-selection-item').all_text_contents()).lower():
  combo=menu.get_by_role('combobox').first;combo.press('Enter');combo.press('ArrowDown');combo.press('ArrowDown');combo.press('Enter')
 b=menu.locator('[data-v96-align-run=distributeY]:visible');expect(b).to_be_enabled();b.press('Enter')
 distributed=check(lambda w:page_at(pageB) if page_at(pageB)!=aligned else None)
 assert distributed!=aligned;saved()
 history=p.locator('[data-v16-panel=history]:visible')
 if not history.is_visible():p.locator('[data-v16-tab=history]:visible,[data-v16-edge=history]:visible').first.press('Enter')
 expect(history).to_be_visible()
 for lang in ['en','fa','en']:
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  labels=history.locator('[data-pb-history-label]:visible').all_text_contents()
  ops=history.locator('[data-pb-history-action]:visible').evaluate_all("els=>els.map(e=>({label:e.textContent,action:e.dataset.pbHistoryAction,count:e.dataset.pbHistoryItems}))")
  alignedLabel=next(q for q in ops if q['action']=='align')
  distLabel=next(q for q in ops if q['action']=='distribute')
  assert alignedLabel['count']=='2' and distLabel['count']=='3'
  assert alignedLabel['label']==('Align · 2 objects' if lang=='en' else 'تراز ۲ عنصر')
  assert distLabel['label']==('Distribute · 3 objects' if lang=='en' else 'فاصله‌گذاری ۳ عنصر')
  print(lang,labels,ops,flush=True)
  rows.append(dict(lang=lang,labels=labels,operations=ops,contentExact=page_at(pageB)==distributed))
  p.screenshot(path=str(out/f'{lang}-{len(rows)}-history.png'))
 assert not errors and not natives
 (out/'align-history-proof.json').write_text(json.dumps(dict(version='V809',rows=rows,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
