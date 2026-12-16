'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-247',process.argv[3]?'resume-'+process.argv[3]:'');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,office,previousMode;const simulatorMode=path.join(lab,'data/office-fixture/mode.json');
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr247-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  let expectedProjectCounts;
  if(mode==='empty'){
   Object.assign(old,{projectRegistryEmpty:true,projectWorkspaces:[],portfolios:[],pages:[],templates:[],activePortfolioId:null});
   db.exec('PRAGMA foreign_keys=ON; BEGIN; DELETE FROM PB_Page; DELETE FROM PB_Portfolio; DELETE FROM PB_Project;');db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));db.exec('COMMIT;');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);expectedProjectCounts=[0,0,0,0];
  }else{
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),2);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expectedProjectCounts=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expectedProjectCounts[0],3);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  previousMode=fs.existsSync(simulatorMode)?fs.readFileSync(simulatorMode):null;fs.rmSync(simulatorMode,{force:true});
  const officeLog=fs.openSync(path.join(out,'isolated-simulator.log'),'w');
  office=spawn('/usr/bin/python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/rr226_office_fixture.py')],{env,stdio:['ignore',officeLog,officeLog]});fs.closeSync(officeLog);
  const origin='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/v1/auth/me')).status===401)break;}catch{}await wait(50);}
  const secret=JSON.parse(fs.readFileSync(path.join(lab,'data/office-fixture/secrets.json'),'utf8'));
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');r.version=health.version;
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expectedProjectCounts[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1250},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(60000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const c=page.locator('.pb-content');
  const open=async(pg=page)=>{
   const heading=pg.locator('.pb-content').getByRole('heading',{name:'NSPOffice Connection',exact:true});
   if(await heading.isVisible())return;
   const side=pg.locator('.pb-sidebar');
   let action=side.getByText(/^(تنظیمات و داده‌ها|تنظیمات و پشتیبان‌گیری)$/).filter({visible:true}).first();
   const groups=side.locator('.ant-menu-submenu-title');
   for(let i=0;i<await groups.count()&&!await action.isVisible();i++){
    const g=groups.nth(i);if(await g.getAttribute('aria-expanded')!=='true')await g.click();
   }
   await action.click();await heading.waitFor();
  };
  const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  await open();
  const originInput=c.getByPlaceholder('http://localhost:8085').first(),pwd=c.locator('input[type=password]:visible').first();
  const user=originInput.locator('xpath=ancestor::*[count(.//input[@type="password"])=1][1]').locator('input').filter({visible:true}).nth(1);
  const test=c.getByRole('button',{name:'Test Connection',exact:true}),save=c.getByRole('button',{name:'Save',exact:true});
  const waitText=rx=>c.getByText(rx).filter({visible:true}).first().waitFor();
  await waitText(/Not Connected/);await originInput.fill(origin);await user.fill(secret.username);await pwd.fill(secret.password);
  assert.equal(await pwd.getAttribute('type'),'password');await shot('01-real-settings-ready-masked');
  const exact=(method,endpoint)=>x=>x.request().method()===method&&new URL(x.url()).pathname===endpoint;
  const replies=[];
  await page.route(u=>u.pathname.startsWith('/api/v1/office-connection'),async route=>{
   const method=route.request().method();
   if(method!=='POST'&&method!=='PUT'){await route.continue();return;}
   const real=await route.fetch({maxRetries:0});replies.push({method,status:real.status(),json:await real.json()});await route.fulfill({response:real});
  });
  const [tested]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-connection/test')),test.click()]);assert.equal(tested.status(),200);
  const t=replies.find(x=>x.method==='POST').json;assert(t.authenticated&&!t.saved);await waitText(/Connected · Test only/);
  assert.equal(await pwd.inputValue(),secret.password);
  assert(!fs.existsSync(path.join(data,'office-connection/connection.json')));
  await shot('02-real-test-only-password-retained-masked');
  const [saved]=await Promise.all([page.waitForResponse(exact('PUT','/api/v1/office-connection')),save.click()]);assert.equal(saved.status(),200);
  const yes=replies.find(x=>x.method==='PUT').json;assert(yes.authenticated&&yes.saved&&/^[a-f0-9]{64}$/.test(yes.connectionId));
  await waitText(/Connected · Saved/);assert.equal(await pwd.inputValue(),'');await shot('03-real-save-password-cleared');
  const configPath=path.join(data,'office-connection/connection.json'),bytes=fs.readFileSync(configPath);
  assert(!bytes.includes(Buffer.from(secret.password)));const props=JSON.parse(bytes);assert(!('password'in props));
  assert.equal(fs.statSync(configPath).mode&0o777,0o600);
  const prior=await json('/api/v1/workspace');assert.deepEqual([prior.revision,prior.payload],[initial.revision,initial.payload]);
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading').first().waitFor();await open();await waitText(/Configured/);
  assert.equal(await pwd.inputValue(),'');assert.equal(await user.inputValue(),secret.username);assert.equal(await originInput.inputValue(),origin+'/');
  const api=await json('/api/v1/office-connection');assert(api.configured&&api.passwordSet&&api.connectionId===yes.connectionId);
  assert(!JSON.stringify(api).includes(secret.password));assert(!errors.some(e=>e.includes(secret.password)));assert.deepEqual(errors,[]);
  await shot('04-real-reload-saved-identity-and-empty-password');
  const state=async()=>{const w=await json('/api/v1/workspace');return {w,m:JSON.parse(w.payload)};};
  const base=await state(), q=base.m.globalQueries.find(x=>x.name==='Profile 1');assert(q);
  const id=base.m.activeWorkspaceId,pfId=base.m.activePortfolioId,idx=base.m.portfolios.findIndex(x=>x.id===pfId);assert(idx>=0);
  const boundId=p=>p.portfolios.find(x=>x.id===pfId)?.nspDataControls||[];
  const editor=page.locator('.pb-content [data-v13-editor]').first(), panel=editor.locator('[data-nsp-control-properties]').first();
  async function enterPortfolio(){
   if(await editor.isVisible())return;
   const dash=c.locator('button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).first();
   if(await dash.isVisible())await dash.click();else{
    const side=page.locator('.pb-sidebar'), act=side.getByText('پروژه‌ها',{exact:true}).filter({visible:true}).first();
    const groups=side.locator('.ant-menu-submenu-title');
    for(let i=0;i<await groups.count()&&!await act.isVisible();i++){if(await groups.nth(i).getAttribute('aria-expanded')!=='true')await groups.nth(i).click();}
    await act.click();
   }
   const row=c.locator('tr[data-row-key="'+id+'"]'), exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(idx).click();await editor.waitFor();
  }
  await enterPortfolio();
  const until=async(fn,label)=>{for(let i=0;i<120;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
  const current=async()=>(await state()).m.portfolios.find(x=>x.id===pfId).nspDataControls.find(x=>x.id===control.id);
  const control=base.m.portfolios.find(x=>x.id===pfId).nspDataControls.find(x=>x.name==='RR221 Hotel Context Five Stars');assert(control);
  assert.equal(control.sourceProfileId,q.id);assert.equal(control.dataMode,'live');assert(control.snapshot);
  const tray=page.getByRole('button',{name:control.name,exact:true}).filter({visible:true}).last();
  const snapshotHttp=resp=>resp.request().method()==='POST'&&new URL(resp.url()).pathname==='/api/v1/office-query/snapshot';
  const receipts=[];await page.route(u=>u.pathname==='/api/v1/office-query/snapshot',async route=>{const raw=route.request().postDataJSON();const response=await route.fetch({maxRetries:0});receipts.push({status:response.status(),queryId:raw.profileId,queryRevision:raw.revision,body:await response.json()});await route.fulfill({response});});
  await tray.click();
  if(!await panel.isVisible()){
   const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first(), tab=await prop.evaluateHandle(n=>n.closest('button'));assert(tab.asElement());await tab.asElement().press('Enter');
  }
  await panel.waitFor();const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  const proofShot=async label=>{await panel.getByText(/^Record Count:/).last().evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot(label);};
  const devtools=await ctx.newCDPSession(page);await devtools.send('Performance.enable');
  const onWire=new Set();let completed=0;
  page.on('request',request=>{if(new URL(request.url()).origin===url)onWire.add(request);});
  const remove=request=>{if(onWire.delete(request))completed++;};page.on('requestfinished',remove);page.on('requestfailed',remove);
  const measure=async()=>{
   await devtools.send('HeapProfiler.collectGarbage');
   const vals=Object.fromEntries((await devtools.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
   return {retainedJSHeapBytes:vals.JSHeapUsedSize,nodes:vals.Nodes,listeners:vals.JSEventListeners,documents:vals.Documents,onWire:onWire.size,nodeActiveHandles:process.getActiveResourcesInfo().reduce((o,k)=>(o[k]=(o[k]||0)+1,o),{})};
  };
  async function showControl(){
   await enterPortfolio();await tray.click({noWaitAfter:true});
   if(!await panel.isVisible()){
    const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first(),tab=await prop.evaluateHandle(n=>n.closest('button'));
    await tab.asElement().press('Enter');
   }
   await panel.waitFor();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();
   if(await pin.count()&&!(await panel.isVisible()))await pin.click({noWaitAfter:true});
  }
  const refresh=panel.getByRole('button',{name:'Refresh',exact:true}).first(), load=panel.getByRole('button',{name:'Load Images',exact:true}).first();
  const expected=(await current()).snapshot.records.map(x=>String(x.projectId));assert.equal(expected.length,40);assert.equal(new Set(expected).size,40);
  const before=await state();await until(async()=>await load.isEnabled(),'baseline loaded and idle');await load.click({noWaitAfter:true});
  await panel.getByText(/^Images: 40 \/ 40$/).last().waitFor({timeout:90000});await until(async()=>await load.isEnabled(),'initial media and query quiet');
  const first=await current(), roleSet=first.snapshot.records.find(x=>String(x.projectId)==='1001').hotelImages;assert.equal(Object.keys(roleSet).length,4);
  r.profileId=q.id;r.baseline=await measure();await proofShot('05-actual-baseline-query-and-images');
  const imageReceipts=[];page.on('response',response=>{const u=new URL(response.url());if(u.origin===url&&['/api/v1/office-query/project-images','/api/v1/office-query/project-image'].includes(u.pathname))imageReceipts.push([u.pathname,response.status(),u.searchParams.get('projectId')]);});
  const startCycle=Number(process.argv[3]||1);assert(startCycle>=1&&startCycle<=30);
  for(let i=startCycle;i<=30;i++){
   const prefix=String(i).padStart(2,'0'),queryFault=i%10===5,imageFault=i%10===8,reenter=i%5===0;
   if(reenter){
    const side=page.locator('.pb-sidebar');
    await side.locator('[role=menuitem]').filter({hasText:/^داشبورد$/}).first().click({noWaitAfter:true});
    await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
    await proofShotRoute(prefix+'-route-switch-dashboard');
    await showControl();
   }
   await until(async()=>await refresh.isEnabled(),'stable before '+prefix);
   const old=await current(), previousLoadedAt=old.snapshot.loadedAt;
   fs.writeFileSync(simulatorMode,JSON.stringify(queryFault?{faultRoute:'/api/v1/portfolio/query/projects',faultStatus:503}:{}));
   const part=q.parts?.find(x=>x.entity==='projects')||q;
   const preview=await page.request.post(url+'/api/v1/office-query/preview',{headers:{'X-NSP-Write':'1'},data:{entity:'projects',profileId:q.id,revision:q.revision,filter:part.filter,sort:part.sort,descending:!!part.descending,page:1,connectionId:yes.connectionId}});
   const previewBody=await preview.json();
   if(queryFault)assert(preview.status()>=400);
   else{assert.equal(preview.status(),200,JSON.stringify(previewBody));assert.deepEqual(previewBody.items.map(x=>String(x.id)),expected);}
   const confirm=page.waitForResponse(snapshotHttp);await refresh.click({noWaitAfter:true});const receipt=await confirm;
   if(queryFault){
    assert(receipt.status()>=400);await until(async()=>await refresh.isEnabled(),'503 fresh error settled');
    assert.deepEqual((await current()).snapshot,old.snapshot);
   }else{
    assert.equal(receipt.status(),200);
    await until(async()=>{const x=await current();return Date.parse(x.snapshot.loadedAt)>Date.parse(previousLoadedAt)?x:null;},'exact changed timestamp for independent refresh');
   }
   await proofShot(prefix+'-real-' +(queryFault?'controlled-query-error':'healthy-refresh'));
   const refreshed=await current();assert.deepEqual(refreshed.snapshot.records.map(x=>String(x.projectId)),expected);assert.equal(refreshed.snapshot.source.connectionId,yes.connectionId);
   fs.writeFileSync(simulatorMode,JSON.stringify(imageFault?{faultRoute:'/api/v1/projects/1001/images/files/10011',faultStatus:404}:{}));
   const start=imageReceipts.length;await until(async()=>await load.isEnabled(),'ready for real media load');await load.click({noWaitAfter:true});
   await until(()=>imageReceipts.length>start,'actual current image requests started');await until(async()=>await load.isEnabled(),'latest actual image batch idle');
   const imageState=await current(), media=imageState.snapshot.records.find(x=>String(x.projectId)==='1001').hotelImages;
   const progress=await panel.getByText(/^Images:/).last().innerText();
   if(imageFault){assert.match(progress,/Failed:/);assert.deepEqual(media,refreshed.snapshot.records.find(x=>String(x.projectId)==='1001').hotelImages);}
   else{assert.match(progress,/40 \/ 40/);assert.deepEqual(media,roleSet);}
   await proofShot(prefix+'-real-'+(imageFault?'missing-media-handled':'images-complete'));
   await until(()=>onWire.size===0,'all actual page network finished before metric');
   r.cases.push({i,preview:preview.status(),refresh:receipt.status(),queryFault,imageFault,routeSwitch:reenter,images:progress,imageResponses:imageReceipts.slice(start).length,completedResources:completed,metrics:await measure()});
   fs.writeFileSync(path.join(out,'running-results.json'),JSON.stringify(r,null,2)+'\n');
  }
  async function proofShotRoute(label){await shot(label);}
  const final=await state(),dbCheck=new DatabaseSync(file,{readOnly:true}), disk=dbCheck.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
  assert.equal(disk.Revision,final.w.revision);assert.equal(dbCheck.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.deepEqual(dbCheck.prepare('PRAGMA foreign_key_check').all(),[]);dbCheck.close();
  assert.deepEqual(final.m.globalQueries,before.m.globalQueries);assert.deepEqual(final.m.projectWorkspaces,before.m.projectWorkspaces);
  r.sqliteFinalRevision=final.w.revision;r.metricsScope='GC-forced sampled CDP/Node transport and tracked pending browser requests; no claim to instrument arbitrary native OS sockets or all timers';
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
