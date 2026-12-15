'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-114');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr114-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const openProjects=async()=>{await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();};
  await openProjects();
  const inputs=['پروژه آزمایشی مشهد ۱۲۳','مشروع عربي ٤٥٦','English Hotel QA 789','هتل NSP ۱۲3 - العربية ٤5','نمونهٔ برچسب طولانی برای آزمون نمایش متن فارسی و English Arabic العربية ۱۲۳ ٤٥٦'];
  const sightings=[];
  for(const [i,name] of inputs.entries()){
   await page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
   const modal=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const text=modal.getByRole('textbox');
   await text.fill(name);assert.equal(await text.inputValue(),name);
   await text.press('Tab');const focus=await page.evaluate(()=>document.querySelector('#portfolio-root').shadowRoot.activeElement?.textContent?.trim());
   assert(focus&&focus!==name);await page.screenshot({path:path.join(out,'locale-input-'+(i+1)+'.png')});
   const [res]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),modal.getByRole('button',{name:'تأیید',exact:true}).click()]);
   assert.equal(res.status(),200);
   const cell=page.getByRole('cell',{name,exact:true});await cell.waitFor();assert.equal((await cell.textContent()).trim(),name);
   const alignment=await cell.evaluate(el=>({direction:getComputedStyle(el).direction,textAlign:getComputedStyle(el).textAlign,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth}));assert.equal(alignment.direction,'rtl');assert(alignment.scrollWidth<=alignment.clientWidth+1);
   sightings.push({name,focus,alignment,write:res.status()});
  }
  await page.screenshot({path:path.join(out,'locale-all-table.png')});
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).waitFor();if(await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).isVisible())await openProjects();
  for(const name of inputs)await page.getByRole('cell',{name,exact:true}).waitFor();
  const search=page.getByPlaceholder('جست‌وجوی پروژه',{exact:true});await search.fill('العربية ٤5');
  await page.getByRole('cell',{name:inputs[3],exact:true}).waitFor();assert.equal(await page.getByRole('cell',{name:inputs[0],exact:true}).count(),0);
  await page.screenshot({path:path.join(out,'locale-mixed-filter.png')});
  const final=await json('/api/v1/workspace');assert(final.revision>initial.revision);
  const names=(await json('/api/v1/projects')).map(x=>x.name??x.title);
  assert(inputs.every(n=>names.includes(n)));
  r.cases.push({mode,sightings,exactAfterReload:true,exactInProjectApi:true,revision:final.revision,errors});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
