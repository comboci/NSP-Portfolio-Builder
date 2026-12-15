'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-101');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr101-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const dbFile=path.join(data,'database','Portfolio.db');
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
// Use only the shipped first-install behavior, never a user credential; no
// request body or credential hash will be written to evidence.
const initialPassword=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];
assert(initialPassword,'Pinned first-install account seed could not be located');
const own=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
const result={scope:'disposable synthetic first install',initExit:own.status,accountMode:true};
let child,browser,ctx,page;
async function stop() {
 if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const exit=once(child,'exit');child.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),new Promise(r=>setTimeout(()=>r(false),2000))])){child.kill('SIGKILL');await exit;}
}
(async()=>{
 try{
  assert.equal(own.status,0,own.stderr||'SQLite initialization failed');
  assert.match(own.stdout,/SQLite schema 3 initialized/);
  const db=new DatabaseSync(dbFile,{readOnly:true});
  try{
   const accounts=db.prepare('SELECT UserName,PasswordHash,Role,Enabled FROM PB_User ORDER BY UserName').all();
   assert.equal(accounts.length,1);const [row]=accounts;
   assert.equal(row.UserName,'admin');assert.equal(row.Role,'manager');assert.equal(row.Enabled,1);assert.notEqual(row.PasswordHash,initialPassword);
   const v=Buffer.from(row.PasswordHash,'base64');
   assert.equal(v[0],1);assert.equal(v.readUInt32BE(5),210000);assert(v.readUInt32BE(9)>=16);
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
   result.db={table:'PB_User',accounts:1,managerEnabled:true,passwordIsPlaintext:false,hashFormat:'IdentityV3 PBKDF2',iterations:210000,integrity:'ok',foreignKeyViolations:0};
  }finally{db.close();}
  const log=fs.openSync(path.join(out,'kestrel.log'),'w');
  child=spawn('dotnet',[dll],{env,stdio:['ignore',log,log],cwd:path.join(repo,'server')});fs.closeSync(log);
  for(let i=0;i<80;i++){
   try{const r=await fetch(app+'/api/health');if(r.ok){result.health=await r.json();break}}catch{}
   if(child.exitCode!==null)break;
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(result.health?.version,ver);assert.equal(result.health?.databaseProvider,'SQLite');
  result.beforeAuth={root:(await fetch(app+'/',{redirect:'manual'})).status,session:(await fetch(app+'/api/v1/session')).status};
  assert.deepEqual(result.beforeAuth,{root:302,session:401});
  browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
  page=await ctx.newPage(); const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(app+'/',{waitUntil:'domcontentloaded'});
  const signIn=page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true});await signIn.waitFor({state:'visible',timeout:12000});
  await page.screenshot({path:path.join(out,'RR-101-V370-login-before-input.png'),fullPage:true});
  await page.getByLabel('نام کاربری',{exact:true}).fill('admin');
  await page.getByLabel('رمز عبور',{exact:true}).fill(initialPassword);
  const [login]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/login'),
     page.getByRole('button',{name:'ورود',exact:true}).click()]);
  assert.equal(login.status(),200);
  const isDashboard=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
  await isDashboard.waitFor({state:'visible',timeout:12000});
  const session=await ctx.request.get(app+'/api/v1/session');assert.equal(session.status(),200);
  const {role,user}=await session.json();assert.deepEqual({role,user},{role:'manager',user:'admin'});
  const current=await ctx.request.get(app+'/api/v1/workspace');assert.equal(current.status(),200);
  const state=await current.json();
  const containsCredential=value=>{
   if(value===initialPassword)return true;
   if(Array.isArray(value))return value.some(containsCredential);
   if(value&&typeof value==='object')return Object.entries(value).some(([k,v])=>/pass(?:word)?hash|password|sessionstamp|authcookie/i.test(k)||containsCredential(v));
   return false;
  };
  assert(state.payload&&typeof state.payload==='string');
  assert(!containsCredential(JSON.parse(state.payload)),'Credential data in actual workspace export representation');
  result.stateProjection={http:current.status(),revision:state.revision,hasCredentialData:false};
  const ac=(await ctx.cookies(app)).filter(c=>c.name.startsWith('NSP.Portfolio.Account.'));
  assert.equal(ac.length,1);assert(ac[0].httpOnly);assert.equal(ac[0].sameSite,'Strict');
  result.browser={chrome:browser.version(),loginHttp:login.status(),dashboardVisible:true,pageErrors:errors,role,sessionCookieHttpOnly:true,sameSite:'Strict'};
  assert.deepEqual(errors,[]);
  assert(!fs.readFileSync(path.join(out,'kestrel.log'),'utf8').includes(initialPassword),'Plaintext initial credential in app log');
  // Never trace credential submission or session responses. Capture a
  // screenshot/action-only post-login trace without network snapshots.
  await ctx.tracing.start({screenshots:true,snapshots:false,sources:false});
  await page.screenshot({path:path.join(out,'RR-101-V370-manager-dashboard.png'),fullPage:true});
  await ctx.tracing.stop({path:path.join(out,'RR-101-V370-post-login-actions.zip')});
  result.status='PASS';
 }catch(error){
  result.status='FAIL';result.error=String(error).replaceAll(initialPassword,'[redacted]');
  if(page)await page.screenshot({path:path.join(out,'RR-101-V370-visible-failure.png'),fullPage:true,timeout:6000}).catch(()=>{});
  process.exitCode=1;
 }finally{
  if(ctx)await ctx.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  await stop();
  result.utc=new Date().toISOString();
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
 }
})();
