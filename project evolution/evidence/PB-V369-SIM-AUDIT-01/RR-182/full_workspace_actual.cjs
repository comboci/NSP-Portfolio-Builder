'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-182');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr182-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const duplicates=projects.filter(x=>x.name==='پروژهٔ نمونهٔ شیراز');assert.equal(duplicates.length,2);const target=duplicates[0];assert(/^[0-9a-f-]+$/i.test(target.id));
  const row=page.locator('.pb-content tr[data-row-key="'+target.id+'"]');
  const rename=row.locator('button').filter({hasText:/^نام$/});
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const input=dialog.getByRole('textbox');
  const requests=[];page.on('response',re=>{if(new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT')requests.push(re.status());});
  const crypto=require('node:crypto'),sha=v=>crypto.createHash('sha256').update(v).digest('hex');
  const shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  const relational=()=>{const db=new DatabaseSync(file,{readOnly:true});try{return {
    project:db.prepare('SELECT Id,Name,Position FROM PB_Project ORDER BY Id').all(),
    portfolios:db.prepare('SELECT * FROM PB_Portfolio ORDER BY ProjectId,Id').all(),
    pages:db.prepare('SELECT ProjectId,PortfolioId,Id,Title,Position,PagePayload,PageRevision FROM PB_Page ORDER BY ProjectId,PortfolioId,Id').all(),
    workspace:db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get(),
    fk:db.prepare('PRAGMA foreign_key_check').all(),integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,
  };}finally{db.close();}};
  const start=relational(),full=re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT';
  const observe=async(click,previous)=>{
   const [response]=await Promise.all([page.waitForResponse(full),click()]);
   const req=response.request().postDataJSON(),receipt=await response.json(),get=await json('/api/v1/workspace');
   assert.equal(response.status(),200);assert.deepEqual(receipt,{revision:previous+1});assert.equal(req.expectedRevision,previous);
   const db=relational();assert.equal(db.workspace.Revision,receipt.revision);assert.equal(db.workspace.Payload,get.payload);
   assert.deepEqual(JSON.parse(req.payload),JSON.parse(db.workspace.Payload));
   return {req,receipt,get,db,proof:{route:'/api/v1/workspace',method:'PUT',http:response.status(),requestBase:req.expectedRevision,receipt,payloadMatchesCanonical:true,requestBytes:Buffer.byteLength(req.payload),requestSha256:sha(req.payload),rawSqliteSha256:sha(db.workspace.Payload)}};
  };
  const fresh='RR182 synthetic metadata rename';
  await rename.click();await dialog.waitFor();await input.fill(fresh);
  const renamed=await observe(()=>dialog.getByRole('button',{name:'تأیید',exact:true}).click(),initial.revision);
  await row.getByRole('cell',{name:fresh,exact:true}).waitFor();await shot('01-confirmed-project-metadata-full-receipt');
  const changed=renamed.db.project.filter(x=>x.Id===target.id);assert.equal(changed.length,1);assert.equal(changed[0].Name,fresh);
  assert.deepEqual(renamed.db.project.filter(x=>x.Id!==target.id),start.project.filter(x=>x.Id!==target.id));
  assert.deepEqual(renamed.db.portfolios,start.portfolios);assert.deepEqual(renamed.db.pages,start.pages);
  const c=page.locator('.pb-content');
  const orig=JSON.parse(renamed.get.payload),portfolio=orig.activePortfolioId,owner=orig.activeWorkspaceId;
  const activeRow=c.locator('tr[data-row-key="'+owner+'"]'),exp=activeRow.locator('button.ant-table-row-expand-icon');
  if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  const index=orig.portfolios.findIndex(p=>p.id===portfolio);assert(index>=0);
  await activeRow.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  await c.locator('[data-v13-editor]').first().waitFor();
  const act=async(label)=>{const a=page.getByText(label,{exact:true}).filter({visible:true}).first();if(!await a.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await a.click();};
  await act('کتابخانه استایل مرکزی');await c.getByRole('heading',{name:'کتابخانه استایل مرکزی',exact:true}).waitFor();
  const revisionBeforeStyle=(await json('/api/v1/workspace')).revision;
  const style='RR182 global catalog style';
  await c.getByPlaceholder('عنوان اصلی').first().fill(style);
  const saved=await observe(()=>c.locator('button').filter({hasText:/ایجاد استایل/}).first().click(),revisionBeforeStyle);
  const workspace=JSON.parse(saved.get.payload),matches=workspace.styleLibrary.filter(x=>x.name===style);assert.equal(matches.length,1);
  const catalogKeys=['styleLibrary','globalTemplates','globalImageLibrary','globalImageAlbums','globalQueries'];
  assert.equal(workspace.projectWorkspaces.length,2);
  const hasCopies=workspace.projectWorkspaces.flatMap(x=>catalogKeys.filter(k=>Object.hasOwn(x.data||{},k)).map(k=>[x.id,k]));
  await shot('02-global-catalog-full-receipt');
  assert.deepEqual(saved.db.pages,renamed.db.pages);assert.deepEqual(saved.db.portfolios,renamed.db.portfolios);
  assert.deepEqual(saved.db.project,renamed.db.project);
  const unusedRowId=target.id===owner?projects.find(p=>p.id!==owner).id:owner;
  await page.reload({waitUntil:'domcontentloaded'});await c.getByRole('heading',{name:'کتابخانه استایل مرکزی',exact:true}).waitFor();
  assert.equal(await c.locator('input').filter({visible:true}).evaluateAll((nodes,s)=>nodes.filter(n=>n.value===s).length,style),1);
  await shot('03-shared-style-after-reload');
  assert.deepEqual(errors,[]);assert.deepEqual(saved.db.fk,[]);assert.equal(saved.db.integrity,'ok');
  r.receipts=[renamed.proof,saved.proof];r.result={renamedProjectId:target.id,newName:fresh,style:matches[0],otherProjectId:unusedRowId,otherProjectCount:2,duplicatedSharedCatalogKeys:hasCopies,preservedPortfolioRows:saved.db.portfolios.length,preservedPageRows:saved.db.pages.length,foreignKeyViolations:0,integrity:'ok'};
  assert.deepEqual(hasCopies,[]);r.status="PASS";await ctx.close();page=null;await stop();
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
