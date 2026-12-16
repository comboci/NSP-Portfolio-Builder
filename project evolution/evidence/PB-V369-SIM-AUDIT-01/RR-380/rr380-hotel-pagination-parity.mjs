import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const [repo, candidate, legacyPath]=process.argv.slice(2);
const old=legacyPath||path.join(repo,'server/Editor/hotel-pagination.js');
const bundled=path.join(repo,'server/Editor/parts/scripts/nsp-hotel-pagination.js');
const source=path.join(repo,'server/Editor/portfolio-editor.html.in');
const text=f=>fs.readFileSync(f,'utf8'), clone=x=>JSON.parse(JSON.stringify(x));
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {resolve,promise};};
const wait=()=>new Promise(r=>setImmediate(r));
function context(f,{mode='hotelGrid',pages=true,flush,recs=[]}={}){
 const id='hotel-page',object='hotel-object',contextId='test-context',receipt={flush:0,transactions:[],render:0,alerts:[],rows:0};
 const p={id:'hotel-portfolio',pages:pages?[{id,visualObjects:[{id:object,nspBase:mode,hotelContextId:contextId,nspOptions:{paginate:true,contextRecordIds:['old']}}]}]:[]};
 const other={id:'other-portfolio',pages:[]},initial={activeWorkspaceId:'owner-ws'}, holders={active:p,stored:p};
 const V={nsp:{pfc:()=>holders.active,storeBy:()=>holders.stored,
  collections:()=>[{id:contextId,type:'hotelContext',snapshot:{records:clone(recs)}}],
  copy:clone,cleanOptions:clone,records:()=>{receipt.rows++;return clone(recs);},supportsHotelPagination:k=>['hotelView','hotelText','hotelGrid'].includes(k),
  renderScene:()=>({issue:null})},
  flushStorage:async()=>{const n=++receipt.flush;if(flush)await flush(n);},
  gePageTxn:async(c,b,a,title)=>{receipt.transactions.push({context:clone(c),before:clone(b),after:clone(a),title});p.pages=clone(a);return true;}};
 const sandbox=vm.createContext({V13:V,state:initial,document:{fonts:{ready:Promise.resolve()},addEventListener(){}},render:()=>{receipt.render++},alert:x=>receipt.alerts.push(x),TextEncoder});
 vm.runInContext(text(f),sandbox,{filename:f});
 return {receipt,p,other,initial,holders,sandbox,N:V.nsp, queue:()=>V.nsp.queueHotelPagination(p,id,object)};
}
test('maintained source has the measured old missing queue and template includes deployed input only',()=>{
 assert.equal(typeof context(old).N.queueHotelPagination,'undefined');
 assert(text(bundled).startsWith('\n'));
 assert.equal(text(bundled),'\n'+text(candidate));
 assert.match(text(source),/NSP:include parts\/scripts\/nsp-hotel-pagination\.js/);
 assert.doesNotMatch(text(source),/NSP:include hotel-pagination\.js/);
});
for(const [k,f] of [['bundle',bundled],['maintained',candidate]]){
 test(k+' empty queue flushes once with no transaction and no write',async()=>{
  const w=context(f,{pages:false});assert.equal(await w.queue(),false);
  assert.deepEqual(w.receipt,{flush:1,transactions:[],render:0,alerts:[],rows:0});
  assert.deepEqual(w.p.pages,[]);
 });
 for(const field of ['workspace','state object','active portfolio','stored portfolio']){
  test(k+' rejects '+field+' change during an ordinary queued storage receipt',async()=>{
   const q=deferred(),w=context(f,{flush:()=>q.promise}),before=clone(w.p.pages),run=w.queue();
   await wait();assert.equal(w.receipt.flush,1);
   if(field==='workspace')w.initial.activeWorkspaceId='other-ws';
   else if(field==='state object')w.sandbox.state={activeWorkspaceId:'owner-ws'};
   else if(field==='active portfolio')w.holders.active=w.other;
   else w.holders.stored=w.other;
   q.resolve();assert.equal(await run,false);
   assert.deepEqual(w.receipt.transactions,[]);assert.deepEqual(w.p.pages,before);assert.deepEqual(w.other.pages,[]);
  });
 }
 test(k+' failure on ordinary flush safely retires and preserves source',async()=>{
  const w=context(f,{flush:n=>{if(n===1)throw Error('synthetic ordinary flush unavailable');}});
  const before=clone(w.p.pages);assert.equal(await w.queue(),false);assert.deepEqual(w.p.pages,before);
  assert.equal(await w.queue(),true);assert.equal(w.receipt.flush,2);assert.equal(w.receipt.transactions.length,1);
 });
 for(const mode of ['hotelText','hotelView','hotelGrid']){
  test(k+' serializes supported '+mode+' behind flush and makes one exact source-only transaction',async()=>{
   const q=deferred(),w=context(f,{mode,flush:()=>q.promise,recs:[{id:'realistic-row-1'}]}),run=w.queue();
   await wait();assert.equal(w.receipt.flush,1);assert.equal(w.receipt.transactions.length,0);
   q.resolve();assert.equal(await run,true);assert.equal(w.receipt.rows,1);assert.equal(w.receipt.transactions.length,1);
   assert.deepEqual(w.p.pages[0].visualObjects[0].nspOptions.contextRecordIds,['realistic-row-1']);
   assert.equal(w.p.pages.length,1);assert.equal(w.receipt.render,1);assert.deepEqual(w.receipt.alerts,[]);
  });
 }
 test(k+' does not dispatch an unsupported plain object',async()=>{
  const w=context(f,{mode:'text'});assert.equal(await w.queue(),false);assert.equal(w.receipt.flush,1);
  assert.deepEqual(w.receipt.transactions,[]);
 });
}
