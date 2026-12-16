'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-375',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),mode=process.argv[5];
assert(['normal','normal-positive','recovery'].includes(mode));assert(dll.startsWith('/tmp/pb-v424-'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
const origin='http://127.0.0.1:'+process.env.PB_APP_PORT,hash=x=>crypto.createHash('sha256').update(x).digest('hex'),delay=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(o,{recursive:true});const r={status:'NOT_FINISHED',mode,assemblySha256:hash(fs.readFileSync(dll)),screenshots:[],network:[]};
const data=fs.mkdtempSync(path.join(lab,'data','rr375-detached-recovery-')),f=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(seed,'assets'),path.join(data,'assets'),{recursive:true});
const seedDb=path.join(seed,'database/Portfolio.db'),sourceHash=hash(fs.readFileSync(seedDb));const src=new DatabaseSync(seedDb,{readOnly:true});src.prepare('VACUUM INTO ?').run(f);src.close();
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
let page,b,app;
async function cap(label){const f=path.join(o,label+'.png');await page.screenshot({path:f,animations:'disabled',timeout:10000});r.screenshots.push({label,sha256:hash(fs.readFileSync(f))});persist();}
async function get(p){const r=await fetch(origin+p,{signal:AbortSignal.timeout(4500)});assert.equal(r.status,200);return r.json();}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;const e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),delay(2000).then(()=>false)])){app.kill('SIGKILL');await e;}}
const badName='RR375 historical missing archived style', goodName='RR375 historical valid legacy query', absent='rr375-missing-archived-style';
function read(){
 const d=new DatabaseSync(f,{readOnly:true});const x=d.prepare('SELECT Revision,Payload FROM PB_Workspace').get(),b=d.prepare('SELECT Id,Name,Payload,RawOnly,WorkspaceRevision FROM PB_Backup ORDER BY Id').all();
 assert.equal(d.prepare('PRAGMA quick_check').get().quick_check,'ok');d.close();return {rev:x.Revision,payload:x.Payload,sha:hash(x.Payload),b};
}
function stateDigest(){const x=read();return {revision:x.rev,workspaceSha256:x.sha,backups:x.b.map(z=>({id:z.Id,name:z.Name,rawOnly:z.RawOnly,rev:z.WorkspaceRevision,sha256:hash(z.Payload)}))};}
const raw='{"projectWorkspaces":"historical workspace interrupted during storage"}';
const archived=(missing)=>{
 const id='rr375-valid-historical-component';
 const item={id:'rr375-archive-object',type:'text',text:'Historical ordinary archived label',x:0,y:0,w:35,h:12,fontSize:12};
 if(missing)item.styleId=absent;
 return {id,name:'RR375 historical component',width:45,height:20,geRevision:2,objects:[],geCommonRevisions:[{revision:1,capturedAt:'2025-01-01T00:00:00.000Z',pin:{root:id,ownerId:id,definitions:[{id,name:'Historical component',width:45,height:20,geRevision:1,objects:[item]}]}}]};
};
function prepare(){
 const d=new DatabaseSync(f);assert.equal(d.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
 const w=d.prepare('SELECT Revision,Payload FROM PB_Workspace').get();const template=JSON.parse(w.Payload);
 const oldProfile=template.globalQueries.find(x=>x.name==='Profile 1');assert(oldProfile);
 const q=structuredClone(oldProfile);const closed=structuredClone(template);
 closed.activeWorkspaceName='RR375 ordinary restored workspace';const port=closed.portfolios.find(x=>x.id===closed.activePortfolioId);
 closed.globalQueries=closed.globalQueries.filter(x=>x.id!==q.id);port.nspDataProfiles=[q];closed.customComponents=[...closed.customComponents,archived(false)];
 const missing=structuredClone(template);missing.customComponents=[...missing.customComponents,archived(true)];
 const add=d.prepare('INSERT INTO PB_Backup(Name,WorkspaceRevision,Payload,CreatedBy,RawOnly) VALUES(?,?,?,?,0)');
 const a=add.run(badName,w.Revision,JSON.stringify(missing),'rr375-isolated-historical-fixture');
 const b=add.run(goodName,w.Revision,JSON.stringify(closed),'rr375-isolated-historical-fixture');
 if(mode==='recovery'){
  d.prepare('UPDATE PB_Page SET PagePayload=NULL,PageRevision=NULL').run();
  d.prepare('UPDATE PB_Workspace SET Payload=?').run(raw);
 }
 d.close();return {badId:Number(a.lastInsertRowid),goodId:Number(b.lastInsertRowid),legacyId:q.id,expectedTitle:closed.activeWorkspaceName};
}
async function settings(){
 const side=page.locator('.pb-sidebar'),action=side.getByText(/^(تنظیمات و داده‌ها|تنظیمات و پشتیبان‌گیری)$/).filter({visible:true}).first(),groups=side.locator('.ant-menu-submenu-title');
 for(let i=0;i<await groups.count()&&!await action.isVisible();i++)if(await groups.nth(i).getAttribute('aria-expanded')!=='true')await groups.nth(i).click();
 await action.click();return page.getByRole('button',{name:'بازیابی پشتیبان',exact:true});
}
async function supply(s,body){
 const modal=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await modal.waitFor();await modal.getByText(body).first().waitFor();await modal.getByRole('textbox').fill(s);await modal.getByRole('button',{name:'تأیید',exact:true}).click();
}
function errorText(){return page.getByText(/استایل وابسته به بازبینی بایگانی‌شده در پشتیبان موجود نیست/).filter({visible:true}).last();}
(async()=>{try{
 const prepared=prepare();r.fixture=prepared;r.before=stateDigest();
 const fd=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',fd,fd]});fs.closeSync(fd);
 let h;for(let i=0;i<150;i++){try{h=await get('/api/health');break;}catch{}await delay(100);}assert(h);assert.equal(h.version,'424.0.0');assert.equal(h.databaseProvider,'SQLite');
 const stack=await get('/api/v1/backups');assert(stack.some(x=>x.id===prepared.badId));assert(stack.some(x=>x.id===prepared.goodId));
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1440,height:1100},serviceWorkers:'block',acceptDownloads:true});page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('response',x=>{const route=new URL(x.url()).pathname,method=x.request().method();if((route==='/api/v1/workspace'&&method==='PUT')||(route==='/api/v1/backups'&&method==='POST')){const wire=x.request().postDataJSON();r.network.push({route,method,status:x.status(),expectedRevision:wire.expectedRevision,rawOnly:wire.rawOnly??null});}});
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 if(mode==='normal'){
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();const restore=await settings();
  await restore.click();const ix=stack.findIndex(x=>x.id===prepared.badId);assert(ix>=0);await supply(String(ix+1),/RR375 historical missing archived style/);await supply('2',/دریافت دادهٔ خام/);
  await errorText().waitFor();assert.match(await errorText().innerText(),new RegExp(absent));await cap('01-normal-restore-rejects-missing-archive-style');
  r.afterRejected=stateDigest();assert.deepEqual(r.before,r.afterRejected);assert.deepEqual(r.network,[]);
 }else if(mode==='normal-positive'){
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
  const btn=await settings();await btn.click();const ix=stack.findIndex(x=>x.id===prepared.goodId);assert(ix>=0);
  await supply(String(ix+1),/RR375 historical valid legacy query/);await supply('2',/دریافت دادهٔ خام/);
  const prompt=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});await prompt.waitFor();assert.match(await prompt.innerText(),/Migrated 1 legacy definitions/);
  await cap('01-normal-valid-restore-prepared-confirmation');
  let writePayload;
  const replacing=page.waitForResponse(x=>{
   if(new URL(x.url()).pathname!=='/api/v1/workspace'||x.request().method()!=='PUT')return false;
   const wire=x.request().postDataJSON();const w=JSON.parse(wire.payload);
   if(w.activeWorkspaceName!==prepared.expectedTitle)return false;writePayload=w;return true;
  });
  await prompt.getByRole('button',{name:'تأیید',exact:true}).click();
  const answer=await replacing;assert.equal(answer.status(),200);
  assert(writePayload.globalQueries.some(x=>x.id===prepared.legacyId));
  const m=await answer.json(),a=read();assert.equal(a.rev,m.revision);
  assert.equal(JSON.parse(a.payload).activeWorkspaceName,prepared.expectedTitle);
  assert(a.b.some(x=>x.RawOnly===0&&x.Name.startsWith('Before restore ')));
  r.afterConfirmed={revision:a.rev,normalPreRestoreBackup:true,latestPayloadAlreadyMigrated:true};
  await cap('02-normal-valid-restore-confirmed-durable');
 }else{
  const panel=page.locator('.pb-content');await panel.getByRole('heading',{name:'بازیابی منبع ذخیره‌سازی',exact:true}).waitFor();
  await panel.getByRole('button',{name:'نمایش بکاپ‌های معتبر سرور',exact:true}).click();
  const badLine=panel.getByText(new RegExp('^'+badName)).locator('xpath=ancestor::*[.//button[contains(., "بازیابی این Workspace")]][1]'),goodLine=panel.getByText(new RegExp('^'+goodName)).locator('xpath=ancestor::*[.//button[contains(., "بازیابی این Workspace")]][1]');
  await badLine.waitFor();await goodLine.waitFor();await cap('01-startup-recovery-two-ordinary-historical-backups');
  const [rawFile]=await Promise.all([page.waitForEvent('download'),panel.getByRole('button',{name:'دریافت دادهٔ خام فعلی پایگاه داده سرور (نه Recovery)',exact:true}).click()]);
  const rawBytes=fs.readFileSync(await rawFile.path());assert.equal(rawBytes.toString(),raw);r.rawReadOnly={filename:rawFile.suggestedFilename(),size:rawBytes.length,sha256:hash(rawBytes),unchanged:JSON.stringify(stateDigest())===JSON.stringify(r.before)};
  assert(r.rawReadOnly.unchanged);await cap('02-startup-raw-download-left-recovery-and-sqlite-unchanged');
  await badLine.getByRole('button',{name:'بازیابی این Workspace',exact:true}).click();
  await errorText().waitFor();assert.match(await errorText().innerText(),new RegExp(absent));await cap('03-startup-recovery-rejects-missing-archive-style');
  r.afterRejected=stateDigest();assert.deepEqual(r.before,r.afterRejected);assert.deepEqual(r.network,[]);
  const replace=goodLine.getByRole('button',{name:'بازیابی این Workspace',exact:true});
  await replace.click();const prompt=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});await prompt.waitFor();
  assert.match(await prompt.innerText(),/Migrated 1 legacy definitions/);await cap('04-startup-confirmation-includes-legacy-query-preparation');
  const [write]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/workspace'&&x.request().method()==='PUT'),prompt.getByRole('button',{name:'تأیید',exact:true}).click()]);
  assert.equal(write.status(),200);const ack=await write.json();assert.equal(ack.revision,r.before.revision+1);
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
  await cap('05-startup-recovery-completed-and-reopened-dashboard');const after=read(),p=JSON.parse(after.payload);
  const recovered=p.portfolios.find(x=>x.id===p.activePortfolioId);assert(p.globalQueries.some(q=>q.id===prepared.legacyId));assert(!(recovered.nspDataProfiles??[]).length);assert.equal(p.activeWorkspaceName,prepared.expectedTitle);assert.equal(after.rev,ack.revision);
  const pre=after.b.filter(x=>x.RawOnly===1&&x.Name.startsWith('Before recovery (raw)'));assert.equal(pre.length,1);assert.equal(pre[0].Payload,raw);assert.equal(pre[0].WorkspaceRevision,r.before.revision);
  assert.deepEqual(r.network.map(x=>[x.route,x.status,x.expectedRevision,x.rawOnly]),[['/api/v1/backups',200,r.before.revision,true],['/api/v1/workspace',200,r.before.revision,null]]);
  r.afterConfirmed={revision:after.rev,workspaceSha256:after.sha,exactRawBackupSha256:hash(pre[0].Payload),migratedQueryId:prepared.legacyId,storedLegacyListSize:(recovered.nspDataProfiles??[]).length,oneReplaceAndNoSecondMigrationWrite:true};
 }
 assert.equal(sourceHash,hash(fs.readFileSync(seedDb)));r.status='OBSERVED';await ctx.close();
}catch(e){r.error=e.stack;console.error(r.error);process.exitCode=1;if(page)await cap('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),delay(1800)]);await stop();console.log(JSON.stringify({status:r.status,error:r.error,mode,network:r.network,afterConfirmed:r.afterConfirmed}));}})();
