'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-380',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action=process.argv[6];
assert.equal(version,'427.0.0');assert(['hotelText','hotelGrid','hotelView'].includes(action));assert(dll.startsWith('/tmp/pb-v42'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(o,{recursive:true});const url='http://127.0.0.1:'+process.env.PB_APP_PORT,r={status:'NOT_FINISHED',version,action,scope:'Actual unchanged V427 pagination controls in a two-record disposable fixture',screenshots:[],writes:[]},wait=ms=>new Promise(q=>setTimeout(q,ms));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'); let textId;
const data=fs.mkdtempSync(path.join(lab,'data','rr380-hotel-')),file=path.join(data,'database/Portfolio.db');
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

 const contextId='rr380-synthetic-context', defs={hotelText:'nsp-hotel-text',hotelView:'nsp-hotel-view',hotelGrid:'nsp-hotel-grid'};
 const records=[1,2].map(i=>({recordId:'rr380-'+i,hotelId:'rr380-hotel-'+i,projectId:'rr380-project-'+i,hotelNameFa:'هتل آزمون '+i,hotelNameEn:'RR380 Hotel '+i,projectName:'RR380 Sample Project '+i,cityFa:'مشهد',cityEn:'Mashhad',countryFa:'ایران',countryEn:'Iran',countryCode:'IR',stars:5,projectYear:1405,implementedSystems:[],hotelImages:{}}));
 pf.nspDataControls=[...(pf.nspDataControls||[]),{id:contextId,type:'hotelContext',name:'RR380 static synthetic context',entries:[],sourceKind:'legacy',sourceProfileId:'rr380-profile',dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:'rr380-profile'},loadedAt:'2026-12-15T00:00:00.000Z',records}}];
 model.pages=pf.pages;
 const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify(model)})});assert.equal(setup.status,200);r.initialSeed=(await setup.json()).revision;

 function sql(){
  const db=new DatabaseSync(file,{readOnly:true}),row=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
  const overlays=db.prepare('SELECT PagePayload,PageRevision,Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=?').all(owner,pfId);
  const main=JSON.parse(row.Payload).portfolios.find(z=>z.id===pfId);
  const data=main.pages.map(v=>{const q=overlays.find(x=>x.Id===v.id);return q?.PagePayload?JSON.parse(q.PagePayload):v;});
  for(const q of overlays)if(q.PagePayload&&!data.some(k=>k.id===q.Id))data.push(JSON.parse(q.PagePayload));
  const root=data.find(q=>q.id===pg.id), managed=data.filter(q=>q.nspRepeat?.sourcePageId===pg.id&&q.nspRepeat.sourceObjectId===textId);
  const getRows=(page)=>page.visualObjects.find(z=>z.nspBase===action&&z.hotelContextId===contextId)?.nspOptions.contextRecordIds??[];
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');db.close();
  return {revision:row.Revision,parts:[getRows(root),...managed.map(getRows)],managed:managed.map(q=>({id:q.id,signed:/^[0-9a-f]{64}$/.test(q.nspRepeat.baseline)})),siblings:data.filter(q=>q.id!==pg.id&&!managed.includes(q)).map(x=>({id:x.id,hash:sha(JSON.stringify(x))}))};
 }
 r.before=sql();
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
 await open();const editor=content.locator('[data-v13-editor]').filter({visible:true}).first();

 await editor.waitFor();
 const tool=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();
 await tool.click();
 const labels={hotelText:'Hotel Names',hotelView:'Hotel View',hotelGrid:'Hotel Grid'};
 const add=page.getByRole('button',{name:labels[action],exact:true}).filter({visible:true}).first();
 await add.waitFor();await shot('00-real-hotel-toolbox-before-insertion');await add.click();
 const getObject=async()=>{const w=await get('/api/v1/workspace'),a=JSON.parse(w.payload);return a.portfolios.find(x=>x.id===pfId).pages.find(x=>x.id===pg.id).visualObjects.find(x=>x.nspBase===action);};
 const inserted=await until(getObject,'ordinary toolbox insertion durably returned');
 textId=inserted.id;
 const target=editor.locator('[data-v13-surface] [data-v13-object-id="'+textId+'"]').filter({visible:true}).first();
 await target.waitFor();await target.scrollIntoViewIfNeeded();
 if(!await target.evaluate(t=>t.classList.contains('v13-is-selected')))await target.click();
 const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
 if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
 const attr='[data-nsp-hprop="hotelContextId"]', originalSelect=editor.locator(attr).first();
 const ant=editor.locator(attr+' + .pb-ant-island').getByRole('combobox').first();
 if(!await ant.isVisible()&&!await originalSelect.isVisible())await sub.click();
 if(await ant.isVisible()){
  await ant.press('ArrowDown');const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title="RR380 static synthetic context"]').last();
  await option.waitFor();await option.click();
 }else await editor.locator(attr+':visible').first().selectOption({label:'RR380 static synthetic context'});
 await until(async()=>(await getObject())?.hotelContextId===contextId,'actual bound stored context');
 r.before=sql();

 const make=page.getByRole('button',{name:'تولید / بازآرایی صفحات',exact:true}).filter({visible:true}).first();
 if(!await make.isVisible()){
  if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();
  if(await pin.count())await pin.click();
  if(!await make.isVisible())await sub.click();
 }
 await make.waitFor();await shot('01-real-supported-hotel-pagination-control');
 const receipt=page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'),{timeout:20000});receipt.catch(()=>{});
 await make.click();const response=await receipt;assert.equal(response.status(),200);
 const expected=action==='hotelView'?[['rr380-1'],['rr380-2']]:[['rr380-1','rr380-2']];
 await until(()=>JSON.stringify(sql().parts)===JSON.stringify(expected),'independent SQL ordinary pagination record partition');
 r.after={http:response.status(),route:new URL(response.url()).pathname,sqlite:sql()};
 assert.deepEqual(r.before.siblings,r.after.sqlite.siblings);
 assert(r.after.sqlite.managed.every(x=>x.signed));
 await target.scrollIntoViewIfNeeded();
 r.after.visualText=await target.innerText();assert(r.after.visualText.includes('هتل آزمون'));
 await shot('02-real-visible-hotel-object-after-pagination');
 await page.reload({waitUntil:'domcontentloaded'});
 const shown=content.locator('[data-v13-editor]').filter({visible:true}).first();
 await shown.or(projects).first().waitFor().catch(()=>{});
 if(!await shown.isVisible())await open();
 const fresh=shown.locator('[data-v13-surface] [data-v13-object-id="'+textId+'"]').filter({visible:true}).first();
 await fresh.waitFor();r.reloaded={sqlite:sql(),visualText:await fresh.innerText()};
 assert.deepEqual(r.reloaded.sqlite,r.after.sqlite);assert.equal(r.reloaded.visualText,r.after.visualText);
 await shot('03-real-visible-hotel-object-after-reload');
 assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();await ctx.close();
 }catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
 finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({action:r.action,status:r.status,error:r.error,after:r.after}));}})();
