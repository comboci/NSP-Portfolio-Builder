
(function v220Explorer(){
 'use strict';
 const V=window.V13,H=esc,kinds=['images','logos'],choice={images:'',logos:''},checked={images:new Set(),logos:new Set()};
 let lastOwner=state,lastProject=state.activeWorkspaceId,busy=false,modal=null;
 const priv=()=>state.imageLibrary||[],pub=()=>state.globalImageLibrary||[];
 const privAlbums=()=>state.imageAlbums||(state.imageAlbums=[]),pubAlbums=()=>state.globalImageAlbums||(state.globalImageAlbums=[]);
 const logo=a=>a.catalogKind==='hotel-logo',title=k=>k==='logos'?'لوگوهای هتل‌ها':'کتابخانه تصاویر';
 const src=a=>{const s=a.thumbnail||a.src||'';return /^(data:image\/(png|jpeg|webp|gif);base64,|https:\/\/)/i.test(s)?s:''};
 const assets=(k,shared=false)=>k==='logos'?pub().filter(a=>logo(a)&&!a.catalogArchived):
     [...(shared?[]:priv()),...pub().filter(a=>!logo(a))].filter(a=>!a.catalogArchived);
 const folderKey=(scope,id)=>scope+':'+id;
 const projectFolder=(a,scope)=>({...a,rawId:a.id,id:folderKey(scope,a.id),parentId:a.parentId?folderKey(scope,a.parentId):'',scope});
 const folders=k=>k==='logos'?pubAlbums().filter(a=>logo(a)).map(a=>projectFolder(a,'public')):
     [...privAlbums().filter(a=>!logo(a)).map(a=>projectFolder(a,'private')),...pubAlbums().filter(a=>!logo(a)).map(a=>projectFolder(a,'public'))];
 const folder=(k,id)=>folders(k).find(a=>a.id===id);
 const store=(k,scope)=>k==='logos'||scope==='public'?pubAlbums():privAlbums();
 const scope=(k,id)=>folder(k,id)?.scope||(k==='logos'?'public':'private');
 function check(){
   if(lastOwner!==state||lastProject!==state.activeWorkspaceId){lastOwner=state;lastProject=state.activeWorkspaceId;choice.images='';choice.logos='';checked.images.clear();checked.logos.clear();}
 }
 function descendants(k,id){const todo=[id],got=new Set(),groups=folders(k);while(todo.length){const key=todo.pop();if(got.has(key))continue;got.add(key);groups.filter(g=>g.parentId===key).forEach(g=>todo.push(g.id));}return got;}
 function entries(k,id='',shared=false){
   const a=assets(k,shared);if(!id)return a;
   const branch=descendants(k,id),ids=new Set(folders(k).filter(g=>branch.has(g.id)).flatMap(g=>g.imageIds||[]));
   return a.filter(x=>ids.has(x.id));
 }
 function treeNodes(k,parent='',level=0,mode='gallery',selectedId=choice[k]){
   if(level>30)return '';
   const attr=mode==='picker'?'data-v220-pick-folder':'data-v220-folder';
   return folders(k).filter(a=>(a.parentId||'')===parent).map(a=>{
     const nested=treeNodes(k,a.id,level+1,mode,selectedId);
     return '<div class="v220-branch"><button type="button" class="v220-folder '+(a.id===selectedId?'active':'')+'" '+attr+'="'+H(a.id)+'">'+
       '<span>📁</span><span>'+H(a.name)+'</span><small>'+((a.imageIds||[]).length)+'</small></button>'+
       (nested?'<div class="v220-nested">'+nested+'</div>':'')+'</div>';
   }).join('');
 }
 function tree(k,mode='gallery',selectedId=choice[k]){
   return '<div class="v220-tree"><button type="button" class="v220-folder '+(!selectedId?'active':'')+'" '+
     (mode==='picker'?'data-v220-pick-folder':'data-v220-folder')+'=""><span>🗂</span><span>همهٔ '+title(k)+'</span></button>'+
     treeNodes(k,'',0,mode,selectedId)+'</div>';
 }
 function card(k,a){
   const local=priv().some(x=>x.id===a.id);
   return '<article class="v220-card" data-v220-name="'+H(a.name||'')+'">'+
     '<label><input type="checkbox" data-v220-select="'+H(a.id)+'" '+(checked[k].has(a.id)?'checked':'')+'> انتخاب</label>'+
     '<button type="button" class="v220-thumbnail" data-v220-action="preview" data-v220-id="'+H(a.id)+'"><img loading="lazy" alt="'+H(a.name||'تصویر')+'" src="'+H(src(a))+'"></button>'+
     '<strong>'+H(a.name||'بدون نام')+'</strong><small>'+Number(a.width||0)+' × '+Number(a.height||0)+'</small>'+
     '<div class="v220-card-actions"><button class="btn" data-v220-action="rename" data-v220-id="'+H(a.id)+'">نام</button>'+
     (!local&&k==='images'?'<button class="btn" data-v220-action="copy" data-v220-id="'+H(a.id)+'">افزودن به پروژه</button>':'')+'</div></article>';
 }
 function library(k){
   check();if(choice[k]&&!folder(k,choice[k]))choice[k]='';
   const group=folder(k,choice[k]),current=entries(k,choice[k]),count=checked[k].size;
   return '<section class="v220-library" data-v220-library="'+k+'"><div class="v220-library-top"><div>'+
     '<h2>'+title(k)+' — Version '+V.appVersion+'</h2><p class="muted">آلبوم‌های درختی، انتخاب دسته‌ای و پیش‌نمایش تصاویر</p></div>'+
     '<label class="btn primary v220-upload">+ '+(k==='logos'?'افزودن لوگوی هتل':'افزودن تصویر')+
     '<input type="file" multiple hidden accept="image/png,image/jpeg,image/webp,image/gif" onchange="'+
     (k==='logos'?"V13.media.importIntoFolder(this,'logos')":"V13.media.importIntoFolder(this,'images')")+'"></label></div>'+
     '<div class="v220-layout"><aside class="v220-sidebar"><div class="v220-heading"><b>پوشه‌ها و آلبوم‌ها</b><button class="btn" data-v220-action="new-folder">+ پوشه</button></div>'+
     tree(k)+'<div class="v220-commands"><button class="btn" data-v220-action="rename-folder" '+(!group?'disabled':'')+'>تغییر نام</button>'+
     '<button class="btn danger" data-v220-action="remove-folder" '+(!group?'disabled':'')+'>حذف پوشه</button></div></aside>'+
     '<div class="v220-results"><div class="v220-heading"><b>'+H(group?.name||title(k))+'</b><small>'+current.length+' تصویر</small></div>'+
     '<div class="v220-commands"><label>جست‌وجو <input type="search" data-v220-search placeholder="نام تصویر"></label>'+
     '<button class="btn" data-v220-action="all">انتخاب همه</button><button class="btn" data-v220-action="none">لغو انتخاب</button>'+
     '<button class="btn danger" data-v220-action="delete" '+(!count?'disabled':'')+'>حذف انتخاب‌شده‌ها ('+count+')</button></div>'+
     '<div class="v220-commands"><label>آلبوم مقصد <select data-v220-destination><option value="">انتخاب پوشه...</option>'+
     folders(k).map(g=>'<option value="'+H(g.id)+'">'+H(g.name)+'</option>').join('')+'</select></label>'+
     '<button class="btn" data-v220-action="add-members" '+(!count?'disabled':'')+'>افزودن به آلبوم</button>'+
     '<button class="btn" data-v220-action="remove-members" '+(!count?'disabled':'')+'>برداشتن از آلبوم</button></div>'+
     (current.length?'<div class="v220-cards">'+current.map(a=>card(k,a)).join('')+'</div>':
        '<p class="v220-empty">در این پوشه تصویری وجود ندارد.</p>')+
     (k==='logos'?'<p class="muted">حذف لوگوی مشترک به‌صورت بایگانی در فهرست است؛ نسخه اصلی و ارجاعات سند باقی می‌مانند.</p>':'')+
     '</div></div></section>';
 }
 function nameCheck(k,sc,raw,exclude=''){
   const name=String(raw||'').trim();
   if(!name||name.length>80||/[\u0000-\u001f\u007f]/.test(name))throw Error('نام پوشه باید ۱ تا ۸۰ نویسه داشته باشد.');
   if(store(k,sc).some(g=>g.id!==exclude&&g.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('نام پوشه تکراری است.');
   return name;
 }
  async function mutation(apply){
    if(busy||!v329CanMutate())return false;busy=true;
    const owner=state,before={private:v13Copy(privAlbums()),shared:v13Copy(pubAlbums()),images:v13Copy(pub())};
    const undo=()=>{owner.imageAlbums=before.private;owner.globalImageAlbums=before.shared;owner.globalImageLibrary=before.images;};
    try{
      try{apply();}catch(error){if(state===owner){undo();v78SyncGlobal();v329Refresh();}alert(String(error?.message||error));return false;}
      if(!await v329PersistChange(owner,undo))return false;
      return await v329AfterCommit(owner,()=>render());
    }finally{busy=false;}
  }
 function changeFolder(k,action){
   const id=choice[k],g=folder(k,id),sc=scope(k,id),rawId=g?.rawId;
   if(id&&!g)return alert('پوشه دیگر در محدودهٔ جاری وجود ندارد.');
   if(action==='new-folder'){
     const raw=prompt('نام پوشه یا آلبوم جدید:');if(raw===null)return;
     try{
       const n=nameCheck(k,sc,raw);let next;do{next=uid();}while(store(k,sc).some(a=>a.id===next));
       mutation(()=>{store(k,sc).push({id:next,name:n,parentId:rawId||null,imageIds:[],...(k==='logos'?{catalogKind:'hotel-logo'}:{})});choice[k]=folderKey(sc,next);});
     }catch(e){alert(e.message);}
   }
   if(action==='rename-folder'){
     if(!g)return;const raw=prompt('نام جدید پوشه:',g.name);if(raw===null)return;
     try{const n=nameCheck(k,sc,raw,rawId);mutation(()=>{store(k,sc).find(x=>x.id===rawId).name=n;});}catch(e){alert(e.message);}
   }
   if(action==='remove-folder'){
     if(!g)return;
     if(folders(k).some(a=>a.parentId===id))return alert('ابتدا زیرپوشه‌ها را انتقال یا حذف کنید.');
     if(!confirm('آلبوم «'+g.name+'» حذف شود؟ تصاویر داخل آلبوم باقی می‌مانند.'))return;
     mutation(()=>{const a=store(k,sc),i=a.findIndex(x=>x.id===rawId);if(i>=0)a.splice(i,1);choice[k]='';});
   }
 }
 function selection(k){const valid=new Set(assets(k).map(a=>a.id));for(const id of checked[k])if(!valid.has(id))checked[k].delete(id);return [...checked[k]];}
 function members(k,remove){
   const host=document.querySelector('[data-v220-library="'+k+'"]'),id=host?.querySelector('[data-v220-destination]')?.value,g=folder(k,id);
   if(!g)return alert('پوشه مقصد را انتخاب کنید.');
   const allowed=new Set((g.scope==='public'?pub():priv()).map(x=>x.id)),ids=selection(k).filter(x=>allowed.has(x));
   if(!ids.length)return alert('هیچ تصویر سازگار با این آلبوم انتخاب نشده است.');
   mutation(()=>{const v=store(k,g.scope).find(x=>x.id===g.rawId);
     v.imageIds=remove?(v.imageIds||[]).filter(x=>!ids.includes(x)):[...new Set([...(v.imageIds||[]),...ids])];});
 }
 async function deleteSelected(k){
   const ids=selection(k);if(!ids.length)return;
   if(!confirm('حذف '+ids.length+' تصویر انجام شود؟ تصاویر مشترک فقط از نمایش کتابخانه حذف می‌شوند؛ تصاویر استفاده‌شده حفظ می‌شوند.'))return;
   const shared=ids.filter(id=>pub().some(x=>x.id===id)),local=k==='images'?ids.filter(id=>priv().some(x=>x.id===id)):[];
   let success=true;
   if(shared.length)success=await mutation(()=>{const set=new Set(shared);pub().forEach(a=>{if(set.has(a.id))a.catalogArchived=true;});});
    if(success&&local.length)success=await V.media.bulkRemove(local);
   if(success){checked[k].clear();render();}
 }
 function preview(k,id){
   const a=assets(k).find(x=>x.id===id);if(!a)return;
   const overlay=document.createElement('div');overlay.className='v220-preview-backdrop';
   overlay.innerHTML='<section class="v220-preview-dialog" role="dialog" aria-modal="true" aria-label="پیش‌نمایش">'+
      '<button class="btn" data-v220-preview-close>بستن ×</button><h3>'+H(a.name||'تصویر')+
      '</h3><img src="'+H(src(a))+'" alt="'+H(a.name||'تصویر')+'"></section>';
   const close=()=>{document.removeEventListener('keydown',key);overlay.remove();},key=e=>{if(e.key==='Escape'){e.preventDefault();close();}};
   overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('[data-v220-preview-close]'))close();});
   document.addEventListener('keydown',key);document.body.appendChild(overlay);overlay.querySelector('button')?.focus();
 }
 document.addEventListener('click',e=>{
   const root=e.target.closest?.('[data-v220-library]');if(!root)return;const k=root.dataset.v220Library;
   const folderButton=e.target.closest('[data-v220-folder]');
   if(folderButton){choice[k]=folderButton.dataset.v220Folder;checked[k].clear();render();return;}
   const button=e.target.closest('[data-v220-action]');if(!button)return;
   e.preventDefault();const action=button.dataset.v220Action,id=button.dataset.v220Id;
   if(['new-folder','rename-folder','remove-folder'].includes(action))return changeFolder(k,action);
   if(action==='all'){entries(k,choice[k]).forEach(x=>checked[k].add(x.id));render();return;}
   if(action==='none'){checked[k].clear();render();return;}
   if(action==='add-members'||action==='remove-members')return members(k,action==='remove-members');
   if(action==='delete')return deleteSelected(k);
   if(action==='preview')return preview(k,id);
   if(action==='rename'){if(priv().some(a=>a.id===id))V.media.rename(id);else V.media.renamePublic(id);}
   if(action==='copy')V.media.addPublicToProject(id);
 });
 document.addEventListener('change',e=>{
   const input=e.target.closest?.('[data-v220-select]'),root=input?.closest('[data-v220-library]');if(!root)return;
   const k=root.dataset.v220Library;if(input.checked)checked[k].add(input.dataset.v220Select);else checked[k].delete(input.dataset.v220Select);
   const del=root.querySelector('[data-v220-action="delete"]');if(del){del.disabled=!checked[k].size;del.textContent='حذف انتخاب‌شده‌ها ('+checked[k].size+')';}
   root.querySelectorAll('[data-v220-action="add-members"],[data-v220-action="remove-members"]').forEach(b=>b.disabled=!checked[k].size);
 });
 document.addEventListener('input',e=>{
   const input=e.target.closest?.('[data-v220-search]'),root=input?.closest('[data-v220-library]');if(!root)return;
   const q=input.value.toLocaleLowerCase();
   root.querySelectorAll('[data-v220-name]').forEach(x=>x.hidden=!x.dataset.v220Name.toLocaleLowerCase().includes(q));
 });
 const previousClose=V.media.closePicker?.bind(V.media);
 V.media.closePicker=function(){
   if(modal){const p=modal;modal=null;document.removeEventListener('keydown',p.key,true);p.overlay.remove();if(p.focus?.isConnected)p.focus.focus();}
   previousClose?.();
 };
 V.media.openPicker=function(opts={}){
   const request=V.mediaContext?.capture?.(),object=V.mediaContext?.selected?.(),c=V.mediaContext?.current?.();
   if(!request?.context||!V.mediaContext?.editable?.()||(opts.replaceOnly&&object?.type!=='image'))return;
   V.media.closePicker();
   const onlyShared=c?.type!=='page'||!['project','component'].includes(V.pageEditScope),owner=state;
   const overlay=document.createElement('div'),panel=document.createElement('section');
   overlay.className='v81-picker-backdrop';panel.className='v81-picker-dialog v220-picker';
   panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','انتخاب تصویر از کتابخانه');
   overlay.appendChild(panel);
   const p={overlay,panel,kind:'images',folder:'',focus:document.activeElement,key:null};
   function draw(focus=false){
     const images=entries(p.kind,p.folder,onlyShared);
     panel.innerHTML='<div class="v81-picker-heading"><strong>انتخاب تصویر</strong><button class="btn" data-v220-pick-close>بستن ×</button></div>'+
       '<div class="v220-tabs"><button class="btn '+(p.kind==='images'?'primary':'')+'" data-v220-pick-kind="images">کتابخانه تصاویر</button>'+
       '<button class="btn '+(p.kind==='logos'?'primary':'')+'" data-v220-pick-kind="logos">لوگوهای هتل‌ها</button></div>'+
       '<div class="v220-picker-layout"><aside class="v220-picker-sidebar">'+tree(p.kind,'picker',p.folder)+'</aside>'+
       '<div class="v220-picker-results"><label>جست‌وجو<input type="search" data-v220-pick-search placeholder="نام تصویر"></label>'+
       (images.length?'<div class="v81-picker-grid">'+images.map(a=>'<button class="v81-picker-item" data-v220-pick-asset="'+H(a.id)+'">'+
         '<img loading="lazy" alt="" src="'+H(src(a))+'"><span>'+H(a.name||'تصویر')+'</span></button>').join('')+'</div>':
         '<p class="muted">این پوشه تصویری ندارد.</p>')+'</div></div>';
     if(focus)panel.querySelector('[data-v220-pick-search]')?.focus();
   }
   p.key=e=>{
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();V.media.closePicker();return;}
     if(e.key==='Tab'){const all=[...panel.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
       if(all.length&&((e.shiftKey&&document.activeElement===all[0])||(!e.shiftKey&&document.activeElement===all[all.length-1]))){
         e.preventDefault();all[e.shiftKey?all.length-1:0].focus();
       }
     }
   };
   overlay.addEventListener('click',async e=>{
     if(e.target===overlay||e.target.closest('[data-v220-pick-close]'))return V.media.closePicker();
     const kind=e.target.closest('[data-v220-pick-kind]');
     if(kind){p.kind=kind.dataset.v220PickKind;p.folder='';draw(true);return;}
     const folder=e.target.closest('[data-v220-pick-folder]');
     if(folder){p.folder=folder.dataset.v220PickFolder;draw(true);return;}
     const item=e.target.closest('[data-v220-pick-asset]');if(!item)return;
     if(state!==owner||!V.mediaContext?.matches?.(request)||!V.mediaContext?.editable?.()){
       V.media.closePicker();alert('انتخاب تصویر معتبر نیست؛ پروژه یا عنصر تغییر کرده است.');return;
     }
     if(!entries(p.kind,p.folder,onlyShared).some(a=>a.id===item.dataset.v220PickAsset))return;
     if(opts.replaceOnly&&V.mediaContext?.selected?.()?.type!=='image')return;
     if(p.applying)return;p.applying=true;
     try{const applied=await V.media.place(item.dataset.v220PickAsset,false,()=>modal===p&&overlay.isConnected);
       if(applied!==false&&modal===p)V.media.closePicker();
     }finally{p.applying=false;}
   });
   overlay.addEventListener('input',e=>{if(!e.target.matches('[data-v220-pick-search]'))return;
     const q=e.target.value.toLocaleLowerCase();panel.querySelectorAll('[data-v220-pick-asset]').forEach(x=>x.hidden=!x.textContent.toLocaleLowerCase().includes(q));});
   modal=p;document.body.appendChild(overlay);document.addEventListener('keydown',p.key,true);draw(true);
 };
 V.media.importIntoFolder=async function(input,kind){
   if(!kinds.includes(kind)||lastOwner!==state||lastProject!==state.activeWorkspaceId){input.value='';return false;}
   const currentFolder=choice[kind],owner=state,workspace=owner.activeWorkspaceId,album=folder(kind,currentFolder);
   const record=album?store(kind,album.scope).find(a=>a.id===album.rawId):null;
   if(currentFolder&&!record){input.value='';return false;}
   const current=()=>state===owner&&state.activeWorkspaceId===workspace&&choice[kind]===currentFolder&&
     (!currentFolder||(store(kind,album.scope).includes(record)&&folder(kind,currentFolder)?.rawId===record.id));
   const oldIds=new Set(assets(kind).map(a=>a.id));
   if(kind==='logos'){if(!await V.media.importPublicFiles(input,'hotel-logo'))return false;}
   else if(!await V.media.importFiles(input))return false;
   if(!current()){alert('تصاویر ثبت شدند، اما مقصد پوشه تغییر کرد؛ عضویت جدید ثبت نشد.');return false;}
   if(!currentFolder)return true;
   const valid=new Set((album.scope==='public'?pub():priv()).map(a=>a.id));
   const added=assets(kind).filter(a=>!oldIds.has(a.id)&&valid.has(a.id));
   if(!added.length)return true;
   try{if(typeof V.flushStorage==='function')await V.flushStorage();}catch(e){return false;}
   if(!current()||added.some(a=>!(album.scope==='public'?pub():priv()).includes(a)||a.catalogArchived)){
     alert('تصاویر ثبت شدند، اما مقصد یا منابع تغییر کردند؛ عضویت جدید ثبت نشد.');return false;
   }
   return mutation(()=>{record.imageIds=[...new Set([...(record.imageIds||[]),...added.map(a=>a.id)])];});
 };
 imageLibraryView=()=>library('images');
 globalImageLibraryView=()=>library('logos');
 const templates=menuGroups.find(g=>g[0]==='قالب‌ها');
 if(templates){for(const item of templates[1]){if(item[0]==='v137library'||item[0]==='templates')item[1]='طراحی قالب‌ها';if(item[0]==='visual')item[1]='طراحی صفحات';}
   templates[1]=templates[1].filter(item=>item[0]!=='v93styles');}
 const operations=menuGroups.find(g=>g[0]==='عملیات');
 if(operations){const research=operations[1].find(x=>x[0]==='library');
   operations[1]=[['image-library','کتابخانه تصاویر'],['global-image-library','لوگوهای هتل‌ها'],['v93styles','کتابخانه استایل مرکزی'],...(research?[research]:[])];}
 const css=document.createElement('style');css.id='v220-explorer-css';
 css.textContent=`
 [data-v16-tone=toolbox]{--v17-panel-soft:#e8f3fa;--v17-panel-active:#d5eafa;--v17-panel-accent:#5188ad;--v17-panel-ink:#295b78}
 .v220-toolbox-slot{display:flex;flex-direction:column;gap:9px}
 .v220-toolbox-slot .v18-insert-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
 .v220-toolbox-slot .v18-icon-button,.v220-toolbox-slot .v80-once-tool,.v220-toolbox-slot>[data-v13-action="add"]{min-width:0;min-height:39px;border:1px solid #bad3df;border-radius:7px;display:flex;align-items:center;justify-content:center;background:#eef7fc;color:#254e65;padding:6px}
 .v220-toolbox-slot .v18-icon-button svg,.v220-toolbox-slot .v80-once-tool svg{height:19px;width:19px}
 .v220-toolbox-slot .v137-tools{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
 .v220-library{direction:rtl;min-width:0}.v220-library-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:15px}
 .v220-library-top h2{margin:0 0 6px}.v220-upload{cursor:pointer}
 .v220-layout{display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:13px;align-items:start;min-height:70vh}
 .v220-sidebar,.v220-results{background:#fff;border:1px solid #cfdfd8;border-radius:10px;padding:14px;min-width:0}
 .v220-sidebar{position:sticky;top:0;max-height:78vh;overflow:auto}
 .v220-heading{display:flex;align-items:center;justify-content:space-between;gap:7px;padding-bottom:10px;border-bottom:1px solid #e1eae6}
 .v220-tree{display:flex;flex-direction:column;gap:3px;margin:11px 0}
 .v220-branch{min-width:0}.v220-nested{padding-right:16px;margin-right:12px;border-right:1px dotted #a3bfb4}
 .v220-folder{display:flex;gap:7px;align-items:center;text-align:right;width:100%;background:transparent;border:1px solid transparent;border-radius:6px;padding:7px;cursor:pointer;color:#294f42}
 .v220-folder>span:nth-child(2){flex:1;min-width:0;overflow-wrap:anywhere}.v220-folder:hover{background:#edf8f1}
 .v220-folder.active{background:#dff1e8;border-color:#9dc6b0;font-weight:700}
 .v220-commands{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:10px 0}
 .v220-commands label{display:flex;align-items:center;gap:7px}
 .v220-commands input,.v220-commands select{max-width:190px;padding:7px}
 .v220-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(153px,1fr));gap:12px;margin-top:12px}
 .v220-card{border:1px solid #d6e3de;border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:7px;background:#fbfdfc;overflow-wrap:anywhere}
 .v220-card[hidden]{display:none}.v220-card label{margin:0;display:flex;align-items:center;gap:5px}.v220-card strong{font-size:12px}.v220-card small{font-size:10px;color:#678274}
 .v220-thumbnail{border:0;background:#eff5f2;width:100%;padding:5px;cursor:zoom-in;border-radius:5px}
 .v220-thumbnail img{width:100%;height:123px;object-fit:contain}
 .v220-card-actions{display:flex;gap:5px;flex-wrap:wrap;margin-top:auto}.v220-card-actions button{padding:5px 7px;font-size:11px}
 .v220-empty{padding:55px 15px;text-align:center;color:#6f887d;border:1px dashed #b4ccc2;border-radius:9px;margin-top:14px}
 .v220-tabs{display:flex;gap:8px;margin:10px 0}
 .v220-picker-layout{display:grid;grid-template-columns:minmax(180px,220px) minmax(0,1fr);gap:12px}
 .v220-picker-sidebar{border:1px solid #dae7e0;border-radius:8px;padding:8px;max-height:55vh;overflow:auto}
 .v220-picker-results{min-width:0;max-height:62vh;overflow:auto}
 .v220-preview-backdrop{position:fixed;inset:0;z-index:11000;background:#091823bb;display:grid;place-items:center;padding:20px}
 .v220-preview-dialog{background:#fff;padding:16px;border-radius:12px;max-width:95vw;max-height:94vh;overflow:auto;min-width:min(450px,90vw)}
 .v220-preview-dialog img{display:block;max-width:86vw;max-height:72vh;object-fit:contain;margin:auto}
 @media(max-width:800px){.v220-layout,.v220-picker-layout{grid-template-columns:1fr}.v220-sidebar{position:static;max-height:40vh}}
 @media print{.v220-library,.v220-preview-backdrop{display:none!important}}
 `;
 document.head.appendChild(css);render();
})();
