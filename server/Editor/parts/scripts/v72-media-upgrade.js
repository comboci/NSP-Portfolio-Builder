
(function(){
'use strict';
const V=window.V13,M=V.media,clone=v13Copy,html=esc;
const parse=s=>{try{const v=JSON.parse(s||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}};
const cap=(v,a,b,d=a)=>Number.isFinite(Number(v))?Math.max(a,Math.min(b,Number(v))):d;
const list=()=>Array.isArray(state.imageLibrary)?state.imageLibrary:(state.imageLibrary=[]);
const safe=s=>typeof s==='string'&&/^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/)/i.test(s)?s:'';
const publicList=()=>Array.isArray(state.globalImageLibrary)?state.globalImageLibrary:(state.globalImageLibrary=[]);
const original=id=>list().find(a=>a.id===id)||publicList().find(a=>a.id===id);
let past=[],future=[],busy=false;
let libraryOwner=state;
function syncHistory(){if(libraryOwner!==state){past=[];future=[];libraryOwner=state;}}
M.clearLibraryHistory=function(){past=[];future=[];libraryOwner=state;};
 // Preserve only memberships of affected image IDs, not whole albums whose
 // names and other members can change outside this library history.
 const albumRows=owner=>Array.isArray(owner.imageAlbums)?owner.imageAlbums:[];
 function captureMemberships(albums,ids){
  const result=new Map();
  for(const album of albums){
   const positions=(Array.isArray(album.imageIds)?album.imageIds:[]).flatMap((id,i)=>ids.has(id)?[[id,i]]:[]);
   if(positions.length)result.set(album.id,positions);
  }
  return result;
 }
 function putMemberships(owner,albums,removed,restore=null,remaining=new Set()){
  let changed=false;
  const next=albums.map(album=>{
   const prior=album.imageIds;if(!Array.isArray(prior))return album;
   const ids=prior.filter(id=>!removed.has(id));
   for(const [id,i] of restore?.get(album.id)||[])
    if(remaining.has(id)&&!ids.includes(id))ids.splice(Math.min(i,ids.length),0,id);
   if(ids.length===prior.length&&ids.every((id,i)=>id===prior[i]))return album;
   changed=true;return {...album,imageIds:ids};
  });
  if(changed)owner.imageAlbums=next;
 }
 const historyEntry=(images,positions)=>positions?.size?{images,positions}:images;
 M.libraryHistoryStatus=function(){syncHistory();return {undo:past.length>0,redo:future.length>0};};

 // V335-LIB-01: queue admission is not a transaction receipt. Only move history after commit.
 async function commitPrivateLibrary(owner,before,applyHistory,refresh=true,after=null,undoExtra=null){
  syncHistory();
  const priorPast=past,priorFuture=future;
  if(!await v329PersistChange(owner,()=>{owner.imageLibrary=before;undoExtra?.();}))return false;
  return v329AfterCommit(owner,()=>{
   if(libraryOwner!==owner||past!==priorPast||future!==priorFuture)throw Error('تاریخچهٔ کتابخانه تغییر کرده است.');
   applyHistory();
   after?.();
   if(refresh){render();V.dock?.open('library');}
   return true;
  });
 }
 function changed(owner,before,{refresh=true,after=null,albumBefore=null,removed=null}={}){
  const entry=albumBefore&&removed?historyEntry(before,captureMemberships(albumBefore,removed)):before;
  return commitPrivateLibrary(owner,before,()=>{past.push(entry);if(past.length>50)past.shift();future=[];},refresh,after,
   albumBefore?()=>{owner.imageAlbums=albumBefore;}:null);
 }
 M.libraryUndo=async function(redo){
  if(busy||!v329CanMutate())return false;
  syncHistory();
  const from=redo?future:past,to=redo?past:future;
  if(!from.length)return false;
  const owner=state,before=clone(list()),entry=from[from.length-1],next=Array.isArray(entry)?entry:entry.images,albums=albumRows(owner);
  // Library history writes the whole workspace. Unlike the conservative reference
  // count below, this guard must distinguish unknown dependencies from known uses.
  try{v111AssetIds([owner,V.mediaContext?.references?.()]);}
  catch(error){
   alert('بررسی وابستگی تصاویر انجام نشد؛ تاریخچه و کتابخانه تغییر نکرد.\n'+String(error?.message||error));
   return false;
  }
  // Never remove an asset still needed by an element, a draft, or element history.
  const keep=before.filter(a=>!next.some(b=>b.id===a.id)&&M.references(a.id)>0);
  busy=true;
  try{
   owner.imageLibrary=clone(next).concat(keep);
   const remaining=new Set(owner.imageLibrary.map(a=>a.id)),removed=new Set(before.filter(a=>!remaining.has(a.id)).map(a=>a.id));
   const opposite=historyEntry(before,captureMemberships(albums,removed));
   putMemberships(owner,albums,removed,entry.positions,remaining);
   return await commitPrivateLibrary(owner,before,()=>{if(from[from.length-1]!==entry)throw Error('گام تاریخچه تغییر کرده است.');to.push(opposite);from.pop();},true,null,()=>{owner.imageAlbums=albums;});
  }finally{busy=false;}
 };
M.references=function(id){let count=0;const seen=new WeakSet();function visit(x){if(!x||typeof x!=='object'||seen.has(x))return;seen.add(x);if(x.assetId===id)count++;if(x.tilesJson!=null&&x.tilesJson!==''){try{const ids=v111AssetIds({tilesJson:x.tilesJson});if(ids.has(id))count++;}catch{count++;/* Unknown Tile dependencies: fail closed for every candidate deletion. */}}Object.entries(x).forEach(([k,v])=>{if(!['imageLibrary','globalImageLibrary','projectWorkspaces'].includes(k))visit(v);});}visit(state);visit(state.globalTemplates);visit(V.mediaContext?.references());return count;};
 M.remove=async function(id){
  if(busy||!v329CanMutate())return false;
  if(!list().some(a=>a.id===id)){alert('تصویر عمومی قابل حذف یا خصوصی‌سازی نیست.');return false;}
  if(M.references(id)){alert('تصویر در سند، پیش‌نویس یا تاریخچهٔ Undo استفاده شده است؛ ابتدا ارتباط‌ها را حذف کنید.');return false;}
  if(!confirm('تصویر از کتابخانه حذف شود؟'))return false;
  const owner=state,before=clone(list()),albumBefore=albumRows(owner),removed=new Set([id]);busy=true;
  try{owner.imageLibrary=list().filter(a=>a.id!==id);putMemberships(owner,albumBefore,removed);return await changed(owner,before,{albumBefore,removed});}finally{busy=false;}
 };
 M.bulkRemove=async function(ids){
  if(busy||!v329CanMutate())return false;
  const owner=state,targets=new Set(ids),items=list(),allowed=items.filter(a=>targets.has(a.id)&&M.references(a.id)===0);
  const blocked=items.filter(a=>targets.has(a.id)&&M.references(a.id)>0);
  if(!allowed.length){alert('تصاویر انتخاب‌شده در پروژه استفاده شده‌اند و قابل حذف نیستند.');return false;}
  const count=new Intl.NumberFormat('fa'),fa=count.format(allowed.length)+' تصویر از کتابخانهٔ این پروژه حذف شود؟'+(blocked.length?' '+count.format(blocked.length)+' تصویر استفاده‌شده باقی می‌ماند.':''),
   en='Delete '+allowed.length+(allowed.length===1?' image':' images')+' from this project’s private library?'+(blocked.length?' '+blocked.length+(blocked.length===1?' image in use will be kept.':' images in use will be kept.'):'');
  busy=true;
  try{
   const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(fa,{presentation:'delete-selected-images',localizedMessage:{fa,en}}):V.ui?.reactQuery?false:confirm(fa);
   if(!accepted||state!==owner||list()!==items||!v329CanMutate()||allowed.some(a=>M.references(a.id)>0))return false;
   const before=clone(items),idsToDelete=new Set(allowed.map(a=>a.id)),albumBefore=albumRows(owner);
   owner.imageLibrary=items.filter(a=>!idsToDelete.has(a.id));putMemberships(owner,albumBefore,idsToDelete);
   const ok=await changed(owner,before,{after:()=>window.v77ClearImageSelection?.(),albumBefore,removed:idsToDelete});
   if(ok&&blocked.length)alert(blocked.length+' تصویر استفاده‌شده حذف نشد.');
   return ok;
  }finally{busy=false;}
 };
 // Confirm the exact mixed operation before either catalog changes.
 // Private history still describes only the intentionally reversible private removal.
 M.bulkRemoveMixed=async function(privateIds,publicIds,clearSelection){
  if(busy||!v329CanMutate())return false;
  const owner=state,privateBefore=list(),publicBefore=publicList(),albumBefore=albumRows(owner);
  const priv=new Set(privateIds),pub=new Set(publicIds);
  const allowed=privateBefore.filter(asset=>priv.has(asset.id)&&!M.references(asset.id));
  const protectedCount=privateBefore.filter(asset=>priv.has(asset.id)).length-allowed.length;
  const publicCount=publicBefore.filter(asset=>pub.has(asset.id)&&!asset.catalogArchived).length;
  if(!publicCount)return false;
  const count=new Intl.NumberFormat('fa'),fa=count.format(publicCount)+' تصویر عمومی فقط از فهرست پنهان می‌شود و اصل آن حفظ می‌شود. '+count.format(allowed.length)+' تصویر خصوصی حذف می‌شود.'+
     (protectedCount?' '+count.format(protectedCount)+' تصویر خصوصیِ در حال استفاده باقی می‌ماند.':'')+' ادامه می‌دهید؟',
   en=publicCount+(publicCount===1?' public image will be hidden from the list; its original will be preserved. ':' public images will be hidden from the list; their originals will be preserved. ')+allowed.length+(allowed.length===1?' private image will be deleted.':' private images will be deleted.')+
     (protectedCount?' '+protectedCount+(protectedCount===1?' private image in use will be kept.':' private images in use will be kept.'):'')+' Continue?';
  busy=true;
  try{
   const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(fa,{presentation:'delete-selected-images',localizedMessage:{fa,en}}):V.ui?.reactQuery?false:confirm(fa);
   if(!accepted||state!==owner||list()!==privateBefore||publicList()!==publicBefore||!v329CanMutate()||allowed.some(asset=>M.references(asset.id)>0))return false;
   const removeIds=new Set(allowed.map(asset=>asset.id));
   owner.globalImageLibrary=publicBefore.map(asset=>pub.has(asset.id)&&!asset.catalogArchived?{...asset,catalogArchived:true}:asset);
   if(removeIds.size){owner.imageLibrary=privateBefore.filter(asset=>!removeIds.has(asset.id));putMemberships(owner,albumBefore,removeIds);}
   const entry=historyEntry(privateBefore,captureMemberships(albumBefore,removeIds));
   return await commitPrivateLibrary(owner,privateBefore,()=>{
    if(removeIds.size){past.push(entry);if(past.length>50)past.shift();future=[];}
   },true,clearSelection,()=>{owner.globalImageLibrary=publicBefore;owner.imageAlbums=albumBefore;});
  }finally{busy=false;}
 };
 M.rename=async function(id){
  if(busy||!v329CanMutate())return false;
  const a=list().find(item=>item.id===id);if(!a)return false;
  const name=prompt('نام تصویر:',a.name);if(!name?.trim())return false;
  if(name.trim()===a.name)return true;
  const owner=state,before=clone(list());busy=true;
  try{a.name=name.trim();return await changed(owner,before);}finally{busy=false;}
 };

/* V110 TASK-027: global catalog metadata is canonical in SQLite.
   Editing a shared label must never rewrite the image original or revoke a
   project's permanent ownership. Browser mode retains ordinary save support. */
M.renamePublic=async function(id){
 const current=publicList().find(a=>a.id===id);
  if(!current||busy||!v329CanMutate())return;
 const answer=prompt('نام جدید تصویر عمومی:',current.name||'تصویر عمومی');
 if(answer===null)return;
 const name=answer.trim();
 if(!name||name.length>120||/[\u0000-\u001f\u007f]/.test(name))
  return alert('نام تصویر عمومی باید بین ۱ تا ۱۲۰ نویسه و بدون نویسهٔ کنترلی باشد.');
 if(name===current.name)return;
 busy=true;
 const prior=current.name,owner=state;
  try{
   if(owner!==state)return;
   current.name=name;
   if(await v329PersistChange(owner,()=>{current.name=prior;}))
    await v329AfterCommit(owner,()=>render());
  }finally{busy=false;}
};
M.explainPublicDelete=function(id){
 if(!publicList().some(a=>a.id===id))return;
 alert('حذف تصویر منتشرشده در حال حاضر مجاز نیست. انتشار عمومی دائمی است و امکان حذف این رکورد یا فایل اصلی، بدون تعیین تکلیف مالکیت مستقل پروژه‌ها و ارجاعات صفحات و نسخه‌های پشتیبان، وجود ندارد. تغییر نام مجاز است؛ سیاست حذف در Project Evolution با Q-005 ثبت شده است.');
};

async function decode(src){return new Promise((ok,no)=>{const image=new Image();image.onload=()=>ok(image);image.onerror=()=>no(Error('تصویر قابل خواندن نیست'));image.src=src;});}
async function prepare(file){if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>24*1024*1024)throw Error('حجم تصویر باید بیشتر از صفر و حداکثر ۲۴ مگابایت دودویی باشد.');if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type))throw Error('فقط PNG، JPEG، WebP و GIF پشتیبانی می‌شود');const src=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('خواندن فایل ناموفق بود'));r.readAsDataURL(file);});const image=await decode(src),canvas=document.createElement('canvas'),scale=Math.min(1,192/image.naturalWidth,192/image.naturalHeight);canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);let hash='';if(crypto.subtle){const buffer=await file.arrayBuffer();hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).map(v=>v.toString(16).padStart(2,'0')).join('');}return {id:uid(),name:file.name,src,thumbnail:canvas.toDataURL('image/png'),width:image.naturalWidth,height:image.naturalHeight,type:file.type,size:file.size,hash,createdAt:new Date().toISOString()};}
 // Decode is already verified by each caller. Building the candidate itself
 // does not publish private media or change undo history.
 M.decodedCandidate=function(file,src,image){
  const canvas=document.createElement('canvas'),scale=Math.min(1,192/image.naturalWidth,192/image.naturalHeight);
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  return {id:uid(),name:file.name,src,thumbnail:canvas.toDataURL('image/png'),width:image.naturalWidth,height:image.naturalHeight,type:file.type,size:file.size,createdAt:new Date().toISOString()};
 };
 M.planDecodedBatch=function(owner,candidates){
  if(owner!==state||busy||!v329CanMutate()||!Array.isArray(candidates)||candidates.length>4)throw Error('ابتدا وضعیت ثبت تصاویر قبلی را تعیین تکلیف کنید.');
  const before=owner.imageLibrary,after=Array.isArray(before)?before.slice():[],initialCount=after.length;
  const reserved=new Set(after.concat(Array.isArray(owner.globalImageLibrary)?owner.globalImageLibrary:[]).map(a=>a.id));
  const ids=candidates.map(candidate=>{
   const existing=after.find(a=>a.src===candidate.src);if(existing)return existing.id;
   const asset={...candidate};while(reserved.has(asset.id))asset.id=uid();reserved.add(asset.id);after.push(asset);return asset.id;
  });
  return {before,after,ids,added:after.length-initialCount};
 };
 M.noteDecodedBatch=function(owner,batch){
  if(owner!==state||!batch?.added)return;
  syncHistory();past.push(clone(batch.before||[]));if(past.length>50)past.shift();future=[];
 };
 M.registerDecoded=async function(file,src,image){
  if(busy||!v329CanMutate())throw Error('ابتدا وضعیت ثبت تصاویر قبلی را تعیین تکلیف کنید.');
  const found=list().find(a=>a.src===src);if(found)return found.id;
  const owner=state,before=clone(list()),a=M.decodedCandidate(file,src,image);
  while(list().concat(publicList()).some(item=>item.id===a.id))a.id=uid();
  busy=true;
  try{
   list().push(a);
   if(!await changed(owner,before,{refresh:false}))throw Error('ثبت قطعی تصویر تأیید نشد؛ ارجاع عنصر تغییر نکرد.');
   return a.id;
  }finally{busy=false;}
 };
 M.importFiles=async function(input){
  if(busy||!v329CanMutate())return false;
  busy=true;
  const files=Array.from(input.files),owner=state,before=clone(list()),beforeStamp=JSON.stringify(before);
  input.value='';const added=[],reactivated=new Set();
  try{
   for(const file of files){
    const a=await prepare(file);
    if(state!==owner)throw Error('پروژه تغییر کرد؛ ورود تصاویر لغو شد');
    const existing=before.concat(added).find(b=>b.src===a.src);
    if(!existing){while(before.concat(added,publicList()).some(item=>item.id===a.id))a.id=uid();added.push(a);}
    else if(existing.catalogArchived)reactivated.add(existing.id);
   }
   if(state!==owner||JSON.stringify(list())!==beforeStamp)throw Error('کتابخانه در زمان آماده‌سازی تصاویر تغییر کرد؛ دوباره تلاش کنید.');
   if(!v329CanMutate())return false;
   if(!added.length&&!reactivated.size)return true;
   owner.imageLibrary=list().map(a=>reactivated.has(a.id)?{...a,catalogArchived:false}:a).concat(added);
   // No blind rollback after enqueue or UI failure; the exact receipt owns rollback.
   return await changed(owner,before);
  }catch(error){alert(String(error?.message||error));return false;}
  finally{busy=false;}
 };
