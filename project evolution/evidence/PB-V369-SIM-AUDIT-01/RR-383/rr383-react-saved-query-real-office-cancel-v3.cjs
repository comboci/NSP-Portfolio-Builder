'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-383',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5];
assert(dll.startsWith('/pb-release/'));assert(['430.0.0','431.0.0'].includes(version));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,officeUrl='http://127.0.0.1:'+process.env.PB_OFFICE_PORT,key='/api/v1/office-connection',previewPath='/api/v1/office-query/preview',wait=ms=>new Promise(r=>setTimeout(r,ms)), hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return{resolve,promise};};
const r={status:'NOT_FINISHED',version,scope:'Actual React ordinary preview, cancel and navigate on a delayed completed loopback Office status response; no data changes.',screenshots:[],receipt:[],ordinaryWrites:[]};
fs.mkdirSync(o,{recursive:true});let browser,page,server,office,gate;
function save(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
async function shot(n){const p=path.join(o,n+'.png');await page.screenshot({path:p,animations:'disabled',timeout:21000});r.screenshots.push({name:n,sha256:hash(p)});save();}
async function stop(c){if(!c||c.exitCode!==null||c.signalCode!==null)return;const e=once(c,'exit');c.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1700).then(()=>false)])){c.kill('SIGKILL');await e;}}
async function until(f,why){for(let i=0;i<240;i++){try{const y=await f();if(y)return y;}catch{}await wait(110);}throw Error(why);}
function child(cmd,args,env,name){const fd=fs.openSync(path.join(o,name+'.log'),'w');const c=spawn(cmd,args,{env,cwd:path.join(repo,'server'),stdio:['ignore',fd,fd]});fs.closeSync(fd);return c;}
(async()=>{try{
 const sourceDir=path.dirname(path.dirname(seed)),data=fs.mkdtempSync(path.join(lab,'data','rr383-saved-preview-')),sqlPath=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(sqlPath));
 const db=new DatabaseSync(seed,{readOnly:true});db.prepare('VACUUM INTO ?').run(sqlPath);db.close();
 const clone=new DatabaseSync(sqlPath);assert.equal(clone.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');clone.close();
 for(const sub of ['assets','office-connection'])fs.cpSync(path.join(sourceDir,sub),path.join(data,sub),{recursive:true});
 const c=JSON.parse(fs.readFileSync(path.join(data,'office-connection/connection.json'),'utf8'));assert.equal(c.baseUrl,officeUrl+'/');
 assert(!fs.existsSync(path.join(lab,'data/office-fixture/mode.json')));
 const env={...process.env,Portfolio__DataRoot:data};
 office=child('python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/rr226_office_fixture.py')],{...env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01')},'isolated-office');
 await until(async()=>{const p=await fetch(officeUrl+'/api/v1/auth/me');return p.status===401;},'isolated fixture ready');
 server=child('dotnet',[dll],env,'actual-kestrel');
 await until(async()=>{const r=await fetch(url+'/api/health');const x=await r.json();return x.version===version&&x.databaseProvider==='SQLite';},'actual pinned product SQLite ready');
 const start=await(await fetch(url+'/api/v1/workspace')).json();
 const sqlite=()=>{const d=new DatabaseSync(sqlPath,{readOnly:true});const a=d.prepare('SELECT Revision,Payload FROM PB_Workspace').get();assert.equal(d.prepare('PRAGMA quick_check').get().quick_check,'ok');const p=JSON.parse(a.Payload);d.close();return {revision:a.Revision,active:p.activeWorkspaceId,saved:p.globalQueries.map(x=>({id:x.id,revision:x.revision})),payloadSHA256:crypto.createHash('sha256').update(a.Payload).digest('hex')};};
 r.before=sqlite();r.seedSHA256=hash(seed);r.actualProductSHA256=hash(dll);assert.equal(r.before.revision,start.revision);
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1050},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(24000);
 page.on('request',req=>{const u=new URL(req.url());if(u.origin!==url)return;const m=req.method();if(['PUT','PATCH','DELETE'].includes(m)||m==='POST'&&u.pathname!==previewPath&&/^\/api\/v1\//.test(u.pathname))r.ordinaryWrites.push({method:m,route:u.pathname});});
 page.on('response',res=>{const p=new URL(res.url()).pathname,m=res.request().method();if(p===previewPath&&m==='POST'){r.receipt.push({kind:'ordinary-query',status:res.status()});if(gate)gate.previewDone=true;}else if(p===key&&m==='GET')r.receipt.push({kind:'ordinary-connection-status',status:res.status()});});
 await page.route(u=>u.origin===url&&u.pathname===key,async route=>{
  const g=gate;
  if(!g||g.used||!g.previewDone||route.request().method()!=='GET'){await route.continue();return;}
  g.used=true;const actual=await route.fetch({maxRetries:0});
  assert.equal(actual.status(),200);const response=await actual.json();assert(response.configured&&/^[a-f0-9]{64}$/.test(response.connectionId));
  r.receipt.push({kind:'real-final-status-held-before-browser-delivery',status:actual.status(),action:g.kind});
  g.arrived.resolve();await g.release.promise;await route.fulfill({response:actual}).catch(()=>{});
  r.receipt.push({kind:'released-unmodified-final-status',status:actual.status(),action:g.kind});g.done.resolve();
 });
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});const side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});await dash.waitFor();
 const list=content.getByRole('heading',{name:'کوئری‌های رزومه',exact:true});
 async function officeQuery(){
  if(await list.isVisible())return;
  const action=side.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});
  if(await action.getAttribute('aria-expanded')!=='true')await action.click();
  await side.locator('[role=menuitem]').filter({hasText:/^Data Query Builder$/}).click({noWaitAfter:true});await list.waitFor();
 }
 const result=q=>q.locator('section[aria-label="نتیجه پیش‌نمایش"]');

 const savedEntry=JSON.parse(start.payload).globalQueries.find(x=>x.name==='Profile 1');assert(savedEntry);
 const savedQuery=async()=>{
  await officeQuery();const row=content.locator('tr[data-row-key='+JSON.stringify(savedEntry.id)+']').filter({visible:true}).first();
  await row.waitFor();assert.match(await row.innerText(),/Profile 1/);
  const trigger=row.locator('button').filter({hasText:/پیش.*نمایش/}).first();
  await trigger.click({noWaitAfter:true});
  const q=page.getByRole('dialog').filter({hasText:/پیش.*نمایش کوئری ذخیره/}).first();
  await q.waitFor();await q.getByText('پروژه‌ها: متصل',{exact:true}).waitFor();
  return q;
 };

 const previewBtn=q=>q.locator('button').filter({hasText:/پیش‌نمایش/}).last();
 const ids=async q=>result(q).locator('tr[data-row-key]').evaluateAll(xs=>xs.map(x=>Number(x.dataset.rowKey)));
 const expected=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'),'utf8')).office.oracle.eligible_ids.map(Number);
 const close=async q=>{
  const cancel=q.getByRole('button',{name:'انصراف',exact:true}).filter({visible:true}).first();
  if(await cancel.count()&&!await cancel.isDisabled())await cancel.click({noWaitAfter:true});
  else{
   const x=q.getByRole('button',{name:/^Close$|^بستن$/}).filter({visible:true}).first();
   if(await x.count()&&!await x.isDisabled())await x.click({noWaitAfter:true});else await page.keyboard.press('Escape');
  }
  await q.waitFor({state:'hidden'});
 };
 const stable=async file=>{
  const q=await savedQuery();
  await until(async()=>JSON.stringify(await ids(q))===JSON.stringify(expected),'normal ordered synthetic query results');await shot(file);
  await close(q);return expected;
 };
 r.vanilla=await stable('01-stable-exact-query-preview');
 for(const kind of ['cancel','cancel-and-leave-query-route']){
  const g={kind,previewDone:false,used:false,arrived:deferred(),release:deferred(),done:deferred()};gate=g;
  const q=await savedQuery();
  await Promise.race([g.arrived.promise,wait(22000).then(()=>{throw Error('real final ordinary status was not pending');})]);
  assert.equal(await result(q).count(),0);
  await shot(kind+'-real-final-status-pending-no-results');
  await close(q);
  if(kind==='cancel-and-leave-query-route'){await side.locator('[role=menuitem]').filter({hasText:/^داشبورد$/}).first().click({noWaitAfter:true});await dash.waitFor();}
  g.release.resolve();await g.done.promise;gate=undefined;
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await page.locator('section[aria-label="نتیجه پیش‌نمایش"]:visible').count(),0);
  assert.equal(await page.getByRole('dialog').filter({hasText:/پیش.*نمایش کوئری ذخیره/}).count(),0);
  if(kind==='cancel')await list.waitFor();else await dash.waitFor();
  await shot(kind+'-late-ordinary-response-does-not-paint');
 }
 r.reopened=await stable('06-normal-reopened-query-unchanged');r.after=sqlite();
 assert.deepEqual(r.before,r.after);assert.equal(hash(seed),r.seedSHA256);assert.deepEqual(r.ordinaryWrites,[]);
 r.status='OBSERVED';save();
}catch(e){r.error=e.stack;console.error(e.stack);if(page)await shot('unexpected-state').catch(()=>{});process.exitCode=1;}
finally{gate?.release.resolve();r.utc=new Date().toISOString();save();if(browser)await Promise.race([browser.close().catch(()=>{}),wait(2200)]);await stop(server);await stop(office);console.log(JSON.stringify({version,status:r.status,error:r.error,receipt:r.receipt,ordinaryWrites:r.ordinaryWrites}));}})();
