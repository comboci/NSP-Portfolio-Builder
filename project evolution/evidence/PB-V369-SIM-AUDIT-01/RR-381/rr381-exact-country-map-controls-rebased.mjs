import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const [repo,current,baselineFile]=process.argv.slice(2);
const deployed='server/Editor/parts/scripts/nsp-resume-map.js', canonical='graphics-core/resume-map.js';
const get=k=>fs.readFileSync(path.join(repo,'docs/map-sources',k==='iran'?'iran-provinces.vector.json':'world-countries.vector.json'),'utf8');
const doc={addEventListener(){},getElementById(id){return {textContent:get(id.includes('-iran-')?'iran':'world')};},createElement(){return {getContext:()=>null};}};
function load(f){const x=vm.createContext({window:{},document:doc});vm.runInContext(fs.readFileSync(f,'utf8'),x);return x.window.NspResumeMap;}
const base=load(baselineFile||path.join(repo,deployed));const variants=[['deployed',load(path.join(current,deployed))],['canonical',load(path.join(current,canonical))]];
const shape={type:'iranResume',w:520,h:436};
const t={countryCode:'IR',provinceId:'IR-TEHRAN',cityGeonamesId:'112931',cityFa:'تهران',cityEn:'Tehran'};
const m={countryCode:'IR',provinceId:'IR-30',cityGeonamesId:'124665',cityFa:'مشهد',cityEn:'Mashhad'};
const rec=(id,hotel,proj,loc)=>({recordId:id,hotelId:hotel,projectId:proj,...loc});
const fixture=[rec('1','unique-t','p1',t),rec('2','unique-t','p2',t),rec('3','unique-m','p3',m),rec('4','unique-m','p3',m),rec('5','non-iran','p5',{countryCode:'DE',cityEn:'Berlin',latitude:52.52,longitude:13.405}),rec('6','unknown','p6',{})];
const link=(records=fixture)=>({status:'Loaded',loadedAt:'2026-12-15T00:00:00.000Z',records});
const local=(x,groupBy,countMode='hotels',records=fixture)=>x.groupedRecords(x.clean({groupBy,countMode}),null,undefined,link(records));
const simplify=d=>JSON.parse(JSON.stringify({skipped:d.skipped,groups:d.groups.map(g=>({id:g.id,count:g.count,provinceId:g.provinceId,countryId:g.countryId}))}));
const scope={nspDataControls:[{id:'rr381-control',type:'hotelContext',sourceProfileId:'static-profile',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',profileId:'static-profile'},loadedAt:'2026-12-15T00:00:00.000Z',records:fixture}}]};
const render=(a,o,groupBy,extra={},edit=false)=>a.render({...o,mapOptions:{hotelContext:'rr381-control',showProvinceNames:false,clusterMarkers:false,groupBy,labelLanguage:'en',...extra}},{nspScope:scope,editor:edit});
test('exact former module still offers country but silently produces no national aggregate',()=>{
 assert.equal(base.clean({groupBy:'country'}).groupBy,'country');
 assert.deepEqual(simplify(local(base,'country')),{skipped:6,groups:[]});
 assert.equal(local(base,'province').groups.length,2);
});
for(const [k,a] of variants){
 test(k+' national Hotel count is identity-deduped and stable across input ordering',()=>{
  const r=local(a,'country');assert.deepEqual(simplify(r),{skipped:2,groups:[{id:'IR',count:2,countryId:'IR'}]});
  assert.deepEqual(simplify(local(a,'country','hotels',fixture.slice().reverse())),simplify(r));
  const geom=JSON.parse(get('iran'));assert.deepEqual(Array.from(r.groups[0].point),[geom.width/2,geom.height/2]);assert.equal(r.groups[0].fa,'ایران');assert.equal(r.groups[0].en,'Iran');
 });
 test(k+' national Projects count is distinct across duplicates independently of Hotels',()=>{
  assert.deepEqual(simplify(local(a,'country','projects')),{skipped:2,groups:[{id:'IR',count:3,countryId:'IR'}]});
 });
 test(k+' missing province with explicit IR is countable; missing country must be provably Iranian',()=>{
  const examples=[rec('1','a','a',{countryCode:'IR'}),rec('2','b','b',{provinceId:'IR-TEHRAN'}),rec('3','c','c',{countryCode:'DE',provinceId:'IR-TEHRAN'}),rec('4','d','d',{cityEn:'Unknown'}),rec('5',null,'e',{countryCode:'IR'})];
  assert.deepEqual(simplify(local(a,'country','hotels',examples)),{skipped:3,groups:[{id:'IR',count:2,countryId:'IR'}]});
  assert.deepEqual(simplify(local(a,'country','projects',examples)),{skipped:2,groups:[{id:'IR',count:3,countryId:'IR'}]});
 });
 test(k+' City and Province outputs preserve exact former counts, foreign exclusions and identifiers',()=>{
  for(const group of ['city','province'])for(const count of ['hotels','projects'])assert.deepEqual(simplify(local(a,group,count)),simplify(local(base,group,count)));
 });
 test(k+' national country rendering remains a national silhouette and status is not printed',()=>{
  const e=render(a,shape,'country',{showEmptyRegions:false},true),p=render(a,shape,'country',{showEmptyRegions:false});
  assert.equal([...p.matchAll(/data-province-id=/g)].length,31);assert.equal([...p.matchAll(/<g transform="translate\([^)]*\)" opacity=/g)].length,1);assert.match(e,/<title>Iran: 2<\/title>/);
  assert.match(e,/Loaded · Unmapped: 2/);assert.doesNotMatch(p,/Unmapped:|class="no-print"/);
 });
 test(k+' all three World modes exactly match rendered reference, including Germany',()=>{
  for(const g of ['province','country','city']){
   const o={...shape,type:'worldResume'};assert.equal(render(a,o,g,{},true),render(base,o,g,{},true));
  }
  assert.match(render(a,{...shape,type:'worldResume'},'country',{},true),/<title>Germany: 1<\/title>/);
 });
}
