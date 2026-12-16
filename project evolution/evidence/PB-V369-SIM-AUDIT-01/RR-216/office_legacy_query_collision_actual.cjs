'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-216');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let exported,sourceInfo;let browser,server,page;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr216-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block',acceptDownloads:true});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];r.network=network;r.browserErrors=errors;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  const parseZip=file=>{
   const cmd=spawnSync('python3',['-c',"import sys,zipfile,json,hashlib; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; n=z.namelist(); p=next(x for x in n if x.lower().endswith('.json') and not x.startswith('Image/')); j=json.loads(z.read(p)); print(json.dumps({'entries':n,'project':j,'images':{x:hashlib.sha256(z.read(x)).hexdigest() for x in n if x.startswith('Image/') and not x.endswith('/') }},ensure_ascii=False))",file],{encoding:'utf8',timeout:8000,maxBuffer:8*1024*1024});
   assert.equal(cmd.status,0,String(cmd.error||cmd.stderr));return JSON.parse(cmd.stdout);
  };
  const go=async()=>{
   const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();
  };
  await go();
  const fixture=path.join(__dirname,'rr216_collision_fixture.py');
  const make=spawnSync('python3',[fixture,out],{encoding:'utf8'});assert.equal(make.status,0,make.stderr);const oracle=JSON.parse(make.stdout);
  const shot=async label=>page.screenshot({path:path.join(out,label+'.png'),animations:'disabled'});
  const openZip=page.locator('.pb-content button').filter({hasText:/ورود پروژه ZIP/}).first();
  const request=(method,p)=>x=>x.request().method()===method&&new URL(x.url()).pathname===p;
  for(const [i,x] of oracle.entries()){
   await go();const choose=async()=>{const [picker]=await Promise.all([page.waitForEvent('filechooser'),openZip.click()]);await picker.setFiles(x.zip);};
   const [transport,committed]=await Promise.all([page.waitForResponse(request('POST','/api/v1/transport/zip/import')),page.waitForResponse(request('PUT','/api/v1/workspace')),choose()]);
   assert.equal(transport.status(),200);assert.equal(committed.status(),200);await go();await page.getByRole('cell',{name:x.name,exact:true}).waitFor();await shot('0'+(i+1)+'-actual-synthetic-import');
  }
  const saved=await json('/api/v1/workspace'), w=JSON.parse(saved.payload), registry=w.globalQueries, all=[w,...w.projectWorkspaces.map(x=>x.data)].flatMap(m=>m.portfolios);
  const receipt=[];
  for(const [i,x] of oracle.entries()){
   const p=all.find(p=>p.id===x.portfolioId);assert(p);const current=p.nspDataControls.find(y=>y.id===x.controlId);assert(current);
   const storedId=i===0?x.originalId:'query-migrated-'+x.originalId.length+'-'+x.originalId+'-1';
   const entry=registry.find(q=>q.id===storedId);assert(entry);assert.equal(entry.revision,x.revision);assert.deepEqual(entry.filter,x.filter);
   assert.equal(current.sourceProfileId,storedId);assert.equal((p.nspDataProfiles||[]).length,0);
   if(i===1){assert.equal(current.snapshot.source.profileId,x.originalId);assert.equal(current.snapshot.source.revision,x.cacheRevision);}
   receipt.push({expectedOriginalId:x.originalId,retainedOrAlias:storedId,revision:entry.revision,bound:current.sourceProfileId,historicalCacheSource:current.snapshot?.source||null});
  }
  assert.deepEqual(registry.filter(x=>!receipt.some(y=>y.retainedOrAlias===x.id)),JSON.parse(initial.payload).globalQueries);
  const sd=new DatabaseSync(file,{readOnly:true});const stored=sd.prepare('SELECT Revision,Payload FROM PB_Workspace').get();assert.equal(stored.Revision,saved.revision);assert.deepEqual(JSON.parse(stored.Payload).globalQueries,registry);assert.equal(sd.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(sd.prepare('PRAGMA foreign_key_check').all(),[]);sd.close();
  const side=page.locator('.pb-sidebar'),group=side.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await side.locator('[role=menuitem]').filter({hasText:/^Data Query Builder$/}).click();
  await page.getByRole('heading',{name:'کوئری‌های رزومه',exact:true}).waitFor();for(const x of receipt)await page.locator('.pb-content tr[data-row-key="'+x.retainedOrAlias+'"]').waitFor();await shot('03-both-independent-migrated-definitions');
  r.proof={receipt,sqliteRevision:saved.revision,separateHistoricalCache:true};
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=e.stack.slice(0,1200);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
