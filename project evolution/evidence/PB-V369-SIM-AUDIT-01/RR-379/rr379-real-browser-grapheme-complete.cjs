'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-379',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action='format';
assert(['426.0.0','427.0.0'].includes(version));assert(dll.startsWith('/tmp/pb-v42'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(o,{recursive:true});const url='http://127.0.0.1:'+process.env.PB_APP_PORT,r={status:'NOT_FINISHED',version,action,scope:'Normal styled selection in actual Chromium editor, HTTP and durable isolated SQLite',screenshots:[],writes:[]},wait=ms=>new Promise(q=>setTimeout(q,ms));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),textId='rr379-isolated-grapheme',original='A🇮🇷Z';
const data=fs.mkdtempSync(path.join(lab,'data','rr379-flag-')),file=path.join(data,'database/Portfolio.db');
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
 pg.visualObjects.push({id:textId,type:'text',x:28,y:32,w:134,h:26,name:'RR379 full Iran flag grapheme',text:original,fontFamily:'Tahoma',fontSize:13,color:'#152638',background:'#edf6ff',visible:true,locked:false});model.pages=pf.pages;
 const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify(model)})});assert.equal(setup.status,200);r.initialSeed=(await setup.json()).revision;
 function sql(){
  const db=new DatabaseSync(file,{readOnly:true}),row=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
  const overlay=db.prepare('SELECT PagePayload,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(owner,pfId,pg.id);
  const main=JSON.parse(row.Payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pg.id);
  const m=overlay?.PagePayload?JSON.parse(overlay.PagePayload):main;
  const found=(m.visualObjects??m.page?.visualObjects??[]).find(x=>x.id===textId);assert(found);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');db.close();
  return {revision:row.Revision,pageRevision:overlay?.PageRevision??null,text:found.text,runs:found.geTextRuns??[],pageHash:sha(JSON.stringify(m))};
 }
 assert.equal(sql().text,original);
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1130},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(16000);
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

 const candidate=version==='427.0.0', expected=candidate?5:3;
 const range=await input.evaluate(el=>{el.focus();el.setSelectionRange(1,3);return {begin:el.selectionStart,end:el.selectionEnd,text:el.value};});
 assert.deepEqual(range,{begin:1,end:3,text:original});
 r.before={range,sqlite:sql()}; await shot('01-real-inline-editor-partial-utf16-selection');
 const bold=editor.getByRole('button',{name:'استایل انتخاب: Bold',exact:true}).filter({visible:true}).first();
 await bold.click();
 r.formatted={inline:await input.isVisible(),beforeWrite:sql()};
 await shot('02-real-bold-button-receipt-before-commit');
 const resp=page.waitForResponse(q=>reqRoutes(new URL(q.url()).pathname)&&q.request().method()==='PUT',{timeout:18000});resp.catch(()=>{});
 await page.keyboard.press('Control+Enter');
 await input.waitFor({state:'hidden'});
 await page.keyboard.press('Control+s');
 const save=await resp;
 assert.equal(save.status(),200);
 await until(()=>sql().runs[0]?.end===expected,'expected exact SQLite style-run boundary');
 const applied=sql();assert.equal(applied.text,original);
 assert.deepEqual(applied.runs,[{start:1,end:expected,style:{bold:true}}]);
 r.saved={sqlite:applied,response:{status:save.status(),route:new URL(save.url()).pathname},rendered:await target.evaluate(el=>[...el.querySelectorAll('.ge07-rich-run')].map(n=>({text:n.textContent,weight:n.style.fontWeight})))};
 await shot(candidate?'03-visible-entire-flag-after-save':'03-visible-legacy-split-flag-after-save');
 await page.reload({waitUntil:'domcontentloaded'});
 const shown=content.locator('[data-v13-editor]').filter({visible:true}).first();
 await shown.or(projects).first().waitFor().catch(()=>{});
 if(!await shown.isVisible())await open();
 await shown.waitFor();
 const reopened=shown.locator('[data-v13-surface] [data-v13-object-id="'+textId+'"]').filter({visible:true}).first();
 await reopened.waitFor();
 r.reloaded={sqlite:sql(),text:await reopened.innerText(),rendered:await reopened.evaluate(el=>[...el.querySelectorAll('.ge07-rich-run')].map(n=>({text:n.textContent,weight:n.style.fontWeight})))};
 assert.deepEqual(r.reloaded.sqlite,applied);
 assert(r.reloaded.text.includes(original));
 await shot(candidate?'04-visible-durable-entire-flag-after-reload':'04-visible-legacy-split-after-reload');

 if(candidate){
  const renderedSign=n=>n.evaluate(el=>[...el.querySelectorAll('.ge07-rich-run')].map(q=>({text:q.textContent,weight:q.style.fontWeight})));
  assert.deepEqual(r.reloaded.rendered,[{text:'🇮🇷',weight:'700'}]);
  let preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).filter({visible:true}).first();
  if(!await preview.isVisible())await shown.locator('.v284-main > summary').first().click();
  await preview.click();const dialog=page.getByRole('dialog').filter({visible:true}).last();
  await dialog.waitFor();const printed=dialog.locator('[data-v13-object-id="'+textId+'"]').first();
  await printed.waitFor({state:'attached'});await printed.scrollIntoViewIfNeeded();
  r.realPrintPreview={visible:await dialog.isVisible(),visualRuns:await renderedSign(printed),text:await printed.innerText(),nativePrint:false};
  assert.deepEqual(r.realPrintPreview.visualRuns,[{text:'🇮🇷',weight:'700'}]);
  await shot('05-visible-real-print-preview-full-flag');
  await page.reload({waitUntil:'domcontentloaded'});
  await shown.or(projects).first().waitFor().catch(()=>{});
  if(!await shown.isVisible())await open();
  await shown.waitFor();await reopened.scrollIntoViewIfNeeded();await reopened.dblclick();
  const pasteBox=shown.locator('textarea[data-v18-inline-editor]').filter({visible:true}).first();await pasteBox.waitFor();
  const plain=' سَلام می‌روم Á 🇮🇷';
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:url});
  await page.evaluate(t=>navigator.clipboard.writeText(t),plain);
  await pasteBox.evaluate(el=>{
   el.focus();el.setSelectionRange(el.value.length,el.value.length);
   window.__rr379PasteEvents=[];el.addEventListener('paste',e=>window.__rr379PasteEvents.push({isTrusted:e.isTrusted,types:[...e.clipboardData.types],text:e.clipboardData.getData('text/plain')}),true);
  });
  await page.keyboard.press('Control+v');
  await until(async()=>await pasteBox.inputValue()===original+plain,'ordinary clipboard paste of Persian/ZWNJ, combining and flag');
  const pasteEvent=await page.evaluate(()=>window.__rr379PasteEvents);
  assert.deepEqual(pasteEvent,[{isTrusted:true,types:['text/plain'],text:plain}]);
  await shot('06-visible-native-plain-paste-persian-flag');
  const savedPaste=page.waitForResponse(q=>reqRoutes(new URL(q.url()).pathname)&&q.request().method()==='PUT',{timeout:18000});savedPaste.catch(()=>{});
  await page.keyboard.press('Control+Enter');await page.keyboard.press('Control+s');
  assert.equal((await savedPaste).status(),200);
  await until(()=>sql().text===original+plain,'plain paste exact text durably saved');
  assert.deepEqual(sql().runs,applied.runs);
  r.realPlainPaste={clipboard:pasteEvent[0],http:200,sqlite:sql(),rendered:await renderedSign(reopened)};
  await shot('07-visible-real-pasted-text-after-save');
 }
 assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();
 await ctx.close();
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,error:r.error,saved:r.saved,reloaded:r.reloaded}));}})();
