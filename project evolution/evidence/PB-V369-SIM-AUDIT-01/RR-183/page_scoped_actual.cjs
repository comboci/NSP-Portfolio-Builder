'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-183');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr183-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const base=JSON.parse(initial.payload);const id=base.activeWorkspaceId, portfolio=base.portfolios.find(x=>x.id===base.activePortfolioId);
  assert(portfolio.pages.length>=3);const target=portfolio.pages[0];
  const nav=async()=>{const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}await h.waitFor();
  };
  if(!await page.locator('.pb-content [data-v13-editor]').isVisible()){
   await nav();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');const ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
   const index=base.portfolios.findIndex(x=>x.id===portfolio.id);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  const editor=page.locator('.pb-content [data-v13-editor]');await editor.waitFor();
  const card=page.locator('.pb-content').getByText(target.title,{exact:false}).filter({visible:true}).first();await card.waitFor();
  await card.click({button:'right'});
  const menu=page.locator('.v223-page-context').first();
  await menu.waitFor({state:'attached',timeout:4000});
  const visibility=await menu.evaluate(el=>{const rect=el.getBoundingClientRect(), style=getComputedStyle(el);return {width:rect.width,height:rect.height,display:style.display,position:style.position,visibility:style.visibility,role:el.getAttribute('role'),contents:el.textContent.slice(0,100)};});
  r.menuVisibility=visibility;
  const rename=menu.locator('button').filter({hasText:/^تغییر نام صفحه/});
  await rename.waitFor({state:'visible',timeout:4000});assert.equal(visibility.position,'fixed');assert(visibility.width>0&&visibility.width<=380&&visibility.height>0&&visibility.height<=525);
  await page.screenshot({path:path.join(out,'page-rename-menu.png')});
  await rename.click();
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const input=dialog.getByRole('textbox');await dialog.waitFor();
  assert.equal(await input.inputValue(),target.title);const newTitle='RR183 one page property only';await input.fill(newTitle);
  const sha=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
  const rel=()=>{const x=new DatabaseSync(file,{readOnly:true});try{
    return {workspace:x.prepare('SELECT Revision,Payload,LastDiskOperation FROM PB_Workspace WHERE Id=1').get(),pages:x.prepare('SELECT * FROM PB_Page ORDER BY ProjectId,PortfolioId,Id').all(),tables:Object.fromEntries(['PB_Project','PB_Portfolio','PB_Asset','PB_ProjectAsset','PB_Backup'].map(t=>[t,x.prepare('SELECT * FROM "'+t+'" ORDER BY 1,2').all()])),integrity:x.prepare('PRAGMA integrity_check').get().integrity_check,fks:x.prepare('PRAGMA foreign_key_check').all()};
  }finally{x.close();}};
  const prior=rel();
  const before=await json('/api/v1/workspace');
  const [response]=await Promise.all([page.waitForResponse(resp=>new URL(resp.url()).pathname.startsWith('/api/v1/')&&resp.request().method()==='PUT'),dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);
  assert.equal(response.status(),200);await dialog.waitFor({state:'hidden'});
  const after=await json('/api/v1/workspace'),ws=JSON.parse(after.payload);
  const actual=ws.portfolios.find(x=>x.id===portfolio.id).pages.find(x=>x.id===target.id);
  assert.equal(actual.title,newTitle);
  assert.deepEqual({...actual,title:target.title},target);
  const other1=base.portfolios.filter(x=>x.id!==portfolio.id),other2=ws.portfolios.filter(x=>x.id!==portfolio.id);assert.deepEqual(other2,other1);
  assert.equal(after.revision,before.revision+1);
  const req=response.request().postDataJSON(),receipt=await response.json(),next=rel();
  const intended=x=>x.ProjectId===id&&x.PortfolioId===portfolio.id&&x.Id===target.id;
  r.receipt={route:new URL(response.url()).pathname,status:response.status(),requestBase:req.expectedRevision,receipt,
    requestProject:req.projectId,requestPortfolio:req.portfolioId,requestPage:req.pageId};
  assert.equal(r.receipt.route,'/api/v1/pages');assert.equal(req.expectedRevision,before.revision);
  assert.deepEqual([req.projectId,req.portfolioId,req.pageId],[id,portfolio.id,target.id]);assert.deepEqual(receipt,{revision:after.revision});
  assert.equal(next.workspace.Revision,after.revision);assert.equal(prior.workspace.Payload,next.workspace.Payload);assert.equal(prior.workspace.LastDiskOperation,next.workspace.LastDiskOperation);
  assert.deepEqual(next.pages.filter(x=>!intended(x)),prior.pages.filter(x=>!intended(x)));
  assert.deepEqual(next.tables,prior.tables);assert.deepEqual(next.fks,[]);assert.equal(next.integrity,'ok');
  const dbPage=next.pages.find(intended);assert(dbPage);assert.equal(dbPage.PageRevision,receipt.revision);
  assert.equal(dbPage.Title,newTitle);assert.deepEqual(JSON.parse(dbPage.PagePayload),actual);assert.deepEqual(JSON.parse(req.payload),actual);
  const beforeWhole=JSON.parse(before.payload);const expectedPage=p=>{const x=p.find(i=>i.id===target.id);if(x)x.title=newTitle;};
  expectedPage(beforeWhole.portfolios.find(x=>x.id===portfolio.id).pages);if(Array.isArray(beforeWhole.pages))expectedPage(beforeWhole.pages);
  assert.deepEqual(ws,beforeWhole);
  assert.deepEqual(network.filter(a=>a[0]==='PUT'),[['PUT','/api/v1/pages',200]]);
  r.rowIsolation={targetRevision:dbPage.PageRevision,canonicalStoredWorkspaceBytesUntouched:sha(next.workspace.Payload),untouchedOtherPages:next.pages.length-1,
    untouchedTables:Object.keys(next.tables),pagePayloadSha256:sha(dbPage.PagePayload),requestPayloadSha256:sha(req.payload),integrity:next.integrity,foreignKeyViolations:0};

  await page.screenshot({path:path.join(out,'page-rename-only-title.png')});
  await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();await page.locator('.pb-content').getByText(newTitle,{exact:false}).filter({visible:true}).first().waitFor();
  await page.screenshot({path:path.join(out,'page-rename-after-reload.png')});
  await nav();const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');await row.waitFor();
  const e=row.locator('button.ant-table-row-expand-icon');if(await e.getAttribute('aria-expanded')!=='true')await e.click();
  const index=ws.portfolios.findIndex(p=>p.id===portfolio.id);
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  await editor.waitFor();await page.locator('.pb-content').getByText(newTitle,{exact:false}).filter({visible:true}).first().waitFor();
  r.cases.push({target:target.id,portfolioId:portfolio.id,originalTitle:target.title,newTitle,exactOtherFields:true,otherPortfolioUnchanged:true,route:new URL(response.url()).pathname,http:response.status(),reloadAndReturn:true});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
