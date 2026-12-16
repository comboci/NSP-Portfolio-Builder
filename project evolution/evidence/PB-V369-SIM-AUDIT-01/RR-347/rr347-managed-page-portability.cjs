'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),zlib=require('node:zlib');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-347',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[4];
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,freshServer;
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr347-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   assert.notEqual(old.projectRegistryEmpty,true);assert.equal(count(old.projectWorkspaces),2);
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
  const target=projects.find(x=>x.id===JSON.parse(initial.payload).activeWorkspaceId);assert(target);
  const c=page.locator('.pb-content');
  const go=async()=>{
   const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   if(await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).isVisible())await c.locator('button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const group=page.locator('.pb-sidebar .ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await page.locator('.pb-sidebar [role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();
  };
  const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
  const matches=(method,route)=>x=>x.request().method()===method&&new URL(x.url()).pathname===route;
  const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  const row=id=>c.locator('tr[data-row-key="'+id+'"]');
  const keys=(a)=>JSON.stringify(a);
  const digest=(asset)=>asset.startsWith('/api/v1/assets/')?asset.split('/').at(-1):asset.startsWith('data:image/png;base64,')?sha(Buffer.from(asset.split(',')[1],'base64')):null;
  const inspect=async stage=>{
   const w=await json('/api/v1/workspace'),model=JSON.parse(w.payload);
   const projects=model.projectRegistryEmpty?[]:[{id:model.activeWorkspaceId,name:model.activeWorkspaceName,data:model},...(model.projectWorkspaces||[])];
   const portfolios=projects.flatMap(x=>x.data.portfolios.map(p=>[x.id,p.id,p.name]));
   const pages=projects.flatMap(x=>x.data.portfolios.flatMap(p=>p.pages.map(y=>[x.id,p.id,y.id,y.title])));
   function eq(a,b){assert.deepEqual(a.map(keys).sort(),b.map(keys).sort());assert.equal(new Set(a.map(keys)).size,a.length);}
   const db=new DatabaseSync(file,{readOnly:true});
   const get=(sql)=>db.prepare(sql).all();let audit;
   try{
    eq(projects.map(p=>[p.id,p.name]),get('SELECT Id,Name FROM PB_Project').map(x=>Object.values(x)));
    eq(portfolios,get('SELECT ProjectId,Id,Name FROM PB_Portfolio').map(x=>Object.values(x)));
    eq(pages,get('SELECT ProjectId,PortfolioId,Id,Title FROM PB_Page').map(x=>Object.values(x)));
    const assets=get('SELECT Sha256,MediaType,Bytes FROM PB_Asset ORDER BY Sha256');
    const links=get('SELECT ProjectId,AssetSha256 FROM PB_ProjectAsset ORDER BY ProjectId,AssetSha256').map(x=>[x.ProjectId,x.AssetSha256]);
    assert.equal(new Set(links.map(keys)).size,links.length);
    const missing=get('SELECT l.ProjectId,l.AssetSha256 FROM PB_ProjectAsset l LEFT JOIN PB_Project p ON l.ProjectId=p.Id LEFT JOIN PB_Asset a ON l.AssetSha256=a.Sha256 WHERE p.Id IS NULL OR a.Sha256 IS NULL');
    const fk=get('PRAGMA foreign_key_check');assert.deepEqual(fk,[]);assert.deepEqual(missing,[]);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    const bytes=assets.map(x=>{const exact=path.join(data,'assets',x.Sha256.slice(0,2),x.Sha256+'.png');assert.equal(sha(fs.readFileSync(exact)),x.Sha256);assert.equal(fs.statSync(exact).size,x.Bytes);return x.Sha256;});
    const refs=projects.flatMap(x=>x.data.portfolios.flatMap(p=>p.pages.flatMap(y=>[y.image,...(y.visualObjects||[]).map(z=>z.src||(x.data.imageLibrary||[]).find(a=>a.id===z.assetId)?.src)].filter(z=>typeof z==='string').map(digest).filter(Boolean).map(h=>[x.id,p.id,y.id,h]))));
    for(const x of refs)assert(bytes.includes(x[3]),'canonical page references real exact asset bytes');
    audit={stage,revision:w.revision,canonicalSHA:sha(w.payload),projects:projects.map(p=>[p.id,p.name]),portfolioRows:portfolios.length,pageRows:pages.length,assets:bytes,links,refs,orphanRelationships:missing,foreignKeyViolations:fk};
   }finally{db.close();}
   r.cases.push(audit);return audit;
  };
  await go();
  const bytes=pg(11),managedDigest=sha(bytes);
  const form=new FormData();form.append('projectId',target.id);form.append('file',new Blob([bytes],{type:'image/png'}),'rr347-managed-original.png');
  const up=await fetch(url+'/api/v1/assets',{method:'POST',headers:{'X-NSP-Write':'1'},body:form});assert.equal(up.status,200);const asset=await up.json();assert(Object.values(asset).includes(managedDigest));
  const prior=await json('/api/v1/workspace'),model=JSON.parse(prior.payload),project=model.activeWorkspaceId===target.id?model:model.projectWorkspaces.find(x=>x.id===target.id).data;
  assert.equal((project.imageLibrary||[]).length,0);
  const pf=project.portfolios.find(p=>p.id===project.activePortfolioId)||project.portfolios[0],p=pf.pages[0];
  p.image='/api/v1/assets/'+managedDigest;if(Array.isArray(project.pages))project.pages=project.pages.map(q=>q.id===p.id?p:q);
  const bind=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:prior.revision,payload:JSON.stringify(model)})});assert.equal(bind.status,200);
  const exactly=await inspect('source-direct-managed-field');assert.deepEqual(exactly.links.filter(x=>x[1]===managedDigest),[[target.id,managedDigest]]);
  if(process.argv[5]!=='--baseline'){
   const a=(await json('/api/v1/projects')).find(x=>x.id!==target.id);
   const read=await fetch(url+'/api/v1/projects/'+encodeURIComponent(a.id)+'/assets/'+managedDigest);
   assert.equal(read.status,404);r.unrelatedRegisteredProjectResponse=read.status;
  }
  await page.reload({waitUntil:'domcontentloaded'});await go();
  const [download]=await Promise.all([page.waitForEvent('download'),row(target.id).locator('button').filter({hasText:/^Export ZIP$/}).click()]);
  const zip=path.join(out,'rr347-managed-page.zip');await download.saveAs(zip);
  const py=spawnSync('python3',['-c',"import json,hashlib,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; p=json.loads(z.read(next(n for n in z.namelist() if n.endswith('/project.json')))); files={n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if n.startswith('Image/')}; print(json.dumps({'files':files,'pageImage':next(pg.get('image') for pf in p['project']['data']['portfolios'] for pg in pf['pages'] if pg.get('image')),'zipSha256':hashlib.sha256(open(sys.argv[1],'rb').read()).hexdigest()}))",zip],{encoding:'utf8'});
  assert.equal(py.status,0,py.stderr);const archive=JSON.parse(py.stdout);r.archive=archive;
  await shot('01-actual-native-export-complete');
  if(process.argv[5]==='--baseline'){
   assert.deepEqual(archive.files,{});assert.equal(archive.pageImage,'/api/v1/assets/'+managedDigest);r.status='DEFECT_REPRODUCED';
  }else{
   assert.deepEqual(Object.values(archive.files),[managedDigest]);assert.equal(archive.pageImage,'nsp-zip-managed:'+managedDigest);
   const fresh=fs.mkdtempSync(path.join(lab,'data','rr347-fresh-')),newUrl='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
   const freshEnv={...env,Portfolio__DataRoot:fresh,ASPNETCORE_URLS:newUrl};
   const initialized=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env:freshEnv,cwd:path.join(repo,'server'),encoding:'utf8',timeout:20000});
   assert.equal(initialized.status,0,initialized.stderr);assert.match(initialized.stdout,/SQLite schema 3 initialized/);
   const handle=fs.openSync(path.join(out,'fresh-server.log'),'w');
   freshServer=spawn('dotnet',[dll],{env:freshEnv,stdio:['ignore',handle,handle],cwd:path.join(repo,'server')});fs.closeSync(handle);
   let health=null;for(let i=0;i<80&&!health;i++){try{const q=await fetch(newUrl+'/api/health');if(q.ok)health=await q.json();}catch{}await wait(100);}assert.equal(health?.databaseProvider,'SQLite','initialized fresh SQLite health');
   assert.equal((await fetch(newUrl+'/api/v1/assets/'+managedDigest)).status,404);
   await page.goto(newUrl+'/',{waitUntil:'domcontentloaded'});await go();const chooser=page.waitForEvent('filechooser');
   await c.locator('button').filter({hasText:/ورود پروژه ZIP/}).first().click();const fileInput=await chooser;
   const ht=(method,name)=>r=>r.request().method()===method&&new URL(r.url()).pathname===name;
   const got=page.waitForResponse(ht('POST','/api/v1/transport/zip/import')),saved=page.waitForResponse(ht('PUT','/api/v1/workspace'));
   await fileInput.setFiles(zip);const transfer=await got,write=await saved;assert.equal(transfer.status(),200);assert.equal(write.status(),200);
   const resulting=await fetch(newUrl+'/api/v1/workspace').then(x=>x.json()),restored=JSON.parse(resulting.payload);assert.equal(restored.activeWorkspaceId,target.id);
   const managed=restored.portfolios.flatMap(p=>p.pages).find(p=>p.image)?.image;assert.equal(managed,'/api/v1/assets/'+managedDigest);
   const scoped=await fetch(newUrl+'/api/v1/projects/'+encodeURIComponent(target.id)+'/assets/'+managedDigest);assert.equal(scoped.status,200);assert.equal(sha(Buffer.from(await scoped.arrayBuffer())),managedDigest);
   const freshDb=new DatabaseSync(path.join(fresh,'database/Portfolio.db'),{readOnly:true});
   try{const edges=freshDb.prepare('SELECT ProjectId,AssetSha256 FROM PB_ProjectAsset WHERE AssetSha256=?').all(managedDigest).map(row=>[row.ProjectId,row.AssetSha256]);assert.deepEqual(edges,[[target.id,managedDigest]]);assert.equal(freshDb.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(freshDb.prepare('PRAGMA foreign_key_check').all(),[]);}finally{freshDb.close();}
   const actual=await fetch(newUrl+managed);assert.equal(actual.status,200);assert.equal(sha(Buffer.from(await actual.arrayBuffer())),managedDigest);
   await c.getByRole('cell',{name:target.name,exact:true}).first().waitFor();await shot('02-actual-native-import-fresh-server');
   await page.goto(newUrl+managed,{waitUntil:'load'});await page.locator('img').first().waitFor();const size=await page.locator('img').first().evaluate(x=>[x.naturalWidth,x.naturalHeight]);assert.deepEqual(size,[160,96]);await shot('03-original-managed-image-fresh-server-visible');
   r.fresh={initialAsset404:true,archiveTransfer:transfer.status(),workspaceWrite:write.status(),revision:resulting.revision,exactSourceDigest:managedDigest,exactScopedEdge:true,displayDimensions:size,noSourceHostDataRequired:true};r.status='PASS';
  }
  await ctx.close();page=null;await stop();
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});}
finally{if(freshServer&&freshServer.exitCode===null)freshServer.kill('SIGTERM');if(browser)await browser.close();await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,archive:r.archive,fresh:r.fresh}));}})();
