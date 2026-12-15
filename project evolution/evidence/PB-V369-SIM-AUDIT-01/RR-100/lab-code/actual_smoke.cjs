'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const layoutMode=process.argv.find(x=>x.startsWith('--layout-'))||'';
const lab=process.env.PB_LAB, out=path.join(lab,'output',layoutMode?'RR-297'+layoutMode.replace('--layout',''):'RR-099'), data=process.env.Portfolio__DataRoot;
const ver=JSON.parse(fs.readFileSync(path.join(lab,'repo','deployment.manifest.json'))).version;
const major=Number(ver.split('.')[0]);
const bin=path.join(lab,'repo','server','bin','Release','net10.0');
const dll=path.join(bin,'NSP.Portfolio.Server.dll');
const base='http://127.0.0.1:'+process.env.PB_APP_PORT, digest=buf=>crypto.createHash('sha256').update(buf).digest('hex');
assert(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim()==='PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert(data.startsWith(path.join(lab,'data')+path.sep));
fs.mkdirSync(out,{recursive:true});
const log=fs.openSync(path.join(out,'kestrel.log'),'w');
const s=spawn('dotnet',[dll],{stdio:['ignore',log,log],cwd:path.join(lab,'repo','server'),env:process.env});
let b,c,p,result={},consoleEvents=[],browserErrors=[],externalRequests=[];
async function ready() {
 for(let i=0;i<80;i++){
  if(s.exitCode!==null)throw Error('Kestrel process exited before readiness: '+s.exitCode);
  try{const x=await fetch(base+'/api/health');if(x.status===200)return await x.json()}catch{}
  await new Promise(resolve=>setTimeout(resolve,125));
 }
 throw Error('HTTP readiness not achieved');
}
(async()=>{
 try{
  result.health=await ready();
  assert.equal(result.health.status,'ready');assert.equal(result.health.version,ver);
  assert.equal(result.health.browserVersion,major);assert.equal(result.health.schema,3);
  assert.equal(result.health.databaseProvider,'SQLite');assert.equal(result.health.protocol,'http');
  b=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-default-browser-check']});
  result.browser=b.version();
  c=await b.newContext({viewport:{width:1440,height:950},locale:'fa-IR',serviceWorkers:'block'});
  await c.route('**/*',async r=>{
    if(new URL(r.request().url()).origin===base){await r.continue();return;}
    externalRequests.push(new URL(r.request().url()).origin);
    await r.abort();
  });
  await c.tracing.start({screenshots:true,snapshots:true,sources:false});
  p=await c.newPage();
  p.on('pageerror',err=>browserErrors.push(err.message));
  p.on('console',msg=>{if(['warning','error'].includes(msg.type()))consoleEvents.push({type:msg.type(),text:msg.text().slice(0,300)})});
  const first=await p.goto(base+'/',{waitUntil:'domcontentloaded'});
  assert.equal(first.status(),200);
  assert.equal(await p.evaluate(()=>document.head.querySelector('meta[name=application-version]')?.content),String(major));
  assert.equal(await p.evaluate(()=>document.head.querySelector('meta[name=nsp-persistence-mode]')?.content),'sqlite-mig006');
  const appResponse=await c.request.get(base+'/portfolio-ui/portfolio-app.js');
  assert.equal(appResponse.status(),200);
  const proof=JSON.parse(fs.readFileSync(path.join(bin,'EditorSource','frontend','frontend-proof.json')));
  const served=digest(await appResponse.body());
  result.asset={servedSha256:served,receiptSha256:proof.files['portfolio-app.js'],onDiskSha256:digest(fs.readFileSync(path.join(bin,'EditorSource','frontend','portfolio-app.js')))};
  assert.equal(served,result.asset.receiptSha256);assert.equal(served,result.asset.onDiskSha256);
  const session=await c.request.get(base+'/api/v1/session'), workspace=await c.request.get(base+'/api/v1/workspace');
  assert.equal(session.status(),200);assert.equal(workspace.status(),200);
  const observedSession=await session.json(),observedWorkspace=await workspace.json();
  result.sessionRole=observedSession.role;result.workspaceRevision=observedWorkspace.revision;
  assert.equal(observedSession.role,'manager');
  const heading=p.getByRole('heading',{name:'داشبورد پورتفولیو'});
  await heading.waitFor({timeout:20000,state:'visible'});
  await p.locator('.pb-header').getByText('V'+major,{exact:true}).waitFor({state:'visible',timeout:5000});
  assert.equal(await p.locator('.pb-app').count(),1);
  result.heading=await heading.innerText();
  const measure=()=>p.evaluate(()=>{
   const root=document.querySelector('#portfolio-root').shadowRoot;
   const source=root.querySelector('.pb-engine-source'), app=root.querySelector('.pb-app'), head=root.querySelector('.pb-header');
   return {sourcePosition:getComputedStyle(source).position,sourceVisibility:getComputedStyle(source).visibility,
     appTop:app.getBoundingClientRect().top,headerTop:head.getBoundingClientRect().top,
     viewport:innerHeight,documentHeight:document.documentElement.scrollHeight};
  });
  result.layoutBeforeReload=await measure();
  if(layoutMode==='--layout-before'){
   assert.equal(result.layoutBeforeReload.sourcePosition,'relative');
   assert(result.layoutBeforeReload.appTop>result.layoutBeforeReload.viewport/2);
  } else if(layoutMode==='--layout-after'){
   assert.equal(result.layoutBeforeReload.sourcePosition,'fixed');
   assert(result.layoutBeforeReload.appTop>=0&&result.layoutBeforeReload.appTop<=2);
   assert(result.layoutBeforeReload.documentHeight<=result.layoutBeforeReload.viewport+2);
  }
  await p.screenshot({path:path.join(out,'RR-099-V370-dashboard.png'),fullPage:true});
  await p.reload({waitUntil:'domcontentloaded'});
  await heading.waitFor({timeout:20000,state:'visible'});
  result.layoutAfterReload=await measure();
  if(layoutMode==='--layout-after'){
   assert.equal(result.layoutAfterReload.sourcePosition,'fixed');
   assert(result.layoutAfterReload.headerTop>=0&&result.layoutAfterReload.headerTop<=2);
  }
  await p.screenshot({path:path.join(out,'RR-099-V370-dashboard-after-reload.png'),fullPage:true});
  assert.deepEqual(browserErrors,[]);
  assert.deepEqual(consoleEvents.filter(x=>x.type==='error'),[]);
  const fault=await b.newContext({viewport:{width:1440,height:950},locale:'fa-IR',serviceWorkers:'block'});
  try{
   await fault.tracing.start({screenshots:true,snapshots:true,sources:false});
   const fp=await fault.newPage();
   const injectedMessage='Synthetic QA mount interruption';
   await fp.addInitScript(msg=>Object.defineProperty(Crypto.prototype,'randomUUID',{configurable:true,value(){throw new Error(msg)}}),injectedMessage);
   await fp.goto(base+'/',{waitUntil:'domcontentloaded'});
   const visibleAlert=fp.getByRole('alert').filter({hasText:injectedMessage});
   await visibleAlert.waitFor({state:'visible',timeout:10000});
   assert.equal(await visibleAlert.innerText(),injectedMessage);
   assert.equal(await fp.evaluate(()=>document.querySelector('#portfolio-root').shadowRoot.querySelector('[role=alert]').textContent),injectedMessage);
   await fp.screenshot({path:path.join(out,'RR-296-V370-visible-synthetic-mount-error.png'),fullPage:true});
   result.syntheticMountFault={injected:'benign browser-side exception',visibleAlert:injectedMessage,status:'PASS'};
  }finally{
   await fault.tracing.stop({path:path.join(out,'RR-296-V370-fault-trace.zip')}).catch(()=>{});
   await fault.close().catch(()=>{});
  }
  result.status='PASS';
 }catch(error){
  result.status='FAIL';result.error=String(error);
  if(p&&!p.isClosed()){
   result.visibleBody=(await p.locator('body').innerText({timeout:3000}).catch(()=>'' )).slice(0,500);
   await p.screenshot({path:path.join(out,'RR-099-V370-visible-failure.png'),fullPage:true,timeout:6000}).catch(()=>{});
  }
  process.exitCode=1;
 }finally{
  result.consoleEvents=consoleEvents;result.pageErrors=browserErrors;result.browserBlockedExternalOrigins=[...new Set(externalRequests)];
  result.utc=new Date().toISOString();
  if(c)await c.tracing.stop({path:path.join(out,'RR-099-V370-trace.zip')}).catch(()=>{});
  if(b)await b.close().catch(()=>{});
  if(s.exitCode===null){s.kill('SIGTERM');await Promise.race([once(s,'exit'),new Promise(r=>setTimeout(r,2000))]);}
  if(s.exitCode===null)s.kill('SIGKILL');
  fs.closeSync(log);fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
 }
})().catch(err=>{console.error(err);process.exitCode=1});
