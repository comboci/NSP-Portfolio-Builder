'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-122');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr122-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const openProjects=async()=>{await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();};
  await openProjects();
  const duplicates=projects.filter(x=>x.name==='پروژهٔ نمونهٔ شیراز');assert.equal(duplicates.length,2);const target=duplicates[0];assert(/^[0-9a-f-]+$/i.test(target.id));
  const row=page.locator('.pb-content tr[data-row-key="'+target.id+'"]');
  const rename=row.locator('button').filter({hasText:/^نام$/});
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const input=dialog.getByRole('textbox');
  const requests=[];page.on('response',re=>{if(new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT')requests.push(re.status());});
  const fresh='RR122 نام اصلاح‌شده';
  for(const [mode,value] of [['whitespace','   '],['cancel','RR122 should not persist'],['rename',fresh]]){
   await rename.click();await dialog.waitFor();await dialog.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});
   assert.equal(await input.inputValue(),target.name);await input.fill(value);
   if(mode==='rename'){
    const [reply]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);assert.equal(reply.status(),200);
   }else{
    await dialog.getByRole('button',{name:mode==='cancel'?'انصراف':'تأیید',exact:true}).click();
   }
   await dialog.waitFor({state:'hidden'});
   const ws=await json('/api/v1/workspace');if(mode!=='rename'){assert.deepEqual([ws.revision,ws.payload],[initial.revision,initial.payload]);assert.deepEqual(requests,[]);}
   await page.screenshot({path:path.join(out,'project-rename-'+mode+'.png')});
  }
  const final=await json('/api/v1/workspace');assert.equal(final.revision,initial.revision+1);assert.deepEqual(requests,[200]);
  const actual=(await json('/api/v1/projects')).map(x=>[x.id,x.name]).sort();const exp=projects.map(x=>[x.id,x.id===target.id?fresh:x.name]).sort();assert.deepEqual(actual,exp);
  await page.reload({waitUntil:'domcontentloaded'});const dashboard=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});await page.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).waitFor();if(await dashboard.isVisible())await openProjects();
  await row.getByRole('cell',{name:fresh,exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:target.name,exact:true}).count(),1);
  const verifyDb=new DatabaseSync(file,{readOnly:true});const actualNative=verifyDb.prepare('SELECT Id,Name FROM PB_Project ORDER BY Id').all().map(x=>[x.Id,x.Name]).sort();verifyDb.close();assert.deepEqual(actualNative,exp);
  await page.screenshot({path:path.join(out,'project-rename-after-reload.png')});
  assert.deepEqual(errors,[]);r.cases.push({targetId:target.id,expected:exp,actual,actualNative,writes:requests,cancelAndWhitespaceUnchanged:true,visibleAfterReload:true});await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
