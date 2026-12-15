'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-167/v386-hotel-view-regression',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr166-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const prior=JSON.parse(fs.readFileSync(path.join(lab,'output/RR-165/results.json'),'utf8'));assert.equal(prior.status,'PASS');
  function fixtureBytes(a){const name=a.sha256+'.png',from=path.join(path.dirname(path.dirname(seed)),'assets',a.sha256.slice(0,2),name),to=path.join(data,'assets',a.sha256.slice(0,2),name);fs.mkdirSync(path.dirname(to),{recursive:true});const x=fs.readFileSync(from);assert.equal(require('node:crypto').createHash('sha256').update(x).digest('hex'),a.sha256);fs.writeFileSync(to,x);}
  const sourceAssets=path.join(path.dirname(path.dirname(seed)),'assets'),allFiles=fs.readdirSync(sourceAssets,{recursive:true}).filter(n=>/^[a-f0-9]{2}\/[a-f0-9]{64}\.png$/.test(n));
  assert.equal(allFiles.length,4);for(const f of allFiles)fixtureBytes({sha256:path.basename(f,'.png')});r.fixtureAssetCount=allFiles.length;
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
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,4);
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
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(q=>q.id===pfId);return {w,m,p,doc:p.pages.find(q=>q.id===pid)};};
  const waitValue=async(fn,label)=>{for(let i=0;i<100;i++){const z=await fn();if(z)return z;await wait(90);}throw Error(label);};
  const [grms,iptv]=prior.verified.systems;
  const begin=await state();assert(begin.p.nspDataControls.some(x=>x.type==='systems'&&x.entries.some(k=>k.id===grms.id)));
  const cid='rr166-hotel-context',cname='RR166 هتل آزمایشی مستقل';
  const fixture={id:cid,type:'hotelContext',name:cname,entries:[],sourceKind:'legacy',sourceProfileId:'rr166-assembly-profile',dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:'rr166-assembly-profile'},loadedAt:'2026-12-15T00:00:00.000Z',records:[{recordId:'rr166-hotel-001',hotelId:'rr166-hotel',projectId:'rr166-project',hotelNameFa:'هتل سپید ۱۶۶',hotelNameEn:'RR166 Hotel Sepid',projectName:'RR166 Isolated Portfolio',cityFa:'مشهد',cityEn:'Mashhad',countryFa:'ایران',countryEn:'Iran',countryCode:'IR',stars:5,projectYear:1405,implementedSystems:['GRMS','IPTV'],hotelImages:{large:{assetId:grms.assetId},small:{assetId:iptv.assetId}}}]}};
  begin.p.nspDataControls=[...(begin.p.nspDataControls||[]),fixture];
  begin.doc.pageStyleOverrides={...(begin.doc.pageStyleOverrides||{}),paperSize:'A3',orientation:'landscape'};
  begin.m.pages=begin.p.pages;
  const fixtureReceipt=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:begin.w.revision,payload:JSON.stringify(begin.m)})});assert.equal(fixtureReceipt.status,200,await fixtureReceipt.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const logs=[];page.on('response',q=>{if(new URL(q.url()).origin===url)logs.push([q.request().method(),new URL(q.url()).pathname,q.status()]);});
  const open=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await open.click();
  const button=page.getByRole('button',{name:'Hotel View',exact:true}).filter({visible:true}).first();await button.waitFor();await shot('hotel-view-real-toolbox-control-before-insertion');await button.click();
  const obj=await waitValue(async()=>(await state()).doc.visualObjects.find(o=>o.nspBase==='hotelView'),'insert exact Hotel View');
  assert.equal(obj.type,'nspComponent');assert.equal(obj.nspDefinitionId,'nsp-hotel-view');assert.equal(obj.nspVersion,1);
  const getObj=async()=>(await state()).doc.visualObjects.find(o=>o.id===obj.id);
  const live=()=>doc.locator('[data-v13-surface] [data-v13-object-id="'+obj.id+'"]:visible').first();
  async function orient(){
   const n=live();await n.waitFor();await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));
   if(!await n.evaluate(t=>t.classList.contains('v13-is-selected'))){
    const p=await n.evaluate(t=>{const b=t.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return{x,y,id:t.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(p.id,obj.id);await page.mouse.click(p.x,p.y);await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));
   }
  }
  async function props(){
   await orient();const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
   const real=editor.locator('[data-nsp-hprop="hotelContextId"] + .pb-ant-island,[data-nsp-hprop="hotelContextId"]:visible').first();
   if(!await real.isVisible())await sub.click();await real.waitFor();
  }
  async function choose(key,label,value){
   await props();const attr='[data-nsp-hprop="'+key+'"]',orig=editor.locator(attr).first();
   if(await orig.inputValue()===value)return;
   const ant=editor.locator(attr+' + .pb-ant-island').getByRole('combobox').first();
   if(await ant.isVisible()){
    await ant.press('ArrowDown');const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(label)+']').last();await option.waitFor();
    const b=await option.boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
   }else{const g=editor.locator(attr+':visible').first();await g.selectOption({label});}
   await waitValue(async()=>key==='hotelContextId'?(await getObj()).hotelContextId===value:(await getObj()).nspOptions[key]===value,'saved UI property '+key);
  }
  async function visual(label,settings){
   await orient();
   const pane=live().locator('.nsp-component-content');await pane.waitFor();const phrase=await pane.innerText();
   assert(phrase.includes(fixture.snapshot.records[0].hotelNameFa));assert(phrase.includes('مشهد'));assert(phrase.includes('1405'));assert.equal([...phrase].filter(c=>c==='★').length,5);
   for(const t of settings.words)assert(phrase.includes(t),JSON.stringify({phrase,t}));
   if(settings.forbidden)assert(!phrase.includes(settings.forbidden));
   const frames=await pane.locator('img,svg image').evaluateAll(async nodes=>{
    return await Promise.all(nodes.map(async n=>{const src=n.getAttribute('src')||n.getAttribute('href'),a=new Image();a.src=src;await a.decode();const c=document.createElement('canvas');c.width=a.naturalWidth;c.height=a.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(a,0,0);return {id:n.closest('[data-v13-object-id]')?.dataset.v13ObjectId||'',size:[c.width,c.height],rgba:[...ctx.getImageData(12,12,1,1).data]};}));
   });
   const isPhoto=x=>x.id.endsWith('-photo'),photos=frames.filter(isPhoto),icons=frames.filter(x=>x.id.includes('-system-icon-'));
   assert.equal(photos.length,1,JSON.stringify(frames));assert.deepEqual(photos[0].size,[64,32]);assert.deepEqual(photos[0].rgba,settings.photo);
   assert.equal(icons.length,settings.icons,JSON.stringify(frames));
   if(settings.icons){
    assert(icons.some(a=>JSON.stringify(a.rgba)===JSON.stringify([194,41,69,255])));
    assert(icons.some(a=>JSON.stringify(a.rgba)===JSON.stringify([29,112,181,255])));
   }
   const warning=await pane.getAttribute('data-nsp-layout-issue');const pending=await pane.locator('[data-nsp-hotel-text-placeholder]').count();
   assert.equal(pending,0);await shot(label);r.cases.push({label,phrase,frames,layoutWarning:warning||null});
   return {phrase,frames,warning};
  }
  await orient();await shot('inserted-hotel-view-no-source-yet');
  await choose('hotelContextId',cname,cid);
  await visual('hotel-view-connected-one-record-large-photo-and-two-logo-icons',{words:[grms.nameFa,iptv.nameFa],photo:[194,41,69,255],icons:2});
  await choose('cardLocation','شهر و کشور','city-country');await choose('imageRole','small','small');await choose('systemMode','Text','text');await choose('systemLabelLanguage','نام عمومی','generic');
  const changed=await visual('hotel-view-small-photo-city-country-and-text-only-systems',{words:['مشهد، ایران','GRMS','IPTV'],photo:[29,112,181,255],icons:0});
  assert(!changed.phrase.includes(grms.nameFa));
  await choose('systemMode','Icon + Text','both');
  await visual('hotel-view-restores-two-system-icons-with-blue-photo',{words:['مشهد، ایران','GRMS','IPTV'],photo:[29,112,181,255],icons:2});
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();const e=await getObj();
  assert.equal(e.hotelContextId,cid);assert.deepEqual([e.nspOptions.imageRole,e.nspOptions.cardLocation,e.nspOptions.systemMode,e.nspOptions.systemLabelLanguage],['small','city-country','both','generic']);assert.deepEqual(e.hotelIds,[]);
  await visual('reloaded-hotel-view-and-exact-data-slots',{words:['مشهد، ایران','GRMS','IPTV'],photo:[29,112,181,255],icons:2});
  const rr=await state();assert.deepEqual(rr.p.nspDataControls.find(x=>x.id===cid),fixture);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const wsRow=db2.prepare('SELECT Payload,Revision FROM PB_Workspace WHERE Id=1').get(),root=JSON.parse(wsRow.Payload),p=root.portfolios.find(q=>q.id===pfId);assert.deepEqual(p.nspDataControls.find(x=>x.id===cid),fixture);
  const sc=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(sc);const disk=sc.PagePayload?JSON.parse(sc.PagePayload):p.pages.find(x=>x.id===pid);
  assert.deepEqual(disk.visualObjects.find(o=>o.id===obj.id),e);assert.equal(Number(wsRow.Revision),rr.w.revision);db2.close();
  r.verified={boundId:cid,visibleRecord:fixture.snapshot.records[0].recordId,sqliteExact:true,fixtureOrigin:'Static synthetic Hotel Context snapshot through authorized fixture PUT; no live Office data used. Two exact verified system assets inherited from isolated prior RR-165 clone.',warningCount:r.cases.filter(x=>x.layoutWarning).length,network:logs.filter(x=>x[0]!=='GET')};
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'hotel-view-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
