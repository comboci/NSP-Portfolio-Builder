'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createWorkspaceClient}=require('./workspace-client.js');
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});
const empty={exists:false,revision:0,payload:null,lastDiskOperation:null};
const saved={exists:true,revision:7,payload:'{"portfolios":[]}',lastDiskOperation:null};
const backup={id:1,name:'Backup',workspaceRevision:7,createdAtUtc:'2026-12-02T00:00:00Z',rawOnly:false};
test('clean server start reads only API',async()=>{
 const api=createWorkspaceClient(async(url,init)=>{assert.equal(url,'./api/v1/workspace');assert.equal(init.method,'GET');assert.equal(init.credentials,'same-origin');return response(200,empty)});
 assert.deepEqual(await api.read(),empty);
});
test('existing snapshot and invalid snapshot rejection',async()=>{
 assert.deepEqual(await createWorkspaceClient(async()=>response(200,saved)).read(),saved);
 await assert.rejects(createWorkspaceClient(async()=>response(200,{...saved,revision:-1})).read(),{code:'INVALID_SERVER_RESPONSE'});
});
test('CAS uses exact payload, revision, receipt and anti-CSRF header',async()=>{
 const api=createWorkspaceClient(async(url,init)=>{assert.equal(url,'./api/v1/workspace');assert.equal(init.method,'PUT');assert.equal(init.headers['X-NSP-Write'],'1');assert.deepEqual(JSON.parse(init.body),{expectedRevision:7,payload:saved.payload,diskOperation:'receipt-1'});return response(200,{revision:8})});
 assert.equal(await api.save(7,saved.payload,'receipt-1'),8);
});
test('conflict and explicit rejection never auto-retry',async()=>{
 for(const [status,code] of [[409,'WRITE_CONFLICT'],[400,'SERVER_REJECTED'],[413,'SERVER_REJECTED']]){
  let calls=0;const api=createWorkspaceClient(async()=>{calls++;return response(status,{})});
  await assert.rejects(api.save(7,saved.payload),{code});assert.equal(calls,1);
 }
});
test('reauthenticated save retries the original request once with its original revision',async()=>{
 const requests=[];
 let logins=0;
 const api=createWorkspaceClient(async(url,init)=>{
  requests.push({url,body:init.body,headers:{...init.headers}});
  return requests.length===1?response(401,{}):response(200,{revision:8});
 },async()=>{logins++;return true;});
 assert.equal(await api.save(7,saved.payload),8);
 assert.equal(logins,1);
 assert.equal(requests.length,2);
 assert.deepEqual(requests[0],requests[1]);
});
test('a cancelled sign-in or second rejection does not replay another write',async()=>{
 for(const proceed of [false,true]){
  let requests=0,logins=0;
  const api=createWorkspaceClient(async()=>{requests++;return response(401,{});},async()=>{logins++;return proceed;});
  await assert.rejects(api.save(7,saved.payload),{code:'AUTHENTICATION_REQUIRED'});
  assert.equal(logins,1);
  assert.equal(requests,proceed?2:1);
 }
});
test('lost acknowledgement, 503, malformed ACK, wrong revision are uncertain',async()=>{
 for(const fetcher of [async()=>{throw Error('offline')},async()=>response(503,{}),async()=>({ok:true,status:200,json:async()=>{throw Error('bad')}}),async()=>response(200,{revision:9})]){
  await assert.rejects(createWorkspaceClient(fetcher).save(7,saved.payload),{code:'WRITE_UNCERTAIN'});
 }
});
test('SQL unavailable never creates a fresh local workspace',async()=>{
 await assert.rejects(createWorkspaceClient(async()=>response(503,{})).read(),{code:'SERVER_REJECTED'});
 await assert.rejects(createWorkspaceClient(async()=>{throw Error('offline')}).read(),{code:'SERVER_UNAVAILABLE'});
});
test('backup metadata, lazy payload read and raw-only classification',async()=>{
 const calls=[];const api=createWorkspaceClient(async(url,init)=>{calls.push(url);return url.endsWith('/1')?response(200,{...backup,payload:saved.payload}):init.method==='POST'?response(200,{...backup,rawOnly:true}):response(200,[backup])});
 assert.equal((await api.listBackups())[0].createdAt,backup.createdAtUtc);assert.equal(calls.length,1);
 assert.equal((await api.readBackup(1)).payload,saved.payload);
 assert.equal((await api.createBackup('Backup',7,true)).rawOnly,true);
});
test('disk receipt accepts only exact revision transition',async()=>{
 assert.equal(await createWorkspaceClient(async()=>response(200,saved)).diskReceipt('r',7),false);
 assert.equal(await createWorkspaceClient(async()=>response(200,{...saved,revision:8,lastDiskOperation:'r'})).diskReceipt('r',7),true);
 await assert.rejects(createWorkspaceClient(async()=>response(200,{...saved,revision:9,lastDiskOperation:'r'})).diskReceipt('r',7),{code:'JOURNAL_REVISION_UNCERTAIN'});
});
test('explicit copy scope belongs only to that request and does not leak to a later workspace save',async()=>{
 const calls=[], f=async(url,init)=>{const body=JSON.parse(init.body);calls.push([url,init.method,body]);return response(200,{revision:body.expectedRevision+1});};
 const api=createWorkspaceClient(f),scope={sourceProjectId:'source-project',targetProjectId:'new-project'};
 await api.save(7,saved.payload,null,scope);
 await api.save(8,saved.payload);
 assert.deepEqual(calls,[
  ['./api/v1/workspace','PUT',{expectedRevision:7,payload:saved.payload,diskOperation:null,projectCopy:scope}],
  ['./api/v1/workspace','PUT',{expectedRevision:8,payload:saved.payload,diskOperation:null}]
 ]);
});
