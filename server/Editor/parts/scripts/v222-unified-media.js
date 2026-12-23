
(function v222UnifiedMedia(){
 'use strict';
 const V=window.V13,H=esc;
 const selected=new Set();
 let chosenFolder='',searchText='',projectId=state.activeWorkspaceId,viewOwner=state,uploadFolder=null,popup=null,popupOwner=null,popupTrigger=null,picker=null,writing=false;
 const local=()=>Array.isArray(state.imageLibrary)?state.imageLibrary:(state.imageLibrary=[]);
 const shared=()=>Array.isArray(state.globalImageLibrary)?state.globalImageLibrary:(state.globalImageLibrary=[]);
 const localFolders=()=>Array.isArray(state.imageAlbums)?state.imageAlbums:(state.imageAlbums=[]);
 const sharedFolders=()=>Array.isArray(state.globalImageAlbums)?state.globalImageAlbums:(state.globalImageAlbums=[]);
 // V338-ALBUM-01: album IDs are independent in the two persisted namespaces.
 const folderKey=(scope,id)=>JSON.stringify([scope,id]);
 const scopedFolder=(a,scope)=>({...a,scope,rawId:a.id,id:folderKey(scope,a.id),parentId:a.parentId?folderKey(scope,a.parentId):null});
 const folders=()=>[
   ...sharedFolders().map(a=>scopedFolder(a,'public')),
   ...localFolders().map(a=>scopedFolder(a,'private'))
 ];
 const folder=id=>folders().find(a=>a.id===id);
 const store=sc=>sc==='private'?localFolders():sharedFolders();
 const images=()=>[...shared(),...local()].filter(a=>a.catalogArchived!==true);
 function uniqueImages(items){
   const sources=new Set();
   return items.filter(a=>{
     const src=typeof a.src==='string'?a.src:'';
     if(src&&sources.has(src))return false;
     if(src)sources.add(src);
     return true;
   });
 }
 const imageSrc=a=>{const s=a.thumbnail||a.src||'';return typeof s==='string'&&/^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/)/i.test(s)?s:'';};
 function checkProject(){
   if(viewOwner!==state||projectId!==state.activeWorkspaceId){
     viewOwner=state;projectId=state.activeWorkspaceId;chosenFolder='';searchText='';selected.clear();uploadFolder=null;removePopup();
   }
 }
 function subtree(id){
   const pending=[id],found=new Set(),all=folders();
   while(pending.length){
     const key=pending.pop();if(found.has(key))continue;found.add(key);
     all.filter(a=>a.parentId===key&&a.scope===folder(key)?.scope).forEach(a=>pending.push(a.id));
   }
   return found;
 }
 function visibleImages(id=''){
   if(!id)return uniqueImages(images());
   const members=subtree(id);
   const imageIds=new Set(folders().filter(a=>members.has(a.id)).flatMap(a=>a.imageIds||[]));
   // Filter by album membership before deduplication to keep private copies visible in their albums.
   return uniqueImages(images().filter(a=>imageIds.has(a.id)));
 }
 // A folder badge counts active direct memberships, not retained archival
 // references. Keep public/private IDs independent; one lookup per tree render.
 function children(parent='',level=0,mode='library',id=chosenFolder,activeIds=null){
   if(level>30)return '';
   activeIds??={public:new Set(shared().filter(a=>!a.catalogArchived).map(a=>a.id)),private:new Set(local().filter(a=>!a.catalogArchived).map(a=>a.id))};
   return folders().filter(a=>(a.parentId||'')===parent).map(a=>{
     const inner=children(a.id,level+1,mode,id,activeIds),attr=mode==='picker'?'data-v222-pick-folder':'data-v222-folder';
     return '<div class="v222-tree-branch">'+
       '<div class="v222-tree-row" data-v222-folder-row="'+H(a.id)+'">'+
       '<button type="button" class="v222-folder '+(id===a.id?'is-current':'')+'" '+attr+'="'+H(a.id)+'"><span>📁</span>'+
       '<span class="v222-folder-name">'+H(a.name)+'</span><small>'+(new Set((a.imageIds||[]).filter(imageId=>activeIds[a.scope].has(imageId))).size)+'</small></button>'+
       (mode==='library'?'<button type="button" class="v222-more" data-v222-more="'+H(a.id)+'" data-pb-image-library-chrome data-pb-v222-folder-label="'+H(a.name)+'" aria-label="عملیات پوشه '+H(a.name)+'" title="عملیات پوشه">⋮</button>':'')+
       '</div>'+(inner?'<div class="v222-tree-children">'+inner+'</div>':'')+'</div>';
   }).join('');
 }
 function tree(mode='library',id=chosenFolder){
   const attr=mode==='picker'?'data-v222-pick-folder':'data-v222-folder';
   return '<div class="v222-tree">'+
     '<div class="v222-tree-row" data-v222-folder-row="">'+
     '<button type="button" class="v222-folder '+(!id?'is-current':'')+'" '+attr+'=""><span>🗂</span><span class="v222-folder-name" data-pb-image-library-chrome>همهٔ تصاویر</span></button>'+
     (mode==='library'?'<button type="button" class="v222-more" data-v222-more="" data-pb-image-library-chrome aria-label="عملیات کتابخانه تصاویر">⋮</button>':'')+
     '</div>'+children('',0,mode,id)+'</div>';
 }
 const searchMatch=name=>String(name||'').toLocaleLowerCase().includes(searchText.trim().toLocaleLowerCase());
 function pruneHiddenSelections(images){
   const visible=new Set(images.filter(a=>searchMatch(a.name)).map(a=>a.id));
   for(const id of selected)if(!visible.has(id))selected.delete(id);
   return visible.size;
 }
 function updateDeleteSelection(root){
   const summary=root.querySelector('[data-v222-selection-count]');
   if(summary){summary.dataset.v222SelectionCount=String(selected.size);summary.textContent=selected.size+' انتخاب‌شده';}
   const del=root.querySelector('[data-v222-action="delete"]');
   if(del){del.disabled=!selected.size;del.dataset.v222DeleteCount=String(selected.size);del.textContent='حذف انتخاب‌شده ('+selected.size+')';}
 }
 function card(a){
   const publicOriginal=shared().includes(a);
   const grant=(action,label)=>{
     const localized=['download-original','addPublicToProject','renamePublic','shareToProject'].includes(action);
     return '<button type="button" class="btn" data-v222-grant="'+action+'" data-v222-grant-id="'+H(a.id)+'"'+(localized?' data-pb-image-library-chrome':'')+'>'+label+'</button>';
   };
   return '<article class="v222-image-card" data-v222-image-name="'+H(a.name||'')+'" '+(searchMatch(a.name)?'':'hidden')+'>'+
     '<label><input type="checkbox" data-v222-check="'+H(a.id)+'" '+(selected.has(a.id)?'checked':'')+'> <span data-pb-image-library-chrome>انتخاب</span></label>'+
     '<button class="v222-image-preview" type="button" data-v222-view-image="'+H(a.id)+'">'+
     '<img loading="lazy" src="'+H(imageSrc(a))+'" alt="'+H(a.name||'تصویر')+'"></button>'+
     '<strong>'+H(a.name||'بدون نام')+'</strong>'+
     '<small>'+Number(a.width||0)+' × '+Number(a.height||0)+'</small>'+
     '<div class="toolbar">'+grant('download-original','دریافت اصل تصویر')+(publicOriginal?grant('addPublicToProject','افزودن به این پروژه')+grant('renamePublic','تغییر نام تصویر عمومی'):
       grant('renamePrivate','تغییر نام تصویر خصوصی')+grant('shareToProject','اشتراک با پروژه دیگر')+grant('publish','انتشار عمومی'))+'</div></article>';
 }
 function view(){
   checkProject();
   if(chosenFolder&&!folder(chosenFolder))chosenFolder='';
   const imagesHere=visibleImages(chosenFolder), matchCount=pruneHiddenSelections(imagesHere);
   const history=V.media.libraryHistoryStatus?.()||{};
   return '<section class="v222-explorer" data-v222-explorer>'+
     '<div class="v222-explorer-heading"><h2>کتابخانه تصاویر</h2><p class="muted" data-pb-image-library-chrome>افزودن عکس و مدیریت پوشه از منوی ⋮ کنار پوشه یا کلیک راست انجام می‌شود.</p></div>'+
     '<div class="v222-layout"><aside class="v222-tree-sidebar">'+tree()+'</aside>'+
     '<div class="v222-results"><div class="v222-results-head"><strong'+(chosenFolder?'':' data-pb-image-library-chrome')+'>'+H(folder(chosenFolder)?.name||'همهٔ تصاویر')+'</strong>'+
     '<small data-v222-results-count="'+matchCount+'" aria-live="polite">'+matchCount+' تصویر</small></div>'+
     '<div class="v222-gallery-toolbar"><label><span data-pb-image-library-chrome>جست‌وجو</span> <input type="search" data-v222-search data-pb-image-library-chrome placeholder="نام تصویر" value="'+H(searchText)+'"></label>'+
     '<button class="btn" data-v222-action="all" data-pb-image-library-chrome>انتخاب همه</button>'+
     '<button class="btn" data-v222-action="none" data-pb-image-library-chrome>لغو انتخاب</button>'+
     '<small data-v222-selection-count="'+selected.size+'" aria-live="polite">'+selected.size+' انتخاب‌شده</small>'+
     '<button class="btn danger" data-v222-action="delete" data-v222-delete-count="'+selected.size+'" '+(!selected.size?'disabled':'')+'>حذف انتخاب‌شده ('+selected.size+')</button>'+
     '<button class="btn" data-v222-action="undo-private" data-pb-image-library-chrome '+(!history.undo?'disabled':'')+'>واگرد کتابخانه خصوصی</button>'+
     '<button class="btn" data-v222-action="redo-private" data-pb-image-library-chrome '+(!history.redo?'disabled':'')+'>انجام دوباره کتابخانه خصوصی</button>'+
     '<button class="btn danger" type="button" data-v222-action="reset" data-pb-image-library-chrome title="ریست کتابخانه عمومی و تصاویر خصوصی پروژه فعلی">ریست کتابخانه تصاویر</button></div>'+
     (imagesHere.length?'<div class="v222-image-grid">'+imagesHere.map(card).join('')+'</div><p class="v222-empty" data-pb-image-library-chrome data-v222-no-matches '+(matchCount?'hidden':'')+'>تصویری مطابق جست‌وجو نیست.</p>':
       '<p class="v222-empty" data-pb-image-library-chrome>این پوشه تصویری ندارد. از ⋮ پوشه گزینهٔ «افزودن تصویر» را انتخاب کنید.</p>')+
     '</div></div>'+
     '<input type="file" hidden data-v222-import accept="image/png,image/jpeg,image/webp,image/gif" multiple onchange="V13.media.importUnified(this)">'+
     '</section>';
 }
 function removePopup(restore=false){
   const trigger=restore&&popupOwner===state?popupTrigger:null;
   popup?.remove();popup=null;popupOwner=null;popupTrigger=null;
   if(trigger?.isConnected&&trigger.getClientRects().length&&!trigger.matches(':disabled,[aria-disabled=true]'))trigger.focus({preventScroll:true});
 }
 // Move only selected, direct memberships between two current albums of
 // the same scope and catalog. Asset records and unrelated albums are untouched.
 function moveSource(destination){
   const source=folder(chosenFolder);
   if(!source||!destination||source.id===destination.id||source.scope!==destination.scope||
      (source.catalogKind||'images')!==(destination.catalogKind||'images'))return null;
   const catalog=source.scope==='private'?local():shared().filter(item=>(item.catalogKind||'images')===(source.catalogKind||'images'));
   const allowed=new Set(catalog.filter(item=>!item.catalogArchived).map(item=>item.id));
   const ids=(source.imageIds||[]).filter(id=>selected.has(id)&&allowed.has(id));
   return ids.length?{source,ids}:null;
 }
 function popupAt(id,x,y,trigger){
   removePopup();
   const a=folder(id),name=a?.name||'کتابخانه تصاویر';
   const menu=document.createElement('div');menu.className='v222-context';menu.dataset.v222Context=id;
   menu.setAttribute('role','menu');
   const list=[
     ['new-folder',a?'افزودن زیرپوشه':'پوشه جدید'],
     ['upload','افزودن تصویر'],
     ...(a?[['rename-folder','تغییر نام پوشه'],['delete-folder','حذف پوشه']]:[]),
     ...(a&&selected.size?[['put-selected','افزودن تصاویر انتخاب‌شده به این پوشه']]:[]),
     ...(moveSource(a)?[['move-selected','انتقال تصاویر انتخاب‌شده به این پوشه']]:[])
   ];
   menu.innerHTML='<b'+(a?'':' data-pb-image-library-chrome')+'>'+H(name)+'</b>'+list.map(([action,text])=>
     '<button type="button" role="menuitem" data-v222-menu-action="'+action+'" data-pb-image-library-chrome data-v222-folder-id="'+H(id)+'">'+text+'</button>').join('');
   document.body.appendChild(menu);popup=menu;popupOwner=state;popupTrigger=trigger;
   const rect=menu.getBoundingClientRect();
   menu.style.left=Math.max(6,Math.min(innerWidth-rect.width-6,x))+'px';
   menu.style.top=Math.max(6,Math.min(innerHeight-rect.height-6,y))+'px';
   const items=[...menu.querySelectorAll('button:not(:disabled)')];
   menu.addEventListener('keydown',event=>{
     const current=items.indexOf(event.target);if(current<0||!items.length)return;
     const index=event.key==='Home'?0:event.key==='End'?items.length-1:
       event.key==='ArrowDown'?(current+1)%items.length:event.key==='ArrowUp'?(current+items.length-1)%items.length:-1;
     if(index<0)return;event.preventDefault();event.stopPropagation();items[index].focus();
   });
   items[0]?.focus({preventScroll:true});
 }
 function validateName(scope,name,exclude){
   name=String(name||'').trim();
   if(!name||name.length>80||/[\u0000-\u001f\u007f]/.test(name))throw Error('نام پوشه باید بین ۱ و ۸۰ کاراکتر باشد.');
   if(store(scope).some(a=>a.id!==exclude&&a.name.toLocaleLowerCase()===name.toLocaleLowerCase()))
     throw Error('پوشه‌ای با این نام وجود دارد.');
   return name;
 }
  async function mutate(fn){
    if(writing||!v329CanMutate())return false;writing=true;
    const owner=state,old={private:v13Copy(localFolders()),public:v13Copy(sharedFolders()),sharedImages:v13Copy(shared())};
    const undo=()=>{owner.imageAlbums=old.private;owner.globalImageAlbums=old.public;owner.globalImageLibrary=old.sharedImages;};
    try{
      try{fn();}catch(error){if(state===owner){undo();v78SyncGlobal();v329Refresh();}alert(String(error?.message||error));return false;}
      if(!await v329PersistChange(owner,undo))return false;
      return await v329AfterCommit(owner,()=>render());
    }finally{writing=false;}
  }
 let folderDialogPending=false;
 async function nameFolder(action,id,scope,rawId){
   const rename=action==='rename-folder';
   if(folderDialogPending||!v329CanMutate())return;
   const owner=state,workspaceId=owner.activeWorkspaceId,route=tab;
   const record=id?store(scope).find(f=>f.id===rawId):null;
   if(id&&!record||rename&&!record)return;
   const originalName=record?.name;
   const label=rename?'تغییر نام پوشه:':'نام پوشه جدید:';
   folderDialogPending=true;
   try{
     const answer=V.ui?.promptAsync?await V.ui.promptAsync(label,rename?originalName:'')
       :V.ui?.reactQuery?null:prompt(label,rename?originalName:'');
     if(answer==null||state!==owner||owner.activeWorkspaceId!==workspaceId||tab!==route||
        !v329CanMutate()||id&&(store(scope).find(f=>f.id===rawId)!==record||record.name!==originalName))return;
     const name=validateName(scope,answer,rename?rawId:undefined);
     if(rename){
       if(name!==originalName)await mutate(()=>{record.name=name;});
     }else{
       let newId;do{newId=uid();}while(store(scope).some(f=>f.id===newId));
       // V342: retain the parent's catalog kind, including legacy hotel-logo trees.
       await mutate(()=>{store(scope).push({id:newId,name,parentId:rawId||null,imageIds:[],...(record?.catalogKind?{catalogKind:record.catalogKind}:{})});chosenFolder=folderKey(scope,newId);});
     }
   }catch(error){alert(String(error?.message||error));}
   finally{folderDialogPending=false;}
 }
 async function deleteFolder(id,scope,rawId){
   if(!id||folderDialogPending||!v329CanMutate())return;
   const owner=state,workspaceId=owner.activeWorkspaceId,route=tab;
   const record=store(scope).find(f=>f.id===rawId);
   if(!record)return;
   const originalName=record.name, hasChildren=()=>folders().some(x=>x.parentId===id);
   if(hasChildren())return alert('ابتدا زیرپوشه‌ها را حذف یا منتقل کنید.');
   const notice='پوشه «'+originalName+'» حذف شود؟ تصاویر داخل آن حذف نمی‌شوند.';
   folderDialogPending=true;
   try{
     const agreed=V.ui?.confirmAsync?await V.ui.confirmAsync(notice):V.ui?.reactQuery?false:confirm(notice);
     if(!agreed||state!==owner||owner.activeWorkspaceId!==workspaceId||tab!==route||
        !v329CanMutate()||store(scope).find(f=>f.id===rawId)!==record||record.name!==originalName)return;
     if(hasChildren())return alert('ابتدا زیرپوشه‌ها را حذف یا منتقل کنید.');
     await mutate(()=>{const arr=store(scope);arr.splice(arr.indexOf(record),1);if(chosenFolder===id)chosenFolder='';});
   }catch(error){alert(String(error?.message||error));}
   finally{folderDialogPending=false;}
 }
 function folderCommand(action,id){
   const a=folder(id),scope=a?.scope||'public',rawId=a?.rawId;
   if(id&&!a)return alert('پوشه دیگر در محدودهٔ جاری وجود ندارد.');
   if(action==='upload'){
     uploadFolder={owner:state,key:id,scope,record:a?store(scope).find(f=>f.id===rawId):null};
     const input=document.querySelector('[data-v222-import]');
     if(input)input.click();
     return;
   }
   if(action==='new-folder'||action==='rename-folder')return nameFolder(action,id,scope,rawId);
   if(action==='delete-folder')return deleteFolder(id,scope,rawId);
   if(action==='move-selected'){
     const request=moveSource(a);if(!request)return alert('پوشهٔ مبدأ یا تصاویر انتخاب‌شده تغییر کرده‌اند.');
     mutate(()=>{
       const from=store(scope).find(x=>x.id===request.source.rawId),to=store(scope).find(x=>x.id===rawId);
       if(!from||!to)throw Error('پوشهٔ مبدأ یا مقصد دیگر در محدودهٔ جاری وجود ندارد.');
       const moved=new Set(request.ids);
       from.imageIds=(from.imageIds||[]).filter(id=>!moved.has(id));
       to.imageIds=[...new Set([...(to.imageIds||[]),...moved])];
       chosenFolder=id;
     });
     return;
   }
   if(action==='put-selected'){
     if(!a)return;
     const valid=new Set((scope==='private'?local():shared()).map(x=>x.id));
     const ids=[...selected].filter(x=>valid.has(x));
     if(!ids.length)return alert('تصاویر انتخاب‌شده به این نوع پوشه تعلق ندارند.');
     mutate(()=>{const target=store(scope).find(x=>x.id===rawId);target.imageIds=[...new Set([...(target.imageIds||[]),...ids])];chosenFolder=id;});
   }
 }
 V.media.importUnified=async function(input){
   const request=uploadFolder;uploadFolder=null;
   if(!request||request.owner!==state){input.value='';return false;}
   const {owner,key:target,scope,record}=request;
   const current=()=>state===owner&&(!target||!!record&&store(scope).includes(record)&&folder(target)?.rawId===record.id);
   if(!current()){input.value='';alert('پوشه یا پروژهٔ مقصد تغییر کرده است.');return false;}
   // The unified explorer still has typed public folders. Deduplication and
   // reactivation must use the destination's catalog, not the view's route.
   const kind=scope==='public'&&record?.catalogKind==='hotel-logo'?'hotel-logo':'images';
   const activeCatalog=()=> (scope==='private'?local():shared()).filter(a=>!a.catalogArchived&&
     (scope==='private'||(a.catalogKind||'images')===kind));
   const before=new Set(activeCatalog().map(a=>a.id));
   if(scope==='private'){if(!await V.media.importFiles(input))return false;}
   else if(!await V.media.importPublicFiles(input,kind))return false;
   if(!current()){alert('تصاویر ثبت شدند، اما مقصد پوشه تغییر کرد؛ عضویت جدید ثبت نشد.');return false;}
   const added=activeCatalog().filter(a=>!before.has(a.id));
   if(!target||!added.length)return true;
   try{
     if(typeof V.flushStorage==='function')await V.flushStorage();
     if(!current()){alert('تصاویر ثبت شدند، اما مقصد پوشه تغییر کرد؛ عضویت جدید ثبت نشد.');return false;}
     return await mutate(()=>{
       record.imageIds=[...new Set([...(record.imageIds||[]),...added.map(a=>a.id)])];
       chosenFolder=target;
     });
   }catch(error){alert('تصاویر افزوده شدند، اما ثبت عضویت پوشه تأیید نشد: '+String(error));return false;}
 };
 const oldPlace=V.media.place.bind(V.media);
 // V338-PUB-01: explicit permanent publication and an attributable receipt precede binding.
 V.media.place=async function(id,forceNew=false,stillWanted=()=>true){
   let publicationCommitted=false;
   try{
     if(!stillWanted())return false;
     const asset=local().find(a=>a.id===id);
     if(!asset||V.pageEditScope!=='template')return oldPlace(id,forceNew);
     if(!v329CanMutate())return false;
     const owner=state,workspaceId=owner.activeWorkspaceId,context=V.mediaContext?.capture?.();
     const draft=V.editor?.catalogDraft?.(),draftStamp=JSON.stringify(draft),target=V.mediaContext?.selected?.();
     const targetTile=V.media.placeTileIndex();
     const current=()=>state===owner&&owner.activeWorkspaceId===workspaceId&&tab==='visual'&&
       V.pageEditScope==='template'&&V.mediaContext?.current?.()?.portfolioId==='@template'&&
       !!draft&&!draft.locked&&!draft.contentLocked&&!V.editor?.catalogDefinitionId?.()&&
       V.mediaContext?.matches?.(context)&&V.editor?.catalogDraft?.()===draft&&JSON.stringify(draft)===draftStamp&&
       V.media.placeTileIndex()===targetTile&&(!target||V.mediaContext?.editable?.())&&
       stillWanted()&&!V.persistencePending&&!V.saveError&&!V.saveBlocked&&!V.diskOperationActive;
     if(!context?.context||!current())return false;
     // Reuse only identical source content, not an unverified imported hash.
     let publicAsset=shared().find(a=>a.src===asset.src);
     if(!publicAsset){
       if(!confirm('تصویر خصوصی «'+asset.name+'» برای استفاده در قالب عمومی، برای همهٔ پروژه‌ها منتشر شود؟ انتشار عمومی قابل بازگشت نیست. فایل خصوصی اصلی بدون تغییر می‌ماند.'))return false;
       if(!current()||!local().includes(asset)||!v329CanMutate())return false;
       const before=shared(),entry={...v13Copy(asset),public:true,publishedAt:new Date().toISOString(),catalogArchived:false};
       const used=new Set([...before,...local(),...(owner.projectWorkspaces||[]).flatMap(p=>p.data?.imageLibrary||[])].map(a=>a.id));
       do{entry.id='public-'+uid();}while(used.has(entry.id));
       delete entry.addedFromPublic;
       owner.globalImageLibrary=before.concat(entry);
       if(!await v329PersistChange(owner,()=>{owner.globalImageLibrary=before;}))return false;
       publicationCommitted=true;
       publicAsset=entry;
     }
     if(!current()||!shared().includes(publicAsset)){
       if(publicationCommitted)alert('تصویر عمومی ثبت شد، اما مقصد یا وضعیت ویرایش تغییر کرده است؛ هیچ ارجاعی تغییر نکرد.');
       return false;
     }
     const applied=oldPlace(publicAsset.id,forceNew);
     if(applied===false&&publicationCommitted)alert('تصویر عمومی ثبت شد، اما درج در قالب انجام نشد. تصویر منتشرشده حفظ شده است.');
     return applied;
   }catch(error){
     if(publicationCommitted){
       V.blockMutationRecovery('انتشار عمومی ثبت شد، اما تکمیل درج یا رابط تأیید نشد؛ داده را حفاظت کنید.');
       alert('تصویر عمومی ثبت شد؛ تکمیل درج تأیید نشد.\n'+String(error?.message||error));
     }else alert(String(error?.message||error));
     return false;
   }
 };
 // V278: reset the visible catalog without breaking pages/templates/Undo.
 function v278ResetPlan(owner,editorReferences){
   const active=Object.fromEntries(Object.entries(owner).filter(([key])=>!['projectWorkspaces','imageLibrary','globalImageLibrary'].includes(key)));
   const referenced=v111AssetIds([active,editorReferences]);
   const privateKeep=(owner.imageLibrary||[]).filter(a=>referenced.has(a.id)).map(a=>({...a,catalogArchived:true}));
   // Q-005: reset visibility only; every published original remains available.
   const publicKeep=(owner.globalImageLibrary||[]).map(a=>({...a,catalogArchived:true}));
   return {privateKeep,publicKeep,removed:(owner.imageLibrary||[]).length+(owner.globalImageLibrary||[]).length-privateKeep.length-publicKeep.length,
     retained:privateKeep.length+publicKeep.length};
 }
 async function v278ResetImages(){
   if(writing||V.persistencePending||V.saveError||V.saveBlocked||!v76ValidateCanSwitch())return;
   const owner=state;
   let plan;
   try{plan=v278ResetPlan(owner,V.mediaContext?.references?.());}
   catch(e){alert('بررسی وابستگی تصاویر انجام نشد؛ کتابخانه تغییر نکرد.\n'+String(e?.message||e));return;}
   const message='کتابخانه تصاویر عمومی و خصوصی پروژه فعلی و همه آلبوم‌های آنها ریست شوند؟\n'+plan.removed+' تصویر خصوصی بدون وابستگی حذف و '+plan.retained+' تصویر (تمام تصاویر عمومی و تصاویر خصوصی وابسته) به‌صورت مخفی نگهداری می‌شوند. فایل‌های اصلی روی دیسک و تصاویر خصوصی سایر پروژه‌ها حذف نمی‌شوند.';
   const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(message,{presentation:'reset-image-library'}):V.ui?.reactQuery?false:confirm(message);
   if(!accepted||owner!==state||writing||V.persistencePending||V.saveError||V.saveBlocked||!v76ValidateCanSwitch())return;
   const old={imageLibrary:owner.imageLibrary,globalImageLibrary:owner.globalImageLibrary,imageAlbums:owner.imageAlbums,globalImageAlbums:owner.globalImageAlbums};
    writing=true;
    try{
      owner.imageLibrary=plan.privateKeep;owner.globalImageLibrary=plan.publicKeep;
      owner.imageAlbums=[];owner.globalImageAlbums=[];
      if(!await v329PersistChange(owner,()=>Object.assign(owner,old)))return;
      await v329AfterCommit(owner,()=>{
       V.media.clearLibraryHistory?.();
       selected.clear();chosenFolder='';uploadFolder=null;removePopup();
       render();alert('کتابخانه تصاویر ریست شد.');
      });
    }finally{writing=false;}
 }
 async function removeSelected(){
   if(writing||V.persistencePending||V.saveError||V.saveBlocked||!v76ValidateCanSwitch())return;
   const owner=state,ids=[...selected].filter(id=>images().some(a=>a.id===id));if(!ids.length)return;
   const message=ids.length+' تصویر انتخاب‌شده حذف شود؟ تصاویر در حال استفاده حفظ می‌شوند.';
   const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(message,{presentation:'delete-selected-images'}):V.ui?.reactQuery?false:confirm(message);
   if(!accepted||state!==owner||writing||V.persistencePending||V.saveError||V.saveBlocked||!v76ValidateCanSwitch())return;
   const current=[...selected].filter(id=>images().some(a=>a.id===id));
   if(current.length!==ids.length||ids.some(id=>!current.includes(id)))return;
   const publicIds=ids.filter(id=>shared().some(x=>x.id===id));
   const privateIds=ids.filter(id=>local().some(x=>x.id===id));
   if(publicIds.length&&privateIds.length){
    if(writing)return;writing=true;
    try{await V.media.bulkRemoveMixed(privateIds,publicIds,()=>selected.clear());}
    finally{writing=false;}
    return;
   }
   if(publicIds.length&&!await mutate(()=>{const idsSet=new Set(publicIds);shared().forEach(a=>{if(idsSet.has(a.id))a.catalogArchived=true;});}))return;
    if(privateIds.length&&!await V.media.bulkRemove(privateIds))return;
   selected.clear();render();
 }
 function fullImage(id,trigger){
   const a=images().find(x=>x.id===id);if(!a||document.body.querySelector('.v222-lightbox'))return;
   const layer=document.createElement('div');layer.className='v222-lightbox';
   layer.innerHTML='<div class="v222-lightbox-panel" role="dialog" aria-modal="true" aria-label="'+H(a.name||'')+'">'+
     '<button type="button" class="btn" data-v222-lightbox-close data-pb-image-library-chrome>بستن ×</button>'+
     '<h3>'+H(a.name||'تصویر')+'</h3>'+
     '<img src="'+H(imageSrc(a))+'" alt="'+H(a.name||'تصویر')+'"></div>';
   const close=()=>{
     document.removeEventListener('keydown',key,true);layer.remove();
     if(trigger?.isConnected&&trigger.getClientRects().length)trigger.focus({preventScroll:true});
   };
   const key=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
   layer.addEventListener('click',e=>{if(e.target===layer||e.target.closest('[data-v222-lightbox-close]'))close();});
   document.body.appendChild(layer);document.addEventListener('keydown',key,true);layer.querySelector('button')?.focus();
 }
 document.addEventListener('click',e=>{
   const menuAction=e.target.closest?.('[data-v222-menu-action]');
   if(menuAction){
     e.preventDefault();const action=menuAction.dataset.v222MenuAction,id=menuAction.dataset.v222FolderId;
     const owner=popupOwner;removePopup();if(owner===state)folderCommand(action,id);return;
   }
   const more=e.target.closest?.('[data-v222-more]');
   if(more){e.preventDefault();e.stopPropagation();const rect=more.getBoundingClientRect();popupAt(more.dataset.v222More,rect.right-180,rect.bottom+4,more);return;}
   if(popup&&!e.target.closest('.v222-context'))removePopup();
   const root=e.target.closest?.('[data-v222-explorer]');if(!root)return;
   const folder=e.target.closest('[data-v222-folder]');
   if(folder){chosenFolder=folder.dataset.v222Folder;searchText='';selected.clear();render();return;}
   const action=e.target.closest('[data-v222-action]');
   if(action){
     const kind=action.dataset.v222Action;e.preventDefault();
     if(kind==='all'){visibleImages(chosenFolder).filter(x=>searchMatch(x.name)).forEach(x=>selected.add(x.id));render();}
     if(kind==='none'){selected.clear();render();}
     if(kind==='delete')removeSelected();
     if(kind==='undo-private'||kind==='redo-private'){
       if(!action.disabled)void V.media.libraryUndo(kind==='redo-private').then(ok=>{if(ok){selected.clear();render();}});
     }
     if(kind==='reset')v278ResetImages();
     return;
   }
   const grant=e.target.closest('[data-v222-grant]');
   if(grant){
     e.preventDefault();
     if(viewOwner!==state||projectId!==state.activeWorkspaceId||!root.isConnected)return;
     const action=grant.dataset.v222Grant,id=grant.dataset.v222GrantId;
     const record=visibleImages(chosenFolder).find(a=>a.id===id);
     if(!record)return;
     if(action==='download-original'){V.media.downloadOriginal(record.id);return;}
     if(action==='addPublicToProject'&&shared().includes(record))V.media.addPublicToProject(id);
     else if(action==='renamePublic'&&shared().includes(record))V.media.renamePublic(id);
     else if(local().includes(record)){
       if(action==='renamePrivate')V.media.rename(id);
       if(action==='shareToProject')V.media.shareToProject(id);
       if(action==='publish')V.media.publish(id);
     }
     return;
   }
   const img=e.target.closest('[data-v222-view-image]');if(img)fullImage(img.dataset.v222ViewImage,img);
 });
 document.addEventListener('contextmenu',e=>{
   const row=e.target.closest?.('[data-v222-explorer] [data-v222-folder-row]');
   if(!row)return;
   e.preventDefault();popupAt(row.dataset.v222FolderRow,e.clientX,e.clientY,row.querySelector('button[data-v222-more]')||row.querySelector('button[data-v222-folder]'));
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&popup){removePopup(true);e.preventDefault();}});
 document.addEventListener('change',e=>{
   const box=e.target.closest?.('[data-v222-check]'),root=box?.closest('[data-v222-explorer]');
   if(!root)return;
   if(box.checked)selected.add(box.dataset.v222Check);else selected.delete(box.dataset.v222Check);
   updateDeleteSelection(root);
 });
 document.addEventListener('input',e=>{
   const input=e.target.closest?.('[data-v222-search]'),root=input?.closest('[data-v222-explorer]');
   if(!root)return;
   searchText=input.value;
   const count=pruneHiddenSelections(visibleImages(chosenFolder));
   root.querySelectorAll('[data-v222-image-name]').forEach(item=>{
     item.hidden=!searchMatch(item.dataset.v222ImageName);
     const box=item.querySelector('[data-v222-check]');
     if(box)box.checked=selected.has(box.dataset.v222Check);
   });
   const counter=root.querySelector('[data-v222-results-count]');
   if(counter){counter.dataset.v222ResultsCount=String(count);counter.textContent=count+' تصویر';}
   const empty=root.querySelector('[data-v222-no-matches]');
   if(empty)empty.hidden=count!==0;
   updateDeleteSelection(root);
 });
 const oldClose=V.media.closePicker.bind(V.media);
 V.media.closePicker=function(){
   if(picker){const p=picker;picker=null;document.removeEventListener('keydown',p.key,true);p.overlay.remove();if(p.focus?.isConnected)p.focus.focus();}
   oldClose();
 };
 V.media.openPicker=function(options={}){
   const c=V.mediaContext?.capture?.(),selectedObject=V.mediaContext?.selected?.();
   if(!c?.context||!V.mediaContext?.editable?.()||(options.replaceOnly&&selectedObject?.type!=='image'))return;
   V.media.closePicker();
   const owner=state;
   const overlay=document.createElement('div'),panel=document.createElement('section');
   // Keep this attributable, focus-trapped chooser as the editor's native surface.
   overlay.className='v81-picker-backdrop pb-imperative';panel.className='v81-picker-dialog v222-picker';
   panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','انتخاب تصویر');
   overlay.appendChild(panel);
   const p={overlay,panel,folder:'',focus:document.activeElement,key:null};
   function draw(){
     const records=visibleImages(p.folder);
     panel.innerHTML='<div class="v81-picker-heading"><strong>انتخاب تصویر از کتابخانه</strong>'+
       '<button class="btn" data-v222-pick-close>بستن ×</button></div>'+
       '<div class="v222-picker-layout"><aside class="v222-picker-sidebar">'+tree('picker',p.folder)+'</aside>'+
       '<div class="v222-picker-results"><label>جست‌وجو <input type="search" data-v222-pick-search placeholder="نام تصویر"></label>'+
       (records.length?'<div class="v81-picker-grid">'+records.map(a=>
         '<button type="button" class="v81-picker-item" data-v222-pick-image="'+H(a.id)+'" title="'+H(a.name||'تصویر')+'">'+
         '<img loading="lazy" src="'+H(imageSrc(a))+'" alt=""><span>'+H(a.name||'تصویر')+'</span></button>').join('')+'</div>':
         '<p class="muted">در این آلبوم تصویری وجود ندارد.</p>')+
       '</div></div>';
   }
   p.key=e=>{
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();V.media.closePicker();return;}
     if(e.key==='Tab'){
       const controls=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
       if(controls.length&&((e.shiftKey&&document.activeElement===controls[0])||(!e.shiftKey&&document.activeElement===controls[controls.length-1]))){
         e.preventDefault();controls[e.shiftKey?controls.length-1:0].focus();
       }
     }
   };
   overlay.addEventListener('click',async e=>{
     if(e.target===overlay||e.target.closest('[data-v222-pick-close]')){V.media.closePicker();return;}
     const folderButton=e.target.closest('[data-v222-pick-folder]');
     if(folderButton){p.folder=folderButton.dataset.v222PickFolder;draw();return;}
     const item=e.target.closest('[data-v222-pick-image]');if(!item)return;
     if(state!==owner||!V.mediaContext?.matches?.(c)||!V.mediaContext?.editable?.()){
       V.media.closePicker();alert('پروژه یا عنصر انتخاب‌شده تغییر کرده است؛ دوباره انتخاب کنید.');return;
     }
     const id=item.dataset.v222PickImage;
     if(!visibleImages(p.folder).some(a=>a.id===id))return;
     if(options.replaceOnly&&V.mediaContext?.selected?.()?.type!=='image')return;
     if(p.applying)return;p.applying=true;
     try{const applied=await V.media.place(id,false,()=>picker===p&&overlay.isConnected);
       if(applied!==false&&picker===p)V.media.closePicker();
     }finally{p.applying=false;}
   });
   overlay.addEventListener('input',e=>{
     if(!e.target.matches('[data-v222-pick-search]'))return;
     const q=e.target.value.toLocaleLowerCase();
     panel.querySelectorAll('[data-v222-pick-image]').forEach(x=>{x.hidden=!x.textContent.toLocaleLowerCase().includes(q);});
   });
   picker=p;document.body.appendChild(overlay);document.addEventListener('keydown',p.key,true);
   draw();panel.querySelector('[data-v222-pick-search]')?.focus();
 };
 imageLibraryView=view;
 globalImageLibraryView=view;
 const css=document.createElement('style');css.id='v222-media-css';
 css.textContent=`
 .v222-explorer{min-width:0;direction:inherit}
 .v222-explorer-heading{display:flex;align-items:center;gap:18px;margin-bottom:14px}
 .v222-explorer-heading h2{margin:0}.v222-explorer-heading p{margin:0}
 .v222-layout{display:grid;grid-template-columns:minmax(210px,290px) minmax(0,1fr);gap:13px;align-items:start}
 .v222-tree-sidebar,.v222-results{min-width:0;padding:12px;border:1px solid #cddfd6;background:#fff;border-radius:10px}
 .v222-tree-sidebar{max-height:72vh;overflow:auto}
 .v222-tree-row{display:flex;align-items:center;gap:3px;padding:2px 0}
 .v222-tree-children{margin-inline-start:13px;padding-inline-start:12px;border-inline-start:1px dotted #a5c0b5}
 .v222-folder{flex:1;min-width:0;display:flex;align-items:center;gap:7px;text-align:start;padding:7px;
   border:1px solid transparent;border-radius:7px;background:transparent;cursor:pointer;color:#2e5949}
 .v222-folder-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .v222-folder.is-current{background:#e0f3e8;border-color:#92c6a9}
 .v222-more{border:0;border-radius:5px;background:transparent;color:#366b58;font-size:20px;line-height:1.2;cursor:pointer;width:30px;height:31px}
 .v222-more:hover,.v222-more:focus-visible{background:#dff2e8}
 .v222-context{position:fixed;z-index:2147480000;min-width:218px;background:#fff;border:1px solid #b3d2c0;border-radius:8px;
 box-shadow:0 12px 28px #122f2a3b;padding:7px;display:flex;flex-direction:column;gap:3px;direction:inherit}
 .v222-context b{font-size:11px;color:#427a63;padding:5px;border-bottom:1px solid #e0e9e3}
 .v222-context button{padding:8px;border:0;border-radius:5px;background:transparent;text-align:start;cursor:pointer}
 .v222-context button:hover,.v222-context button:focus-visible{background:#e3f3eb}
 .v222-results-head,.v222-gallery-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px}
 .v222-results-head{padding-bottom:10px;border-bottom:1px solid #d8e5de}
 .v222-gallery-toolbar label{display:flex;align-items:center;gap:6px;max-inline-size:100%;min-inline-size:0}.v222-gallery-toolbar input{inline-size:165px;min-inline-size:0}
 .v222-image-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,148px),1fr));gap:12px}
 .v222-image-card{border:1px solid #d4e3db;border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:7px;background:#fbfdfc;min-width:0}
 .v222-image-card[hidden]{display:none}.v222-image-card label{display:flex;align-items:center;gap:5px;margin:0}
 .v222-image-card strong{font-size:12px;overflow-wrap:anywhere}
 .v222-image-preview{border:0;border-radius:6px;background:#f0f6f2;padding:5px;cursor:zoom-in}
 .v222-image-preview img{width:100%;height:122px;object-fit:contain}.v222-image-card small{color:#678479}
 .v222-empty{padding:55px 12px;color:#7c9487;text-align:center;border:1px dashed #b4cec1;border-radius:8px}
 .v222-picker-layout{display:grid;grid-template-columns:minmax(180px,220px) minmax(0,1fr);gap:12px}
 .v222-picker-sidebar{max-height:52vh;overflow:auto;padding:9px;border:1px solid #d0dfd8;border-radius:9px}
 .v222-picker-results{max-height:60vh;min-width:0;overflow:auto}
 .v222-picker-results input[type=search]{margin:6px 0 12px}
 .v222-picker .v81-picker-item{min-height:145px}
 .v222-lightbox{position:fixed;inset:0;z-index:2147481000;background:#0d1b27bb;display:grid;place-items:center;padding:15px}
 .v222-lightbox-panel{padding:15px;border-radius:10px;background:white;max-height:93vh;max-width:94vw;overflow:auto}
 .v222-lightbox-panel img{display:block;max-width:85vw;max-height:72vh;object-fit:contain;margin:auto}
 @media(max-width:850px){.v222-layout,.v222-picker-layout{grid-template-columns:1fr}.v222-tree-sidebar{max-height:34vh}}
 @media print{.v222-explorer,.v222-context,.v222-lightbox{display:none!important}}
 `;
 document.head.appendChild(css);
})();
