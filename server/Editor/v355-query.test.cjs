'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const query=read('parts/scripts/v355-data-query.js'),hotel=read('hotel-context.js'),tray=read('parts/scripts/nsp-tray.js');
test('V355 query and hotel modules parse and the authoring copy matches',()=>{
 for(const source of [query,hotel,tray])assert.doesNotThrow(()=>new Function(source));
 assert.equal(read('parts/scripts/nsp-hotel-context-ui.js'),'\n'+hotel);
});
test('query profile round trip uses the existing portfolio transaction and export',()=>{
 assert.match(query,/N\.change\(p,'nspDataProfiles'/);
 assert.match(query,/validateProfiles/);
 assert.match(read('parts/scripts/app-bootstrap.js'),/portfolio\.nspDataProfiles=v13Copy\(source\.nspDataProfiles\)/);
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
 assert.match(query,/name:'Profile '\+i/);
 assert.match(query,/aria-label':'Saved Queries'/);
 assert.match(query,/btn\('Edit',\(\)=>editQuery\(q\.id\)\)/);
});
