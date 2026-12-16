'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {readEditorPart}=require('./assemble-editor.cjs');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const storageSource=readEditorPart(root,'parts/scripts/v74-storage.js');
const librarySource=readEditorPart(root,'parts/scripts/v137-page-first-model.js');
const adapterSource=read('server/Editor/storage-bridge.js');
function section(source,a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start+a.length);
 assert.ok(start>=0&&end>start,'missing test boundary '+a);
 return source.slice(start,end);
}
function adapter(){
 const runtime={};
 new Function('globalThis','document',adapterSource)(runtime,{readyState:'complete'});
 assert.deepEqual(Object.keys(runtime),['NspServerStorage']);
 return runtime.NspServerStorage;
}
function workspace(){
 const page={id:'page',visualObjects:[]};
 const data={activeWorkspaceId:'project',customComponents:[],
  portfolios:[{id:'portfolio',pages:[page]}]};
 return data;
}
const scope={projectId:'project',portfolioId:'portfolio',pageId:'page'};
function transportFixture(api){
 const trace=[];let failure=null;
 const send=(kind,...args)=>{trace.push([kind,...args]);if(failure)throw failure;return args[0]+1;};
 const client={
  read:async()=>({revision:7,payload:'saved',exists:true}),
  listBackups:async()=>[{id:1}],readBackup:async id=>({id,payload:'backup'}),
  createBackup:async(name,revision,raw)=>({name,revision,raw}),
  save:async(...a)=>send('full',...a),savePage:async(...a)=>send('page',...a),deleteProject:async(...a)=>send('delete',...a)
 };
 return {transport:api.create('workspace',client),trace,fail:e=>{failure=e;}};
}
test('explicit storage adapter owns no editor state and preserves exact transport contracts',async()=>{
 const api=adapter(),f=transportFixture(api);
 assert.ok(Object.isFrozen(api)&&Object.isFrozen(f.transport));
 const prior=workspace(),next=workspace();
 next.portfolios[0].pages[0].title='edited';
 const old=JSON.stringify(prior),payload=JSON.stringify(next),plan=api.planPage(old,payload,scope);
 assert.deepEqual(plan,{kind:'page',...scope,payload:JSON.stringify(next.portfolios[0].pages[0])});
 assert.equal(await f.transport.writePage(7,plan),8);
 assert.deepEqual(f.trace[0],['page',7,'project','portfolio','page',plan.payload]);
 next.customComponents.push({id:'dependency'});
 assert.deepEqual(api.planPage(old,JSON.stringify(next),scope),{kind:'full'});
 assert.throws(()=>api.planPage(old,payload,{...scope,pageId:'absent'}),/INVALID_PAGE/);
 assert.equal(JSON.stringify(prior),old);
 assert.equal(await f.transport.write(8,payload,null),9);
 assert.equal(await f.transport.write(9,payload,'project'),10);
 assert.deepEqual(f.trace.slice(1),[['full',8,payload,null],['delete',9,'project',payload]]);
 assert.throws(()=>f.transport.write(9,payload,null,'disk'),/LOCAL_DISK_OPERATION_DISABLED/);
 assert.equal(await f.transport.request('projects','get','workspace'),'saved');
 assert.deepEqual(await f.transport.request('backups','getAll'),[{id:1}]);
 assert.deepEqual(await f.transport.request('backups','get',1),{id:1,payload:'backup'});
 assert.deepEqual(await f.transport.createBackup('test',7,true),{name:'test',revision:7,raw:true});
 await assert.rejects(()=>f.transport.request('unknown','get'),/SERVER_UNSUPPORTED_STORAGE_OPERATION/);
});
test('authored queue write path acknowledges only the exact successful revision; page, dependency and delete routes remain separate',async()=>{
 const api=adapter(),f=transportFixture(api),prior=workspace(),next=workspace();
 const V={storageBackend:'sqlite',workspaceRevision:7,guardWorkspaceWrite:async(op,rev,write)=>write(op)};
 const logic=new Function('V','transport','window','lastPayload','browserRevision',
  'let db=null;\n'+section(storageSource,'const request=','let v290WriteGeneration=')+
  '\nreturn {write,readBrowserSnapshot,revision:()=>browserRevision};')(V,f.transport,{NspServerStorage:api},JSON.stringify(prior),7);
 next.portfolios[0].pages[0].title='edited';
 const payload=JSON.stringify(next);
 assert.equal(await logic.write(payload,null,scope),8);assert.equal(V.workspaceRevision,8);
 next.customComponents.push({id:'new'});
 assert.equal(await logic.write(JSON.stringify(next),null,scope),9);assert.equal(f.trace[1][0],'full');
 assert.equal(await logic.write(payload,null,null,null,'project'),10);assert.equal(f.trace[2][0],'delete');
 await assert.rejects(()=>logic.write(payload,null,scope,null,'project'),/INVALID_DELETE/);
 assert.equal(V.serverDeleteProjectId,undefined);
 const failure=Object.assign(Error('no definitive receipt'),{code:'WRITE_UNCERTAIN'});
 f.fail(failure);await assert.rejects(()=>logic.write(payload,null,scope),/no definitive receipt/);
 assert.equal(logic.revision(),10);assert.equal(V.workspaceRevision,10);
 V.saveBlocked=true;await assert.rejects(()=>logic.write(payload),/WRITE_CONFLICT/);
 assert.equal(f.trace.length,4,'blocked write never invokes transport');
});
function queue(error){
 const V={saveBlocked:false,dirty:false};
 const body=section(storageSource,'function writeErrorCode(','function v136ErrorCode(')+'\n'+section(storageSource,'function uncertainWrite(','function status()')+'\n'+
  section(storageSource,'let v290WriteGeneration=','save=function(');
 const run=new Function('V','error',
  "let revision=0,completed=0,pending=0,lastError='',recoveryCode='',lastPayload='saved',queue=Promise.resolve();const failedWrites=new Map(),state={activeWorkspaceId:'project'};const window={setTimeout(){}};let sends=0;"+
  "const scopeFor=(p,id)=>p?'page:'+p.pageId:'project:'+id;const failureMessage=()=>[...failedWrites.values()].map(x=>x.message).join(';');const v136RecordIncident=()=>{};const status=()=>{};const writeAcknowledged=()=>{};const mergeSavedPage=p=>p;const write=async()=>{sends++;if(error)throw error;};\n"+
  body+"\nreturn async()=>{const ticket={};await enqueue('candidate',null,null,ticket);return {ticket:ticket.state,blocked:V.saveBlocked,pending,sends};};")(V,error);
 return run();
}
test('unknown write receipts cannot become definite rollback tickets in authored queue',async()=>{
 assert.deepEqual(await queue(Object.assign(Error('no receipt'),{code:'WRITE_UNCERTAIN'})),{ticket:'UNKNOWN',blocked:true,pending:0,sends:1});
 assert.deepEqual(await queue(Error('WRITE_UNCERTAIN: missing receipt')),{ticket:'UNKNOWN',blocked:true,pending:0,sends:1});
 assert.deepEqual(await queue(Error('definite rejection')),{ticket:'REJECTED',blocked:false,pending:0,sends:1});
 assert.deepEqual(await queue(null),{ticket:'COMMITTED',blocked:false,pending:0,sends:1});
});
test('My Components command waits for navigation and rejects stale workspace, page, or definition',async()=>{
 const logic=section(librarySource,'async function withComponentPage(',' render=function(){');
 async function trial(mode){
  const run=new Function('mode',
   "let state={activeWorkspaceId:'p',activePortfolioId:'f',customComponents:[{id:'c'}]},tab='v353components',selected='page';let calls=0;"+
   "const components=()=>state.customComponents;const allowed=()=>mode!=='blocked';const V={editor:{currentPage:()=>({projectId:'p',portfolioId:'f',pageId:mode==='wrongEditor'?'other':selected})}};"+
   "async function go(){await Promise.resolve();if(mode==='cancel')return false;tab='visual';if(mode==='owner')state={...state};if(mode==='page')selected='other';if(mode==='definition')state.customComponents=[{id:'c'}];return true;}\n"+
   logic+"\nreturn async()=>({result:await withComponentPage('c',()=>{calls++;return true;}),calls});")(mode);
  return run();
 }
 assert.deepEqual(await trial('success'),{result:true,calls:1});
 for(const mode of ['cancel','owner','page','definition','blocked','wrongEditor'])
  assert.deepEqual(await trial(mode),{result:false,calls:0});
});
test('library route restores route state even when underlying rendering fails',()=>{
 const source=section(librarySource,'function renderLibraryRoute(',' // Resolve the definition');
 const run=new Function("let tab='v353components';const beforeRender=()=>{throw Error('render failed');};\n"+source+
  "\nreturn ()=>{try{renderLibraryRoute(null,[],tab,()=>{});}catch(error){return {tab,message:error.message};}};")();
 assert.deepEqual(run(),{tab:'v353components',message:'render failed'});
});
test('server shell binds data only and all former behavior patches are authored',()=>{
 const shell=read('server/EditorShell.cs'),template=read('server/Editor/portfolio-editor.html.in');
 assert.doesNotMatch(shell,/ReplaceOnce|UiV354|storage\.Replace|Html\.Replace|Resource\("(?:storage-bridge|repository-bridge|sha256-http)\.js"\)/);
 assert.match(shell,/Html=BindProvider\(html,databaseProvider\)/);
 assert.match(shell,/Assets\.RegisterText\(block\.Body/);
 assert.ok(template.indexOf('@sha256-http')<template.indexOf('parts/scripts/nsp-resume-map.js'));
 assert.ok(template.indexOf('src="./workspace-client.js"')<template.indexOf('@storage-bridge'));
 assert.ok(template.indexOf('@storage-bridge')<template.indexOf('parts/scripts/v74-storage.js'));
 assert.doesNotMatch(storageSource,/SERVER_TRANSPORT_REQUIRED|write=async function/);
 assert.match(storageSource,/await write\(next,diskOperation,page,prepared\?\.plan,deleteId\)/);
 assert.doesNotMatch(readEditorPart(root,'parts/scripts/v265-repository-projects.js'),/SERVER_TRANSPORT_REQUIRED/);
 assert.match(readEditorPart(root,'parts/scripts/v228-flow-engine.js'),/return 'v2:'\+await globalThis\.NspSha256\.hex\(bytes\)/);
 assert.match(readEditorPart(root,'parts/scripts/page-renderer.js'),/var opts = options \|\| \{\};\s*var selectedTokens=/);
 assert.match(librarySource,/function componentsPage\(\)/);assert.doesNotMatch(librarySource,/toolbox\(\);/);
});

test('provider and product version bind explicitly without touching workspace data',()=>{
 const source=section(readEditorPart(root,'parts/scripts/app-bootstrap.js'),'(function bindServerIdentity(){','// Show the canonical release version');
 function bind(mode){
  const window={V13:{existing:'unchanged'}},document={querySelector:q=>({content:q.includes('nsp-persistence-mode')?mode:'363'})};
  new Function('window','document','KEY',source)(window,document,'workspace');
  return window.V13;
 }
 const sql=bind('sqlserver-mig003'),sqlite=bind('sqlite-mig006');
 assert.deepEqual([sql.storageBackend,sql.storageLabel,sql.appVersion],['sqlserver','SQL Server',363]);
 assert.deepEqual([sqlite.storageBackend,sqlite.storageLabel,sqlite.appVersion],['sqlite','SQLite',363]);
 assert.equal(sql.storageKey,'workspace');assert.equal(sqlite.storageKey,'workspace');
 assert.equal(sql.existing,'unchanged');assert.equal(sqlite.existing,'unchanged');
 assert.throws(()=>bind('unexpected'),/Missing or unsupported server persistence contract/);
});
