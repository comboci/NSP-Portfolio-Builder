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
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=15000)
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
   # The requested Projects route belongs to File, not unrelated menu groups.
   assert tab=='v76projects',tab
   group=root.locator('[role="menuitem"][data-menu-id$="-group-file"]:visible')
   expect(group).to_have_count(1)
   if group.get_attribute('aria-expanded')=='false':
    group.press('Enter')
   expect(button).to_be_visible()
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
  p.keyboard.press('Escape');p.mouse.move(1100,550)
  fly=p.locator('[data-v16-panel].v16-is-flyout[aria-hidden=false]:visible')
  if fly.count():
   control=fly.locator('[data-v16-close]:visible');
   if control.count():control.first.press('Enter')
  panel=p.locator('[data-v16-panel=toolbox]:visible')
  opener=p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first
  if opener.is_visible():opener.press('Enter')
  elif not panel.is_visible():raise AssertionError('Toolbox opener not visible')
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
  button.press('Enter')
  now=check(lambda w:page_at(pageB) if len(page_at(pageB)['visualObjects'])==len(ids)+1 else None)
  new=[o for o in now['visualObjects'] if o['id'] not in ids];assert len(new)==1 and new[0]['type']==t,(t,new)
  assert bool(new[0].get('once',False))==once,(t,new[0].get('once'))
  saved()
  return prior,now,new[0]



 host=p.locator('[data-pb-runtime-host]')
 if host.get_attribute('lang')!='en':p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang','en')


 import random
 session=p.context.new_cdp_session(p)
 evidence=out/'mixed-simulation-sequences.jsonl'
 assert not evidence.exists(),'Use a new fixture directory for a new seed range'
 start=int(os.environ.get('PB_SEED_START','815000'));num=int(os.environ.get('PB_SEED_COUNT','100'))
 total=0;begin=time.monotonic();metrics=[]
 def sample(seed):
  raw=session.send('Memory.getDOMCounters');heapRaw=session.send('Runtime.getHeapUsage')
  session.send('HeapProfiler.collectGarbage')
  m=session.send('Memory.getDOMCounters');heapRetained=session.send('Runtime.getHeapUsage')
  metrics.append(dict(seed=seed,raw=raw,documents=m['documents'],nodes=m['nodes'],listeners=m['jsEventListeners'],heapRaw=heapRaw,heapRetained=heapRetained,elapsedSeconds=round(time.monotonic()-begin,3)))
 def same(m):
  saved();assert page_at(pageB)==m and page_at(pageA)==protectedLive and [a['id'] for a in m['visualObjects']]==[a['id'] for a in dict((x['id'],x) for x in m['visualObjects']).values()]
 def action(name,expected):
  p.mouse.move(1100,550);p.keyboard.press('Escape')
  u=p.locator(f'[data-v13-action={name}]:visible').first
  expect(u).to_be_enabled();u.press('Enter')
  check(lambda w:page_at(pageB) if page_at(pageB)==expected else None);same(expected)
 def langchange(expected):
  lang=host.get_attribute('lang');new='fa' if lang=='en' else 'en'
  p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',new);same(expected);return new
 sample(start-1)
 for seed in range(start,start+num):
  rng=random.Random(seed);record={'seed':seed,'actions':[],'version':'V815'};baseline=page_at(pageB)
  kind=rng.choice(['text','image','line','block']);once=(kind in ['text','image'] and rng.random()<0.25)
  old,added,new=insert(kind,once);assert old==baseline
  record['actions'].append({'action':'insert','kind':kind,'once':once});same(added)
  if rng.random()<0.55:
   record['actions'].append({'action':'locale','locale':langchange(added)})
  if kind=='text' and not once:
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   oid=new['id'];obj=canvas.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible')
   expect(obj).to_be_visible();obj.dblclick(no_wait_after=True)
   edit=p.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused()
   value=f'QA Seed {seed} متن فارسی {rng.randrange(100)}';edit.fill(value);edit.press('Control+Enter')
   edited=check(lambda w:page_at(pageB) if any(o['id']==oid and o['text']==value for o in page_at(pageB)['visualObjects']) else None)
   same(edited);record['actions'].append({'action':'text-edit','value':value})
   action('undo',added);record['actions'].append({'action':'undo-text-edit'})
   action('redo',edited);record['actions'].append({'action':'redo-text-edit'})
   action('undo',added);record['actions'].append({'action':'undo-text-edit-again'})
  if not once and kind!='block' and rng.random()<0.45:
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   oid=new['id'];obj=canvas.locator(f'[data-v13-object-id="{oid}"]:visible').first
   expect(obj).to_be_visible();obj.click(button='right')
   menu=p.locator('[data-pb-object-context-menu]:visible');expect(menu).to_be_visible()
   copy=menu.get_by_role('menuitem',name=re.compile(r'^(Copy|کپی)$'));expect(copy).to_be_enabled();copy.click()
   same(added);record['actions'].append({'action':'copy-object'})
   surface=art.locator('[data-v13-surface]:visible').first;expect(surface).to_be_visible()
   surface.click(button='right',position={'x':12,'y':12})
   blank=p.locator('[data-pb-blank-context-menu]:visible');expect(blank).to_be_visible()
   paste=blank.get_by_role('menuitem',name=re.compile(r'^(Paste object|چسباندن آبجکت)$'));expect(paste).to_be_enabled();paste.click()
   pasted=check(lambda w:page_at(pageB) if len(page_at(pageB)['visualObjects'])==len(added['visualObjects'])+1 else None)
   newIds=[o for o in pasted['visualObjects'] if o['id'] not in {a['id'] for a in added['visualObjects']}]
   assert len(newIds)==1 and newIds[0]['type']==kind and next(o for o in pasted['visualObjects'] if o['id']==oid)==new
   same(pasted);record['actions'].append({'action':'paste-object-on-blank-canvas'})
   action('undo',added);record['actions'].append({'action':'undo-paste'})
  if not once and kind!='block' and rng.random()<0.35:
   # Real object lock/unlock, with destructive actions unavailable while locked.
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   oid=new['id'];obj=canvas.locator(f'[data-v13-object-id="{oid}"]:visible').first
   expect(obj).to_be_visible();obj.click(button='right')
   menu=p.locator('[data-pb-object-context-menu]:visible');expect(menu).to_be_visible()
   control=menu.locator('[data-pb-object-command="toggle-lock"]:visible')
   expect(control).to_have_text(re.compile(r'^(Lock|قفل)$'));control.click()
   locked=check(lambda w:page_at(pageB) if any(o['id']==oid and o.get('locked') is True for o in page_at(pageB)['visualObjects']) else None)
   lockedObj=next(o for o in locked['visualObjects'] if o['id']==oid)
   assert {k:v for k,v in lockedObj.items() if k!='locked'}=={k:v for k,v in new.items() if k!='locked'}
   assert {k:v for k,v in locked.items() if k!='visualObjects'}=={k:v for k,v in added.items() if k!='visualObjects'}
   assert [o for o in locked['visualObjects'] if o['id']!=oid]==[o for o in added['visualObjects'] if o['id']!=oid]
   same(locked);record['actions'].append({'action':'lock-object'})
   obj.click(button='right');expect(menu).to_be_visible()
   control=menu.locator('[data-pb-object-command="toggle-lock"]:visible')
   expect(control).to_have_text(re.compile(r'^(Unlock|بازکردن قفل)$'))
   delete=menu.locator('[data-pb-object-command="delete-object"]:visible')
   if delete.count():expect(delete.locator('xpath=ancestor::li[1]')).to_have_class(re.compile('ant-menu-item-disabled'))
   control.click()
   check(lambda w:page_at(pageB) if page_at(pageB)==added else None);same(added)
   record['actions'].append({'action':'unlock-object'})
   action('undo',locked);record['actions'].append({'action':'undo-unlock'})
   action('undo',added);record['actions'].append({'action':'undo-lock'})
  if not once and kind!='block' and rng.random()<0.45:
   # Duplicate using the live context menu, then delete just the duplicate.
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   oid=new['id'];obj=canvas.locator(f'[data-v13-object-id="{oid}"]:visible').first
   expect(obj).to_be_visible();obj.click(button='right')
   menu=p.locator('[data-pb-object-context-menu]:visible');expect(menu).to_be_visible()
   control=menu.locator('[data-pb-object-command="duplicate"]:visible')
   expect(control).to_be_visible();control.click()
   duplicated=check(lambda w:page_at(pageB) if len(page_at(pageB)['visualObjects'])==len(added['visualObjects'])+1 else None)
   newIds=[o for o in duplicated['visualObjects'] if o['id'] not in {a['id'] for a in added['visualObjects']}]
   assert len(newIds)==1 and newIds[0]['type']==kind and next(o for o in duplicated['visualObjects'] if o['id']==oid)==new
   same(duplicated);record['actions'].append({'action':'duplicate-object'})
   dup=canvas.locator(f'[data-v13-object-id="{newIds[0]["id"]}"]:visible').first
   expect(dup).to_be_visible();dup.click(button='right');expect(menu).to_be_visible()
   delete=menu.locator('[data-pb-object-command="delete-object"]:visible');expect(delete).to_be_visible();delete.click()
   restored=check(lambda w:page_at(pageB) if page_at(pageB)==added else None);same(restored)
   record['actions'].append({'action':'delete-duplicate'})
   action('undo',duplicated);record['actions'].append({'action':'undo-delete-duplicate'})
   action('undo',added);record['actions'].append({'action':'undo-duplicate'})
  action('undo',baseline);record['actions'].append({'action':'undo'})
  if rng.random()<0.5:
   record['actions'].append({'action':'locale','locale':langchange(baseline)})
  action('redo',added);record['actions'].append({'action':'redo'})
  action('undo',baseline);record['actions'].append({'action':'undo-again'})
  if rng.random()<0.35:
   # Fresh blank page: edit page-specific margin in the visible Inspector.
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   surface=art.locator('[data-v13-surface]:visible').first
   surface.click(position={'x':12,'y':12})
   props=p.locator('[data-v16-panel=properties]')
   opener=p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first
   if opener.is_visible():opener.press('Enter')
   expect(props).to_be_visible()
   pin=props.locator('[data-v16-pin=properties]:visible')
   if pin.is_visible() and pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
   native=props.locator('input[data-v18-style-property=margin]')
   field=native if native.is_visible() else props.locator('input[data-v18-style-property=margin] + .pb-ant-island').get_by_role('spinbutton')
   expect(field).to_be_visible()
   prior=page_at(pageB)
   value=rng.choice([11,17,23,29,37])
   if prior.get('pageStyleOverrides',{}).get('margin')==value:value=31
   field.fill(str(value));field.press('Enter')
   changed=check(lambda w:page_at(pageB) if page_at(pageB).get('pageStyleOverrides',{}).get('margin')==value else None)
   assert {k:v for k,v in changed.items() if k!='pageStyleOverrides'}=={k:v for k,v in prior.items() if k!='pageStyleOverrides'}
   assert {k:v for k,v in changed.get('pageStyleOverrides',{}).items() if k!='margin'}=={k:v for k,v in prior.get('pageStyleOverrides',{}).items() if k!='margin'}
   same(changed);record['actions'].append({'action':'page-margin-edit','value':value})
   action('undo',prior);record['actions'].append({'action':'undo-page-margin'})
   action('redo',changed);record['actions'].append({'action':'redo-page-margin'})
   action('undo',prior);record['actions'].append({'action':'undo-page-margin-again'})
  if rng.random()<0.35:
   # Exercise one actual context-menu format command, independent of UI locale.
   p.keyboard.press('Escape');p.mouse.move(1100,550)
   prior=page_at(pageB)
   group,field,values=rng.choice([('writing-direction','writingDirection',['ltr','rtl']),('orientation','orientation',['portrait','landscape']),('paper','paperSize',['A4','A5','A3'])])
   surface=art.locator('[data-v13-surface]:visible').first
   surface.click(button='right',position={'x':12,'y':12})
   menu=p.locator('[data-pb-blank-context-menu]:visible');expect(menu).to_be_visible()
   menu.locator(f'[data-pb-blank-group="{group}"]').click()
   options=menu.locator(f'[data-pb-blank-command="{group}"]:visible')
   expect(options).to_have_count(len(values))
   selected=menu.locator(f'[data-pb-blank-command="{group}"][data-pb-blank-checked="true"]:visible')
   expect(selected).to_have_count(1)
   oldValue=selected.get_attribute('data-pb-blank-value')
   value=rng.choice([x for x in values if x!=oldValue])
   menu.locator(f'[data-pb-blank-command="{group}"][data-pb-blank-value="{value}"]:visible').click()
   changed=check(lambda w:page_at(pageB) if page_at(pageB).get('pageStyleOverrides',{}).get(field)==value else None)
   assert {k:v for k,v in changed.items() if k!='pageStyleOverrides'}=={k:v for k,v in prior.items() if k!='pageStyleOverrides'}
   assert {k:v for k,v in changed.get('pageStyleOverrides',{}).items() if k!=field}=={k:v for k,v in prior.get('pageStyleOverrides',{}).items() if k!=field}
   if field=='writingDirection':expect(art).to_have_attribute('dir',value)
   else:expect(art).to_have_class(re.compile(r'\b'+('v13-'+value if field=='orientation' else 'v244-paper-'+value.lower())+r'\b'))
   same(changed);record['actions'].append({'action':'page-format-edit','field':field,'value':value})
   action('undo',prior);record['actions'].append({'action':'undo-page-format'})
   action('redo',changed);record['actions'].append({'action':'redo-page-format'})
   action('undo',prior);record['actions'].append({'action':'undo-page-format-again'})
  if rng.random()<0.35:
   # Actual multi-selection and group/ungroup on a fresh two-object page.
   prior=page_at(pageB)
   _,one,a=insert('text',False);same(one);record['actions'].append({'action':'insert-group-member'})
   _,two,z=insert('text',False);same(two);record['actions'].append({'action':'insert-group-member'})
   chosen={a['id'],z['id']}
   layers=p.locator('[data-v16-panel=layers]:visible')
   if not layers.is_visible():p.locator('[data-v16-tab=layers]:visible,[data-v16-edge=layers]:visible').first.press('Enter')
   expect(layers).to_be_visible()
   pin=layers.locator('[data-v16-pin]:visible')
   if pin.is_visible() and pin.get_attribute('aria-pressed')!='true':pin.press('Enter')
   for i,oid in enumerate([a['id'],z['id']]):
    row=layers.locator(f'[data-v13-action=select-object][data-v13-id*="{oid}"]:visible');expect(row).to_have_count(1);row.click(modifiers=['Control'] if i else [])
   selected=art.locator('[data-v13-object-id].v13-is-selected:visible');expect(selected).to_have_count(2)
   assert set(selected.evaluate_all('els=>els.map(e=>e.dataset.v13ObjectId)'))==chosen
   same(two);record['actions'].append({'action':'multi-select-group-members'})
   obj=canvas.locator(f'[data-v13-object-id="{z["id"]}"]:visible').first
   obj.click(button='right')
   menu=p.locator('[data-pb-object-context-menu]:visible');expect(menu).to_be_visible()
   group=menu.locator('[data-pb-object-command="group"]:visible');expect(group).to_be_visible();group.click()
   def grouped(m):
    members=[o for o in m['visualObjects'] if o['id'] in chosen]
    return len(members)==2 and len({o.get('groupId') for o in members})==1 and bool(members[0].get('groupId'))
   groupedModel=check(lambda w:page_at(pageB) if grouped(page_at(pageB)) else None)
   groupKeys={'groupId','groupOrigin','groupOwnerId'}
   def core(m):return [{k:v for k,v in o.items() if k not in groupKeys} for o in m['visualObjects']]
   assert core(groupedModel)==core(two)
   assert {k:v for k,v in groupedModel.items() if k!='visualObjects'}=={k:v for k,v in two.items() if k!='visualObjects'}
   same(groupedModel);record['actions'].append({'action':'group-two-objects'})
   obj.click(button='right');expect(menu).to_be_visible()
   ungroup=menu.locator('[data-pb-object-command="ungroup"]:visible');expect(ungroup).to_be_visible();ungroup.click()
   ungrouped=check(lambda w:page_at(pageB) if not any(o.get('groupId') for o in page_at(pageB)['visualObjects'] if o['id'] in chosen) else None)
   assert core(ungrouped)==core(two)
   assert {k:v for k,v in ungrouped.items() if k!='visualObjects'}=={k:v for k,v in two.items() if k!='visualObjects'}
   same(ungrouped);record['actions'].append({'action':'ungroup-two-objects'})
   action('undo',groupedModel);record['actions'].append({'action':'undo-ungroup'})
   action('undo',two);record['actions'].append({'action':'undo-group'})
   action('undo',one);record['actions'].append({'action':'undo-second-group-member'})
   action('undo',prior);record['actions'].append({'action':'undo-first-group-member'})
  if rng.random()<0.3:
   # Read-only panel switching also must preserve both page models.
   left=p.locator('[data-v16-tab=properties]:visible,[data-v16-edge=properties]:visible').first;left.press('Enter')
   same(baseline);record['actions'].append({'action':'panel-switch'})
  if rng.random()<0.12:
   p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000)
   expect(canvas.locator(f'article[data-v13-page-id="{pageB}"]:visible')).to_be_visible(timeout=20000);same(baseline)
   record['actions'].append({'action':'reload'})
  if rng.random()<0.3:
   # Cross-project reopen via the real registry and exact persisted page identity.
   def reopenExact(workspaceId,portfolioId,pageId):
    p.keyboard.press('Escape');p.mouse.move(1100,550);nav('v76projects')
    heading=main.get_by_role('heading',name=re.compile(r'^(Projects and portfolios|پروژه‌ها و پورتفولیوها)$'))
    leave=p.get_by_role('dialog',name=re.compile(r'^(Save page changes|ذخیره تغییرات صفحه)$'))
    expect(heading.or_(leave).first).to_be_visible(timeout=30000)
    if leave.is_visible():
     leave.get_by_role('button',name=re.compile(r'^(Save and return|ذخیره و بازگشت)$')).press('Enter')
    expect(heading).to_be_visible(timeout=30000)
    row=main.locator(f'tr[data-row-key="{workspaceId}"]')
    expect(row).to_be_visible()
    key=json.dumps([str(workspaceId),str(portfolioId)],separators=(',',':'),ensure_ascii=False)
    marker=main.locator('[data-pb-portfolio-export-focus-key='+json.dumps(key,ensure_ascii=False)+']')
    if not marker.count():row.locator('.pb-project-link').click()
    expect(marker).to_have_count(1)
    card=marker.locator('xpath=ancestor::div[contains(@class,"v223-pf-item")][1]')
    pageRow=card.locator(f'[data-v232-page="{pageId}"]:visible')
    if not pageRow.count():card.locator('.v272-pf-header').click()
    expect(pageRow).to_have_count(1)
    pageRow.locator('[data-v232-single-open]').click()
    expect(canvas.locator(f'article[data-v13-page-id="{pageId}"]:visible')).to_be_visible(timeout=30000)
    saved();assert page_at(pageB)==baseline and page_at(pageA)==protectedLive
   reopenExact(originalWorkspace,first['id'],pageA)
   record['actions'].append({'action':'reopen-protected-project'})
   reopenExact(wid,targetPF['id'],pageB)
   record['actions'].append({'action':'reopen-active-project'})
  assert not errors and not natives
  total+=len(record['actions']);record.update(invariant=True,protectedOtherPage=True,completedOperations=len(record['actions']),cumulativeOperations=total,elapsedSeconds=round(time.monotonic()-begin,3))
  with evidence.open('a') as f:f.write(json.dumps(record,ensure_ascii=False)+'\n');f.flush();os.fsync(f.fileno())
  if (seed-start+1)%10==0:
   sample(seed);(out/'mixed-simulation-metrics.json').write_text(json.dumps(metrics,indent=2));p.screenshot(path=str(out/f'seed-{seed}.png'));print('MIXED',seed,total,metrics[-1],flush=True)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'mixed-simulation-summary.json').write_text(json.dumps(dict(version='V815',start=start,sequences=num,operations=total,pageErrors=errors,nativeDialogs=natives,metrics=metrics,elapsedSeconds=round(time.monotonic()-begin,3)),indent=2))
 print('MIXED COMPLETED',num,total,flush=True)
