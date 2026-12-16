'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-381',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action='Iran Resume Group By';
assert(['427.0.0','428.0.0','429.0.0'].includes(version));assert(dll.startsWith('/tmp/pb-v42')||dll.startsWith('/pb-release/'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(o,{recursive:true});const url='http://127.0.0.1:'+process.env.PB_APP_PORT,r={status:'NOT_FINISHED',version,action,scope:'Actual Iran and World Resume editor grouping, preview and durable isolated SQLite',screenshots:[],writes:[]},wait=ms=>new Promise(q=>setTimeout(q,ms));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),iranId='rr381-actual-iran',worldId='rr381-actual-world';
const data=fs.mkdtempSync(path.join(lab,'data','rr381-map-')),file=path.join(data,'database/Portfolio.db');
fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
const src=new DatabaseSync(seed,{readOnly:true}),seedHash=sha(fs.readFileSync(seed));src.prepare('VACUUM INTO ?').run(file);src.close();const init=new DatabaseSync(file);assert.equal(init.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');init.close();
let app,b,page;
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
async function shot(n){const f=path.join(o,n+'.png');await page.screenshot({path:f,animations:'disabled',timeout:10000});r.screenshots.push({name:n,sha256:sha(fs.readFileSync(f))});persist();}
async function get(p){const x=await fetch(url+p,{signal:AbortSignal.timeout(5000)});assert.equal(x.status,200);return x.json();}
async function until(fn,label){for(let i=0;i<120;i++){let x=await fn();if(x)return x;await wait(90);}throw Error(label);}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;let e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1900).then(()=>false)])){app.kill('SIGKILL');await e;}}
const reqRoutes=p=>p==='/api/v1/workspace'||p==='/api/v1/pages';
(async()=>{try{
 r.actualAssemblySHA256=sha(fs.readFileSync(dll));
 const log=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 await until(async()=>{try{const h=await get('/api/health');return h.version===version&&h.databaseProvider==='SQLite';}catch{return false;}},'version readiness');
 const base=await get('/api/v1/workspace'), model=JSON.parse(base.payload),owner=model.activeWorkspaceId,pfId=model.activePortfolioId,pf=model.portfolios.find(x=>x.id===pfId),pg=pf.pages[0];assert(pg);

 const cid='rr381-geography',cname='RR381 synthetic geometry',profile='rr381-static';
 const tehran={countryCode:'IR',provinceId:'IR-TEHRAN',cityGeonamesId:'112931',cityFa:'تهران',cityEn:'Tehran'};
 const mashhad={countryCode:'IR',provinceId:'IR-30',cityGeonamesId:'124665',cityFa:'مشهد',cityEn:'Mashhad'};
 const record=(i,hotel,p,loc)=>({recordId:'rr381-'+i,hotelId:hotel,projectId:'rr381-project-'+p,hotelNameEn:'Synthetic '+hotel,...loc});
 const fixture=[record(1,'tehran-hotel',1,tehran),record(2,'tehran-hotel',2,tehran),record(3,'mashhad-hotel',3,mashhad),record(4,'mashhad-hotel',3,mashhad),record(5,'berlin-hotel',5,{countryCode:'DE',cityFa:'برلین',cityEn:'Berlin',latitude:52.52,longitude:13.405}),record(6,'unlocated-hotel',6,{})];
 pf.nspDataControls=[...(pf.nspDataControls||[]),{id:cid,type:'hotelContext',name:cname,entries:[],sourceKind:'legacy',sourceProfileId:profile,dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:profile},loadedAt:'2026-12-15T00:00:00.000Z',records:fixture}}];
 const idea={hotelContext:cid,groupBy:'city',countMode:'hotels',labelLanguage:'en',clusterMarkers:false,showProvinceNames:false};
 for(const [id,type,y] of [[iranId,'iranResume',25],[worldId,'worldResume',360]])pg.visualObjects.push({id,type,x:25,y,w:460,h:315,name:id,visible:true,locked:false,mapOptions:{...idea,...(id===worldId?{groupBy:'country'}:{})}});
 model.pages=pf.pages;
 const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify(model)})});assert.equal(setup.status,200);r.initialSeed=(await setup.json()).revision;

 function sql(){
  const db=new DatabaseSync(file,{readOnly:true}),row=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
  const overlay=db.prepare('SELECT PagePayload,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(owner,pfId,pg.id);
  const main=JSON.parse(row.Payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pg.id);
  const m=overlay?.PagePayload?JSON.parse(overlay.PagePayload):main;
  const found=id=>(m.visualObjects??[]).find(x=>x.id===id)?.mapOptions;
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');db.close();
  return {revision:row.Revision,pageRevision:overlay?.PageRevision??null,iran:found(iranId),world:found(worldId),pageHash:sha(JSON.stringify(m))};
 }
 assert.equal(sql().iran.groupBy,'city');r.cases=[];
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1130},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(16000);
 page.on('response',x=>{const m=x.request().method(),route=new URL(x.url()).pathname;if(reqRoutes(route)&&m!=='GET')r.writes.push({method:m,route,status:x.status()});});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const projects=content.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}),open=async()=>{
  if(!await projects.isVisible()){
   const group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  }
  await projects.waitFor();const row=content.locator('tr[data-row-key="'+owner+'"]'),x=row.locator('button.ant-table-row-expand-icon');
  if(await x.getAttribute('aria-expanded')!=='true')await x.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(model.portfolios.findIndex(x=>x.id===pfId)).click();
 };

 await open();
 const editor=content.locator('[data-v13-editor]').filter({visible:true}).first(), obj=id=>editor.locator('[data-v13-surface] [data-v13-object-id="'+id+'"]').filter({visible:true}).first();
 const svg=id=>obj(id).locator('svg[role="img"]').first();
 await editor.waitFor();
 async function signature(n){
  await n.waitFor({state:'attached'});
  return n.evaluate(s=>({regions:s.querySelectorAll('[data-province-id]').length,occupied:[...s.querySelectorAll('[data-province-id]')].filter(x=>x.querySelector('path')?.getAttribute('fill')==='#f7931e').map(x=>x.dataset.provinceId),markers:[...s.querySelectorAll(':scope > g[opacity]')].map(g=>({count:Number(g.querySelector('text')?.textContent),label:g.querySelector('title')?.textContent??null,point:g.getAttribute('transform')})).sort((a,b)=>String(a.label).localeCompare(String(b.label)))}));
 }
 const hot=version==='428.0.0'||version==='429.0.0', photo=(p,k)=>p+'-'+k;
 async function openControls(){
  const n=obj(iranId);await n.scrollIntoViewIfNeeded();
  if(!await n.evaluate(x=>x.classList.contains('v13-is-selected')))await n.click({position:{x:90,y:70}});
  const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
  if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  const first=editor.locator('[data-nsp-map-section] summary').first();
  if(!await first.isVisible())await sub.click();
  await first.waitFor();
 }
 async function field(k,v){
  await openControls();
  const a='[data-v13-property="map.'+k+'"]', orig=editor.locator(a).first();
  const island=editor.locator(a+' + .pb-ant-island').first();
  const summary=editor.locator('details').filter({has:orig}).locator(':scope > summary').last();
  if(!await orig.isVisible()&&!await island.isVisible())await summary.click();
  if(typeof v==='boolean'){
   if(await orig.isChecked()!==v){
    const mirror=island.locator('.ant-checkbox-wrapper').first();if(await mirror.isVisible())await mirror.click();else await orig.click();
   }
  }else if(await orig.inputValue()!==v){
   const ant=island.getByRole('combobox').first();
   if(await ant.isVisible()){
    await ant.press('ArrowDown');
    const options=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title="'+v+'"]').last();
    await options.waitFor();await options.click();
   }else await orig.selectOption(v);
  }
  await until(()=>sql().iran[k]===v,'exact durable map option '+k+':'+v);
 }
 async function check(group,labels,count,unmapped,preview=true){
  const n=obj(iranId);await n.scrollIntoViewIfNeeded();
  await until(async()=>{
   const s=await signature(svg(iranId));const c=await n.locator('.no-print').first().innerText();
   return s.markers.length===labels.length&&c.includes('Unmapped: '+unmapped);
  },'correct editor aggregation '+group);
  const actual=await signature(svg(iranId)),chrome=await n.locator('.no-print').first().innerText();
  assert.deepEqual(actual.markers.map(x=>x.label).sort(),labels.slice().sort());
  assert.deepEqual(actual.markers.map(x=>x.count).sort(),count.slice().sort());
  r.cases.push({group,actual,chrome,sqlite:sql()});await shot(photo(group,'actual-editor'));
  if(!preview)return;
  const p=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).filter({visible:true}).first();
  if(!await p.isVisible())await editor.locator('.v284-main > summary').first().click();
  await p.click();const modal=page.getByRole('dialog').filter({visible:true}).last();await modal.waitFor();
  const printable=modal.locator('[data-v13-object-id="'+iranId+'"]').first();
  await printable.waitFor({state:'attached'});await printable.scrollIntoViewIfNeeded();
  const sig=await signature(printable.locator('svg[role="img"]').first());
  assert.deepEqual(sig.markers.map(x=>x.count).sort(),count.slice().sort());assert.equal(sig.markers.length,labels.length);
  assert.equal(await printable.locator('.no-print').count(),0);
  r.cases.at(-1).printPreview=sig;await shot(photo(group,'visible-actual-print-preview'));
  const close=modal.getByRole('button',{name:/بستن|Close/}).filter({visible:true}).first();
  if(await close.count())await close.click();else await page.keyboard.press('Escape');
  await modal.waitFor({state:'hidden'});
 }
 await svg(iranId).waitFor({timeout:24000});
 await check('city-hotels',['Tehran: 1','Mashhad: 1'],[1,1],2);
 await field('groupBy','province');await check('province-hotels',['Tehran: 1','Razavi Khorasan: 1'],[1,1],2);
 await field('groupBy','country');await check('country-hotels',hot?['Iran: 2']:[],hot?[2]:[],hot?2:6);
 await field('countMode','projects');await check('country-projects',hot?['Iran: 3']:[],hot?[3]:[],hot?2:6);
 if(hot){
  await field('showEmptyRegions',false);await check('country-projects-without-empty-regions',['Iran: 3'],[3],2);
  assert.equal(r.cases.at(-1).actual.regions,31);assert.equal(r.cases.at(-1).actual.occupied.length,31);
 }
 const stay=sql();await page.reload({waitUntil:'domcontentloaded'});
 await editor.or(projects).first().waitFor();
 if(!await editor.isVisible())await open();
 await editor.waitFor();assert.deepEqual(sql(),stay);
 await obj(iranId).scrollIntoViewIfNeeded();r.reloaded={sqlite:sql(),iran:await signature(svg(iranId))};
 assert.deepEqual(r.reloaded.iran.markers.map(x=>x.count),hot?[3]:[]);await shot('reload-real-durable-iran-group');
 await obj(worldId).scrollIntoViewIfNeeded();
 const world=await signature(svg(worldId));assert.equal(world.regions,177);
 assert.deepEqual(world.markers.map(x=>x.label).sort(),['Germany: 1','Iran: 2']);
 r.worldUnchanged=world;await shot('world-country-control-after-real-reload');
 assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();await ctx.close();
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,error:r.error,cases:r.cases?.map(x=>({group:x.group,count:x.actual.markers.map(y=>y.count),rev:x.sqlite.revision}))}));}})();
