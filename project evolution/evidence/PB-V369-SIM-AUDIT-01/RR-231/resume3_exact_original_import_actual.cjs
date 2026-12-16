'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-231');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr231-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const original=path.join(lab,'downloads/Resume3-Office-Live.zip');
  assert.equal(fs.statSync(original).size,662600);
  const checksum=sha(fs.readFileSync(original));assert.equal(checksum,'ac97feef45d06394d1e6b3d08890a5d505fe23333e69c2ed486ce20492b98da1');
  const portable=parseZip(original), sourceProject=portable.project.project;
  assert.equal(portable.project.appVersion,361);assert.equal(portable.project.kind,'NSP-Project-Backup');
  const oldPF=sourceProject.data.portfolios.find(p=>p.nspDataProfiles?.length), [profile]=oldPF.nspDataProfiles;
  const oldControl=oldPF.nspDataControls.find(c=>c.sourceProfileId===profile.id);assert(oldControl);
  const shot=async label=>page.screenshot({path:path.join(out,label+'.png'),animations:'disabled'});
  await shot('01-before-genuine-resume3-import');
  const openZip=page.locator('.pb-content button').filter({hasText:/ورود پروژه ZIP/}).first();
  const choose=async()=>{const [picker]=await Promise.all([page.waitForEvent('filechooser'),openZip.click()]);await picker.setFiles(original);};
  const reply=(method,p)=>x=>x.request().method()===method&&new URL(x.url()).pathname===p;
  const [transport,committed]=await Promise.all([page.waitForResponse(reply('POST','/api/v1/transport/zip/import')),page.waitForResponse(reply('PUT','/api/v1/workspace')),choose()]);
  assert.equal(transport.status(),200);assert.equal(committed.status(),200);
  await go();await page.getByRole('cell',{name:sourceProject.name,exact:true}).waitFor();await shot('02-real-original-v361-import');
  const saved=await json('/api/v1/workspace'), m=JSON.parse(saved.payload), originalQueries=JSON.parse(initial.payload).globalQueries;
  const p=[m,...(m.projectWorkspaces||[]).map(x=>x.data)].find(x=>x.portfolios.some(p=>p.id===oldPF.id));assert(p);
  const pf=p.portfolios.find(x=>x.id===oldPF.id), ctl=pf.nspDataControls.find(c=>c.id===oldControl.id);
  const promoted=m.globalQueries.filter(q=>q.id===profile.id);r.proof={originalBytes:662600,sha256:checksum,archiveVersion:361,importHttp:transport.status(),workspaceWrite:committed.status(),revisionBefore:initial.revision,after:saved.revision,legacyEntries:oldPF.nspDataProfiles.length,globalMatches:promoted.length,exactProfileId:profile.id,exactProfileRevision:profile.revision,exactControlId:oldControl.id,controlBoundTo:ctl?.sourceProfileId??null,imagePayloadCount:Object.keys(portable.images).length};
  const authored=pf.pages.filter(page=>!page.nspRepeat);assert.deepEqual(authored.map(page=>page.id),oldPF.pages.map(page=>page.id));assert.equal(authored.length,4);
  const counts=authored.map(page=>page.visualObjects.length), exactCounts=oldPF.pages.map(page=>page.visualObjects.length);assert.deepEqual(counts,exactCounts);
  assert.deepEqual(pf.nspDataControls.map(x=>x.id),oldPF.nspDataControls.map(x=>x.id));assert.equal(pf.nspDataControls.length,2);
  assert.equal(ctl.dataMode,'live');assert.equal(ctl.sourceKind,'query');
  const assets=fs.readdirSync(path.join(data,'assets'),{recursive:true}).filter(n=>/[0-9a-f]{64}\.(png|jpg|jpeg)$/i.test(n));const dbImageHashes=assets.map(n=>sha(fs.readFileSync(path.join(data,'assets',n))));
  for(const [name,hash] of Object.entries(portable.images))assert(dbImageHashes.includes(hash),'import preserves original bytes: '+name);
  Object.assign(r.proof,{actualAuthoredPageIds:authored.map(page=>page.id),actualPageObjectCounts:counts,exactDataControlIds:pf.nspDataControls.map(x=>x.id),rawMediaChecksums:portable.images,fallbackUsed:false});
  assert.equal(promoted.length,1);assert.deepEqual(promoted[0],profile);assert.equal(ctl.sourceProfileId,profile.id);
  assert.equal((pf.nspDataProfiles||[]).length,0);assert.deepEqual(m.globalQueries.filter(q=>q.id!==profile.id),originalQueries);
  const dbReceipt=new DatabaseSync(file,{readOnly:true});const stored=dbReceipt.prepare('SELECT Revision, Payload FROM PB_Workspace').get();assert.equal(stored.Revision,saved.revision);const sql=JSON.parse(stored.Payload);assert.deepEqual(sql.globalQueries,m.globalQueries);const sqlPF=[sql,...(sql.projectWorkspaces||[]).map(x=>x.data)].flatMap(x=>x.portfolios).find(x=>x.id===oldPF.id);assert.equal((sqlPF.nspDataProfiles||[]).length,0);assert.equal(sqlPF.nspDataControls.find(x=>x.id===oldControl.id).sourceProfileId,profile.id);r.proof.sqlRawPayloadSha256=sha(stored.Payload);r.proof.apiHydratedPayloadSha256=sha(saved.payload);assert.equal(dbReceipt.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(dbReceipt.prepare('PRAGMA foreign_key_check').all(),[]);dbReceipt.close();
  const side=page.locator('.pb-sidebar'),group=side.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await side.locator('[role=menuitem]').filter({hasText:/^Data Query Builder$/}).click();
  await page.getByRole('heading',{name:'کوئری‌های رزومه',exact:true}).waitFor();const queryRow=page.locator('.pb-content tr[data-row-key="'+profile.id+'"]');await queryRow.waitFor();
  assert((await queryRow.textContent()).includes(profile.name));await shot('03-migrated-original-query-visible-in-shared-registry');
  await page.reload({waitUntil:'domcontentloaded'});await queryRow.waitFor();
  const refreshed=await json('/api/v1/workspace');assert.equal(refreshed.revision,saved.revision);assert.deepEqual(JSON.parse(refreshed.payload).globalQueries,m.globalQueries);await shot('04-reload-same-query-and-no-duplicate');
  r.proof.reloadRegistryIdentical=true;r.proof.exactDefinitionPreserved=true;r.proof.priorRegistryPreserved=true;r.proof.foreignKeysClean=true;
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=e.stack.slice(0,1200);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
