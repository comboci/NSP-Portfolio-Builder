'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=process.cwd(),out=path.join(lab,'results',process.env.PB_ATTEMPT||'native-01');fs.mkdirSync(out);
const pub='/workspace/shared/pb-rr263-lifecycle-2e0935e/V439-publish',dll=path.join(pub,'NSP.Portfolio.Server.dll');
const seed='/workspace/shared/pb-rr118-dialog-guards-a5d4764/owned-sqlite-Qjt6vp/data/database/Portfolio.db';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),hash=f=>sha(fs.readFileSync(f)),wait=ms=>new Promise(ok=>setTimeout(ok,ms));
const r={status:'INCOMPLETE',audit:'bedca3bc4f5e100417893c5772fde659eadfc6e4',product:'bc6e99f4c6d474af5e7533bfa73d852614848e1b',dll:hash(dll),seed:hash(seed),scope:'ordinary V439 Layers object-vs-layer action scope, read-only visible default layer in disposable SQLite',photos:[],http:[],checks:{}};
assert.equal(r.dll,'a7907c9483f6284807d33ad246cfbe3e775d042e17e7585500a007254b3e4816');
assert.equal(fs.readFileSync('.pb-disposable','utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trim().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
assert.equal(fs.readFileSync('/proc/net/route','utf8').trim().split('\n').length,1);
const root=fs.mkdtempSync(path.join(lab,'owned-')),file=path.join(root,'database','Portfolio.db');
fs.mkdirSync(path.dirname(file),{recursive:true});fs.mkdirSync(path.join(root,'assets'));
const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
const own=new DatabaseSync(file);assert.equal(own.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');own.close();
const pageId='rr117-page',objectId='rr117-target',other='rr117-second',keeper='rr117-sibling';
function disk(){const d=new DatabaseSync(file,{readOnly:true});try{
 const w=d.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get(),m=JSON.parse(w.Payload),p=m.portfolios.find(a=>a.id===m.activePortfolioId),row=(id)=>d.prepare('SELECT PageRevision,PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(m.activeWorkspaceId,p.id,id);
 const page=(id)=>{const x=row(id);return x?.PagePayload?JSON.parse(x.PagePayload):p.pages.find(q=>q.id===id);};
 const pg=page(pageId),sibling=pg.visualObjects.find(x=>x.id===keeper),witness=pg.visualObjects.find(x=>x.id===objectId);
 assert(sibling&&witness);
 return {rev:w.Revision,rootSHA:sha(w.Payload),project:m.activeWorkspaceId,folio:p.id,pageIds:p.pages.map(a=>a.id),pageRev:row(pageId)?.PageRevision??null,text:witness.text,pageSHA:sha(JSON.stringify(pg)),layerCount:(pg.visualLayers??pg.layers??[]).length,siblingSHA:sha(JSON.stringify(sibling)),secondPageSHA:sha(JSON.stringify(page(other))),locked:!!pg.locked,objectLocked:!!witness.locked,integrity:d.prepare('PRAGMA integrity_check').get().integrity_check,fk:d.prepare('PRAGMA foreign_key_check').all()};
 }finally{d.close();}}
const save=()=>fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(r,null,2)+'\n');
let page,browser,app;
const shot=async(name)=>{const f=path.join(out,name+'.png');await page.screenshot({path:f,animations:'disabled',timeout:12000});r.photos.push({name,sha256:hash(f),bytes:fs.statSync(f).size});save();};
const until=async(f,label,n=130)=>{for(let i=0;i<n;i++){const v=await f();if(v)return v;await wait(75);}throw Error(label);};
(async()=>{
 const socket=net.createServer();await new Promise((ok,no)=>socket.once('error',no).listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+socket.address().port;await new Promise(ok=>socket.close(ok));
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,DOTNET_ROOT:process.env.DOTNET_ROOT,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:root,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',ASPNETCORE_URLS:origin,ConnectionStrings__Portfolio:'',ConnectionStrings__PortfolioSqlite:''};
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');app=spawn('dotnet',[dll],{env,cwd:pub,stdio:['ignore',log,log]});fs.closeSync(log);
 r.health=await until(async()=>{try{const q=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1000),redirect:'error'});if(q.ok)return q.json();r.lastHealth=q.status;}catch{}},'V439 readiness');
 assert.equal(r.health.version,'439.0.0');assert.equal(r.health.schema,3);assert.equal(r.health.browserVersion,439);
 browser=await chromium.launch({executablePath:'/workspace/shared/FA323-Recovery/browsers/chrome-headless-shell-linux64/chrome-headless-shell',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--renderer-process-limit=1']});r.browser=browser.version();
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1480,height:1040},serviceWorkers:'block'});await ctx.route('**/*',route=>{const u=new URL(route.request().url());return ['http:','https:'].includes(u.protocol)&&u.origin!==origin?route.abort():route.continue();});
 page=await ctx.newPage();page.setDefaultTimeout(18000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',q=>{const u=new URL(q.url()),m=q.request().method();if(u.origin===origin&&u.pathname.startsWith('/api/v1/')&&m!=='GET'){r.http.push({method:m,path:u.pathname,status:q.status()});save();}});
 const base=disk();await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const side=page.locator('.pb-sidebar'),content=page.locator('.pb-content'),projects=content.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}),dashboard=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
 const editor=content.locator('[data-v13-editor]').filter({visible:true}).first(), target=editor.locator('[data-v13-surface] [data-v13-object-id="'+objectId+'"]').filter({visible:true}).first();
 const input=editor.locator('textarea[data-v18-inline-editor]').filter({visible:true}).first();
 async function open(){if(!await editor.isVisible()){
  if(!await projects.isVisible()){const g=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await g.getAttribute('aria-expanded')!=='true')await g.click();await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();}
  await projects.waitFor();const row=content.locator('tr[data-row-key="'+base.project+'"]'),ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();await editor.waitFor();
 }}
 await dashboard.or(editor).first().waitFor();await open();const start=disk();assert.equal(start.text,base.text);


 const layerTab=page.getByText('لایه‌ها',{exact:true}).filter({visible:true}).first();
 const add=page.getByRole('button',{name:/لایهٔ جدید/}).filter({visible:true}).first();
 if(!await add.isVisible())await layerTab.click({timeout:10000});
 await add.waitFor();const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*لایه/}).filter({visible:true}).first();if(await pin.isVisible())await pin.click();
 const layerHeaders=page.locator('[data-v20-layer-header]').filter({visible:true});const count=await layerHeaders.count();assert(count>=1);
 const baseline=disk();assert.deepEqual(baseline,start);const next=baseline;
 const visibleNames=await page.getByRole('button',{name:/لایه.*پیش.?فرض|پیش.?فرض.*لایه/}).filter({visible:true}).all(); const labels=[];for(const n of visibleNames) labels.push({text:(await n.innerText()).trim(),aria:await n.getAttribute('aria-label')});r.checks.visibleLayerRoleButtons=labels;save();
 const visibleLayer=page.getByRole('button',{name:/^لای[ۀهٔ ]+پیش.?فرض$/}).filter({visible:true}).first();const fallback=page.getByText(/لایه.*پیش.?فرض/).filter({visible:true}).filter({hasNotText:/پنهان|نمایش/}).first();
 if(await visibleLayer.count())await visibleLayer.click({timeout:8000});else await fallback.click({timeout:8000});
 const layer=layerHeaders.first();
 const props=page.locator('.v20-layer-properties').filter({visible:true}).first();await props.waitFor();
 const raw=await layer.evaluate(el=>[...el.querySelectorAll('button')].map(b=>({action:b.dataset.v13Action,label:b.getAttribute('aria-label')||b.textContent.trim()})));
 const inputTypes=await props.evaluate(el=>[...el.querySelectorAll('input')].map(n=>n.type));
 assert.deepEqual(raw.map(x=>x.action),['toggle-layer-visible','select-layer','delete-layer']);
 assert.deepEqual(inputTypes,['text','checkbox']);
 assert.deepEqual(disk(),next);assert.equal(r.http.length,0);
 r.checks.layer={headerActions:raw,propertyInputTypes:inputTypes,checkedOfferedLock:false,firstLayerCount:count,afterLayerCount:count};await shot('ordinary-selected-layer-controls');
 const targetRow=page.locator('[data-v20-object-row*="'+objectId+'"]').filter({visible:true}).first();
 const objectLock=targetRow.getByRole('button',{name:/قفل‌کردن|بازکردن قفل/}).filter({visible:true}).first();await objectLock.waitFor({timeout:9000});
 const isLocked=await objectLock.getAttribute('aria-pressed'); assert.equal(isLocked,String(next.objectLocked));await shot('object-lock-offered-separately');
 assert.deepEqual(disk(),next);assert.equal(r.http.length,0);assert.equal(hash(seed),r.seed);assert.deepEqual(errors,[]);
 assert.equal(next.integrity,'ok');assert.deepEqual(next.fk,[]);
 r.checks.objectControl={detected:true,ariaPressed:isLocked,invoked:false,scope:'object row only'};r.checks.sqlite={before:baseline,after:next};r.status='OBSERVED';
})().catch(async e=>{r.error=String(e.stack||e).slice(0,3500);process.exitCode=1;if(page)try{await shot('unexpected-state');}catch{};}).finally(async()=>{r.utc=new Date().toISOString();save();if(browser)await browser.close().catch(()=>{});if(app&&app.exitCode===null){const x=once(app,'exit');app.kill('SIGTERM');await Promise.race([x,wait(2000)]);}console.log(JSON.stringify({status:r.status,error:r.error,pictures:r.photos.length,checks:Object.keys(r.checks)}));});
