'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createWorkspaceClient}=require('./workspace-client.js');
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});
test('independent page write sends only exact page scope',async()=>{
 const api=createWorkspaceClient(async(url,init)=>{
  assert.equal(url,'./api/v1/pages');assert.equal(init.method,'PUT');assert.equal(init.headers['X-NSP-Write'],'1');
  assert.deepEqual(JSON.parse(init.body),{expectedRevision:7,projectId:'p1',portfolioId:'f1',pageId:'g1',payload:'{"id":"g1"}'});
  return response(200,{revision:8});
 });
 assert.equal(await api.savePage(7,'p1','f1','g1','{"id":"g1"}'),8);
});
test('delete request has explicit project identity and CAS',async()=>{
 const api=createWorkspaceClient(async(url,init)=>{
  assert.equal(url,'./api/v1/projects/delete');assert.equal(init.method,'POST');
  assert.deepEqual(JSON.parse(init.body),{expectedRevision:8,projectId:'p1',payload:'{"portfolios":[]}'});
  return response(200,{revision:9});
 });
 assert.equal(await api.deleteProject(8,'p1','{"portfolios":[]}'),9);
});
test('scoped conflict, uncertain write, invalid scope and no auto-retry',async()=>{
 for(const [status,code] of [[409,'WRITE_CONFLICT'],[503,'WRITE_UNCERTAIN'],[400,'SERVER_REJECTED']]){
  let count=0;const api=createWorkspaceClient(async()=>{count++;return response(status,{})});
  await assert.rejects(api.savePage(7,'p1','f1','g1','{}'),{code});assert.equal(count,1);
 }
 const api=createWorkspaceClient(async()=>{throw Error('must not fetch')});
 await assert.rejects(api.savePage(7,'p1','','g1','{}'),{code:'INVALID_PAGE'});
});
