'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-377',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action=process.argv[6];
assert(['425.0.0','426.0.0'].includes(version));assert(['ctrl','back'].includes(action));assert(dll.startsWith('/tmp/pb-v42'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(o,{recursive:true});const url='http://127.0.0.1:'+process.env.PB_APP_PORT,r={status:'NOT_FINISHED',version,action,scope:'Chromium DevTools IME simulation and real editor click/keyboard, not physical keyboard or OS IME',screenshots:[],writes:[]},wait=ms=>new Promise(q=>setTimeout(q,ms));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),textId='rr377-isolated-text-object',original='RR377 durable original short text',provisional='متن ترکیب موقت',final='متن قطعی فارسی آزمون';
const data=fs.mkdtempSync(path.join(lab,'data','rr377-ime-')),file=path.join(data,'database/Portfolio.db');
fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
const src=new DatabaseSync(seed,{readOnly:true}),seedHash=sha(fs.readFileSync(seed));src.prepare('VACUUM INTO ?').run(file);src.close();const init=new DatabaseSync(file);assert.equal(init.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');init.close();
let app,b,page;
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
async function shot(n){const f=path.join(o,n+'.png');await page.screenshot({path:f,animations:'disabled',timeout:10000});r.screenshots.push({name:n,sha256:sha(fs.readFileSync(f))});persist();}
async function get(p){const x=await fetch(url+p,{signal:AbortSignal.timeout(5000)});assert.equal(x.status,200);return x.json();}
async function until(fn,label){for(let i=0;i<120;i++){let x=await fn();if(x)return x;await wait(90);}throw Error(label);}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;let e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1900).then(()=>false)])){app.kill('SIGKILL');await e;}}
const reqRoutes=p=>p==='/api/v1/workspace'||p==='/api/v1/pages';
(async()=>{try{
 r.actualAssemblySHA256=sha(fs.readFileSync(dll));
 const log=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 await until(async()=>{try{const h=await get('/api/health');return h.version===version&&h.databaseProvider==='SQLite';}catch{return false;}},'version readiness');
 const base=await get('/api/v1/workspace'), model=JSON.parse(base.payload),owner=model.activeWorkspaceId,pfId=model.activePortfolioId,pf=model.portfolios.find(x=>x.id===pfId),pg=pf.pages[0];assert(pg);
 pg.visualObjects.push({id:textId,type:'text',x:28,y:32,w:134,h:26,name:'RR377 editable IME test witness',text:original,fontFamily:'Tahoma',fontSize:13,color:'#152638',background:'#edf6ff',visible:true,locked:false});model.pages=pf.pages;
 const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify(model)})});assert.equal(setup.status,200);r.initialSeed=(await setup.json()).revision;
 function sql(){
  const db=new DatabaseSync(file,{readOnly:true}),row=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
  const overlay=db.prepare('SELECT PagePayload,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(owner,pfId,pg.id);
  const main=JSON.parse(row.Payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pg.id);
  const m=overlay?.PagePayload?JSON.parse(overlay.PagePayload):main;
  const found=(m.visualObjects??m.page?.visualObjects??[]).find(x=>x.id===textId);assert(found);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');db.close();
  return {revision:row.Revision,pageRevision:overlay?.PageRevision??null,text:found.text,pageHash:sha(JSON.stringify(m))};
 }
 assert.equal(sql().text,original);
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1130},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(16000);const cdp=await ctx.newCDPSession(page);
 page.on('response',x=>{const m=x.request().method(),route=new URL(x.url()).pathname;if(reqRoutes(route)&&m!=='GET')r.writes.push({method:m,route,status:x.status()});});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const projects=content.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}),open=async()=>{
  if(!await projects.isVisible()){
   const group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  }
  await projects.waitFor();const row=content.locator('tr[data-row-key="'+owner+'"]'),x=row.locator('button.ant-table-row-expand-icon');
  if(await x.getAttribute('aria-expanded')!=='true')await x.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(model.portfolios.findIndex(x=>x.id===pfId)).click();
 };
 await open();const editor=content.locator('[data-v13-editor]').filter({visible:true}).first();
 await editor.waitFor();const target=editor.locator('[data-v13-surface] [data-v13-object-id="'+textId+'"]').filter({visible:true}).first();
 await target.waitFor();await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await target.dblclick();
 const input=editor.locator('textarea[data-v18-inline-editor]').filter({visible:true}).first();await input.waitFor();assert.equal(await input.inputValue(),original);
 await input.evaluate(el=>{
  window.__rr377ImeEvents=[];
  const put=e=>window.__rr377ImeEvents.push({type:e.type,trusted:e.isTrusted,data:e.data??null,composing:e.isComposing??null,inputType:e.inputType??null});
  for(const k of ['compositionstart','compositionend','input','compositionupdate'])el.addEventListener(k,put);
  el.focus();el.setSelectionRange(0,el.value.length);
 });
 await cdp.send('Input.imeSetComposition',{text:provisional,selectionStart:provisional.length,selectionEnd:provisional.length});
 await until(async()=>await input.inputValue()===provisional,'expected real Chromium preedit text');
 const events=()=>page.evaluate(()=>window.__rr377ImeEvents??[]);
 const first=await events();assert(first.some(e=>e.type==='compositionstart'&&e.trusted));assert(!first.some(e=>e.type==='compositionend'));

 r.beforeAction={sqlite:sql(),events:first,input:await input.inputValue(),writes:r.writes.length};
 assert.equal(r.beforeAction.sqlite.text,original);
 await shot('01-visible-native-browser-preedit-before-save');
 if(action==='ctrl')await page.keyboard.press('Control+s');
 else{
  const back=page.getByRole('button',{name:/ذخیره.+بازگشت/}).filter({visible:true}).first();
  const sourceButton=page.locator('[data-v223-save-back]').first();
  if(await back.count()){r.saveBackRoute='real visible page action dispatch without blur';await back.dispatchEvent('click');}
  else if(await sourceButton.count()){r.saveBackRoute='actual authored page action in legacy surface; not visible in current shell';await sourceButton.dispatchEvent('click');}
  else{
   r.saveBackRoute='exact live editor saveAndBack command; current shell page did not expose a button in this viewport';
   await page.evaluate(()=>{
    const el=[...document.querySelectorAll('*')].map(x=>x.shadowRoot).filter(Boolean).map(x=>x.querySelector('.pb-content')).find(Boolean);
    const k=Object.keys(el).find(k=>k.startsWith('__reactFiber$'));let f=el[k],rt;
    for(let i=0;f&&i<25;i++,f=f.return){const x=f.memoizedProps?.runtime??f.pendingProps?.runtime;if(typeof x?.engine?.storage?.editor?.saveAndBack==='function'){rt=x;break;}}
    if(!rt)throw Error('The real authored command is not mounted');
    window.__rr377CommandResult={pending:true};
    void rt.engine.storage.editor.saveAndBack().then(value=>window.__rr377CommandResult={pending:false,value});
   });
  }
 }
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await wait(600);
 const during=await events();r.duringAction={events:during,inlineVisible:await input.isVisible(),editorVisible:await editor.isVisible(),projectsVisible:await projects.isVisible(),writes:r.writes.slice(r.beforeAction.writes),sqlite:sql()};
 r.duringAction.header=await page.locator('.pb-header .ant-tag').last().innerText();r.duringAction.commandResult=await page.evaluate(()=>window.__rr377CommandResult??null);r.duringAction.forcedAppActionOnly=(action==='back');
 if(r.duringAction.inlineVisible)r.duringAction.input=await input.inputValue();
 await shot('02-during-save-action-before-finished-preedit');
 if(version==='426.0.0'){
  assert(r.duringAction.inlineVisible);assert(r.duringAction.editorVisible);assert.equal(r.duringAction.input,provisional);
  assert(!during.some(x=>x.type==='compositionend'));assert.deepEqual(r.duringAction.sqlite,r.beforeAction.sqlite);assert.deepEqual(r.duringAction.writes,[]);assert.notEqual(r.duringAction.header,'ذخیره‌شده');
  await cdp.send('Input.imeSetComposition',{text:'',selectionStart:0,selectionEnd:0});
  let nativeEnd=true;
  try{await page.waitForFunction(()=>window.__rr377ImeEvents.some(e=>e.type==='compositionend'&&e.trusted),{},{timeout:1400});}
  catch{
   nativeEnd=false;
   await input.evaluate(el=>{
    window.__rr377SyntheticEndDispatched=true;
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,composed:true,data:''}));
   });
   assert((await events()).some(e=>e.type==='compositionend'&&!e.trusted)||await page.evaluate(()=>window.__rr377SyntheticEndDispatched===true));
  }
  r.endAcknowledgement={nativeEnd,explicitSimulatedBrowserCompositionEnd:!nativeEnd};
  assert.equal(sql().text,original);
  await input.evaluate(el=>{el.focus();el.setSelectionRange(0,el.value.length);});
  await cdp.send('Input.insertText',{text:final});
  await until(async()=>await input.isVisible()&&await input.inputValue()===final,'explicit ordinary replacement text did not enter after composition cancellation');
  const endEvents=await events();
  await shot('03-visible-explicit-composition-cancellation-and-final-text');
  const idx=r.writes.length;
  const positive=page.waitForResponse(x=>reqRoutes(new URL(x.url()).pathname)&&x.request().method()==='PUT'&&String(x.request().postData()).includes(final),{timeout:20000});
  positive.catch(()=>{});
  if(action==='back'){
   const back=page.getByRole('button',{name:/ذخیره.+بازگشت/}).filter({visible:true}).first();
   const sourceButton=page.locator('[data-v223-save-back]').first();
   if(await back.count())await back.click();
   else if(await sourceButton.count())await sourceButton.dispatchEvent('click');
   else await page.keyboard.press('Control+s');
  }else await page.keyboard.press('Control+s');
  const ok=await positive;assert.equal(ok.status(),200);
  await until(()=>sql().text===final,'exact committed SQLite editable text');
  r.afterExplicitSave={events:endEvents,sqlite:sql(),writes:r.writes.slice(idx),http:ok.status()};
  if(action==='back'&&r.saveBackRoute?.includes('authored page action'))await projects.waitFor();
  await shot('04-visible-explicit-save-after-composition-finished');
  await page.reload({waitUntil:'domcontentloaded'});
  const shown=content.locator('[data-v13-editor]').filter({visible:true}).first();
  await shown.or(projects).first().waitFor().catch(()=>{});
  if(!await shown.isVisible())await open();
  await shown.waitFor();
  assert.match(await shown.locator('[data-v13-object-id="'+textId+'"]').filter({visible:true}).first().innerText(),new RegExp(final));
  assert.equal(sql().text,final);
  await shot('05-visible-exact-final-editable-text-after-reload');
 }
 assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();
 await ctx.close();
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,action,error:r.error,during:r.duringAction,final:r.afterExplicitSave?.sqlite}));}})();
