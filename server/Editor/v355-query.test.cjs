'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {readEditorPart}=require('./assemble-editor.cjs');
const root=path.resolve(__dirname,'../..');
const read=p=>p.startsWith('parts/scripts/')?readEditorPart(root,p):fs.readFileSync(path.join(__dirname,p),'utf8');
const query=read('parts/scripts/v355-data-query.js'),hotel=read('hotel-context.js'),tray=read('parts/scripts/nsp-tray.js');
test('V355 query and hotel modules parse and the authoring copy matches',()=>{
 for(const source of [query,hotel,tray])assert.doesNotThrow(()=>new Function(source));
 // The assembly reader normalizes CRLF; apply the same normalization to
 // the authoring mirror before comparing its exact remaining bytes.
 assert.equal(read('parts/scripts/nsp-hotel-context-ui.js'),'\n'+hotel.replace(/\r\n/g,'\n'));
});
test('query round trip uses the central workspace transaction and portable references',()=>{
 assert.match(query,/owner\.globalQueries=next/);
 assert.match(query,/v329PersistChange\(owner/);
 assert.match(query,/validateGlobalQueries/);
 const boot=read('parts/scripts/app-bootstrap.js');
 assert.match(boot,/v78GlobalFields=\[[^\]]*'globalQueries'/);
 assert.match(boot,/portableProfiles\?\.\(source,state\)/);
 assert.doesNotMatch(query,/field\(header,'Portfolio'/);
});
test('live refresh is explicit and stale responses retain prior data',()=>{
 assert.match(hotel,/mode\(c\)==='live'/);
 assert.match(hotel,/signature\(p,target\)!==sig/);
 assert.match(hotel,/target\.snapshot=next/);
 assert.match(tray,/N\.scheduleLiveHotelContexts/);
 assert.match(hotel,/Cached — refresh failed/);
});
test('source credentials are not in the project payload and writes carry the CSRF header',()=>{
 assert.match(query,/'X-NSP-Write':'1'/);
 assert.match(query,/payload\.password=''/);
 assert.doesNotMatch(query,/localStorage/);
});


test('query UI has explicit Connect, a generated name and a saved query grid',()=>{
 assert.match(query,/btn\('اتصال مجدد'/);
 assert.match(query,/return 'Profile '\+i/);
 assert.match(query,/aria-label':'Saved Queries'/);
 assert.match(query,/btn\('ویرایش',\(\)=>editQuery\(q\.id\)\)/);
});

test('multi-source queries preserve filters and distinguish related and independent datasets',()=>{
 const marker=query.indexOf(' async function api(');
 const start=query.indexOf(" 'use strict';");
 assert.ok(marker>start);
 const scope={globalQueries:[],portfolios:[]};
 const logic=new Function('V','state',query.slice(start,marker)+'\nreturn {validateGlobalQueries,requestFor,portableProfiles};')({nsp:{}},scope);
 const p={entity:'projects',filter:{field:'hotelStars',operator:'eq',value:5},sort:'id',descending:false,fields:['id','hotelStars']};
 const person={entity:'persons',filter:{field:'city',operator:'in',value:['Tehran','Shiraz']},sort:'id',descending:false,fields:['id','city']};
 const x={id:'query-1',revision:'r1',name:'Hotels',entity:p.entity,filter:p.filter,sort:p.sort,descending:p.descending,selections:[p,person],relationMode:'related',relationLogic:'and'};
 scope.globalQueries=[x];assert.doesNotThrow(()=>logic.validateGlobalQueries(scope));
 assert.deepEqual(logic.requestFor(x,p,true).related,{logic:'and',includeRows:true,persons:{filter:person.filter,sort:'id',descending:false,fields:['id','city']}});
 assert.equal(logic.requestFor(x,p).related.includeRows,false);
 assert.equal(logic.requestFor({...x,relationMode:'separate'},person).related,undefined);
 const portfolio={nspDataControls:[{sourceKind:'query',sourceProfileId:x.id}]};
 assert.deepEqual(logic.portableProfiles(portfolio,scope),[x]);
 assert.throws(()=>logic.validateGlobalQueries({globalQueries:[{...x,entity:'persons'}]}));
});


test('connection probe distinguishes authentication, schema and bounded read execution',()=>{
 const connection=read('../OfficeConnection.cs');
 assert.match(connection,/api\/v1\/auth\/me/);
 assert.match(connection,/schema\?includeOptions=false/);
 assert.match(connection,/sort="id",page=1,pageSize=1/);
 assert.match(connection,/session\.Probe\("companies",ct\)/);
 assert.match(query,/Related query API: available/);
});

test('V357 migration preserves all legacy definitions, handles collisions and is idempotent',()=>{
 const start=query.indexOf(" 'use strict';"),end=query.indexOf(' async function api(');
 const scope={globalQueries:[],portfolios:[],projectWorkspaces:[]};
 const logic=new Function('V','state',query.slice(start,end)+'\nreturn {planLegacyMigration,applyLegacyMigration,undoLegacyMigration,prepareImportedQueries};')({nsp:{}},scope);
 const make=(id,name,revision,city)=>({id,name,revision,entity:'projects',filter:{field:'city',operator:'eq',value:city},sort:'id',descending:false});
 const a=make('same','Cities','r1','Tehran'),b=make('same','Cities','r2','Shiraz');
 const p={nspDataProfiles:[a],nspDataControls:[]};
 const p2={nspDataProfiles:[b],nspDataControls:[{type:'hotelContext',sourceKind:'query',sourceProfileId:'same',snapshot:{source:{kind:'query',profileId:'same',revision:'r2'},records:[{hotelImages:{large:{assetId:'asset',sourceProfileId:'same'}}}]}}]};
 scope.portfolios=[p];scope.projectWorkspaces=[{data:{portfolios:[p2]}}];
 const before=JSON.stringify(scope),plan=logic.planLegacyMigration(scope,false,()=> 'query-collision');
 assert.equal(JSON.stringify(scope),before);
 assert.equal(plan.added,2);assert.equal(plan.conflicts,1);assert.equal(plan.next[0].id,'same');
 assert.equal(plan.next[1].name,'Cities (2)');
 logic.applyLegacyMigration(plan);
 assert.equal(p2.nspDataControls[0].sourceProfileId,'query-collision');
 assert.equal(p2.nspDataControls[0].snapshot.source.revision,'r2');
 assert.equal(p2.nspDataControls[0].snapshot.source.profileId,'query-collision');
 assert.equal(p2.nspDataControls[0].snapshot.records[0].hotelImages.large.sourceProfileId,'query-collision');
 logic.undoLegacyMigration(plan);assert.deepEqual(JSON.parse(JSON.stringify(scope)),JSON.parse(before));
 logic.applyLegacyMigration(plan);scope.globalQueries=plan.next;
 assert.equal(logic.planLegacyMigration(scope).patches.length,0);
 const portable={nspDataProfiles:[a],nspDataControls:[]};
 const same=logic.prepareImportedQueries([portable],scope);
 assert.equal(same.length,2);assert.equal(portable.nspDataProfiles,undefined);
});
test('V357 migration uses guarded startup persistence, portable export and import transactions',()=>{
 const storage=read('parts/scripts/v74-storage.js'),boot=read('parts/scripts/app-bootstrap.js'),repo=read('parts/scripts/v265-repository-projects.js');
 assert.match(storage,/await V\.nsp\?\.migrateLegacyQueries\?\.\(\)/);
 assert.match(boot,/prepareImportedQueries\(core\.portfolios,state\)/);
 assert.match(repo,/prepareImportedQueries\(core\.portfolios\|\|\[\],state\)/);
 assert.match(repo,/portableProfiles\(p,state\)/);
});

test('V357 number visibility is page-local, does not remove shared object identity, and respects print',()=>{
 const window={V13:{graphicsCore:{}}};
 new Function('window',read('parts/scripts/nsp-graphics-core-scene.js'))(window);
 const scene=window.V13.graphicsCore.scene;
 const master={id:'a',visualObjects:[{id:'num',type:'pageNumber'}],pageNumberVisibility:'hidden'},other={id:'b',visualObjects:[]};
 const number={id:'num',type:'pageNumber',origin:'page',ownerId:'a',w:40,h:30,showOnFirstPage:false};
 const original={objects:[number],width:595,height:842},blank={objects:[],width:595,height:842},portfolio={pages:[master,other]};
 const hidden=scene.sharedPageNumber(master,original,portfolio,()=>original).objects[0];
 assert.equal(hidden.id,'num');assert.equal(scene.shouldPaint(hidden,{pageIndex:1,editor:true,showEditablePageNumber:true}),false);
 const shared=scene.sharedPageNumber(other,blank,portfolio,()=>original).objects[0];
 assert.equal(scene.shouldPaint(shared,{pageIndex:2}),true);assert.equal(shared.locked,true);
 assert.equal(scene.shouldPaint({...shared,pageNumberVisibility:'shown'},{pageIndex:1}),true);
 assert.equal(scene.shouldPaint({...shared,pageNumberVisibility:'hidden'},{pageIndex:2}),false);
 assert.equal(scene.shouldPaint({...shared,pageNumberVisibility:'shown',visible:false},{pageIndex:1}),false);
 assert.equal(scene.shouldPaint({...shared,pageNumberVisibility:'inherit'},{pageIndex:1}),false);
 assert.equal(number.pageNumberVisibility,undefined);
 assert.match(read('parts/scripts/editor-engine.js'),/v274PageMetaFields=\[[^\]]*'pageNumberVisibility'/);
 const inspector=fs.readFileSync(path.join(__dirname,'parts/fragments/editor-inspector.js'),'utf8');
 assert.match(inspector,/<select id="page-number-visibility" data-nsp-page-number-visibility data-page-owner=/);
 assert.match(read('parts/scripts/editor-engine.js'),/if\(!V\.editor\.setPageNumberVisibility\(pick\.value\)\)pick\.value=/);
 assert.doesNotMatch(tray,/data-nsp-page-number-visibility/);
});

test('V357 locked page snapshots exclude derived portfolio-number tokens and visibility control follows storage state',()=>{
 assert.match(read('parts/scripts/page-renderer.js'),/ignoreSnapshot:true,nspScope:null/);
 assert.match(read('parts/scripts/editor-engine.js'),/node.disabled=!numberVisibility\|\|numberVisibility.disabled/);
});


// PB-AUD-01/09: exercise the actual queryBuilder implementation with deferred
// transport and a minimal DOM double. Browser acceptance is a separate gate.
function auditQueryUi(source){
 const make=(tag,attrs={},children=[])=>{
  const n={tag,attrs,children:[],textContent:attrs.text||'',value:attrs.value??'',checked:Object.hasOwn(attrs,'checked'),
   disabled:false,inert:false,isConnected:true,listeners:{},
   classList:{add(...v){const all=new Set((n.attrs.class||'').split(' ').filter(Boolean));v.forEach(x=>all.add(x));n.attrs.class=[...all].join(' ');},toggle(x){const fields=new Set((n.attrs.class||'').split(' ').filter(Boolean));const add=!fields.has(x);if(add)fields.add(x);else fields.delete(x);n.attrs.class=[...fields].join(' ');return add;}},
   querySelector(selector){return selector==='.pb-line input'?find(this,k=>k.tag==='input'):null;},
   setAttribute(key,value){this.attrs[key]=value;},focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;},
   get childElementCount(){return this.children.length;},
   append(...items){this.children.push(...items);},
   replaceChildren(...items){this.children=items;},
   addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}};
  n.append(...children);return n;
 };
 const btn=(label,action,attrs={})=>{const n=make('button',{...attrs,text:label});n.onclick=action;return n;};
 const field=(host,label,control)=>{host.append(make('label',{},[make('span',{text:label}),control]));return control;};
 const selector=(items,value,change)=>{const n=make('select',{value});n.onchange=()=>change(n.value);return n;};
 const state={activeWorkspaceId:'audit',portfolios:[],globalQueries:[]};
 const selections=['projects','persons','companies'].map(entity=>({entity,filter:null,sort:'id',descending:false,fields:['id']}));
 state.globalQueries=[{id:'query-audit',revision:'r1',name:'Audit',entity:'projects',filter:null,sort:'id',descending:false,selections,relationMode:'related',relationLogic:'and'}];
 const pending=[];let uidCounter=0,connectionId='a'.repeat(64);
 const fetch=(path,options)=>{
  if(path.endsWith('/office-connection'))return Promise.resolve({ok:true,status:200,json:async()=>({configured:true,connectionId})});
  return new Promise(resolve=>pending.push({path,body:options.body,resolve:data=>resolve({ok:true,status:200,json:async()=>({connectionId,...data})})}));
 };
 const start=source.indexOf(" 'use strict';"),end=source.indexOf(' const settingsBefore=settingsView;');
 if(start<0||end<=start)throw Error('Missing Query Builder source boundary');
 const ui=new Function('V','state','fetch','uid','v329CanMutate','confirm','alert',source.slice(start,end)+'\nreturn {queryBuilder,adoptOfficeConnection,currentSnapshot};')({nsp:{make,btn,field,selector}},state,fetch,()=>String(++uidCounter),()=>true,()=>true,()=>{});
 const find=(root,predicate)=>{if(predicate(root))return root;for(const child of root.children||[]){const result=find(child,predicate);if(result)return result;}};
 const actualLabel={Edit:'ویرایش',Connect:'اتصال مجدد',Preview:'پیش‌نمایش','Save Query':'ذخیره کوئری'};
 const byText=(root,label)=>find(root,n=>n.tag==='button'&&n.textContent===(actualLabel[label]??label));
 const byLabel=(root,label)=>find(root,n=>n.tag==='label'&&n.children[0]?.textContent===(label==='Query Name'?'نام کوئری':label))?.children[1];
 const byClass=(root,cls)=>find(root,n=>n.attrs?.class===cls);
 const output=root=>find(root,n=>Object.hasOwn(n.attrs||{},'data-v355-preview'));
 const status=root=>find(root,n=>n.attrs?.role==='status');
 const mount=()=>{const host=make('section');ui.queryBuilder(host);return host;};
 const open=()=>{const host=mount();byText(host,'Edit').onclick();return host;};
 const settle=async()=>{for(let i=0;i<32;i++)await Promise.resolve();};
 const projectFields=['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','systemId','useInPortfolio'];
 const schema=(sourceId=connectionId)=>{for(const r of pending.splice(0)){
  const entity=r.path.split('/').at(-2);
  const fields=(entity==='projects'?projectFields:['id','city']).map(name=>({name,type:name==='useInPortfolio'?'boolean':name==='systemId'?'system':['id','hotelStars','portfolioYear'].includes(name)?'integer':'text',sortable:true,operators:['eq']}));
  r.resolve({version:1,entity,connectionId:sourceId,supportsRelated:true,fields});
 }};
 return {mount,open,byText,byLabel,byClass,output,status,pending,settle,schema,state,currentSnapshot:ui.currentSnapshot,setConnection:id=>{connectionId=id;},observeConnection:ui.adoptOfficeConnection};
}

async function auditBusyRelationship(source,assert){
 const h=auditQueryUi(source),host=h.open(),original=JSON.stringify(h.state.globalQueries);
 await h.settle();
 const filter=h.byClass(host,'v355-filter-host');
 assert.equal(h.pending.length,3);assert.equal(h.byText(host,'Connect').disabled,true);
 assert.equal(h.byText(host,'Preview').disabled,true);assert.equal(h.byText(host,'Save Query').disabled,true);
 assert.equal(h.byLabel(host,'Query Name').disabled,true);assert.equal(filter.inert,true);
 h.byText(host,'Preview').onclick();await h.settle();assert.equal(h.pending.length,3,'an inert editor cannot dispatch Preview');
 h.schema();await h.settle();
 assert.equal(h.byText(host,'Preview').disabled,false);assert.equal(filter.inert,false);
 assert.equal(h.byLabel(host,'Query Name').disabled,false);assert.equal(JSON.stringify(h.state.globalQueries),original);
 h.byText(host,'Preview').onclick();await h.settle();
 assert.equal(h.pending.length,1);const body=JSON.parse(h.pending[0].body);
 assert.equal(body.related.logic,'and');assert.ok(body.related.persons&&body.related.companies);
 h.pending.shift().resolve({entity:'projects',page:1,items:[],hasMore:false});await h.settle();
}
async function auditPreviewDraft(source,assert){
 const h=auditQueryUi(source),host=h.open();
 h.byText(host,'Connect').onclick();await h.settle();h.schema();await h.settle();
 h.byText(host,'Preview').onclick();await h.settle();assert.equal(h.pending.length,1);
 const filter=h.byClass(host,'v355-filter-host'),out=h.output(host);
 assert.equal(filter.inert,true);
 // Inject an ordinary draft title update to exercise the stale-response signature guard.
 const nameDuring=h.byLabel(host,'Query Name');nameDuring.value='Changed during request';nameDuring.oninput();
 h.pending.shift().resolve({entity:'projects',page:1,items:[],hasMore:false});await h.settle();
 assert.equal(out.childElementCount,0);assert.equal(filter.inert,false);
 assert.match(h.status(host).textContent,/شرط‌ها تغییر کردند/);
 h.byText(host,'Preview').onclick();await h.settle();assert.equal(JSON.parse(h.pending[0].body).sort,'id');
 h.pending.shift().resolve({entity:'projects',page:1,items:[],hasMore:false});await h.settle();
 assert.ok(out.childElementCount>0);
 const name=h.byLabel(host,'Query Name');name.value='Changed';name.oninput();
 for(const cb of h.byClass(host,'pb-line').listeners.input)cb();
 assert.equal(out.childElementCount,0);assert.match(h.status(host).textContent,/دوباره پیش‌نمایش/);
}

async function auditRemount(source,assert){
 const h=auditQueryUi(source),old=h.open();h.byText(old,'Connect').onclick();await h.settle();
 old.isConnected=false;const replacement=h.mount();
 assert.equal(h.byText(replacement,'Connect').disabled,true);
 h.schema();await h.settle();
 assert.equal(h.byText(replacement,'Connect').disabled,false);
 assert.equal(h.byClass(replacement,'v355-filter-host').inert,false);
 h.byText(replacement,'Connect').onclick();await h.settle();h.schema();await h.settle();
 assert.equal(h.byText(replacement,'Preview').disabled,false);
}
test('PB-AUD-01 locks the current interactive form while preserving the saved related query under deferred schema',()=>auditBusyRelationship(query,assert));
test('PB-AUD-09 rejects changed-draft preview and invalidates completed output',()=>auditPreviewDraft(query,assert));
test('PB-AUD-01 releases replacement view after an in-flight request',()=>auditRemount(query,assert));


// PB-AUD-03 / 07: an Office source change must invalidate draft fields and
// reject late/mixed-source responses, even with identical profile/record IDs.
async function auditOfficeSchemaIsolation(source,assert){
 const h=auditQueryUi(source),host=h.open(),a='a'.repeat(64),b='b'.repeat(64);
 h.byText(host,'Connect').onclick();await h.settle();assert.equal(h.pending.length,3);
 assert.ok(h.pending.every(r=>r.path.endsWith('connectionId='+a)));
 h.schema();await h.settle();assert.equal(h.byText(host,'Preview').disabled,false);
 h.setConnection(b);
 h.byText(host,'Preview').onclick();await h.settle();
 assert.equal(h.pending.length,0);assert.equal(h.byText(host,'Preview').disabled,true);
 assert.equal(h.byText(host,'Save Query').disabled,true);
 assert.equal(h.output(host).childElementCount,0);
 h.byText(host,'Connect').onclick();await h.settle();
 assert.ok(h.pending.every(r=>r.path.endsWith('connectionId='+b)));
 h.schema(a);await h.settle();assert.equal(h.byText(host,'Preview').disabled,true);
 h.byText(host,'Connect').onclick();await h.settle();h.schema(b);await h.settle();
 assert.equal(h.byText(host,'Preview').disabled,false);
 h.byText(host,'Preview').onclick();await h.settle();assert.equal(JSON.parse(h.pending[0].body).connectionId,b);
 h.setConnection(a);h.pending.shift().resolve({connectionId:b,entity:'projects',page:1,items:[],hasMore:false});
 await h.settle();assert.equal(h.output(host).childElementCount,0);assert.equal(h.byText(host,'Preview').disabled,true);
}
function auditSnapshotIdentity(source,hotelSource,assert){
 const h=auditQueryUi(source),a='a'.repeat(64),b='b'.repeat(64),portfolio={};
 h.observeConnection(a);
 const query={sourceKind:'query',sourceProfileId:'query-audit',snapshot:{source:{kind:'query',profileId:'query-audit',revision:'r1',connectionId:a}}};
 const legacy={sourceProfileId:'1',snapshot:{source:{profileId:'1'}}};
 assert.equal(h.currentSnapshot(portfolio,query),true);
 assert.equal(h.currentSnapshot(portfolio,legacy),false);
 legacy.snapshot.source.connectionId=a;assert.equal(h.currentSnapshot(portfolio,legacy),true);
 h.observeConnection(b);assert.equal(h.currentSnapshot(portfolio,query),false);assert.equal(h.currentSnapshot(portfolio,legacy),false);
 query.snapshot.source.connectionId=b;assert.equal(h.currentSnapshot(portfolio,query),true);
 query.snapshot.source.revision='r0';assert.equal(h.currentSnapshot(portfolio,query),false);
 h.observeConnection(null);assert.equal(h.currentSnapshot(portfolio,legacy),false);
 const start=hotelSource.indexOf(' const sourceIdOk='),end=hotelSource.indexOf(' const currentSnapshot=',start);
 assert.ok(start>=0&&end>start);
 const same=new Function(hotelSource.slice(start,end)+'\nreturn sameSnapshotSource;')();
 const prior={source:{profileId:'1',connectionId:a}};
 assert.equal(same(prior,{source:{profileId:'1',kind:'legacy',connectionId:a}}),true);
 assert.equal(same(prior,{source:{profileId:'1',connectionId:b}}),false);
 assert.equal(same({source:{profileId:'1'}},{source:{profileId:'1'}}),false);
 assert.equal(same(prior,{source:{profileId:'1',kind:'query',connectionId:a}}),false);
}
function auditServerIdentityContracts(connection,querySource,hotelSource,programSource,assert){
 assert.match(connection,/HMACSHA256\.HashData\(key,input\)/);
 assert.match(connection,/SourceGeneration=null/);
 assert.match(connection,/Protector\(\)\.Protect\(candidate\.Password\),candidate\.SourceGeneration/);
 assert.match(connection,/connectionId=save\?session\.SourceId:null/);
 assert.match(connection,/RequireSource\(string\? expected\)/);
 assert.match(querySource,/s\.RequireSource\(request\.ConnectionId\)/);
 assert.match(querySource,/connectionId=s\.SourceId/);
 assert.match(hotelSource,/kind="legacy",connectionId=s\.SourceId/);
 assert.match(hotelSource,/await RequireMembership\(s,profileId,projectId,token\)/);
 assert.match(programSource,/source\.Image\(profileId,projectId,fileId,ct,connectionId\)/);
 assert.match(programSource,/SourceChangedException=>Results\.Json\([^\n]+409/);
}
test('PB-AUD-07 schema and preview are isolated by the verified Office generation',()=>auditOfficeSchemaIsolation(query,assert));
test('PB-AUD-03 unverified and different-source snapshots remain cached; no image carryover',()=>auditSnapshotIdentity(query,hotel,assert));
test('PB-AUD-03 source generation, legacy image guard and server response contracts',()=>auditServerIdentityContracts(read('../OfficeConnection.cs'),read('../OfficeQuerySource.cs'),read('../HotelResumeSource.cs'),read('../Program.cs'),assert));


// PB-AUD-04/08: actual migration and Restore implementation, detached
// workspace and simulated persistence receipt; no operational DB is used.
function auditMigrationLogic(source,scope={}){
 const start=source.indexOf(" 'use strict';"),end=source.indexOf(' async function api(');
 let id=0;
 return new Function('V','state','uid',source.slice(start,end)+'\nreturn {planLegacyMigration,applyLegacyMigration,undoLegacyMigration,prepareImportedQueries,portableProfiles'+(source.includes('function prepareRestoredQueries(')?',prepareRestoredQueries':'')+'};')({nsp:{}},scope,()=>String(++id));
}
const auditDefinition=(id,name,revision,city)=>({id,name,revision,entity:'projects',filter:{field:'city',operator:'eq',value:city},sort:'id',descending:false});
const auditContext=(id,revision)=>({type:'hotelContext',sourceKind:'query',sourceProfileId:id,sourceProfileName:'Legacy',snapshot:{source:{provider:'NSPOffice',kind:'query',profileId:id,revision,connectionId:'a'.repeat(64)},loadedAt:'2026-01-01T00:00:00Z',records:[{recordId:'1',projectId:'1',hotelImages:{large:{assetId:'asset',sourceProfileId:id}}}]}});
function auditDistinctQueryIds(source,assert){
 const logic=auditMigrationLogic(source),a=auditDefinition('same','Central','r1','Tehran'),b=auditDefinition('same','Legacy','r2','Shiraz'),unrelated={...b,id:'other',name:'Independent'};
 const p={nspDataProfiles:[b],nspDataControls:[auditContext('same','r2')]};
 const scope={globalQueries:[a,unrelated],portfolios:[p]};
 const before=JSON.stringify(scope),plan=logic.planLegacyMigration(scope,true);
 assert.equal(JSON.stringify(scope),before);assert.equal(plan.next.length,3);
 const promoted=plan.next.find(q=>q.id!=='same'&&q.id!=='other');
 assert.ok(promoted);assert.equal(promoted.name,'Legacy');
 logic.applyLegacyMigration(plan);
 assert.equal(p.nspDataControls[0].sourceProfileId,promoted.id);
 assert.equal(p.nspDataControls[0].snapshot.source.profileId,promoted.id);
 assert.equal(p.nspDataControls[0].snapshot.records[0].hotelImages.large.sourceProfileId,promoted.id);
 logic.undoLegacyMigration(plan);assert.equal(JSON.stringify(scope),before);
 const repeat={nspDataProfiles:[b],nspDataControls:[auditContext('same','r2')]};
 const next=logic.prepareImportedQueries([repeat],{globalQueries:plan.next});
 assert.equal(next.length,3);assert.equal(repeat.nspDataControls[0].sourceProfileId,promoted.id);
}
function auditReservedIdsAndSnapshots(source,assert){
 const logic=auditMigrationLogic(source),a=auditDefinition('same','Central','r1','Tehran'),b=auditDefinition('same','Legacy','r2','Shiraz');
 const local={nspDataProfiles:[b],nspDataControls:[auditContext('same','old-revision')]},future={nspDataProfiles:[auditDefinition('future','Future','r3','Mashhad')]};
 const scope={globalQueries:[a],portfolios:[local],projectWorkspaces:[{data:{portfolios:[future]}}]};
 const before=JSON.stringify(scope),ids=['future','free'],plan=logic.planLegacyMigration(scope,true,()=>ids.shift());
 assert.equal(plan.next.length,3);assert.equal(plan.next.find(q=>q.name==='Future').id,'future');assert.equal(plan.next.find(q=>q.name==='Legacy').id,'free');
 logic.applyLegacyMigration(plan);
 assert.equal(local.nspDataControls[0].sourceProfileId,'free');
 assert.equal(local.nspDataControls[0].snapshot.source.profileId,'same');
 assert.equal(local.nspDataControls[0].snapshot.source.revision,'old-revision');
 assert.equal(local.nspDataControls[0].snapshot.records[0].hotelImages.large.sourceProfileId,'same');
 logic.undoLegacyMigration(plan);assert.equal(JSON.stringify(scope),before);
 const empty={nspDataProfiles:[],nspDataControls:[]},emptyPlan=logic.planLegacyMigration({portfolios:[empty]});
 logic.applyLegacyMigration(emptyPlan);assert.equal(Object.hasOwn(empty,'nspDataProfiles'),false);
 logic.undoLegacyMigration(emptyPlan);assert.equal(empty.nspDataProfiles.length,0);
 const collision={globalQueries:[a],portfolios:[{nspDataProfiles:[{...b,revision:'r1'}],nspDataControls:[auditContext('same','r1')]}]};
 const raw=JSON.stringify(collision);
 assert.throws(()=>logic.planLegacyMigration(collision),/Ambiguous historical query revision/);assert.equal(JSON.stringify(collision),raw);
}
function auditPortableQueryDependencies(source,assert){
 const logic=auditMigrationLogic(source),a=auditDefinition('same','Central','r1','Tehran'),b=auditDefinition('same','Legacy','r2','Shiraz');
 const p={nspDataProfiles:[b],nspDataControls:[auditContext('same','r1')]},scope={globalQueries:[a],portfolios:[p]};
 const before=JSON.stringify(scope),portable=logic.portableProfiles(p,scope);
 assert.equal(portable.length,2);assert.equal(portable.find(q=>q.id==='same').name,'Central');
 assert.ok(portable.some(q=>q.name==='Legacy'&&q.id!=='same'));assert.equal(JSON.stringify(scope),before);
 const localFirst=logic.portableProfiles(p,scope,{preferLocal:true});
 assert.equal(localFirst.find(q=>q.id==='same').name,'Legacy');assert.equal(localFirst.length,2);
 const missing={nspDataControls:[auditContext('same','r1')]},raw=JSON.stringify(missing);
 assert.throws(()=>logic.prepareImportedQueries([missing],scope),/lacks its saved Projects query/);
 assert.equal(JSON.stringify(missing),raw);assert.equal(JSON.stringify(scope),before);
 const imported=JSON.parse(JSON.stringify(p));imported.nspDataProfiles=portable;
 const destination={globalQueries:[auditDefinition('same','Destination','r9','Tabriz')]};
 const merged=logic.prepareImportedQueries([imported],destination);
 const bound=merged.find(q=>q.id===imported.nspDataControls[0].sourceProfileId);
 assert.equal(bound.filter.value,'Tehran');
 assert.equal(imported.nspDataControls[0].snapshot.source.profileId,bound.id);assert.equal(merged.length,3);
}
async function auditRestoreMigration(querySource,storageSource,assert){
 const logic=auditMigrationLogic(querySource),first=auditDefinition('legacy','First','r1','Tehran'),second=auditDefinition('legacy','Second','r2','Shiraz');
 const backup={activeWorkspaceId:'backup',globalQueries:[],globalTemplates:{globalQueries:[]},styleLibrary:[],
  portfolios:[{nspDataProfiles:[first],nspDataControls:[auditContext('legacy','r1')]}],pages:[],
  projectWorkspaces:[{id:'inactive',data:{portfolios:[{nspDataProfiles:[second],nspDataControls:[auditContext('legacy','r2')]}]}}]};
 // Execute the authored detached planner, not an inline approximation.
 const start=storageSource.indexOf('function prepareWorkspaceReplacement(payload){'),restoreAt=storageSource.indexOf('async function restore(payload,confirmed=false,isDraft=false){',start),end=storageSource.indexOf('reset=async function()',restoreAt);
 assert.ok(start>=0&&restoreAt>start&&end>restoreAt);
 // The extracted restore entry point closes over the production confirmation
 // adapter. Include its authored source rather than replacing the decision.
 const confirmAt=storageSource.indexOf('const recoveryText='),confirmEnd=storageSource.indexOf('const transport=',confirmAt);
 assert.ok(confirmAt>=0&&confirmEnd>confirmAt);
 const restoreConfirmSource=storageSource.slice(confirmAt,confirmEnd);

 const boot=read('parts/scripts/app-bootstrap.js'),scenesAt=boot.indexOf('function backupScenes('),scenesEnd=boot.indexOf('// Check portable dependency identity',scenesAt);
 assert.ok(scenesAt>=0&&scenesEnd>scenesAt);
 const backupScenes=new Function(boot.slice(scenesAt,scenesEnd)+'\nreturn backupScenes;')();
 let writes=[],events=[],failWrite=false,uncertain=false,accept=true;
 const owner={activeWorkspaceId:'current',styleLibrary:[{id:'owner-only-style'}],globalQueries:[auditDefinition('destination','Destination','r9','Tabriz')]};
 const V={nsp:logic,flushStorage:async()=>{},blockMutationRecovery:()=>{V.saveBlocked=true;},media:{clearLibraryHistory:()=>{}},requireNoPendingDiskOperation:async()=>{}};
 const environment=new Function('V','initial','normalizeRestoreWorkspace','v78GlobalFields','v13Copy','backupScenes','hasUnsavedTemplateDraft','confirm','v290RestoreSummary','cover','document','save','createBrowserBackup','write','v13ResetEditorContext','status','render',
  "let state=initial,ready=true,browserRevision=1,revision=1,lastPayload='',selected=null,vGeLegacyFullSaveRequired=false,completed=0,lastError='',recoveryCode='';const failedWrites=new Map();\n"+
  restoreConfirmSource+'\n'+storageSource.slice(storageSource.indexOf('function writeErrorCode('),storageSource.indexOf('function v136ErrorCode('))+'\n'+storageSource.slice(start,end)+'\nreturn {restore,state:()=>state};')(
  V,owner,JSON.parse,['globalQueries'],v=>JSON.parse(JSON.stringify(v)),backupScenes,()=>false,()=>accept,()=>'',{remove(){},textContent:''},{body:{appendChild(){}},querySelector(){return null;}},
  ()=>{events.push('save-current');return true;},async()=>{events.push('backup-current');},async payload=>{events.push('write');if(uncertain)throw Object.assign(Error('no definitive receipt'),{code:'WRITE_UNCERTAIN'});if(failWrite)throw Error('simulated write rejection');writes.push(JSON.parse(payload));},
  ()=>{},()=>{},()=>{});
 const raw=JSON.stringify(backup),old=JSON.stringify(owner);
 // Identity/normalization, SQL writes, and UI remain separate fixture boundaries.
 const blocked=JSON.parse(raw);
 blocked.projectWorkspaces[0].data.customComponents=[{geCommonRevisions:[{objects:[{type:'text',styleId:'owner-only-style'}]}]}];
 await assert.rejects(()=>environment.restore(JSON.stringify(blocked),true),/owner-only-style/);
 assert.equal(JSON.stringify(owner),old);assert.equal(environment.state(),owner);assert.deepEqual(events,[]);assert.deepEqual(writes,[]);
 const realPrepare=logic.prepareRestoredQueries;
 try{
  delete logic.prepareRestoredQueries;
  await assert.rejects(()=>environment.restore(raw,true),/Query migration is unavailable/);
 }finally{logic.prepareRestoredQueries=realPrepare;}
 assert.equal(environment.state(),owner);assert.deepEqual(events,[]);assert.deepEqual(writes,[]);
 accept=false;await environment.restore(raw);assert.equal(writes.length,0);assert.equal(events.length,0);assert.equal(environment.state(),owner);
 let confirmedInUi=0;
 V.ui={confirmAsync:async()=>{confirmedInUi++;return false;}};
 accept=true;await environment.restore(raw);assert.equal(confirmedInUi,1);assert.equal(writes.length,0);assert.equal(events.length,0);assert.equal(environment.state(),owner);
 delete V.ui;
 accept=true;failWrite=true;await assert.rejects(()=>environment.restore(raw,true),/simulated write rejection/);
 assert.equal(writes.length,0);assert.equal(environment.state(),owner);assert.equal(JSON.stringify(owner),old);
 failWrite=false;uncertain=true;
 await assert.rejects(()=>environment.restore(raw,true),/no definitive receipt/);
 assert.equal(V.saveBlocked,true);assert.equal(environment.state(),owner);assert.equal(writes.length,0);
 uncertain=false;V.saveBlocked=false;events=[];assert.equal(await environment.restore(raw,true),true);
 assert.equal(writes.length,1);assert.deepEqual(events,['save-current','backup-current','write']);
 const stored=writes[0],other=stored.projectWorkspaces[0].data.portfolios[0];
 assert.equal(stored.globalQueries.length,2);assert.deepEqual(stored.globalTemplates.globalQueries,stored.globalQueries);
 assert.equal(stored.portfolios[0].nspDataProfiles,undefined);assert.equal(other.nspDataProfiles,undefined);
 assert.ok(other.nspDataControls[0].sourceProfileId!=='legacy');assert.equal(other.nspDataControls[0].snapshot.source.profileId,other.nspDataControls[0].sourceProfileId);
 assert.equal(stored.globalQueries.some(q=>q.id==='destination'),false);
 assert.equal(JSON.stringify(backup),raw);assert.equal(environment.state().activeWorkspaceId,'backup');
 assert.equal(logic.planLegacyMigration(stored).patches.length,0);
 const bad=JSON.parse(raw);bad.globalQueries=[auditDefinition('legacy','Central','r1','Tabriz')];
 const committed=environment.state();events=[];
 await assert.rejects(()=>environment.restore(JSON.stringify(bad),true),/Ambiguous historical query revision/);
 assert.equal(writes.length,1);assert.equal(events.length,0);assert.equal(environment.state(),committed);
}
test('PB-AUD-04 distinct query IDs survive collisions and repeated imports reuse only their own alias',()=>auditDistinctQueryIds(query,assert));
test('PB-AUD-04 reserves future IDs, preserves stale snapshot provenance, and fails closed on ambiguous revisions',()=>auditReservedIdsAndSnapshots(query,assert));
test('PB-AUD-04 portable export retains conflicts and import cannot bind missing dependencies to the destination',()=>auditPortableQueryDependencies(query,assert));
test('PB-AUD-08 Restore atomically migrates the detached active/inactive backup before writing',()=>auditRestoreMigration(query,read('parts/scripts/v74-storage.js'),assert));


// PB-AUD-05/06: check actual request construction, deferred query UI and
// server boundaries. The typed C# projection/sort tests run in DeploymentPolicy.
function auditProjectionRequest(source,assert){
 const start=source.indexOf(" 'use strict';"),end=source.indexOf(' async function api(');
 const scope={globalQueries:[],portfolios:[]};
 const {requestFor}=new Function('V','state',source.slice(start,end)+'\nreturn {requestFor};')({nsp:{}},scope);
 const project={entity:'projects',filter:null,sort:'projectName',descending:false,fields:['propertyName']};
 const person={entity:'persons',filter:{field:'city',operator:'eq',value:'Tehran'},sort:'cityId',descending:true,fields:['displayName']};
 const company={entity:'companies',filter:null,sort:'legalName',descending:false,fields:['website','city']};
 const x={id:'q',revision:'r1',selections:[project,person,company],relationMode:'related',relationLogic:'or'};
 const preview=requestFor(x,project,true);
 assert.deepEqual(preview.fields,['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','executedSystems']);
 assert.deepEqual(preview.related,{logic:'or',includeRows:true,persons:{filter:person.filter,sort:'cityId',descending:true,fields:['displayName']},companies:{filter:null,sort:'legalName',descending:false,fields:['website','city']}});
 preview.fields.push('id');preview.related.persons.fields.push('id');
 assert.deepEqual(project.fields,['propertyName']);assert.deepEqual(person.fields,['displayName']);
 const snapshot=requestFor(x);
 assert.equal(Object.hasOwn(snapshot,'fields'),false);
 assert.deepEqual(snapshot.related,{logic:'or',includeRows:false,persons:{filter:person.filter,sort:'cityId',descending:true},companies:{filter:null,sort:'legalName',descending:false}});
 const separate=requestFor({...x,relationMode:'separate'},company,true);
 assert.deepEqual(separate.fields,company.fields);assert.equal(separate.related,undefined);
 assert.equal(separate.sort,'legalName');
 const legacy=requestFor({id:'old',revision:'r',entity:'projects',filter:null,sort:'id',descending:false},undefined,true);
 assert.equal(Object.hasOwn(legacy,'fields'),false);
}
async function auditProjectionUi(source,assert){
 const h=auditQueryUi(source),host=h.open();
 h.byText(host,'Connect').onclick();await h.settle();h.schema();await h.settle();
 const run=async rows=>{
  h.byText(host,'Preview').onclick();await h.settle();assert.equal(h.pending.length,1);
  h.pending.shift().resolve({entity:'projects',page:1,items:rows,hasMore:false});
  await h.settle();
 };
 const row={id:'1',projectCode:null,projectName:'QA Hotel',propertyName:null,portfolioExportName:null,description:null,country:null,province:null,city:null,hotelStars:null,portfolioYear:null,executedSystems:[],relatedPersons:[{party:{id:'10'},roles:['Owner']}],relatedCompanies:[{party:{id:'2'},roles:['Employer']}]};
 await run([row]);assert.ok(h.output(host).childElementCount>0);
 await run([{...row,unrequested:'unexpected'}]);assert.equal(h.output(host).childElementCount,0);assert.match(h.status(host).textContent,/projection mismatch/);
 await run([{...row,relatedPersons:[{party:{id:'10',city:'unrequested'},roles:['Owner']}]}]);assert.equal(h.output(host).childElementCount,0);
 await run([{...row,relatedCompanies:[{party:{},roles:['Employer']}]}]);assert.equal(h.output(host).childElementCount,0);
 await run([row]);assert.ok(h.output(host).childElementCount>0);
}
function auditProjectionServerContract(source,assert){
 assert.match(source,/string\[\]\? Fields=null/);
 assert.match(source,/fields\.Distinct\(StringComparer\.Ordinal\)/);
 assert.match(source,/relation\["persons"\]=new\{filter=persons\.Filter\}/);
 assert.match(source,/relation\["companies"\]=new\{filter=companies\.Filter\}/);
 assert.match(source,/items\.EnumerateArray\(\)\.Select\(r=>ProjectPreviewRow\(r,spec\)\)/);
 assert.match(source,/\.ThenBy\(r=>r\.Id\)\.Select\(r=>\(object\)new\{party=PreviewRow\(r\.Party,spec\.Fields\)/);
 assert.match(source,/a\.GetInt64\(\)\.CompareTo\(b\.GetInt64\(\)\)/);
 assert.match(source,/StringComparer\.OrdinalIgnoreCase\.Compare/);
 assert.match(source,/s\.Json\("api\/v1\/portfolio\/query\/projects",HttpMethod\.Post,Body\(request,spec,page,size\),ct\)/);
 assert.match(source,/implementedSystems=OfficeDataContract\.Systems\(row\)/);
 assert.match(read('../OfficeDataContract.cs'),/Systems\(JsonElement row\)[\s\S]*?row\.TryGetProperty\("systemNames"/);
}
test('PB-AUD-05/06 request contains independent projections and related sort; full snapshot remains unprojected',()=>auditProjectionRequest(query,assert));
test('PB-AUD-05 rejects unrestricted or incomplete preview DTOs rather than silently accepting old server output',()=>auditProjectionUi(query,assert));
test('PB-AUD-05/06 server contract projects selected fields, orders before projection and preserves upstream v1 contract',()=>auditProjectionServerContract(read('../OfficeQuerySource.cs'),assert));
