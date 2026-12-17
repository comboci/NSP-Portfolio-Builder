
/* Hotel Context UI: data lives in the portfolio, the source credentials stay on the server. */
(function(V){
 'use strict';
 const N=V.nsp,jobs=new Map(),profiles={items:null,pending:null,error:'',source:null};
 function jobFor(p,id){const job=jobs.get(key(p,id));return job?.owner===state&&job.portfolio===p?job:null;}
 function newJob(p,id,signature,kind){
  const k=key(p,id),prior=jobs.get(k);
  if(prior?.state==='Loading')prior.controller.abort();
  const job={state:'Loading',error:'',progress:'',signature,kind,owner:state,portfolio:p,expectedSource:null,controller:new AbortController()};
  jobs.set(k,job);return job;
 }
 function discardOtherJobs(p){
  for(const [k,job] of jobs)if(job.owner!==state||job.portfolio!==p){job.controller.abort();jobs.delete(k);}
 }
 const key=(p,id)=>JSON.stringify([state.activeWorkspaceId,p.id,id]);
 const sourceKind=c=>N.sourceKind?.(c)||'legacy',mode=c=>N.dataMode?.(c)||'static';
 const profileOf=(p,c)=>sourceKind(c)==='query'?N.dataProfile?.(p,c.sourceProfileId):null;
 const profileSignature=(p,c)=>JSON.stringify([sourceKind(c),c?.sourceProfileId||'',profileOf(p,c)?.revision||'',mode(c)]);
 const signature=(p,c)=>JSON.stringify([profileSignature(p,c),N.officeConnectionId?.()||'']);
 const sourceIdOk=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
 const sameSnapshotSource=(prior,next)=>!!prior?.source&&sourceIdOk(next?.source?.connectionId)&&
  prior.source.connectionId===next.source.connectionId&&prior.source.profileId===next.source.profileId&&
  (prior.source.kind||'legacy')===(next.source.kind||'legacy')&&
  ((next.source.kind||'legacy')!=='query'||prior.source.revision===next.source.revision);
 const currentSnapshot=(p,c)=>N.currentSnapshot?N.currentSnapshot(p,c):!!c?.snapshot&&c.snapshot.source.profileId===c.sourceProfileId;
 const usable=()=>!V.uiBusy&&!V.saveBlocked&&!V.saveError&&!V.persistencePending&&!V.diskOperationActive&&!V.printPending&&!V.printCheckPending&&typeof V.persistWorkspaceMutation==='function';
 const refreshStamp=new WeakMap();let activePortfolio=null,liveTimer=null,liveOwner=null;
 const get=(url,signal)=>N.officeResource(url,{},'json',signal);
 function assertJob(job){if(job.controller.signal.aborted)throw Error('Office request cancelled; previous data retained.');}
 // Bound local image reading/decoding as well as network transfer.
 function localImage(blob,signal){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader(),image=new Image();let done=false,timer;
   function finish(error,value){
    if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);
    reader.onload=reader.onerror=reader.onabort=null;image.onload=image.onerror=null;
    if(error){if(reader.readyState===1)reader.abort();image.src='';reject(error);}else resolve(value);
   }
   function cancel(){finish(Error('Image decoding cancelled or timed out.'));}
   reader.onerror=()=>finish(Error('Image reading failed.'));
   reader.onabort=cancel;
   reader.onload=()=>{
    if(done)return;const src=String(reader.result);
    image.onload=()=>finish(null,{src,image});
    image.onerror=()=>finish(Error('Image decoding failed.'));
    image.src=src;
   };
   if(signal.aborted){cancel();return;}
   signal.addEventListener('abort',cancel,{once:true});timer=setTimeout(cancel,20000);
   try{reader.readAsDataURL(blob);}catch(error){finish(error);}
  });
 }
 async function refresh(p,id,{automatic=false}={}){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!c||!c.sourceProfileId)return false;
  if(automatic&&(!usable()||mode(c)!=='live'||p!==N.pfc()))return false;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,source=sourceKind(c),binding=profileSignature(p,c),k=key(p,id);
  let sig=signature(p,c);
  const originalSnapshot=JSON.stringify(c.snapshot??null);
  const definition=profileOf(p,c);
  if(source==='query'&&(!definition||definition.entity!=='projects'))return false;
  if(jobFor(p,id)?.state==='Loading')return false;
  const viewport=automatic?null:V.v397BeginHotelRefreshView?.(id);
  const job=newJob(p,id,sig,'snapshot');N.patch();
  if(p===N.pfc())V.editor.nspRefresh?.(p.pages.map(pg=>pg.id),{activeOnly:true});
  try{
   const expected=await N.checkOfficeConnection();assertJob(job);job.expectedSource=expected;
   const selected=N.collections(p).find(x=>x.id===id);
   if(state!==owner||state.activeWorkspaceId!==workspace||N.storeBy(p.id)!==p||jobs.get(k)!==job||!selected||profileSignature(p,selected)!==binding)return false;
   sig=signature(p,selected);job.signature=sig;
   if(automatic)refreshStamp.get(p)?.set(id,sig);
   const payload=source==='query'
    ?await N.officeApi('office-query/snapshot','POST',{...N.queryRequest(definition),connectionId:expected},job.controller.signal)
    :await get('./api/v1/hotel-context/snapshot?profileId='+encodeURIComponent(profile)+'&connectionId='+encodeURIComponent(expected),job.controller.signal);
   assertJob(job);
   const next=window.NspResumeMap.snapshot(payload);
   if(!next||next.source.profileId!==profile||(next.source.kind||'legacy')!==source||next.source.connectionId!==expected||
      source==='query'&&next.source.revision!==definition.revision)
    throw Error('The Office response does not match the selected profile.');
   if(await N.checkOfficeConnection()!==expected)throw Error('Office connection changed; previous snapshot retained.');
   assertJob(job);
   if(state!==owner||state.activeWorkspaceId!==workspace||N.storeBy(p.id)!==p||jobs.get(k)!==job)return false;
   const live=N.collections(p).find(x=>x.id===id);if(!live||signature(p,live)!==sig||JSON.stringify(live.snapshot??null)!==originalSnapshot)return false;
   if(!usable())throw Error('Another save is in progress; the previous snapshot has been retained. Refresh again.');
   const ok=await N.change(p,'nspDataControls',rows=>{
    const target=rows.find(x=>x.id===id&&x.type==='hotelContext');if(job.controller.signal.aborted||!target||signature(p,target)!==sig||JSON.stringify(target.snapshot??null)!==originalSnapshot)return false;
    // Preserve existing local image references only within the same source identity.
    if(sameSnapshotSource(target.snapshot,next)){
     const prior=new Map(target.snapshot.records.map(r=>[r.recordId,r]));
     for(const r of next.records){
      const old=prior.get(r.recordId);
      if(r.hotelImages==null&&old?.hotelImages&&old.projectId===r.projectId){r.hotelImages=old.hotelImages;r.imagesLoadedAt=old.imagesLoadedAt;}
     }
    }
    target.snapshot=next;
   });
   if(!ok)throw Error('New snapshot was not saved; the previous snapshot has been retained.');
   job.state='Loaded';return true;
  }catch(error){job.state='Failed';job.error=String(error.message||error);return false;}
  finally{
   if(job.state==='Loading'){job.state='Failed';job.error='The selected profile or portfolio changed; previous data retained.';}
   const current=jobs.get(k)===job&&state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p;
   V.v397CompleteHotelRefreshView?.(viewport,current&&job.state==='Loaded');
   if(current){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}
  }
 }
 // Live is refreshed when entering a portfolio, changing its source/mode or
 // changing the saved query revision. Ordinary rendering never fetches data.
 // Static is never automatically refreshed. A failed attempt is not a retry loop.
 function scheduleLive(p){
  if(liveOwner!==state||activePortfolio!==p){
   liveOwner=state;activePortfolio=p;discardOtherJobs(p);if(p)refreshStamp.set(p,new Map());
   if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}
   if(p&&N.checkOfficeConnection)void N.checkOfficeConnection().catch(()=>{});
  }
  if(!p||liveTimer!==null)return;
  const seen=refreshStamp.get(p)||new Map();refreshStamp.set(p,seen);
  const wanted=()=>N.collections(p).filter(c=>c.type==='hotelContext'&&c.sourceProfileId&&mode(c)==='live'&&seen.get(c.id)!==signature(p,c));
  if(!wanted().length)return;
  const owner=state;
  liveTimer=setTimeout(async()=>{
   liveTimer=null;
   if(state!==owner||p!==N.pfc()||tab!=='visual')return;
   if(!usable())return; // next ordinary render or explicit Refresh can retry
   for(const c of wanted()){
    if(state!==owner||p!==N.pfc()||!usable())break;
    if(jobFor(p,c.id)?.state==='Loading')continue;
    seen.set(c.id,signature(p,c));await refresh(p,c.id,{automatic:true});
   }
  },0);
 }
 async function loadImages(p,id){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!currentSnapshot(p,c))return;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,source=sourceKind(c),sig=signature(p,c),k=key(p,id);if(jobFor(p,id)?.state==='Loading')return;
  const job=newJob(p,id,sig,'images');job.expectedSource=c.snapshot.source.connectionId;
  let expected=JSON.stringify(c.snapshot),done=0,failed=0;
  const scope=()=>state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p&&jobs.get(k)===job&&N.collections(p).some(x=>x.id===id&&signature(p,x)===sig&&JSON.stringify(x.snapshot)===expected);
  const guard=()=>{if(!scope()||job.controller.signal.aborted)throw Error('بارگذاری تصاویر متوقف شد.');};
  const projects=[...new Set(c.snapshot.records.map(r=>r.projectId).filter(x=>/^\d+$/.test(x||'')))];
  N.patch();
  try{
   if(await N.checkOfficeConnection()!==c.snapshot.source.connectionId)throw Error('Office connection changed; refresh the snapshot first.');
   guard();
   for(const projectId of projects){
    guard();job.progress=(done+failed)+' / '+projects.length;N.patch();
    try{
     const query=source==='query'?'projectId='+encodeURIComponent(projectId)+'&connectionId='+encodeURIComponent(c.snapshot.source.connectionId||''):'profileId='+encodeURIComponent(profile)+'&projectId='+encodeURIComponent(projectId)+'&connectionId='+encodeURIComponent(c.snapshot.source.connectionId||'');
     const listPath=source==='query'?'./api/v1/office-query/project-images?':'./api/v1/hotel-context/images?';
     const imagePath=source==='query'?'./api/v1/office-query/project-image?':'./api/v1/hotel-context/image?';
     const items=await get(listPath+query,job.controller.signal);guard();
     if(!Array.isArray(items)||items.length>4||new Set(items.map(item=>item?.role)).size!==items.length)throw Error('ساختار تصاویر معتبر نیست.');const roles=[],imageCandidates=[];
     for(const item of items){
      if(!item||!['large','small','square','rectangle'].includes(item.role)||typeof item.fileId!=='string'||!/^[1-9]\d{0,18}$/.test(item.fileId)||
         !['image/png','image/jpeg','image/webp'].includes(item.contentType)||!Number.isSafeInteger(item.sizeBytes)||item.sizeBytes<1||item.sizeBytes>10*1024*1024||
         !Number.isSafeInteger(item.width)||!Number.isSafeInteger(item.height)||item.width<1||item.height<1||item.width>12000||item.height>12000||item.width*item.height>24000000)
       throw Error('مرجع تصویر معتبر نیست.');
      const blob=await N.officeResource(imagePath+query+'&fileId='+encodeURIComponent(item.fileId),{},'blob',job.controller.signal);guard();
      if(blob.size!==item.sizeBytes||blob.type!==item.contentType)throw Error('نوع یا حجم تصویر معتبر نیست.');
      const {src,image}=await localImage(blob,job.controller.signal);guard();
      if(image.naturalWidth!==item.width||image.naturalHeight!==item.height||image.naturalWidth*image.naturalHeight>24000000)throw Error('ابعاد تصویر با منبع تطبیق ندارد.');
      imageCandidates.push(V.media.decodedCandidate(new File([blob],item.name||item.fileId,{type:blob.type}),src,image));guard();
      roles.push(item);
     }
     if(await N.checkOfficeConnection()!==c.snapshot.source.connectionId)throw Error('Office connection changed; refresh the snapshot first.');
     guard();const now=new Date().toISOString();
     const saved=await N.change(p,'nspDataControls',(rows,ids)=>{
      const target=rows.find(x=>x.id===id&&x.type==='hotelContext');
      if(job.controller.signal.aborted||!target||signature(p,target)!==sig||JSON.stringify(target.snapshot)!==expected||ids.length!==roles.length)return false;
      const images=Object.fromEntries(roles.map((item,i)=>[item.role,{assetId:ids[i],sourceFileId:item.fileId,sourceProjectId:projectId,sourceProfileId:profile}]));
      for(const r of target.snapshot.records)if(r.projectId===projectId){r.hotelImages=images;r.imagesLoadedAt=now;}
     },{skipPagination:true,imageCandidates});
     if(!saved)throw Error('ثبت Snapshot تصویر انجام نشد.');expected=JSON.stringify(N.collections(p).find(x=>x.id===id).snapshot);done++;
    }catch(error){if(!scope()||job.controller.signal.aborted)throw error;failed++;job.error=String(error.message||error);}
   }
   job.state=failed?(done?'ImagesPartial':'ImagesFailed'):'Loaded';job.progress=done+' / '+projects.length+(failed?' · Failed: '+failed:'');
  }catch(error){
   job.state=job.controller.signal.aborted?'ImagesCancelled':done?'ImagesPartial':'ImagesFailed';
   job.progress=done+' / '+projects.length+(failed?' · Failed: '+failed:'');
   job.error=job.controller.signal.aborted?'بارگذاری لغو شد؛ تغییرات ثبت‌شدهٔ قبلی باقی می‌مانند.':String(error.message||error);
  }
  finally{if(jobs.get(k)===job&&state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}}
 }
 function loadProfiles(force=false){
  if(profiles.pending||!force&&(profiles.items!==null||profiles.error)||!N.checkOfficeConnection)return;
  const job={controller:new AbortController(),expected:null};profiles.pending=job;
  void (async()=>{
   try{
    const expected=await N.checkOfficeConnection();
    if(profiles.pending!==job||job.controller.signal.aborted)return;
    job.expected=expected;
    const items=await get('./api/v1/hotel-context/profiles?connectionId='+encodeURIComponent(expected),job.controller.signal);
    if(await N.checkOfficeConnection()!==expected||profiles.pending!==job||job.controller.signal.aborted)return;
    if(!Array.isArray(items)||items.length>1000||new Set(items.map(x=>x?.id)).size!==items.length||
       items.some(x=>!x||!N.idOk(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>300))throw Error('فهرست پروفایل معتبر نیست.');
    profiles.items=items;profiles.source=expected;profiles.error='';
   }catch(error){if(profiles.pending===job)profiles.error=String(error.message||error);}
   finally{if(profiles.pending===job){profiles.pending=null;N.patch();}}
  })();
 }
 function mountRecordGaps(host,saved){
  if(!saved?.records.length)return;
  // Snapshot diagnostics only. Null is unknown, while a stored zero or defined empty
  // list remains meaningful. Availability refers to the saved snapshot, not Office.
  const {make,btn}=N,assets=new Set(N.assetList().map(x=>x.id));
  const present=(...values)=>values.some(x=>typeof x==='string'&&x.trim().length>0);
  const incomplete=saved.records.map(record=>{
   const fields=[];
   if(!present(record.hotelNameFa,record.hotelName,record.hotelNameEn,record.projectName))fields.push('Hotel name');
   if(record.stars==null)fields.push('Stars');
   if(record.projectYear==null)fields.push('Year');
   if(!present(record.cityFa,record.cityEn))fields.push('City');
   if(!present(record.provinceFa,record.provinceEn))fields.push('Province');
   if(!present(record.countryFa,record.countryEn,record.country,record.countryCode))fields.push('Country');
   if(record.latitude==null||record.longitude==null)fields.push('Coordinates');
   if(!present(record.description,record.resumeText))fields.push('Description');
   if(record.implementedSystems==null)fields.push('Implemented systems');
   if(!Object.values(record.hotelImages||{}).some(image=>assets.has(image.assetId)))fields.push('Photo not available in snapshot');
   return {record,fields};
  }).filter(x=>x.fields.length);
  if(!incomplete.length)return;
  const details=make('details',{'data-nsp-record-gaps':'',class:'muted'});
  details.append(make('summary',{text:'Records with missing fields: '+incomplete.length+' / '+saved.records.length}));
  const list=make('ul',{'aria-label':'Snapshot record field gaps'});
  details.append(list);
  const size=20;let shown=0;
  const more=btn('Show more records',appendBatch);
  function appendBatch(){
   for(const {record,fields} of incomplete.slice(shown,shown+size)){
    const id=record.recordId,project=record.projectId&&record.projectId!==id?' (project '+record.projectId+')':'';
    list.append(make('li',{'data-record-id':id,text:'Record '+id+project+' — '+fields.join(', ')}));
   }
   shown=Math.min(incomplete.length,shown+size);
   if(shown===incomplete.length)more.remove();
  }
  details.append(more);
  details.addEventListener('toggle',()=>{if(details.open&&!shown)appendBatch();});
  host.append(details);
 }
 function mount(host,p,c){
  const {make,btn,field,selector}=N,last=jobFor(p,c.id),job=last?.signature===signature(p,c)?last:null,saved=c.snapshot,source=sourceKind(c);
  const busy=job?.state==='Loading';
  function update(patch){
   if(busy)return;void N.change(p,'nspDataControls',rows=>{
    const target=rows.find(x=>x.id===c.id);if(!target)return false;
    Object.assign(target,patch);return true;
   });
  }
  const sourcePick=selector([['query','Saved Query'],['legacy','Legacy Resume Profile']],source,value=>update({sourceKind:value,sourceProfileId:'',sourceProfileName:''}),{'data-nsp-data-source':''});
  sourcePick.disabled=busy;field(host,'Source',sourcePick);
  const choices=[['','— Select Source —'],...(source==='query'?(N.dataProfiles?.(p)||[]).filter(x=>x.entity==='projects'):(profiles.source===N.officeConnectionId?.()?profiles.items||[]:[])).map(x=>[x.id,x.name])];
  if(c.sourceProfileId&&!choices.some(x=>x[0]===c.sourceProfileId))choices.push([c.sourceProfileId,c.sourceProfileName||c.sourceProfileId]);
  const pick=selector(choices,c.sourceProfileId||'',value=>update({sourceProfileId:value,sourceProfileName:choices.find(x=>x[0]===value)?.[1]||''}),{'data-nsp-context-profile':''});
  pick.disabled=busy;field(host,source==='query'?'Saved Query':'Resume Profile',pick);
  const modes=selector([['static','Static — saved snapshot'],['live','Live — refresh on open/source change']],mode(c),value=>update({dataMode:value}));
  modes.disabled=busy;field(host,'Mode',modes);
  if(source==='query'){
   const edit=btn('Data Query Builder',()=>void N.openQueryBuilder?.(p));edit.disabled=busy;host.append(edit);
  }else{
   const reload=btn('Reload Legacy Profiles',()=>loadProfiles(true));reload.disabled=busy||!!profiles.pending;host.append(reload);
   if(!profiles.pending&&profiles.items===null&&!profiles.error)queueMicrotask(()=>loadProfiles());
  }
  const load=btn(saved?'Refresh':'Load Data',()=>void refresh(p,c.id));load.disabled=!c.sourceProfileId||busy;host.append(load);
  const images=btn('Load Images',()=>void loadImages(p,c.id));images.disabled=!currentSnapshot(p,c)||busy;host.append(images);
  if(busy)host.append(btn(job.kind==='images'?'Cancel Image Load':'Cancel Refresh',()=>job.controller.abort()));
  const imageStatus={ImagesCancelled:'Image load cancelled · saved changes retained',ImagesPartial:'Images partially updated · saved changes retained',ImagesFailed:'Image load failed · no project image entries updated'}[job?.state];
  const status=busy?'Loading':imageStatus|| (job?.state==='Failed'?(saved?'Cached — refresh failed':'Failed'):saved?(currentSnapshot(p,c)?'Loaded':'Cached — source changed'):'Not Connected');
  for(const [label,value] of [['Status',status],['Last Successful Sync',saved?.loadedAt||'—'],['Record Count',String(saved?.records.length||0)]])host.append(make('p',{class:'muted',text:label+': '+value}));
  mountRecordGaps(host,saved);
  if(job?.error||source==='legacy'&&profiles.error)host.append(make('p',{class:'muted',text:job?.error||profiles.error}));
  if(job?.progress)host.append(make('p',{class:'muted',text:'Images: '+job.progress}));
 }
 N.officeConnectionChanged=()=>{
  const next=N.officeConnectionId?.()||null;
  profiles.items=null;profiles.source=null;profiles.error='';
  // Initial discovery adopts the first identity while the unpinned request
  // is still in progress. Do not cancel that discovery as if it were stale.
  if(profiles.pending?.expected&&profiles.pending.expected!==next){
   profiles.pending.controller.abort();profiles.pending=null;
  }
  for(const job of jobs.values())if(job.state==='Loading'&&job.expectedSource&&job.expectedSource!==next)job.controller.abort();
  if(tab==='visual')N.patch();
 };
 N.mountHotelContext=mount;N.refreshHotelContext=refresh;N.loadHotelImages=loadImages;
 N.hotelContextState=(p,id)=>{const job=jobFor(p,id),c=N.collections(p).find(x=>x.id===id);return c&&job?.signature===signature(p,c)?job.state:undefined;};
 N.scheduleLiveHotelContexts=scheduleLive;
 const before=render;render=function(){const result=before.apply(this,arguments);scheduleLive(tab==='visual'?N.pfc():null);return result;};
})(V13);
