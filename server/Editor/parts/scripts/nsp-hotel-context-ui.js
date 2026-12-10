
/* Hotel Context UI: data lives in the portfolio, the source credentials stay on the server. */
(function(V){
 'use strict';
 const N=V.nsp,jobs=new Map(),profiles={items:null,pending:null,error:''};
 const key=(p,id)=>JSON.stringify([state.activeWorkspaceId,p.id,id]);
 async function get(url,signal){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});if(!response.ok)throw Error(response.status===503?'Not Connected — منبع هتل در سرور تنظیم نشده است.':'دریافت اطلاعات هتل انجام نشد.');return response.json();}
 async function refresh(p,id){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!c||!c.sourceProfileId)return;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,k=key(p,id);if(jobs.get(k)?.state==='Loading')return;
  const job={state:'Loading',error:''};jobs.set(k,job);N.patch();
  try{
   const next=window.NspResumeMap.snapshot(await get('./api/v1/hotel-context/snapshot?profileId='+encodeURIComponent(profile)));
   if(state!==owner||state.activeWorkspaceId!==workspace||N.storeBy(p.id)!==p||jobs.get(k)!==job)return;
   const live=N.collections(p).find(x=>x.id===id);if(!live||live.sourceProfileId!==profile)return;
   const ok=await N.change(p,'nspDataControls',rows=>{const target=rows.find(x=>x.id===id&&x.type==='hotelContext');if(!target||target.sourceProfileId!==profile)return false;
    // Missing image fields mean the source did not supply images, not that it deleted them.
    if(target.snapshot?.source.profileId===next.source.profileId){const prior=new Map(target.snapshot.records.map(r=>[r.recordId,r]));for(const r of next.records)if(r.hotelImages==null&&prior.get(r.recordId)?.hotelImages){r.hotelImages=prior.get(r.recordId).hotelImages;r.imagesLoadedAt=prior.get(r.recordId).imagesLoadedAt;}}
    target.snapshot=next;
   });
   if(!ok)throw Error('Snapshot جدید ذخیره نشد؛ نسخهٔ قبلی حفظ شد.');
   job.state='Loaded';
  }catch(error){job.state='Failed';job.error=String(error.message||error);}
  finally{if(state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}}
 }
 async function loadImages(p,id){
  const c=N.collections(p).find(c=>c.id===id&&c.type==='hotelContext');if(!c?.snapshot||c.snapshot.source.profileId!==c.sourceProfileId)return;
  const owner=state,workspace=state.activeWorkspaceId,profile=c.sourceProfileId,k=key(p,id);if(jobs.get(k)?.state==='Loading')return;
  const job={state:'Loading',error:'',progress:'',controller:new AbortController()};jobs.set(k,job);
  let expected=JSON.stringify(c.snapshot),done=0,failed=0;
  const scope=()=>state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p&&jobs.get(k)===job&&N.collections(p).some(x=>x.id===id&&x.sourceProfileId===profile&&JSON.stringify(x.snapshot)===expected);
  const guard=()=>{if(!scope()||job.controller.signal.aborted)throw Error('بارگذاری تصاویر متوقف شد؛ Snapshot قبلی حفظ شد.');};
  const projects=[...new Set(c.snapshot.records.map(r=>r.projectId).filter(x=>/^\d+$/.test(x||'')))];
  N.patch();
  try{
   for(const projectId of projects){
    guard();job.progress=(done+failed)+' / '+projects.length;N.patch();
    try{
     const query='profileId='+encodeURIComponent(profile)+'&projectId='+encodeURIComponent(projectId),items=await get('./api/v1/hotel-context/images?'+query,job.controller.signal);guard();
     if(!Array.isArray(items)||items.length>4)throw Error('ساختار تصاویر معتبر نیست.');const images={};
     for(const item of items){
      if(!['large','small','square','rectangle'].includes(item.role)||!/^\d+$/.test(item.fileId)||!['image/png','image/jpeg','image/webp'].includes(item.contentType))throw Error('مرجع تصویر معتبر نیست.');
      const response=await fetch('./api/v1/hotel-context/image?'+query+'&fileId='+encodeURIComponent(item.fileId),{credentials:'same-origin',cache:'no-store',signal:job.controller.signal});if(!response.ok)throw Error('تصویر منبع در دسترس نیست.');
      const blob=await response.blob();guard();if(blob.size>10*1024*1024||blob.type!==item.contentType)throw Error('نوع یا حجم تصویر معتبر نیست.');
      const src=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(String(reader.result));reader.onerror=()=>no(Error('خواندن تصویر انجام نشد.'));reader.readAsDataURL(blob);});guard();
      const image=await new Promise((ok,no)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=()=>no(Error('رمزگشایی تصویر انجام نشد.'));img.src=src;});guard();
      if(image.naturalWidth!==item.width||image.naturalHeight!==item.height||image.naturalWidth*image.naturalHeight>24000000)throw Error('ابعاد تصویر با منبع تطبیق ندارد.');
      const assetId=await V.media.registerDecoded(new File([blob],item.name||item.fileId,{type:blob.type}),src,image);guard();
      images[item.role]={assetId,sourceFileId:item.fileId,sourceProjectId:projectId,sourceProfileId:profile};
     }
     guard();const now=new Date().toISOString();
     const saved=await N.change(p,'nspDataControls',rows=>{const target=rows.find(x=>x.id===id&&x.type==='hotelContext');if(!target||target.sourceProfileId!==profile||JSON.stringify(target.snapshot)!==expected)return false;for(const r of target.snapshot.records)if(r.projectId===projectId){r.hotelImages=images;r.imagesLoadedAt=now;}},{skipPagination:true});
     if(!saved)throw Error('ثبت Snapshot تصویر انجام نشد.');expected=JSON.stringify(N.collections(p).find(x=>x.id===id).snapshot);done++;
    }catch(error){if(!scope()||job.controller.signal.aborted)throw error;failed++;job.error=String(error.message||error);}
   }
   job.state=failed?'Failed':'Loaded';job.progress=done+' / '+projects.length+(failed?' · Failed: '+failed:'');
  }catch(error){job.state='Failed';job.error=String(error.message||error);}
  finally{if(state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p){N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}}
 }
 function loadProfiles(){
  if(profiles.pending)return;
  profiles.pending=get('./api/v1/hotel-context/profiles').then(items=>{
   if(!Array.isArray(items)||items.some(x=>!N.idOk(x.id)||typeof x.name!=='string'))throw Error('فهرست پروفایل معتبر نیست.');
   profiles.items=items;profiles.error='';
  }).catch(error=>{profiles.error=String(error.message||error);}).finally(()=>{profiles.pending=null;N.patch();});
 }
 function mount(host,p,c){
  const {make,btn,field,selector}=N,k=key(p,c.id),job=jobs.get(k),saved=c.snapshot;
  const choices=[['','— پروفایل رزومه —'],...(profiles.items||[]).map(x=>[x.id,x.name])];
  if(c.sourceProfileId&&!choices.some(x=>x[0]===c.sourceProfileId))choices.push([c.sourceProfileId,c.sourceProfileName||c.sourceProfileId]);
  const pick=selector(choices,c.sourceProfileId||'',value=>{if(job?.state==='Loading')return;void N.change(p,'nspDataControls',rows=>{const target=rows.find(x=>x.id===c.id);if(!target)return false;target.sourceProfileId=value;target.sourceProfileName=profiles.items?.find(x=>x.id===value)?.name||'';});});
  if(job?.state==='Loading')pick.disabled=true;field(host,'پروفایل رزومه',pick);
  host.append(btn('دریافت پروفایل‌ها',loadProfiles));
  const load=btn(saved?'Refresh':'Load Data',()=>{void refresh(p,c.id);});load.disabled=!c.sourceProfileId||job?.state==='Loading';host.append(load);
  const images=btn('Load Images',()=>{void loadImages(p,c.id);});images.disabled=!saved||saved.source.profileId!==c.sourceProfileId||job?.state==='Loading';host.append(images);
  if(job?.state==='Loading'&&job.controller)host.append(btn('توقف بارگذاری تصاویر',()=>job.controller.abort()));
  const status=job?.state|| (saved?'Loaded':'Not Connected');
  for(const [label,value] of [['Status',status],['Last Successful Sync',saved?.loadedAt||'—'],['Record Count',String(saved?.records.length||0)]])host.append(make('p',{class:'muted',text:label+': '+value}));
  if(saved&&saved.source.profileId!==c.sourceProfileId)host.append(make('p',{class:'muted',text:'Snapshot قبلی حفظ شده؛ پروفایل جدید هنوز بارگذاری نشده است.'}));
  if(job?.error||profiles.error)host.append(make('p',{class:'muted',text:job?.error||profiles.error}));
  if(job?.progress)host.append(make('p',{class:'muted',text:'Images: '+job.progress}));
 }
 N.mountHotelContext=mount;N.refreshHotelContext=refresh;N.loadHotelImages=loadImages;
 N.hotelContextState=(p,id)=>jobs.get(key(p,id))?.state;
})(V13);
