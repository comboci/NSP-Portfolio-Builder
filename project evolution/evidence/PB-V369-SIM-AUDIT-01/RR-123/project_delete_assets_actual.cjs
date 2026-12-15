'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),zlib=require('node:zlib');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-123');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
function pg(seed){
 const w=160,h=96,header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
 const bytes=Buffer.alloc((3*w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*(3*w+1)+1+x*3,on=(Math.floor(x/20)+Math.floor(y/16))%2;
  bytes.set(on?[38+seed,124,186]:[236,166+seed,45],p);
 }
 const chunk=(name,value)=>{const a=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);
  len.writeUInt32BE(value.length);crc.writeUInt32BE(zlib.crc32(Buffer.concat([a,value]))>>>0);
  return Buffer.concat([len,a,value,crc]);};
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr123-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   assert.notEqual(old.projectRegistryEmpty,true);assert.equal(count(old.projectWorkspaces),0);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],1);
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
  const target=projects[0];assert(/^[0-9a-f-]+$/i.test(target.id));
  await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
  await page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
  const prompt=page.getByRole('dialog',{name:'ورود مقدار',exact:true});
  const survivor='RR123 preserved other project';await prompt.getByRole('textbox').fill(survivor);
  const [created]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),prompt.getByRole('button',{name:'تأیید',exact:true}).click()]);
  assert.equal(created.status(),200);await prompt.waitFor({state:'hidden'});
  const other=(await json('/api/v1/projects')).find(x=>x.name===survivor);assert(other&&other.id!==target.id);
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  const shared=pg(1),owned=pg(7),sharedHash=sha(shared),ownedHash=sha(owned);
  for(const [proj,buf] of [[target,shared],[target,owned],[other,shared]]){
   const form=new FormData();form.append('projectId',proj.id);form.append('file',new Blob([buf],{type:'image/png'}),'rr123-synthetic.png');
   const upload=await fetch(url+'/api/v1/assets',{method:'POST',headers:{'X-NSP-Write':'1'},body:form});assert.equal(upload.status,200);
   const registration=await upload.json();assert(JSON.stringify(registration).includes(sha(buf)));
  }
  const actualAsset=async hash=>{const response=await fetch(url+'/api/v1/assets/'+hash);assert.equal(response.status,200);return sha(Buffer.from(await response.arrayBuffer()));};
  assert.equal(await actualAsset(sharedHash),sharedHash);assert.equal(await actualAsset(ownedHash),ownedHash);
  const state=await json('/api/v1/workspace'),root=JSON.parse(state.payload);
  const selected=root.activeWorkspaceId===target.id?root:root.projectWorkspaces.find(x=>x.id===target.id).data;
  const ownedPage=selected.portfolios[0].pages[0];assert(ownedPage.id);const source='/api/v1/assets/'+sharedHash;
  ownedPage.image=source;if(Array.isArray(selected.pages))for(const p of selected.pages){if(p.id===ownedPage.id)p.image=source;}
  const save=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:state.revision,payload:JSON.stringify(root)})});
  if(!save.ok)throw Error('Native image binding refused '+save.status+' '+await save.text());
  const bound=await json('/api/v1/workspace');
  const backup=await fetch(url+'/api/v1/backups',{method:'POST',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({name:'RR123 frozen backup synthetic',expectedRevision:bound.revision})});
  assert.equal(backup.status,200);const backupId=(await backup.json()).id;assert(backupId>0);
  const frozen=await json('/api/v1/backups/'+backupId);assert(frozen.payload.includes(sharedHash));
  const readDb=()=>{
   const db=new DatabaseSync(file,{readOnly:true});try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
    const projectIds=db.prepare('SELECT Id FROM PB_Project ORDER BY Id').all().map(x=>x.Id);
    const ws=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
    const scoped=x=> x.ProjectId===ws.activeWorkspaceId?ws:ws.projectWorkspaces.find(p=>p.id===x.ProjectId)?.data;
    const pageRows=db.prepare('SELECT ProjectId,PortfolioId,Id,PagePayload FROM PB_Page ORDER BY ProjectId,Id').all().map(x=>{const canonical=scoped(x)?.portfolios?.find(p=>p.id===x.PortfolioId)?.pages?.find(p=>p.id===x.Id);const merged=typeof x.PagePayload==='string'&&x.PagePayload!=='null'?JSON.parse(x.PagePayload):canonical;assert(merged);return {projectId:x.ProjectId,pageId:x.Id,image:merged.image};});
    const assets=db.prepare('SELECT Sha256,Bytes FROM PB_Asset ORDER BY Sha256').all().map(x=>[x.Sha256,x.Bytes]);
    const relations=db.prepare('SELECT ProjectId,AssetSha256 FROM PB_ProjectAsset ORDER BY ProjectId,AssetSha256').all().map(x=>[x.ProjectId,x.AssetSha256]);
    const backupIds=db.prepare('SELECT Id FROM PB_Backup ORDER BY Id').all().map(x=>x.Id);
    return {projectIds,pageRows,assets,relations,backupIds};
   }finally{db.close();}
  };
  const before=readDb();r.before=before;
  assert(before.pageRows.some(x=>x.projectId===target.id&&x.pageId===ownedPage.id&&x.image===source));assert(before.relations.some(([id,d])=>id===other.id&&d===sharedHash));assert(before.relations.some(([id,d])=>id===target.id&&d===ownedHash));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).waitFor();if(await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
  const deleteButton=page.locator('.pb-content tr[data-row-key="'+target.id+'"] button').filter({hasText:/^حذف$/});
  const cmp=page.locator('.ant-popconfirm:visible');const deleted=[];
  page.on('response',re=>{if(new URL(re.url()).pathname==='/api/v1/projects/delete')deleted.push(re.status());});
  await deleteButton.click();await cmp.waitFor();await page.screenshot({path:path.join(out,'delete-asset-project-confirmation.png')});
  await cmp.getByRole('button',{name:'انصراف',exact:true}).click();const cancelled=page.getByRole('dialog',{name:'حذف پروژه لغو شد',exact:true});await cancelled.waitFor();
  await page.screenshot({path:path.join(out,'delete-asset-project-cancelled.png')});await cancelled.getByRole('button',{name:'بستن',exact:true}).click();await cancelled.waitFor({state:'hidden'});
  assert.deepEqual(readDb(),before);assert.deepEqual(deleted,[]);
  const beforeAck=await json('/api/v1/workspace');
  await deleteButton.click();await cmp.waitFor();await cmp.getByRole('button',{name:'حذف',exact:true}).click();
  const success=page.getByRole('dialog',{name:'حذف پروژه تکمیل شد',exact:true});await success.waitFor({timeout:12000});
  await page.screenshot({path:path.join(out,'delete-asset-project-confirmed.png')});
  const after=readDb();r.after=after;assert.deepEqual(deleted,[200]);
  assert.deepEqual(after.projectIds,[other.id]);assert(after.pageRows.every(x=>x.projectId!==target.id));assert(after.relations.every(([id])=>id!==target.id));
  assert.deepEqual(after.assets,before.assets);assert.deepEqual(after.relations.filter(([id])=>id===other.id),before.relations.filter(([id])=>id===other.id));
  assert(before.backupIds.includes(backupId));assert.deepEqual(after.backupIds,before.backupIds);assert.deepEqual(await json('/api/v1/backups/'+backupId),frozen);assert.equal(await actualAsset(sharedHash),sharedHash);
  const afterAck=await json('/api/v1/workspace');assert.equal(afterAck.revision,beforeAck.revision+1);
  r.receipt={targetId:target.id,otherId:other.id,pageId:ownedPage.id,sharedHash,ownedHash,backupId,backupPayloadSha256:sha(Buffer.from(frozen.payload)),originalBackupsPreserved:true,revisionBefore:beforeAck.revision,revisionAfter:afterAck.revision,deleted};
  await success.getByRole('button',{name:'بستن',exact:true}).click();await success.waitFor({state:'hidden'});await page.getByRole('cell',{name:survivor,exact:true}).waitFor();await page.screenshot({path:path.join(out,'delete-asset-survivor.png')});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