/* TASK-061: originals are immutable. Import a new identity; optionally rebind ONE
   explicitly reviewed editor image/tile, never other projects or all old uses. */
M.replaceAsset=function(id){
 const old=list().find(item=>item.id===id);
  if(!old||busy||!v329CanMutate())return;
 const owner=state,originalSrc=old.src,originalHash=old.hash||'';
 const context=V.mediaContext?.capture?.(),selection=V.mediaContext?.selected?.();
 const part=selection?.type==='image'?M.selectedPart(selection):null;
 const targetTile=tile(selection)?cellIndex:null;
 const mayOffer=tab==='visual'&&selection?.type==='image'&&part?.assetId===id&&
  V.mediaContext?.editable?.()&&V.mediaContext?.current?.()?.type==='page'&&V.pageEditScope==='project';
 const input=document.createElement('input');
 input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';
 input.onchange=async()=>{
   const file=input.files?.[0];if(!file||busy||!v329CanMutate())return;
  busy=true;
  try{
   const fresh=await prepare(file);
   if(owner!==state||list().find(item=>item.id===id)!==old||old.src!==originalSrc||(old.hash||'')!==originalHash)
    throw Error('پروژه یا تصویر اصلی در زمان انتخاب فایل تغییر کرده است؛ مجدداً تلاش کنید.');
   if(fresh.src===old.src)
    return alert('این همان فایل اصلی است؛ نیازی به ورود نسخهٔ مستقل نیست.');
   let alternative=list().find(a=>a.src===fresh.src);
   const alreadyPresent=!!alternative;
   if(!confirm('فایل اصلی «'+old.name+'» و تمام ارجاعات آن بدون تغییر باقی می‌مانند. '+
      (alreadyPresent?'فایل جدید از قبل در کتابخانه موجود است. از همان رکورد مستقل استفاده شود؟':
      'فایل «'+fresh.name+'» با شناسهٔ جدید به کتابخانهٔ همین پروژه افزوده شود؟')+
      '\nهیچ صفحه یا پروژهٔ دیگری خودکار به تصویر جدید متصل نمی‌شود.'))return;
   if(!alreadyPresent){
     if(!v329CanMutate())return;
     while(list().concat(publicList()).some(a=>a.id===fresh.id))fresh.id=uid();
     const before=clone(list());
     list().push(fresh);
     if(!await changed(owner,before))return;
     alternative=fresh;
     // Do not offer binding until the whole-project image catalog is durable.
     if(typeof V.flushStorage==='function')await V.flushStorage();
   }
   if(owner!==state)throw Error('پروژه تغییر کرده است؛ ارجاع هیچ عنصری تغییر نکرد.');
   const current=V.mediaContext?.selected?.();
   const currentPart=current?.type==='image'?M.selectedPart(current):null;
   const canRebind=mayOffer&&V.mediaContext?.matches?.(context)&&
    V.mediaContext?.editable?.()&&current?.type==='image'&&currentPart?.assetId===id&&
    (targetTile===null||!!tile(current)&&cellIndex===targetTile)&&
    V.mediaContext?.current?.()?.type==='page'&&V.pageEditScope==='project';
   if(!canRebind){
    alert('نسخهٔ مستقل در کتابخانه موجود است. برای تغییر یک محل استفاده، همان عنصر/Tile را در ویرایشگر انتخاب کرده و تصویر جدید را از کتابخانه انتخاب کنید. اصل قبلی دست‌نخورده است.');
    return;
   }
   if(!confirm('فقط تصویر انتخاب‌شده'+(targetTile===null?'':' (Tile '+(targetTile+1)+')')+
     ' از «'+old.name+'» به «'+alternative.name+'» متصل شود؟ سایر ارجاعات، کادر، Crop، ماسک و افکت‌ها حفظ می‌شوند.'))return;
   const mapping={id:uid(),at:new Date().toISOString(),projectId:state.activeWorkspaceId,
    editorContext:context.context,objectToken:context.token,tileIndex:targetTile,
    fromAssetId:id,toAssetId:alternative.id,reviewed:true};
   const trail=Array.isArray(currentPart.assetRebindHistory)?currentPart.assetRebindHistory.slice(-49):[];
   const values={assetId:alternative.id,src:'',image:'',dataUrl:'',imageFileName:alternative.name,
    assetRebindHistory:trail.concat([mapping])};
   if(writeCell(values)!==true)throw Error('ارجاع عنصر تغییر نکرد؛ امکان ویرایش یا ذخیره وجود ندارد.');
   if(typeof V.flushStorage==='function')await V.flushStorage();
   alert('فقط ارجاع عنصر/Tile انتخاب‌شده تغییر کرد. نگاشت قدیم و جدید در اطلاعات همان عنصر ثبت شده و با Undo/Redo ویرایشگر قابل بازگشت است.');
  }catch(error){
   alert('ورود یا اتصال تصویر تأیید نشد. اصل تصویر قدیمی حذف یا بازنویسی نشده است.\n'+String(error?.message||error));
  }finally{busy=false;}
 };
 input.click();
};
M.downloadOriginal=function(id){const a=original(id);if(!a)return;const link=document.createElement('a');link.href=safe(a.src);link.download=a.name||'image';link.click();};

