'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-229/office-live');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr229-live-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  previousMode=fs.existsSync(simulatorMode)?fs.readFileSync(simulatorMode):null;fs.rmSync(simulatorMode,{force:true});
  const officeLog=fs.openSync(path.join(out,'isolated-simulator.log'),'w');
  office=spawn('/usr/bin/python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/office_fixture.py')],{env,stdio:['ignore',officeLog,officeLog]});fs.closeSync(officeLog);
  const origin='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/v1/auth/me')).status===401)break;}catch{}await wait(50);}
  const secret=JSON.parse(fs.readFileSync(path.join(lab,'data/office-fixture/secrets.json'),'utf8'));
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1250},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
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
  const notices=[];page.on('dialog',d=>{notices.push(d.message());void d.accept();});r.dialogs=notices;
  const base=await state(), activeId=base.m.activePortfolioId, projectId=base.m.activeWorkspaceId, pf=base.m.portfolios.find(p=>p.id===activeId);
  const source=pf.pages.find(p=>!p.nspRepeat&&p.visualObjects.some(o=>o.nspBase==='hotelGrid'&&o.hotelContextId==='rr167-grid-context'));assert(source);
  const obj=source.visualObjects.find(o=>o.nspBase==='hotelGrid'), context=pf.nspDataControls.find(x=>x.id===obj.hotelContextId);assert.equal(obj.nspOptions.count,6);assert(obj.nspOptions.paginate);
  const selected=[1001,1002,1003,1004,1005,1006,1201,1202,1203], filter={logic:'and',children:[{field:'useInPortfolio',operator:'eq',value:true},{field:'id',operator:'in',value:selected}]};
  const qid='rr229-grid-actual-office-markers';base.m.globalQueries=[...(base.m.globalQueries||[]),{id:qid,name:'RR229 6+2 marked Grid projects',revision:'rr229-grid-marked-rev',entity:'projects',sort:'id',descending:false,filter}];
  Object.assign(obj.nspOptions,{fields:['name'],order:['name'],elementOrder:['name'],fontSize:14,cardH:120});
  Object.assign(context,{sourceKind:'query',sourceProfileId:qid,sourceProfileName:'RR229 6+2 marked Grid projects',dataMode:'live'});delete context.snapshot;
  pf.pages=pf.pages.filter(pg=>pg.nspRepeat?.sourcePageId!==source.id);obj.nspOptions.contextRecordIds=[];base.m.pages=pf.pages;const prepare=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.w.revision,payload:JSON.stringify(base.m)})});assert.equal(prepare.status,200,await prepare.text());
  await page.reload({waitUntil:'domcontentloaded'});await open();
  const side=page.locator('.pb-sidebar'), group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const row=c.locator('tr[data-row-key="'+projectId+'"]'), exp=row.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  const i=base.m.portfolios.findIndex(p=>p.id===activeId);await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(i).click();
  const editor=c.locator('[data-v13-editor]').first();await editor.waitFor();
  const all=async()=>{const x=await state();const p=x.m.portfolios.find(p=>p.id===activeId), source=p.pages.find(q=>q.id===sourceId);return {x,p,source,control:p.nspDataControls.find(v=>v.id===context.id),managed:p.pages.filter(v=>v.nspRepeat?.sourcePageId===sourceId)};};
  const sourceId=source.id;
  const baseChunks=[[...selected.slice(0,6)].map(String)];
  async function expect(groups,label){
   for(let j=0;j<250;j++){
    const r=await all(), objects=[r.source,...r.managed].map(p=>p.visualObjects.find(x=>x.nspBase==='hotelGrid'));
    if(JSON.stringify(objects.map(x=>x.nspOptions.contextRecordIds))===JSON.stringify(groups)&&r.control.snapshot?.records.length===groups.flat().length){
      assert.deepEqual(r.control.snapshot.records.map(x=>String(x.projectId)),groups.flat());assert.equal(r.managed.length+1,Math.ceil(groups.flat().length/6));
      const index=r.p.pages.findIndex(x=>x.id===sourceId);assert.deepEqual(r.p.pages.slice(index+1,index+1+r.managed.length).map(x=>x.id),r.managed.map(x=>x.id));
      await shot(label);return r;
    }
    await wait(100);
   }throw Error('Actual source did not reflow to '+label+'; '+JSON.stringify({notices,recordIds:(await all()).control.snapshot?.records.map(x=>x.projectId),groups:[(await all()).source,...(await all()).managed].map(p=>p.visualObjects.find(o=>o.nspBase==='hotelGrid')?.nspOptions.contextRecordIds)}));
  }
  const baseGrid=await expect(baseChunks,'05-six-marked-real-office-grid-one-page');
  const tray=page.getByRole('button',{name:context.name,exact:true}).filter({visible:true}).first();await tray.click({noWaitAfter:true});
  const panel=editor.locator('[data-nsp-control-properties]').first();
  if(!await panel.isVisible()){
   const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first(), tab=await prop.evaluateHandle(x=>x.closest('button'));assert(tab.asElement());await tab.asElement().press('Enter');
  }
  await panel.waitFor();const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  const refresh=panel.getByRole('button',{name:'Refresh',exact:true}).first();
  fs.writeFileSync(simulatorMode,JSON.stringify({logicWitness:true}));let [response]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-query/snapshot')),refresh.click()]);assert.equal(response.status(),200);
  const expanded=await expect([...baseChunks,['1201','1202']],'06-added-two-marked-one-unmarked-grid-two-pages');
  assert.equal((expanded.p.pages.find(x=>x.id===sourceId)).id,baseGrid.source.id);
  fs.writeFileSync(simulatorMode,JSON.stringify({}));[response]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-query/snapshot')),refresh.click()]);assert.equal(response.status(),200);
  const completed=await expect(baseChunks,'07-removed-two-marked-grid-one-page-again');
  const ed=new DatabaseSync(file,{readOnly:true});assert.deepEqual(ed.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(projectId,activeId).map(x=>x.Id),completed.p.pages.map(x=>x.id));assert.equal(ed.prepare('PRAGMA integrity_check').get().integrity_check,'ok');ed.close();
  r.cases.push({initial:baseChunks,afterMarkedAddition:[...baseChunks,['1201','1202']],afterMarkedRemoval:baseChunks,excludedUnmarked:'1203',fixedPageIDsPreserved:true,sqliteRevision:completed.x.w.revision});
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
