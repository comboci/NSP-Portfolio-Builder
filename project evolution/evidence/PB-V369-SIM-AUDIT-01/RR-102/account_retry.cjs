'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-102');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr102-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const initial=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];
assert(initial);
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const wrongPassword='invalid synthetic test '+crypto.randomUUID();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const retired=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
const result={scope:'one isolated synthetic account, documented peer budget only',initExit:retired.status,attempts:[]};
let child,browser,ctx,page;
async function stop() {
 if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const exit=once(child,'exit');child.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),wait(2000).then(()=>false)])){child.kill('SIGKILL');await exit;}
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
  assert.equal(result.health?.version,ver);assert.equal(result.health?.databaseProvider,'SQLite');
  browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
  page=await ctx.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(app+'/login',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  const form=async (name,password)=>{await page.getByLabel('نام کاربری',{exact:true}).fill(name);
   await page.getByLabel('رمز عبور',{exact:true}).fill(password);
   return Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/login'),
      page.getByRole('button',{name:'ورود',exact:true}).click()]).then(a=>a[0]);};
  const expectAlert=async text=>{const el=page.getByRole('alert').filter({hasText:text});await el.waitFor({state:'visible',timeout:12000});return el;};
  const entered=Date.now();
  const wrong=await form('admin',wrongPassword);assert.equal(wrong.status(),401);
  const publicBody=async response=>response.headers()['content-length']==='0'?'':await response.text();
  const wrongBody=await publicBody(wrong);
  result.attempts.push({case:'registered synthetic admin with wrong credential',status:wrong.status()});
  await expectAlert('ورود تأیید نشد.');
  await page.screenshot({path:path.join(out,'RR-102-V370-wrong-credential.png'),fullPage:true});
  assert.equal((await ctx.request.get(app+'/api/v1/session')).status(),401);
  const missing=await form('no-such-synthetic-user',wrongPassword);
  assert.equal(missing.status(),wrong.status());assert.equal(await publicBody(missing),wrongBody);
  result.attempts.push({case:'nonexistent synthetic account',status:missing.status(),samePublicBody:true});
  await expectAlert('ورود تأیید نشد.');
  await page.screenshot({path:path.join(out,'RR-102-V370-unknown-user.png'),fullPage:true});
  // Bounded control for the documented single-peer threshold; no guessing or
  // alternate peers. Use only a fixed impossible password in this test LAB.
  for(let index=3;index<=10;index++){
   const r=await ctx.request.post(app+'/api/v1/auth/login',{headers:{'X-NSP-Write':'1','Origin':app},data:{userName:'admin',password:wrongPassword}});
   assert.equal(r.status(),401);result.attempts.push({case:'rate budget negative control '+index,status:r.status()});
  }
  const limited=await form('admin',initial);
  assert.equal(limited.status(),429);result.attempts.push({case:'documented threshold exceeded',status:limited.status()});
  await expectAlert('تعداد تلاش‌ها زیاد است.');
  await page.screenshot({path:path.join(out,'RR-102-V370-rate-limited.png'),fullPage:true});
  assert.equal((await ctx.request.get(app+'/api/v1/session')).status(),401);
  assert.equal((await ctx.cookies(app)).filter(c=>c.name.startsWith('NSP.Portfolio.Account.')).length,0);
  result.policyWindowMs=60000;
  await wait(Math.max(0,entered+61000-Date.now()));
  // New browser page, same service instance, same peer and same policy
  // window. No process restart and no server clock override.
  await page.goto(app+'/login',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  const r=await form('admin',initial);assert.equal(r.status(),200);
  result.retryViaFreshPage=true;
  result.retryElapsedMs=Date.now()-entered;
  result.attempts.push({case:'valid login after prescribed policy window',status:r.status()});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  await page.screenshot({path:path.join(out,'RR-102-V370-valid-retry-dashboard.png'),fullPage:true});
  result.pageErrors=errors;assert.deepEqual(errors,[]);
  const logs=fs.readFileSync(path.join(out,'kestrel.log'),'utf8');
  assert(!logs.includes(initial)&&!logs.includes(wrongPassword),'Unexpected plaintext in log');
  result.state={allRejectedAttemptsNoSession:true,genericExistingVsMissingResponse:true,workableRetry:true};
  result.status='PASS';
 }catch(error){
  result.status='FAIL';result.error=String(error).replaceAll(initial,'[redacted]').replaceAll(wrongPassword,'[redacted]');
  if(page)await page.screenshot({path:path.join(out,'RR-102-V370-visible-failure.png'),fullPage:true,timeout:6000}).catch(()=>{});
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
