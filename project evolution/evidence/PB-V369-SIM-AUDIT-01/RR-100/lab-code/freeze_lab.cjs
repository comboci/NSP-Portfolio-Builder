'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-100');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const office='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
const base='http://127.0.0.1:'+process.env.PB_APP_PORT;
const expected=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'))).office.oracle.eligible_ids;
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const dbName='database/Portfolio.db',seed=path.join(lab,'data','schema-initial',dbName);
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(out,{recursive:true});
const all=[];
function processFor(exe,args,label,env){
 const log=fs.openSync(path.join(out,label+'.log'),'w');
 const child=spawn(exe,args,{env,stdio:['ignore',log,log],cwd:path.join(repo,'server')});
 fs.closeSync(log);all.push(child);return child;
}
async function stop(child){
 if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const exit=once(child,'exit');child.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),pause(2000).then(()=>false)])){child.kill('SIGKILL');await exit;}
}
async function ready(url,status,child){
 for(let i=0;i<80;i++){
  if(child.exitCode!==null||child.signalCode!==null)throw Error('Child service exited '+child.exitCode);
  try{const r=await fetch(url);if(r.status===status)return r}catch{}
  await pause(125);
 }
 throw Error('Readiness timeout: '+new URL(url).pathname);
}
function sqlite(dbFile){
 const db=new DatabaseSync(dbFile,{readOnly:true});
 try {
  const schema=db.prepare('PRAGMA user_version').get().user_version;
  const integrity=db.prepare('PRAGMA integrity_check').get().integrity_check;
  const foreign=db.prepare('PRAGMA foreign_key_check').all();
  const projectCount=db.prepare('SELECT count(*) AS n FROM PB_Project').get().n;
  const ws=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
  assert.equal(schema,3); assert.equal(integrity,'ok'); assert.deepEqual(foreign,[]);
  return {schema,integrity,foreign,projectCount,revision:ws?.Revision??0,payloadSha256:ws?digest(ws.Payload):null,dbSha256:digest(fs.readFileSync(dbFile))};
 }finally{db.close();}
}
async function call(route,method='GET',body){
 const h=method==='GET'?{}:{'content-type':'application/json','x-nsp-write':'1','origin':base};
 const r=await fetch(base+route,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)});
 assert.equal(r.status,200,route+' failed: HTTP '+r.status); return r.json();
}
(async()=>{
 let browser; const evidence={product:ver,expectedIds:expected,cases:[],serviceBoundary:'actual Portfolio Builder and SQLite; synthetic Office mock only'};
 try{
  assert(fs.existsSync(seed));assert(!fs.existsSync(seed+'-wal')||fs.statSync(seed+'-wal').size===0);
  const seedBytes=fs.readFileSync(seed);evidence.seed=sqlite(seed);
  assert.equal(evidence.seed.projectCount,1);
  const mode=path.join(lab,'data','office-fixture','mode.json');fs.rmSync(mode,{force:true});
  const mock=processFor('/usr/bin/python3',[path.join(__dirname,'office_fixture.py')],'office-http',process.env);
  await ready(office+'/api/v1/auth/me',401,mock);
  const auth=JSON.parse(fs.readFileSync(path.join(lab,'data','office-fixture','secrets.json')));
  browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  evidence.browser=browser.version();
  for(let n=1;n<=2;n++){
   const data=fs.mkdtempSync(path.join(lab,'data','rr100-clone-'));
   assert(fs.realpathSync(data).startsWith(path.join(lab,'data')+path.sep));
   fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
   const file=path.join(data,dbName);fs.writeFileSync(file,seedBytes,{flag:'wx'});
   const info={n,before:sqlite(file)};
   assert.equal(info.before.dbSha256,evidence.seed.dbSha256);
   const p=processFor('dotnet',[dll],`kestrel-clone-${n}`,{...process.env,Portfolio__DataRoot:data});
   let ctx,page;
   try {
    info.health=await (await ready(base+'/api/health',200,p)).json();
    assert.equal(info.health.version,ver);assert.equal(info.health.databaseProvider,'SQLite');
    const config={BaseUrl:office,UserName:auth.username,Password:auth.password};
    const noSave=await call('/api/v1/office-connection/test','POST',config);
    assert.deepEqual([noSave.saved,noSave.authenticated,noSave.projects,noSave.persons,noSave.companies,noSave.supportsRelated],[false,true,true,true,true,true]);
    const save=await call('/api/v1/office-connection','PUT',config);
    assert.deepEqual([save.saved,save.status],[true,'Connected']);assert.match(save.connectionId,/^[a-f0-9]{64}$/);
    const preview=await call('/api/v1/office-query/preview','POST',{entity:'projects',sort:'id',page:1,connectionId:save.connectionId});
    info.http={test:200,save:200,preview:200,testPersistedBeforeSave:noSave.saved};
    info.actualIds=preview.items.map(x=>Number(x.id));
    assert.deepEqual(info.actualIds,expected);assert.equal(preview.hasMore,false);
    ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
    await ctx.tracing.start({screenshots:true,snapshots:true,sources:false});
    page=await ctx.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'داشبورد پورتفولیو'}).waitFor({state:'visible',timeout:12000});
    await page.getByRole('button',{name:'کوئری‌های رزومه',exact:true}).click();
    await page.getByRole('heading',{name:'کوئری‌های رزومه',exact:true}).waitFor({state:'visible',timeout:12000});
    await page.screenshot({path:path.join(out,`RR-100-V370-queries-clone-${n}.png`),fullPage:true});
    info.pageErrors=errors;assert.deepEqual(errors,[]);
    info.after=sqlite(file);assert.equal(info.after.revision,info.before.revision);assert.equal(info.after.payloadSha256,info.before.payloadSha256);
    evidence.cases.push(info);
   }catch(error){
    info.status='FAIL';info.message=String(error);evidence.cases.push(info);
    if(page)await page.screenshot({path:path.join(out,`RR-100-V370-failure-clone-${n}.png`),fullPage:true,timeout:6000}).catch(()=>{});
    throw error;
   }finally{
    if(ctx){await ctx.tracing.stop({path:path.join(out,`RR-100-V370-trace-clone-${n}.zip`)}).catch(()=>{});await ctx.close();}
    await stop(p);
   }
  }
  assert.deepEqual(evidence.cases[0].actualIds,evidence.cases[1].actualIds);
  evidence.status='PASS';
 }catch(error){evidence.status='FAIL';evidence.error=String(error);process.exitCode=1;}
 finally {
  if(browser)await browser.close();
  for(const p of all.reverse())await stop(p);
  evidence.utc=new Date().toISOString();
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({status:evidence.status,cases:evidence.cases.map(x=>({n:x.n,records:x.actualIds?.length,revision:x.after?.revision,status:x.status})),error:evidence.error}));
 }
})();
