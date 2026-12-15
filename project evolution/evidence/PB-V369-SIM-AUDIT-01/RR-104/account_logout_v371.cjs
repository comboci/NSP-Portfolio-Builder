'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-104-v371-saved');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr104-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const secret=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];
assert(secret);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const retired=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
const result={scope:'disposable synthetic account',initExit:retired.status,checks:{}};
let child,browser,page;
async function stop() {
 if(!child||child.exitCode!==null||child.signalCode!==null)return;
 const exit=once(child,'exit');child.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),wait(2000).then(()=>false)])){child.kill('SIGKILL');await exit;}
}
const capture=(p,name)=>p.screenshot({path:path.join(out,'RR-104-V371-'+name+'.png'),fullPage:true});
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
  assert.equal(result.health?.version,'371.0.0');
  browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
  const getContext=()=>browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
  const ctx=await getContext(), detached=await getContext();page=await ctx.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  const login=async(p)=>{
   await p.goto(app+'/login',{waitUntil:'domcontentloaded'});
   await p.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
   await p.getByLabel('نام کاربری',{exact:true}).fill('admin');
   await p.getByLabel('رمز عبور',{exact:true}).fill(secret);
   const [r]= await Promise.all([p.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/login'),
      p.getByRole('button',{name:'ورود',exact:true}).click()]);
   assert.equal(r.status(),200);
   await p.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  };
  await login(page);
  const wh=await ctx.request.get(app+'/api/v1/workspace');assert.equal(wh.status(),200);
  const saved=await wh.json();assert(saved.revision>0);
  const cookie=(await ctx.cookies(app)).find(c=>c.name.startsWith('NSP.Portfolio.Account.'));assert(cookie?.value);
  await detached.addCookies([cookie]);
  assert.equal((await detached.request.get(app+'/api/v1/session')).status(),200);
  await page.getByRole('button',{name:'حساب کاربری',exact:true}).click();
  await page.getByRole('heading',{name:'حساب کاربری',exact:true}).waitFor({state:'visible',timeout:12000});
  await page.getByRole('button',{name:'خروج',exact:true}).click();
  await page.getByText('از حساب کاربری خارج شوید؟').waitFor({state:'visible',timeout:12000});
  await page.waitForFunction(()=>{const q=document.querySelector('#portfolio-account-root')?.shadowRoot?.querySelector('.ant-popover');return q&&getComputedStyle(q).opacity==='1';});
  await capture(page,'logout-confirmation');
  const [logout]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/auth/logout'),
    page.getByRole('button',{name:'خروج',exact:true}).last().click()]);
  assert.equal(logout.status(),200);
  await page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  const after=(await ctx.request.get(app+'/api/v1/workspace')).status();
  const invalidated=(await detached.request.get(app+'/api/v1/session')).status();
  assert.equal(after,401);assert.equal(invalidated,401);
  result.checks.savedLogout={http:200,workspaceAfterLogout:after,formerSessionAfterLogout:invalidated};
  await capture(page,'login-required-after-logout');
  await login(page);
  const same=await (await ctx.request.get(app+'/api/v1/workspace')).json();assert.deepEqual([same.revision,same.payload],[saved.revision,saved.payload]);
  const live=(await ctx.cookies(app)).find(c=>c.name.startsWith('NSP.Portfolio.Account.'));assert(live?.value);
  const expired=await getContext(),exPage=await expired.newPage();
  await expired.addCookies([{...live,expires:Math.floor(Date.now()/1000)-60}]);
  assert.equal((await expired.cookies(app)).length,0);
  assert.equal((await expired.request.get(app+'/api/v1/session')).status(),401);
  await exPage.goto(app+'/',{waitUntil:'domcontentloaded'});
  await exPage.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:12000});
  await capture(exPage,'expired-cookie-login-required');
  result.checks.cookieExpiry={clientExpiredCookie:true,sessionHttp:401,loginRedirect:true,serverElapsed8h:'NOT_RUN'};
  await expired.close();
  assert.deepEqual(errors,[]);
  result.status='PASS';
 }catch(error){
  result.status='FAIL';result.error=String(error).replaceAll(secret,'[redacted]');
  if(page){result.visibleButtonLabels=await page.locator('.pb-content button:visible').allTextContents().catch(()=>[]);await capture(page,'visible-failure').catch(()=>{});}process.exitCode=1;
 }finally{
  if(browser)await browser.close().catch(()=>{});
  await stop();result.utc=new Date().toISOString();
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
 }
})();
