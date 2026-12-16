'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-186');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr186-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const add=page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first();
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true}),input=dialog.getByRole('textbox');
  const originalIds=projects.map(x=>x.id).sort();
  const actual=[];
  await page.route('**/api/v1/workspace',async route=>{
   const req=route.request();
   if(req.method()!=='PUT'){await route.continue();return;}
   let resp;
   if(actual.length===0){
    const envelope=req.postDataJSON();envelope.payload=JSON.stringify({...JSON.parse(envelope.payload),projectRegistryEmpty:'not-a-boolean'});
    resp=await route.fetch({postData:envelope,maxRetries:0});
   }else resp=await route.fetch({maxRetries:0});
   actual.push({status:resp.status(),body:await resp.json()});
   await route.fulfill({response:resp});
  });
  const say=async(value,i)=>{
   await add.click();await dialog.waitFor();
   await dialog.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});
   await input.fill(value);
   await page.screenshot({path:path.join(out,i+'-real-create-project-form.png'),animations:'disabled'});
   const [rsp]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);
   await dialog.waitFor({state:'hidden'});return rsp.status();
  };
  const invalid='RR186 rejected ordinary validation case',valid='RR186 legitimate next project';
  assert.equal(await say(invalid,'01'),400);assert.equal(actual[0].body.error,'INVALID_WORKSPACE');
  const rejected=await json('/api/v1/workspace');assert.deepEqual([rejected.revision,rejected.payload],[initial.revision,initial.payload]);
  assert.deepEqual((await json('/api/v1/projects')).map(x=>x.id).sort(),originalIds);
  assert.equal(await page.getByRole('cell',{name:invalid,exact:true}).count(),0);
  const messages=page.getByText(/عملیات ثبت نشد|INVALID_WORKSPACE|Invalid project registry flag/).filter({visible:true});
  await messages.first().waitFor();
  await page.screenshot({path:path.join(out,'02-real-definitive-rejection-and-rollback.png'),animations:'disabled'});
  assert.equal(await say(valid,'03'),200);await page.getByRole('cell',{name:valid,exact:true}).waitFor();
  const after=await json('/api/v1/workspace');assert.equal(after.revision,initial.revision+1);
  const list=await json('/api/v1/projects');assert.equal(list.length,originalIds.length+1);assert.equal(list.filter(x=>x.name===valid).length,1);
  const db2=new DatabaseSync(file,{readOnly:true});const dbNames=db2.prepare('SELECT Name FROM PB_Project ORDER BY Id').all().map(x=>x.Name);
  assert(dbNames.includes(valid)&&!dbNames.includes(invalid));assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  await page.screenshot({path:path.join(out,'04-real-next-valid-saved.png'),animations:'disabled'});
  r.cases.push({actual,base:initial.revision,rejectedRevision:rejected.revision,acceptedRevision:after.revision,rollbackConfirmed:true,noUnexpectedBrowserErrors:errors.filter(m=>!/Failed to load resource.*400/.test(m))});
  assert.deepEqual(r.cases[0].noUnexpectedBrowserErrors,[]);await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
