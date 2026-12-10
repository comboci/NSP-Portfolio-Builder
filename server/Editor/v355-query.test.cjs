'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const query=read('parts/scripts/v355-data-query.js'),hotel=read('hotel-context.js'),tray=read('parts/scripts/nsp-tray.js');
test('V355 query and hotel modules parse and the authoring copy matches',()=>{
 for(const source of [query,hotel,tray])assert.doesNotThrow(()=>new Function(source));
 assert.equal(read('parts/scripts/nsp-hotel-context-ui.js'),'\n'+hotel);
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
 assert.match(query,/btn\('Connect'/);
 assert.match(query,/return 'Profile '\+i/);
 assert.match(query,/aria-label':'Saved Queries'/);
 assert.match(query,/btn\('Edit',\(\)=>editQuery\(q\.id\)\)/);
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
 assert.deepEqual(logic.requestFor(x,p,true).related,{logic:'and',includeRows:true,persons:{filter:person.filter}});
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
 assert.match(tray,/data-nsp-page-number-visibility/);
});

test('V357 locked page snapshots exclude derived portfolio-number tokens and visibility control follows storage state',()=>{
 assert.match(read('parts/scripts/page-renderer.js'),/ignoreSnapshot:true,nspScope:null/);
 assert.match(read('parts/scripts/editor-engine.js'),/node.disabled=!numberVisibility\|\|numberVisibility.disabled/);
});
