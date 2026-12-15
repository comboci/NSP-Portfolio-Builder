'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-116');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
const esbuild=require(path.join(repo,'server/Frontend/node_modules/esbuild'));
esbuild.buildSync({entryPoints:[path.join(repo,'server/Frontend/src/inline-actions.ts')],platform:'node',format:'cjs',bundle:true,outfile:path.join(out,'interpreter-test.cjs')});
const {authoredHandler}=require(path.join(out,'interpreter-test.cjs'));
const state={label:'initial',hits:0};const observed=[];const context={state,store:(x)=>observed.push(x),when:fn=>fn(true)};
const act=authoredHandler("if(event.accept){state.hits += 1;when(ok=>{if(ok){state.label = 'QA visible label';store(state.label);}});return state.hits;}return 0;",context,{});
assert.equal(act.call({}, {accept:false}),0);assert.equal(act.call({}, {accept:true}),1);assert.deepEqual(observed,['QA visible label']);
assert.throws(()=>authoredHandler('qaMissingOrdinaryCommand();',context,{}).call({},{}),/فرمان شناخته نشد/);
r.sourceChecks={conditionAssignmentCallback:true,benignMissingCommandReported:true,sourceHash:crypto.createHash('sha256').update(fs.readFileSync(path.join(repo,'server/Frontend/src/inline-actions.ts'))).digest('hex')};

async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr116-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  await page.addInitScript(()=>{
   const remove=Element.prototype.removeAttribute, inventory=[]; Object.defineProperty(globalThis,'pbAuthoredInventory',{value:inventory});
   Element.prototype.removeAttribute=function(k){if(/^on[a-z]+$/i.test(k)&&this.getAttribute(k)!==null&&this.getRootNode() instanceof ShadowRoot)inventory.push({attribute:k,source:this.getAttribute(k)});return remove.call(this,k);};
  });
  await page.goto(url+'/' ,{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const sidebar=page.locator('.pb-sidebar');const groups=sidebar.locator('.ant-menu-submenu-title');
  for(let i=0;i<await groups.count();i++){const g=groups.nth(i);if(await g.getAttribute('aria-expanded')!=='true')await g.click();}
  const menu=sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)');const labels=(await menu.allTextContents()).map(s=>s.trim());
  assert(labels.length>6);assert.equal(new Set(labels).size,labels.length);assert(labels.every(Boolean));const heading=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});const dashboardIndex=labels.indexOf('داشبورد');assert(dashboardIndex>=0);
  const routes=[];
  for(const [i,label] of labels.entries()){
   try{
    const before=await page.evaluate(()=>globalThis.pbAuthoredInventory.length);
    await menu.nth(i).click();for(let round=0;round<20;round++){if((await menu.nth(i).getAttribute('class')).includes('ant-menu-item-selected'))break;await wait(50);}
    assert.match(await menu.nth(i).getAttribute('class'),/ant-menu-item-selected/);

    const body=page.locator('.pb-content');await body.waitFor();const t=(await body.innerText()).trim();
    assert(t.length>0);const screenshot='menu-'+String(i+1).padStart(2,'0')+'.png';
    await page.screenshot({path:path.join(out,screenshot)});const appended=await page.evaluate(start=>globalThis.pbAuthoredInventory.slice(start).map(v=>[v.attribute,v.source]),before);routes.push({label,authoredHandlersObserved:appended.length,visibleHeading:await body.getByRole('heading').first().textContent({timeout:1500}).catch(()=>null),visibleExcerpt:t.slice(0,110),screenshot});
    await menu.nth(dashboardIndex).click();await heading.waitFor();
   }catch(e){const screenshot='menu-'+String(i+1).padStart(2,'0')+'-failure.png';await page.screenshot({path:path.join(out,screenshot)});routes.push({label,error:String(e),screenshot});}
  }
  const captured=await page.evaluate(()=>globalThis.pbAuthoredInventory);
  const unique=new Map(captured.map(v=>[v.attribute+'\0'+v.source,v]));
  const parses=[...unique.values()].map(v=>{const digest=crypto.createHash('sha256').update(v.source).digest('hex');try{authoredHandler(v.source,{},{});return {attribute:v.attribute,digest,parse:true};}catch(e){return {attribute:v.attribute,digest,parse:false,error:String(e)};}});
  r.cases.push({mode,labels,routes,network,errors,handlerEvents:captured.length,distinct:parses.length,parses});assert.deepEqual(errors,[]);assert(routes.every(x=>!x.error));assert(parses.length>0&&parses.every(x=>x.parse));
await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
