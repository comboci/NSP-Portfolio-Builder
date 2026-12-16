'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-372',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]);
assert(dll.startsWith('/tmp/pb-v421-')||dll.startsWith('/tmp/pb-v420-')||dll.startsWith(path.join(lab,'references')+path.sep));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const specialized=process.argv[5]==='instrumented',takeBoundedHeap=process.argv.includes('heap'), locatorOnly=process.argv.includes('locators');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,officeUrl='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex'), wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',instrumented:specialized,normalRounds:[],samples:[],browserWrites:[],browserOfficeReceipts:[],productAssemblySha256:hash(dll),inputSeedSha256:hash(seed)};
fs.mkdirSync(o,{recursive:true});let browser,page,server,office,cdp;
async function stop(c){if(!c||c.exitCode!==null||c.signalCode!==null)return;const e=once(c,'exit');c.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(2200).then(()=>false)])){c.kill('SIGKILL');await e;}}
async function get(p){for(let i=0;i<150;i++){try{const x=await fetch(url+p);if(x.ok)return x.json();}catch{}await wait(100);}throw Error('No HTTP '+p);}
async function until(f,label){for(let i=0;i<120;i++){const x=await f();if(x)return x;await wait(100);}throw Error(label);}
function worker(cmd,args,env,name){const log=fs.openSync(path.join(o,name+'.log'),'w');const child=spawn(cmd,args,{env,cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);return child;}
(async()=>{try{
 const sourceDir=path.dirname(path.dirname(seed)),data=fs.mkdtempSync(path.join(lab,'data','rr372-valid-office-')),db=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(db));
 const initial=new DatabaseSync(seed,{readOnly:true});initial.prepare('VACUUM INTO ?').run(db);initial.close();
 const cloned=new DatabaseSync(db);assert.equal(cloned.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');cloned.close();
 for(const sub of ['assets','office-connection'])fs.cpSync(path.join(sourceDir,sub),path.join(data,sub),{recursive:true});
 const env={...process.env,Portfolio__DataRoot:data};assert(!fs.existsSync(path.join(lab,'data/office-fixture/mode.json')));
 function startOffice(name){return worker('python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/rr226_office_fixture.py')],{...env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01')},name);}
 office=startOffice('office-healthy');
 await until(async()=>{try{return (await fetch(officeUrl+'/api/v1/auth/me')).status===401;}catch{return false;}},'Office synthetic readiness');
 server=worker('dotnet',[dll],env,'actual-kestrel'); const h=await get('/api/health');assert.equal(h.version,'421.0.0');assert.equal(h.databaseProvider,'SQLite');r.version=h.version;r.officePort=Number(process.env.PB_OFFICE_PORT);
 const snap=async()=>{const x=await get('/api/v1/workspace');return {...x,d:JSON.parse(x.payload)};};
 const raw=await snap(), id=raw.d.activeWorkspaceId,pid=raw.d.activePortfolioId;
 const lookup=x=>x.d.portfolios.find(r=>r.id===pid).nspDataControls.find(c=>c.type==='hotelContext');const control=lookup(raw);assert.equal(control.name,'RR221 Hotel Context Five Stars');assert.equal(control.snapshot.records.length,40);r.portfolioId=pid;r.seedRevision=raw.revision;
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1250},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(30000);
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});
 const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}), side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const editor=content.locator('[data-v13-editor]').first(),panel=editor.locator('[data-nsp-control-properties]').first();
 await dash.waitFor();
 const shot=n=>page.screenshot({path:path.join(o,n+'.png'),animations:'disabled',timeout:45000});
 async function dashboard(){await side.locator('[role=menuitem]').filter({hasText:/^داشبورد$/}).first().click({noWaitAfter:true});await dash.waitFor();}
 async function showControl(){
  const file=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await file.getAttribute('aria-expanded')!=='true')await file.click();
  await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();const row=content.locator('tr[data-row-key="'+id+'"]'), exp=row.locator('button.ant-table-row-expand-icon');
  if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(raw.d.portfolios.findIndex(p=>p.id===pid)).click({noWaitAfter:true});
  await editor.waitFor();
  await editor.getByRole('button',{name:control.name,exact:true}).filter({visible:true}).last().click({noWaitAfter:true});
  if(!await panel.isVisible()){
   const prop=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first();
   r.propertyTabConditionUsed=(r.propertyTabConditionUsed||0)+1;
   if(locatorOnly){await prop.locator('xpath=ancestor::button[1]').press('Enter');}
   else {const tab=await prop.evaluateHandle(n=>n.closest('button'));await tab.asElement().press('Enter');}
  }
  await panel.waitFor();
  const count=panel.getByText('Record Count: 40',{exact:true}).first();await count.waitFor();await count.evaluate(n=>n.scrollIntoView({block:'center'}));
 }
 await showControl();
 // Isolate route lifecycle from auto-refresh using the app's ordinary static control.
 const visibleMode=panel.getByText('Live — refresh on open/source change',{exact:true}).filter({visible:true}).last();
 await visibleMode.click();const opt=page.getByText('Static — saved snapshot',{exact:true}).filter({visible:true}).last();await opt.waitFor();await opt.click();
 const stable=await until(async()=>{const x=await snap();return lookup(x)?.dataMode==='static'?x:null;},'user-selected Static mode is durable');
 assert.equal(lookup(stable).snapshot.records.length,40);await shot('00-real-static-configuration-before-route-measurement');
 await dashboard();await showControl();
 const refresh=panel.getByRole('button',{name:'Refresh',exact:true}).first();
 const recordData=x=>lookup(x).snapshot.records.map(y=>[y.recordId,Object.keys(y.hotelImages??{}).sort()]);
 const fingerprint=x=>createHash('sha256').update(JSON.stringify(recordData(x))).digest('hex');
 const roleKeys=x=>Object.keys(lookup(x).snapshot.records.find(y=>y.recordId==='1001')?.hotelImages??{}).sort();
 const snapshotReceipt=x=>x.request().method()==='POST'&&new URL(x.url()).pathname==='/api/v1/office-query/snapshot';
 const expectRoles=['large','rectangle','small','square'];
 const baseline=fingerprint(stable);assert.deepEqual(roleKeys(stable),expectRoles); r.baselineFingerprint=baseline;
 async function runRefresh(label,healthy){
  const before=await snap();const t=performance.now();
  const pending=page.waitForResponse(snapshotReceipt,{timeout:20000});
  const [http]=await Promise.all([pending,(async()=>{if(!await panel.isVisible())await showControl();await refresh.waitFor({timeout:10000});await refresh.focus();assert(await refresh.evaluate(n=>n.getRootNode().activeElement===n));await refresh.press("Enter");})()]);const httpMs=Math.round(performance.now()-t);
  await http.finished();
  if(healthy){
   await panel.getByText('Record Count: 40',{exact:true}).first().waitFor();
   const after=await until(async()=>{const x=await snap();return x.revision>before.revision?x:null;},'expected durable refresh '+label);
   assert.equal(fingerprint(after),baseline);assert.deepEqual(roleKeys(after),expectRoles);
   await shot(label);return {label,http:http.status(),httpMs,durableMs:Math.round(performance.now()-t),revisions:[before.revision,after.revision],records:40,roles:roleKeys(after),fingerprint:fingerprint(after)};
  }
  await until(async()=>await refresh.isEnabled(),'interruption UI completion');
  const after=await snap();assert.equal(fingerprint(after),baseline);assert.deepEqual(roleKeys(after),expectRoles);
  await shot(label);return {label,http:http.status(),httpMs,revisions:[before.revision,after.revision],records:40,roles:roleKeys(after),fingerprint:fingerprint(after),meaning:'ordinary simulator service stop; existing snapshot retained'};
 }
 const q=raw.d.globalQueries.find(x=>x.name==='Profile 1');assert(q);
 const part=q.parts?.find(x=>x.entity==='projects')||q;
 const configured=await get('/api/v1/office-connection');assert(configured.configured);
 const expected=lookup(stable).snapshot.records.map(x=>String(x.projectId));
 const preview=await page.request.post(url+'/api/v1/office-query/preview',{headers:{'X-NSP-Write':'1'},data:{entity:'projects',profileId:q.id,revision:q.revision,filter:part.filter,sort:part.sort,descending:!!part.descending,page:1,connectionId:configured.connectionId}});
 assert.equal(preview.status(),200);const dp=await preview.json();assert.deepEqual(dp.items.map(x=>String(x.id)),expected);
 assert.equal(dp.hasMore,false);assert.deepEqual(lookup(await snap()).snapshot,lookup(stable).snapshot);
 r.actualNormalPreview={http:preview.status(),expectedCount:expected.length,exactOrder:true,hasMore:dp.hasMore,cachedSnapshotUnchanged:true};
 const newr=await runRefresh('01-visible-actual-eligible-refresh-40',true);assert.equal(newr.http,200);r.normalRounds.push(newr);
 const reader=new DatabaseSync(db,{readOnly:true});const row=reader.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
 assert.equal(row.Revision,newr.revisions[1]);assert.deepEqual(lookup({d:JSON.parse(row.Payload)}).snapshot.records.map(x=>String(x.projectId)),expected);
 r.sqliteCheck=reader.prepare('PRAGMA quick_check').get().quick_check;reader.close();assert.equal(r.sqliteCheck,'ok');r.sqliteReadbackRevision=row.Revision;
 await page.reload({waitUntil:'domcontentloaded'});await editor.or(dash).first().waitFor();if(!await dash.isVisible())await dashboard();await showControl();
 assert.deepEqual(lookup(await snap()).snapshot.records.map(x=>String(x.projectId)),expected);
 await shot('02-visible-browser-reopen-eligible-snapshot');
 assert.equal(hash(seed),r.inputSeedSha256);r.status='OBSERVED';await ctx.close();page=null;
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await page.screenshot({path:path.join(o,'failure.png'),animations:'disabled',timeout:12000}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1400)]);await stop(server);await stop(office);r.utc=new Date().toISOString();fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,normalRounds:r.normalRounds.length,ordinaryStop:r.ordinaryStop,normalRecovery:r.normalRecovery}));}})();
