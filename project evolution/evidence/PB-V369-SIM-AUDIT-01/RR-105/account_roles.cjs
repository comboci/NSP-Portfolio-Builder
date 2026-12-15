'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-105');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, office='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
const dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr105-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const secret=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];assert(secret);
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
const result={scope:'two synthetic local accounts on real Portfolio Builder / SQLite; Office synthetic loopback only',initExit:init.status,roleCases:[]};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const authHeaders={'X-NSP-Write':'1',Origin:app};let browser,managerPage,readerPage;
const children=[];
function proc(exe,args,name,env){
 const log=fs.openSync(path.join(out,name+'.log'),'w');const child=spawn(exe,args,{env,stdio:['ignore',log,log],cwd:path.join(repo,'server')});
 fs.closeSync(log);children.push(child);return child;
}
async function ready(url,status,child){
 for(let i=0;i<80;i++){if(child.exitCode!==null)break;try{const r=await fetch(url);if(r.status===status)return r;}catch{}await wait(100);}
 throw Error('Readiness unavailable '+new URL(url).pathname);
}
async function close(child){if(child.exitCode!==null)return;const done=once(child,'exit');child.kill('SIGTERM');if(!await Promise.race([done.then(()=>true),wait(2000).then(()=>false)]))child.kill('SIGKILL');}
async function capture(page,name){await page.screenshot({path:path.join(out,'RR-105-V371-'+name+'.png'),fullPage:true,timeout:6000});}
(async()=>{try{
 assert.equal(init.status,0,init.stderr);
 const file=path.join(data,'database','Portfolio.db'), db=new DatabaseSync(file);
 try{
  db.prepare("INSERT INTO PB_User(UserName,PasswordHash,Role,MustChangePassword,SessionStamp,Enabled) SELECT ?,PasswordHash,'reader',0,?,1 FROM PB_User WHERE UserName='admin'").run('rr105-synthetic-reader',crypto.randomUUID());
  assert.deepEqual(db.prepare('SELECT Role FROM PB_User ORDER BY Role').all().map(r=>r.Role),['manager','reader']);
 }finally{db.close();}
 const m=proc('/usr/bin/python3',[path.join(__dirname,'office_fixture.py')],'office-mock',env);
 await ready(office+'/api/v1/auth/me',401,m);
 const p=proc('dotnet',[dll],'kestrel',env);
 result.health=await (await ready(app+'/api/health',200,p)).json();assert.equal(result.health.version,ver);
 browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const mctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950}}),rctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950}});
 managerPage=await mctx.newPage();readerPage=await rctx.newPage();
 const errors=[];for(const p of [managerPage,readerPage]){p.setDefaultTimeout(10000);p.on('pageerror',err=>errors.push(err.message));}
 async function login(p,user){
  await p.goto(app+'/login',{waitUntil:'domcontentloaded'});
  await p.getByLabel('نام کاربری',{exact:true}).fill(user);
  await p.getByLabel('رمز عبور',{exact:true}).fill(secret);
  const [receipt]=await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/login'),
    p.getByRole('button',{name:'ورود',exact:true}).click()]);
  assert.equal(receipt.status(),200);
 }
 await login(managerPage,'admin');await managerPage.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 await login(readerPage,'rr105-synthetic-reader');await readerPage.getByRole('heading',{name:'NSP Portfolio — فهرست پروژه‌ها',exact:true}).waitFor();
 await readerPage.locator('#projects tr').first().waitFor();
 assert.equal(await readerPage.locator('.pb-app').count(),0);
 assert.equal(await readerPage.getByRole('button',{name:/افزودن پروژه|حذف|ویرایش/}).count(),0);
 await capture(readerPage,'reader-summary-without-write-controls');
 const get=async(ctx,route,expected)=>{const a=await ctx.request.get(app+route);assert.equal(a.status(),expected,route);return a;};
 const call=async(ctx,route,method,data,expected)=>{const a=await ctx.request.fetch(app+route,{method,data,headers:authHeaders});assert.equal(a.status(),expected,route);return a;};
 assert.equal((await (await get(rctx,'/api/v1/session',200)).json()).role,'reader');
 assert.equal((await (await get(mctx,'/api/v1/session',200)).json()).role,'manager');
 const summary=await (await get(rctx,'/api/v1/projects',200)).json();assert.equal(summary.length,1);
 const before=await (await get(mctx,'/api/v1/workspace',200)).json();
 const workspace=JSON.parse(before.payload), projectId=workspace.activeWorkspaceId;assert(projectId&&before.revision>0);
 const deniedRoutes=[['GET','/api/v1/workspace'],['GET','/api/v1/office-query/projects/schema'],
   ['POST','/api/v1/office-query/preview',{entity:'projects',sort:'id',page:1}],
   ['PUT','/api/v1/workspace',{expectedRevision:before.revision,payload:before.payload}],
   ['POST','/api/v1/projects/delete',{projectId,expectedRevision:before.revision,payload:before.payload}]];
 for(const [method,route,data] of deniedRoutes){
  const res=method==='GET'?await get(rctx,route,403):await call(rctx,route,method,data,403);
  result.roleCases.push({role:'reader',method,route,status:res.status()});
 }
 const stable=await (await get(mctx,'/api/v1/workspace',200)).json();
 assert.deepEqual([stable.revision,stable.payload],[before.revision,before.payload]);
 const credentials=JSON.parse(fs.readFileSync(path.join(lab,'data','office-fixture','secrets.json')));
 const saved=await (await call(mctx,'/api/v1/office-connection','PUT',{baseUrl:office,userName:credentials.username,password:credentials.password},200)).json();
 assert.equal(saved.saved,true);
 const preview=await (await call(mctx,'/api/v1/office-query/preview','POST',{entity:'projects',connectionId:saved.connectionId,sort:'id',page:1},200)).json();
 const expected=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'))).office.oracle.eligible_ids;
 assert.deepEqual(preview.items.map(x=>Number(x.id)),expected);
 await managerPage.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
 const projects=managerPage.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});
 await projects.waitFor();
 const add=managerPage.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first();await add.waitFor();
 await capture(managerPage,'manager-write-controls');
 await add.click();
 const modal=managerPage.getByRole('dialog',{name:'ورود مقدار',exact:true});await modal.waitFor();
 const newName='RR105 Synthetic Manager Project';
 await modal.getByRole('textbox').fill(newName);
 const [write]=await Promise.all([managerPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/workspace'&&r.request().method()==='PUT'),
   modal.getByRole('button',{name:'تأیید',exact:true}).click()]);
 assert.equal(write.status(),200);
 await managerPage.getByRole('cell',{name:newName,exact:true}).waitFor();
 await capture(managerPage,'manager-created-synthetic-project');
 result.roleCases.push({role:'manager',officePreviewCount:preview.items.length,createHttp:write.status()});
 const final=await (await get(mctx,'/api/v1/workspace',200)).json();assert(final.revision>before.revision);
 await readerPage.reload({waitUntil:'domcontentloaded'});
 await readerPage.getByText(newName,{exact:true}).waitFor();
 assert.equal(await readerPage.getByRole('button',{name:/افزودن پروژه|حذف|ویرایش/}).count(),0);
 await capture(readerPage,'reader-sees-updated-summary');
 const check=new DatabaseSync(file,{readOnly:true});
 try {
  assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(check.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{check.close();}
 assert.deepEqual(errors,[]);
 result.readOnlyNoMutation=true;result.sqliteIntegrity='ok';result.finalRevision=final.revision;result.status='PASS';
}catch(error){
 result.status='FAIL';result.error=String(error).replaceAll(secret,'[redacted]');
 for(const [p,n] of [[managerPage,'manager-failure'],[readerPage,'reader-failure']])if(p)await capture(p,n).catch(()=>{});
 process.exitCode=1;
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(3000)]);
 for(const c of children.reverse())await close(c);result.utc=new Date().toISOString();
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}})();
