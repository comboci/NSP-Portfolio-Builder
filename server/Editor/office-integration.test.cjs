'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const query=fs.readFileSync(path.join(__dirname,'parts/scripts/v355-data-query.js'),'utf8');
const hotel=fs.readFileSync(path.join(__dirname,'hotel-context.js'),'utf8');
function section(source,a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start+a.length);
 assert.ok(start>=0&&end>start,'missing test boundary '+a);
 return source.slice(start,end);
}
function transportFixture(fetcher){
 const timers=new Map();let seq=0;
 const set=(fn,ms)=>{timers.set(++seq,{fn,ms});return seq;};
 const clear=id=>timers.delete(id);
 const api=new Function('fetch','AbortController','setTimeout','clearTimeout',
  section(query,' async function officeResource(',' function schemaValid(')+'\nreturn {officeResource,api};')(fetcher,AbortController,set,clear);
 return {api,timers,expire:()=>[...timers.values()].forEach(t=>t.fn())};
}
const settle=async()=>{for(let i=0;i<64;i++)await Promise.resolve();};
test('Office request deadline covers body, aborts transport and ignores late completion',async()=>{
 let finish,signal;
 const f=transportFixture(async(_url,options)=>{
  signal=options.signal;return {ok:true,json:()=>new Promise(resolve=>{finish=resolve;})};
 });
 const pending=f.api.api('office-query/snapshot','POST',{connectionId:'a'.repeat(64)});
 const rejected=assert.rejects(pending,/cancelled or timed out/);
 await settle();assert.ok(finish);assert.equal(signal.aborted,false);
 assert.equal([...f.timers.values()][0].ms,105000);
 f.expire();await rejected;assert.equal(signal.aborted,true);assert.equal(f.timers.size,0);
 finish({late:true});await settle();
});
test('explicit cancellation, bounded status/configuration requests and exact transport headers',async()=>{
 const calls=[];let finish;
 const f=transportFixture((url,options)=>{
  calls.push({url,options});
  return new Promise(resolve=>{finish=resolve;});
 });
 const external=new AbortController();
 const pending=f.api.api('office-query/preview','POST',{q:1},external.signal);
 const rejected=assert.rejects(pending,/cancelled or timed out/);
 await settle();external.abort();await rejected;
 assert.equal(calls[0].options.signal.aborted,true);
 assert.equal(calls[0].options.headers['X-NSP-Write'],'1');
 assert.equal(calls[0].options.mode,'same-origin');assert.equal(calls[0].options.redirect,'error');
 assert.equal(calls[0].options.credentials,'same-origin');assert.equal(calls[0].options.cache,'no-store');
 finish({ok:true,json:async()=>({ignored:true})});
 const status=f.api.api('office-connection');await settle();
 assert.equal([...f.timers.values()][0].ms,20000);
 finish({ok:true,json:async()=>({configured:false})});assert.deepEqual(await status,{configured:false});
 const config=f.api.api('office-connection','PUT',{expectedConnectionId:'a'.repeat(64)});
 await settle();assert.equal([...f.timers.values()][0].ms,130000);
 finish({ok:false,status:409,json:async()=>({error:'OFFICE_SOURCE_CHANGED',message:'source changed'})});
 await assert.rejects(config,e=>e.status===409&&e.code==='OFFICE_SOURCE_CHANGED');
 assert.equal(f.timers.size,0);
 const pre=new AbortController();pre.abort();const count=calls.length;
 await assert.rejects(()=>f.api.api('office-connection','GET',undefined,pre.signal),/cancelled or timed out/);
 assert.equal(calls.length,count);assert.equal(f.timers.size,0);
});
function hotelFixture(){
 const A='a'.repeat(64),B='b'.repeat(64);
 const p={id:'portfolio',pages:[],nspDataControls:[{id:'hotel',type:'hotelContext',sourceKind:'query',sourceProfileId:'query',dataMode:'static',
  snapshot:{source:{provider:'NSPOffice',kind:'query',profileId:'query',revision:'r1',connectionId:A},records:[{recordId:'1',projectId:'1',hotelImages:{large:{assetId:'old'}}}]}}]};
 let owner={activeWorkspaceId:'workspace',portfolios:[p]},current=null,actual=A,revision='r1',commits=0;
 const pending=[],V={editor:{nspRefresh(){}},persistWorkspaceMutation:async()=>true};
 const N=V.nsp={
  collections:x=>x.nspDataControls,storeBy:id=>owner.portfolios.find(x=>x.id===id),pfc:()=>owner.portfolios[0],
  dataProfile:()=>({id:'query',revision,entity:'projects'}),sourceKind:c=>c.sourceKind,dataMode:c=>c.dataMode,
  officeConnectionId:()=>current,idOk:id=>typeof id==='string'&&id.length>0,patch(){},
  checkOfficeConnection:async()=>{if(current!==actual){current=actual;N.officeConnectionChanged();}return current;},
  queryRequest:x=>({profileId:x.id,revision:x.revision,entity:x.entity}),
  officeResource:(url,_options,_reader,signal)=>new Promise(resolve=>pending.push({url,signal,resolve})),
  officeApi:(_path,_method,body,signal)=>new Promise(resolve=>pending.push({body,signal,resolve})),
  change:async(x,_field,mutate)=>{const copy=JSON.parse(JSON.stringify(x.nspDataControls));if(mutate(copy)===false)return false;x.nspDataControls=copy;commits++;return true;}
 };
 const ui=new Function('V','state','window','AbortController','tab',
  section(hotel," 'use strict';"," function mount(")+'\n'+section(hotel,' N.officeConnectionChanged=()=>{',' N.mountHotelContext=')+
  '\nreturn {loadProfiles,profiles,refresh,jobFor,discardOtherJobs,sameSnapshotSource};')(
   V,owner,{NspResumeMap:{snapshot:x=>x}},AbortController,'visual');
 const observe=id=>{actual=current=id;N.officeConnectionChanged();};
 const snapshot=(id=A,rev='r1',project='1')=>({source:{provider:'NSPOffice',kind:'query',profileId:'query',revision:rev,connectionId:id},records:[{recordId:'1',projectId:project}]});
 return {A,B,p,owner,ui,N,pending,observe,snapshot,commits:()=>commits,revision:r=>{revision=r;}};
}
test('first legacy profile discovery survives initial identity adoption; stale profile cache is discarded',async()=>{
 const f=hotelFixture();
 f.ui.loadProfiles();await settle();
 assert.equal(f.pending.length,1);const first=f.pending.shift();
 assert.match(first.url,/connectionId=a{64}$/);assert.equal(first.signal.aborted,false);
 first.resolve([{id:'1',name:'first'}]);await settle();
 assert.equal(f.ui.profiles.source,f.A);assert.deepEqual(f.ui.profiles.items,[{id:'1',name:'first'}]);
 f.observe(f.B);assert.equal(f.ui.profiles.items,null);
 f.ui.loadProfiles(true);await settle();const old=f.pending.shift();
 assert.match(old.url,/connectionId=b{64}$/);
 f.observe(f.A);assert.equal(old.signal.aborted,true);
 old.resolve([{id:'2',name:'old source'}]);await settle();
 assert.equal(f.ui.profiles.items,null);assert.equal(f.ui.profiles.source,null);
});
test('snapshot refresh is source-pinned, cancellable and cannot overwrite a newer local snapshot',async()=>{
 const f=hotelFixture();const saved=JSON.stringify(f.p.nspDataControls[0].snapshot);
 const job=f.ui.refresh(f.p,'hotel');await settle();const request=f.pending.shift();
 assert.equal(request.body.connectionId,f.A);
 f.observe(f.B);assert.equal(request.signal.aborted,true);
 request.resolve(f.snapshot());assert.equal(await job,false);
 assert.equal(f.commits(),0);assert.equal(JSON.stringify(f.p.nspDataControls[0].snapshot),saved);
 f.observe(f.A);
 const next=f.ui.refresh(f.p,'hotel');await settle();const r=f.pending.shift();
 f.p.nspDataControls[0].snapshot={...f.snapshot(),records:[{recordId:'2',projectId:'2'}]};
 const newer=JSON.stringify(f.p.nspDataControls[0].snapshot);
 r.resolve(f.snapshot());assert.equal(await next,false);
 assert.equal(JSON.stringify(f.p.nspDataControls[0].snapshot),newer);assert.equal(f.commits(),0);
});
test('image cache reuse requires exact source, query revision and project ownership',async()=>{
 const f=hotelFixture();
 const first=f.ui.refresh(f.p,'hotel');await settle();f.pending.shift().resolve(f.snapshot());assert.equal(await first,true);
 assert.equal(f.p.nspDataControls[0].snapshot.records[0].hotelImages.large.assetId,'old');
 f.revision('r2');
 const changed=f.ui.refresh(f.p,'hotel');await settle();f.pending.shift().resolve(f.snapshot(f.A,'r2'));assert.equal(await changed,true);
 assert.equal(f.p.nspDataControls[0].snapshot.records[0].hotelImages,undefined);
 f.p.nspDataControls[0].snapshot.records[0].hotelImages={large:{assetId:'old-2'}};
 const different=f.ui.refresh(f.p,'hotel');await settle();f.pending.shift().resolve(f.snapshot(f.A,'r2','different'));assert.equal(await different,true);
 assert.equal(f.p.nspDataControls[0].snapshot.records[0].hotelImages,undefined);
});
test('replacement portfolio with identical IDs does not inherit old jobs or allow late commits',async()=>{
 const f=hotelFixture();const old=f.ui.refresh(f.p,'hotel');await settle();const r=f.pending.shift();
 const replacement=JSON.parse(JSON.stringify(f.p));f.owner.portfolios=[replacement];f.ui.discardOtherJobs(replacement);
 assert.equal(r.signal.aborted,true);assert.equal(f.ui.jobFor(replacement,'hotel'),null);
 const next=f.ui.refresh(replacement,'hotel');await settle();const nr=f.pending.shift();
 r.resolve(f.snapshot());assert.equal(await old,false);
 nr.resolve(f.snapshot());assert.equal(await next,true);assert.equal(f.commits(),1);
});
