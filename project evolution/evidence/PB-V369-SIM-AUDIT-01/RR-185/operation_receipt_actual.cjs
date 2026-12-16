'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-185');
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
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr185-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const sha=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
  const named=(base,name)=>JSON.stringify({...JSON.parse(base),activeWorkspaceName:name});
  const id='rr185-lab-operation-'+require('node:crypto').randomUUID(), asset='RR185 synthetic accepted one', different='RR185 different payload same operation';
  const firstText=named(initial.payload,asset);
  let realCommit;
  const client=require(path.join(repo,'server/Editor/workspace-client.js')).createWorkspaceClient(async(route,options)=>{
   const response=await fetch(new URL(route,url+'/'),options);
   if(options?.method==="PUT"){
    realCommit={status:response.status};realCommit.body=await response.json();
    throw new TypeError('RR185 lab transport lost verified backend response');
   }
   return response;
  });
  await assert.rejects(()=>client.save(initial.revision,firstText,id),e=>e.code==='WRITE_UNCERTAIN');
  const recovered=await client.diskReceipt(id,initial.revision);
  const sent={expectedRevision:initial.revision,diskOperation:id,payload:firstText};
  const send=async envelope=>{
   const res=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(envelope)});
   const body=await res.json();const ws=await json('/api/v1/workspace');
   return {status:res.status,body,state:{revision:ws.revision,operation:ws.lastDiskOperation,workspaceSHA:sha(ws.payload),name:JSON.parse(ws.payload).activeWorkspaceName}};
  };
  assert.equal(recovered,true);assert.deepEqual(realCommit,{status:200,body:{revision:initial.revision+1}});
  const replay=await send(sent);
  const conflictingStale=await send({...sent,payload:named(firstText,different)});
  const current=await json('/api/v1/workspace');
  const conflictingFresh=await send({...sent,expectedRevision:current.revision,payload:named(firstText,different)});
  const sqlite=new DatabaseSync(file,{readOnly:true});const row=sqlite.prepare('SELECT Revision,LastDiskOperation,Payload FROM PB_Workspace WHERE Id=1').get();const integrity=sqlite.prepare('PRAGMA integrity_check').get().integrity_check;const fk=sqlite.prepare('PRAGMA foreign_key_check').all();sqlite.close();
  r.result={base:initial.revision,realCommit,recoveredByActualClient:recovered,replay,conflictingStale,conflictingFresh,sqlite:{revision:row.Revision,operation:row.LastDiskOperation,workspaceSHA:sha(row.Payload),name:JSON.parse(row.Payload).activeWorkspaceName,integrity,fk}};
  assert.equal(integrity,'ok');assert.deepEqual(fk,[]);assert.equal(row.LastDiskOperation,id);
  if(replay.status!==200||replay.body.revision!==initial.revision+1||conflictingStale.status!==409||conflictingFresh.status!==409||row.Revision!==initial.revision+1){
    r.error='Actual operation receipt did not provide idempotent acknowledged replay and reject conflicting operation reuse';process.exitCode=1;
  }else {
   const newer=await send({expectedRevision:initial.revision+1,diskOperation:'rr185-following-'+require('node:crypto').randomUUID(),payload:named(firstText,'RR185 unrelated following write')});
   assert.equal(newer.status,200);assert.equal(newer.body.revision,initial.revision+2);
   await stop();
   const stableLog=fs.openSync(path.join(out,'restarted-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',stableLog,stableLog],cwd:path.join(repo,'server')});fs.closeSync(stableLog);
   await json('/api/health');
   const afterRestart=await send(sent);
   assert.equal(afterRestart.status,200);assert.deepEqual(afterRestart.body,realCommit.body);
   assert.deepEqual(afterRestart.state,newer.state);
   const afterReject=await send({...sent,expectedRevision:newer.body.revision,payload:named(firstText,different)});
   assert.equal(afterReject.status,409);assert.deepEqual(afterReject.state,newer.state);
   const ro=new DatabaseSync(file,{readOnly:true});
   const ledger=ro.prepare('SELECT BaseRevision,PayloadSha256,CommittedRevision FROM PB_OperationReceipt WHERE OperationId=?').get(id);
   assert.deepEqual([ledger.BaseRevision,ledger.PayloadSha256,ledger.CommittedRevision],[initial.revision,sha(firstText).toUpperCase(),initial.revision+1]);
   assert.equal(ro.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.equal(ro.prepare('SELECT count(*) AS n FROM PB_OperationReceipt').get().n,2);ro.close();
   r.result.persistence={afterRestart,afterReject,ledger,onlyTwoActualMutations:true};
   r.status='PASS';
  }
 }
}catch(e){r.error=e.stack;process.exitCode=1;}finally{await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
