'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-378',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]);
assert(dll.startsWith('/tmp/pb-v426-'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
const baseUrl='http://127.0.0.1:'+process.env.PB_APP_PORT,wait=ms=>new Promise(r=>setTimeout(r,ms)),hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const r={status:'NOT_FINISHED',assemblySha256:hash(fs.readFileSync(dll)),destinationRequests:[],screenshots:[]};
fs.mkdirSync(o,{recursive:true});const data=fs.mkdtempSync(path.join(lab,'data','rr378-website-static-')),dbPath=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.join(data,'database'));
fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});const src=new DatabaseSync(seed,{readOnly:true}),seedHash=hash(fs.readFileSync(seed));src.prepare('VACUUM INTO ?').run(dbPath);src.close();const d0=new DatabaseSync(dbPath);assert.equal(d0.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');d0.close();
const dest='https://example.invalid/about',wide='rr378-static-fit',tiny='rr378-static-clipped';
const both=[{id:wide,x:20,y:25,w:165,h:42,caption:'About us'},{id:tiny,x:20,y:105,w:18,h:7,caption:'About us — ordinary longer static caption'}];
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
let app,b,page;
async function shot(name){const p=path.join(o,name+'.png');await page.screenshot({path:p,animations:'disabled',timeout:10000});r.screenshots.push({name,sha256:hash(fs.readFileSync(p))});persist();}
async function get(route){const x=await fetch(baseUrl+route,{signal:AbortSignal.timeout(4500)});assert(x.ok);return x.json();}
async function until(fn,reason){for(let i=0;i<140;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(reason);}
async function close(){if(!app||app.exitCode!==null||app.signalCode!==null)return;const e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(2000).then(()=>false)])){app.kill('SIGKILL');await e;}}
(async()=>{try{
 const z=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',z,z]});fs.closeSync(z);
 await until(async()=>{try{const h=await get('/api/health');return h.version==='426.0.0'&&h.databaseProvider==='SQLite';}catch{return false;}},'V426 readiness');
 const start=await get('/api/v1/workspace'),d=JSON.parse(start.payload),pid=d.activeWorkspaceId,portfolioId=d.activePortfolioId,p=d.portfolios.find(v=>v.id===portfolioId),first=p.pages[0];
 first.visualObjects.push(...both.map(({caption,...x})=>({...x,type:'ourWebsite',name:'RR378 static Website witness',visible:true,locked:false,websiteOptions:{url:dest,displayText:caption,showWWW:true,showGlobe:true,iconPosition:'left',fontFamily:'Arial',fontSize:12,iconSize:22,spacing:5,alignment:'center',fontColor:'#152638',iconColor:'#087b80',opacity:1}})));d.pages=p.pages;
 const put=await fetch(baseUrl+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:start.revision,payload:JSON.stringify(d)})});assert.equal(put.status,200);r.syntheticFixtureSetup={http:put.status,revision:(await put.json()).revision};
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const c=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1120},serviceWorkers:'block'});page=await c.newPage();page.setDefaultTimeout(12000);
 page.on('request',q=>{const u=new URL(q.url());if(u.hostname==='example.invalid')r.destinationRequests.push({method:q.method(),url:u.origin});});let opened=0;c.on('page',()=>opened++);
 await page.goto(baseUrl+'/',{waitUntil:'domcontentloaded'});const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});await dash.waitFor();
 const body=page.locator('.pb-content'),side=page.locator('.pb-sidebar'),ed=body.locator('[data-v13-editor]').filter({visible:true}).first();
 async function open(){
  const g=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await g.getAttribute('aria-expanded')!=='true')await g.click();
  await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const row=body.locator('tr[data-row-key="'+pid+'"]'),q=row.locator('button.ant-table-row-expand-icon');if(await q.getAttribute('aria-expanded')!=='true')await q.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(d.portfolios.findIndex(p=>p.id===portfolioId)).click();
  await ed.waitFor();
 }
 await open();
 const shape=id=>ed.locator('[data-v13-object-id="'+id+'"] [data-nsp-website]').filter({visible:true}).first();
 async function observed(id){
  const element=shape(id);await element.waitFor();return element.evaluate(e=>{
   const caption=e.querySelector('[data-nsp-website-caption]'),globe=e.querySelector('[data-nsp-website-globe]');
   const one=x=>({left:x.offsetLeft,top:x.offsetTop,w:x.offsetWidth,h:x.offsetHeight,scrollW:x.scrollWidth,scrollH:x.scrollHeight,cw:x.clientWidth,ch:x.clientHeight});
   return {caption:caption.textContent,tag:e.tagName,linkOrEmbed:e.querySelectorAll('a,iframe,img').length,globe:Boolean(globe.querySelector('svg')),container:{width:e.clientWidth,height:e.clientHeight},captionBox:one(caption),globeBox:one(globe)};
  });
 }
 const visible=[await observed(wide),await observed(tiny)];
 assert.deepEqual(visible.map(x=>x.caption),both.map(x=>x.caption));assert(visible.every(x=>x.tag==='DIV'&&x.linkOrEmbed===0&&x.globe));
 function clips(x,y){return y.left<-1||y.top<-1||y.left+y.w>x.width+1||y.top+y.h>x.height+1||y.scrollW>y.cw+1||y.scrollH>y.ch+1;}
 assert(!clips(visible[0].container,visible[0].globeBox));assert(clips(visible[1].container,visible[1].globeBox)||clips(visible[1].container,visible[1].captionBox));
 r.visual=visible;await shape(wide).scrollIntoViewIfNeeded();await shot('01-live-custom-caption-exact-and-clipped-control');
 await page.reload({waitUntil:'domcontentloaded'});await dash.or(ed).first().waitFor();if(!await ed.isVisible())await open();
 assert.deepEqual([(await observed(wide)).caption,(await observed(tiny)).caption],both.map(x=>x.caption));
 await shape(wide).scrollIntoViewIfNeeded();await shot('02-real-browser-reopen-static-captions');
 const db=new DatabaseSync(dbPath,{readOnly:true}),sql=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get(),s=JSON.parse(sql.Payload).portfolios.find(x=>x.id===portfolioId).pages.find(x=>x.id===first.id);
 r.sqlite={revision:sql.Revision,captions:both.map(x=>s.visualObjects.find(y=>y.id===x.id).websiteOptions.displayText),integrity:db.prepare('PRAGMA quick_check').get().quick_check};db.close();
 assert.deepEqual(r.sqlite.captions,both.map(x=>x.caption));assert.equal(r.sqlite.revision,r.syntheticFixtureSetup.revision);assert.equal(r.sqlite.integrity,'ok');
 assert.deepEqual(r.destinationRequests,[]);assert.equal(opened,0);assert.equal(hash(fs.readFileSync(seed)),seedHash);
 r.status='OBSERVED';await c.close();
}catch(e){r.error=e.stack;console.error(r.error);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1600)]);await close();console.log(JSON.stringify({status:r.status,error:r.error,controls:r.visual,destinationRequests:r.destinationRequests}));}})();
