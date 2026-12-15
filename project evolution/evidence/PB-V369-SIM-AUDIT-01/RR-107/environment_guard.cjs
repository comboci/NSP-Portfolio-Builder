'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-107');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const receipt={scope:'disposable two-process Development/Production-mode lab and real Chrome; not deployment',cases:[]};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let browser,server,ctx,page;
async function stop() {
 if(!server||server.exitCode!==null||server.signalCode!==null)return;
 const exit=once(server,'exit');server.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),wait(2000).then(()=>false)])){server.kill('SIGKILL');await exit;}
}
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['Development','Production']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr107-'+mode.toLowerCase()+'-'));
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:mode,DOTNET_ENVIRONMENT:mode};
  const run=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
  assert.equal(run.status,0,run.stderr);
  const rec={mode,explicitBypassRequested:true,initExit:run.status};receipt.cases.push(rec);
  const logs=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');
  server=spawn('dotnet',[dll],{env,stdio:['ignore',logs,logs],cwd:path.join(repo,'server')});fs.closeSync(logs);
  for(let i=0;i<80;i++){try{const r=await fetch(app+'/api/health');if(r.ok){rec.health=await r.json();break}}catch{}await wait(100);}
  assert.equal(rec.health?.version,ver);assert.equal(rec.health?.databaseProvider,'SQLite');
  const root=await fetch(app+'/',{redirect:'manual'}),session=await fetch(app+'/api/v1/session'),workspace=await fetch(app+'/api/v1/workspace');
  rec.http={root:root.status,session:session.status,workspace:workspace.status};
  ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(app+'/',{waitUntil:'domcontentloaded'});
  if(mode==='Development'){
   assert.deepEqual(rec.http,{root:200,session:200,workspace:200});
   const s=await session.json();assert.equal(s.role,'manager');assert.equal(s.user,'loopback-dev');
   await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
   rec.anonymousBypass=true;
  }else{
   assert.deepEqual(rec.http,{root:302,session:401,workspace:401});
   assert.equal(root.headers.get('location'),'/login');
   await page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
   rec.anonymousBypass=false;
  }
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(out,'RR-107-V371-'+mode.toLowerCase()+'.png'),fullPage:true});
  await ctx.close();ctx=null;page=null;await stop();server=null;
 }
 receipt.status='PASS';
}catch(error){
 receipt.status='FAIL';receipt.error=String(error);
 if(page)await page.screenshot({path:path.join(out,'RR-107-V371-visible-failure.png'),fullPage:true,timeout:6000}).catch(()=>{});
 process.exitCode=1;
}finally{
 if(ctx)await ctx.close().catch(()=>{});
 if(browser)await browser.close().catch(()=>{});
 await stop();receipt.utc=new Date().toISOString();
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}})();
