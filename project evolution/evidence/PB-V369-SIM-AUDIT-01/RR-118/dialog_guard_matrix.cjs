'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-118');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr118-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
  const projectHeading=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});await projectHeading.waitFor();
  const add=page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first();
  const prompt=page.getByRole('dialog',{name:'ورود مقدار',exact:true});
  await add.click();await prompt.waitFor();
  await prompt.getByRole('textbox').fill('RR118 CANCELLED QA draft');
  const dashboard=page.locator('.pb-sidebar [role=menuitem]').filter({hasText:/^داشبورد$/}).first();const nav=await dashboard.boundingBox();assert(nav);
  await page.mouse.click(nav.x+nav.width/2,nav.y+nav.height/2);
  await prompt.waitFor();assert(await projectHeading.isVisible());
  const unchanged=await json('/api/v1/workspace');assert.deepEqual([unchanged.revision,unchanged.payload],[initial.revision,initial.payload]);
  await page.screenshot({path:path.join(out,'busy-route-stays-at-prompt.png')});
  await prompt.getByRole('button',{name:'انصراف',exact:true}).click();await prompt.waitFor({state:'hidden'});
  const afterCancel=await json('/api/v1/workspace');assert.deepEqual([afterCancel.revision,afterCancel.payload],[initial.revision,initial.payload]);
  const restored=await page.waitForFunction(()=>{const root=document.querySelector('#portfolio-root').shadowRoot;return root.activeElement?.textContent?.includes('افزودن پروژه');},null,{timeout:800}).then(()=>true,()=>false);
  await add.click();await prompt.waitFor();const name='RR118 Confirmed QA project';await prompt.getByRole('textbox').fill(name);
  let release,arrived,matched=0;const gate=new Promise(resolve=>{release=resolve}), seen=new Promise(resolve=>{arrived=resolve});
  const delay=async route=>{if(route.request().method()==='PUT'){matched++;arrived();await gate;}await route.continue();};
  await page.route('**/api/v1/workspace',delay);
  const commit=prompt.getByRole('button',{name:'تأیید',exact:true});
  const networkAck=page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT');
  await commit.click();await Promise.race([seen,wait(6000).then(()=>{throw Error('No matching routed workspace write');})]);
  try{
   const pending=await json('/api/v1/workspace');assert.deepEqual([pending.revision,pending.payload],[initial.revision,initial.payload]);
   await page.mouse.click(nav.x+nav.width/2,nav.y+nav.height/2);
   const stillPending=await json('/api/v1/workspace');assert.deepEqual([stillPending.revision,stillPending.payload],[initial.revision,initial.payload]);assert.equal(matched,1);
   await page.screenshot({path:path.join(out,'response-pending-no-write-yet.png')});
  }finally{release();}
  const write=await networkAck;assert.equal(write.status(),200);await page.unroute('**/api/v1/workspace',delay);
  await dashboard.click();const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(!await dash.isVisible()){await projectHeading.waitFor();}else await openProjectsAgain();
  async function openProjectsAgain(){await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await projectHeading.waitFor();}
  const row=page.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})});await row.waitFor();
  let beforeDelete=await json('/api/v1/workspace');assert(beforeDelete.revision>initial.revision);
  const deleteClick=row.locator('button').filter({hasText:/^حذف$/});
  await deleteClick.click();
  const confirmText=page.getByText(new RegExp('پروژه.*'+name+'.*پایگاه داده'));
  await confirmText.waitFor({timeout:6000});
  const confirm=page.locator('.ant-popconfirm:visible').filter({has:confirmText}).last();await confirm.waitFor();
  await page.screenshot({path:path.join(out,'destructive-confirmation-before-cancel.png')});
  const holding=await json('/api/v1/workspace');assert.deepEqual([holding.revision,holding.payload],[beforeDelete.revision,beforeDelete.payload]);
  await confirm.getByRole('button',{name:'انصراف',exact:true}).click();
  const cancelled=page.getByRole('dialog',{name:'حذف پروژه لغو شد',exact:true});await cancelled.waitFor();
  await page.screenshot({path:path.join(out,'destructive-confirmation-dismissed.png')});
  await cancelled.getByRole('button',{name:'بستن',exact:true}).click();await cancelled.waitFor({state:'hidden'});
  const final=await json('/api/v1/workspace');assert.deepEqual([final.revision,final.payload],[beforeDelete.revision,beforeDelete.payload]);
  assert(await row.isVisible());await page.screenshot({path:path.join(out,'destructive-cancel-project-preserved.png')});
  await deleteClick.click();await confirm.waitFor();
  const deleteCalls=[];page.on('response',resp=>{if(new URL(resp.url()).pathname==='/api/v1/projects/delete')deleteCalls.push(resp.status());});
  await confirm.getByRole('button',{name:'حذف',exact:true}).click();
  const success=page.getByRole('dialog',{name:'حذف پروژه تکمیل شد',exact:true});await success.waitFor({timeout:12000});
  await page.screenshot({path:path.join(out,'destructive-confirmed-exactly-once.png')});
  assert.deepEqual(deleteCalls,[200]);
  const removed=await json('/api/v1/workspace');assert.equal(removed.revision,final.revision+1);
  assert.equal((await json('/api/v1/projects')).filter(x=>x.name===name).length,0);
  const stableNames=(await json('/api/v1/projects')).map(x=>x.name);assert.deepEqual(stableNames.slice().sort(),projects.map(x=>x.name).sort());
  await success.getByRole('button',{name:'بستن',exact:true}).click();await success.waitFor({state:'hidden'});
  r.cases.push({promptNoWrite:true,cancelNoWrite:true,routeBlockedDuringPrompt:true,focusRestored:restored,pendingNoWrite:true,confirmedStatus:write.status(),confirmedRequestCount:matched,destructiveCancelPreserved:true,confirmedDeleteCalls:deleteCalls,pinnedWorkspacePayloadWithDelayedWrite:true});
  r.stale={};
  await add.click();await prompt.waitFor();
  const staleName='RR118 stale QA draft';await prompt.getByRole('textbox').fill(staleName);
  const competitor=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:removed.revision,payload:removed.payload})});
  assert.equal(competitor.status,200);const winner=await json('/api/v1/workspace');assert.equal(winner.revision,removed.revision+1);
  const staleAck=page.waitForResponse(re=>new URL(re.url()).pathname==='/api/v1/workspace'&&re.request().method()==='PUT');
  await prompt.getByRole('button',{name:'تأیید',exact:true}).click();const rejected=await staleAck;
  assert.equal(rejected.status(),409);const stable=await json('/api/v1/workspace');assert.deepEqual([stable.revision,stable.payload],[winner.revision,winner.payload]);
  r.stale={competitor:200,rejected:409,unchangedAfterConflict:true,revision:stable.revision};await page.screenshot({path:path.join(out,'stale-confirmation-rejected.png')});
  assert.deepEqual(errors,['Failed to load resource: the server responded with a status of 409 (Conflict)']);r.browserConsole=errors;await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
