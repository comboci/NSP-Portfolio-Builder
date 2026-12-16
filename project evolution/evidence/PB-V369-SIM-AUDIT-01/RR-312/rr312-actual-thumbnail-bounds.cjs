'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-312',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[4];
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr312-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:Number(process.argv[5]||1440),height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();

  const base=JSON.parse(initial.payload),pid=base.activeWorkspaceId,pf=base.activePortfolioId;
  const rich=base.portfolios.find(p=>p.id===pf).pages.find(p=>p.visualObjects.some(o=>o.type==='vectorPath'));
  assert(rich);const vector=rich.visualObjects.find(o=>o.type==='vectorPath');
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+pid+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(base.portfolios.findIndex(p=>p.id===pf)).click();
  }
  await editor.waitFor();
  const richCard=page.getByText(rich.title,{exact:false}).filter({visible:true}).first();
  if(!await richCard.isVisible()){
   const pagesButton=page.locator('.pb-content button').filter({hasText:/^صفحات$/}).filter({visible:true}).first();
   await pagesButton.waitFor();await pagesButton.click();
  }
  await richCard.waitFor();
  if(Number(process.argv[5])<=650)await richCard.scrollIntoViewIfNeeded();
  const pathD=vector.pathData;assert(typeof pathD==='string'&&pathD.startsWith('M'));
  const measure=()=>page.evaluate(({pathD,pageId})=>{
   const root=document.querySelector('#portfolio-root').shadowRoot;const content=root.querySelector('.pb-content');const editor=content.querySelector('[data-v13-editor]');
   const box=el=>{if(!el)return null;const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.localName,className:el.className?.baseVal??el.className,x:r.x,y:r.y,w:r.width,h:r.height,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,overflowX:s.overflowX,position:s.position,display:s.display,transform:s.transform};};
   const isLayout=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
   const visible=Array.from(content.querySelectorAll('svg path[d]')).filter(p=>p.getAttribute('d')===pathD&&!p.closest('[data-v13-editor]')&&isLayout(p));
   const source=Array.from(root.querySelectorAll('[data-v85-page]')).find(x=>x.getAttribute('data-v85-page')===pageId);
   const frames=Array.from(content.querySelectorAll('[data-v134-thumb-frame]')).filter(isLayout);
   const traced=visible.map(p=>{const svg=p.closest('svg'),host=svg?.closest('.pb-imperative');return {path:box(p),svg:box(svg),frame:box(p.closest('[data-v134-thumb-frame]')),ancestor:[box(host),box(host?.parentElement),box(host?.parentElement?.parentElement),box(host?.parentElement?.parentElement?.parentElement)]};});
   return {viewport:[innerWidth,innerHeight],root:{w:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth},content:box(content),editor:box(editor),visibleFrameCount:frames.length,stack:box(content.querySelector('.v85-page-stack')),richSourceFrame:box(source?.querySelector('[data-v134-thumb-frame]')),richSourceReady:source?.querySelector('[data-v134-thumb-frame]')?.getAttribute('data-v134-thumb-state'),traced};
  },{pathD,pageId:rich.id});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  r.bounds=await measure();

  if(r.bounds.traced.length===0){
   await richCard.scrollIntoViewIfNeeded();
   for(let i=0;i<8&&!r.bounds.traced.length;i++){await wait(80);r.bounds=await measure();}
  }
  if(r.bounds.traced.length===0){
   // The fourth card starts outside the narrow viewport's first hydration
   // group. Use its real accessible Up action; never force the lower canvas
   // object's pointer target when another vector/block overlaps it.
   const nativeRich=page.locator('.pb-content [data-v85-page="'+rich.id+'"]:visible');
   const move=await nativeRich.count()?nativeRich.getByRole('button',{name:'جابه‌جایی صفحه به بالا',exact:true}):
     page.getByRole('button',{name:'جابه‌جایی صفحه به بالا',exact:true}).filter({visible:true}).last();
   const [receipt]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/')),move.click()]);
   assert.equal(receipt.status(),200);r.hydrationTrigger={normalUpHttp:receipt.status()};
   const live=await json('/api/v1/workspace');const order=JSON.parse(live.payload).portfolios.find(x=>x.id===pf).pages.map(x=>x.id);
   assert.equal(order.indexOf(rich.id),2);
   const until=Date.now()+3500;while(Date.now()<until){r.bounds=await measure();if(r.bounds.traced.length)break;await wait(80);}
  }
  await page.screenshot({path:path.join(out,'actual-visible-rich-thumbnail-and-tools.png')});
  const state=await json('/api/v1/workspace');r.fixture={richPage:rich.id,vector:vector.id,workspace:[initial.revision,state.revision]};r.errors=errors;
  const vert=r.bounds.traced[0];r.status=vert?(vert.frame&&vert.frame.w<=145.5&&vert.frame.h<=190.5?'BOUNDED':'OVERSIZED_WITNESS'):'THUMBNAIL_NOT_HYDRATED';
  await ctx.close();page=null;await stop();
 }
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
