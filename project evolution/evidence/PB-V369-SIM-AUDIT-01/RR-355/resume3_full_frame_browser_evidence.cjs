'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-355',process.argv[3]==='--synthetic-layout'?'synthetic-layout':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr355-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  if(process.argv[3]==='--synthetic-layout'){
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
  const expectedIds=fixture.eligible_ids.map(String);
  const sidebar=page.locator('.pb-sidebar'), group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
  if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const pr=c.locator('tr[data-row-key="'+wid+'"]'), exp=pr.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await shot('05-original-project-ready-in-native-projects');
  await pr.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click({noWaitAfter:true});const editor=c.locator('[data-v13-editor]').first();await editor.waitFor();
  const until=async(fn,label)=>{for(let i=0;i<250;i++){const v=await fn();if(v)return v;await wait(100);}throw Error(label);};
  const read=async()=>{const x=await state();return {...x,p:x.m.portfolios.find(p=>p.id===pid)};};
  const first=await until(async()=>{const x=await read();return x.p.pages.length===fixture.expected_single_hotel_resume_pages?x:null;},'live pagination generates exact 43 pages');
  function match(x){
   assert.deepEqual(x.p.pages.slice(0,3).map(p=>p.id),pageIds.slice(0,3));
   assert.deepEqual(x.p.pages.slice(0,3),originPortfolio.pages.slice(0,3));
   assert.equal(x.p.pages[3].id,originalSourcePage.id);
   const continuation=x.p.pages.slice(4);assert.equal(continuation.length,39);
   const identifiers=x.p.pages.slice(3).map((p,i)=>{
    if(i>0){assert.deepEqual([p.nspRepeat.sourcePageId,p.nspRepeat.sourceObjectId,p.nspRepeat.contextId],[originalSourcePage.id,sourceObject.id,ctxId]);}
    const id=i===0?sourceObject.id:p.nspRepeat.identities.objects[sourceObject.id];
    const obj=p.visualObjects.find(o=>o.id===id);assert.equal(obj.nspOptions.contextRecordIds.length,1);return String(obj.nspOptions.contextRecordIds[0]);
   });
   assert.deepEqual(identifiers,expectedIds);assert.equal(new Set(x.p.pages.map(p=>p.id)).size,43);return identifiers;
  }
  const actual=match(first), tray=page.getByRole('button',{name:'Hotel Context - Resume 3',exact:true}).filter({visible:true}).first();await tray.click({noWaitAfter:true});
  const panel=editor.locator('[data-nsp-control-properties]').first();
  if(!await panel.isVisible()){
   const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first(), t=await prop.evaluateHandle(n=>n.closest('button'));assert(t.asElement());await t.asElement().press('Enter');
  }
  await panel.waitFor();const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  const refresh=panel.getByRole('button',{name:'Refresh',exact:true}).first();
  await panel.getByText('Record Count: 40',{exact:true}).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('06-live-forty-records-43-pages');
  await until(async()=>await refresh.isEnabled(),'available actual Refresh');const previousLoadedAt=first.p.nspDataControls.find(x=>x.id===ctxId).snapshot.loadedAt;
  const [response]=await Promise.all([page.waitForResponse(exact('POST','/api/v1/office-query/snapshot')),refresh.click({noWaitAfter:true})]);assert.equal(response.status(),200);
  const again=await until(async()=>{const x=await read();return Date.parse(x.p.nspDataControls.find(t=>t.id===ctxId).snapshot?.loadedAt)>Date.parse(previousLoadedAt)&&x.p.pages.length===43?x:null;},'second genuine refresh saved');
  match(again);assert.deepEqual(again.p.pages.map(p=>p.id),first.p.pages.map(p=>p.id));
  const db2=new DatabaseSync(file,{readOnly:true});const scoped=db2.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(wid,pid).map(x=>x.Id);
  assert.deepEqual(scoped,again.p.pages.map(p=>p.id));assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  const capture=async(i)=>{
    const data=again.p.pages[i],sid='.v287-page-slot[data-v287-page="'+data.id+'"]',slot=editor.locator(sid).first(),paper=slot.locator(':scope>.v287-page-paper');
    await paper.waitFor();await paper.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));
    await editor.locator(sid+':is([data-v287-active="true"],[data-v287-ready="true"])').first().waitFor();
    const composed=await paper.evaluate(n=>[n.querySelectorAll('[data-v13-object-id]').length,n.style.width,n.style.height]);assert(composed[0]>0);assert(Number.parseFloat(composed[1])>0&&Number.parseFloat(composed[2])>0);
    const layout=await paper.evaluate(n=>{
      const r=n.getBoundingClientRect(),rt=n.getRootNode(), points=[[8,8],[r.width-8,8],[8,r.height-8],[r.width-8,r.height-8],[r.width/2,r.height/2]];
      return {rect:[r.left,r.top,r.right,r.bottom],viewport:[innerWidth,innerHeight],inside:points.map(([x,y])=>{
        const found=rt.elementFromPoint(r.left+x,r.top+y);return !!found&&(found===n||n.contains(found));
      })};
    });
    assert(layout.rect[0]>=0&&layout.rect[1]>=0&&layout.rect[2]<=layout.viewport[0]&&layout.rect[3]<=layout.viewport[1],JSON.stringify(layout));
    assert(layout.inside.every(Boolean),'unoccluded document frame '+i+' '+JSON.stringify(layout));
    const filename='07-rendered-page-'+String(i+1).padStart(2,'0')+'.png';
    await paper.screenshot({path:path.join(out,filename),animations:'disabled',timeout:60000});
    r.pageCaptures.push({ordinal:i+1,id:data.id,title:data.title,recordId:i<3?null:actual[i-3],renderedObjects:composed[0],width:composed[1],height:composed[2],layout,filename});
  };
  r.pageCaptures=[];for(let i=0;i<again.p.pages.length;i++)await capture(i);
  assert.equal(r.pageCaptures.length,3+Math.ceil(actual.length/derivedCapacity));
  r.cases.push({originalArchiveScope:wid,portfolio:pid,untouchedFixedPages:3,totalPages:again.p.pages.length,continuations:again.p.pages.length-4,derivedCapacity,exactRecordIDs:actual,stablePageIDsAcrossRefresh:true,sqliteOrdinalExact:true});
  await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{
 if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();
 if(office&&office.exitCode===null&&office.signalCode===null){const stopped=once(office,'exit');office.kill('SIGTERM');await stopped;}
 if(previousMode)fs.writeFileSync(simulatorMode,previousMode);else fs.rmSync(simulatorMode,{force:true});
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));
}})();
