'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),out=path.join(lab,'output/RR-361',process.argv[2]),dll=fs.realpathSync(process.argv[3]),repo=path.join(lab,'repo');
assert(dll.startsWith(path.join(lab,'references')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const url='http://127.0.0.1:'+process.env.PB_APP_PORT;
const a={file:path.join(lab,'output/RR-241/source-project-2.zip'),id:'a17dd3a1-ec1e-4040-8a37-20c048182465',hash:'5750d343b3d7a1c95fc5a516fb146480a74f45d3324af5d019a0e145d8112f2a'};
const b={file:path.join(lab,'output/RR-241/source-project-3.zip'),id:'63f4eaf6-7b98-4581-b5ce-9a553a1dfb0c',hash:'c79a5e281e9499e65a5221a9a3ba4dec686e9bf153eb070b5962a97ea958576a'};
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const expected='پروژهٔ نمونهٔ شیراز',newName='RR361 Incoming distinct archive';
const check=o=>{const p=spawnSync('python3',['-c',"import zipfile,json,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(json.loads(z.read(next(n for n in z.namelist() if n.endswith('.json'))))['project']))",o.file],{encoding:'utf8'});assert.equal(p.status,0,p.stderr);const v=JSON.parse(p.stdout);assert.equal(v.workspaceId,o.id);assert.equal(v.name,expected);assert.equal(sha(o.file),o.hash);return v;};
check(a);check(b);
const r={status:'FAIL',steps:[],originalArchiveDigests:[a.hash,b.hash],responses:[]};
const wait=ms=>new Promise(r=>setTimeout(r,ms));let browser,page,server;
const verb=(m,p)=>x=>x.request().method()===m&&new URL(x.url()).pathname===p;
async function get(p){for(let i=0;i<90;i++){try{const res=await fetch(url+p);if(res.ok)return res.json();}catch{} await wait(100);}throw Error('No HTTP '+p);}
async function state(){const w=await get('/api/v1/workspace');return {revision:w.revision,p:JSON.parse(w.payload)};}
const project=(p,id)=>id===p.activeWorkspaceId?{id,name:p.activeWorkspaceName,data:Object.fromEntries(Object.entries(p).filter(([k])=>!['projectWorkspaces','activeWorkspaceId','activeWorkspaceName','projectRegistryEmpty'].includes(k)))}:p.projectWorkspaces.find(x=>x.id===id);
(async()=>{try{
 const root=fs.mkdtempSync(path.join(lab,'data','rr361-restore-')), db=path.join(root,'database/Portfolio.db');
 const env={...process.env,Portfolio__DataRoot:root};
 const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,cwd:path.join(repo,'server'),encoding:'utf8',timeout:30000});assert.equal(init.status,0,init.stderr);
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{env,cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 const health=await get('/api/health');assert.equal(health.databaseProvider,'SQLite');r.appVersion=health.version;
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:980},acceptDownloads:true});page=await ctx.newPage();page.setDefaultTimeout(14000);
 page.on('response',x=>{if(verb('POST','/api/v1/transport/zip/import')(x)||verb('PUT','/api/v1/workspace')(x))r.responses.push([x.request().method(),new URL(x.url()).pathname,x.status()]);});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});const sidebar=page.locator('.pb-sidebar'),group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
 if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
 const panel=page.locator('.pb-content'),heading=panel.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});await heading.waitFor();await page.getByText(/SQLite:\s*saved/).filter({visible:true}).first().waitFor();
 const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
 async function choose(file){
   const trigger=panel.locator('button').filter({hasText:/ورود پروژه ZIP/}).filter({visible:true}).first();
   let ch; try{[ch]=await Promise.all([page.waitForEvent('filechooser',{timeout:3500}),trigger.click({noWaitAfter:true})]);}
   catch{[ch]=await Promise.all([page.waitForEvent('filechooser'),trigger.press('Enter')]);}
   const access=page.waitForResponse(verb('POST','/api/v1/transport/zip/import'));await ch.setFiles(file);assert.equal((await access).status(),200);
 }
 await choose(a.file);
 const rowA=panel.locator('tr[data-row-key="'+a.id+'"]');await rowA.getByText(expected,{exact:true}).waitFor();assert(r.responses.some(x=>x[0]==='PUT'&&x[2]===200));
 await shot('01-archive-A-original-identity-visible');
 const prior=await state(), initialRows=await get('/api/v1/projects'), original=project(prior.p,a.id);assert(original);
 const originalInputDigest=sha(a.file), secondInputDigest=sha(b.file);
 const drop=new Set(['activeWorkspaceId','activeWorkspaceName','activeWorkspaceCreator','activeWorkspaceCreatedAt','projectRegistryEmpty','projectWorkspaces','globalTemplates','globalImageLibrary','templates','styleLibrary','globalImageAlbums','templateCategories','globalQueries']);
 const diskBefore=new DatabaseSync(db,{readOnly:true}); const wb=JSON.parse(diskBefore.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);diskBefore.close();
 assert.equal(wb.activeWorkspaceId,a.id);
 const priorCanonical=Object.fromEntries(Object.entries(wb).filter(([key])=>!drop.has(key)));
 const beforePut=()=>r.responses.filter(x=>x[0]==='PUT').length;const count=beforePut();
 const rename=page.getByRole('dialog',{name:'در حال ورود پروژه ZIP',exact:true}).filter({hasText:/نام تازه فقط برای فایل ورودی/});
 await choose(b.file);
 if(process.argv[2].includes('baseline')){
  const error=page.getByRole('dialog',{name:'ورود ZIP تأیید نشد',exact:true});await error.waitFor();assert.match(await error.innerText(),/نام پروژه یکسان ولی شناسه متفاوت است/);
  await shot('02-same-display-name-distinct-id-rejected-by-baseline');await error.getByRole('button',{name:'تأیید',exact:true}).click();
  assert.deepEqual(await state(),prior);assert.equal(beforePut(),count);r.steps.push('Baseline ordinary same-name distinct-ID import rejected without a write');
 }else{
  await rename.waitFor();assert.match(await rename.innerText(),/پروژهٔ موجود بدون تغییر می‌ماند/);
  await shot('02-explicit-new-name-choice-before-change');
  const input=rename.getByRole('textbox'),accept=rename.getByRole('button',{name:'ورود با نام جدید',exact:true});
  await input.fill(' '+expected+' ');await accept.click();await rename.getByText(/این نام قبلاً استفاده شده است/).waitFor();
  await shot('03-normalized-existing-name-rejected-without-write');
  assert.deepEqual(await state(),prior);assert.equal(beforePut(),count);
  await rename.getByRole('button',{name:'انصراف ورود ZIP',exact:true}).click();await rename.waitFor({state:'hidden'});
  await shot('04-cancel-preserves-archive-A-and-registry');
  assert.deepEqual(await state(),prior);assert.equal(beforePut(),count);
  await choose(b.file);await rename.waitFor();
  await rename.getByRole('textbox').fill(newName);await shot('05-explicit-new-name-entered-for-B');
  const [write]=await Promise.all([page.waitForResponse(verb('PUT','/api/v1/workspace')),rename.getByRole('button',{name:'ورود با نام جدید',exact:true}).click()]);assert.equal(write.status(),200);await rename.waitFor({state:'hidden'});
  const rowB=panel.locator('tr[data-row-key="'+b.id+'"]');await rowB.getByText(newName,{exact:true}).waitFor();
  const after=await state(), registry=await get('/api/v1/projects');assert.equal(after.revision,prior.revision+1);
  assert.equal(registry.length,initialRows.length+1);assert.equal(project(after.p,b.id).name,newName);assert.equal(project(after.p,a.id).name,expected);
  const keys=['title','portfolios','pages','imageLibrary','imageAlbums','customComponents'];
  const canonical=(p,id)=>keys.map(k=>project(p,id).data[k]);
  assert.deepEqual(canonical(after.p,a.id),canonical(prior.p,a.id));
  const db1=new DatabaseSync(db,{readOnly:true});try{
   const w=db1.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
   assert.equal(w.Revision,after.revision);assert.equal(project(JSON.parse(w.Payload),b.id).name,newName);
   assert.deepEqual(canonical(JSON.parse(w.Payload),a.id),canonical(prior.p,a.id));
   const priorDisk=JSON.parse(w.Payload).projectWorkspaces.find(entry=>entry.id===a.id);
   assert.deepEqual(priorDisk.data,priorCanonical);assert.equal(priorDisk.createdAt,wb.activeWorkspaceCreatedAt);assert.equal(priorDisk.createdBy,wb.activeWorkspaceCreator);
   r.exactOriginalCanonicalProjectAndMetadata=true;
   assert.equal(db1.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.deepEqual(db1.prepare('PRAGMA foreign_key_check').all(),[]);
  }finally{db1.close();}
  await shot('06-both-source-identities-retained-after-accepted-rename');
  await page.reload({waitUntil:'domcontentloaded'});await heading.waitFor();await rowA.getByText(expected,{exact:true}).waitFor();await rowB.getByText(newName,{exact:true}).waitFor();await shot('07-reload-retains-both-original-source-IDs');
  assert.deepEqual(await state(),after);
  // Same-ID baseline path remains a replacement confirmation, never a rename.
  await choose(a.file);const replace=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});
  await replace.getByText(/جایگزین شود/).waitFor();assert.equal(await rename.count(),0);
  await shot('08-same-source-ID-still-requires-replacement-consent');
  await replace.getByRole('button',{name:'انصراف',exact:true}).click();await replace.waitFor({state:'hidden'});assert.deepEqual(await state(),after);
  r.steps.push('Same name control rejected without write','Cancel preserved original state','Distinct incoming alias uses original source ID','Original owner content exact SQLite','Reload stable','Existing exact source ID still requires explicit replacement consent');
  r.beforeAfter=[prior.revision,after.revision];
 }
 assert.equal(sha(a.file),originalInputDigest);assert.equal(sha(b.file),secondInputDigest);
 r.status='OBSERVED';await ctx.close();page=null;
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1400)]);
 if(server&&server.exitCode===null&&server.signalCode===null){const p=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([p.then(()=>true),wait(1500).then(()=>false)]))server.kill('SIGKILL');}
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
