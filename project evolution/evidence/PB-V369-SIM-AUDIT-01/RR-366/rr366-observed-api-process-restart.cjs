'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-366',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]);
assert(dll.startsWith('/tmp/pb-v400-')||dll.startsWith('/tmp/pb-v420-')||dll.startsWith(path.join(lab,'references')+path.sep));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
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
 const sourceDir=path.dirname(path.dirname(seed)),data=fs.mkdtempSync(path.join(lab,'data','rr366-transport-')),db=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(db));
 const initial=new DatabaseSync(seed,{readOnly:true});initial.prepare('VACUUM INTO ?').run(db);initial.close();
 const cloned=new DatabaseSync(db);assert.equal(cloned.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');cloned.close();
 for(const sub of ['assets','office-connection'])fs.cpSync(path.join(sourceDir,sub),path.join(data,sub),{recursive:true});
 const env={...process.env,Portfolio__DataRoot:data};assert(!fs.existsSync(path.join(lab,'data/office-fixture/mode.json')));
 function startOffice(name){return worker('python3',[path.join(lab,'output/RR-366/rr366-observed-healthy-office-fixture.py')],{...env,PYTHONDONTWRITEBYTECODE:'1',PYTHONPATH:path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01')},name);}
 office=startOffice('office-healthy');
 await until(async()=>{try{return (await fetch(officeUrl+'/api/v1/auth/me')).status===401;}catch{return false;}},'Office synthetic readiness');
 server=worker('dotnet',[dll],env,'actual-kestrel'); const h=await get('/api/health');assert.equal(h.version,process.argv.includes('v420')?'420.0.0':process.argv.includes('v419')?'419.0.0':'400.0.0');assert.equal(h.databaseProvider,'SQLite');r.version=h.version;r.officePort=Number(process.env.PB_OFFICE_PORT);
 const snap=async()=>{const x=await get('/api/v1/workspace');return {...x,d:JSON.parse(x.payload)};};
 const raw=await snap(), id=raw.d.activeWorkspaceId,pid=raw.d.activePortfolioId;
 const lookup=x=>x.d.portfolios.find(r=>r.id===pid).nspDataControls.find(c=>c.type==='hotelContext');const control=lookup(raw);assert.equal(control.name,'RR221 Hotel Context Five Stars');assert.equal(control.snapshot.records.length,40);r.portfolioId=pid;r.seedRevision=raw.revision;
 r.ordinaryStop=null;
 const q=raw.d.globalQueries.find(x=>x.name==='Profile 1');assert(q);
 const part=q.parts?.find(x=>x.entity==='projects')||q;
 const configured=await get('/api/v1/office-connection');assert(configured.configured);
 const expected=control.snapshot.records.map(x=>String(x.projectId));
 async function preview(label){
  const t=performance.now();
  const res=await fetch(url+'/api/v1/office-query/preview',{method:'POST',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({entity:'projects',profileId:q.id,revision:q.revision,filter:part.filter,sort:part.sort,descending:!!part.descending,page:1,connectionId:configured.connectionId}),signal:AbortSignal.timeout(15000)});
  const body=await res.json();const saved=await snap();assert.deepEqual(lookup(saved).snapshot,control.snapshot);assert.equal(saved.revision,raw.revision);
  const row={label,status:res.status,message:typeof body.message==='string'?body.message:undefined,records:body.items?.length,exactRecords:body.items?.map(x=>String(x.id)).every((x,i)=>x===expected[i]),revision:saved.revision,cachedSnapshotEqual:true,ms:Math.round(performance.now()-t)};
  console.log(JSON.stringify(row));return row;
 }
 r.normalRounds.push(await preview('healthy control'));assert.equal(r.normalRounds[0].status,200);assert(r.normalRounds[0].exactRecords);
 await stop(office);office=null;
 r.ordinaryStop=await preview('ordinary simulator process stopped');assert.equal(r.ordinaryStop.status,502);assert(r.ordinaryStop.message);
 office=startOffice('office-restarted');await until(async()=>{try{return (await fetch(officeUrl+'/api/v1/auth/me')).status===401;}catch{return false;}},'normal restart readiness');
 r.normalRecovery=await preview('same simulator normally restarted');assert.equal(r.normalRecovery.status,200);assert.equal(r.normalRecovery.records,40);assert(r.normalRecovery.exactRecords);
 const reader=new DatabaseSync(db,{readOnly:true});const row=reader.prepare('SELECT Revision,Payload FROM PB_Workspace').get();r.sqliteCheck=reader.prepare('PRAGMA quick_check').get().quick_check;reader.close();
 assert.equal(row.Revision,raw.revision);assert.deepEqual(lookup({d:JSON.parse(row.Payload)}).snapshot,control.snapshot);assert.equal(r.sqliteCheck,'ok');r.actualSQLiteRevision=row.Revision;
 assert.equal(hash(seed),r.inputSeedSha256);r.status='OBSERVED';
}catch(e){r.error=e.stack;console.error(r.error);process.exitCode=1;}
finally{await stop(server);await stop(office);r.utc=new Date().toISOString();fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,ordinaryStop:r.ordinaryStop,normalRecovery:r.normalRecovery}));}})();
