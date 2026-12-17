'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'parts/scripts/v74-storage.js'),'utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start+a.length);assert.ok(start>=0&&end>start);return source.slice(start,end);}
function fixture(){
 const pages=[{id:'p1',title:'original',visualObjects:[]},{id:'p2',title:'other',visualObjects:[]}];
 const owner={activeWorkspaceId:'project',activePortfolioId:'portfolio',portfolios:[{id:'portfolio',pages}],pages,
  customComponents:[],styleLibrary:[],globalImageLibrary:[],imageLibrary:[],projectWorkspaces:[]};
 const scope={projectId:'project',portfolioId:'portfolio',pageId:'p1'},previous=JSON.stringify(owner);
 let parses=0,strings=0,legacyPlans=0;const trace=[];
 const json={parse:x=>{parses++;return JSON.parse(x);},stringify:x=>{strings++;return JSON.stringify(x);}};
 const V={workspaceRevision:7,saveBlocked:false,storageBackend:'sqlite',guardWorkspaceWrite:async(op,_rev,write)=>write(op),
  componentDependencies:{collect:(definitions,linked)=>definitions.filter(d=>linked.has(d.id))}};
 const transport={
  write:async(rev,payload,id,op)=>{trace.push({kind:id?'delete':'full',rev,payload,id,op});return rev+1;},
  writePage:async(rev,plan)=>{trace.push({kind:'page',rev,...plan,kind:'page'});return rev+1;}
 };
 const window={NspServerStorage:{planPage(){legacyPlans++;throw Error('Legacy reparse unexpectedly reached');}}};
 const code=section('const request=','let v290WriteGeneration=')+section('function mergeSavedPage(','V.queuePageSave=');
 const run=new Function('V','transport','window','lastPayload','browserRevision','JSON',
  'portfolioComponentInstances','v111AssetIds','backupScenes','v13Copy','v13Text','v13Finite','v13Objects','vGeCommonHistory',
  'let db=null;\n'+code+'\nreturn {mergeSavedPage,write,revision:()=>browserRevision};')(
  V,transport,window,previous,7,json,({pages})=>pages.flatMap(p=>p.visualObjects.filter(o=>o.componentId)),
  ({page})=>page.visualObjects.filter(o=>o.assetId).map(o=>o.assetId),()=>[],v=>JSON.parse(JSON.stringify(v)),
  (v,d)=>v??d,(v,d)=>v??d,v=>v||[],v=>v||[]);
 return {owner,scope,previous,run,trace,V,metrics:()=>({parses,strings,legacyPlans})};
}
test('scoped merge prepares the exact page plan once and preserves the acknowledged workspace',async()=>{
 const f=fixture(),page={id:'p1',title:'changed',visualObjects:[]};
 const prepared=f.run.mergeSavedPage(JSON.stringify({page,definitions:[]}),f.scope);
 assert.equal(f.metrics().parses,2,'one full snapshot parse, one page envelope parse');
 assert.equal(f.metrics().strings,2,'one page payload, one acknowledged snapshot');
 assert.deepEqual(prepared.plan,{kind:'page',...f.scope,payload:JSON.stringify(page)});
 const merged=JSON.parse(prepared.payload);
 assert.deepEqual(merged.pages,merged.portfolios[0].pages);
 assert.equal(merged.pages[0].title,'changed');assert.equal(merged.pages[1].title,'other');
 assert.equal(JSON.stringify(f.owner),f.previous);
 assert.equal(await f.run.write(prepared.payload,null,f.scope,prepared.plan),8);
 assert.deepEqual(f.metrics(),{parses:2,strings:2,legacyPlans:0});
 assert.equal(f.V.workspaceRevision,8);assert.equal(f.trace[0].kind,'page');
 await assert.rejects(()=>f.run.write(prepared.payload,null,{...f.scope,pageId:'p2'},prepared.plan),/prepared scope mismatch/);
 assert.equal(f.trace.length,1);assert.equal(f.run.revision(),8);
});
test('new component dependency requires one full save; missing asset or page is never sent',async()=>{
 const f=fixture(),page={id:'p1',visualObjects:[{id:'instance',componentId:'component'}]};
 const prepared=f.run.mergeSavedPage(JSON.stringify({page,definitions:[{id:'component'}]}),f.scope);
 assert.deepEqual(prepared.plan,{kind:'full'});
 assert.deepEqual(JSON.parse(prepared.payload).customComponents,[{id:'component'}]);
 await f.run.write(prepared.payload,null,f.scope,prepared.plan);
 assert.equal(f.trace[0].kind,'full');assert.equal(f.metrics().legacyPlans,0);
 assert.throws(()=>f.run.mergeSavedPage(JSON.stringify({page,definitions:[]}),{...f.scope,pageId:'missing'}),/صفحه هنوز/);
 assert.throws(()=>f.run.mergeSavedPage(JSON.stringify({page:{id:'p1',visualObjects:[{assetId:'missing'}]},definitions:[]}),f.scope),/FULL_PROJECT_SAVE_REQUIRED/);
 assert.equal(f.trace.length,1);
});
test('delete identity belongs to its queued operation and cannot leak to adjacent full/page writes',async()=>{
 const f=fixture(),p=f.run.mergeSavedPage(JSON.stringify({page:{id:'p1',visualObjects:[]},definitions:[]}),f.scope);
 await f.run.write(p.payload,null,null,null,'other-project');
 await f.run.write(p.payload,null,f.scope,p.plan);
 await f.run.write(p.payload);
 assert.deepEqual(f.trace.map(x=>[x.kind,x.rev,x.id??null]),[['delete',7,'other-project'],['page',8,null],['full',9,null]]);
 assert.equal(f.V.workspaceRevision,10);
 await assert.rejects(()=>f.run.write(p.payload,null,f.scope,p.plan,'other-project'),/INVALID_DELETE/);
 assert.equal(f.trace.length,3);
});
function queueHarness(failure){
 const calls=[],V={saveBlocked:false,dirty:false};
 const body=section('function writeErrorCode(','function v136ErrorCode(')+'\n'+section('function uncertainWrite(','function status()')+'\n'+section('let v290WriteGeneration=','save=function(');
 const run=new Function('V','failure','calls',
  "let revision=0,completed=0,pending=0,lastError='',recoveryCode='',lastPayload='saved',queue=Promise.resolve();const failedWrites=new Map(),state={activeWorkspaceId:'project'};const window={setTimeout(){}};"+
  "const scopeFor=(p,id)=>p?'page:'+p.pageId:'project:'+id;const failureMessage=()=>[...failedWrites.values()].map(x=>x.message).join(';');const v136RecordIncident=()=>{};const status=()=>{};const writeAcknowledged=()=>{};"+
  "const mergeSavedPage=(payload,scope)=>({payload:'merged:'+payload,plan:{kind:'page',...scope,payload}});const write=async(...args)=>{calls.push(args);if(failure&&calls.length===1)throw failure;};\n"+
  body+"\nreturn async()=>{const a={},b={},c={};enqueue('first',null,null,a,'delete-me');enqueue('second',{projectId:'project',portfolioId:'portfolio',pageId:'p1'},null,b);enqueue('third',null,null,c);await queue;return {states:[a.state,b.state,c.state],blocked:V.saveBlocked,pending,completed,lastPayload,failures:[...failedWrites.values()].map(x=>x.kind)};};")(V,failure,calls);
 return {run,calls};
}
test('queue order, exact plan forwarding and uncertain predecessor prevent successor transport',async()=>{
 const ok=queueHarness(null),done=await ok.run();
 assert.deepEqual(done.states,['COMMITTED','COMMITTED','COMMITTED']);assert.equal(done.completed,3);assert.equal(done.pending,0);
 assert.deepEqual(ok.calls.map(x=>[x[0],x[4]??null]),[['first','delete-me'],['merged:second',null],['third',null]]);
 assert.equal(ok.calls[1][3].pageId,'p1');
 const bad=queueHarness(Object.assign(Error('no receipt'),{code:'WRITE_UNCERTAIN'})),stopped=await bad.run();
 assert.deepEqual(stopped.states,['UNKNOWN','REJECTED','REJECTED']);assert.equal(stopped.blocked,true);
 assert.equal(stopped.pending,0);assert.equal(stopped.completed,0);assert.equal(stopped.lastPayload,'saved');
 assert.equal(bad.calls.length,1,'no successor after uncertain predecessor');
 assert.ok(stopped.failures.includes('delete'),'a successor cannot erase the failed delete scope');
});
test('generic retry refuses a rejected delete rather than replaying it as a full save',()=>{
 assert.match(source,/failures\.some\(item=>item\.kind==='delete'\)/);
 assert.doesNotMatch(source,/serverDeleteProjectId/);
});
test('generic retry refuses failed project copy and ZIP import but replays an ordinary workspace save',async()=>{
 const body=section('function writeRejected(','function status()')+'\n'+
  section('let v290WriteGeneration=','save=function(')+'\n'+
  section('let storageRetryActive=','function hasUnsavedTemplateDraft(');
 function fixture(failedWritesBeforeSuccess=1){
  const V={},calls=[],alerts=[];
  const run=new Function('V','calls','alerts','failedWritesBeforeSuccess',
   "let revision=0,completed=0,pending=0,lastError='',recoveryCode='',lastPayload='saved',ready=true,queue=Promise.resolve(),state={activeWorkspaceId:'project'};"+
   "const window={setTimeout(){}};const failedWrites=new Map();const alert=text=>alerts.push(text);const failureMessage=()=>[...failedWrites.values()].map(x=>x.message).join(';');"+
   "const scopeFor=(page,id)=>'project:'+id,recoveryError=()=>false,uncertainWrite=()=>false,v136RecordIncident=()=>{};"+
   "const status=()=>{V.persistencePending=pending>0;};"+
   "const writeAcknowledged=(scope)=>{failedWrites.delete(scope);lastError=failureMessage();};"+
   "const write=async(...args)=>{calls.push(args);if(calls.length<=failedWritesBeforeSuccess)throw Error('ordinary temporary fixture write failure');};"+
   "const save=()=>{enqueue('retry-ordinary-snapshot');return true;};V.flushStorage=()=>queue;"+
   body+
   "\nreturn async scope=>{const ticket={};await enqueue('first-snapshot',null,null,ticket,null,scope);"+
   "const before=[...failedWrites.values()].map(x=>x.kind);const retry=await V.retryStorage();return {before,retry,after:[...failedWrites.values()].map(x=>x.kind),ticketState:ticket.state,pending,completed};};"
   )(V,calls,alerts,failedWritesBeforeSuccess);
  return {run,calls,alerts};
 }
 for(const [kind,scope] of [['copy',{sourceProjectId:'project',targetProjectId:'copied-project'}],['import',{targetProjectId:'imported-project'}]]){
  const f=fixture(),r=await f.run(scope);
  assert.deepEqual(r,{before:[kind],retry:false,after:[kind],ticketState:'REJECTED',pending:0,completed:0});
  assert.equal(f.calls.length,1,'general Retry must not dispatch another '+kind+' write');
  assert.deepEqual(f.calls[0][5],scope);
  assert.match(f.alerts.at(-1),/Retry/);
 }
 const f=fixture(),r=await f.run(null);
 assert.deepEqual(r,{before:['project'],retry:true,after:[],ticketState:'REJECTED',pending:0,completed:2});
 assert.deepEqual(f.calls.map(args=>args[0]),['first-snapshot','retry-ordinary-snapshot']);
 const failed=fixture(2),unsaved=await failed.run(null);
 assert.deepEqual(unsaved,{before:['project'],retry:false,after:['project'],ticketState:'REJECTED',pending:0,completed:0});
 assert.deepEqual(failed.calls.map(args=>args[0]),['first-snapshot','retry-ordinary-snapshot']);
});
