'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-103');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr103-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const oldSecret=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];
assert(oldSecret);
const newSecret='QA!'+crypto.randomUUID();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const retired=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
const result={scope:'disposable synthetic account',initExit:retired.status,invalidCases:[]};
let child,browser,page;
async function stop() {
 if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const exit=once(child,'exit');child.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),wait(2000).then(()=>false)])){child.kill('SIGKILL');await exit;}
}
const capture=(p,name)=>p.screenshot({path:path.join(out,'RR-103-V370-'+name+'.png'),fullPage:true});
const headers={'X-NSP-Write':'1','Origin':app};
const dbFile=path.join(data,'database','Portfolio.db');
function proof(){
 const db=new DatabaseSync(dbFile,{readOnly:true});
 try {
  const account=db.prepare('SELECT PasswordHash, SessionStamp FROM PB_User WHERE UserName=?').get('admin');
  const ws=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
  const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
  return {passwordHash:account.PasswordHash,stamp:account.SessionStamp,revision:ws?.Revision||0,payload:sha(ws?.Payload||''),
    integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,foreign:db.prepare('PRAGMA foreign_key_check').all().length};
 }finally{db.close();}
}
(async()=>{
 try{
  assert.equal(retired.status,0,retired.stderr);
  const log=fs.openSync(path.join(out,'kestrel.log'),'w');
  child=spawn('dotnet',[dll],{env,stdio:['ignore',log,log],cwd:path.join(repo,'server')});fs.closeSync(log);
  for(let i=0;i<80;i++){
   try{const r=await fetch(app+'/api/health');if(r.ok){result.health=await r.json();break}}catch{}
   if(child.exitCode!==null)break;
   await wait(100);
  }
  assert.equal(result.health?.version,'370.0.0');assert.equal(result.health?.databaseProvider,'SQLite');
  browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  const getContext=()=>browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
  const ctx=await getContext(), previous=await getContext();page=await ctx.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  const login=async(p,password)=>{
   await p.goto(app+'/login',{waitUntil:'domcontentloaded'});
   await p.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
   await p.getByLabel('نام کاربری',{exact:true}).fill('admin');
   await p.getByLabel('رمز عبور',{exact:true}).fill(password);
   return Promise.all([p.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/login'),
      p.getByRole('button',{name:'ورود',exact:true}).click()]).then(a=>a[0]);};
  const expectDash=p=>p.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  assert.equal((await login(page,oldSecret)).status(),200);await expectDash(page);
  assert.equal((await previous.request.post(app+'/api/v1/auth/login',{headers,data:{userName:'admin',password:oldSecret}})).status(),200);
  assert.equal((await previous.request.get(app+'/api/v1/session')).status(),200);
  const before=proof();assert.equal(before.integrity,'ok');assert.equal(before.foreign,0);assert(before.revision>0);
  for(const [name,currentPassword,newPassword] of [['short',oldSecret,'short'],['same',oldSecret,oldSecret],['wrongCurrent','invalid synthetic old password',newSecret]]){
   const response=await ctx.request.post(app+'/api/v1/auth/password',{headers,data:{currentPassword,newPassword}});
   assert.equal(response.status(),400);
   const p=proof();assert.equal(p.passwordHash,before.passwordHash);assert.equal(p.stamp,before.stamp);
   result.invalidCases.push({name,http:response.status(),accountStateUnchanged:true});
  }
  await page.goto(app+'/account',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'حساب کاربری',exact:true}).waitFor({state:'visible',timeout:12000});
  await capture(page,'account-screen-before-input');
  await page.getByLabel('رمز فعلی',{exact:true}).fill(oldSecret);
  await page.getByLabel('رمز جدید',{exact:true}).fill('short');
  await page.getByRole('button',{name:'تغییر رمز',exact:true}).click();
  await page.getByText('رمز باید بین ۱۲ تا ۲۵۶ نویسه باشد.').waitFor({state:'visible',timeout:12000});
  await capture(page,'short-password-validation');
  await page.getByLabel('رمز جدید',{exact:true}).fill(newSecret);
  const [change]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/password'),
      page.getByRole('button',{name:'تغییر رمز',exact:true}).click()]);
  assert.equal(change.status(),200);await expectDash(page);await capture(page,'after-successful-change');
  const revoked=await previous.request.get(app+'/api/v1/session');assert.equal(revoked.status(),401);
  const fresh=await getContext();const freshPage=await fresh.newPage();freshPage.on('pageerror',err=>errors.push(err.message));
  const old=await login(freshPage,oldSecret);assert.equal(old.status(),401);
  await freshPage.getByRole('alert').filter({hasText:'ورود تأیید نشد.'}).waitFor({state:'visible',timeout:12000});await capture(freshPage,'old-password-rejected');
  const current=await login(freshPage,newSecret);assert.equal(current.status(),200);await expectDash(freshPage);
  await freshPage.reload({waitUntil:'domcontentloaded'});await expectDash(freshPage);await capture(freshPage,'new-password-after-reload');
  const after=proof();assert.notEqual(before.passwordHash,after.passwordHash);assert.notEqual(before.stamp,after.stamp);
  assert.equal(before.revision,after.revision);assert.equal(before.payload,after.payload);assert.equal(after.integrity,'ok');assert.equal(after.foreign,0);
  assert.deepEqual(errors,[]);
  const logs=fs.readFileSync(path.join(out,'kestrel.log'),'utf8');assert(!logs.includes(oldSecret)&&!logs.includes(newSecret));
  result.actual={changeHttp:change.status(),oldPasswordHttp:old.status(),newPasswordHttp:current.status(),previousSessionHttp:revoked.status(),
    credentialHashChanged:true,sessionStampChanged:true,sameWorkspacePayload:true,revision:after.revision,sqliteIntegrity:'ok',foreignKeyViolations:0,pageErrors:errors};
  result.status='PASS';
 }catch(error){
  result.status='FAIL';result.error=String(error).replaceAll(oldSecret,'[redacted]').replaceAll(newSecret,'[redacted]');
  if(page)await capture(page,'visible-failure').catch(()=>{});process.exitCode=1;
 }finally{
  if(browser)await browser.close().catch(()=>{});
  await stop();result.utc=new Date().toISOString();
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }
})();
