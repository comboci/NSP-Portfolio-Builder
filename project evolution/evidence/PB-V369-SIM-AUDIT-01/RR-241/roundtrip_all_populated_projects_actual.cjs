'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-241'),seed=fs.realpathSync(process.argv[2]);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),sha=b=>createHash('sha256').update(b).digest('hex');
const r={status:'FAIL',cases:[],http:[],nameCollisions:[]};let browser,page,server;fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(p){for(let i=0;i<100;i++){try{const x=await fetch(url+p);if(x.ok)return x.json();}catch{}await wait(100);}throw Error('isolated service not ready '+p);}
const method=(verb,end)=>x=>x.request().method()===verb&&new URL(x.url()).pathname===end;
function parse(file){
 const z=spawnSync('python3',['-c',"import sys,zipfile,json,hashlib; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; names=z.namelist(); m=next(n for n in names if n.endswith('.json') and not n.startswith('Image/')); obj=json.loads(z.read(m)); out={n:hashlib.sha256(z.read(n)).hexdigest() for n in names if n.startswith('Image/') and not n.endswith('/')}; print(json.dumps({'model':obj,'media':out},ensure_ascii=False))",file],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024});assert.equal(z.status,0,String(z.error||z.stderr));return JSON.parse(z.stdout);
}
function normal(x){
 const o=x.model.project.data, context=new Map(); 
 for(const p of o.portfolios)for(const c of p.nspDataControls||[])context.set(c.id,[c.type,c.name]);
 const props=['type','nspBase','name','text','x','y','w','h','rotation','fontSize','fontFamily','visible','locked','background','color','imageEdit'];
 return {project:x.model.project.name,portfolios:o.portfolios.map(p=>({name:p.name,pages:p.pages.map(q=>({title:q.title,region:q.pageStyleOverrides,visual:(q.visualObjects||[]).map(v=>[...props.map(k=>v[k]??null),context.get(v.hotelContextId)||null,v.nspBinding?.kind||null,v.nspOptions?.contextRecordIds||null])})),
 controls:(p.nspDataControls||[]).map(c=>[c.type,c.name,c.sourceKind,c.dataMode,c.sourceProfileName,(c.snapshot?.records||[]).map(z=>[z.projectId,z.hotelName,z.stars,z.implementedSystems])])})),hashes:Object.values(x.media).sort()};
}
(async()=>{try{
 const initialSeedHash=sha(fs.readFileSync(seed)); const src=path.dirname(path.dirname(seed));const batch=[];
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['source','new-target']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr241-'+mode+'-')), db=path.join(data,'database/Portfolio.db');
  const env={...process.env,Portfolio__DataRoot:data}; 
  if(mode==='source'){
   fs.mkdirSync(path.join(data,'database'));const from=new DatabaseSync(seed,{readOnly:true});from.prepare('VACUUM INTO ?').run(db);from.close();
   const to=new DatabaseSync(db);assert.equal(to.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');to.close();fs.cpSync(path.join(src,'assets'),path.join(data,'assets'),{recursive:true});
  }else{
   const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,cwd:path.join(repo,'server'),encoding:'utf8',timeout:30000});assert.equal(init.status,0,String(init.stderr||init.error));
  }
  const std=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,cwd:path.join(repo,'server'),stdio:['ignore',std,std]});fs.closeSync(std);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');const initial=await json('/api/v1/projects');
  if(mode==='source') assert(initial.length>=3);else assert.deepEqual(initial,[]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1800,height:1100},acceptDownloads:true,serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(45000);
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
  const sidebar=page.locator('.pb-sidebar'),group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const panel=page.locator('.pb-content');await panel.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
  const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  async function download(id,name){
   const row=panel.locator('tr[data-row-key='+JSON.stringify(id)+']'),button=row.getByRole('button',{name:'Export ZIP',exact:true}).first();
   const [download]=await Promise.all([page.waitForEvent('download'),button.click({noWaitAfter:true})]);
   const file=path.join(out,name+'.zip');await download.saveAs(file);assert.equal(await download.failure(),null);return file;
  }
  if(mode==='source'){
   for(const [i,project] of initial.entries()){
    const file=await download(project.id,'source-project-'+(i+1)), data=parse(file);
    assert.equal(data.model.kind,'NSP-Project-Backup');assert.equal(data.model.project.name,project.name);
    batch.push({i,originId:project.id,name:project.name,file,normalized:normal(data),archiveSha:sha(fs.readFileSync(file))});
    await shot('01-source-project-'+(i+1)+'-exported');
   }
   assert(batch.some(x=>x.normalized.hashes.length>0));
   assert.equal(sha(fs.readFileSync(seed)),initialSeedHash);
  }else{
   // The first real browser bootstrap may create one built-in default project in
   // an initialized empty file. Keep it as an untouched and named isolation sentinel.
   await page.getByText(/SQLite:\s*saved/).filter({visible:true}).first().waitFor();
   const sentinels=await json('/api/v1/projects');
   assert(sentinels.length<=1);assert(sentinels.every(x=>!batch.some(b=>b.name===x.name)));
   r.freshBrowserCreatedDefaults=sentinels.map(x=>[x.id,x.name]);const imported=[];
   for(const c of batch){
    const suffix=String(c.i+1),port=panel.locator('button').filter({hasText:/ورود پروژه ZIP/}).filter({visible:true}).first();
    let chooser;
    try{[chooser]=await Promise.all([page.waitForEvent('filechooser',{timeout:3500}),port.click({noWaitAfter:true})]);}
    catch{[chooser]=await Promise.all([page.waitForEvent('filechooser'),port.press('Enter')]);}
    const importedHttp=page.waitForResponse(method('POST','/api/v1/transport/zip/import')), committedHttp=imported.some(([,name])=>name===c.name)?Promise.resolve():page.waitForResponse(method('PUT','/api/v1/workspace'));
    if(imported.some(([,name])=>name===c.name)){
     committedHttp.catch(()=>{});
     await chooser.setFiles(c.file);
     const modal=page.getByRole('dialog',{name:'ورود ZIP تأیید نشد',exact:true});
     await modal.waitFor();
     const prompt=await modal.innerText();
     assert(prompt.includes('نام پروژه یکسان ولی شناسه متفاوت است')&&prompt.includes('جایگزین نشد'));
     await shot('02-target-project-'+suffix+'-duplicate-rejected');
     await modal.getByRole('button',{name:'تأیید',exact:true}).click();
     const result=await importedHttp;assert.equal(result.status(),200);
     const current=await json('/api/v1/projects');assert.equal(current.length,imported.length+sentinels.length);assert.deepEqual(current.filter(x=>x.name===c.name).map(x=>x.id),imported.filter(([,name])=>name===c.name).map(([id])=>id));
     r.nameCollisions.push({sourceId:c.originId,project:c.name,http:result.status(),prompt,existingId:current.find(x=>x.name===c.name).id,ignoredToPreserveExisting:true});
     
     continue;
    }
    await chooser.setFiles(c.file);
    const [read,put]=await Promise.all([importedHttp,committedHttp]);assert.equal(read.status(),200);assert.equal(put.status(),200);
    const current=await json('/api/v1/projects');assert.equal(current.length,imported.length+1+sentinels.length);const withoutPosition=({position,...x})=>x;assert.deepEqual(current.filter(x=>sentinels.some(s=>s.id===x.id)).map(withoutPosition),sentinels.map(withoutPosition));
    const found=current.find(x=>x.name===c.name);assert(found);imported.push([found.id,found.name]);
    r.http.push({project:c.name,import:read.status(),write:put.status(),source:c.originId,target:found.id});
    await panel.getByRole('cell',{name:c.name,exact:true}).waitFor();await shot('02-target-project-'+suffix+'-imported');
    const exported=await download(found.id,'target-reexport-'+suffix),dest=parse(exported);
    assert.deepEqual(normal(dest),c.normalized,'exact logical document and media after supported ID remap: '+c.name);
    await shot('03-target-project-'+suffix+'-reexported');
    r.cases.push({name:c.name,originProjectId:c.originId,newProjectId:found.id,originalZipSha256:c.archiveSha,reexportZipSha256:sha(fs.readFileSync(exported)),exactRoleMediaSha256:c.normalized.hashes,logicalEquality:true});
   }
   await page.reload({waitUntil:'domcontentloaded'});await panel.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
   for(const [,name] of imported)await panel.getByRole('cell',{name,exact:true}).waitFor();
   const dataDb=new DatabaseSync(db,{readOnly:true});assert.equal(dataDb.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(dataDb.prepare('PRAGMA foreign_key_check').all(),[]);dataDb.close();
   await shot('04-all-imported-projects-retained-after-reload');
  }
  await ctx.close();page=null;await stop();
 }
 assert.equal(r.cases.length+r.nameCollisions.length,batch.length);assert.equal(sha(fs.readFileSync(seed)),initialSeedHash);r.status=r.nameCollisions.length?'FAIL':'PASS';if(r.nameCollisions.length)process.exitCode=1;
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
