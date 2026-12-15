'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-121');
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
 for(const mode of ['empty']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr121-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),1);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],2);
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
  await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
  const cases=[],writes=[];page.on('response',re=>{if(new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT')writes.push(re.status());});
  const add=page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first();const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const input=dialog.getByRole('textbox');
  const persian='پروژهٔ نمونهٔ شیراز';
  for(const [i,value] of [null,persian,persian].entries()){
   await add.click();await dialog.waitFor();await dialog.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});
   const proposal=await input.inputValue();assert.equal(proposal,i===0?'پروژه 1':'پروژه 2');
   if(value)await input.fill(value);
   if(i===0)await page.screenshot({path:path.join(out,'default-suggestion.png')});
   const [reply]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);
   assert.equal(reply.status(),200);await dialog.waitFor({state:'hidden'});
   const names=await json('/api/v1/projects');assert.equal(names.length,i+1);assert.equal(new Set(names.map(x=>x.id)).size,i+1);
   const current=value??proposal;const matching=names.filter(x=>x.name===current);assert.equal(matching.length,i===2?2:1);
   const visible=page.getByRole('cell',{name:current,exact:true});for(let k=0;k<matching.length;k++)await visible.nth(k).waitFor();
   cases.push({proposal,current,count:names.length,matchingIds:matching.map(x=>x.id),http:reply.status()});
   await page.screenshot({path:path.join(out,'project-creation-'+(i+1)+'.png')});
  }
  const final=await json('/api/v1/workspace');const initialJson=JSON.parse(initial.payload),finalJson=JSON.parse(final.payload);
  assert.equal(final.revision,initial.revision+3);assert.deepEqual(writes,[200,200,200]);assert.deepEqual(errors,[]);
  const expectedIds=(await json('/api/v1/projects')).map(x=>x.id).sort();
  const audit=new DatabaseSync(file,{readOnly:true});const nativeIds=audit.prepare('SELECT Id FROM PB_Project ORDER BY Id').all().map(x=>x.Id).sort();
  assert.deepEqual(nativeIds,expectedIds);assert.equal(audit.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(audit.prepare('PRAGMA foreign_key_check').all(),[]);audit.close();
  for(const key of ['globalImageLibrary','styleLibrary','templateCategories','globalQueries','globalTemplates'])assert.deepEqual(finalJson[key]??[],initialJson[key]??[],key);
  r.cases.push({cases,initialRevision:initial.revision,finalRevision:final.revision,writes,expectedIds,sqliteMatches:true,globalCatalogUnchanged:true});
  await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
