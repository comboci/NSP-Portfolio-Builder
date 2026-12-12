'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'parts/scripts/nsp-resume-map.js'),'utf8');
const printSource=fs.readFileSync(path.join(__dirname,'parts/scripts/v82-print-preflight.js'),'utf8');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// Isolated DOM/transport doubles. The browser workflow separately uses real DOM,
// HTTP, rendering, cache, font readiness and measured browser performance.
function fixture(source,digest,mode='external'){
 const region=(id,fa,en)=>({id,fa,en,label:[40,30],paths:['M0 0 L80 0 L80 60 Z']});
 const maps={iran:{width:100,height:80,origin:{longitude:0,mercatorY:-50,scale:1},
  provinces:[region('IR-TEH','Tehran','Tehran')],cityEncoding:'tuple-v1',
  cities:[['1','Tehran','Tehran','IR-TEH',35,51,1000000,true,['Tehran']]]},
  world:{width:1000,height:500,provinces:[region('IR','Iran','Iran'),region('US','USA','USA')],cities:[]}};
 const bytes=Object.fromEntries(Object.entries(maps).map(([k,v])=>[k,new TextEncoder().encode(JSON.stringify(v)+'\n')]));
 const descriptors=Object.fromEntries(Object.entries(bytes).map(([k,b])=>[k,{external:true,kind:k,bytes:b.length,sha256:digest(b)}]));
 const reads=[],requests=[],nodes=[];let canvasCount=0,observe,damaged=false,gate=null;
 const host={isConnected:true,querySelectorAll:()=>nodes.filter(n=>n.isConnected)};
 function insert(markup){
  const encoded=markup.match(/data-nsp-map-pending="([^"]+)"/)?.[1];
  if(!encoded)throw Error('Missing pending map marker');
  const token=encoded.replace(/&(amp|quot|lt|gt|#39);/g,(_,v)=>({amp:'&',quot:'"',lt:'<',gt:'>','#39':"'"}[v]));
  const node={nodeType:1,isConnected:true,dataset:{},token,markup:null,
   matches:s=>s==='[data-nsp-map-pending]',querySelectorAll:()=>[],
   getAttribute:()=>token,append(){},
   replaceWith(fragment){if(!this.isConnected)throw Error('Detached node updated');this.markup=fragment.markup;this.isConnected=false;}};
  nodes.push(node);observe?.([{addedNodes:[node]}]);return node;
 }
 const document={body:{},addEventListener(){},
  getElementById(id){const kind=id.includes('iran')?'iran':'world';reads.push(kind);return {textContent:JSON.stringify(mode==='inline'?maps[kind]:descriptors[kind])};},
  createElement(type){
   if(type==='canvas'){canvasCount++;return {getContext:()=>null};}
   if(type==='template'){return {content:{},set innerHTML(value){this.content.markup=value;}};}
   if(type==='button')return {addEventListener(){}};
   throw Error('Unexpected element '+type);
  }};
 class Observer{constructor(cb){observe=cb;}observe(){}}
 const fetch=async(url,options)=>{
  const kind=Object.keys(descriptors).find(k=>url==='./editor-static-'+descriptors[k].sha256+'.json');
  if(!kind)throw Error('Unexpected map URL');
  if(options.credentials!=='same-origin'||options.redirect!=='error')throw Error('Unexpected transport');
  requests.push(kind);if(gate)await gate;
  const body=bytes[kind].slice();if(damaged)body[0]^=1;
  return {ok:true,headers:{get:()=> 'application/json; charset=utf-8'},arrayBuffer:async()=>body.buffer};
 };
 const win={NspSha256:{hex:async b=>digest(b)}};
 new Function('window','document','fetch','MutationObserver','TextDecoder','AbortController','setTimeout','clearTimeout',source)(win,document,fetch,Observer,TextDecoder,AbortController,setTimeout,clearTimeout);
 return {api:win.NspResumeMap,reads,requests,host,insert,canvases:()=>canvasCount,
  damage:v=>{damaged=v;},delay:p=>{gate=p;},descriptors};
}
const object=(type,options={})=>({type,w:400,h:300,mapOptions:options});
const scope={nspDataControls:[{id:'hotel',type:'hotelContext',sourceProfileId:'profile',
 snapshot:{schemaVersion:1,source:{provider:'NSPOffice',profileId:'profile'},loadedAt:'2026-01-01T00:00:00Z',
 records:[{recordId:'r1',hotelId:'h1',projectId:'p1',countryCode:'IR',cityGeonamesId:'1',
  provinceId:'IR-TEH',cityFa:'Tehran',cityEn:'Tehran',description:'DO NOT DUPLICATE THIS PRIVATE DESCRIPTION'}]}}]};
async function exercise(source,digest,assert){
 const f=fixture(source,digest);
 assert.deepEqual(f.reads,[]);assert.deepEqual(f.requests,[]);assert.equal(f.canvases(),0);
 f.api.clean({});f.api.snapshot(scope.nspDataControls[0].snapshot);
 assert.deepEqual(f.reads,[]);assert.equal(f.canvases(),0);
 const world=object('worldResume',{groupBy:'country'});
 const detached=f.api.render(world,{nspScope:null});
 assert.deepEqual(f.requests,[]);assert.match(detached,/data-nsp-map-pending/);
 const n1=f.insert(detached),n2=f.insert(detached);
 await f.api.hydrate(f.host);
 assert.deepEqual(f.requests,['world']);assert.equal(f.api.stats().iran.loaded,false);
 assert.equal(f.api.stats().world.loaded,true);assert.match(n1.markup,/<svg/);assert.equal(n1.markup,n2.markup);
 const inline=fixture(source,digest,'inline');
 assert.equal(n1.markup,inline.api.render(world,{nspScope:null}),'world rendering parity');
 assert.equal(f.api.render(world,{nspScope:null}),n1.markup);
 assert.deepEqual(f.requests,['world']);
 const iran=object('iranResume',{hotelContext:'hotel',showCityNames:true});
 const captured=f.api.render(iran,{editor:true,nspScope:scope});
 assert.ok(!captured.includes('DO NOT DUPLICATE'));assert.match(captured,/data-nsp-map-pending/);
 const n3=f.insert(captured);await f.api.hydrate(f.host);
 assert.deepEqual(f.requests,['world','iran']);
 assert.equal(n3.markup,inline.api.render(iran,{editor:true,nspScope:scope}),'Iran rendering parity');
 assert.equal(f.canvases(),1);
 const city=fixture(source,digest),worldCity=object('worldResume',{groupBy:'city',hotelContext:'hotel'});
 const cityNode=city.insert(city.api.render(worldCity,{nspScope:scope}));await city.api.hydrate(city.host);
 assert.deepEqual(city.requests.sort(),['iran','world']);
 assert.equal(cityNode.markup,inline.api.render(worldCity,{nspScope:scope}),'world city lookup parity');

 const stale=fixture(source,digest);let release;
 stale.delay(new Promise(resolve=>{release=resolve;}));
 const old=stale.insert(stale.api.render(world,{nspScope:null}));
 const wait=stale.api.hydrate(stale.host);
 old.isConnected=false;release();await wait;
 assert.equal(old.markup,null);assert.equal(stale.api.stats().world.loaded,true);

 const bad=fixture(source,digest);bad.damage(true);
 const damaged=bad.insert(bad.api.render(world,{nspScope:null}));
 await assert.rejects(()=>bad.api.hydrate(bad.host),/identity mismatch/);
 assert.equal(damaged.dataset.nspMapState,'error');assert.equal(bad.api.stats().world.loaded,false);
 bad.damage(false);await bad.api.hydrate(bad.host);
 assert.equal(damaged.markup,n1.markup);assert.deepEqual(bad.requests,['world','world']);
}
async function printGate(source,assert){
 const start=source.indexOf(' async function waitForPrintAssets('),end=source.indexOf(' V.waitForPrintAssets=waitForPrintAssets;',start);
 assert.ok(start>=0&&end>start);
 let pending=true,hydrated=false,fontAfter=false,fail=true;
 const root={querySelector:s=>s==='[data-nsp-map-pending]'&&pending?{}:null,querySelectorAll:()=>[]};
 const win={NspResumeMap:{hydrate:async()=>{if(fail)throw Error('map not ready');hydrated=true;pending=false;}}};
 const doc={fonts:{get ready(){fontAfter=hydrated;return Promise.resolve();}}};
 const wait=new Function('window','document','AbortController','setTimeout','clearTimeout',source.slice(start,end)+'\nreturn waitForPrintAssets;')(win,doc,AbortController,setTimeout,clearTimeout);
 await assert.rejects(()=>wait(root,100),/map not ready/);
 assert.equal(hydrated,false);fail=false;
 await wait(root,100);assert.equal(hydrated,true);assert.equal(fontAfter,true);
}
test('lazy map startup, per-kind single flight, frozen data, exact SVG parity, detach and retry',()=>exercise(source,digest,assert));
test('print readiness rejects missing map bytes and waits for fonts after map hydration',()=>printGate(printSource,assert));
