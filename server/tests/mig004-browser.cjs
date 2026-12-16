'use strict';
// A/B: candidate is the unmodified production server response. Only the
// baseline is reconstructed by reversing the one measured renderer change.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),os=require('node:os');
const url=process.env.NSP_QA_URL||'http://127.0.0.1:5098/';
const out=path.resolve(process.env.NSP_QA_OUT||'mig004-results');
fs.mkdirSync(out,{recursive:true});
const result={schema:1,commit:cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),host:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,ramMiB:Math.round(os.totalmem()/1048576)},regression:[],benchmarks:{},candidate:{name:'selection Set hoisted once per render invocation',productionChanged:true,source:'unmodified production HTTP response'}};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(result,null,2)+'\n');
const check=async(mode,name,fn)=>{
 try{const detail=await fn();result.regression.push({mode,name,status:'PASS',detail});save();console.log('PASS',mode,name,JSON.stringify(detail??null));return detail;}
 catch(error){result.regression.push({mode,name,status:'FAIL',reason:String(error?.stack||error)});save();console.error('FAIL',mode,name,String(error));return null;}
};
const anchor="      var selectedTokens=opts.selectedIds instanceof Set?opts.selectedIds:new Set(Array.isArray(opts.selectedIds)?opts.selectedIds:[]);";
const start="  V.renderObjects = function (objects, options) {\n    var opts = options || {};";
const optimizedEntry=start+'\n    '+anchor.trim();
const objectToken="      var objectToken=V.graphicsCore.scene.key(o);";
const regressionCasesPerRun=11;
function assertProduction(html){
 assert.equal(html.split(optimizedEntry).length,2,'served optimized renderer entry');
 assert.equal(html.split(anchor+'\n').length,1,'legacy selection allocation still present');
 assert.equal(html.split(objectToken).length,2,'renderer object token anchor');
}
function baselineSource(html){
 assertProduction(html);
 const original=html.replace(optimizedEntry,start).replace(objectToken,objectToken+'\n'+anchor);
 // Prove the inverse is lossless apart from the one measured hoist.
 assert.equal(original.replace(anchor+'\n','').replace(start,optimizedEntry),html);
 return original;
}
function quantile(xs,p){const a=[...xs].sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*p)-1)];}
const summary=xs=>({n:xs.length,p50:+quantile(xs,.5).toFixed(3),p95:+quantile(xs,.95).toFixed(3),min:+Math.min(...xs).toFixed(3),max:+Math.max(...xs).toFixed(3)});
async function api(route,method='GET',body){
 const headers={};if(method!=='GET'){headers['Content-Type']='application/json';headers['X-NSP-Write']='1';}
 const response=await fetch(new URL('api/v1/'+route,url),{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
 assert.equal(response.status,200,route+' HTTP '+response.status);return response.json();
}
async function fresh(browser,mode,{allowRecoveryUnload=false}={}){
 const context=await browser.newContext({viewport:{width:1600,height:1050},deviceScaleFactor:1,locale:'fa-IR',acceptDownloads:true});
 const errors=[],dialogs=[],requests=[],network=[],consoleMessages=[];
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin!==new URL(url).origin&&!['data:','blob:'].includes(u.protocol))return route.abort();
  if(mode==='baseline'&&req.isNavigationRequest()&&u.pathname===new URL(url).pathname){
   const response=await route.fetch(),html=await response.text();
   return route.fulfill({response,body:baselineSource(html)});
  }
  return route.continue();
 });
 context.on('request',r=>requests.push({url:r.url(),method:r.method()}));
 const page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push(String(e?.stack||e)));
 page.on('console',m=>{if(['error','warning'].includes(m.type()))consoleMessages.push(m.text().slice(0,1000));});
 page.on('requestfailed',r=>network.push({url:r.url(),error:r.failure()?.errorText}));
 page.on('response',r=>{if(r.url().includes('/api/')||r.status()>=400)network.push({url:r.url(),status:r.status()});});
 page.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message()});if(d.type()==='confirm'||(allowRecoveryUnload&&d.type()==='beforeunload'))await d.accept();else if(d.type()==='prompt')await d.accept('MIG004 QA backup');else await d.dismiss();});
 await page.addInitScript(()=>{
  window.__nspLocalPersistenceAttempts=0;
  const denied=()=>{window.__nspLocalPersistenceAttempts++;throw Error('Unexpected local persistence API');};
  if(window.indexedDB)Object.defineProperty(IDBFactory.prototype,'open',{value:denied,configurable:true});
  for(const name of ['showDirectoryPicker','showSaveFilePicker'])Object.defineProperty(window,name,{value:denied,configurable:true});
 });
 await page.addInitScript(()=>{const start=()=>new MutationObserver(()=>{const save=document.querySelector('.v275-leave-dialog[open] button[value=save]');if(save)save.click();}).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});if(document.documentElement)start();else document.addEventListener('DOMContentLoaded',start,{once:true});});
 const t=Date.now();
 try{
  const response=await page.goto(url,{waitUntil:'load'});assert.equal(response?.status(),200);
  await ready(page);
  assert.equal(await page.evaluate(()=>window.__nspLocalPersistenceAttempts),0,'Server editor attempted local persistence on startup');
 }catch(e){
  const startup=await page.evaluate(()=>({url:location.href,secure:isSecureContext,storage:typeof indexedDB,locks:typeof navigator.locks,
   state:window.V13?.persistenceState,blocked:window.V13?.saveBlocked,error:window.V13?.saveError,notice:window.V13?.startupNotice,
   backend:window.V13?.storageBackend,body:document.body?.innerText.slice(0,2500)})).catch(e=>({evaluationError:String(e)}));
  result.startupFailure={mode,startup,errors,dialogs,network,consoleMessages};save();
  await page.screenshot({path:path.join(out,'startup-'+mode+'.png')}).catch(()=>{});
  console.error('STARTUP_DIAGNOSTICS '+JSON.stringify(result.startupFailure));
  await context.close();throw e;
 }
 return {browser,context,page,errors,dialogs,requests,loadMs:Date.now()-t};
}
async function ready(page){
 await page.waitForFunction(()=>window.V13?.persistenceState==='saved'&&!V13.persistencePending&&!V13.saveBlocked||
  ['error','recovery'].includes(window.V13?.persistenceState),undefined,{timeout:45000});
 const state=await page.evaluate(()=>({state:V13.persistenceState,blocked:V13.saveBlocked,error:V13.saveError,notice:V13.startupNotice}));
 assert.equal(state.state,'saved',JSON.stringify(state));assert.equal(state.blocked,false,JSON.stringify(state));
}
async function flush(page){await page.evaluate(async()=>{await V13.flushStorage();if(V13.saveError||V13.saveBlocked)throw Error(V13.saveError||'blocked');});await ready(page);assert.equal(await page.evaluate(()=>window.__nspLocalPersistenceAttempts),0,'Server editor attempted local persistence');}
async function seed(page){
 const fixture=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=64;c.height=64;const g=c.getContext('2d');g.fillStyle='#336699';g.fillRect(0,0,64,64);g.fillStyle='#fff';g.fillRect(8,8,24,24);
  const src=c.toDataURL('image/png');
  const obj=(id,type,x,y,w,h,extra={})=>({id,type,name:id,x,y,w,h,visible:true,locked:false,background:'#dce4ec',color:'#152638',fontSize:18,fontFamily:'sans-serif',...extra});
  const objects=[
   obj('qa-text','text',45,60,300,75,{text:'آزمون فارسی ۱۲۳ – NSP RTL',direction:'rtl',textAlign:'right',background:'transparent'}),
   obj('qa-english','text',45,150,300,45,{text:'NSP QA English',direction:'ltr',textAlign:'left',background:'transparent'}),
   obj('qa-vector','vectorPath',45,220,130,80,{pathData:'M0 80 L65 0 L130 80 Z',pathWidth:130,pathHeight:80,pathRule:'nonzero',pathFill:true,pathStroke:false,strokeColor:'#152638',strokeWidth:1,background:'#087b80'}),
   obj('qa-image','image',230,220,100,100,{assetId:'qa-img',objectFit:'contain',background:'transparent'}),
   obj('qa-shape','shape',45,350,120,60)
  ];
  const page=(id,title,objs)=>({id,title,designMode:'independent',visualObjects:JSON.parse(JSON.stringify(objs)),pageStyleOverrides:{paper:'A4',orientation:'portrait',font:'sans-serif',background:'#ffffff'}});
  const main=[page('qa-page-1','QA page 1',objects),page('qa-page-2','QA page 2',[objects[1]])];
  const perf=Array.from({length:100},(_,i)=>page('qa-perf-'+i,'Page '+(i+1),[objects[0],objects[4]]));
  return JSON.stringify(v13NormalizeProject({designModel:'page-first',title:'MIG004 QA',activeWorkspaceId:'qa-project',activeWorkspaceName:'MIG004 QA',activePortfolioId:'qa-pf',
   portfolios:[{id:'qa-pf',name:'QA portfolio',pages:main},{id:'qa-perf-pf',name:'QA 100 pages',pages:perf}],
   imageLibrary:[{id:'qa-img',name:'QA image',src,width:64,height:64,type:'image/png',size:src.length}],globalImageLibrary:[],projectWorkspaces:[],templates:[],customComponents:[]}));
 });
 const current=await api('workspace');
 await api('workspace','PUT',{expectedRevision:current.revision,payload:fixture});
 await page.reload({waitUntil:'load'});await ready(page);
 return fixture;
}
async function open(page,pf,id){
 await flush(page);const start=Date.now();
 const ok=await page.evaluate(([pf,id])=>v77EditPortfolio(state.activeWorkspaceId,pf,id),[pf,id]);
 assert.notEqual(ok,false,'open portfolio returned false');
 await page.waitForFunction(id=>V13.editor.currentPage()?.pageId===id,id);
 await flush(page);
 return Date.now()-start;
}
async function verifyRegression(h,mode){
 const {page}=h;
 const startup=await check(mode,'SQL-backed startup and validated fixture',async()=>{
  assert.equal(await page.evaluate(()=>V13.storageBackend),process.env.NSP_QA_PROVIDER==='SQLite'?'sqlite':'sqlserver');
  const data=await seed(page);
  if(process.env.NSP_QA_REQUIRE_INSECURE_ORIGIN==='true'){
   const probe=await page.evaluate(async()=>{
    const bytes=new TextEncoder().encode('abc');
    const page=state.portfolios[0].pages[0];
    return {secure:isSecureContext,subtle:!!globalThis.crypto?.subtle,hash:await NspSha256.hex(bytes),signature:await V13.textFlow.signature(page)};
   });
   assert.equal(probe.secure,false);assert.equal(probe.subtle,false);
   assert.equal(probe.hash,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
   assert.match(probe.signature,/^v2:[a-f0-9]{64}$/);result.httpNonSecureContext=probe;
  }
  const snapshot=await api('workspace');
  assert.equal(JSON.parse(snapshot.payload).activeWorkspaceId,'qa-project');
  return {bytes:Buffer.byteLength(data),revision:snapshot.revision,loadMs:h.loadMs};
 });
 if(!startup)throw Error('SQL-backed fixture failed; cannot benchmark an invalid workspace.');
 await check(mode,'Page-First editor, real DOM / SVG / RTL / image',async()=>{
  const ms=await open(page,'qa-pf','qa-page-1');
  const e=await page.evaluate(()=>{
   const host=document.querySelector('[data-v13-canvas-host]');
   const text=host?.querySelector('[data-v13-object-id="qa-text"] .v13-object-text');
   const image=host?.querySelector('[data-v13-object-id="qa-image"] img,[data-v13-object-id="qa-image"] svg image');
   const imageSrc=image?.getAttribute('href')||image?.getAttribute('src');
   const vector=host?.querySelector('[data-v13-object-id="qa-vector"] svg path');
   return {page:V13.editor.currentPage(),objects:host?.querySelectorAll('[data-v13-object-id]').length||0,rtl:text?getComputedStyle(text).direction:'',text:text?.textContent,svg:!!vector,image:!!image&&imageSrc===state.imageLibrary.find(a=>a.id==='qa-img')?.src};
  });
  assert.equal(e.page.pageId,'qa-page-1');assert.ok(e.objects>=5,JSON.stringify(e));assert.equal(e.rtl,'rtl');assert.ok(e.text.includes('آزمون'));assert.ok(e.svg,JSON.stringify(e));assert.ok(e.image,JSON.stringify(e));
  await page.screenshot({path:path.join(out,mode+'-editor.png')});
  // MIG-010: exercise real Chromium history entries in the served editor.
  const route=()=>page.evaluate(()=>history.state?.__nspPortfolioBuilderRoute);
  const clean=page.url();assert.equal(new URL(clean).hash,'');
  const oldRoute=await route();assert.equal(oldRoute.pageId,'qa-page-1');
  // Use a genuine menu click (browser user activation) before Back/Forward.
  await page.locator('#nav [onclick="go(\'dashboard\')"]').first().click();
  await page.waitForFunction(()=>history.state?.__nspPortfolioBuilderRoute?.tab==='dashboard');
  assert.equal(page.url(),clean);
  await page.goBack();await page.waitForFunction(()=>V13.editor.currentPage()?.pageId==='qa-page-1');
  assert.equal(page.url(),clean);
  await page.goForward();await page.waitForFunction(()=>tab==='dashboard');
  assert.equal(page.url(),clean);
  await page.goBack();await page.waitForFunction(()=>V13.editor.currentPage()?.pageId==='qa-page-1');
  await page.reload({waitUntil:'load'});await ready(page);
  await page.waitForFunction(()=>V13.editor.currentPage()?.pageId==='qa-page-1');
  assert.equal(page.url(),clean);
  return {...e,openMs:ms};
 });
 await check(mode,'real editor add, undo, redo, scoped SQL persistence and reload',async()=>{
  const before=await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.length);
  await page.evaluate(()=>V13.dock.open('toolbox'));
  const add=page.locator('[data-v13-action="add"][data-v13-type="text"]:visible').first();
  await add.click();await flush(page);
  const added=await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.length);
  assert.equal(added,before+1);
  await page.evaluate(()=>visualUndo());await flush(page);
  assert.equal(await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.length),before);
  await page.evaluate(()=>visualRedo());await flush(page);
  assert.equal(await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.length),added);
  const saved=JSON.parse((await api('workspace')).payload);
  assert.equal(saved.portfolios.find(p=>p.id==='qa-pf').pages[0].visualObjects.length,added);
  assert.equal(saved.portfolios.find(p=>p.id==='qa-pf').pages[1].visualObjects.length,1);
  assert.ok(h.requests.some(r=>r.method==='PUT'&&r.url.endsWith('/api/v1/pages')),'no scoped page API call');
  await page.reload({waitUntil:'load'});await ready(page);
  assert.equal(await page.evaluate(()=>state.portfolios.find(p=>p.id==='qa-pf').pages[0].visualObjects.length),added);
  return {before,added,unchangedSecondPage:1,scopedPutCount:h.requests.filter(r=>r.method==='PUT'&&r.url.endsWith('/api/v1/pages')).length};
 });
 await check(mode,'V363 explicit Properties and Data Context actions',async()=>{
  // The add/redo case persists a new text box over this fixture's click target.
  // Start this independent UI case from the known non-overlapping layout.
  await seed(page);
  await open(page,'qa-pf','qa-page-1');
  const panel=page.locator('[data-v16-panel="properties"]');
  const visible=()=>page.evaluate(()=>V13.dock.visible('properties'));
  await page.evaluate(()=>V13.dock.hide('properties'));
  await panel.waitFor({state:'hidden'});
  const target=page.locator('[data-v13-canvas-host] [data-v13-object-id="qa-text"]').first();
  await target.click();
  await page.waitForFunction(()=>V13.editor.nspSelected()?.id==='qa-text');
  assert.equal(await visible(),false,'ordinary object selection must not reveal Properties');
  assert.equal(await panel.isVisible(),false);
  // Open the panel explicitly, rather than assuming selection changes docking.
  await page.evaluate(()=>V13.dock.show('properties'));
  const name=panel.locator('[data-v13-property="name"]').first();
  await name.waitFor({state:'visible'});
  const old=await name.inputValue();
  const next=old+' — explicit QA';
  await name.fill(next);await name.press('Tab');await flush(page);
  assert.equal(await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.find(o=>o.id==='qa-text').name),next);
  assert.equal(JSON.parse((await api('workspace')).payload).portfolios.find(p=>p.id==='qa-pf').pages[0].visualObjects.find(o=>o.id==='qa-text').name,next);
  await page.evaluate(()=>visualUndo());await flush(page);
  assert.equal(await page.evaluate(()=>state.pages.find(p=>p.id==='qa-page-1').visualObjects.find(o=>o.id==='qa-text').name),old);
  // The hover rule is distinct from hidden-panel selection: an available,
  // unpinned Properties rail must remain collapsed until explicitly clicked.
  await page.evaluate(()=>V13.dock.show('properties'));
  const pin=page.locator('[data-v16-pin="properties"]:visible').first();
  if(await pin.getAttribute('aria-pressed')==='true')await pin.click();
  const edge=page.locator('[data-v16-edge="properties"]');
  await edge.waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('[data-v16-edge="properties"]')?.getAttribute('aria-expanded')==='false');
  await edge.hover();await page.waitForTimeout(300);
  assert.equal(await edge.getAttribute('aria-expanded'),'false','Properties must not open on hover');
  await edge.click();await panel.waitFor({state:'visible'});
  await page.evaluate(()=>V13.dock.hide('properties'));
  // An unbound synthetic Hotel Context causes no Office data read.
  const control=await page.evaluate(()=>V13.nsp.addControl(V13.nsp.pfc(),'hotelContext'));
  assert.ok(control,'synthetic Hotel Context creation failed');await flush(page);
  const tray=page.locator('[data-nsp-control="'+control+'"]');
  await tray.click();
  assert.equal(await tray.getAttribute('aria-pressed'),'true');
  assert.equal(await visible(),false,'Data Context selection must not reveal Properties');
  await tray.click({button:'right'});
  assert.equal(await visible(),false,'context menu selection must not reveal Properties');
  const menu=page.locator('[data-nsp-tray-menu]');
  await menu.getByRole('menuitem',{name:'Set Data Source',exact:true}).click();
  await panel.locator('[data-nsp-data-source]').waitFor({state:'visible'});
  assert.equal(await visible(),true,'Set Data Source explicitly reveals Properties');
  await page.evaluate(()=>V13.dock.hide('properties'));
  assert.equal(await page.evaluate(id=>V13.nsp.removeControl(V13.nsp.pfc(),id,true),control),true);
  await flush(page);
  return {objectSelection:'closed',hover:'closed',explicitOpen:'visible',propertyEdit:'persisted and undone',controlSelection:'closed',setDataSource:'visible'};
 });
 await check(mode,'100-page thumbnail virtualization and switching',async()=>{
  const openMs=await open(page,'qa-perf-pf','qa-perf-0');
  await page.waitForFunction(()=>V13.thumbnails?.stats().hydrated>0);
  const before=await page.evaluate(()=>V13.thumbnails.stats());
  assert.equal(before.pages,100);assert.ok(before.hydrated>0&&before.hydrated<100,JSON.stringify(before));
  await page.evaluate(()=>{const stack=document.querySelector('.v85-page-stack');stack.scrollTop=stack.scrollHeight;});
  await page.waitForFunction(()=>document.querySelector('[data-v85-page="qa-perf-99"] [data-v134-ready="true"]'));
  const after=await page.evaluate(()=>V13.thumbnails.stats());assert.ok(after.hydrated<100);
  const samples=[];for(const i of [1,2,3,4,5])samples.push(await open(page,'qa-perf-pf','qa-perf-'+i));
  return {openMs,initial:before,scrolled:after,switchMs:summary(samples)};
 });
 await check(mode,'page reorder, structural undo/redo and exact persisted page order',async()=>{
  await open(page,'qa-pf','qa-page-1');await flush(page);
  const localOrder=()=>page.evaluate(()=>state.pages.map(p=>p.id));
  const remoteOrder=async()=>JSON.parse((await api('workspace')).payload).portfolios.find(p=>p.id==='qa-pf').pages.map(p=>p.id);
  const original=await localOrder();assert.equal(original.length,2);
  assert.deepEqual(await remoteOrder(),original);
  const reversed=original.slice().reverse();
  assert.equal(await page.evaluate(id=>V13.movePortfolioPage(id,0),original[1]),true);await flush(page);
  assert.deepEqual(await localOrder(),reversed);assert.deepEqual(await remoteOrder(),reversed);
  await page.evaluate(()=>visualUndo());await flush(page);
  assert.deepEqual(await localOrder(),original);assert.deepEqual(await remoteOrder(),original);
  await page.evaluate(()=>visualRedo());await flush(page);
  assert.deepEqual(await localOrder(),reversed);assert.deepEqual(await remoteOrder(),reversed);
  await page.evaluate(()=>visualUndo());await flush(page);
  assert.deepEqual(await localOrder(),original);assert.deepEqual(await remoteOrder(),original);
  return {original,reversed,undoRedo:'confirmed by workspace API'};
 });
 await check(mode,'actual Chromium PDF from two-page portfolio',async()=>{
  await open(page,'qa-pf','qa-page-1');
  // Native browser Print without the application gate must not expose an
  // unchecked portfolio; it displays the application's print notice.
  await page.emulateMedia({media:'print'});
  try{
   assert.equal(await page.locator('#nsp-unchecked-print-notice').isVisible(),true);
   assert.equal(await page.locator('.shell').isVisible(),false);
  }finally{await page.emulateMedia({media:'screen'});}
  await page.evaluate(()=>{window.__qaPrints=0;window.print=()=>{window.__qaPrints++;};});
  const t=Date.now();
  await page.evaluate(()=>{void v111PrintPortfolio(state.activeWorkspaceId,'qa-pf');});
  await page.waitForFunction(()=>window.__qaPrints>0,undefined,{timeout:20000});
  const snapshot=await page.evaluate(()=>({pages:document.querySelectorAll('#v37-print-snapshot article.v13-document').length,svg:document.querySelectorAll('#v37-print-snapshot svg path').length}));
  assert.equal(snapshot.pages,2);assert.ok(snapshot.svg>0);
  const file=path.join(out,mode+'-print.pdf');await page.emulateMedia({media:'print'});
  try{
   assert.equal(await page.locator('#nsp-unchecked-print-notice').isVisible(),false);
   assert.equal(await page.locator('#v37-print-snapshot').isVisible(),true);
   assert.equal(await page.locator('.shell').isVisible(),false);
   await page.pdf({path:file,preferCSSPageSize:true,printBackground:true});
  }finally{
   await page.emulateMedia({media:'screen'});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  }
  const info=cp.execFileSync('pdfinfo',[file],{encoding:'utf8'}),extracted=cp.execFileSync('pdftotext',[file,'-'],{encoding:'utf8'});
  assert.equal(Number(/^Pages:\s+(\d+)/m.exec(info)?.[1]),2,info);assert.ok(extracted.includes('NSP QA English'),extracted);
  return {pages:2,pdfMs:Date.now()-t,bytes:fs.statSync(file).size,pageSize:/^Page size:\s+(.*?)$/m.exec(info)?.[1],nativeDialog:'intercepted; actual Chromium PDF bytes'};
 });
 await check(mode,'named SQL backup and browser ZIP export/import',async()=>{
  await page.evaluate(async()=>{await V13.createBackup();});await flush(page);
  const backups=await api('backups');assert.ok(backups.length>0);
  const [download,ok]=await Promise.all([page.waitForEvent('download',{timeout:30000}),page.evaluate(()=>window.v345ExportProjectZip('qa-project'))]);
  assert.equal(ok,true);const target=path.join(out,mode+'-project.zip');await download.saveAs(target);
  const bytes=fs.readFileSync(target);assert.ok(bytes.length>100);
  const imported=await page.evaluate(async data=>{
   const zip=new File([Uint8Array.from(data)],'roundtrip.zip',{type:'application/zip'});
   return V268ZipTransport.importRepositoryZip(zip,state,null);
  },[...bytes]);
  assert.equal(imported,true);await flush(page);
  assert.equal(JSON.parse((await api('workspace')).payload).activeWorkspaceId,'qa-project');
  return {zipBytes:bytes.length,backups:backups.length};
 });
 await check(mode,'mobile viewport / persisted data / no page errors',async()=>{
  await page.setViewportSize({width:390,height:844});await page.reload({waitUntil:'load'});await ready(page);
  const m=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,dir:document.documentElement.dir,workspace:state.activeWorkspaceId}));
  assert.equal(m.dir,'rtl');assert.equal(m.workspace,'qa-project');assert.deepEqual(h.errors,[]);
  await page.screenshot({path:path.join(out,mode+'-mobile.png')});
  assert.ok(m.scrollWidth<=m.width+1,`Mobile document overflows horizontally: viewport ${m.width}px, document ${m.scrollWidth}px`);
  return m;
 });
 await check(mode,'reopening active portfolio is read-only; real competing edit still conflicts',async()=>{
  await page.setViewportSize({width:1600,height:1050});await seed(page);
  await open(page,'qa-pf','qa-page-1');
  const winner='First editor saved',before=await api('workspace');
  const other=await fresh(h.browser,mode,{allowRecoveryUnload:true}),second=other.page;
  try{
   const status=[];
   second.on('response',r=>{if(r.request().method()==='PUT'&&r.url().includes('/api/v1/'))status.push(r.status());});
   // Use the Projects UI button that normally opens this exact portfolio.
   await second.evaluate(()=>go('v76projects'));
   const project=second.locator('.v223-project-entry').filter({hasText:'MIG004 QA'}).first();
   const target=project.locator('.v223-pf-item').filter({has:second.getByText('QA portfolio',{exact:true})});
   if(!await target.count())await project.locator('.v223-project-name').click();
   await target.getByRole('button',{name:'باز کردن',exact:true}).click();
   await second.waitForFunction(()=>V13.editor.currentPage()?.pageId==='qa-page-1');
   await flush(second);
   assert.equal((await api('workspace')).revision,before.revision,'read-only open advanced the shared revision');
   assert.deepEqual(status,[],'opening the active portfolio sent a write');
   assert.equal(await second.locator('[data-v107-recover]').isVisible(),false);
   const rename=async(p,value)=>{
    await p.locator('[data-v13-canvas-host] [data-v13-object-id="qa-text"]').first().click();
    await p.evaluate(()=>V13.dock.show('properties'));
    const field=p.locator('[data-v16-panel="properties"] [data-v13-property="name"]').first();
    await field.fill(value);await field.press('Tab');
   };
   await rename(page,winner);await flush(page);
   await rename(second,'Unsaved stale draft');
   await second.waitForFunction(()=>V13.saveBlocked===true);
   assert.deepEqual(status,[409],'stale edit should conflict once, without retry');
   const saved=JSON.parse((await api('workspace')).payload);
   assert.equal(saved.portfolios.find(x=>x.id==='qa-pf').pages[0].visualObjects.find(o=>o.id==='qa-text').name,winner);
   const recover=second.locator('[data-v107-recover]');
   await recover.waitFor({state:'visible'});
   assert.equal(await second.locator('[data-v107-retry]').isVisible(),false);
   const [draft]=await Promise.all([second.waitForEvent('download'),second.waitForEvent('load'),recover.click()]);
   const draftPath=await draft.path();
   const exported=JSON.parse(fs.readFileSync(draftPath,'utf8'));
   assert.equal(exported.exportKind,'UNSAVED_DRAFT_NOT_RECOVERY');
   assert.equal(exported.state.portfolios.find(x=>x.id==='qa-pf').pages[0].visualObjects.find(o=>o.id==='qa-text').name,'Unsaved stale draft');
   await ready(second);
   await open(second,'qa-pf','qa-page-1');
   assert.equal(await second.evaluate(()=>state.pages[0].visualObjects.find(o=>o.id==='qa-text').name),winner);
   const beforeSwitch=(await api('workspace')).revision;
   await open(second,'qa-perf-pf','qa-perf-0');
   const afterSwitch=await api('workspace');
   assert.equal(afterSwitch.revision,beforeSwitch+1,'a real portfolio switch must persist once');
   assert.equal(JSON.parse(afterSwitch.payload).activePortfolioId,'qa-perf-pf');
   return {readOnlyOpen:true,staleWrites:[409],persisted:winner,realSwitchWrites:1};
  }finally{await other.context.close();}
 });
 await check(mode,'a pending storage Retry cannot replay the page write twice',async()=>{
  await seed(page);await open(page,'qa-pf','qa-page-1');
  const pages='**/api/v1/pages',clicks=[],retry=page.locator('[data-v107-retry]'),title='QA single manual retry';
  let release,started;
  const held=new Promise(resolve=>{release=resolve;}),inFlight=new Promise(resolve=>{started=resolve;});
  const intercept=async route=>{
   if(route.request().method()!=='PUT')return route.continue();
   clicks.push(route.request().postDataJSON().pageId);
   if(clicks.length===1)return route.fulfill({status:400,contentType:'application/json',body:'{}'});
   if(clicks.length===2){started();await held;}
   return route.continue();
  };
  await page.route(pages,intercept);
  try{
   const before=await api('workspace');
   await page.locator('[data-v13-canvas-host] [data-v13-object-id="qa-text"]').first().click();
   await page.evaluate(()=>V13.dock.show('properties'));
   const field=page.locator('[data-v16-panel="properties"] [data-v13-property="name"]').first();
   await field.fill(title);await field.press('Tab');
   await page.waitForFunction(()=>V13.persistenceState==='error');
   assert.equal((await api('workspace')).revision,before.revision);
   await retry.click();
   let timeout;try{await Promise.race([inFlight,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('retry request did not start')),5000);})]);}
   finally{clearTimeout(timeout);}
   assert.equal(await page.evaluate(()=>V13.persistencePending),true);
   assert.equal(await retry.isEnabled(),false,'Retry must not accept another click during an in-flight write');
   assert.equal(await page.evaluate(()=>V13.canRetryStorage?.()),false);
   assert.equal(await page.evaluate(()=>V13.retryStorage()),false);
   release();
   await page.waitForFunction(()=>V13.persistenceState==='saved'&&!V13.persistencePending);
   const saved=await api('workspace');
   assert.deepEqual(clicks,['qa-page-1','qa-page-1']);
   assert.equal(saved.revision,before.revision+1);
   assert.equal(JSON.parse(saved.payload).portfolios.find(x=>x.id==='qa-pf').pages[0].visualObjects.find(o=>o.id==='qa-text').name,title);
   return {requests:clicks.length,successfulWrites:1,duplicateRetryDisabled:true};
  }finally{release();await page.unroute(pages,intercept);}
 });
}
async function renderBench(h){
 const page=h.page,session=await h.context.newCDPSession(page);
 await page.setViewportSize({width:1600,height:1050});await session.send('Performance.enable');
 const metrics={};
 for(const n of [100,1000,5000]){
  for(const selection of ['single','multi']){
   await session.send('HeapProfiler.collectGarbage');
   const before=await session.send('Runtime.getHeapUsage'),cpuBefore=await session.send('Performance.getMetrics');
   const value=await page.evaluate(async({n,selection})=>{
    const seed=V13.resolvePage(state.portfolios.find(p=>p.id==='qa-pf').pages[0]).objects.filter(o=>['shape','text','vectorPath','image'].includes(o.type)).filter(o=>o.id.startsWith('qa-'));
    const objs=Array.from({length:n},(_,i)=>({...seed[i%seed.length],id:'bench-'+i,ownerId:'bench-owner',origin:'page',x:(i%20)*26,y:(Math.floor(i/20)%30)*24,w:24,h:22}));
    const ids=(selection==='single'?[objs[0]]:objs.filter((_,i)=>i%2===0)).map(o=>V13.graphicsCore.scene.key(o));
    const options={editor:true,editableOrigin:'page',selectedIds:ids,showHandles:true};
    const host=document.createElement('div');host.style.cssText='position:fixed;left:-100000px;top:0;width:800px;height:900px;overflow:hidden';host.className='v13-page-surface';document.body.appendChild(host);
    const render=()=>V13.renderObjects(objs,options);
    let html=render();
    // Image viewport IDs are randomly allocated per invocation; preserve each
    // reference relation but canonicalize these known generated IDs only.
    const idsByValue=new Map();
    const canonical=html.replace(/v72clip-[A-Za-z0-9_-]+/g,id=>{
     if(!idsByValue.has(id))idsByValue.set(id,'v72clip-canonical-'+idsByValue.size);
     return idsByValue.get(id);
    });
    const hash=await NspSha256.hex(new TextEncoder().encode(canonical));
    for(let i=0;i<2;i++)render();
    const renderMs=[],domMs=[],heap=[];
    for(let i=0;i<7;i++){
     await new Promise(r=>requestAnimationFrame(r));
     const t=performance.now();html=render();renderMs.push(performance.now()-t);
     const d=performance.now();host.innerHTML=html;void host.offsetHeight;domMs.push(performance.now()-d);
     if(performance.memory)heap.push(performance.memory.usedJSHeapSize);
     host.replaceChildren();
    }
    host.innerHTML=html;
    const counts={nodes:host.querySelectorAll('*').length,objects:host.querySelectorAll('.v13-object').length,svg:host.querySelectorAll('svg').length,selected:host.querySelectorAll('.v13-is-selected').length};
    host.remove();return {renderMs,domMs,heap,hash,counts,markupBytes:new TextEncoder().encode(html).length};
   },{n,selection});
   const after=await session.send('Runtime.getHeapUsage'),cpuAfter=await session.send('Performance.getMetrics');
   const get=(r,k)=>r.metrics.find(m=>m.name===k)?.value||0;
   metrics[n+'-'+selection]={render:summary(value.renderMs),domLayout:summary(value.domMs),renderSamples:value.renderMs,domSamples:value.domMs,
    heapBeforeMiB:+(before.usedSize/1048576).toFixed(2),heapAfterMiB:+(after.usedSize/1048576).toFixed(2),samplePeakHeapMiB:value.heap.length?+(Math.max(...value.heap)/1048576).toFixed(2):null,
    taskCpuMs:+((get(cpuAfter,'TaskDuration')-get(cpuBefore,'TaskDuration'))*1000).toFixed(2),hash:value.hash,counts:value.counts,markupBytes:value.markupBytes};
   console.log('BENCH',n,selection,JSON.stringify(metrics[n+'-'+selection]));
  }
 }
 await session.detach();return metrics;
}
async function diagnosticBench(page){
 return page.evaluate(async()=>{
  const measure=async(fn,n=9)=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();await fn();a.push(performance.now()-t);}return a;};
  const c=document.createElement('canvas');c.width=800;c.height=800;const g=c.getContext('2d',{willReadFrequently:true});
  const canvas=await measure(()=>{for(let i=0;i<1000;i++){g.fillStyle=i%2?'#225577':'#eeccaa';g.fillRect(i%780,Math.floor(i/2)%780,20,20);}g.getImageData(0,0,1,1);});
  const src=state.imageLibrary.find(x=>x.id==='qa-img').src;
  const decode=async()=>{const image=new Image();image.src=src;await image.decode();return image.naturalWidth;};
  const first=performance.now();await decode();const firstDecodeMs=performance.now()-first;
  const warm=await measure(decode);
  const json=JSON.stringify(Array.from({length:5000},(_,i)=>({id:i,text:'NSP فارسی',x:i,y:i+2})));
  const main=await measure(()=>JSON.parse(json));
  const workerUrl=URL.createObjectURL(new Blob(['onmessage=e=>{const t=performance.now();const data=JSON.parse(e.data);postMessage({n:data.length,parseMs:performance.now()-t})}'],{type:'text/javascript'}));
  const worker=new Worker(workerUrl);
  const workerTimes=[],workerParse=[];
  try{for(let i=0;i<9;i++){const t=performance.now();const m=await new Promise((ok,no)=>{worker.onmessage=e=>ok(e.data);worker.onerror=no;worker.postMessage(json);});if(m.n!==5000)throw Error('worker mismatch');workerTimes.push(performance.now()-t);workerParse.push(m.parseMs);}}
  finally{worker.terminate();URL.revokeObjectURL(workerUrl);}
  return {canvas,firstDecodeMs,warm,main,workerTimes,workerParse,offscreenCanvasSupported:typeof OffscreenCanvas==='function',webgl2Supported:!!document.createElement('canvas').getContext('webgl2')};
 });
}
(async()=>{
 let browser;try{
  let health=false;for(let i=0;i<90;i++){try{const r=await fetch(new URL('api/health',url));if(r.ok&&(await r.json()).schema===3){health=true;break;}}catch{}await new Promise(r=>setTimeout(r,1000));}assert.ok(health,'SQL schema 3 health');
  const production=await fetch(url);assert.equal(production.status,200);assertProduction(await production.text());
  browser=await chromium.launch({headless:true,executablePath:process.env.NSP_CHROME||undefined,args:['--no-sandbox','--enable-precise-memory-info']});result.browser=browser.version();save();
  // A synthetic route.fulfill navigation loses Chromium's actual response
  // address-space classification. On an insecure origin this can block even
  // same-origin JS as a private-network request. Never rewrite a LAN-origin
  // response. Exercise the real network response independently of the A/B run.
  const insecure=process.env.NSP_QA_REQUIRE_INSECURE_ORIGIN==='true';
  if(insecure||process.env.NSP_QA_REGRESSION_ONLY==='true'){
   result.testMode=insecure?'unmodified HTTP non-secure origin':'unmodified HTTP candidate regression';
   const candidate=await fresh(browser,'candidate');
   try{await verifyRegression(candidate,'candidate');}
   finally{await candidate.context.close();}
   result.status=result.regression.length===regressionCasesPerRun&&result.regression.every(r=>r.status==='PASS')&&
    (!insecure||result.httpNonSecureContext?.secure===false)?'PASS':'FAIL';
   save();console.log('MIG004_REPORT '+JSON.stringify(result));if(result.status==='FAIL')process.exitCode=1;return;
  }
  const baseline=await fresh(browser,'baseline');
  try{await verifyRegression(baseline,'baseline');await seed(baseline.page);result.benchmarks.baseline=await renderBench(baseline);const d=await diagnosticBench(baseline.page);result.diagnostics={canvasSyntheticMs:summary(d.canvas),imageFirstDecodeMs:d.firstDecodeMs,imageWarmDecodeMs:summary(d.warm),mainJsonParseMs:summary(d.main),workerRoundtripMs:summary(d.workerTimes),workerParseMs:summary(d.workerParse),offscreenCanvasSupported:d.offscreenCanvasSupported,webgl2Supported:d.webgl2Supported,scope:'synthetic browser probes; not production Canvas/Worker engine comparisons'};save();}
  finally{await baseline.context.close();}
  const candidate=await fresh(browser,'candidate');
  try{await verifyRegression(candidate,'candidate');await seed(candidate.page);result.benchmarks.candidate=await renderBench(candidate);save();}
  finally{await candidate.context.close();}
  const comparisons={};for(const [key,b] of Object.entries(result.benchmarks.baseline)){
   const c=result.benchmarks.candidate[key];assert.equal(c.hash,b.hash,'markup differs '+key);assert.deepEqual(c.counts,b.counts,'node counts differ '+key);
   comparisons[key]={renderBeforeMs:b.render.p50,renderAfterMs:c.render.p50,renderImprovementPct:+((1-c.render.p50/Math.max(.001,b.render.p50))*100).toFixed(2),p95BeforeMs:b.render.p95,p95AfterMs:c.render.p95,domBeforeMs:b.domLayout.p50,domAfterMs:c.domLayout.p50,heapBeforeMiB:b.samplePeakHeapMiB,heapAfterMiB:c.samplePeakHeapMiB,cpuBeforeMs:b.taskCpuMs,cpuAfterMs:c.taskCpuMs,markupParity:true};
  }
  result.comparison=comparisons;
  const big=comparisons['5000-multi'],single=comparisons['5000-single'];
  result.candidate.eligible=big.renderImprovementPct>=10&&single.renderImprovementPct>=-10&&result.regression.length===2*regressionCasesPerRun&&result.regression.every(r=>r.status==='PASS')&&Object.keys(comparisons).length===6;
  result.candidate.gate='>=10% p50 improvement for 5000 multi-select; no >10% regression 5000 single-select; exact normalized markup/node parity; '+(2*regressionCasesPerRun)+' regression cases and 6 benchmark scenarios; production response tested without rewriting.';
  result.status=result.candidate.eligible?'PASS':'FAIL';save();console.log('MIG004_REPORT '+JSON.stringify(result));if(result.status==='FAIL')process.exitCode=1;
 }catch(e){result.status='FAIL';result.error=String(e?.stack||e);save();console.error('MIG004_REPORT '+JSON.stringify(result));process.exitCode=1;}
 finally{await browser?.close();}
})();
