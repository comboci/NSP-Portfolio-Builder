'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{randomUUID}=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-129');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr129-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const pre=JSON.parse(initial.payload);
  const target=pre.projectWorkspaces.find(p=>p.data.portfolios.some(f=>f.pages.length));assert(target&&/^[0-9a-f-]+$/i.test(target.id));
  const project=target.data.portfolios.find(f=>f.pages.length), nested=project.pages[0];
  const decoys=Array.from({length:17},(_,i)=>{
   const id=randomUUID(),name='RR129 Decoy '+String(i+1).padStart(2,'0');
   const data=structuredClone(target.data);
   Object.assign(data,{title:name,portfolios:[],pages:[],activePortfolioId:null,imageLibrary:[],imageAlbums:[],customComponents:[]});
   for(const key of ['activeWorkspaceId','activeWorkspaceName','projectWorkspaces','globalTemplates','globalImageLibrary','globalImageAlbums','globalQueries'])delete data[key];
   return {id,name,data};
  });
  pre.projectWorkspaces.unshift(...decoys);
  const u=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(pre)})});
  if(!u.ok)throw Error('Fixture save '+u.status+' '+await u.text());
  await page.reload({waitUntil:'domcontentloaded'});
  const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});
  const nav=async()=>{if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();};
  await page.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).first().waitFor({timeout:5000}).catch(()=>{});await nav();
  const table=page.locator('.pb-content .ant-table');
  const rows=()=>table.locator('tbody tr[data-row-key]').evaluateAll(x=>x.map(n=>n.getAttribute('data-row-key')));
  const first=await rows();assert.equal(first.length,15);
  await page.screenshot({path:path.join(out,'project-list-page-1.png')});
  await page.locator('.pb-content .ant-pagination-next button').click();
  const second=await rows();assert.equal(second.length,4);assert(!second.some(x=>first.includes(x)));
  const native=(await json('/api/v1/projects')).map(x=>x.id).sort();assert.deepEqual(first.concat(second).sort(),native);
  await page.screenshot({path:path.join(out,'project-list-page-2.png')});
  const search=page.getByPlaceholder('جست‌وجوی پروژه',{exact:true});await search.fill(target.name);
  const wanted=table.locator('tr[data-row-key="'+target.id+'"]');await wanted.waitFor();assert((await rows()).includes(target.id));assert(!(await rows()).includes(decoys[0].id));
  await page.screenshot({path:path.join(out,'project-list-exact-filter.png')});
  const ex=wanted.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
  assert.equal(await ex.getAttribute('aria-expanded'),'true');
  await ex.click();assert.equal(await ex.getAttribute('aria-expanded'),'false');await ex.click();
  const expanded=wanted.locator('xpath=following-sibling::tr[1]');
  const pf=expanded.locator('button').filter({hasText:project.name}).first();await pf.click();
  const pageRow=expanded.getByText(nested.title,{exact:true});await pageRow.waitFor();
  await page.screenshot({path:path.join(out,'project-list-nested-page.png')});
  const positionBefore=await page.evaluate(()=>({url:location.href,length:history.length}));
  const rowWithPage=expanded.getByRole('row').filter({has:pageRow}).first();
  const pageButton=rowWithPage.locator('button').filter({hasText:/ویرایش|باز کردن/}).first();
  if(await pageButton.count())await pageButton.click();else await pageRow.dblclick();
  const editor=page.locator('.pb-content [data-v13-editor]');await editor.waitFor();
  const selected=await json('/api/v1/workspace'),materialized=JSON.parse(selected.payload);assert.equal(materialized.activeWorkspaceId,target.id);assert.equal(materialized.activePortfolioId,project.id);
  const nodes=editor.locator('[data-v13-canvas-host] [data-v13-page-id="'+nested.id+'"]');await nodes.waitFor();
  const positionAfter=await page.evaluate(()=>({url:location.href,length:history.length}));
  await page.screenshot({path:path.join(out,'project-list-nested-editor.png')});
  await page.reload({waitUntil:'domcontentloaded'});await nodes.waitFor();await page.screenshot({path:path.join(out,'project-list-editor-reload.png')});
  if(positionAfter.length>positionBefore.length){
   await page.goBack({timeout:3000}).catch(()=>{});const restored=await h.waitFor({timeout:5000}).then(()=>true,()=>false);
   r.browserBackRestoredListing=restored;await page.screenshot({path:path.join(out,'project-list-browser-back.png')});
  }else r.browserBackRestoredListing='NOT_RUN: no extra history entry from exact page action';
  r.cases.push({firstPageIds:first,secondPageIds:second,counts:[first.length,second.length],selected:{project:target.id,portfolio:project.id,page:nested.id},positionBefore,positionAfter,persistedReload:true});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status=r.browserBackRestoredListing===true?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
