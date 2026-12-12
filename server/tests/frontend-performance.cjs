'use strict';
// Disposable browser CI only. No route interception and no workspace mutation
// by this test; the preceding regression suite supplies a map-free fixture.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
assert.equal(process.env.NSP_FRONTEND_PERF_FIXTURE,'isolated-ci');
const url=new URL(process.env.NSP_QA_URL||'http://127.0.0.1:5098/');
assert.ok(url.protocol==='http:'&&['127.0.0.1','portfolio-ci.test'].includes(url.hostname));
const out=path.resolve(process.env.NSP_QA_OUT||'frontend-performance');
fs.mkdirSync(out,{recursive:true});
const report={schema:1,scope:'candidate-only actual navigation and resource timing; not a baseline comparison',status:'FAIL'};
let browser;
(async()=>{
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-precise-memory-info']});
 const context=await browser.newContext({viewport:{width:1600,height:1050}});
 const page=await context.newPage(),requests=[],errors=[];
 page.on('request',r=>requests.push(r.url()));
 page.on('pageerror',e=>errors.push(String(e)));
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 async function ready(){
  await page.waitForFunction(()=>window.V13?.persistenceState==='saved'&&!V13.persistencePending&&!V13.saveBlocked,undefined,{timeout:45000});
 }
 async function metrics(){
  const m=await page.evaluate(()=>{
   const nav=performance.getEntriesByType('navigation')[0];
   const resources=performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,
    transferBytes:e.transferSize,encodedBytes:e.encodedBodySize,decodedBytes:e.decodedBodySize,durationMs:e.duration}));
   return {secure:isSecureContext,domContentLoadedMs:nav.domContentLoadedEventEnd,loadMs:nav.loadEventEnd,
    documentTransferBytes:nav.transferSize,documentDecodedBytes:nav.decodedBodySize,
    heapBytes:performance.memory?.usedJSHeapSize??null,resources,map:NspResumeMap.stats()};
  });
  const result=await cdp.send('Performance.getMetrics');
  m.cdp=Object.fromEntries(result.metrics.filter(x=>['JSHeapUsedSize','JSHeapTotalSize','ScriptDuration','TaskDuration','LayoutDuration','Nodes'].includes(x.name)).map(x=>[x.name,x.value]));
  return m;
 }
 const isMap=u=>/\/editor-static-[a-f0-9]{64}\.json$/.test(new URL(u).pathname);
 await page.goto(url.href,{waitUntil:'load'});await ready();
 report.cold=await metrics();
 assert.ok(!report.cold.map.iran.loaded&&!report.cold.map.world.loaded);
 assert.ok(!requests.some(isMap),'no geographic transfer on initial map-free workspace');
 const coldRequests=requests.length;
 await page.reload({waitUntil:'load'});await ready();
 report.warm=await metrics();
 assert.ok(!requests.slice(coldRequests).some(isMap),'no geographic transfer on warm map-free workspace');
 const before=await(await fetch(new URL('api/v1/workspace',url))).json();
 async function map(kind){
  return page.evaluate(async kind=>{
   const host=document.createElement('div');host.style.cssText='position:fixed;left:-10000px;top:0;width:400px;height:300px';
   const o={type:kind,w:400,h:300,mapOptions:{groupBy:kind==='worldResume'?'country':'province'}};
   const t=performance.now();
   host.innerHTML=NspResumeMap.render(o,{nspScope:null});document.body.append(host);
   try{
    await V13.waitForPrintAssets(host);
    const svg=host.querySelector('svg');
    if(!svg||host.querySelector('[data-nsp-map-pending]'))throw Error('Map not fully ready');
    const exact=host.innerHTML,again=document.createElement('div');
    again.innerHTML=NspResumeMap.render(o,{nspScope:null});
    return {durationMs:performance.now()-t,paths:svg.querySelectorAll('path').length,
     parity:again.innerHTML===exact,heapBytes:performance.memory?.usedJSHeapSize??null,map:NspResumeMap.stats()};
   }finally{host.remove();}
  },kind);
 }
 report.world=await map('worldResume');assert.ok(report.world.paths>0&&report.world.parity);
 assert.ok(report.world.map.world.loaded&&!report.world.map.iran.loaded);
 assert.equal(requests.filter(isMap).length,1,'country map does not load Iranian catalogue');
 report.iran=await map('iranResume');assert.ok(report.iran.paths>0&&report.iran.parity);
 assert.ok(report.iran.map.iran.loaded);assert.equal(requests.filter(isMap).length,2);
 await map('iranResume');await map('worldResume');assert.equal(requests.filter(isMap).length,2,'loaded map reused without another request');
 const after=await(await fetch(new URL('api/v1/workspace',url))).json();
 assert.equal(after.revision,before.revision);assert.equal(after.payload,before.payload);
 assert.deepEqual(errors,[]);report.afterMaps=await metrics();report.status='PASS';
 console.log('FRONTEND_PERF '+JSON.stringify(report));
})().catch(error=>{report.error=String(error?.stack||error);console.error(report.error);process.exitCode=1;})
 .finally(async()=>{fs.writeFileSync(path.join(out,'frontend-performance.json'),JSON.stringify(report,null,2)+'\n');await browser?.close();});
