'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-140');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr140-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,3);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  const ids=original.pages.map(p=>p.id);assert.equal(ids.length,3);
  const canvas=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();
  const slot=id=>editor.locator('.v287-page-slot[data-v287-page="'+id+'"]');
  const active=()=>canvas.getAttribute('data-v13-page-id');
  const route=()=>page.evaluate(()=>history.state?.portfolio?.__nspPortfolioBuilderRoute||null);
  const visibleRow=i=>page.locator('.pb-content').getByText(String(i+1)+'. '+original.pages[i].title,{exact:true}).filter({visible:true}).first();
  const expectPage=async(id,label)=>{
   await editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id="'+id+'"]').waitFor();
   assert.equal(await active(),id);
   const pathState=await route();r.cases.push({label,id,pathState});assert.equal(pathState?.pageId,id);
   const count=await editor.locator('.v287-page-slot[data-v287-active="true"]').count();assert.equal(count,1);
   await page.screenshot({path:path.join(out,label+'.png'),animations:'disabled'});
  };
  const expectedInitial=await json('/api/v1/workspace');await expectPage(ids[0],'initial');
  await visibleRow(1).click();await expectPage(ids[1],'list-to-second');
  const adjacent=slot(ids[2]);assert.equal(await adjacent.getAttribute('data-v287-active'),'false');
  await adjacent.scrollIntoViewIfNeeded();assert.equal(await active(),ids[1]);await page.screenshot({path:path.join(out,'scroll-only-keeps-second.png'),animations:'disabled'});
  await adjacent.locator('.v287-page-paper').click({position:{x:20,y:20}});
  await expectPage(ids[2],'canvas-next-to-third');
  const prev=slot(ids[1]);await prev.scrollIntoViewIfNeeded();assert.equal(await active(),ids[2]);
  await prev.locator('.v287-page-paper').click({position:{x:20,y:20}});await expectPage(ids[1],'canvas-previous-to-second');
  await page.goBack();await expectPage(ids[2],'browser-back-to-third');
  await page.goForward();await expectPage(ids[1],'browser-forward-to-second');
  await page.reload({waitUntil:'domcontentloaded'});await expectPage(ids[1],'real-reload-second');
  const afterReadNav=await json('/api/v1/workspace');assert.deepEqual([afterReadNav.revision,afterReadNav.payload],[expectedInitial.revision,expectedInitial.payload]);
  // Rapid browser traversals should resolve to the latest real entry, not a stale callback.
  r.rapidEvents=await page.evaluate(()=>new Promise((resolve,reject)=>{
   const hops=[],finger=e=>e.state?.portfolio?.__nspPortfolioBuilderRoute?.pageId;
   const watchdog=setTimeout(()=>{window.removeEventListener('popstate',step);reject(Error('Native history did not emit both traversal events'));},4000);
   function step(e){
    hops.push(finger(e));
    if(hops.length===1){queueMicrotask(()=>history.forward());return;}
    clearTimeout(watchdog);window.removeEventListener('popstate',step);resolve(hops);
   }
   window.addEventListener('popstate',step);history.back();
  }));
  assert.deepEqual(r.rapidEvents,[ids[2],ids[1]]);
  await expectPage(ids[1],'rapid-history-final-second');
  await visibleRow(1).click({button:'right'});
  const menu=page.locator('.v223-page-context:visible');await menu.getByRole('menuitem',{name:'حذف صفحه',exact:true}).click();
  const modal=page.locator('.ant-popconfirm:visible');await modal.waitFor();await page.screenshot({path:path.join(out,'delete-target-confirm.png'),animations:'disabled'});
  const del=page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [res]=await Promise.all([del,modal.getByRole('button',{name:'حذف',exact:true}).click()]);assert.equal(res.status(),200);
  const ws=await json('/api/v1/workspace'),model=JSON.parse(ws.payload);assert(!model.pages.some(x=>x.id===ids[1]));
  r.deletedTarget=ids[1];r.deleteRevision=ws.revision;
  await expectPage(ids[0],'deleted-active-safe-first');
  await page.goBack();
  const safeList=page.locator('.pb-content tr[data-row-key="'+id+'"]');
  await safeList.waitFor();assert.equal(await canvas.count(),0);
  r.deletedRouteFallback=await route();
  await page.screenshot({path:path.join(out,'stale-deleted-route-safe-list.png'),animations:'disabled'});
  const post=await json('/api/v1/workspace');assert.deepEqual([post.revision,post.payload],[ws.revision,ws.payload]);
  assert.deepEqual(errors,[]);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);assert(!db2.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,ids[1]));db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'page-navigation-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
