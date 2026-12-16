'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-193');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,office,previousMode,alternate;const simulatorMode=path.join(lab,'data/office-fixture/mode.json');
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr193-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  let expected;
  if(mode==='empty'){
   Object.assign(old,{projectRegistryEmpty:true,projectWorkspaces:[],portfolios:[],pages:[],templates:[],activePortfolioId:null});
   db.exec('PRAGMA foreign_keys=ON; BEGIN; DELETE FROM PB_Page; DELETE FROM PB_Portfolio; DELETE FROM PB_Project;');db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));db.exec('COMMIT;');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);expected=[0,0,0,0];
  }else{
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),2);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],3);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  previousMode=fs.existsSync(simulatorMode)?fs.readFileSync(simulatorMode):null;fs.rmSync(simulatorMode,{force:true});
  const officeLog=fs.openSync(path.join(out,'isolated-simulator.log'),'w');
  office=spawn('/usr/bin/python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/office_fixture.py')],{env,stdio:['ignore',officeLog,officeLog]});fs.closeSync(officeLog);
  const origin='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/v1/auth/me')).status===401)break;}catch{}await wait(50);}
  const secret=JSON.parse(fs.readFileSync(path.join(lab,'data/office-fixture/secrets.json'),'utf8'));
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const c=page.locator('.pb-content');
  const open=async()=>{
   const heading=c.getByRole('heading',{name:'NSPOffice Connection',exact:true});
   if(await heading.isVisible())return;
   const side=page.locator('.pb-sidebar');
   let action=side.getByText(/^(تنظیمات و داده‌ها|تنظیمات و پشتیبان‌گیری)$/).filter({visible:true}).first();
   const groups=side.locator('.ant-menu-submenu-title');
   for(let i=0;i<await groups.count()&&!await action.isVisible();i++){
    const g=groups.nth(i);if(await g.getAttribute('aria-expanded')!=='true')await g.click();
   }
   await action.click();await heading.waitFor();
  };
  const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  await open();
  const originInput=c.getByPlaceholder('http://localhost:8085').first(),pwd=c.locator('input[type=password]:visible').first();
  const user=originInput.locator('xpath=ancestor::*[count(.//input[@type="password"])=1][1]').locator('input').filter({visible:true}).nth(1);
  const test=c.getByRole('button',{name:'Test Connection',exact:true}),save=c.getByRole('button',{name:'Save',exact:true});
  const waitText=rx=>c.getByText(rx).filter({visible:true}).first().waitFor();
  const cleared=async()=>{for(let i=0;i<20;i++){if((await pwd.inputValue()).length===0)return;await wait(50);}throw Error('visible password must clear within one render');};
  await waitText(/Not Connected/);await originInput.fill(origin);await user.fill(secret.username);await pwd.fill(secret.password);
  assert.equal(await pwd.getAttribute('type'),'password');await shot('01-real-settings-ready-masked');
  const exact=(method,endpoint)=>x=>x.request().method()===method&&new URL(x.url()).pathname===endpoint;
  const replies=[];
  await page.route(u=>u.pathname.startsWith('/api/v1/office-connection'),async route=>{
   const method=route.request().method();
   if(method!=='POST'&&method!=='PUT'){await route.continue();return;}
   const real=await route.fetch({maxRetries:0});replies.push({method,status:real.status(),json:await real.json()});await route.fulfill({response:real});
  });
  const [tested]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-connection/test')),test.click()]);assert.equal(tested.status(),200);
  const t=replies.find(x=>x.method==='POST').json;assert(t.authenticated&&!t.saved);await waitText(/Connected · Test only/);
  assert((await pwd.inputValue())===secret.password,'test retains candidate masked for same identity');
  assert(!fs.existsSync(path.join(data,'office-connection/connection.json')));
  await shot('02-real-test-only-password-retained-masked');
  const [saved]=await Promise.all([page.waitForResponse(exact('PUT','/api/v1/office-connection')),save.click()]);assert.equal(saved.status(),200);
  const yes=replies.find(x=>x.method==='PUT').json;assert(yes.authenticated&&yes.saved&&/^[a-f0-9]{64}$/.test(yes.connectionId));
  await waitText(/Connected · Saved/);await cleared();await shot('03-real-save-password-cleared');
  const configPath=path.join(data,'office-connection/connection.json'),bytes=fs.readFileSync(configPath);
  assert(!bytes.includes(Buffer.from(secret.password)));const props=JSON.parse(bytes);assert(!('password'in props));
  assert.equal(fs.statSync(configPath).mode&0o777,0o600);
  const prior=await json('/api/v1/workspace');assert.deepEqual([prior.revision,prior.payload],[initial.revision,initial.payload]);
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading').first().waitFor();await open();await waitText(/Configured/);
  assert.equal(await pwd.inputValue(),'');assert.equal(await user.inputValue(),secret.username);assert.equal(await originInput.inputValue(),origin+'/');
  const api=await json('/api/v1/office-connection');assert(api.configured&&api.passwordSet&&api.connectionId===yes.connectionId);
  assert(!JSON.stringify(api).includes(secret.password));assert(!errors.some(e=>e.includes(secret.password)));assert.deepEqual(errors,[]);
  await shot('04-real-reload-saved-identity-and-empty-password');
  const secondPort=Number(process.env.PB_OFFICE_PORT)+1,originB='http://127.0.0.1:'+secondPort;
  const f2=fs.openSync(path.join(out,'isolated-simulator-b.log'),'w');
  alternate=spawn('/usr/bin/python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/office_fixture.py')],{env:{...env,PB_OFFICE_PORT:String(secondPort),PB_OFFICE_FIXTURE_INSTANCE:'switch-b'},stdio:['ignore',f2,f2]});fs.closeSync(f2);
  for(let i=0;i<100;i++){try{if((await fetch(originB+'/api/v1/auth/me')).status===401)break;}catch{}await wait(50);}
  const secretB=JSON.parse(fs.readFileSync(path.join(lab,'data/office-fixture-switch-b/secrets.json'),'utf8'));
  assert.notEqual(secret.username,secretB.username);assert.notEqual(secret.password,secretB.password);
  // Begin a real delayed read on A. Observe that A has entered the upstream
  // call before editing the real Settings form for B in the independent UI.
  fs.writeFileSync(simulatorMode,JSON.stringify({faultRoute:'/api/v1/portfolio/query/projects/schema',delaySeconds:3}));
  const logFile=path.join(out,'populated-kestrel.log');
  const trace=()=>fs.readFileSync(logFile,'utf8');
  const queryCount=()=>trace().split('\n').filter(l=>l.includes('Sending HTTP request GET')&&l.includes(origin+'/api/v1/portfolio/query/projects/schema')).length;
  const beforeCount=queryCount();let completed=false;
  const readA=fetch(url+'/api/v1/office-query/projects/schema?connectionId='+yes.connectionId).then(async x=>{completed=true;return {status:x.status,body:await x.json()};}).catch(e=>({transport:e.name,detail:e.message}));
  for(let i=0;i<80&&queryCount()===beforeCount;i++)await wait(40);
  assert(queryCount()>beforeCount&&!completed);
  await pwd.fill(secret.password);await originInput.fill(originB);await user.fill(secretB.username);
  const visible=()=>pwd.evaluate(x=>({visibleLength:x.value.length,originalLength:x.__portfolioOriginal?.value.length??null}));
  const measured=await visible();r.passwordAtSwitch=measured;
  const beforeTestSent=replies.length;
  await test.click();
  await Promise.race([waitText(/Enter the password for this server and user/).catch(()=>{}),wait(550)]);
  r.wrongServerWriteReached=replies.length>beforeTestSent;
  assert(measured.visibleLength===0&&!r.wrongServerWriteReached,'old candidate must be cleared visibly and not sent to destination');
  assert(!completed,'identity edited while independent upstream read actually in flight');await shot('05-identity-switch-requires-reentry');
  await pwd.fill(secretB.password);
  const [wireB]=await Promise.all([page.waitForResponse(exact('PUT','/api/v1/office-connection')),save.click()]);assert.equal(wireB.status(),200);await waitText(/Connected · Saved/);
  const readOld=await readA;assert.equal(readOld.status,200);if(readOld.body.connectionId!==undefined)assert.equal(readOld.body.connectionId,yes.connectionId);
  const savedB=await json('/api/v1/office-connection');assert.equal(savedB.userName,secretB.username);assert.equal(savedB.baseUrl,originB+'/');assert.notEqual(savedB.connectionId,yes.connectionId);
  const secondRequestsBefore=fs.readFileSync(path.join(out,'isolated-simulator-b.log'),'utf8');
  const oldRequestsBefore=fs.readFileSync(path.join(out,'isolated-simulator.log'),'utf8');
  const stale=await fetch(url+'/api/v1/office-query/projects/schema?connectionId='+yes.connectionId);assert.equal(stale.status,409);assert.equal((await stale.json()).error,'OFFICE_SOURCE_CHANGED');
  assert.equal(fs.readFileSync(path.join(out,'isolated-simulator.log'),'utf8'),oldRequestsBefore);
  assert.equal(fs.readFileSync(path.join(out,'isolated-simulator-b.log'),'utf8'),secondRequestsBefore);
  const next=await fetch(url+'/api/v1/office-query/projects/schema?connectionId='+savedB.connectionId);assert.equal(next.status,200);
  assert.equal(fs.readFileSync(path.join(out,'isolated-simulator.log'),'utf8'),oldRequestsBefore);
  assert.notEqual(fs.readFileSync(path.join(out,'isolated-simulator-b.log'),'utf8'),secondRequestsBefore);
  assert.equal(await pwd.inputValue(),'');await shot('06-source-b-saved-without-leak');
  assert(!fs.readFileSync(configPath).includes(Buffer.from(secretB.password))&&!fs.readFileSync(configPath).includes(Buffer.from(secret.password)));
  r.cases.push({sourceA:yes.connectionId,sourceB:savedB.connectionId,isolatedIdentities:true,oldReadInFlightDuringEdit:true,oldReadCompletedBeforeSerialSave:true,oldReadStatus:readOld.status,credentialReentryRequired:true,staleRejectedWithoutAnyUpstream:409,newReadOnlyOnB:next.status,workspaceRevision:prior.revision});
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack?.replace(/\+ '[A-Za-z0-9_-]{20,}'/g,'+ [synthetic value omitted]');process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(alternate&&alternate.exitCode===null&&alternate.signalCode===null){const ended=once(alternate,'exit');alternate.kill('SIGTERM');await ended;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