/* V79: explicit permanent ownership grant and one-way public publication. */
M.publish=async function(id){
 if(busy||!v329CanMutate())return false;
 const owner=state,a=list().find(x=>x.id===id);if(!a)return false;
 if(publicList().some(x=>x.src===a.src)){alert('این فایل قبلاً عمومی شده است.');return false;}
 if(!confirm('تصویر برای همه پروژه‌ها عمومی شود؟ انتشار عمومی قابل بازگشت نیست.'))return false;
 const before=publicList(),entry={...clone(a),id:v339PublicImageId(),public:true,publishedAt:new Date().toISOString(),catalogArchived:false};
 delete entry.addedFromPublic;
 busy=true;
 try{
  owner.globalImageLibrary=before.concat(entry);
  if(!await v329PersistChange(owner,()=>{owner.globalImageLibrary=before;}))return false;
  return await v329AfterCommit(owner,()=>render());
 }finally{busy=false;}
};
M.shareToProject=async function(id){
 if(busy||!v329CanMutate())return false;
 const owner=state,workspace=owner.activeWorkspaceId,image=list().find(x=>x.id===id);if(!image)return false;
 const choices=v76ListProjects().filter(p=>p.id!==workspace);
 if(!choices.length){alert('برای اشتراک تصویر ابتدا یک پروژه دیگر بسازید.');return false;}
 const nameKey=p=>String(p.name||'').trim().normalize('NFC').toLowerCase();
 const ambiguous=p=>choices.some(q=>q!==p&&nameKey(p)===nameKey(q));
 const code=p=>{
  const id=String(p.id),short=id.slice(0,8);
  return choices.some(q=>q!==p&&String(q.id).slice(0,8)===short)?id:short;
 };
 const label=p=>ambiguous(p)?p.name+' (شناسه پروژه: '+code(p)+')':p.name;
 const selection=prompt('شماره پروژه مقصد را انتخاب کنید:\n'+choices.map((p,i)=>(i+1)+' — '+label(p)).join('\n'));
 if(selection==null)return false;
 const index=Number(selection)-1;
 if(!Number.isInteger(index)||index<0||index>=choices.length){alert('شماره پروژه نامعتبر است.');return false;}
 const chosen=choices[index],target=chosen.data;
 const current=()=>state===owner&&owner.activeWorkspaceId===workspace&&list().find(x=>x.id===id)===image&&
  owner.projectWorkspaces?.some(p=>p.id===chosen.id&&p.data===target);
 if(!current()||!v329CanMutate())return false;
 if(ambiguous(chosen)&&!confirm('تصویر «'+image.name+'» فقط با پروژهٔ «'+label(chosen)+'» اشتراک داده شود؟'))return false;
 if(!current()||!v329CanMutate())return false;
 const before=target.imageLibrary,items=Array.isArray(before)?before:[];
 if(items.some(x=>x.src===image.src)){alert('پروژه مقصد قبلاً مالک مستقل این تصویر است.');return false;}
 const entry=clone(image),used=new Set([...items,...publicList()].map(a=>a.id));
 while(used.has(entry.id))entry.id=uid();
 delete entry.public;entry.catalogArchived=false;entry.sharedFrom=owner.activeWorkspaceId;
 busy=true;
 try{
  target.imageLibrary=items.concat(entry);
  if(!await v329PersistChange(owner,()=>{if(before===undefined)delete target.imageLibrary;else target.imageLibrary=before;}))return false;
  return await v329AfterCommit(owner,()=>render());
 }finally{busy=false;}
};
M.addPublicToProject=async function(id){
 if(busy||!v329CanMutate())return false;
 const owner=state,a=publicList().find(x=>x.id===id);if(!a)return false;
 if(list().some(x=>x.src===a.src)){alert('این تصویر قبلاً به کتابخانه پروژه اضافه شده است.');return false;}
 const before=list(),entry=clone(a),used=new Set([...before,...publicList()].map(x=>x.id));
 do{entry.id=uid();}while(used.has(entry.id));
 delete entry.public;entry.catalogArchived=false;entry.addedFromPublic=id;
 busy=true;
 try{
  owner.imageLibrary=before.concat(entry);
  if(!await v329PersistChange(owner,()=>{owner.imageLibrary=before;}))return false;
  return await v329AfterCommit(owner,()=>render());
 }finally{busy=false;}
};

const defaults={zoom:1,x:50,y:50,brightness:100,contrast:100,saturation:100,grayscale:0,sepia:0,blur:0,sharpen:0,radius:0,shape:'rectangle',cropX:0,cropY:0,cropW:100,cropH:100};
function settings(o){return Object.assign({},defaults,parse(o?.imageEdit));}

