'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-365',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]);
assert(dll.startsWith('/tmp/pb-v400-')||dll.startsWith('/tmp/pb-v420-')||dll.startsWith(path.join(lab,'references')+path.sep));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const specialized=process.argv[5]==='instrumented',takeBoundedHeap=process.argv.includes('heap'), locatorOnly=process.argv.includes('locators');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,officeUrl='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'), wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',instrumented:specialized,noRetainedPlaywrightHandles:locatorOnly,samples:[],browserWrites:[],browserOfficeReceipts:[],productAssemblySha256:hash(dll),inputSeedSha256:hash(seed)};
fs.mkdirSync(o,{recursive:true});let browser,page,server,office,cdp;
async function stop(c){if(!c||c.exitCode!==null||c.signalCode!==null)return;const e=once(c,'exit');c.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(2200).then(()=>false)])){c.kill('SIGKILL');await e;}}
async function get(p){for(let i=0;i<150;i++){try{const x=await fetch(url+p);if(x.ok)return x.json();}catch{}await wait(100);}throw Error('No HTTP '+p);}
async function until(f,label){for(let i=0;i<120;i++){const x=await f();if(x)return x;await wait(100);}throw Error(label);}
function worker(cmd,args,env,name){const log=fs.openSync(path.join(o,name+'.log'),'w');const child=spawn(cmd,args,{env,cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);return child;}
(async()=>{try{
 const sourceDir=path.dirname(path.dirname(seed)),data=fs.mkdtempSync(path.join(lab,'data','rr365-routing-')),db=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(db));
 const initial=new DatabaseSync(seed,{readOnly:true});initial.prepare('VACUUM INTO ?').run(db);initial.close();
 const cloned=new DatabaseSync(db);assert.equal(cloned.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');cloned.close();
 for(const sub of ['assets','office-connection'])fs.cpSync(path.join(sourceDir,sub),path.join(data,sub),{recursive:true});
 const env={...process.env,Portfolio__DataRoot:data};assert(!fs.existsSync(path.join(lab,'data/office-fixture/mode.json')));
 office=worker('python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/rr226_office_fixture.py')],env,'isolated-office');
 await until(async()=>{try{return (await fetch(officeUrl+'/api/v1/auth/me')).status===401;}catch{return false;}},'Office synthetic readiness');
 server=worker('dotnet',[dll],env,'actual-kestrel'); const h=await get('/api/health');assert.equal(h.version,process.argv.includes('v420')?'420.0.0':process.argv.includes('v419')?'419.0.0':'400.0.0');assert.equal(h.databaseProvider,'SQLite');r.version=h.version;r.officePort=Number(process.env.PB_OFFICE_PORT);
 const snap=async()=>{const x=await get('/api/v1/workspace');return {...x,d:JSON.parse(x.payload)};};
 const raw=await snap(), id=raw.d.activeWorkspaceId,pid=raw.d.activePortfolioId;
 const lookup=x=>x.d.portfolios.find(r=>r.id===pid).nspDataControls.find(c=>c.type==='hotelContext');const control=lookup(raw);assert.equal(control.name,'RR221 Hotel Context Five Stars');assert.equal(control.snapshot.records.length,40);
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1250},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(30000);
 if(specialized)await page.addInitScript(()=>{
  const Weak=WeakRef,watch=[],timeout=new Map(),interval=new Map(),owner=()=>new Error().stack?.split('\n').slice(2,6).map(v=>v.trim().slice(0,160)).join(' | ')??'';
  const byObserver=new WeakMap(),original=window.MutationObserver;
  class TaggedMutationObserver extends original {
   constructor(callback){super(callback);const rec={kind:'mutation',ref:new Weak(this),site:owner(),targets:[],former:[],observing:false};watch.push(rec);byObserver.set(this,rec);}
   observe(target,options){const rec=byObserver.get(this);if(rec){rec.targets.push(new Weak(target));rec.observing=true;}return super.observe(target,options);}
   disconnect(){const rec=byObserver.get(this);if(rec){rec.observing=false;rec.former.push(...rec.targets);rec.targets=[];}return super.disconnect();}
  }
  window.MutationObserver=TaggedMutationObserver;
  const Or=window.ResizeObserver;
  class TaggedResizeObserver extends Or {
   constructor(callback){super(callback);const rec={kind:'resize',ref:new Weak(this),site:owner(),targets:[],former:[],observing:false};watch.push(rec);byObserver.set(this,rec);}
   observe(target,options){const rec=byObserver.get(this);if(rec){rec.targets.push(new Weak(target));rec.observing=true;}return super.observe(target,options);}
   unobserve(target){const rec=byObserver.get(this);if(rec){const current=rec.targets.filter(x=>x.deref()===target);rec.former.push(...current);rec.targets=rec.targets.filter(x=>x.deref()!==target);rec.observing=rec.targets.length>0;}return super.unobserve(target);}
   disconnect(){const rec=byObserver.get(this);if(rec){rec.observing=false;rec.former.push(...rec.targets);rec.targets=[];}return super.disconnect();}
  }
  window.ResizeObserver=TaggedResizeObserver;
  const st=window.setTimeout.bind(window),ct=window.clearTimeout.bind(window),si=window.setInterval.bind(window),ci=window.clearInterval.bind(window);
  window.setTimeout=function(cb,ms,...args){if(typeof cb!=='function')return st(cb,ms,...args);let id=st(function(...values){timeout.delete(id);return cb.apply(this,values);},ms,...args);timeout.set(id,owner());return id;};
  window.clearTimeout=function(id){timeout.delete(id);interval.delete(id);return ct(id);};
  window.setInterval=function(cb,ms,...args){const id=si(cb,ms,...args);interval.set(id,owner());return id;};
  window.clearInterval=function(id){interval.delete(id);timeout.delete(id);return ci(id);};
  window.__rr365WeakInstrumentation=()=>{
   const counts=new Map();for(const x of watch){
    const ob=x.ref.deref(),key=x.kind+' '+x.site;
    const entry=counts.get(key)||{kind:x.kind,site:x.site,created:0,reachable:0,active:0,disconnectedButReachable:0,connectedTargets:0,disconnectedTargets:0,formerDetachedStillReachable:0};
    entry.created++;
    if(ob){entry.reachable++;if(x.observing)entry.active++;else entry.disconnectedButReachable++;
      for(const target of x.targets){const node=target.deref();if(!node)continue;if(node.isConnected||node===document)entry.connectedTargets++;else entry.disconnectedTargets++;}
      for(const target of x.former){const node=target.deref();if(node&&!node.isConnected)entry.formerDetachedStillReachable++;}
    }
    counts.set(key,entry);
   }
   const tally=m=>{const out=new Map();for(const owner of m.values())out.set(owner,(out.get(owner)||0)+1);return [...out.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8);};
   return {observerAllocations:watch.length,observerLifetimeSites:[...counts.values()].sort((a,b)=>b.reachable-a.reachable||b.created-a.created).slice(0,18),timeouts:{active:timeout.size,sites:tally(timeout)},intervals:{active:interval.size,sites:tally(interval)}};
  };
 });
 cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');await cdp.send('HeapProfiler.enable');
 let routePhase=false;const pending=new Set();
 page.on('request',x=>{if(new URL(x.url()).origin===url)pending.add(x);});
 page.on('requestfinished',x=>pending.delete(x));page.on('requestfailed',x=>pending.delete(x));
 page.on('response',x=>{const pathn=new URL(x.url()).pathname, verb=x.request().method();if(!routePhase)return;
 if(['POST','PUT','DELETE'].includes(verb))r.browserWrites.push([verb,pathn,x.status()]);
 if(pathn.includes('office-query')||pathn.includes('hotel-context'))r.browserOfficeReceipts.push([verb,pathn,x.status()]);});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});
 const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}), side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const editor=content.locator('[data-v13-editor]').first(),panel=editor.locator('[data-nsp-control-properties]').first();
 await dash.waitFor();
 const shot=n=>page.screenshot({path:path.join(o,n+'.png'),animations:'disabled',timeout:45000});
 async function dashboard(){await side.locator('[role=menuitem]').filter({hasText:/^داشبورد$/}).first().click({noWaitAfter:true});await dash.waitFor();}
 async function showControl(){
  const file=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await file.getAttribute('aria-expanded')!=='true')await file.click();
  await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();const row=content.locator('tr[data-row-key="'+id+'"]'), exp=row.locator('button.ant-table-row-expand-icon');
  if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(raw.d.portfolios.findIndex(p=>p.id===pid)).click({noWaitAfter:true});
  await editor.waitFor();
  await editor.getByRole('button',{name:control.name,exact:true}).filter({visible:true}).last().click({noWaitAfter:true});
  if(!await panel.isVisible()){
   const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first();
   r.propertyTabConditionUsed=(r.propertyTabConditionUsed||0)+1;
   if(locatorOnly){await prop.locator('xpath=ancestor::button[1]').press('Enter');}
   else {const tab=await prop.evaluateHandle(n=>n.closest('button'));await tab.asElement().press('Enter');}
  }
  await panel.waitFor();
  const count=panel.getByText('Record Count: 40',{exact:true}).first();await count.waitFor();await count.evaluate(n=>n.scrollIntoView({block:'center'}));
 }
 await showControl();
 // Isolate route lifecycle from auto-refresh using the app's ordinary static control.
 const visibleMode=panel.getByText('Live — refresh on open/source change',{exact:true}).filter({visible:true}).last();
 await visibleMode.click();const opt=page.getByText('Static — saved snapshot',{exact:true}).filter({visible:true}).last();await opt.waitFor();await opt.click();
 const stable=await until(async()=>{const x=await snap();return lookup(x)?.dataMode==='static'?x:null;},'user-selected Static mode is durable');
 assert.equal(lookup(stable).snapshot.records.length,40);await shot('00-real-static-configuration-before-route-measurement');await dashboard();
 const countDOM=async()=>page.evaluate(()=>{
  const r={light:0,shadow:0,imperative:0,shadowRoots:0,editorSurfaces:0,objectNodes:0,mirrorControls:0,attachedExcludingDocument:0};
  function walk(root,inShadow,inImperative){for(const el of root.children??[]){
   const c=inImperative||el.classList.contains('pb-imperative');inShadow?r.shadow++:r.light++;if(c)r.imperative++;
   if(el.hasAttribute('data-v13-editor'))r.editorSurfaces++;if(el.hasAttribute('data-v13-object-id'))r.objectNodes++;if(el.hasAttribute('data-pb-visible-control'))r.mirrorControls++;
   if(el.shadowRoot){r.shadowRoots++;walk(el.shadowRoot,true,c);}walk(el,inShadow,c);
  }}
  walk(document,false,false);r.attachedExcludingDocument=r.light+r.shadow;
  const searchRuntime=root=>{
   for(const node of root.children??[]){
    if(node.shadowRoot){const hit=searchRuntime(node.shadowRoot);if(hit)return hit;}
    const key=Object.keys(node).find(x=>x.startsWith('__reactFiber$'));
    if(key)for(let f=node[key],i=0;f&&i<18;i++,f=f.return){
     const candidate=f.memoizedProps?.runtime??f.pendingProps?.runtime;
     if(candidate&&typeof candidate.bindFocus==='function'&&candidate.eventWrappers instanceof Map)return candidate;
    }
    const hit=searchRuntime(node);if(hit)return hit;
   }
   return null;
  };
  const runtime=searchRuntime(document);
  let runtimeOwnership=null;
  if(runtime){
   let handlers=0,targets=0,detachedTargets=0;const targetTypes={};
   for(const [target,by] of runtime.eventWrappers){
    targets++;if(target instanceof Node&&!target.isConnected)detachedTargets++;
    const name=target===window?'window':target instanceof ShadowRoot?'ShadowRoot':target.nodeName||target.constructor?.name||'other';
    targetTypes[name]=(targetTypes[name]||0)+1;
    for(const listeners of by.values())handlers+=listeners.size;
   }
   runtimeOwnership={liveEventWrapperTargets:targets,liveEventWrappers:handlers,detachedEventTargets:detachedTargets,targetTypes,moduleCleanupEntries:runtime.cleanups?.length,subscriptions:runtime.listeners?.size,networkControllers:runtime.requests?.size};
  }
  return {...r,runtimeOwnership,instrumentation:window.__rr365WeakInstrumentation?.()??null};
 });
 async function measure(name,cycle){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await cdp.send('HeapProfiler.collectGarbage');
  const perf=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
  const m=await cdp.send('Memory.getDOMCounters');
  const connected=await countDOM();
  let detached=null;
  if(specialized){
   try{
    await cdp.send('DOM.enable');
    const raw=await cdp.send('DOM.getDetachedDomNodes');
    const detachedNodes=raw.detachedNodes??raw.detachedDomNodes??[];
    const by={};
    for(const info of detachedNodes){
     const n=info.treeNode??info.tree??info.root??{},attrs=n.attributes??[];
     const pair=Object.fromEntries(Array.from({length:Math.floor(attrs.length/2)},(_,i)=>[attrs[2*i],attrs[2*i+1]]));
     const label=(n.nodeName||'?')+' '+(pair.class||'').slice(0,105);
     by[label]=(by[label]||0)+1;
    }
    detached={available:true,rootCount:detachedNodes.length,protocolEntryKeys:Object.keys(detachedNodes[0]??{}),byRootTag:Object.fromEntries(Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,28))};
   }catch(e){detached={available:false,why:String(e.message||e).slice(0,240)};}
   finally{await cdp.send('DOM.disable').catch(()=>{});}
  }
  r.samples.push({name,cycle,postGC:true,dom:m,connected,detached,heapBytes:perf.JSHeapUsedSize,documents:perf.Documents,onWire:pending.size,utc:new Date().toISOString()});
 }
 routePhase=true;await measure('dashboardBaseline',0);await shot('01-real-dashboard-route-baseline');
 for(let i=1;i<=5;i++){
  await showControl();await measure('hotelControl',i);await shot('02-real-hotel-context-'+i);
  await dashboard();await measure('dashboardReturn',i);await shot('03-real-dashboard-return-'+i);
  if(takeBoundedHeap&&i===5){
   const gz=require('node:zlib').createGzip(),stream=fs.createWriteStream(path.join(o,'route-return-5-v8-heap.heapsnapshot.gz'));
   gz.pipe(stream);let chunks=0,bytes=0;
   const record=x=>{chunks++;bytes+=Buffer.byteLength(x.chunk);gz.write(x.chunk);};
   cdp.on('HeapProfiler.addHeapSnapshotChunk',record);
   try{await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false,captureNumericValue:false,exposeInternals:true});}finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',record);const finished=once(stream,'finish');gz.end();await finished;}
   r.heapSnapshot={after:'dashboardReturn5',uncompressedBytes:bytes,chunks,sha256:hash(path.join(o,'route-return-5-v8-heap.heapsnapshot.gz'))};
  }
 }
 routePhase=false;
 const after=await snap();assert.equal(after.revision,stable.revision);assert.deepEqual(lookup(after).snapshot,lookup(stable).snapshot);assert.deepEqual(r.browserWrites,[]);r.sameRouteSnapshotUntouched=true;
 // One actual user's ordinary manual refresh outside the isolated route measurement.
 await showControl();const refresh=panel.getByRole('button',{name:'Refresh',exact:true}).first();
 const [rep]=await Promise.all([page.waitForResponse(x=>x.request().method()==='POST'&&new URL(x.url()).pathname==='/api/v1/office-query/snapshot'),refresh.click({noWaitAfter:true})]);assert.equal(rep.status(),200);
 const refreshed=await until(async()=>{const x=await snap();return x.revision>after.revision?x:null;},'positive control manual refresh persisted');
 assert.deepEqual(lookup(refreshed).snapshot.records.map(x=>x.recordId),lookup(after).snapshot.records.map(x=>x.recordId));
 const role=lookup(refreshed).snapshot.records.find(x=>x.recordId==='1001')?.hotelImages; r.positiveControl={refreshStatus:rep.status(),recordCount:lookup(refreshed).snapshot.records.length,retainedRoleCount:Object.keys(role??{}).length,samePortfolio:refreshed.d.activePortfolioId===pid,revision:[after.revision,refreshed.revision]};
 assert(r.positiveControl.retainedRoleCount>0);await shot('04-real-positive-manual-refresh-with-existing-roles');
 if(process.argv.includes('images')){
  const photos=[];
  page.on('response',x=>{const pathn=new URL(x.url()).pathname;if(pathn==='/api/v1/office-query/project-images'||pathn==='/api/v1/office-query/project-image')photos.push({path:pathn,status:x.status()});});
  const load=panel.getByRole('button',{name:'Load Images',exact:true}).first();await load.focus();
  r.positiveControl.visibleLoadActionFocus=await load.evaluate(n=>n.getRootNode().activeElement===n);
  assert(r.positiveControl.visibleLoadActionFocus);
  await load.press('Enter');
  await panel.getByText(/^Images: 40 \/ 40$/).last().waitFor({timeout:180000});
  const loaded=lookup(await snap());
  assert.equal(loaded.snapshot.records.length,40);
  assert.deepEqual(Object.keys(loaded.snapshot.records.find(x=>x.recordId==='1001').hotelImages).sort(),['large','rectangle','small','square']);
  assert(photos.some(x=>x.status===200));
  r.positiveControl.explicitImageLoad={actualResponses:photos.length,statusCounts:Object.fromEntries([...new Set(photos.map(x=>x.status))].map(s=>[s,photos.filter(x=>x.status===s).length])),records:40,firstHotelRoles:4};
  await shot('05-real-positive-keyboard-load-images-completed');
 }
 assert.equal(hash(seed),r.inputSeedSha256);r.status='OBSERVED';await ctx.close();page=null;
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(o,'failure.png'),animations:'disabled',timeout:12000}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1400)]);await stop(server);await stop(office);r.utc=new Date().toISOString();fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,positiveControl:r.positiveControl,samples:r.samples.map(x=>[x.name,x.cycle,x.dom.nodes,x.connected.attachedExcludingDocument,x.detached?.rootCount,x.heapBytes])}));}})();
