'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-363',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),target=Number(process.argv[5]);
const cpuProfile=process.argv[6]==='profile', bin=path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell');
assert(dll.startsWith(path.join(lab,'references')+path.sep));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert([43,120].includes(target));
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const url='http://127.0.0.1:'+process.env.PB_APP_PORT;
const r={status:'FAIL',stepEpochMs:{},metrics:{},target,cpuProfile,client:{platform:os.platform(),architecture:os.arch(),cpuCount:os.cpus().length},notAnSla:true};
const wait=ms=>new Promise(r=>setTimeout(r,ms));let browser,page,server,cdp;
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const mark=n=>r.stepEpochMs[n]=Date.now();
const verb=(m,p)=>x=>x.request().method()===m&&new URL(x.url()).pathname===p;
async function get(p){for(let i=0;i<90;i++){try{const z=await fetch(url+p);if(z.ok)return z.json();}catch{}await wait(100);}throw Error('No HTTP '+p);}
const profile=(p,label)=>{const m=new Map(p.nodes.map(n=>[n.id,n.callFrame]));const f=new Map();for(const sample of p.samples??[]){const n=m.get(sample);if(!n)continue;const k=JSON.stringify([n.functionName||'<anonymous>',n.url?.slice(-140)||'<internal>',n.lineNumber]);f.set(k,(f.get(k)||0)+1);}return {stage:label,totalSamples:p.samples?.length??0,recordedSpanMs:(p.endTime-p.startTime)/1000,leafSamples:[...f.entries()].sort((a,b)=>b[1]-a[1]).slice(0,24).map(([k,count])=>({frame:JSON.parse(k),count}))};};
const shape=pages=>pages.map(p=>[p.id,p.title,p.visualObjects?.length??0]);
const getFileStats=f=>/VmRSS:\s*(\d+)|^Threads:\s*(\d+)/mg;
(async()=>{try{
 const data=fs.mkdtempSync(path.join(lab,'data','rr363-profile-')),db=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(db));
 const from=new DatabaseSync(seed,{readOnly:true});from.prepare('VACUUM INTO ?').run(db);from.close();
 const clone=new DatabaseSync(db);assert.equal(clone.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');clone.close();
 fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
 r.fixtureSha256=sha(seed);r.productAssemblySha256=sha(dll);r.chromiumSha256=sha(bin);r.hostBegin={load:os.loadavg(),freeMB:Math.round(os.freemem()/1048576),workspaceFreeMB:Math.round(fs.statfsSync(lab).bavail*fs.statfsSync(lab).bsize/1048576)};
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 const health=await get('/api/health');assert.equal(health.version,'419.0.0');assert.equal(health.databaseProvider,'SQLite');r.version=health.version;
 const initial=await get('/api/v1/workspace'),m=JSON.parse(initial.payload),pid=m.activePortfolioId,owner=m.activeWorkspaceId,p=m.portfolios.find(x=>x.id===pid);
 assert.equal(p.pages.length,target);r.authoredObjectCount=p.pages.reduce((n,pg)=>n+(pg.visualObjects?.length??0),0);r.beforeRevision=initial.revision;
 r.nativePayloadLength=initial.payload.length;r.status='PARTIAL';
 const readRows=db=>db.prepare('SELECT Id,Position,Title,PageRevision,PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(owner,pid);
 const early=new DatabaseSync(db,{readOnly:true}),priorRows=readRows(early);early.close();assert.equal(priorRows.length,target);
 browser=await chromium.launch({executablePath:bin,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const context=await browser.newContext({locale:'fa-IR',viewport:{width:1920,height:1200},serviceWorkers:'block'});page=await context.newPage();page.setDefaultTimeout(120000);
 cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');if(cpuProfile){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:4000});}
 await page.addInitScript(()=>{window.__rr363TaskSample=[];try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(window.__rr363TaskSample.length<1000)window.__rr363TaskSample.push([performance.timeOrigin+e.startTime,e.duration]);}).observe({type:'longtask',buffered:true});}catch{}});
 async function sample(n){
  const pm=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const mem=await cdp.send('Memory.getDOMCounters').catch(()=>null);
  const proc=fs.readFileSync('/proc/'+server.pid+'/status','utf8');
  const browserState=await page.evaluate(()=>({longTasks:window.__rr363TaskSample?.length??null,scroll:[scrollX,scrollY],viewport:[innerWidth,innerHeight]}));
  r.metrics[n]={...Object.fromEntries(['Nodes','LayoutCount','RecalcStyleCount','LayoutDuration','RecalcStyleDuration','ScriptDuration','TaskDuration','JSHeapUsedSize','JSHeapTotalSize','JSEventListeners','Documents','Frames','ProcessTime'].map(k=>[k,pm[k]??null])),cdpDOMCounters:mem,browserState,kestrelRSSKiB:Number(proc.match(/^VmRSS:\s*(\d+)/m)?.[1]),loadavg:os.loadavg()};
 }
 const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled',timeout:60000});
 mark('dashboardNavigationStart');await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();mark('dashboardReady');await sample('dashboard');await shot('01-real-dashboard-before-profiled-editor');
 const sidebar=page.locator('.pb-sidebar'),group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
 if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
 const row=page.locator('.pb-content tr[data-row-key="'+owner+'"]'),expand=row.locator('button.ant-table-row-expand-icon');if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
 const open=row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(m.portfolios.findIndex(x=>x.id===pid));
 if(cpuProfile)await cdp.send('Profiler.start');
 mark('editorOpenDispatch');await open.click({noWaitAfter:true});
 await page.locator('.pb-content [data-v13-editor]').first().waitFor();
 const first=page.locator('.v287-page-slot[data-v287-active=true] > .v287-page-paper').first();
 await first.locator('[data-v13-page-id]').first().waitFor();
 const firstView=await first.evaluate(n=>{const box=n.getBoundingClientRect();return {id:n.parentElement.dataset.v287Page,painted:n.querySelectorAll('img,svg,.v13-object-text').length,intersection:Math.max(0,Math.min(innerWidth,box.right)-Math.max(0,box.left))*Math.max(0,Math.min(innerHeight,box.bottom)-Math.max(0,box.top))};});
 assert(firstView.id&&firstView.painted&&firstView.intersection);r.firstUsefulEditorWitness=firstView;mark('firstUsefulEditorObserved');
 const last=p.pages.at(-1),text=target+'. '+last.title, card=page.locator('.pb-content').getByText(text,{exact:true}).filter({visible:true}).first();
 if(firstView.id!==last.id){await card.waitFor();mark('lastPageCardVisible');await card.click();}else mark('lastPageCardVisible');
 const lastPaper=page.locator('.v287-page-slot[data-v287-active=true] [data-v13-page-id="'+last.id+'"]').first();await lastPaper.waitFor();await card.waitFor();mark('lastPageActiveAndActionableObserved');
 if(cpuProfile)r.editorProfile=profile((await cdp.send('Profiler.stop')).profile,'open-through-last-page');
 await sample('editorLast');await shot('02-real-last-active-page-before-rename');
 // Benchmark the same editable authored page on both sizes. The small fixture's
 // already measured last page is a generated continuation; its own rename is not comparable.
 const edit=p.pages[0];assert.equal(edit.id,'nsp-illustrator-page-01');r.saveTestPageId=edit.id;
 const editCard=page.locator('.pb-content').getByText('1. '+edit.title,{exact:true}).filter({visible:true}).first();
 await editCard.click();await page.locator('.v287-page-slot[data-v287-active=true] [data-v13-page-id="'+edit.id+'"]').first().waitFor();mark('sharedAuthoredPageReadyForSave');
 await editCard.click({button:'right'});await page.locator('.v223-page-context button').filter({hasText:/^تغییر نام صفحه/}).click();
 const form=page.getByRole('dialog',{name:'ورود مقدار',exact:true}), input=form.getByRole('textbox');await input.waitFor();
 const nextTitle='RR363 verified '+target+' '+process.argv[2];await input.fill(nextTitle);await shot('03-real-rename-confirmation-before-save');
 const confirm=form.getByRole('button',{name:'تأیید',exact:true});
 await confirm.evaluate(n=>n.addEventListener('click',()=>{window.__rr363Click=Date.now();},{capture:true,once:true}));
 page.on('request',req=>{if(req.method()==='PUT'&&new URL(req.url()).pathname==='/api/v1/pages'&&!r.stepEpochMs.outboundSavePutObserved)mark('outboundSavePutObserved');});
 if(cpuProfile)await cdp.send('Profiler.start');
 const receipt=page.waitForResponse(verb('PUT','/api/v1/pages'),{timeout:160000}).then(z=>{mark('saveResponseObserved');return z;});
 mark('saveClickDispatch');const [ack]=await Promise.all([receipt,confirm.click({noWaitAfter:true,timeout:160000})]);
 assert.equal(ack.status(),200);r.httpReceived=ack.status();r.putBodyBytes=Buffer.byteLength(ack.request().postData()??'');
 const body=await ack.text();r.httpResponseBodyBytes=Buffer.byteLength(body);mark('saveResponseBodyRead');
 r.stepEpochMs.actualBrowserClick=await page.evaluate(()=>window.__rr363Click??null);
 // Both the renamed row and normal user-visible persistence badge are required.
 await page.locator('.pb-content').getByText('1. '+nextTitle,{exact:true}).filter({visible:true}).first().waitFor();
 await page.getByText(/SQLite:\s*saved/).filter({visible:true}).first().waitFor();mark('visibleSavedReceiptObserved');
 if(cpuProfile)r.saveProfile=profile((await cdp.send('Profiler.stop')).profile,'explicit-save-through-visible-receipt');
 const current=await get('/api/v1/workspace');mark('readbackHttpObserved');assert.equal(current.revision,initial.revision+1);
 const final=JSON.parse(current.payload).portfolios.find(x=>x.id===pid);
 r.workspaceHttpReadback={revision:current.revision,baseTitle:final.pages[0].title,mayUsePageOverlay:true};
 const sql=new DatabaseSync(db,{readOnly:true});try{
  const actual=sql.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(actual.Revision,current.revision);
  const afterRows=readRows(sql);assert.equal(afterRows.length,target);const ix=priorRows.findIndex(x=>x.Id===edit.id);assert(ix>=0);
  const saved=afterRows[ix],was=priorRows[ix];assert.equal(saved.Id,edit.id);assert.equal(saved.Position,was.Position);assert.equal(saved.Title,nextTitle);assert.equal(saved.PageRevision,actual.Revision);
  const oldOverlay=was.PagePayload?JSON.parse(was.PagePayload):edit,savedOverlay=JSON.parse(saved.PagePayload);
  assert.equal(savedOverlay.title,nextTitle);assert.deepEqual(savedOverlay.visualObjects,oldOverlay.visualObjects);
  assert.deepEqual(afterRows.filter((_,i)=>i!==ix),priorRows.filter((_,i)=>i!==ix));
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
  r.allUneditedSqlitePageRowsExact=true;r.editedPageObjectsExact=true;r.durableRevision=actual.Revision;r.sqliteOverlayId=saved.Id;
 }finally{sql.close();}
 mark('sqliteReadbackVerified');await sample('afterSave');await shot('04-real-saved-title-and-visible-receipt');
 r.longTasks=await page.evaluate(()=>window.__rr363TaskSample??[]);
 r.hostEnd={load:os.loadavg(),freeMB:Math.round(os.freemem()/1048576)};
 assert.equal(sha(seed),r.fixtureSha256);
 const time=r.stepEpochMs;for(const [name,x,y] of [['dashboard','dashboardNavigationStart','dashboardReady'],['firstUsefulEditor','editorOpenDispatch','firstUsefulEditorObserved'],['lastActionable','editorOpenDispatch','lastPageActiveAndActionableObserved'],['firstToLast','firstUsefulEditorObserved','lastPageActiveAndActionableObserved'],['clickToPut','actualBrowserClick','outboundSavePutObserved'],['putToAck','outboundSavePutObserved','saveResponseObserved'],['ackToVisible','saveResponseObserved','visibleSavedReceiptObserved'],['visibleToSqlite','visibleSavedReceiptObserved','sqliteReadbackVerified']]){
  r.durationsMs??={};r.durationsMs[name]=Number.isFinite(time[x])&&Number.isFinite(time[y])?time[y]-time[x]:null;
 }
 r.status='PASS';await context.close();page=null;
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled',timeout:15000}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close(),wait(2000)]);if(server&&server.exitCode===null&&server.signalCode===null){const e=once(server,'exit');server.kill('SIGTERM');await Promise.race([e,wait(2000)]);}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,target,durations:r.durationsMs,metrics:r.metrics,steps:r.stepEpochMs}));}})();
