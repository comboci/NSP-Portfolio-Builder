import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import test from 'node:test';
const [base,candidate]=process.argv.slice(2);const module='server/Editor/parts/scripts/v355-data-query.js';
const runPath=d=>fs.readFileSync(path.join(d,module),'utf8');
const readTs=d=>fs.readFileSync(path.join(d,'server/Frontend/src/QueryBuilder.tsx'),'utf8');
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {resolve,promise};};
const expected='1'.repeat(64),other='2'.repeat(64);
const part={entity:'persons',fields:['id','displayName'],filter:null,sort:'id',descending:false};
const query={id:'rr383-dummy-contacts',name:'RR383 synthetic contacts',entity:'persons',revision:1,parts:[part]};
const receipt={entity:'persons',connectionId:expected,page:1,items:[{id:'41',displayName:'RR383 Synthetic Person'}],hasMore:false};
function make(source){
 const a=source.indexOf(' const token=()=>({owner:state,workspace:state.activeWorkspaceId});'),b=source.indexOf('  async save(input,expected,baseRevision,owner)',a);
 assert(a>=0&&b>a);
 const apiSource=source.slice(a,b)+' };return N.queryUi;';
 const state={activeWorkspaceId:'rr383-synthetic-a'};
 const final=deferred(),started=deferred(),request={statusChecks:0,previews:[],state};
 const execute=new Function('request','final','started','expected','receipt','part',`
  let state=request.state;
  request.switchState=x=>{state=x};
  let N={}; const clone=structuredClone,uid=()=>'rr383-unique',
  globalQueries=()=>[],selectedParts=x=>x.parts, fixedFields=['id'], names={},fa={},verbs={},schema=()=>{},compile=()=>{},
  primaryPart=parts=>parts[0],validateQueryArray=rows=>{if(rows.length!==1||rows[0].entity!=='persons')throw Error('Invalid synthetic query parts');},
  requestFor=(x,p)=>({id:x.id,entity:p.entity,fields:p.fields}),
  checkOfficeConnection=()=>{const step=++request.statusChecks;if(step===1)return request.earlyStatus?request.earlyStatus.promise:Promise.resolve(expected);started.resolve();return final.promise;},
  api=(route,method,body,signal)=>{if(signal.aborted)throw Error('ordinary request cancelled');request.previews.push({route,method,body});return Promise.resolve(structuredClone(receipt));};
  `+apiSource);
 const service=execute(request,final,started,expected,receipt,part);
 const ac=new AbortController(),token=service.token();
 const launch=()=>{const promise=service.preview(query,1,expected,ac.signal,token);promise.catch(()=>{});return promise;};
 return {service,launch,ac,token,request,final,started};
}
const actual=runPath(candidate), before=runPath(base);
const expectedMutation=(!Object.hasOwn(query,'changed')&&query.parts[0].fields.join(',')==='id,displayName');assert(expectedMutation);
test('exact previously shipped module returned a delayed synthetic result after ordinary cancellation',async()=>{
 const t=make(before),go=t.launch();await t.started.promise;t.ac.abort();t.final.resolve(expected);
 assert.deepEqual(await go,[receipt]);
});
test('exact previously shipped module returned a delayed synthetic result after owner workspace change',async()=>{
 const t=make(before),go=t.launch();await t.started.promise;t.request.state.activeWorkspaceId='rr383-synthetic-b';t.final.resolve(expected);
 assert.deepEqual(await go,[receipt]);
});
test('stable ordinary preview shape and exact connection receipt are unchanged after two status reads',async()=>{
 const t=make(actual),go=t.launch();await t.started.promise;t.final.resolve(expected);
 assert.deepEqual(await go,[receipt]);assert.equal(t.request.statusChecks,2);assert.equal(t.request.previews.length,1);
 assert.deepEqual(t.request.previews[0],{route:'office-query/preview',method:'POST',body:{id:'rr383-dummy-contacts',entity:'persons',fields:['id','displayName'],page:1,connectionId:expected}});
});
test('late normal cancel discards the response before returning to presentation',async()=>{
 const t=make(actual),go=t.launch();await t.started.promise;t.ac.abort();t.final.resolve(expected);
 await assert.rejects(go,/درخواست تغییر کرده/);assert.equal(t.request.previews.length,1);
});
test('late workspace switch on the same owner object rejects even with an unchanged connection',async()=>{
 const t=make(actual),go=t.launch();await t.started.promise;t.request.state.activeWorkspaceId='rr383-synthetic-b';t.final.resolve(expected);
 await assert.rejects(go,/پروژهٔ جاری تغییر کرده/);assert.equal(t.request.previews.length,1);
});
test('replacement of owner object with same immutable ID still rejects the stale lifecycle token',async()=>{
 const t=make(actual),go=t.launch();await t.started.promise;t.request.switchState({...t.request.state});t.final.resolve(expected);
 await assert.rejects(go,/پروژهٔ جاری تغییر کرده/);
});
test('connection change during final awaited check still rejects',async()=>{
 const t=make(actual),go=t.launch();await t.started.promise;t.final.resolve(other);
 await assert.rejects(go,/اتصال یا درخواست تغییر کرده/);
});
test('owner changed on first ordinary status check and no query request dispatched',async()=>{
 const t=make(actual);t.request.earlyStatus=deferred();const go=t.launch();t.request.state.activeWorkspaceId='rr383-synthetic-b';t.request.earlyStatus.resolve(expected);
 await assert.rejects(go,/پروژهٔ جاری تغییر کرده/);assert.deepEqual(t.request.previews,[]);
});
test('presentation guard remains exact and separate from the domain guard',()=>{
 assert.equal(readTs(candidate),readTs(base));
 assert.match(readTs(candidate),/epoch===serial\.current&&valid\(\)&&!abort\.signal\.aborted/);
});
