'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createWorkspaceClient}=require('./server/Editor/workspace-client.js');
const s=fs.readFileSync('server/Editor/parts/scripts/v74-storage.js','utf8');
const policy=s.match(/^V\.canRetireFailedStartupRead=.*;$/m)?.[0];
const condition=s.match(/startupReadTransportFailed=error\?\.code[^;]+;/)?.[0];
const close=fs.readFileSync('server/Frontend/build/engine-plugin.mjs','utf8').match(/^\s*async close\(\).*\},$/m)?.[0];
assert.ok(policy&&condition&&close,'exact source boundary');
let pass=0;
function done(s){pass++;console.log('PASS '+s);}
async function trial(name,{mode='read',status=503,blocked=true,ready=false,writes=0,pending=0,draft=false,host=true,Vextra={},noRead=false,acknowledged=false,code,network=false,result,total=[]}){
 let e;
 const c=createWorkspaceClient(async()=>{if(network)throw Error('controlled empty read transport');return new Response('{}',{status,headers:{'Content-Type':'application/json'}});});
 try{await ({read:()=>c.read(),write:()=>c.savePage(5,'a','b','c','{}'),backup:()=>c.listBackups()})[mode]();}catch(err){e=err;}
 assert.ok(e);
 if(code)assert.equal(e.code,code);
 let log=[];
 const V={saveBlocked:blocked,editor:{hasDrafts:()=>draft},flushStorage:async()=>log.push('flush'),...Vextra};
 const ctx={error:e,V,V13:V,ready,pending,failedWrites:new Map(writes?[['same owned item',{}]]:[]),startupReadTransportFailed:false,env:{canNavigate:destination=>{log.push('guard '+destination);return host;}},go:async destination=>{log.push('go '+destination);return host;}};
 if(!noRead)vm.runInNewContext(condition,ctx);
 if(acknowledged)ctx.startupReadTransportFailed=false;
 vm.runInNewContext(policy,ctx);
 const fn=vm.runInNewContext('({'+close+'})',ctx);
 assert.equal(await fn.close(),result,name);
 assert.deepEqual(log,total,name);done(name);
}
(async()=>{
await trial('typed own workspace GET503 before revision: safely retire',{result:true,code:'SERVER_REJECTED',total:['guard dashboard']});
await trial('existing host guard still refuses clean-start retirement',{host:false,result:false,total:['guard dashboard']});
await trial('existing before-close print guard',{Vextra:{printPending:true},result:false});
await trial('existing before-close print check guard',{Vextra:{printCheckPending:true},result:false});
await trial('existing before-close disk guard',{Vextra:{diskOperationActive:true},result:false});
await trial('pending storage removes clean retirement',{pending:1,Vextra:{persistencePending:true},result:false,total:['flush']});
await trial('existing owned draft prevents reclassifying',{draft:true,result:false});
await trial('failed-write ledger prevents reclassifying',{writes:1,result:false});
await trial('post-ACK explicit provenance cleared',{acknowledged:true,result:false});
await trial('ready surface cannot retire via unrelated error',{ready:true,result:false});
await trial('invalid 200 snapshot does not match',{status:200,code:'INVALID_SERVER_RESPONSE',result:false});
await trial('401 not reclassified',{status:401,code:'AUTHENTICATION_REQUIRED',result:false});
await trial('409 not reclassified',{status:409,code:'WRITE_CONFLICT',result:false});
await trial('500 not broadened',{status:500,code:'SERVER_REJECTED',result:false});
await trial('unavailable network not broadened',{network:true,code:'SERVER_UNAVAILABLE',result:false});
await trial('503 backup read not flagged as startup workspace',{mode:'backup',code:'SERVER_REJECTED',result:false});
await trial('503 uncertain write never clean start',{mode:'write',code:'WRITE_UNCERTAIN',result:false});
await trial('422 rejected owned write never clean start',{mode:'write',status:422,code:'SERVER_REJECTED',result:false});
await trial('ordinary healthy goes via existing navigation',{blocked:false,ready:true,noRead:true,result:true,total:['go dashboard']});
console.log(pass+' scoped guard executions');
})().catch(e=>{console.error(e);process.exitCode=1;});
