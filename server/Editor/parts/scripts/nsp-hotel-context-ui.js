
/* Hotel Context UI: data lives in the portfolio, the source credentials stay on the server. */
(function(V){
 'use strict';
 const N=V.nsp,jobs=new Map(),profiles={items:null,pending:null,error:''};
 const key=(p,id)=>JSON.stringify([state.activeWorkspaceId,p.id,id]);
 const sourceKind=c=>N.sourceKind?.(c)||'legacy',mode=c=>N.dataMode?.(c)||'static';
 const profileOf=(p,c)=>sourceKind(c)==='query'?N.dataProfile?.(p,c.sourceProfileId):null;
 const profileSignature=(p,c)=>JSON.stringify([sourceKind(c),c?.sourceProfileId||'',profileOf(p,c)?.revision||'',mode(c)]);
 const signature=(p,c)=>JSON.stringify([profileSignature(p,c),N.officeConnectionId?.()||'']);
 const sourceIdOk=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
 const sameSnapshotSource=(prior,next)=>!!prior?.source&&sourceIdOk(next?.source?.connectionId)&&
  prior.source.connectionId===next.source.connectionId&&prior.source.profileId===next.source.profileId&&
  (prior.source.kind||'legacy')===(next.source.kind||'legacy');
 const currentSnapshot=(p,c)=>N.currentSnapshot?N.currentSnapshot(p,c):!!c?.snapshot&&c.snapshot.source.profileId===c.sourceProfileId;
 const usable=()=>!V.saveBlocked&&!V.saveError&&!V.persistencePending&&!V.diskOperationActive&&!V.printPending&&!V.printCheckPending&&typeof V.persistWorkspaceMutation==='function';
 const refreshStamp=new WeakMap();let activePortfolio=null,liveTimer=null,liveOwner=null;
 async function get(url,signal){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw Error(response.status===503?'Not Connected — منبع هتل در سرور تنظیم نشده است.':'دریافت اطلاعات هتل انجام نشد.');return response.json();}
 async function refresh(p,id,{automatic=false}={}){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!c||!c.sourceProfileId)return false;
  if(automatic&&(!usable()||mode(c)!=='live'||p!==N.pfc()))return false;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,source=sourceKind(c),binding=profileSignature(p,c),k=key(p,id);
  let sig=signature(p,c);
  const definition=profileOf(p,c);
  if(source==='query'&&(!definition||definition.entity!=='projects'))return false;
  if(jobs.get(k)?.state==='Loading')return false;
  const job={state:'Loading',error:'',signature:sig};jobs.set(k,job);N.patch();
  try{
   const expected=await N.checkOfficeConnection();
   const selected=N.collections(p).find(x=>x.id===id);
   if(state!==owner||state.activeWorkspaceId!==workspace||N.storeBy(p.id)!==p||jobs.get(k)!==job||!selected||profileSignature(p,selected)!==binding)return false;
   sig=signature(p,selected);job.signature=sig;
   if(automatic)refreshStamp.get(p)?.set(id,sig);
   const payload=source==='query'
    ?await N.officeApi('office-query/snapshot','POST',{...N.queryRequest(definition),connectionId:expected})
    :await get('./api/v1/hotel-context/snapshot?profileId='+encodeURIComponent(profile)+'&connectionId='+encodeURIComponent(expected));
   const next=window.NspResumeMap.snapshot(payload);
   if(!next||next.source.profileId!==profile||(next.source.kind||'legacy')!==source||next.source.connectionId!==expected||
      source==='query'&&next.source.revision!==definition.revision)
    throw Error('The Office response does not match the selected profile.');
   if(await N.checkOfficeConnection()!==expected)throw Error('Office connection changed; previous snapshot retained.');
   if(state!==owner||state.activeWorkspaceId!==workspace||N.storeBy(p.id)!==p||jobs.get(k)!==job)return false;
   const live=N.collections(p).find(x=>x.id===id);if(!live||signature(p,live)!==sig)return false;
   if(!usable())throw Error('Another save is in progress; the previous snapshot has been retained. Refresh again.');
   const ok=await N.change(p,'nspDataControls',rows=>{
    const target=rows.find(x=>x.id===id&&x.type==='hotelContext');if(!target||signature(p,target)!==sig)return false;
    // Preserve existing local image references only within the same source identity.
    if(sameSnapshotSource(target.snapshot,next)){
     const prior=new Map(target.snapshot.records.map(r=>[r.recordId,r]));
     for(const r of next.records)if(r.hotelImages==null&&prior.get(r.recordId)?.hotelImages){r.hotelImages=prior.get(r.recordId).hotelImages;r.imagesLoadedAt=prior.get(r.recordId).imagesLoadedAt;}
    }
    target.snapshot=next;
   });
   if(!ok)throw Error('New snapshot was not saved; the previous snapshot has been retained.');
   job.state='Loaded';return true;
  }catch(error){job.state='Failed';job.error=String(error.message||error);return false;}
  finally{
   if(job.state==='Loading'){job.state='Failed';job.error='The selected profile or portfolio changed; previous data retained.';}
   if(state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}
  }
 }
 // Live is refreshed when entering a portfolio, changing its source/mode or
 // changing the saved query revision. Ordinary rendering never fetches data.
 // Static is never automatically refreshed. A failed attempt is not a retry loop.
 function scheduleLive(p){
  if(liveOwner!==state||activePortfolio!==p){
   liveOwner=state;activePortfolio=p;if(p)refreshStamp.set(p,new Map());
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
    if(jobs.get(key(p,c.id))?.state==='Loading')continue;
    seen.set(c.id,signature(p,c));await refresh(p,c.id,{automatic:true});
   }
  },0);
 }
 async function loadImages(p,id){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!currentSnapshot(p,c))return;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,source=sourceKind(c),sig=signature(p,c),k=key(p,id);if(jobs.get(k)?.state==='Loading')return;
  const job={state:'Loading',error:'',progress:'',signature:sig,controller:new AbortController()};jobs.set(k,job);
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
     if(!Array.isArray(items)||items.length>4)throw Error('ساختار تصاویر معتبر نیست.');const images={};
     for(const item of items){
      if(!['large','small','square','rectangle'].includes(item.role)||!/^\d+$/.test(item.fileId)||!['image/png','image/jpeg','image/webp'].includes(item.contentType))throw Error('مرجع تصویر معتبر نیست.');
      const response=await fetch(imagePath+query+'&fileId='+encodeURIComponent(item.fileId),{credentials:'same-origin',cache:'no-store',signal:job.controller.signal});if(!response.ok)throw Error('تصویر منبع در دسترس نیست.');
      const blob=await response.blob();guard();if(blob.size>10*1024*1024||blob.type!==item.contentType)throw Error('نوع یا حجم تصویر معتبر نیست.');
      const src=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result));reader.onerror=()=>no(Error('خواندن تصویر انجام نشد.'));reader.readAsDataURL(blob);});guard();
      const image=await new Promise((ok,no)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=()=>no(Error('رمزگشایی تصویر انجام نشد.'));img.src=src;});guard();
      if(image.naturalWidth!==item.width||image.naturalHeight!==item.height||image.naturalWidth*image.naturalHeight>24000000)throw Error('ابعاد تصویر با منبع تطبیق ندارد.');
      const assetId=await V.media.registerDecoded(new File([blob],item.name||item.fileId,{type:blob.type}),src,image);guard();
      images[item.role]={assetId,sourceFileId:item.fileId,sourceProjectId:projectId,sourceProfileId:profile};
     }
     if(await N.checkOfficeConnection()!==c.snapshot.source.connectionId)throw Error('Office connection changed; refresh the snapshot first.');
     guard();const now=new Date().toISOString();
     const saved=await N.change(p,'nspDataControls',rows=>{const target=rows.find(x=>x.id===id&&x.type==='hotelContext');if(!target||signature(p,target)!==sig||JSON.stringify(target.snapshot)!==expected)return false;for(const r of target.snapshot.records)if(r.projectId===projectId){r.hotelImages=images;r.imagesLoadedAt=now;}},{skipPagination:true});
     if(!saved)throw Error('ثبت Snapshot تصویر انجام نشد.');expected=JSON.stringify(N.collections(p).find(x=>x.id===id).snapshot);done++;
    }catch(error){if(!scope()||job.controller.signal.aborted)throw error;failed++;job.error=String(error.message||error);}
   }
   job.state=failed?(done?'ImagesPartial':'ImagesFailed'):'Loaded';job.progress=done+' / '+projects.length+(failed?' · Failed: '+failed:'');
  }catch(error){
   job.state=job.controller.signal.aborted?'ImagesCancelled':done?'ImagesPartial':'ImagesFailed';
   job.progress=done+' / '+projects.length+(failed?' · Failed: '+failed:'');
   job.error=job.controller.signal.aborted?'بارگذاری لغو شد؛ تغییرات ثبت‌شدهٔ قبلی باقی می‌مانند.':String(error.message||error);
  }
  finally{if(state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}}
 }
 function loadProfiles(force=false){
  if(profiles.pending||!force&&(profiles.items!==null||profiles.error)||!N.checkOfficeConnection)return;
  const job=Promise.resolve().then(async()=>{
   const expected=await N.checkOfficeConnection();
   if(profiles.pending!==job)return;
   const items=await get('./api/v1/hotel-context/profiles?connectionId='+encodeURIComponent(expected));
   if(await N.checkOfficeConnection()!==expected||profiles.pending!==job)return;
   if(!Array.isArray(items)||items.some(x=>!N.idOk(x.id)||typeof x.name!=='string'))throw Error('فهرست پروفایل معتبر نیست.');
   profiles.items=items;profiles.error='';
  }).catch(error=>{if(profiles.pending===job)profiles.error=String(error.message||error);}).finally(()=>{if(profiles.pending===job){profiles.pending=null;N.patch();}});
  profiles.pending=job;
 }
 function mount(host,p,c){
  const {make,btn,field,selector}=N,k=key(p,c.id),last=jobs.get(k),job=last?.signature===signature(p,c)?last:null,saved=c.snapshot,source=sourceKind(c);
  const busy=job?.state==='Loading';
  function update(patch){
   if(busy)return;void N.change(p,'nspDataControls',rows=>{
    const target=rows.find(x=>x.id===c.id);if(!target)return false;
    Object.assign(target,patch);return true;
   });
  }
  const sourcePick=selector([['query','Saved Query'],['legacy','Legacy Resume Profile']],source,value=>update({sourceKind:value,sourceProfileId:'',sourceProfileName:''}),{'data-nsp-data-source':''});
  sourcePick.disabled=busy;field(host,'Source',sourcePick);
  const choices=[['','— Select Source —'],...(source==='query'?(N.dataProfiles?.(p)||[]).filter(x=>x.entity==='projects'):(profiles.items||[])).map(x=>[x.id,x.name])];
  if(c.sourceProfileId&&!choices.some(x=>x[0]===c.sourceProfileId))choices.push([c.sourceProfileId,c.sourceProfileName||c.sourceProfileId]);
  const pick=selector(choices,c.sourceProfileId||'',value=>update({sourceProfileId:value,sourceProfileName:choices.find(x=>x[0]===value)?.[1]||''}));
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
  if(busy&&job.controller)host.append(btn('Cancel Image Load',()=>job.controller.abort()));
  const imageStatus={ImagesCancelled:'Image load cancelled · saved changes retained',ImagesPartial:'Images partially updated · saved changes retained',ImagesFailed:'Image load failed · no project image entries updated'}[job?.state];
  const status=busy?'Loading':imageStatus|| (job?.state==='Failed'?(saved?'Cached — refresh failed':'Failed'):saved?(currentSnapshot(p,c)?'Loaded':'Cached — source changed'):'Not Connected');
  for(const [label,value] of [['Status',status],['Last Successful Sync',saved?.loadedAt||'—'],['Record Count',String(saved?.records.length||0)]])host.append(make('p',{class:'muted',text:label+': '+value}));
  if(job?.error||source==='legacy'&&profiles.error)host.append(make('p',{class:'muted',text:job?.error||profiles.error}));
  if(job?.progress)host.append(make('p',{class:'muted',text:'Images: '+job.progress}));
 }
 N.officeConnectionChanged=()=>{
  profiles.items=null;profiles.pending=null;profiles.error='';
  for(const job of jobs.values())if(job.state==='Loading'&&job.controller)job.controller.abort();
  if(tab==='visual')N.patch();
 };
 N.mountHotelContext=mount;N.refreshHotelContext=refresh;N.loadHotelImages=loadImages;
 N.hotelContextState=(p,id)=>jobs.get(key(p,id))?.state;
 N.scheduleLiveHotelContexts=scheduleLive;
 const before=render;render=function(){const result=before.apply(this,arguments);scheduleLive(tab==='visual'?N.pfc():null);return result;};
})(V13);
