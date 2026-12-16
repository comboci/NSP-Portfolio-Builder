'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-333',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[4];
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,office;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr333-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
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
  const put=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [created]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(created.status(),200);
  const doc=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await doc.waitFor();
  const pid=await doc.getAttribute('data-v13-page-id');assert(!original.pages.some(x=>x.id===pid));await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));

  const shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(x=>x.id===pfId);return {w,m,p,doc:p.pages.find(x=>x.id===pid)};};
  const until=async(fn,label)=>{for(let i=0;i<90;i++){const z=await fn();if(z)return z;await wait(100);}throw Error(label);};
  const toggle=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first(), maps={};
  for(const [type,title] of [['iranResume','Iran Resume'],['worldResume','World Resume']]){
    const getButton=async()=> (await page.locator('.pb-content').evaluateHandle((root,code)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{const d=el.__portfolioOriginal?.dataset;return d?.v13Action==='add'&&d.v13Type===code&&el.getClientRects().length&&!el.disabled;}),type)).asElement();
    await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    let b=await getButton();if(!b){await toggle.click();b=await until(getButton,'visible mapped toolbox button '+type);}
    await b.click({noWaitAfter:true});
    maps[type]=await until(async()=> (await state()).doc.visualObjects.find(o=>o.type===type),'persisted '+type);
    assert.equal(await doc.locator('[data-v13-object-id="'+maps[type].id+'"].v13-is-selected').count(),1);
    const node=doc.locator('[data-v13-object-id="'+maps[type].id+'"]:visible').first();
    await node.evaluate(x=>x.scrollIntoView({block:'center',inline:'center'}));await node.locator('svg[role="img"]').waitFor({timeout:24000});await shot('01-real-insert-'+type);
  }
  const begin=await state(),cid='rr168-context',cname='RR168 جغرافیای آزمایشی',profile='rr168-static';
  const record=(n,hotel,x)=>({recordId:'rr168-'+n,hotelId:hotel,projectId:'rr168-project-'+n,hotelNameEn:'Synthetic '+hotel,...x});
  const tehran={countryCode:'IR',provinceId:'IR-TEHRAN',cityGeonamesId:'112931',cityFa:'تهران',cityEn:'Tehran',latitude:35.6892,longitude:51.389};
  const recs=[record(1,'tehran-hotel',tehran),record(2,'tehran-hotel',tehran),record(3,'mashhad-hotel',{countryCode:'IR',provinceId:'IR-30',cityGeonamesId:'124665',cityFa:'مشهد',cityEn:'Mashhad',latitude:36.2972,longitude:59.6067}),record(4,'berlin-hotel',{countryCode:'DE',cityFa:'برلین',cityEn:'Berlin',latitude:52.52,longitude:13.405}),record(5,'unlocated-de',{countryCode:'DE',cityFa:'شهر بی‌مختصات',cityEn:'Missing city'}),record(6,'unlocated-any',{})];
  begin.p.nspDataControls=[...(begin.p.nspDataControls||[]),{id:cid,type:'hotelContext',name:cname,entries:[],sourceKind:'legacy',sourceProfileId:profile,dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:profile},loadedAt:'2026-12-15T00:00:00.000Z',records:recs}}];
  begin.doc.pageStyleOverrides={...(begin.doc.pageStyleOverrides||{}),paperSize:'A3',orientation:'landscape'};
  for(const o of begin.doc.visualObjects){Object.assign(o,{x:o.type==='iranResume'?40:635,y:120,w:510,h:440});}
  begin.m.pages=begin.p.pages;
  const seeded=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:begin.w.revision,payload:JSON.stringify(begin.m)})});
  assert.equal(seeded.status,200,await seeded.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const obj=t=>doc.locator('[data-v13-object-id="'+maps[t].id+'"]:visible').first();
  const svg=t=>obj(t).locator('svg[role="img"]').first();
  const get=async t=>(await state()).doc.visualObjects.find(o=>o.id===maps[t].id);
  async function select(t){
    const n=obj(t);await n.waitFor();await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));
    if(!await n.evaluate(x=>x.classList.contains('v13-is-selected'))){
      const p=await n.evaluate(x=>{const b=x.getBoundingClientRect(),q={x:b.x+b.width/2,y:b.y+b.height/2};return {...q,id:x.getRootNode().elementFromPoint(q.x,q.y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});
      assert.equal(p.id,maps[t].id);await page.mouse.click(p.x,p.y);
    }
    const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
    if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
    const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
    if(!await editor.locator('[data-nsp-map-section] summary').first().isVisible())await sub.click();
    await editor.locator('[data-nsp-map-section] summary').first().waitFor();
  }
  async function field(t,k,v,label){
    const a='[data-v13-property="map.'+k+'"]', original=editor.locator(a).first();
    const summary=editor.locator('details').filter({has:original}).locator(':scope > summary').last();
    if(!await original.isVisible()&&!await editor.locator(a+' + .pb-ant-island').first().isVisible())await summary.click();
    if(typeof v==='boolean'){
      if(await original.isChecked()!==v){
        const mirror=editor.locator(a+' + .pb-ant-island .ant-checkbox-wrapper').first();const l=await mirror.isVisible()?mirror:original;
        const read=()=>l.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {outer:n.outerHTML.slice(0,600),x,y,hit:n.getRootNode().elementFromPoint(x,y)?.outerHTML.slice(0,300)};});
        await l.scrollIntoViewIfNeeded();
        await original.evaluate(n=>{window.__rr168Events=[];for(const type of ['click','input','change'])n.getRootNode().addEventListener(type,e=>{const t=e.target;if(t.dataset?.v13Property?.startsWith('map.')||t.closest?.('.ant-checkbox-wrapper'))window.__rr168Events.push([type,t.dataset?.v13Property,t.checked,t.getAttribute('class')]);},true);});
        (r.controls??=[]).push({t,k,pre:await read(),original:await original.evaluate(n=>n.outerHTML)});
        await l.click();await wait(400);
        r.controls.at(-1).post=await read();r.controls.at(-1).events=await page.evaluate(()=>window.__rr168Events);r.controls.at(-1).stored=(await get(t)).mapOptions[k];
      }
    }else if(await original.inputValue()!==v){
      const ant=editor.locator(a+' + .pb-ant-island').getByRole('combobox').first();
      if(await ant.isVisible()){
        await ant.press('ArrowDown');const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(label||v)+']').last();await option.waitFor();await option.scrollIntoViewIfNeeded();
        await option.click();
      } else await original.selectOption(v);
    }
    await until(async()=> (await get(t)).mapOptions?.[k]===v,'persisted setting '+t+'.'+k+'='+v);
  }
  async function sig(s){
    await s.waitFor({state:'attached',timeout:24000});
    return s.evaluate(n=>({view:n.getAttribute('viewBox'),regions:n.querySelectorAll('[data-province-id]').length,paths:n.querySelectorAll('[data-province-id] path').length,ids:[...n.querySelectorAll('[data-province-id]')].map(x=>x.dataset.provinceId),markers:[...n.querySelectorAll(':scope > g[opacity]')].map(x=>({coordinate:x.getAttribute('transform'),label:x.querySelector('title')?.textContent||null,count:Number(x.querySelector('text')?.textContent),color:x.querySelector('circle,path')?.getAttribute('fill')}))}));
  }
  async function check(t,expected,skipped,photo){
    await until(async()=>((await sig(svg(t))).markers.length===expected.length)&&await obj(t).locator('.no-print').first().innerText().then(x=>x.includes('Unmapped: '+skipped)),'actual map label/marker hydration '+t);
    const s=await sig(svg(t));assert.equal(s.regions,t==='iranResume'?31:177);assert.equal(s.paths,t==='iranResume'?73:288);assert.equal(new Set(s.ids).size,s.regions);
    assert.deepEqual(s.markers.map(x=>x.count).sort(),expected.map(x=>x[1]).sort());
    for(const [name,count] of expected)assert(s.markers.some(x=>x.label?.includes(name)&&x.count===count),JSON.stringify(s.markers));
    assert(s.markers.every(x=>x.color==='#f7931e'&&/^translate\([\d.]+ [\d.]+\)$/.test(x.coordinate)));
    r.cases.push({photo,skipped,...s});await obj(t).evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot(photo);return s;
  }

  const world='worldResume',owner=maps[world].id;await select(world);
  const dataPanel=()=>editor.locator('[data-nsp-map-section="'+owner+':Data"]').first();
  const getRefresh=()=>dataPanel().getByRole('button',{name:'Refresh',exact:true}).first();
  const status=async name=>{
   const d=dataPanel();const native=d.locator('[data-v13-property="map.hotelContext"]').first();
   const x=await d.evaluate(el=>{
    const refresh=el.querySelector('[data-nsp-map-refresh]');
    const own=refresh?.nextElementSibling?.querySelector('button');
    return {texts:[...el.querySelectorAll('p.muted:not([hidden])')].map(p=>p.textContent?.trim()),refreshNative:refresh?{target:refresh.dataset.nspMapRefresh,disabled:refresh.disabled}:null,
     visibleRefresh:own?{display:getComputedStyle(own).display,disabled:own.disabled}:null};
   });
   const visual=await obj(world).locator('.no-print').first().innerText();
   const out={name,inspector:x,visual,savedContext:(await get(world)).mapOptions?.hotelContext||'',nativeValue:await native.inputValue(),workspaceRevision:(await state()).w.revision};
   r.cases.push(out);await shot('status-'+name);return out;
  };
  const before=await status('01-unbound');
  await field(world,'hotelContext',cid,cname);const same=await status('02-bound-no-reselect');
  await select('iranResume');await select(world);const returned=await status('03-reselected');
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();await select(world);const reloaded=await status('04-reloaded');
  assert.equal(reloaded.savedContext,cid);
  const actualConnection=await json('/api/v1/office-connection');assert.equal(actualConnection.configured,false);r.providerStatus={configured:false};
  const refresh=getRefresh();if(await refresh.isEnabled()){
   let startSignal,release,completed;const finished=new Promise(resolve=>completed=resolve);const started=new Promise(resolve=>startSignal=resolve),resume=new Promise(resolve=>release=resolve);
   let observedRoutes=0;
   const gate=async route=>{observedRoutes++;const real=await route.fetch();startSignal();await resume;try{await route.fulfill({response:real});}finally{completed();}};
   await page.route('**/api/v1/office-connection',gate);
   try{
    await refresh.click();await Promise.race([started,wait(2500).then(()=>{throw Error('No actual status check from enabled Refresh');})]);
    const pending=await status('05-refresh-waiting');
    release();await Promise.race([finished,wait(1500)]);await page.unroute('**/api/v1/office-connection',gate);
    assert.equal(pending.workspaceRevision,reloaded.workspaceRevision);
    await page.waitForTimeout(500);
    r.refresh={actualStatusChecks:observedRoutes,hotelFetchAttempts:network.filter(x=>x[1].includes('/hotel-context/snapshot')).length};
    const settled=await status('06-refresh-failed-cached');
    assert.equal(settled.workspaceRevision,reloaded.workspaceRevision);assert.equal(settled.savedContext,cid);
   }finally{release();await Promise.race([finished,wait(1500)]);await page.unroute('**/api/v1/office-connection',gate).catch(()=>{});}
  }else r.refresh={notExercised:'Fresh bound inspector Refresh was disabled.'};
  // A cached portable static snapshot has no fetchable profile in this workspace.
  const draft=await state(),portableId='rr333-portable-only',portableName='RR333 Portable Cached Snapshot';
  const existing=draft.p.nspDataControls.find(x=>x.id===cid);const portable={...existing,id:portableId,name:portableName,sourceProfileId:''};
  draft.p.nspDataControls.push(portable);draft.m.pages=draft.p.pages;
  const seededPortable=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:draft.w.revision,payload:JSON.stringify(draft.m)})});assert.equal(seededPortable.status,200);
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();await select(world);
  await field(world,'hotelContext',portableId,portableName);const portableState=await status('07-portable-no-provider');
  await select('iranResume');await select(world);const portableReselected=await status('08-portable-no-provider-reselected');
  const final=await state(),checkDb=new DatabaseSync(file,{readOnly:true});
  try{const disk=checkDb.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();const data=JSON.parse(disk.Payload).portfolios.find(p=>p.id===pfId);assert.equal(disk.Revision,final.w.revision);const overlays=checkDb.prepare('SELECT PagePayload,PageRevision FROM PB_Page WHERE PortfolioId=? AND Id=?').all(pfId,pid);assert.equal(overlays.length,1);const overlay=overlays[0];assert.equal(overlay.PageRevision,disk.Revision);assert.equal(JSON.parse(overlay.PagePayload).visualObjects.find(o=>o.id===owner).mapOptions.hotelContext,portableId);assert.deepEqual(data.nspDataControls.find(c=>c.id===portableId).snapshot,existing.snapshot);assert.equal(checkDb.prepare('PRAGMA integrity_check').get().integrity_check,'ok');r.sql={revision:disk.Revision,pageDeltaRevision:overlay.PageRevision,exactCachedSnapshot:true,integrity:'ok'};}finally{checkDb.close();}
  const ready=x=>x?.inspector.texts[0]==='Cached'&&x.visual.includes('Cached')&&x.inspector.refreshNative?.target===x.savedContext;
  const statusAt=name=>r.cases.find(c=>c.name===name);const waiting=statusAt('05-refresh-waiting'),failed=statusAt('06-refresh-failed-cached');
  const enabled=x=>x?.inspector.refreshNative.disabled===false&&x.inspector.visibleRefresh?.disabled===false;
  const disabled=x=>x?.inspector.refreshNative.disabled===true&&x.inspector.visibleRefresh?.disabled===true;
  r.summary={pendingEqual:waiting?.inspector.texts[0]==='Loading'&&waiting.visual.includes('Loading')&&disabled(waiting),failedRetainsCached:ready(failed)&&enabled(failed)&&r.refresh.actualStatusChecks===1&&r.refresh.hotelFetchAttempts===0,availableImmediately:enabled(same),portableBoundCached:ready(portableState)&&ready(portableReselected),immediateEqual:ready(same),reselectEqual:ready(returned),reloadEqual:ready(reloaded),contextlessDisabled:disabled(before),noProviderDisabled:disabled(portableState)&&disabled(portableReselected),remainingErrors:errors};
  r.status=Object.entries(r.summary).filter(([k])=>k!=='remainingErrors').every(([,v])=>v===true)&&r.summary.remainingErrors.length===0?'PASS':'DEFECT_REPRODUCED';
  if(process.argv[5]==='--configured-simulator'){
   const instance='rr333-'+process.pid,origin='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
   const officeLog=fs.openSync(path.join(out,'isolated-simulator.log'),'w');
   office=spawn('/usr/bin/python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/office_fixture.py')],{env:{...env,PB_OFFICE_FIXTURE_INSTANCE:instance},stdio:['ignore',officeLog,officeLog]});fs.closeSync(officeLog);
   await until(async()=>{try{return(await fetch(origin+'/api/v1/auth/me')).status===401;}catch{return false;}},'isolated synthetic Office simulator available');
   const credentials=JSON.parse(fs.readFileSync(path.join(lab,'data','office-fixture-'+instance,'secrets.json'),'utf8'));
   const writeHeaders={'Content-Type':'application/json','X-NSP-Write':'1'};
   const configured=await fetch(url+'/api/v1/office-connection',{method:'PUT',headers:writeHeaders,body:JSON.stringify({baseUrl:origin,userName:credentials.username,password:credentials.password})});
   assert.equal(configured.status,200);const connection=await configured.json();assert(connection.saved&&connection.authenticated&&/^[0-9a-f]{64}$/.test(connection.connectionId));
   const next=await state(),id='rr333-real-static',label='RR333 Simulated Office Static';
   next.p.nspDataControls.push({...existing,id,name:label,sourceProfileId:'1',snapshot:null});
   const set=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:writeHeaders,body:JSON.stringify({expectedRevision:next.w.revision,payload:JSON.stringify(next.m)})});assert.equal(set.status,200);
   await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();await select(world);await field(world,'hotelContext',id,label);
   const pre=await status('09-simulator-linked-manual-refresh');assert(enabled(pre));assert.equal(pre.inspector.texts[0],'Not Connected');
   assert.equal(network.filter(x=>x[1]==='/api/v1/hotel-context/snapshot').length,0,'static link must never automatically fetch');
   const tag=x=>new URL(x.url()).pathname==='/api/v1/hotel-context/snapshot'&&x.request().method()==='GET';
   const [receipt]=await Promise.all([page.waitForResponse(tag),getRefresh().click()]);assert.equal(receipt.status(),200);
   const received=await receipt.json();assert.equal(received.source.profileId,'1');assert.equal(received.source.connectionId,connection.connectionId);assert(received.records.length>0);
   const persisted=await until(async()=>{const stateNow=await state();return stateNow.p.nspDataControls.find(x=>x.id===id)?.snapshot?.loadedAt===received.loadedAt?stateNow:null;},'simulator snapshot saved');
   await until(async()=>await dataPanel().locator('[data-nsp-map-status]').innerText()==='Loaded','simulator Loaded visible');
   const after=await status('10-simulator-loaded-without-reselect');assert.equal(after.inspector.texts[0],'Loaded');assert(after.visual.includes('Loaded'));assert(enabled(after));assert(after.inspector.texts.some(x=>x.includes(received.loadedAt)));assert.equal(after.workspaceRevision,pre.workspaceRevision+1);
   const persistedControl=persisted.p.nspDataControls.find(x=>x.id===id);assert.deepEqual(persistedControl.snapshot,received);
   const dbase=new DatabaseSync(file,{readOnly:true});
   try{const row=dbase.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(row.Revision,after.workspaceRevision);assert.deepEqual(JSON.parse(row.Payload).portfolios.find(p=>p.id===pfId).nspDataControls.find(x=>x.id===id).snapshot,received);}finally{dbase.close();}
   r.configuredSimulator={literalLoopback:true,officeSettingsStatus:configured.status,snapshotStatus:receipt.status(),records:received.records.length,connectionIdentityMatched:true,exactSQLiteResponseMatch:true,revision:[pre.workspaceRevision,after.workspaceRevision],noAutomaticStaticFetch:true,errors};
   assert.equal(errors.length,0);
  }
  await ctx.close();page=null;await stop();
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(office&&office.exitCode===null)office.kill('SIGTERM');if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,cases:r.cases.length}));}
})();
