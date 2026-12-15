'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-130');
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
 for(const mode of ['populated','empty']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr130-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block',acceptDownloads:true});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];r.network=network;r.browserErrors=errors;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  const parseZip=file=>{
   const cmd=spawnSync('python3',['-c',"import sys,zipfile,json,hashlib; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; n=z.namelist(); p=next(x for x in n if x.lower().endswith('.json') and not x.startswith('Image/')); j=json.loads(z.read(p)); print(json.dumps({'entries':n,'project':j,'images':{x:hashlib.sha256(z.read(x)).hexdigest() for x in n if x.startswith('Image/') and not x.endswith('/') }},ensure_ascii=False))",file],{encoding:'utf8',timeout:8000});
   assert.equal(cmd.status,0,cmd.stderr);return JSON.parse(cmd.stdout);
  };
  const go=async()=>{
   const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();
  };
  const exportViaUi=async id=>{
   assert(/^[0-9a-f-]+$/i.test(id));const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');
   const result=await Promise.allSettled([page.waitForEvent('download',{timeout:12000}),(async()=>{await row.locator('button').filter({hasText:/^Export ZIP$/}).click();const message=page.getByText(/فرمان شناخته نشد: v223ExportProject/).first();if(await message.waitFor({timeout:700}).then(()=>true,()=>false)){r.bindingError=await message.innerText();await page.screenshot({path:path.join(out,'V373-export-binding-error.png')});}})()]);
   r.nativeDownloadCalls=await page.evaluate(()=>globalThis.rr130Downloads);
   if(result[0].status!=='fulfilled')throw result[0].reason;
   if(result[1].status!=='fulfilled')throw result[1].reason;
   const download=result[0].value;
   const output=path.join(out,'portfolio-'+mode+'.zip');await download.saveAs(output);assert.equal(await download.failure(),null);return output;
  };
  await go();
  await page.evaluate(()=>{const a=HTMLAnchorElement.prototype.click;globalThis.rr130Downloads=[];HTMLAnchorElement.prototype.click=function(){globalThis.rr130Downloads.push({download:this.download,protocol:new URL(this.href).protocol});return a.call(this);};});
  if(mode==='populated'){
   const model=JSON.parse(initial.payload);const target=model.activeWorkspaceId;
   model.imageLibrary ||= [];let converted=0;
   for(const portfolio of model.portfolios)for(const document of portfolio.pages){
    document.image='';
    for(const drawing of (document.visualObjects||[])){
     if(drawing.type!=='image'||!drawing.src?.startsWith('data:image/png'))continue;
     const id=crypto.randomUUID(), data=drawing.src;
     model.imageLibrary.push({id,name:'RR130 synthetic library PNG',src:data,width:160,height:96,mime:'image/png',mediaType:'image/png'});
     drawing.assetId=id;delete drawing.src;converted++;
    }
    if(portfolio.id===model.activePortfolioId&&Array.isArray(model.pages))model.pages=model.pages.map(q=>q.id===document.id?document:q);
   }
   assert(converted>0);
   const ready=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(model)})});
   if(!ready.ok)throw Error('Library-backed ZIP fixture failed '+ready.status+' '+await ready.text());r.syntheticLibraryControls=converted;
   await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).waitFor();await go();
   exported=await exportViaUi(target);
   sourceInfo=parseZip(exported);assert(Object.keys(sourceInfo.images).length>0);assert.equal(sourceInfo.project.kind,'NSP-Project-Backup');
   assert(sourceInfo.project.project.data.portfolios.some(p=>p.pages.some(g=>g.visualObjects?.length>=2)));
   r.cases.push({mode,exportName:path.basename(exported),fileSha:sha(fs.readFileSync(exported)),bytes:fs.statSync(exported).size,entries:sourceInfo.entries,images:sourceInfo.images});
   await page.screenshot({path:path.join(out,'zip-original-export.png')});
  }else{
   assert(exported&&sourceInfo);
   const importMenu=page.locator('.pb-content button').filter({hasText:/ورود پروژه ZIP/}).first();
   const choose=async()=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),importMenu.click()]);await chooser.setFiles(exported);};
   const [imported]=await Promise.all([page.waitForResponse(resp=>resp.request().method()==='POST'&&new URL(resp.url()).pathname==='/api/v1/transport/zip/import'),choose()]);
   assert.equal(imported.status(),200);
   const named=sourceInfo.project.project.name;await go();const cell=page.getByRole('cell',{name:named,exact:true});await cell.waitFor({timeout:12000});
   const list=await json('/api/v1/projects');assert.equal(list.length,1);assert.equal(list[0].name,named);await page.screenshot({path:path.join(out,'zip-imported-project.png')});
   const reopened=await exportViaUi(list[0].id);const after=parseZip(reopened);
   const portable=info=>info.project.project.data.portfolios.map(p=>[p.name,p.pages.map(q=>[q.title,(q.visualObjects||[]).map(o=>[o.type,o.name,o.text??null,o.x,o.y,o.w,o.h])])]);
   assert.deepEqual(portable(after),portable(sourceInfo));
   assert.deepEqual(Object.values(after.images).sort(),Object.values(sourceInfo.images).sort());
   await page.screenshot({path:path.join(out,'zip-reexported-project.png')});
   const beforeDup=await json('/api/v1/workspace');
   const [dup]=await Promise.all([page.waitForResponse(resp=>resp.request().method()==='POST'&&new URL(resp.url()).pathname==='/api/v1/transport/zip/import'),choose()]);
   assert.equal(dup.status(),200);
   const popover=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({hasText:/از ZIP جایگزین شود/});
   const seen=await popover.waitFor({timeout:4500}).then(()=>true,()=>false);
   r.duplicateConfirmOffered=seen;
   if(seen){await page.screenshot({path:path.join(out,'zip-duplicate-confirmation.png')});await popover.getByRole('button',{name:'انصراف',exact:true}).click();await popover.waitFor({state:'hidden'});await page.locator('.pb-dialog:visible').waitFor({state:'hidden'});}
   const stable=await json('/api/v1/workspace');assert.deepEqual([stable.revision,stable.payload],[beforeDup.revision,beforeDup.payload]);assert.equal((await json('/api/v1/projects')).length,1);
   await page.screenshot({path:path.join(out,'zip-duplicate-result.png')});
   if(seen){
    const [replacementRead]=await Promise.all([page.waitForResponse(resp=>resp.request().method()==='POST'&&new URL(resp.url()).pathname==='/api/v1/transport/zip/import'),choose()]);
    assert.equal(replacementRead.status(),200);await popover.waitFor();
    const beforeReplace=await json('/api/v1/workspace');
    assert.deepEqual([beforeReplace.revision,beforeReplace.payload],[stable.revision,stable.payload]);
    const [replacementCommit]=await Promise.all([page.waitForResponse(resp=>resp.request().method()==='PUT'&&new URL(resp.url()).pathname==='/api/v1/workspace'),popover.getByRole('button',{name:'تأیید',exact:true}).click()]);
    assert.equal(replacementCommit.status(),200);
    await page.locator('.pb-dialog:visible').waitFor({state:'hidden'});
    const changed=await json('/api/v1/workspace');assert.equal(changed.revision,stable.revision+1);
    const one=await json('/api/v1/projects');assert.equal(one.length,1);assert.equal(one[0].id,list[0].id);
    r.replacement={importHttp:replacementRead.status(),writeHttp:replacementCommit.status(),exactExistingProjectIdRetained:true,revisionChange:1};
    await page.screenshot({path:path.join(out,'zip-duplicate-replaced-once.png')});
   }
   r.cases.push({mode,originalProjectName:named,importHttp:imported.status(),reexportSha:sha(fs.readFileSync(reopened)),logicalEquivalent:true,imagesExact:true,duplicateBytesAccepted:dup.status(),duplicateCancelPreserved:true,duplicateConfirmOffered:seen});
  }
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status=r.duplicateConfirmOffered&&r.replacement?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
