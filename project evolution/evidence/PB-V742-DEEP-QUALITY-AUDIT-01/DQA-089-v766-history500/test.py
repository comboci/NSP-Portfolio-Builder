import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19266' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V766',exact=True).first).to_be_visible(timeout=15000)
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
  r.dblclick();e=p.locator('textarea[data-v18-inline-editor]:visible')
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
 baseText='QA early متن اولیه'
 addText(baseText)
 a=page_at(pageB);oj=a['visualObjects'][0]['id']
 def alter(text):
  x=art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')
  x.dblclick();e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused();e.fill(text);e.press('Control+Enter')
  expect(x).to_contain_text(text)
  return check(lambda w:page_at(pageB) if page_at(pageB)['visualObjects'][0].get('text')==text else None)

 import random
 rnd=random.Random(748089);model=[a];pos=0;maxdepth=100;logs=[]
 protectedLive=page_at(pageA);assert protectedLive['visualObjects']==protected['visualObjects']
 hist=p.locator('[data-v16-panel=history]:visible')
 def dockHistory():
  if not hist.is_visible():p.locator('[data-v16-tab=history]:visible,[data-v16-edge=history]:visible').first.click()
  expect(hist).to_be_visible()
  pin=hist.locator('[data-v16-pin]:visible')
  if pin.count() and pin.first.get_attribute('aria-pressed')!='true':pin.first.press('Enter')
 dockHistory()
 def history_values():
  dockHistory();cnt=hist.locator('[data-pb-history-applied]');return int(cnt.get_attribute('data-pb-history-applied')),int(cnt.get_attribute('data-pb-history-redo'))
 origPast,origFuture=history_values();assert origFuture==0
 def compact():
  body={'task':'DQA-089','version':'V766','seed':748089,'scope':'500 real UI text edits and Undo/Redo history mutations, separate fresh protected project, expected full page equality and exact SQLite after each change. Model cap 100 history entries.','browser':b.version,'completed':len(logs),'counts':{k:sum(r['action']==k for r in logs) for k in ['edit','undo','redo']},'records':logs,'pageErrors':errors,'nativeDialogs':natives,'initialHistoryDepth':origPast}
  (out/'history500-proof.json').write_text(json.dumps(body,ensure_ascii=False,indent=2)+'\n')
 # Use actual history UI buttons; model snapshots are obtained from real SQLite after each edit
 # and retained for exact Undo/Redo checks. Never undo past first test object.
 start=time.monotonic()
 for i in range(500):
  choices=['edit']
  if pos>0:choices+=['undo','undo','undo']
  if pos<len(model)-1:choices+=['redo','redo']
  action='edit' if i<5 else rnd.choice(choices)
  if i in [99,199,299,399]:
   p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if (i//100)%2==0 else 'rtl')
  current=page_at(pageB);assert current==model[pos]
  if action=='edit':
   t=f'QA sequence {i:03d} متن تازه {rnd.randrange(100000):05d}'
   observed=alter(t)
   assert observed['visualObjects'][0]=={**current['visualObjects'][0],'text':t}
   model=model[:pos+1]+[observed];pos+=1
   # The product caps retained past entries at 100; keep only reachable model states.
   if len(model)>maxdepth+1:model.pop(0);pos-=1
  else:
   step=-1 if action=='undo' else 1;target=model[pos+step]
   ui=p.locator(f'[data-v13-action={action}]:visible').first
   expect(ui).to_be_enabled();ui.press("Enter")
   observed=check(lambda w:page_at(pageB) if page_at(pageB)==target else None)
   pos+=step
   expect(art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')).to_contain_text(target['visualObjects'][0]['text'])
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
  assert page_at(pageA)==protectedLive and page_at(pageB)==model[pos]
  actualPast,actualFuture=history_values()
  assert actualFuture==len(model)-pos-1 and actualPast>=pos and actualPast<=100,(i,action,actualPast,actualFuture,pos,len(model))
  logs.append({'step':i+1,'action':action,'text':model[pos]['visualObjects'][0]['text'],'actualPast':actualPast,'actualFuture':actualFuture,'protectedExact':True,'objectId':oj,'pageSha256':hashlib.sha256(json.dumps(model[pos],sort_keys=True,ensure_ascii=False).encode()).hexdigest()})
  compact()
  if (i+1)%25==0:print('HISTORY',i+1,'seconds',round(time.monotonic()-start,1),'past',actualPast,'future',actualFuture,flush=True)
  if (i+1)%100==0:p.screenshot(path=str(out/f'history-step-{i+1}.png'))
 assert len(logs)==500 and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 compact();print('PASS 500',flush=True);b.close()
