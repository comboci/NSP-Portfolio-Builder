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
