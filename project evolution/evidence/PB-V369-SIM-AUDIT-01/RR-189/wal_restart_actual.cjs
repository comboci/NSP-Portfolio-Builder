'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-189');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr189-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const wal=file+'-wal',marker=path.join(data,'wal-pause-once');
  env.LD_PRELOAD=path.join(out,'sqlite_wal_pause.so');env.PB_TEST_EXACT_WAL=wal;env.PB_TEST_WAL_PAUSE=marker;
  async function restart(log){
   await stop();const x=fs.openSync(path.join(out,log),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',x,x],cwd:path.join(repo,'server')});fs.closeSync(x);return json('/api/health');
  }
  await restart('actual-first-with-controlled-barrier.log');
  const hold=spawn('/usr/bin/python3',['-u','-c','import sqlite3,sys; x=sqlite3.connect(sys.argv[1]); x.execute("BEGIN"); x.execute("SELECT Revision FROM PB_Workspace").fetchone(); print("READ_TX_READY",flush=True); sys.stdin.read(1); x.rollback(); x.close()',file],{stdio:['pipe','pipe','inherit']});
  try{
   const [buf]=await once(hold.stdout,'data');assert.match(buf.toString(),/READ_TX_READY/);
   const change=async(base,name)=>fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify({...JSON.parse(base.payload),activeWorkspaceName:name})})});
   const sha=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
   const original=await json('/api/v1/workspace');
   const acknowledge=await change(original,'RR189 acknowledged actual WAL');assert.equal(acknowledge.status,200);const receipt=await acknowledge.json();
   const committed=await json('/api/v1/workspace');assert.equal(receipt.revision,original.revision+1);assert.equal(committed.revision,receipt.revision);
   const walAfterReceipt=fs.statSync(wal).size;assert(walAfterReceipt>32);
   await restart('actual-after-clean-restart.log');
   assert.deepEqual(await json('/api/v1/workspace'),committed);
   fs.writeFileSync(marker,'single frame-header barrier');
   const write=change(committed,'RR189 interrupted value must not survive').then(async rr=>({status:rr.status,body:await rr.json()}),e=>({transport:e.name}));
   let stopped=false,proof='';
   for(let i=0;i<100;i++){proof=fs.readFileSync(path.join(out,'actual-after-clean-restart.log'),'utf8');if(proof.includes('paused after WAL frame header')&&/^State:\s+T/m.test(fs.readFileSync('/proc/'+server.pid+'/status','utf8'))){stopped=true;break;}await wait(50);}
   assert(stopped,'Actual backend never reached precise test barrier');assert(!fs.existsSync(marker));
   const walWithPartialFrame=fs.statSync(wal).size;assert(walWithPartialFrame>walAfterReceipt);
   const exit=once(server,'exit');server.kill('SIGKILL');const [exitCode,signal]=await exit;assert.equal(signal,'SIGKILL');assert.equal((await write).transport,'TypeError');
   await restart('actual-after-interrupted-write-restart.log');
   const recovered=await json('/api/v1/workspace');assert.deepEqual(recovered,committed);assert.equal(JSON.parse(recovered.payload).activeWorkspaceName,'RR189 acknowledged actual WAL');
   const released=once(hold,'exit');hold.stdin.end('x');await released;
   const final=await change(recovered,'RR189 legitimate subsequent write');assert.equal(final.status,200);const future=await final.json();assert.equal(future.revision,committed.revision+1);
   const db2=new DatabaseSync(file,{readOnly:true});const snap=db2.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(snap.Revision,future.revision);assert.equal(JSON.parse(snap.Payload).activeWorkspaceName,'RR189 legitimate subsequent write');assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
   r.status='PASS';r.result={receipt,originalRevision:original.revision,walAfterReceipt,walWithPartialFrame,barrier:proof.split('\n').find(x=>x.includes('PB_RR189')),killedOnlyDisposableServer:true,exitCode,signal,recoveredRevision:recovered.revision,acknowledgedSha:sha(committed.payload),recoveredSha:sha(recovered.payload),nextReceipt:future,integrity:'ok',fk:[]};
  }finally{if(hold.exitCode===null&&hold.signalCode===null)hold.kill('SIGKILL');if(server.exitCode===null&&server.signalCode===null)server.kill('SIGCONT');}
 }
}catch(e){r.error=e.stack;process.exitCode=1;}finally{await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
