'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),dll=fs.realpathSync(process.argv[2]),seed=fs.realpathSync(process.argv[3]),origin='http://127.0.0.1:'+process.env.PB_APP_PORT,out=path.join(lab,'output/RR-370',process.argv[4]);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert(dll.startsWith('/tmp/pb-v420-'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});const data=fs.mkdtempSync(path.join(lab,'data','rr370-normal-saves-')),dbPath=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(seed,'assets'),path.join(data,'assets'),{recursive:true});
const source=path.join(seed,'database/Portfolio.db'),orig=new DatabaseSync(source,{readOnly:true});orig.prepare('VACUUM INTO ?').run(dbPath);orig.close();
 const setup=new DatabaseSync(dbPath);assert.equal(setup.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");setup.close();
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),sourceHash=hash(fs.readFileSync(source)),delay=ms=>new Promise(r=>setTimeout(r,ms));
const result={status:'NOT_FINISHED',sourceHash,assemblySha256:hash(fs.readFileSync(dll)),starts:[],checkpoints:[],ordinaryExpectedSaves:512,retryControl:[],timeouts:0};
const headers={'Content-Type':'application/json','X-NSP-Write':'1',Origin:origin};
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
let p;
function save(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');}
const rounded=x=>Math.round(x*1000)/1000;
function stats(a){if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return {n:a.length,p50:rounded(s[Math.floor((s.length-1)*.50)]),p95:rounded(s[Math.floor((s.length-1)*.95)]),max:rounded(s.at(-1))};}
async function get(route){const t=performance.now();const r=await fetch(origin+route,{signal:AbortSignal.timeout(20000)});assert.equal(r.status,200);const doc=await r.json();return {doc,ms:performance.now()-t};}
async function put(envelope){const t=performance.now();const r=await fetch(origin+'/api/v1/workspace',{method:'PUT',headers,body:JSON.stringify(envelope),signal:AbortSignal.timeout(20000)});const body=await r.json();return {status:r.status,revision:body.revision,ms:performance.now()-t};}
async function stop(){if(!p||p.exitCode!==null||p.signalCode!==null)return;const e=once(p,'exit');p.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),delay(2300).then(()=>false)])){p.kill('SIGKILL');await e;}p=null;}
async function ready(n){
 const t=performance.now(),f=fs.openSync(path.join(out,'kestrel-'+n+'.log'),'w');p=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
 for(let i=0;i<160;i++){
  if(p.exitCode!==null)break;
  try{const {doc}=await get('/api/health');assert.equal(doc.version,'420.0.0');assert.equal(doc.databaseProvider,'SQLite');const first=await get('/api/v1/workspace');result.starts.push({completedSaves:n,readyAndFirstWorkspaceMs:rounded(performance.now()-t),firstWorkspaceMs:rounded(first.ms),revision:first.doc.revision});return first.doc;}catch{}
  await delay(60);
 }
 throw Error('Readiness failed');
}
function inspect(sampleOperation){
 const bytes=f=>fs.existsSync(f)?fs.statSync(f).size:0;
 const d=new DatabaseSync(dbPath,{readOnly:true});
 const table=d.prepare("SELECT 1 FROM sqlite_master WHERE name='PB_OperationReceipt'").get();
 const pageSize=d.prepare('PRAGMA page_size').get().page_size,pageCount=d.prepare('PRAGMA page_count').get().page_count,free=d.prepare('PRAGMA freelist_count').get().freelist_count;
 const w=d.prepare('SELECT Revision,Payload,LastDiskOperation FROM PB_Workspace WHERE Id=1').get();
 let ledger={count:0};if(table){
  const agg=d.prepare('SELECT count(*) AS count,min(CommittedRevision) AS minimum,max(CommittedRevision) AS maximum FROM PB_OperationReceipt').get();const t=performance.now();
  const direct=d.prepare('SELECT BaseRevision,PayloadSha256,CommittedRevision FROM PB_OperationReceipt WHERE OperationId=?');
  for(let i=0;i<40;i++)direct.get(sampleOperation??w.LastDiskOperation);const lookupAfterPrepareMs=rounded((performance.now()-t)/40);
  const plan=d.prepare('EXPLAIN QUERY PLAN SELECT BaseRevision,PayloadSha256,CommittedRevision FROM PB_OperationReceipt WHERE OperationId=?').all(sampleOperation??w.LastDiskOperation).map(x=>x.detail);
  let storagePageBytes=null;try{storagePageBytes=d.prepare("SELECT sum(pgsize) AS bytes FROM dbstat WHERE name='PB_OperationReceipt' OR name='sqlite_autoindex_PB_OperationReceipt_1'").get().bytes;}catch{}
  ledger={...agg,plan,lookupMeanFortyMs:lookupAfterPrepareMs,storagePageBytes,receipt:direct.get(sampleOperation??w.LastDiskOperation)??null};
 }
 const q=d.prepare('PRAGMA quick_check').get().quick_check;d.close();assert.equal(q,'ok');
 return {mainDbBytes:bytes(dbPath),walBytes:bytes(dbPath+'-wal'),pageSize,pageCount,free,ledger,workspaceRevision:w.Revision,workspaceHash:hash(w.Payload)};
}
const cuts=new Set([32,128,256,512]);const retained=new Map();
(async()=>{try{
 let snap=await ready(0),writeMs=[];const initial=inspect(null),baseCount=initial.ledger.count;result.baseline=initial;
 for(let i=1;i<=512;i++){
  const diskOperation='rr370-ordinary-'+crypto.randomUUID(),payload=JSON.stringify({...JSON.parse(snap.payload),activeWorkspaceName:'RR370 ordinary bounded title '+String(i).padStart(4,'0')});
  const envp={expectedRevision:snap.revision,diskOperation,payload};const answer=await put(envp);
  assert.equal(answer.status,200);assert.equal(answer.revision,snap.revision+1);writeMs.push(answer.ms);snap={revision:answer.revision,payload};
  if([1,32,128,256,512].includes(i))retained.set(i,{envp,revised:answer.revision,hash:hash(payload)});
  if(cuts.has(i)){
   const pre=inspect(retained.get(1).envp.diskOperation);assert.equal(pre.workspaceRevision,snap.revision);assert.equal(pre.ledger.count,baseCount+i);assert.equal(pre.ledger.receipt.PayloadSha256,retained.get(1).hash.toUpperCase());
   const normalReads=[];for(let j=0;j<10;j++)normalReads.push((await get('/api/v1/workspace')).ms);
   const m={completedSaves:i,online:pre,writeHttpMs:stats(writeMs),workspaceGetHttpMs:stats(normalReads)};writeMs=[];result.checkpoints.push(m);
   if(i===128||i===512){
    await stop();m.afterCleanStop=inspect(retained.get(1).envp.diskOperation);assert.equal(m.afterCleanStop.ledger.count,baseCount+i);
    const restarted=await ready(i);assert.equal(restarted.revision,snap.revision);snap=restarted;
    for(const [k,x] of retained){const r=await put(x.envp);assert.equal(r.status,200);assert.equal(r.revision,x.revised);result.retryControl.push({afterRestartAt:i,originalNormalSave:k,responseStatus:r.status,originalRevision:r.revision,ms:rounded(r.ms)});}
    const stable=inspect(retained.get(1).envp.diskOperation);assert.equal(stable.workspaceRevision,pre.workspaceRevision);assert.equal(stable.workspaceHash,pre.workspaceHash);assert.equal(stable.ledger.count,pre.ledger.count);
    m.afterExactRetries=stable;
   }
   console.log(JSON.stringify({n:i,count:pre.ledger.count,dbBytes:pre.mainDbBytes,walBytes:pre.walBytes,receiptPagesBytes:pre.ledger.storagePageBytes,putHttpMs:m.writeHttpMs}));save();
  }
 }
 assert.equal(sourceHash,hash(fs.readFileSync(source)));result.status='OBSERVED';
}catch(e){result.error=e.stack;console.error(result.error);process.exitCode=1;}
finally{await stop();result.endUtc=new Date().toISOString();save();console.log(JSON.stringify({status:result.status,retries:result.retryControl.length,error:result.error}));}})();
