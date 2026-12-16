'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-210');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr210-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const c=page.locator('.pb-content');
  const open=async()=>{
   const heading=c.getByRole('heading',{name:'NSPOffice Connection',exact:true});
   if(await heading.isVisible())return;
   const side=page.locator('.pb-sidebar');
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
  const fixed=['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','executedSystems'];
  const exactGrid=['شناسه','کد پروژه','نام پروژه','نام هتل / ملک','نام خروجی رزومه','کشور','استان','شهر','تعداد ستاره','سال رزومه'];
  const fixture=JSON.parse(prior.payload);
  const original=fixture.globalQueries.find(x=>x.name==='Profile 1');assert(original);
  // This registered test uses a pre-existing related profile configuration,
  // because the current ordinary new-Project screen doesn't author joins.
  const id='query-'+require('node:crypto').randomUUID(),revision=require('node:crypto').randomUUID();
  const relatedName='RR210 synthetic related detail';
  fixture.globalQueries.push({...original,id,revision,name:relatedName,relationMode:'related',relationLogic:'and',selections:[...original.selections,{entity:'persons',sort:'id',descending:false,fields:['id','displayName'],filter:{field:'id',operator:'eq',value:2001}},{entity:'companies',sort:'id',descending:false,fields:['id','displayName'],filter:{field:'id',operator:'eq',value:3001}}]});
  const seeded=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:prior.revision,payload:JSON.stringify(fixture)})});assert.equal(seeded.status,200);
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading').first().waitFor();await open();await waitText(/Configured/);
  await c.getByRole('button',{name:'Open Data Query Builder',exact:true}).first().click();
  const records=[];
  await page.route(u=>u.pathname==='/api/v1/office-query/preview',async route=>{
    const real=await route.fetch({maxRetries:0});records.push({status:real.status(),body:await real.json(),request:route.request().postDataJSON()});await route.fulfill({response:real});
  });
  const dialog=()=>page.getByRole('dialog').filter({hasText:/پیش‌نمایش کوئری ذخیره‌شده/}).first();
  const results=()=>dialog().locator('section[aria-label="نتیجه پیش‌نمایش"]');
  const openSaved=async id=>{
   const row=c.locator('tr[data-row-key="'+id+'"]');await row.waitFor();
   await row.locator('button').filter({hasText:/^پیش‌نمایش$/}).first().click();await dialog().waitFor();await results().waitFor();
  };
  const close=async()=>{await dialog().locator('button').filter({hasText:/^انصراف$/}).first().click();await dialog().waitFor({state:'hidden'});};
  const expand=async(id,ctx)=>{
   const row=results().locator('tr[data-row-key="'+id+'"]');const button=row.locator('button.ant-table-row-expand-icon');await button.waitFor();await button.click();
   const detail=row.locator('xpath=following-sibling::tr[1]');await detail.getByText('توضیحات',{exact:true}).waitFor();await detail.getByText('سیستم‌های اجراشده',{exact:true}).waitFor();await shot(ctx);return detail;
  };
  const projection=(rec,extras=[])=>{
   assert.equal(rec.status,200);assert.deepEqual(rec.request.fields,fixed);
   const keys=[...fixed,...extras].sort();assert(rec.body.items.every(x=>JSON.stringify(Object.keys(x).sort())===JSON.stringify(keys)));
  };
  const headers=async()=>results().locator('thead th').evaluateAll(xs=>[...new Set(xs.map(x=>(x.textContent||'').trim()).filter(Boolean))]);
  await openSaved(original.id);projection(records.at(-1));assert.deepEqual(await headers(),exactGrid);
  await shot('05-fixed-table-projection');
  const normal=await expand('1001','06-actual-present-description-and-system-details');
  await normal.getByText('Synthetic project 1',{exact:true}).waitFor();
  for(const label of records.at(-1).body.items.find(z=>z.id==='1001').executedSystems.map(x=>x.name))await normal.getByText(label,{exact:true}).waitFor();
  await close();
  fs.writeFileSync(simulatorMode,JSON.stringify({missing:true}));await openSaved(original.id);projection(records.at(-1));
  const row=records.at(-1).body.items.find(x=>x.id==='1001');assert.equal(row.description,'');assert.deepEqual(row.executedSystems,[]);
  const no=await expand('1001','07-actual-missing-optional-detail-placeholders');
  assert.equal(await no.getByText('—',{exact:true}).count(),2);await close();fs.rmSync(simulatorMode,{force:true});
  await openSaved(id);projection(records.at(-1),['relatedPersons','relatedCompanies']);assert.deepEqual(await headers(),exactGrid);
  assert.deepEqual(records.at(-1).body.items.map(x=>x.id),['1001']);
  const rel=await expand('1001','08-actual-person-company-and-roles-details');
  for(const name of ['اشخاص مرتبط','شرکت‌های مرتبط'])await rel.getByText(name,{exact:true}).waitFor();
  assert.match(await rel.innerText(),/QA Person Alpha/);assert.match(await rel.innerText(),/QA Company Alpha/);assert.match(await rel.innerText(),/designer/);assert.match(await rel.innerText(),/supplier/);
  const after=await json('/api/v1/workspace');assert.equal(after.revision,prior.revision+1);assert.equal(JSON.parse(after.payload).globalQueries.length,fixture.globalQueries.length);
  r.cases.push({fixedGrid:exactGrid,basicProjection:fixed,relatedExtras:['relatedPersons','relatedCompanies'],missingOptionalPlaceholders:2,rawHttpRows:records.map(z=>({status:z.status,count:z.body.items.length,keys:Object.keys(z.body.items[0]),project1001:z.body.items.find(y=>y.id==='1001')})),fixtureOnlyRevision:after.revision});
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
