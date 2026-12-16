'use strict';
// Dedicated mission-only ordinary SQLite smoke. Does not change the separate
// SQL Server workflows, run full legacy suites, or accept a target URL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createHash,randomUUID}=require('node:crypto'),{spawn,fork,execFileSync}=require('node:child_process'),{once}=require('node:events');
const net=require('node:net'),guard=require('./owned-sqlite-preflight.cjs');
const lanes=new Set(['read-only','ordinary-save']);
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function unusedLoopbackPort(){
 const server=net.createServer();await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok));
 const port=server.address().port;await new Promise(ok=>server.close(ok));return port;
}
async function launch(){
 guard.isIsolated();
 const [lane,exe,dll,wanted,base]=process.argv.slice(2);
 assert.ok(lanes.has(lane),'Expected read-only or ordinary-save lane');
 assert.ok([exe,dll,base].every(path.isAbsolute));
 assert.equal(path.basename(dll),'NSP.Portfolio.Server.dll');assert.equal(sha(dll),wanted,'Artifact SHA256 did not match');
 const lab=fs.mkdtempSync(path.join(fs.realpathSync(base),'pb-owned-sqlite-'));
 fs.chmodSync(lab,0o700);const nonce=randomUUID(),root=path.join(lab,'data');
 fs.mkdirSync(root,{mode:0o700});fs.mkdirSync(path.join(lab,'home'),{mode:0o700});fs.mkdirSync(path.join(lab,'tmp'),{mode:0o700});
 const origin='http://127.0.0.1:'+await unusedLoopbackPort();
 const env={PATH:process.env.PATH,HOME:path.join(lab,'home'),TMPDIR:path.join(lab,'tmp'),
  DOTNET_ROOT:path.dirname(exe),DOTNET_ENVIRONMENT:'Development',ASPNETCORE_ENVIRONMENT:'Development',
  ASPNETCORE_URLS:origin,Portfolio__DataRoot:root,Portfolio__DatabaseProvider:'SQLite',
  Portfolio__AllowAnonymousLoopback:'true',ConnectionStrings__Portfolio:'',ConnectionStrings__PortfolioSqlite:'',
  NSP_QA_URL:origin+'/',NSP_QA_PROVIDER:'SQLite',NSP_QA_OUT:path.join(lab,'results'),NSP_TEST_API_ROOT:origin+'/api/'};
 console.log('Disposable fixture: '+root);
 const cwd=path.dirname(dll);let app,tester;
 try{
  // The native initializer requires the data directory to be entirely empty.
  execFileSync(exe,[dll,'--initialize-sqlite'],{cwd,env,stdio:'inherit',timeout:30000});
  fs.writeFileSync(path.join(root,'.pb-disposable'),nonce,{flag:'wx',mode:0o600});
  const sqliteSnapshot=()=>{
   const db=new DatabaseSync(path.join(root,'database','Portfolio.db'),{readOnly:true});
   try {
    const row=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
    const view={revision:row?.Revision??0,payloadSHA256:row?createHash('sha256').update(row.Payload).digest('hex'):null,
     activeId:row?JSON.parse(row.Payload).activeWorkspaceId:null,integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,
     foreignKeyViolations:db.prepare('PRAGMA foreign_key_check').all()};
    assert.equal(view.integrity,'ok');assert.deepEqual(view.foreignKeyViolations,[]);return view;
   } finally {db.close();}
  };
  const before=sqliteSnapshot();assert.equal(before.revision,0);assert.equal(before.payloadSHA256,null);
  assert.equal(sha(dll),wanted,'Artifact changed after initialization');
  app=spawn(exe,[dll],{cwd,env,stdio:'inherit'});
  let proof,last;
  for(let i=0;i<80;i++){try{proof=guard.witness(app,origin,root,nonce);guard.verify(proof,process.pid,origin,root);last=null;break;}
   catch(e){last=e;if(app.exitCode!==null||app.signalCode!==null)throw e;await pause(100);}}
  if(last)throw last;
  // Only this child receives the witness, and only after verifying its exact live socket again.
  tester=fork(path.join(__dirname,'owned-sqlite-runner.cjs'),['--fixture-child',lane],{env,stdio:['inherit','inherit','inherit','ipc']});
  let httpReceipt;
  tester.on('message',x=>{
   if(x?.kind==='pb-ordinary-result'){httpReceipt=x.receipt;return;}
   if(x?.kind!=='pb-fixture-proof'||typeof x.challenge!=='string')return;
   try{guard.verify(proof,process.pid,origin,root);tester.send({kind:'pb-owned-fixture',challenge:x.challenge,value:proof});}
   catch(e){tester.send({kind:'pb-fixture-refused',challenge:x.challenge});}
  });
  app.once('exit',()=>{if(tester.exitCode===null&&tester.signalCode===null)tester.kill();});
  const [code,signal]=await once(tester,'exit');
  if(code!==0||signal){process.exitCode=1;return;}
  guard.verify(proof,process.pid,origin,root);
  const after=sqliteSnapshot();
  if(lane==='read-only')assert.deepEqual(after,before);
  else{assert.equal(after.revision,1);assert.equal(after.activeId,'mission-project');assert.match(after.payloadSHA256,/^[a-f0-9]{64}$/);}
  assert.equal(httpReceipt?.lane,lane);
  const actualHTTP=httpReceipt.responses.filter(x=>x.status!==null);
  assert.deepEqual(actualHTTP.map(x=>[x.method,x.path,x.status]),lane==='read-only'
    ?[['GET','/api/health',200],['GET','/api/v1/workspace',200]]
    :[['GET','/api/health',200],['GET','/api/v1/workspace',200],['PUT','/api/v1/workspace',200],['GET','/api/v1/workspace',200]]);
  assert.equal(httpReceipt.totalMutationRequests,lane==='read-only'?0:1);
  const receipt={status:'OBSERVED',lane,artifactSHA256:wanted,origin,httpReceipt,
   applicationProcess:{pid:proof.appPid,start:proof.appStart,liveListenerAndPrivateSQLiteVerified:true},before,after};
  fs.writeFileSync(path.join(lab,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(receipt));
 }finally{
  if(tester&&tester.exitCode===null&&tester.signalCode===null)tester.kill();
  if(app&&app.exitCode===null&&app.signalCode===null){const done=once(app,'exit');app.kill();await done;}
 }
}
if(process.argv[2]==='--fixture-child'){
 (async()=>{
  const lane=process.argv[3];assert.ok(lanes.has(lane));
  const proof=await guard.receive();guard.pinFetch(proof);
  process.channel.unref(); // validate on each runner fetch; allow test process to exit.
  const url=proof.origin;
  const responses=[];
  const observe=async(route,options)=>{
   const method=options?.method??'GET';
   const mark={method,path:route,status:null};responses.push(mark);
   const res=await fetch(url+route,options);mark.status=res.status;return res;
  };
  const get=async route=>{const r=await observe(route);assert.equal(r.status,200);return r.json();};
  let health,error;
  for(let i=0;i<50;i++){try{health=await get('/api/health');error=null;break;}catch(e){error=e;await pause(100);}}
  if(error)throw error;
  assert.equal(health.schema,3);assert.equal(health.databaseProvider,'SQLite');
  const workspace=await get('/api/v1/workspace');assert.equal(workspace.exists,false);
  if(lane==='ordinary-save'){
   const pages=[{id:'mission-page',title:'Disposable test page',visualObjects:[]}];
   const payload={activeWorkspaceId:'mission-project',activeWorkspaceName:'Disposable test project',
    activePortfolioId:'mission-portfolio',portfolios:[{id:'mission-portfolio',name:'Disposable test portfolio',pages}],
    pages,imageLibrary:[],customComponents:[],projectWorkspaces:[]};
   const res=await observe('/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},
    body:JSON.stringify({expectedRevision:0,payload:JSON.stringify(payload)})});
   assert.equal(res.status,200);assert.equal((await res.json()).revision,1);
   const saved=await get('/api/v1/workspace');assert.equal(saved.revision,1);
   assert.equal(JSON.parse(saved.payload).activeWorkspaceId,payload.activeWorkspaceId);
  }
  const receipt={lane,provider:health.databaseProvider,responses,totalMutationRequests:responses.filter(x=>x.method!=='GET').length};
  // Drain the evidence message before leaving the isolated child.
  await new Promise((ok,no)=>process.send({kind:'pb-ordinary-result',receipt},error=>error?no(error):ok()));
  console.log(JSON.stringify(receipt));
 })().catch(e=>{console.error(e.message);process.exitCode=1;process.disconnect?.();});
}else if(require.main===module)launch().catch(e=>{console.error(e.message);process.exitCode=1;});
