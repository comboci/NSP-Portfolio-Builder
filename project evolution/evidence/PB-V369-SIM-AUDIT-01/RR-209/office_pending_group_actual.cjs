'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-209');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr209-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const fixture=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'))).office;
  const eligible=fixture.oracle.eligible_ids, title='RR209 pending/group audit';
  await c.getByRole('button',{name:'Open Data Query Builder',exact:true}).first().click();
  await c.locator('button').filter({hasText:/کوئری جدید/}).first().click();
  const modal=()=>page.getByRole('dialog').filter({hasText:/کوئری جدید|ویرایش کوئری/}).first();
  const q=modal();await q.waitFor();await q.getByText('پروژه‌ها: متصل',{exact:true}).waitFor();await q.locator('input').first().fill(title);
  const comp=()=>q.locator('.pb-condition-composer'),table=()=>q.locator('.pb-condition-group');
  const select=async(control,label)=>{
   await control.press('ArrowDown');await control.fill(label);
   const item=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(label)+']').last();await item.waitFor();await control.press('Enter');
  };
  const field=label=>select(comp().locator('.ant-select').nth(0).getByRole('combobox'),label);
  const setStars=v=>select(comp().locator('.ant-select').nth(2).getByRole('combobox'),v);
  const add=()=>comp().locator('button').filter({hasText:/افزودن گروه با شرط|افزودن شرط|ثبت ویرایش شرط/}).first().click();
  const leaves=x=>x?.children?x.children.flatMap(leaves):x?[x]:[];
  const preview=async(n,expectedIds)=>{
   const [wire]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-query/preview')),q.locator('button').filter({hasText:/پیش‌نمایش/}).last().click()]);
   assert.equal(wire.status(),200);
   const rows=q.locator('section[aria-label="نتیجه پیش‌نمایش"] tr[data-row-key]');
   for(let i=0;i<55&&await rows.count()!==expectedIds.length;i++)await wait(55);
   const actual=await rows.evaluateAll(nodes=>nodes.map(z=>Number(z.dataset.rowKey)));assert.deepEqual(actual,expectedIds);
   const filter=wire.request().postDataJSON().filter;r.cases.push({case:n,actual,filter});await shot(n);return filter;
  };
  const saveQ=async()=>{
   const [r]=await Promise.all([page.waitForResponse(exact('PUT','/api/v1/workspace')),q.locator('button').filter({hasText:/ذخیره کوئری/}).first().click()]);assert.equal(r.status(),200);await q.waitFor({state:'hidden'});
   const canonical=await json('/api/v1/workspace'),profile=JSON.parse(canonical.payload).globalQueries.find(z=>z.name===title);assert(profile);
   const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload,canonical.payload);db2.close();
   return {profile,revision:canonical.revision};
  };
  const openExisting=async id=>{
   const r=c.locator('tr[data-row-key="'+id+'"]');await r.locator('button').filter({hasText:/^ویرایش$/}).first().click();
   await q.waitFor();await q.getByText('پروژه‌ها: متصل',{exact:true}).waitFor();
  };
  await field('تعداد ستاره');await setStars('5');await shot('05-typed-but-not-added');
  const first=await preview('06-pending-not-applied',eligible);
  assert.deepEqual(leaves(first).map(x=>x.field),['useInPortfolio']);
  const initialSaved=await saveQ();assert.deepEqual(leaves(initialSaved.profile.filter).map(x=>x.field),['useInPortfolio']);await shot('07-pending-does-not-persist');
  await openExisting(initialSaved.profile.id);
  fs.writeFileSync(simulatorMode,JSON.stringify({logicWitness:true}));
  const expanded=[...eligible,1201,1202];await table().locator('button').filter({hasText:/^گروه جدید$/}).first().click();
  const empty=await preview('08-empty-pending-group-is-not-sent',expanded);assert.deepEqual(leaves(empty).map(x=>x.field),['useInPortfolio']);
  await field('شهر');await comp().locator('.ant-form-item').nth(2).getByRole('combobox').fill('مشهد');
  await add();const nested=q.locator('.pb-condition-group .pb-condition-group').first();await nested.getByText('مشهد',{exact:true}).waitFor();await shot('09-new-group-committed-valid-child');
  await nested.locator('button').filter({hasText:/افزودن شرط به این گروه/}).click();
  await field('تعداد ستاره');await setStars('5');await add();
  const five=nested.locator('tr').filter({hasText:/تعداد ستاره/}).first();await five.getByText('5',{exact:true}).waitFor();
  await five.locator('button').filter({hasText:/^ویرایش$/}).click();await setStars('3');
  await comp().locator('button').filter({hasText:/^انصراف$/}).click();await five.getByText('5',{exact:true}).waitFor();
  await preview('10-canceled-edit-keeps-five',fixture.oracle.mashhad_five_star_ids);
  await five.locator('button').filter({hasText:/^ویرایش$/}).click();await setStars('3');await add();
  await preview('11-edited-nested-star-is-three',[1201]);
  const savedNested=await saveQ();assert(savedNested.profile.filter.children.some(x=>x.logic==='and'&&x.children.some(k=>k.field==='hotelStars'&&k.value===3)));
  await openExisting(savedNested.profile.id);await preview('12-reopened-group-still-exact',[1201]);
  const remove=async label=>{
   const r=table().locator('tr').filter({hasText:label}).first();await r.locator('button:has(svg[data-icon=delete])').click();
   const popup=page.locator('.ant-popconfirm:visible').first();await popup.waitFor();await popup.locator('button').filter({hasText:/^حذف$/}).last().click();
  };
  await remove(/تعداد ستاره/);await preview('13-nested-remove-retains-city',[...fixture.oracle.mashhad_ids,1201]);
  await remove(/مشهد/);assert.equal(await nested.count(),0);const cleared=await preview('14-empty-group-pruned',expanded);
  assert.deepEqual(leaves(cleared).map(x=>x.field),['useInPortfolio']);const final=await saveQ();assert.deepEqual(leaves(final.profile.filter).map(x=>x.field),['useInPortfolio']);
  r.persistence={initial:initialSaved,nested:savedNested,pruned:final};
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