/* TASK-020: frame-local, numeric-only CSS masks; no edits to original assets. */
function validMaskPoints(value){
 if(!Array.isArray(value)||value.length<3||value.length>24)return [];
 return value.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100))?value:[];
}
function maskShape(e){
 if(e.shape==='custom'){
  const points=validMaskPoints(e.maskPoints);
  return points.length?'polygon('+points.map(p=>p[0]+'% '+p[1]+'%').join(',')+')':'none';
 }
 if(e.shape==='circle')return 'circle(closest-side at 50% 50%)';
 if(e.shape==='ellipse')return 'ellipse(50% 50% at 50% 50%)';
 if(e.shape==='diamond')return 'polygon(50% 0,100% 50%,50% 100%,0 50%)';
 if(e.shape==='hexagon')return 'polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)';
 return 'none';
}
function tile(o){const t=parse(o?.tilesJson);if(!Array.isArray(t.cells))return null;return { ...t,rows:Math.floor(cap(t.rows,1,12)),cols:Math.floor(cap(t.cols,1,12)),gap:cap(t.gap,0,60),cells:t.cells};}
const tileCount=t=>t.rows*t.cols;
function cell(o){const t=tile(o);if(!t)return o;const i=Number(document.getElementById('v71-cell')?.value)||0,c=t.cells[i];return Object.assign({},o,{tilesJson:'',assetId:typeof c==='string'?c:c?.assetId||'',src:'',imageEdit:typeof c==='object'?c?.imageEdit||o.imageEdit:o.imageEdit,objectFit:typeof c==='object'?c?.objectFit||o.objectFit:o.objectFit});}
function writeCell(values){const o=V.mediaContext?.selected();if(!o)return false;const t=tile(o);if(!t)return M.update(values);const i=Math.min(cellIndex,tileCount(t)-1);const old=t.cells[i];t.cells[i]=Object.assign(typeof old==='string'?{assetId:old}:old||{},values);return M.update({tilesJson:JSON.stringify(t)});}
M.adjust=function(k,v){const o=cell(V.mediaContext?.selected());if(!o)return;const e=settings(o);if(!Object.hasOwn(defaults,k))return;if(k==='shape')e[k]=v;else{const n=Number(v);if(!Number.isFinite(n))return;const limits={grayscale:[0,100],sepia:[0,100],blur:[0,12],sharpen:[0,100]};e[k]=limits[k]?cap(n,limits[k][0],limits[k][1]):n;}writeCell({imageEdit:JSON.stringify(e)});};
M.fit=function(value){writeCell({objectFit:value});};
M.clearCell=function(){return writeCell({assetId:'',src:'',image:'',dataUrl:'',imageFileName:''});};
M.resetEdit=function(){writeCell({imageEdit:'{}'});};
M.resetFilters=function(){
 const o=cell(V.mediaContext?.selected());if(!o)return;
 const e=settings(o);
 Object.assign(e,{brightness:100,contrast:100,saturation:100,grayscale:0,sepia:0,blur:0,sharpen:0,hueRotate:0});
 writeCell({imageEdit:JSON.stringify(e)});
};
M.resetCrop=function(){
 const o=cell(V.mediaContext?.selected());if(!o)return;
 const e=settings(o);
 Object.assign(e,{cropX:0,cropY:0,cropW:100,cropH:100});
 writeCell({imageEdit:JSON.stringify(e)});
};
/* TASK-021: replacing an element's library binding leaves frame, crop/mask, and effects intact. */
M.place=function(id,forceNew=false){
 let a=original(id);if(!a)return false;
 const type=V.mediaContext?.current?.()?.type;
 if(type==='page'&&!['project','component'].includes(V.pageEditScope)){
  const pub=publicList().find(item=>item.id===id||item.src===a.src);
  if(!pub){alert('برای درج عکس در قالب سراسری، ابتدا عکس را عمومی کنید.');return false;}
  id=pub.id;a=pub;
 }
 const selected=V.mediaContext?.selected();
 if(!forceNew&&selected?.type==='image'){
  if(!V.mediaContext?.editable?.())return false;
  const part=M.selectedPart(selected),t=tile(selected);
  if(part?.assetId===id&&!part.src&&!part.image&&!part.dataUrl)return true;
  const w=Number(selected.w),h=Number(selected.h);
  const frameW=t?(w-(t.cols-1)*t.gap)/t.cols:w;
  const frameH=t?(h-(t.rows-1)*t.gap)/t.rows:h;
  const imageAspect=Number(a.width)/Number(a.height),frameAspect=frameW/frameH;
  const differs=Number.isFinite(imageAspect)&&imageAspect>0&&Number.isFinite(frameAspect)&&frameAspect>0&&
    Math.abs(imageAspect/frameAspect-1)>0.01;
  // "cover" fills the frame without distorting the new original; user may then choose Fit/Stretch.
  const values={assetId:id,src:'',image:'',dataUrl:'',imageFileName:a.name};
  if(differs&&(!part.objectFit||part.objectFit==='contain'))values.objectFit='cover';
  return writeCell(values);
 }
 return V.mediaContext?.add({assetId:id,src:'',imageFileName:a.name});
};
M.grid=function(k,v){const o=V.mediaContext?.selected(),t=tile(o);if(!t||!['rows','cols','gap'].includes(k))return;const oldRows=t.rows,oldCols=t.cols,oldGap=t.gap;
 if(k==='gap')t.gap=Math.floor(cap(v,0,60));else{const cache={...(t.stash||{})};t.cells.forEach((cell,i)=>{if(cell!=null)cache[Math.floor(i/t.cols)+':'+i%t.cols]=cell;});t[k]=Math.floor(cap(v,1,12));t.cells=Array.from({length:t.rows*t.cols},(_,i)=>cache[Math.floor(i/t.cols)+':'+i%t.cols]||'');for(let r=0;r<t.rows;r++)for(let c=0;c<t.cols;c++)delete cache[r+':'+c];t.stash=cache;}
 delete t.count;t.contract='zero-extra-rows-v1';const bounds=V.mediaContext.bounds(),values={tilesJson:JSON.stringify(t)};if(k!=='gap'){const cellW=Math.max(1,(o.w-(oldCols-1)*oldGap)/oldCols),cellH=Math.max(1,(o.h-(oldRows-1)*oldGap)/oldRows);values.w=Math.min(Math.max(1,bounds.width-o.x),cellW*t.cols+(t.cols-1)*t.gap);values.h=Math.min(Math.max(1,bounds.height-o.y),cellH*t.rows+(t.rows-1)*t.gap);}M.update(values);
};
M.bump=function(axis){const t=tile(V.mediaContext?.selected());if(t)M.grid(axis,t[axis]+1);};
M.countInput=function(input){M.grid(input.dataset.v72Grid,Number(input.value)+(input.dataset.v72Grid==='rows'?1:0));};
/* TASK-020: image/frame editing is now accessible in shared Properties, not the obsolete Library dock. */
M.properties=function(o,off){
 M.selectedPart?.(o); // Reset a previous object's tile selection before showing this inspector.
 const t=tile(o),i=t?Math.max(0,Math.min(t.rows*t.cols-1,cellIndex)):0;
 const raw=t?t.cells[i]:null,part=t?Object.assign({},o,typeof raw==='string'?{assetId:raw}:raw||{}):o;
 const e=settings(part),disabled=off?'disabled':'';
 const change=(k,title,min,max,step=1)=>'<label>'+title+'<input type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+html(Number(e[k]))+'" onchange="V13.media.adjust(\''+k+'\',this.value)" '+disabled+'></label>';
 let out='';
 if(t){
  out+='<fieldset class="v105-image-tiles"><legend>Image Tiles</legend><div class="v13-number-grid"><label>ردیف‌های اضافه<input type="number" min="0" max="11" value="'+(t.rows-1)+'" data-v72-grid="rows" onchange="V13.media.countInput(this)" '+disabled+'></label><label>تعداد ستون<input type="number" min="1" max="12" value="'+t.cols+'" data-v72-grid="cols" onchange="V13.media.countInput(this)" '+disabled+'></label></div><label>فاصلهٔ عکس‌ها (px)<input type="number" min="0" max="60" value="'+t.gap+'" onchange="V13.media.grid(\'gap\',this.value)" '+disabled+'></label><label>ویرایش عکس/Tile شماره<select id="v71-cell" onchange="V13.media.selectCell(this.value)" '+disabled+'>'+Array.from({length:t.rows*t.cols},(_,n)=>'<option value="'+n+'" '+(i===n?'selected':'')+'>'+(n+1)+'</option>').join('')+'</select></label></fieldset>';
 }
 out+='<fieldset class="v105-image-edit"><legend>برش و ماسک تصویر'+(t?' — Tile '+(i+1):'')+'</legend>';
 out+='<div class="toolbar"><button type="button" class="btn" onclick="V13.media.crop()" '+disabled+'>انتخاب ناحیه Crop</button><button type="button" class="btn" onclick="V13.media.editCustomMask()" '+disabled+'>ترسیم ماسک دلخواه</button></div>';
 out+='<div class="v13-number-grid"><div>'+change('zoom','بزرگ‌نمایی (۱ تا ۸)',1,8,.1)+'</div><div>'+change('x','موقعیت افقی (%)',0,100)+'</div><div>'+change('y','موقعیت عمودی (%)',0,100)+'</div></div>';
 out+='<label>شکل ماسک</label><select onchange="V13.media.adjust(\'shape\',this.value)" '+disabled+'>'+[['rectangle','مستطیل'],['circle','دایره'],['ellipse','بیضی'],['diamond','لوزی'],['hexagon','شش‌ضلعی'],['custom','چندضلعی دلخواه']].map(([v,n])=>'<option value="'+v+'" '+(e.shape===v?'selected':'')+'>'+n+'</option>').join('')+'</select>';
 out+='<p class="muted">Crop و ماسک روی کادر اعمال می‌شوند؛ فایل اصلی کتابخانه تغییر نمی‌کند. برای ویرایش رئوس ماسک، «ترسیم ماسک دلخواه» را باز کنید.</p>';
 out+='<div class="toolbar"><button type="button" class="btn" onclick="V13.media.resetCrop()" '+disabled+'>حذف برش Crop</button><button type="button" class="btn" onclick="V13.media.resetEdit()" '+disabled+'>بازنشانی همه ویرایش‌های تصویر</button></div></fieldset>';
 out+='<fieldset class="v113-image-filters"><legend>فیلترهای غیرمخرب تصویر'+(t?' — Tile '+(i+1):'')+'</legend>';
 out+='<div class="v13-number-grid"><div>'+change('brightness','روشنایی (%)',0,200)+'</div><div>'+change('contrast','کنتراست (%)',0,200)+'</div><div>'+change('saturation','اشباع (%)',0,200)+'</div><div>'+change('grayscale','سیاه و سفید (%)',0,100)+'</div><div>'+change('sepia','سپیا (%)',0,100)+'</div><div>'+change('blur','محو تصویر (px)',0,12,.25)+'</div><div>'+change('sharpen','شارپ‌سازی (%)',0,100)+'</div></div>';
 out+='<p class="muted">فیلتر هر تصویر و Tile جداگانه ذخیره می‌شود و فایل اصلی تغییر نمی‌کند. PDF را در اجرای واقعی بررسی کنید.</p><button type="button" class="btn" onclick="V13.media.resetFilters()" '+disabled+'>بازنشانی فقط فیلترها</button></fieldset>';
 return out+ge08Form(ge08Part(o),off);
};
M.controls=function(o){const t=tile(o);if(!t)return '';return '<button type="button" class="v72-tile-plus no-print" data-v72-add="cols" aria-label="افزودن عکس به سمت راست" title="افزودن عکس به راست" style="top:8px;right:8px" '+(t.cols>=12?'disabled':'')+'>+</button><button type="button" class="v72-tile-plus no-print" data-v72-add="rows" aria-label="افزودن ردیف پایین" title="افزودن ردیف پایین" style="bottom:8px;right:8px" '+(t.rows>=12?'disabled':'')+'>+</button>';};
M.tiles=function(){V.mediaContext?.add({name:'Image Tiles',w:220,h:150,tilesJson:JSON.stringify({rows:1,cols:1,gap:8,cells:[],contract:'zero-extra-rows-v1'}),objectFit:'cover'});};
document.addEventListener('pointerdown',event=>{if(event.target.closest('[data-v72-add]')){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('click',event=>{const button=event.target.closest('[data-v72-add]');if(!button)return;event.preventDefault();event.stopImmediatePropagation();if(!button.disabled)M.bump(button.dataset.v72Add);},true);
const ge08Treatment=V.graphicsCore.imageTreatment;
const ge08Tones={
 neutral:{brightness:100,contrast:100,saturation:100,grayscale:0,sepia:0,hueRotate:0,blur:0,sharpen:0},
 mono:{brightness:100,contrast:110,saturation:100,grayscale:100,sepia:0,hueRotate:0,blur:0,sharpen:0},
 warm:{brightness:104,contrast:104,saturation:110,grayscale:0,sepia:26,hueRotate:-9,blur:0,sharpen:0},
 crisp:{brightness:100,contrast:121,saturation:106,grayscale:0,sepia:0,hueRotate:0,blur:0,sharpen:20}
};
function ge08Part(o){
 const part=M.selectedPart?.(o)||o;
 return V.nsp?.resolveImage?.(part,V.nsp.scopeFor?.(o))||part;
}
function ge08Form(part,off){
 const e=settings(part),a=original(part.assetId),known=!!(a?.width&&a?.height);
 const g=ge08Treatment.normalizeGradient(e.gradient)||ge08Treatment.defaultGradient();
 const d=off?'disabled':'',onlyKnown=off||!known?'disabled':'';
 const number=(key,name,value,min,max,disabled=d)=>'<label>'+name+' <input type="number" step="any" min="'+min+'" max="'+max+'" value="'+html(value)+'" data-ge08-field="'+key+'" '+disabled+'></label>';
 const editStop=(s,i)=>'<div data-ge08-stop><label>رنگ <input type="color" value="'+html(s.color)+'" data-ge08-color '+onlyKnown+'></label>'+
  '<label>موقعیت % <input type="number" min="0" max="100" step="any" value="'+s.position+'" data-ge08-position '+onlyKnown+'></label>'+
  '<label>آلفا <input type="number" min="0" max="1" step="any" value="'+s.opacity+'" data-ge08-opacity '+onlyKnown+'></label>'+
  '<button class="btn" type="button" data-ge08-action="delete-stop" '+(g.stops.length<=2?'disabled':onlyKnown)+' aria-label="حذف ایستگاه '+(i+1)+'">−</button></div>';
 return '<details class="ge08-panel no-print" data-ge08-panel><summary>Image Editor · رنگ / Gradient و Crop دقیق</summary>'+
  '<label>پیش‌تنظیم <select aria-label="پیش‌تنظیم" data-ge08-field="preset" '+d+'><option value="">دستی</option><option value="neutral">خنثی</option><option value="mono">تک‌رنگ</option><option value="warm">گرم</option><option value="crisp">واضح</option></select></label>'+
  number('hueRotate','چرخش فام (°)',e.hueRotate||0,-180,180)+
  '<div class="ge08-crop">'+[['cropX','Crop X %',0,99],['cropY','Crop Y %',0,99],['cropW','عرض Crop %',1,100],['cropH','ارتفاع Crop %',1,100]]
   .map(([k,n,lo,hi])=>number(k,n,e[k],lo,hi)).join('')+'</div>'+
  '<label><input type="checkbox" data-ge08-field="enabled" '+(e.gradient?'checked':'')+' '+onlyKnown+'> لایهٔ Gradient</label>'+
  number('angle','زاویه (°)',g.angle,-360,360,onlyKnown)+'<div data-ge08-stops>'+g.stops.map(editStop).join('')+'</div>'+
  '<button type="button" class="btn" data-ge08-action="add-stop" '+(g.stops.length>=8?'disabled':onlyKnown)+'>+ ایستگاه</button>'+
  '<p class="muted">'+(known?'Gradient در محدودهٔ آلفای تصویر و Crop اعمال می‌شود.':'ابعاد منبع ثبت نشده؛ Gradient برای این تصویر پیش‌نمایش نمی‌شود.')+'</p>'+
  '<div class="toolbar"><button type="button" class="btn" data-ge08-action="compare" '+d+'>قبل / بعد بدون ذخیره</button>'+
  '<button type="button" class="btn primary" data-ge08-action="apply" '+d+'>اعمال غیرمخرب</button>'+
  '<button type="button" class="btn" data-ge08-action="reset-mask" '+d+'>حذف فقط ماسک</button></div>'+
  '<small data-ge08-status role="status"></small></details>';
}
function ge08Read(panel,part){
 const current=settings(part),value=key=>panel.querySelector('[data-ge08-field="'+key+'"]')?.valueAsNumber;
 const e={...current};
 const x=value('cropX'),y=value('cropY'),w=value('cropW'),h=value('cropH'),hue=value('hueRotate');
 if(![x,y,w,h].every(Number.isFinite)||x<0||x>99||y<0||y>99||w<1||h<1||x+w>100||y+h>100)
  throw Error('محدودهٔ برش باید کاملاً داخل تصویر باشد.');
 if(!Number.isFinite(hue)||hue< -180||hue>180)throw Error('زاویهٔ فام باید بین منفی ۱۸۰ و مثبت ۱۸۰ درجه باشد.');
 const preset=ge08Tones[panel.querySelector('[data-ge08-field="preset"]')?.value];
 if(preset)Object.assign(e,preset);
 Object.assign(e,{cropX:x,cropY:y,cropW:w,cropH:h,hueRotate:preset?preset.hueRotate:hue});
 const enabled=panel.querySelector('[data-ge08-field="enabled"]');
 if(!enabled.disabled){
  if(enabled.checked){
   const stops=Array.from(panel.querySelectorAll('[data-ge08-stop]')).map(row=>({
    position:row.querySelector('[data-ge08-position]').valueAsNumber,color:row.querySelector('[data-ge08-color]').value,
    opacity:row.querySelector('[data-ge08-opacity]').valueAsNumber}));
   e.gradient=ge08Treatment.normalizeGradient({angle:value('angle'),stops});
  }else delete e.gradient;
 }
 return e;
}
function ge08Compare(part,pending){
 const originalPart={...part,objectFit:'contain',imageEdit:'{}',vectorClipEnabled:false};
 const dialog=document.createElement('dialog');dialog.className='ge08-dialog no-print';
 const before=frame(originalPart),after=frame({...part,imageEdit:JSON.stringify(pending)});
 dialog.innerHTML='<h3>مقایسهٔ تصویر، بدون ذخیره</h3><div class="ge08-compare">'+
  '<figure><div>'+before+'</div><figcaption>اصل (Fit، بدون افکت)</figcaption></figure>'+
  '<figure><div>'+after+'</div><figcaption>پیشنهاد در کادر</figcaption></figure></div>'+
  '<form method="dialog"><button class="btn">بستن</button></form>';
 // Fit each comparison frame to the same document aspect ratio. The
 // ordinary editor frame still uses its actual dimensions; these are previews.
 const width=Math.max(1,Number(part.w)||220),height=Math.max(1,Number(part.h)||150),ratio=width/height;
 if(Number.isFinite(ratio)&&ratio>0){
  for(const preview of dialog.querySelectorAll('.ge08-compare > figure > div')){
   preview.style.width='min(100%, '+(320*ratio)+'px, '+(45*ratio)+'vh)';
   preview.style.height='auto';preview.style.aspectRatio=width+' / '+height;preview.style.marginInline='auto';
   const vector=preview.querySelector('svg[role="img"][viewBox]');
   if(vector)vector.setAttribute('preserveAspectRatio','xMidYMid meet');
  }
 }
 document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 try{dialog.showModal();}catch(error){dialog.remove();throw error;}
}
document.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-ge08-action]'),panel=button?.closest('[data-ge08-panel]');
 const o=V.mediaContext?.selected?.();
 if(!button||button.disabled||!panel||o?.type!=='image'||!V.mediaContext?.editable?.())return;
 event.preventDefault();event.stopPropagation();
 const status=panel.querySelector('[data-ge08-status]'),action=button.dataset.ge08Action;
 try{
  const stops=panel.querySelector('[data-ge08-stops]');
  if(action==='add-stop'||action==='delete-stop'){
   if(action==='delete-stop'){if(stops.children.length>2)button.closest('[data-ge08-stop]').remove();}
   else if(stops.children.length<8){
    const row=stops.lastElementChild.cloneNode(true);
    // A live translated row can be cloned. Restore only generated label
    // text before insertion so the existing locale bridge tracks its source.
    for(const [field,caption] of [['color','رنگ '],['position','موقعیت % '],['opacity','آلفا ']]){
     const label=row.querySelector('[data-ge08-'+field+']')?.closest('label');
     if(label?.firstChild?.nodeType===3)label.firstChild.data=caption;
    }
    row.querySelector('[data-ge08-position]').value='100';stops.append(row);
   }
   Array.from(stops.children).forEach((row,index)=>{
    const remove=row.querySelector('[data-ge08-action="delete-stop"]');
    if(remove){remove.disabled=stops.children.length<=2;remove.setAttribute('aria-label','حذف ایستگاه '+(index+1));}
   });
   panel.querySelector('[data-ge08-action="add-stop"]').disabled=stops.children.length>=8;
   return;
  }
  const part=ge08Part(o),context=V.mediaContext.capture(),owner=state,index=cellIndex;
  if(action==='reset-mask'){
   const e={...settings(part),shape:'rectangle',radius:0};delete e.maskPoints;
   if(owner===state&&V.mediaContext.matches(context)&&index===cellIndex)writeCell({imageEdit:JSON.stringify(e)});
   return;
  }
  const pending=ge08Read(panel,part);
  if(action==='compare'){ge08Compare(part,pending);return;}
  if(action==='apply'&&owner===state&&V.mediaContext.matches(context)&&index===cellIndex){
   if(writeCell({imageEdit:JSON.stringify(pending)})!==true&&status.isConnected)status.textContent='ویرایش ذخیره نشد؛ وضعیت پروژه را بررسی کنید.';
  }
 }catch(error){status.textContent=String(error.message||error);}
},true);
function ge08Gradient(e,w,h){
 const g=ge08Treatment.gradientLine(e.gradient,w,h);
 if(!g)return {defs:'',open:'',close:''};
 const id='ge08-ramp-'+uid(),filter=id+'-filter',rect=id+'-rect';
 // Porter-Duff source-atop retains SourceGraphic alpha (including partial alpha).
 // A browser unable to sample the internal ramp keeps SourceGraphic unclobbered.
 const defs='<linearGradient id="'+id+'" gradientUnits="userSpaceOnUse" x1="'+g.x1+'" y1="'+g.y1+
  '" x2="'+g.x2+'" y2="'+g.y2+'">'+g.stops.map(s=>'<stop offset="'+s.offset+'" stop-color="'+s.color+'" stop-opacity="'+s.opacity+'"/>').join('')+
  '</linearGradient><rect id="'+rect+'" width="'+w+'" height="'+h+'" fill="url(#'+id+')"/>'+
  '<filter id="'+filter+'" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="'+w+'" height="'+h+
  '" color-interpolation-filters="sRGB"><feImage href="#'+rect+'" x="0" y="0" width="'+w+'" height="'+h+
  '" preserveAspectRatio="none" result="ramp"/><feComposite in="ramp" in2="SourceGraphic" operator="atop"/></filter>';
 return {defs,open:'<g filter="url(#'+filter+')">',close:'</g>'};
}

/* TASK-029: shared non-destructive image and print filters; sharpening uses local SVG kernel. */
function v113FilterCss(e,id){
 return 'brightness('+cap(e.brightness,0,200,100)+'%) contrast('+cap(e.contrast,0,200,100)+'%) saturate('+cap(e.saturation,0,200,100)+'%) grayscale('+cap(e.grayscale,0,100)+'%) sepia('+cap(e.sepia,0,100)+'%) blur('+cap(e.blur,0,12)+'px)'+(e.hueRotate?' hue-rotate('+cap(e.hueRotate,-180,180,0)+'deg)':'')+(id?' url(#'+id+')':'');
}
function v113SharpenDefs(e,id){
 if(!id)return '';
 const k=cap(e.sharpen,0,100)/100,kernel=[0,-k,0,-k,1+4*k,-k,0,-k,0].map(n=>Number(n.toFixed(3))).join(' ');
 return '<filter id="'+id+'" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feConvolveMatrix order="3" kernelMatrix="'+kernel+'" divisor="1" edgeMode="duplicate" preserveAlpha="true"/></filter>';
}
function frame(o,editorChrome=false){const a=original(o.assetId),src=safe(a?.src||o.src||o.image||o.dataUrl),e=settings(o);const x=cap(e.cropX,0,99),y=cap(e.cropY,0,99),w=cap(e.cropW,1,100-x,100-x),ht=cap(e.cropH,1,100-y,100-y);let clip=maskShape(e);const sharpId=cap(e.sharpen,0,100)>0?'v113-sharp-'+uid():'';return '<div style="position:relative;width:100%;height:100%;overflow:hidden;border-radius:'+cap(e.radius,0,500)+'px;clip-path:'+clip+'"'+(o.assetId&&!src?' data-print-missing-image="true"':'')+'>'+(sharpId?'<svg aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs>'+v113SharpenDefs(e,sharpId)+'</defs></svg>':'')+(src?'<div style="position:absolute;width:'+10000/w+'%;height:'+10000/ht+'%;left:'+(-x*100/w)+'%;top:'+(-y*100/ht)+'%"><img draggable="false" alt="'+html(o.alt||a?.name||'تصویر')+'" src="'+html(src)+'" style="display:block;width:100%;height:100%;object-fit:'+(['contain','cover','fill','none'].includes(o.objectFit)?o.objectFit:'contain')+';object-position:'+cap(e.x,0,100,50)+'% '+cap(e.y,0,100,50)+'%;transform:scale('+cap(e.zoom,1,8,1)+');filter:'+v113FilterCss(e,sharpId)+';"></div>':'<span class="v13-image-placeholder"'+(editorChrome?' data-pb-editor-image-empty':'')+'>تصویر انتخاب نشده</span>')+'</div>';}
const viewportFrame=frame;
frame=function(o,editorChrome=false){
 const a=original(o.assetId),src=safe(a?.src||o.src||o.image||o.dataUrl);
 if(!src||!a?.width||!a?.height)return viewportFrame(o,editorChrome);
 const e=settings(o),bw=Math.max(1,Number(o.w)||220),bh=Math.max(1,Number(o.h)||150),shape=maskShape(e),clip='v72clip-'+uid();
 const sample=ge08Treatment.sample(a,e,bw,bh,o.objectFit||'contain');
 if(!sample)return viewportFrame(o,editorChrome);
 const {cropX,cropY,x,y,cw,ch,sx,sy,dx,dy,zoom}=sample,sharpId=cap(e.sharpen,0,100)>0?'v113-sharp-'+uid():'';
 const grade=ge08Gradient(e,bw,bh),vectorClip=window.NSPIllustrator.clipDefs(o.vectorClipEnabled===false?[]:o.vectorClips,bw,bh);
 return '<div style="position:relative;width:100%;height:100%;overflow:hidden;border-radius:'+cap(e.radius,0,500)+'px;clip-path:'+shape+
  '"><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+html(o.alt||a.name)+'" width="100%" height="100%" viewBox="0 0 '+bw+' '+bh+
  '" preserveAspectRatio="none" style="display:block;overflow:hidden;transform:scale('+zoom+');transform-origin:'+x+'% '+y+'%;filter:'+v113FilterCss(e,sharpId)+
  '"><defs>'+vectorClip.defs+v113SharpenDefs(e,sharpId)+grade.defs+'<clipPath id="'+clip+'"><rect width="'+cw+'" height="'+ch+
  '"/></clipPath></defs>'+vectorClip.open+grade.open+'<g transform="translate('+dx+' '+dy+') scale('+sx+' '+sy+')"><g clip-path="url(#'+clip+
  ')"><image href="'+html(src)+'" x="'+(-a.width*cropX/100)+'" y="'+(-a.height*cropY/100)+'" width="'+a.width+'" height="'+a.height+
  '"/></g></g>'+grade.close+vectorClip.close+'</svg></div>';
};
M.markup=function(o,editorChrome=false){const t=tile(o);if(!t)return frame(o,editorChrome);return '<div style="display:grid;direction:ltr;width:100%;height:100%;grid-template-columns:repeat('+t.cols+',minmax(0,1fr));grid-template-rows:repeat('+t.rows+',minmax(0,1fr));gap:'+t.gap+'px">'+Array.from({length:tileCount(t)},(_,i)=>{const c=t.cells[i];return '<div style="min-width:0;min-height:0;overflow:hidden">'+frame(Object.assign({},o,{src:'',image:'',dataUrl:'',assetId:'',tilesJson:'',w:Math.max(1,(o.w-(t.cols-1)*t.gap)/t.cols),h:Math.max(1,(o.h-(t.rows-1)*t.gap)/t.rows)},typeof c==='string'?{assetId:c}:c||{}),editorChrome)+'</div>';}).join('')+'</div>';};
M.panel=function(){syncHistory();const context=V.mediaContext?.capture(),owner=JSON.stringify([context?.context,context?.token]);if(owner!==cellOwner){cellOwner=owner;cellIndex=0;}const raw=V.mediaContext?.selected(),t=tile(raw);if(t)cellIndex=Math.min(cellIndex,tileCount(t)-1);const o=raw?.type==='image'?cell(raw):null,e=settings(o);return '<div class="v72-library"><label>افزودن تصاویر<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onchange="V13.media.importFiles(this)"></label><div class="toolbar"><button class="btn" onclick="V13.media.tiles()">+ Image Tiles</button><button class="btn" onclick="V13.media.libraryUndo(false)" '+(!past.length?'disabled':'')+'>Undo کتابخانه</button><button class="btn" onclick="V13.media.libraryUndo(true)" '+(!future.length?'disabled':'')+'>Redo کتابخانه</button></div><label>جست‌وجوی تصویر<input oninput="V13.media.search(this.value)" placeholder="نام فایل"></label><div class="v72-asset-grid">'+list().map(a=>'<article data-v72-name="'+html(a.name)+'"><button class="btn" onclick="V13.media.place(\''+a.id+'\')"><img loading="lazy" src="'+html(safe(a.thumbnail||a.src))+'" alt="'+html(a.name)+'"><span>'+html(a.name)+'</span></button><small>'+Number(a.width||0)+' × '+Number(a.height||0)+'</small><div class="toolbar"><button class="btn" onclick="V13.media.place(\''+a.id+'\',true)">درج جدید</button><button class="btn" onclick="V13.media.rename(\''+a.id+'\')">نام</button><button class="btn" onclick="V13.media.replaceAsset(\''+a.id+'\')">ورود نسخهٔ مستقل</button><button class="btn" onclick="V13.media.downloadOriginal(\''+a.id+'\')">اصل فایل</button><button class="btn danger" onclick="V13.media.remove(\''+a.id+'\')">حذف</button></div></article>').join('')+'</div>'+(o?'<fieldset '+(!V.mediaContext?.editable()?'disabled':'')+' style="border:0;padding:0"><hr><b>ویرایش تصویر انتخاب‌شده</b>'+(t?'<p>Tile Count: '+(t.rows-1)+' × '+t.cols+' — '+t.rows*t.cols+' عکس. تعداد را از Properties یا + روی بوم تغییر دهید.</p><label>Tile مقصد (از بالا چپ)<select id="v71-cell" onchange="V13.media.selectCell(this.value)">'+Array.from({length:t.rows*t.cols},(_,i)=>'<option value="'+i+'" '+(i===cellIndex?'selected':'')+'>'+ (i+1)+'</option>').join('')+'</select></label>':'')+'<label>نمایش<select onchange="V13.media.fit(this.value)">'+[['contain','Fit'],['cover','Fill'],['fill','Stretch'],['none','Original scale']].map(([v,n])=>'<option value="'+v+'" '+((o.objectFit||'contain')===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button class="btn" onclick="V13.media.crop()">Crop — انتخاب ناحیه</button><button class="btn" onclick="V13.media.clearCell()">پاک‌کردن تصویر</button>'+Object.entries({zoom:'Zoom / Scale',x:'Position X (%)',y:'Position Y (%)',brightness:'Brightness',contrast:'Contrast',saturation:'Saturation',radius:'شعاع قاب (px)'}).map(([k,n])=>'<label>'+n+'<input type="number" value="'+Number(e[k])+'" step="'+(k==='zoom'?'.1':'1')+'" onchange="V13.media.adjust(\''+k+'\',this.value)"></label>').join('')+'<label>شکل قاب<select onchange="V13.media.adjust(\'shape\',this.value)">'+[['rectangle','مستطیل'],['ellipse','بیضی'],['diamond','لوزی'],['hexagon','شش‌ضلعی']].map(([v,n])=>'<option value="'+v+'" '+(e.shape===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button class="btn" onclick="V13.media.resetEdit()">بازنشانی Crop و فیلترها</button></fieldset>':'<p class="muted">یک تصویر را برای درج انتخاب کنید. انتخاب یک عنصر تصویری، جایگزینی و ویرایش آن را فعال می‌کند.</p>')+'</div>';};

const v79OriginalLibraryPanel=M.panel;
M.panel=function(){
 const base=v79OriginalLibraryPanel();
 const section='<section class="v79-public-panel"><h3>تصاویر عمومی</h3>'+
  (publicList().length?'<div class="v72-asset-grid">'+publicList().map(a=>
    '<article data-v72-name="'+html(a.name||'')+'"><button class="btn" onclick="V13.media.place(\''+a.id+'\')"><img loading="lazy" src="'+html(safe(a.thumbnail||a.src))+'" alt="'+html(a.name)+'"><span>'+html(a.name)+'</span></button>'+
    '<button class="btn" onclick="V13.media.addPublicToProject(\''+a.id+'\')">افزودن به کتابخانه پروژه</button></article>').join('')+'</div>':'<p>هنوز تصویر عمومی وجود ندارد.</p>')+
  '</section>';
 return base.slice(0,-6)+section+'</div>';
};

/* V81: contextual library chooser for Image objects; no filesystem dialog on replace. */
let v81Picker=null;
M.closePicker=function(){
 if(!v81Picker)return;
 const p=v81Picker;document.removeEventListener('keydown',p.keyHandler,true);p.overlay.remove();v81Picker=null;
 if(p.focus?.isConnected)p.focus.focus();
};
M.openPicker=function(options={}){
 const context=V.mediaContext?.capture?.(),current=V.mediaContext?.selected?.();
 if(!context?.context||!V.mediaContext?.editable?.()||(options.replaceOnly&&current?.type!=='image'))return;
 M.closePicker();
 const editorType=V.mediaContext?.current?.()?.type,onlyPublic=editorType!=='page'||!['project','component'].includes(V.pageEditScope),ownerState=state;
 const overlay=document.createElement('div');overlay.className='v81-picker-backdrop';
 const panel=document.createElement('section');panel.className='v81-picker-dialog';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','انتخاب تصویر از کتابخانه');
 overlay.appendChild(panel);
 let tab=onlyPublic?'public':'project';
 const focus=document.activeElement;
 const keyHandler=event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();M.closePicker();return;}
  if(event.key!=='Tab')return;
  const buttons=Array.from(panel.querySelectorAll('button:not(:disabled),input:not(:disabled)'));
  const first=buttons[0],last=buttons[buttons.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 };
 v81Picker={overlay,panel,keyHandler,focus};
 function draw(){
  const assets=tab==='public'?publicList():list();
  panel.innerHTML='<div class="v81-picker-heading"><strong>انتخاب تصویر از کتابخانه</strong><button class="btn" type="button" data-v81-close>بستن</button></div>'+
   '<p class="muted">پروژه: '+html(state.activeWorkspaceName||state.title)+(onlyPublic?' · قالب سراسری فقط تصویر عمومی می‌پذیرد.':' · تعویض تصویر اندازه و موقعیت کادر را حفظ می‌کند.')+'</p>'+
   '<div class="toolbar" role="tablist"><button class="btn '+(tab==='public'?'primary':'')+'" role="tab" aria-selected="'+(tab==='public')+'" data-v81-tab="public">عمومی ('+publicList().length+')</button>'+
   (onlyPublic?'':'<button class="btn '+(tab==='project'?'primary':'')+'" role="tab" aria-selected="'+(tab==='project')+'" data-v81-tab="project">اختصاصی این پروژه ('+list().length+')</button>')+'</div>'+
   (onlyPublic&&tab==='project'?'<p class="muted">برای قالب عمومی صفحه، ابتدا تصویر خصوصی را عمومی کنید.</p>':'')+
   '<label>جست‌وجوی تصاویر<input type="search" data-v81-search placeholder="نام تصویر"></label>'+
   (assets.length?'<div class="v81-picker-grid">'+assets.map(a=>
      '<button class="v81-picker-item" type="button" data-v81-asset="'+html(a.id)+'" '+(onlyPublic&&tab==='project'?'disabled':'')+'>'+
      '<img loading="lazy" alt="" src="'+html(safe(a.thumbnail||a.src))+'"><span>'+html(a.name||'تصویر')+'</span></button>').join('')+'</div>':
      '<p class="muted">در این کتابخانه تصویری وجود ندارد. تصاویر را از بخش تصاویر پروژه یا کتابخانه عمومی اضافه کنید.</p>');
 }
 overlay.addEventListener('click',async event=>{
  if(event.target===overlay||event.target.closest('[data-v81-close]')){M.closePicker();return;}
  const tabButton=event.target.closest('[data-v81-tab]');
  if(tabButton){if(onlyPublic&&tabButton.dataset.v81Tab==='project')return;tab=tabButton.dataset.v81Tab;draw();panel.querySelector('[data-v81-tab="'+tab+'"]')?.focus();return;}
  const assetButton=event.target.closest('[data-v81-asset]');
  if(!assetButton||assetButton.disabled)return;
  if(state!==ownerState||!V.mediaContext?.matches?.(context)||!V.mediaContext?.editable?.()){
   M.closePicker();alert('پروژه یا عنصر تغییر کرده است؛ لطفاً دوباره انتخاب کنید.');return;
  }
  const id=assetButton.dataset.v81Asset;
  if(!(tab==='public'?publicList():list()).some(a=>a.id===id))return;
  if(options.replaceOnly&&V.mediaContext?.selected?.()?.type!=='image'){M.closePicker();return;}
  const p=v81Picker;if(!p||p.applying)return;p.applying=true;
  try{const applied=await M.place(id,false,()=>v81Picker===p&&overlay.isConnected);
   if(applied!==false&&v81Picker===p)M.closePicker();
  }finally{p.applying=false;}
 });
 overlay.addEventListener('input',event=>{
  if(!event.target.matches('[data-v81-search]'))return;
  const q=event.target.value.toLocaleLowerCase();
  panel.querySelectorAll('[data-v81-asset]').forEach(el=>{el.hidden=!el.textContent.toLocaleLowerCase().includes(q);});
 });
 document.body.appendChild(overlay);document.addEventListener('keydown',keyHandler,true);
 draw();panel.querySelector('[data-v81-search]')?.focus();
};
M.importPublicFiles=async function(input,collection='images'){
 if(busy||!v329CanMutate())return false;
 const files=Array.from(input.files||[]);input.value='';
 if(!files.length||!confirm(collection==='hotel-logo'?'لوگوها به کتابخانهٔ مشترک لوگوهای هتل‌ها افزوده می‌شوند. ادامه می‌دهید؟':'تصاویر به کتابخانهٔ مشترک افزوده می‌شوند. ادامه می‌دهید؟'))return false;
 busy=true;
 try{
  const owner=state,before=publicList(),beforeStamp=JSON.stringify(before),items=[],reactivated=new Set();
  const kind=collection==='hotel-logo'?'hotel-logo':'images';
  // V337-PUB-01: preparation never mutates the shared catalog; only an attributable receipt may undo publication.
  for(const file of files){
   const asset=await prepare(file);
   if(owner!==state||publicList()!==before)throw Error('پروژه یا کتابخانهٔ عمومی در حین ورود تصویر تغییر کرد.');
   const existing=before.concat(items).find(a=>(a.catalogKind||'images')===kind&&a.src===asset.src);
   if(!existing){
    asset.public=true;asset.catalogKind=kind;asset.publishedAt=new Date().toISOString();items.push(asset);
   }else if(existing.catalogArchived)reactivated.add(existing.id);
  }
  if(state!==owner||publicList()!==before||JSON.stringify(before)!==beforeStamp)throw Error('کتابخانه در زمان آماده‌سازی تصاویر تغییر کرد؛ دوباره تلاش کنید.');
  if(!v329CanMutate())return false;
  if(!items.length&&!reactivated.size)return true;
  const allocated=[];
  for(const asset of items){asset.id=v339PublicImageId(allocated);allocated.push(asset.id);}
  owner.globalImageLibrary=before.map(a=>reactivated.has(a.id)?{...a,catalogArchived:false}:a).concat(items);
  if(!await v329PersistChange(owner,()=>{owner.globalImageLibrary=before;}))return false;
  return await v329AfterCommit(owner,()=>render());
 }catch(error){alert(String(error?.message||error));return false;}
 finally{busy=false;}
};
M.search=function(q){document.querySelectorAll('[data-v72-name]').forEach(a=>a.hidden=!a.dataset.v72Name.toLocaleLowerCase().includes(q.toLocaleLowerCase()));};
let cellIndex=0,cellOwner='';
M.selectCell=function(i){const t=tile(V.mediaContext?.selected());cellIndex=Math.max(0,Math.min(t?t.rows*t.cols-1:0,Number(i)||0));render();};
M.refreshPanel=function(){const host=document.querySelector('.v72-library');if(host)host.outerHTML=M.panel();};
// Use persistent cell selection even while controls are rebuilt.

cell=function(o){const t=tile(o);if(!t)return o;const c=t.cells[cellIndex];return Object.assign({},o,{tilesJson:'',assetId:typeof c==='string'?c:c?.assetId||'',src:'',imageEdit:typeof c==='object'?c?.imageEdit||o.imageEdit:o.imageEdit,objectFit:typeof c==='object'?c?.objectFit||o.objectFit:o.objectFit});};
M.selectedPart=function(o){
 const capture=V.mediaContext?.capture?.(),owner=JSON.stringify([capture?.context,capture?.token]);
 if(owner!==cellOwner){cellOwner=owner;cellIndex=0;}
 return cell(o);
};
M.isTiled=o=>!!tile(o);
M.placeTileIndex=function(){
 const o=V.mediaContext?.selected?.(),t=tile(o);
 if(!t)return null;
 M.selectedPart(o);
 return Math.min(cellIndex,tileCount(t)-1);
};

/* TASK-020: editable polygon with draggable vertices; edits are per-image or per-tile. */
M.editCustomMask=function(){
 const selected=V.mediaContext?.selected();
 if(!selected||selected.type!=='image'||!V.mediaContext?.editable?.())return;
 const token=V.mediaContext.capture(),targetCell=cellIndex,o=cell(selected);
 const a=original(o.assetId),src=safe(a?.src||o.src||o.image||o.dataUrl);
 if(!src){alert('ابتدا برای این تصویر یا Tile عکس انتخاب کنید.');return;}
 const e=settings(o);
 let points=validMaskPoints(e.maskPoints).map(p=>p.slice());
 if(!points.length)points=[[10,10],[90,10],[90,90],[10,90]];
 const dialog=document.createElement('dialog');
 dialog.className='v72-crop v105-mask-dialog';
 dialog.innerHTML='<h3>ماسک چندضلعی دلخواه</h3><p>رئوس را بکشید یا برای افزودن رأس روی تصویر کلیک کنید. برای رسم شکل جدید «پاک‌کردن نقاط» را بزنید.</p>'+
  '<div class="v105-mask-stage" style="aspect-ratio:'+Math.max(1,Number(o.w)||220)+' / '+Math.max(1,Number(o.h)||150)+'">'+
  '<div class="v105-mask-preview">'+frame(Object.assign({},o,{imageEdit:JSON.stringify(Object.assign({},e,{shape:'rectangle'}))}))+'</div>'+
  '<svg viewBox="0 0 100 100" preserveAspectRatio="none" data-pb-mask-vertices aria-label="رئوس ماسک"><polygon></polygon><g></g></svg></div>'+
  '<p data-v105-mask-count></p><div class="toolbar"><button class="btn" data-back>حذف آخرین رأس</button><button class="btn" data-clear>پاک‌کردن نقاط</button><button class="btn primary" data-apply>اعمال ماسک</button><button class="btn" data-cancel>انصراف</button></div>';
 document.body.appendChild(dialog);dialog.showModal();
 const stage=dialog.querySelector('.v105-mask-stage'),poly=stage.querySelector('polygon'),dots=stage.querySelector('g'),count=dialog.querySelector('[data-v105-mask-count]');
 const clamp100=n=>Math.max(0,Math.min(100,n));
 const location=ev=>{const r=stage.getBoundingClientRect();return [clamp100((ev.clientX-r.left)/r.width*100),clamp100((ev.clientY-r.top)/r.height*100)];};
 let active=null;
 function redraw(){
  poly.setAttribute('points',points.map(p=>p.join(',')).join(' '));
  dots.innerHTML=points.map((p,i)=>'<circle data-v105-vertex="'+i+'" cx="'+p[0]+'" cy="'+p[1]+'" r="2.5"/>').join('');
  count.dataset.pbMaskVertexCount=String(points.length);
  count.textContent=points.length+' نقطه از حداکثر ۲۴ — حداقل ۳ نقطه لازم است.';
  dialog.querySelector('[data-apply]').disabled=points.length<3;
 }
 stage.addEventListener('pointerdown',ev=>{
  if(ev.button!==0)return;
  const hit=ev.target.closest?.('[data-v105-vertex]');
  if(hit)active=Number(hit.dataset.v105Vertex);
  else if(points.length<24){points.push(location(ev));active=points.length-1;}
  else return;
  stage.setPointerCapture(ev.pointerId);redraw();ev.preventDefault();
 });
 stage.addEventListener('pointermove',ev=>{if(active===null)return;points[active]=location(ev);redraw();});
 const stop=()=>{active=null;};stage.addEventListener('pointerup',stop);stage.addEventListener('pointercancel',stop);
 dialog.querySelector('[data-back]').onclick=()=>{points.pop();redraw();};
 dialog.querySelector('[data-clear]').onclick=()=>{points=[];redraw();};
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 dialog.querySelector('[data-apply]').onclick=()=>{
  if(!V.mediaContext.matches(token)){alert('عنصر یا صفحهٔ مقصد تغییر کرده است؛ ماسک اعمال نشد.');dialog.close();return;}
  if(!validMaskPoints(points).length)return;
  cellIndex=targetCell;
  if(writeCell({imageEdit:JSON.stringify(Object.assign({},e,{shape:'custom',maskPoints:points}))}))dialog.close();
  else alert('امکان ثبت ماسک در عنصر انتخاب‌شده وجود ندارد.');
 };
 redraw();
};

M.crop=async function(){const selected=V.mediaContext?.selected();if(!selected||selected.type!=='image')return;const token=V.mediaContext.capture(),targetCell=cellIndex,o=cell(selected),a=original(o.assetId),src=safe(a?.src||o.src||o.image||o.dataUrl);if(!src)return alert('ابتدا تصویر انتخاب کنید.');const dialog=document.createElement('dialog');dialog.className='v72-crop';dialog.innerHTML='<h3>Crop</h3><p>روی تصویر بکشید تا ناحیهٔ برش تعیین شود؛ دستگیره‌ها اندازه را تغییر می‌دهند.</p><div class="v72-crop-stage"><img draggable="false" src="'+html(src)+'"><div class="v72-crop-box"><i data-corner="nw"></i><i data-corner="ne"></i><i data-corner="sw"></i><i data-corner="se"></i></div></div><div class="toolbar"><button class="btn primary" data-apply>اعمال</button><button class="btn" data-reset>کل تصویر</button><button class="btn" data-cancel>انصراف</button></div>';document.body.appendChild(dialog);dialog.showModal();const stage=dialog.querySelector('.v72-crop-stage'),box=dialog.querySelector('.v72-crop-box'),e=settings(o);let rect={x:cap(e.cropX,0,99),y:cap(e.cropY,0,99),w:cap(e.cropW,1,100-cap(e.cropX,0,99)),h:cap(e.cropH,1,100-cap(e.cropY,0,99))},drag=null;const draw=()=>{box.style.cssText='left:'+rect.x+'%;top:'+rect.y+'%;width:'+rect.w+'%;height:'+rect.h+'%';};draw();stage.onpointerdown=ev=>{const r=stage.getBoundingClientRect(),x=cap((ev.clientX-r.left)/r.width*100,0,100),y=cap((ev.clientY-r.top)/r.height*100,0,100);drag={x,y,rect:{...rect},corner:ev.target.dataset.corner,move:ev.target===box};stage.setPointerCapture(ev.pointerId);ev.preventDefault();};stage.onpointermove=ev=>{if(!drag)return;const r=stage.getBoundingClientRect(),x=cap((ev.clientX-r.left)/r.width*100,0,100),y=cap((ev.clientY-r.top)/r.height*100,0,100),d=drag.rect;if(drag.move)rect={...d,x:cap(d.x+x-drag.x,0,100-d.w),y:cap(d.y+y-drag.y,0,100-d.h)};else{const ax=drag.corner?(drag.corner.includes('w')?d.x+d.w:d.x):drag.x,ay=drag.corner?(drag.corner.includes('n')?d.y+d.h:d.y):drag.y;rect={x:Math.min(ax,x),y:Math.min(ay,y),w:Math.max(1,Math.abs(x-ax)),h:Math.max(1,Math.abs(y-ay))};rect.x=Math.min(rect.x,99);rect.y=Math.min(rect.y,99);rect.w=Math.min(rect.w,100-rect.x);rect.h=Math.min(rect.h,100-rect.y);}draw();};stage.onpointerup=stage.onpointercancel=()=>drag=null;dialog.querySelector('[data-reset]').onclick=()=>{rect={x:0,y:0,w:100,h:100};draw();};dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-apply]').onclick=()=>{if(!V.mediaContext.matches(token)){alert('عنصر مقصد تغییر کرده است؛ برش اعمال نشد.');dialog.close();return;}cellIndex=targetCell;const value={...e,cropX:rect.x,cropY:rect.y,cropW:rect.w,cropH:rect.h};writeCell({imageEdit:JSON.stringify(value)});dialog.close();};};
const style=document.createElement('style');style.textContent='.v72-tile-plus{position:absolute;z-index:8;width:28px;height:28px;border:1px solid white;border-radius:50%;background:#087b80;color:white;font-size:22px;line-height:22px;cursor:pointer;pointer-events:auto}.v72-tile-plus:disabled{opacity:.4;cursor:default}.v72-asset-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.v72-asset-grid article{min-width:0;border:1px solid #d6e2e7;padding:4px;border-radius:6px}.v72-asset-grid article>button{width:100%;overflow-wrap:anywhere}.v72-asset-grid img{width:100%;height:80px;object-fit:contain}.v72-asset-grid small{display:block}.v72-asset-grid .btn{font-size:10px;padding:4px}.v72-crop{max-width:80vw;width:680px;border:0;border-radius:12px;padding:20px}.v72-crop::backdrop{background:#0009}.v72-crop-stage{position:relative;width:fit-content;max-width:100%;margin:auto;touch-action:none;line-height:0;user-select:none}.v72-crop-stage>img{display:block;max-width:100%;max-height:65vh;pointer-events:none}.v72-crop-box{position:absolute;box-sizing:border-box;border:2px solid #fff;outline:1px solid #087b80;cursor:move;background:#087b8020}.v72-crop-box i{position:absolute;width:12px;height:12px;background:#087b80;border:1px solid white}.v72-crop-box [data-corner=nw]{top:-6px;left:-6px;cursor:nwse-resize}.v72-crop-box [data-corner=ne]{top:-6px;right:-6px;cursor:nesw-resize}.v72-crop-box [data-corner=sw]{bottom:-6px;left:-6px;cursor:nesw-resize}.v72-crop-box [data-corner=se]{bottom:-6px;right:-6px;cursor:nwse-resize}';document.head.appendChild(style);
})();
