import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19276' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.add_init_script("""(()=>{
 const trace=Object.create(null);window.__qaRadioDisposalTrace=trace;
 function record(kind,node,includeSelf){
  if(!node?.isConnected||!(node.getRootNode() instanceof ShadowRoot))return;
  const inputs=[...(node.querySelectorAll?.('input[type=radio][name]')||[])];
  if(includeSelf&&node.matches?.('input[type=radio][name]'))inputs.push(node);
  if(!inputs.length)return;
  const stack=String(new Error().stack).split('\\n').slice(2,10).join('\\n');
  const key=kind+'|'+node.nodeName+'|'+stack;
  const row=trace[key]||(trace[key]={kind,site:stack,tag:node.nodeName,calls:0,native:0,mirror:0,names:[]});
  row.calls++;
  for(const input of inputs){
   if(input.name.startsWith('pb-visible-'))row.mirror++;else row.native++;
   const name=input.name.startsWith('pb-visible-')?'mirror:'+input.name.split('-v20-').at(-1):input.name;
   if(row.names.length<12&&!row.names.includes(name))row.names.push(name);
  }
 }
 for(const key of ['innerHTML','outerHTML']){
  const d=Object.getOwnPropertyDescriptor(Element.prototype,key);
  Object.defineProperty(Element.prototype,key,{...d,set:function(v){record(key,this,key==='outerHTML');return d.set.call(this,v)}});
 }
 for(const [proto,key,subject,include] of [[Node.prototype,'removeChild',function(args){return args[0]},true],[Node.prototype,'replaceChild',function(args){return args[1]},true],[Element.prototype,'remove',function(){return this},true],[Element.prototype,'replaceWith',function(){return this},true],[Element.prototype,'replaceChildren',function(){return this},false]]){
  const native=proto[key];proto[key]=function(...args){record(key,subject.call(this,args),include);return native.apply(this,args)}
 }
})();""");p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V771',exact=True).first).to_be_visible(timeout=15000)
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
 baseText='QA early متن اولیه'
 addText(baseText)
 a=page_at(pageB);oj=a['visualObjects'][0]['id']
 def alter(text):
  x=art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')
  x.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused();e.fill(text);e.press('Control+Enter')
  expect(x).to_contain_text(text)
  return check(lambda w:page_at(pageB) if page_at(pageB)['visualObjects'][0].get('text')==text else None)

 import random,psutil
 cdp=c.new_cdp_session(p);cdp.send('Performance.enable');samples=[]
 def resource_sample(index):
  pre=cdp.send('Memory.getDOMCounters'); cdp.send('HeapProfiler.collectGarbage'); p.wait_for_timeout(120); cdp.send('HeapProfiler.collectGarbage'); counters=cdp.send('Memory.getDOMCounters')
  metrics={x['name']:x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
  children=psutil.Process(os.getpid()).children(recursive=True)
  rss=0
  for proc in children:
   try:rss+=proc.memory_info().rss
   except (psutil.NoSuchProcess,psutil.AccessDenied):pass
  server=psutil.Process(int(os.environ['PB_SERVER_PID'])).memory_info().rss
  samples.append({'completedSequences':index,'operations':len(logs),'elapsedSeconds':round(time.monotonic()-start,3),'domBeforeGC':pre,'dom':counters,'rendererJsHeapUsedBytes':metrics.get('JSHeapUsedSize'),'rendererJsHeapTotalBytes':metrics.get('JSHeapTotalSize'),'aggregateTestChildRssBytes':rss,'serverRssBytes':server,'databaseBytes':db.stat().st_size})
 logs=[]
 sequences=[]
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
  body={'task':'DQA-196','version':'V771','seedRange':[771000,771001],'scope':'2 repeated diagnostic sequence-local edit/undo/redo/locale operations. Each sequence begins with distinct committed reset baseline and only undoes own changes; checks exact page and invariant protected independent project after each operation. Narrow history-focused randomized sequence family; not all product workflows.','browser':b.version,'completedSequences':len(sequences),'completedOperations':len(logs),'sequences':sequences,'records':logs,'pageErrors':errors,'nativeDialogs':natives,'resourceSamples':samples,'resourceScope':'Separate diagnostic synthetic V771, forced garbage collection after pre-GC sample, CDP renderer counters and aggregate child-process RSS, samples not proof of no leak. Independent seed model protection.'}
  target=out/'random-sequences-proof.json';tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(body,ensure_ascii=False,indent=2)+'\n');tmp.replace(target)
 start=time.monotonic();resource_sample(0);compact()
 # Each seed has its own deterministic initial text; no action may undo across
 # the reset boundary. Prior seed history is not used in model or choices.
 locale='fa'
 for seedIndex in range(0,2):
  seed=771000+seedIndex;rnd=random.Random(seed);initial=f'QA independent baseline {seed} متن تازه'
  before=page_at(pageB);observed=alter(initial)
  assert observed['visualObjects'][0]=={**before['visualObjects'][0],'text':initial}
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
  assert page_at(pageA)==protectedLive and page_at(pageB)==observed
  model=[observed];pos=0;ops=rnd.randint(3,6)
  logs.append({'seed':seed,'step':0,'action':'reset','protectedExact':True,'pageSha256':hashlib.sha256(json.dumps(observed,sort_keys=True,ensure_ascii=False).encode()).hexdigest()})
  for i in range(ops):
   choices=['edit','edit','locale']
   if pos>0:choices+=['undo','undo']
   if pos<len(model)-1:choices+=['redo']
   action='edit' if i==0 else rnd.choice(choices)
   current=page_at(pageB);assert current==model[pos]
   if action=='locale':
    locale='en' if locale=='fa' else 'fa';p.keyboard.press('Alt+Shift+L')
    expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr' if locale=='en' else 'rtl')
    observed=page_at(pageB);assert observed==current
   elif action=='edit':
    text=f'QA seed {seed} mutation {i} متن {rnd.randrange(100000):05d}'
    observed=alter(text);assert observed['visualObjects'][0]=={**current['visualObjects'][0],'text':text}
    model=model[:pos+1]+[observed];pos+=1
   else:
    target=model[pos+(-1 if action=='undo' else 1)]
    ui=p.locator(f'[data-v13-action={action}]:visible').first;expect(ui).to_be_enabled()
    try:ui.press('Enter',timeout=30000)
    except Exception:
     print('UNDO REDO CLICK ISSUE',seed,i,action,history_values(),flush=True)
     p.screenshot(path=str(out/f'seed-{seed}-step-{i}-failure.png'));compact();raise
    observed=check(lambda w:page_at(pageB) if page_at(pageB)==target else None);pos+=(-1 if action=='undo' else 1)
    expect(art.locator(f'[data-v13-object-id="{oj}"].v13-editable:visible')).to_contain_text(target['visualObjects'][0]['text'])
   expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=15000)
   assert page_at(pageA)==protectedLive and page_at(pageB)==model[pos]
   actualPast,actualFuture=history_values()
   assert actualFuture==len(model)-pos-1 and pos<=actualPast<=100,(seed,i,actualPast,actualFuture,pos,len(model))
   assert not errors and not natives
   logs.append({'seed':seed,'step':i+1,'action':action,'locale':locale,'past':actualPast,'future':actualFuture,'protectedExact':True,'pageSha256':hashlib.sha256(json.dumps(model[pos],sort_keys=True,ensure_ascii=False).encode()).hexdigest()})
   compact()
  sequences.append({'seed':seed,'operations':ops,'baseline':initial,'final':model[pos]['visualObjects'][0]['text']})
  if (seedIndex+1)%2==0:resource_sample(seedIndex+1)
  compact()
  if (seedIndex+1)%2==0:print('SEEDS',len(sequences),'OPS',len(logs),'seconds',round(time.monotonic()-start,1),flush=True)
  if (seedIndex+1)%40==0:p.screenshot(path=str(out/f'seed-{seedIndex+1:04}.png'))
 assert len(sequences)==2 and not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 p.screenshot(path=str(out/'final-diagnostic.png'));compact();(out/'radio-removal-trace.json').write_text(json.dumps(p.evaluate('()=>Object.values(window.__qaRadioDisposalTrace)'),indent=2));print('PASS 2 V771 TRACE SEQUENCES',flush=True);b.close()
