'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {DatabaseSync}=require('node:sqlite');
const dll=path.resolve(__dirname,'../bin/Release/net10.0/NSP.Portfolio.Server.dll');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-sqlite-qualification-'));
const env={...process.env,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:tmp,ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_URLS:'http://127.0.0.1:5108',NSP_TEST_API_ROOT:'http://127.0.0.1:5108/api/'};
delete env.ConnectionStrings__Portfolio;
const root=env.NSP_TEST_API_ROOT;
const dbFile=path.join(tmp,'database','Portfolio.db');
let server;
function start(){server=spawn('dotnet',[dll],{env,stdio:'inherit'});}
async function stop(){if(!server)return;const p=server;server=undefined;if(p.exitCode!==null||p.signalCode!==null)return;const exited=once(p,'exit');p.kill('SIGTERM');await exited;}
async function ready(expected=200){
 for(let i=0;i<60;i++){try{const r=await fetch(root+'health');if(r.status===expected)return;}catch{}if(server?.exitCode!==null)throw Error('SQLite server exited');await new Promise(r=>setTimeout(r,500));}
 throw Error('SQLite readiness did not reach '+expected);
}
(async()=>{
 // Missing database must not be silently recreated or reported healthy.
 start();await ready(503);assert.equal(fs.existsSync(dbFile),false);await stop();
 execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'inherit'});
 assert.ok(fs.existsSync(dbFile));
 assert.throws(()=>execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'pipe'}));
 start();await ready();
 execFileSync(process.execPath,[path.join(__dirname,'mig003-sql.cjs')],{env,stdio:'inherit'});
 let snapshot=await (await fetch(root+'v1/workspace')).json();assert.equal(snapshot.revision,4);
 const payload=id=>({expectedRevision:snapshot.revision,projectId:'p1',portfolioId:'f1',pageId:id,payload:JSON.stringify({id,title:'concurrent '+id,visualObjects:[]})});
 const put=id=>fetch(root+'v1/pages',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify(payload(id))});
 const results=await Promise.all([put('g1'),put('g2')]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 snapshot=await (await fetch(root+'v1/workspace')).json();assert.equal(snapshot.revision,5);
 const before=snapshot.payload;await stop();start();await ready();
 const after=await (await fetch(root+'v1/workspace')).json();assert.equal(after.revision,5);assert.equal(after.payload,before);
 const db=new DatabaseSync(dbFile,{readOnly:true});
 try {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{db.close();}
 console.log('PASS MIG-006B SQLite explicit initialization, missing-file fail-closed, shared API contract, concurrent CAS, restart and integrity checks.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true});});
