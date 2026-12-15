'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-131');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr131-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const target=projects.find(p=>p.name==='پروژه 1');assert(target&&/^[0-9a-f-]+$/i.test(target.id));
  const model=(id,data)=>data.activeWorkspaceId===id?data:data.projectWorkspaces.find(x=>x.id===id)?.data;
  const start=model(target.id,JSON.parse(initial.payload));
  assert.equal(start.portfolios.length,2);const emptyId=start.portfolios.find(p=>p.pages.length===0).id, populatedId=start.portfolios.find(p=>p.pages.length===1).id;
  const projectsScreen=async()=>{const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
   if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();};
  const open=async id=>{
   await projectsScreen();
   const ws=JSON.parse((await json('/api/v1/workspace')).payload), order=model(target.id,ws).portfolios.map(x=>x.id), index=order.indexOf(id);assert(index>=0);
   const row=page.locator('.pb-content tr[data-row-key="'+target.id+'"]');const ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
   for(let tries=0;tries<60;tries++){if(JSON.parse((await json('/api/v1/workspace')).payload).activePortfolioId===id)return;await wait(100);}
   assert.equal(JSON.parse((await json('/api/v1/workspace')).payload).activePortfolioId,id);
  };
  r.actions=[];
  async function add(pfId,beforeCount){
   const trigger=page.getByRole('button',{name:'افزودن صفحه',exact:true});
   await trigger.waitFor();const visible=await page.evaluate(()=>{
    const root=document.querySelector('#portfolio-root').shadowRoot;
    return [...root.querySelectorAll('button')].filter(n=>(n.getAttribute('aria-label')==='افزودن صفحه'||n.__portfolioOriginal?.dataset.v137Action==='new-page')&&n.checkVisibility({checkVisibilityCSS:true,checkOpacity:true})).map(n=>n.getAttribute('aria-label')||n.textContent.trim());
   });
   assert.equal(visible.length,1);
   const start=await json('/api/v1/workspace');
   const [response]=await Promise.all([page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT'),trigger.click()]);
   assert.equal(response.status(),200);
   const now=await json('/api/v1/workspace'),ws=JSON.parse(now.payload),pf=model(target.id,ws).portfolios.find(x=>x.id===pfId);
   assert.equal(pf.pages.length,beforeCount+1);assert.equal(new Set(pf.pages.map(x=>x.id)).size,pf.pages.length);
   const created=pf.pages.at(-1);assert.equal(created.title,'صفحه '+(beforeCount+1));assert.equal(created.designMode,'independent');
   assert.equal(ws.activePortfolioId,pfId);assert.equal(ws.activeWorkspaceId,target.id);
   const native=page.locator('.pb-content [data-v13-editor] [data-v13-canvas-host] [data-v13-page-id="'+created.id+'"]');await native.waitFor();
   const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('SELECT count(*) n FROM PB_Page WHERE ProjectId=? AND PortfolioId=?').get(target.id,pfId).n,beforeCount+1);db2.close();
   const image='page-added-'+(r.actions.length+1)+'.png';await page.screenshot({path:path.join(out,image)});
   r.actions.push({pfId,before:beforeCount,after:pf.pages.length,default:created.title,instanceId:created.id,receipt:response.status(),revisions:[start.revision,now.revision],visibleEntryPoints:visible,exactNativeSelected:true,image});
  }
  await open(emptyId);await add(emptyId,0);await add(emptyId,1);await open(populatedId);await add(populatedId,1);
  const finish=await json('/api/v1/workspace'),end=model(target.id,JSON.parse(finish.payload));
  assert(end.portfolios.every(p=>p.pages.length===2));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.pb-content [data-v13-canvas-host] [data-v13-page-id="'+r.actions.at(-1).instanceId+'"]').waitFor();
  assert.equal((await json('/api/v1/workspace')).revision,finish.revision);
  await page.screenshot({path:path.join(out,'page-active-after-reload.png')});r.reloadedExact=true;
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
