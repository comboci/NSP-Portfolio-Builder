'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{createHash}=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const stars=Number(process.argv[3]);assert([3,5].includes(stars));const rr=stars===5?'RR-235':'RR-236';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output',rr);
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr'+rr.slice(3)+'-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  if(false){
   // Equivalent typed Hotel View fixture, no proprietary cover graphics or media.
   const pf=old.portfolios.find(x=>x.id==='00d2d507-b184-526d-8a43-5cfede83264e');assert(pf);
   const seedTail=pf.pages[3].visualObjects.find(x=>x.id==='live-featured-hotel');assert(seedTail);
   pf.pages=pf.pages.map((pg,i)=>({id:pg.id,title:i<3?'RR228 fixed synthetic intro '+(i+1):'RR228 dynamic synthetic Hotel View',image:'',body:'',chartLabels:'',chartValues:'',pageStyleOverrides:{paperSize:'A4',orientation:'landscape'},visualObjects:i<3?[{id:'rr228-fixed-'+(i+1),type:'text',name:'Intro '+(i+1),text:'Fixed synthetic introduction '+(i+1),x:45,y:45,w:600,h:70,fontSize:28,direction:'ltr',background:'transparent',color:'#152638',locked:false,visible:true}]:[{...seedTail,nspDefinitionId:'nsp-hotel-view',nspOptions:{paginate:true,contextRecordIds:[]},x:15,y:15,w:850,h:570,layerId:'',groupId:'',blockId:'',locked:false}],layers:[],layerOrder:[],objectOrder:[],designMode:'independent',locked:false,contentLocked:false}));
   old.pages=pf.pages;old.imageLibrary=[];old.imageAlbums=[];old.customComponents=[];old.title='RR228 Synthetic Pagination Fixture';
   db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));r.fixtureKind='explicit synthetic layout; not genuine original visual acceptance';
  }else r.fixtureKind='genuine previously imported Resume 3 V361 layout';
  let expected;
  if(mode==='empty'){
   Object.assign(old,{projectRegistryEmpty:true,projectWorkspaces:[],portfolios:[],pages:[],templates:[],activePortfolioId:null});
   db.exec('PRAGMA foreign_keys=ON; BEGIN; DELETE FROM PB_Page; DELETE FROM PB_Portfolio; DELETE FROM PB_Project;');db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));db.exec('COMMIT;');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);expected=[0,0,0,0];
  }else{
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),3);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],4);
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:2660,height:1450},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(45000);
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
  const base=await state(), m=base.m, pid='00d2d507-b184-526d-8a43-5cfede83264e', wid='b0fe9a1a-3c52-54c1-8965-d66d0fb4cd69', qid='query-862be455-274f-58c3-abf0-7230046d48b0';
  assert.equal(m.activeWorkspaceId,wid);assert.equal(m.activePortfolioId,pid);const originPortfolio=m.portfolios.find(p=>p.id===pid);
  assert.equal(originPortfolio.pages.length,4);const pageIds=originPortfolio.pages.map(p=>p.id);
  const originalSourcePage=originPortfolio.pages.at(-1), sourceObject=originalSourcePage.visualObjects.find(x=>x.id==='live-featured-hotel');assert(sourceObject.nspOptions.paginate);
  const V=sourceObject.nspOptions, derivedCapacity=sourceObject.nspBase==='hotelView'&&V.paginate===true?1:0;assert.equal(derivedCapacity,1);
  const ctxId=sourceObject.hotelContextId, storedQuery=m.globalQueries.find(x=>x.id===qid);assert(storedQuery);
  const fixture=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'),'utf8')).office.oracle;
  const expectedIds=fixture[stars===5?'five_star_ids':'three_star_ids'].map(String), expectedPages=3+Math.ceil(expectedIds.length/derivedCapacity), hash=()=>createHash('sha256').update(fs.readFileSync(seed)).digest('hex'), originalSeedHash=hash();
  const q={entity:storedQuery.entity,sort:storedQuery.sort,descending:storedQuery.descending,id:'query-resume3-rr'+rr.slice(3)+'-star-variant',revision:'rr'+rr.slice(3)+'-variant-1',name:'Resume 3 LAB only · '+stars+' star',filter:{logic:'and',children:[storedQuery.filter,{field:'hotelStars',operator:'eq',value:stars}]}};
  m.globalQueries=[...m.globalQueries,q];const fixtureWrite=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.w.revision,payload:JSON.stringify(m)})});assert.equal(fixtureWrite.status,200);
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('.pb-sidebar').first().waitFor();
  const sidebar=page.locator('.pb-sidebar'), group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
  if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const pr=c.locator('tr[data-row-key="'+wid+'"]'), exp=pr.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await shot('05-original-project-ready-in-native-projects');
  await pr.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click({noWaitAfter:true});const editor=c.locator('[data-v13-editor]').first();await editor.waitFor();
  const until=async(fn,label)=>{for(let i=0;i<250;i++){const v=await fn();if(v)return v;await wait(100);}throw Error(label);};
  const read=async()=>{const x=await state();return {...x,p:x.m.portfolios.find(p=>p.id===pid)};};
  await until(async()=>{const p=(await read()).p;return p.pages.length===43&&p.nspDataControls.find(x=>x.id===ctxId)?.snapshot?.records?.length===40;},'original auto refresh settled before changing source');
  const tray=editor.getByRole('button',{name:'Hotel Context - Resume 3',exact:true}).filter({visible:true}).first();
  await tray.click({button:'right',noWaitAfter:true});const menu=page.getByRole('menu',{name:'Data Context actions',exact:true}).first();await menu.waitFor();
  await menu.getByRole('menuitem',{name:'Set Data Source',exact:true}).click({noWaitAfter:true});
  const panel=editor.locator('[data-nsp-control-properties]').first();await panel.waitFor();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count()){try{await pin.press('Enter',{timeout:4500});}catch(e){r.pinTransient=String(e);}}
  const dropdown=panel.getByRole('combobox').nth(1);await until(async()=>dropdown.isEnabled(),'existing context idle before switching');
  await panel.getByText(storedQuery.name,{exact:true}).filter({visible:true}).last().evaluate(n=>n.scrollIntoView({block:'center'}));await shot('06-original-binding-before-disposable-variant');
  await dropdown.press('ArrowDown');await dropdown.fill(q.name);await page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(q.name)+']').last().waitFor();
  const generated=page.waitForResponse(x=>exact('POST','/api/v1/office-query/snapshot')(x)&&x.request().postDataJSON()?.profileId===q.id);
  await dropdown.press('Enter');const response=await generated;assert.equal(response.status(),200);
  const again=await until(async()=>{const x=await read();return x.p.pages.length===expectedPages&&x.p.nspDataControls.find(c=>c.id===ctxId)?.snapshot?.source?.profileId===q.id?x:null;},'exact variant returned and persisted');
  const context=again.p.nspDataControls.find(c=>c.id===ctxId);assert.equal(context.sourceKind,'query');assert.equal(context.dataMode,'live');assert.equal(context.snapshot.source.revision,q.revision);
  const snapshotRecordIds=context.snapshot.records.map(r=>String(r.projectId));assert.deepEqual(snapshotRecordIds,expectedIds);assert(context.snapshot.records.every(r=>r.stars===stars));
  const actual=again.p.pages.slice(3).map((pg,i)=>{
    if(i>0){assert.deepEqual([pg.nspRepeat.sourcePageId,pg.nspRepeat.sourceObjectId,pg.nspRepeat.contextId],[originalSourcePage.id,sourceObject.id,ctxId]);}
    const oid=i===0?sourceObject.id:pg.nspRepeat.identities.objects[sourceObject.id], o=pg.visualObjects.find(x=>x.id===oid);assert.equal(o.nspOptions.contextRecordIds.length,1);return String(o.nspOptions.contextRecordIds[0]);
  });
  assert.deepEqual(actual,expectedIds);assert.deepEqual(again.p.pages.slice(0,3),originPortfolio.pages.slice(0,3));
  assert.deepEqual(again.m.globalQueries.find(x=>x.id===storedQuery.id),storedQuery);assert.equal(hash(),originalSeedHash);
  const sql=new DatabaseSync(file,{readOnly:true}), scoped=sql.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(wid,pid).map(x=>x.Id);assert.deepEqual(scoped,again.p.pages.map(p=>p.id));assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);sql.close();
  await panel.getByText('Record Count: '+expectedIds.length,{exact:true}).last().evaluate(n=>n.scrollIntoView({block:'center'}));await shot('06a-exact-variant-bound-and-loaded');
  const capture=async(i)=>{
    const data=again.p.pages[i],sid='.v287-page-slot[data-v287-page="'+data.id+'"]',slot=editor.locator(sid).first(),paper=slot.locator(':scope>.v287-page-paper');
    await paper.waitFor();await paper.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));
    await editor.locator(sid+':is([data-v287-active="true"],[data-v287-ready="true"])').first().waitFor();
    const composed=await paper.evaluate(n=>[n.querySelectorAll('[data-v13-object-id]').length,n.style.width,n.style.height]);assert(composed[0]>0);assert(Number.parseFloat(composed[1])>0&&Number.parseFloat(composed[2])>0);
    const filename='07-rendered-page-'+String(i+1).padStart(2,'0')+'.png';
    await paper.screenshot({path:path.join(out,filename),animations:'disabled',timeout:60000});
    r.pageCaptures.push({ordinal:i+1,id:data.id,title:data.title,recordId:i<3?null:actual[i-3],renderedObjects:composed[0],width:composed[1],height:composed[2],filename});
  };
  r.pageCaptures=[];for(let i=0;i<again.p.pages.length;i++)await capture(i);
  assert.equal(r.pageCaptures.length,3+Math.ceil(actual.length/derivedCapacity));
  r.cases.push({originalArchiveScope:wid,portfolio:pid,untouchedFixedPages:3,totalPages:again.p.pages.length,continuations:again.p.pages.length-4,derivedCapacity,exactRecordIDs:actual,variantStars:stars,originalSeedHash,originalSeedUnchanged:true,queryFixturePrimedThroughApi:true,actualBindingFromUi:true,sqliteOrdinalExact:true});
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
