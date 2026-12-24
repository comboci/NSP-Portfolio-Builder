
(function(){
'use strict';
const V=V13,N=V.nsp={},K='application/x-nsp-data-control',C='application/x-nsp-component',views=new Map();let sharedEdits=Promise.resolve();
const copy=x=>JSON.parse(JSON.stringify(x)),storeBy=id=>(state.portfolios||[]).find(p=>p.id===id),pfc=()=>storeBy(V.editor.currentPage()?.portfolioId);
const collections=p=>p?.nspDataControls||[],labels={logo:'Hotel Logos',systems:'System Logos',hotelContext:'Hotel Context'};
const systemControlName=c=>c.systemName===true&&Object.hasOwn(labels,c.type)&&labels[c.type]===c.name;
function make(tag,a={},kids=[]){const e=document.createElement(tag);for(const[k,v] of Object.entries(a))if(k==='text')e.textContent=v;else if(k==='onclick')e.onclick=v;else e.setAttribute(k,String(v));e.append(...kids);return e;}
const btn=(text,onclick,attrs={})=>make('button',{class:'btn',type:'button',text,onclick,...attrs});
function trayButton(name,kind,onclick,attrs){
 const button=btn('',onclick,{title:name,...attrs});
 const icons={logo:'file-media',systems:'layers',hotels:'list-selection',hotelContext:'list-selection',delete:'trash',source:'symbol-namespace'};
 const glyphs={refresh:'<path d="M20 8a8 8 0 1 0 0 8M20 2V8H14"/>',shape:'<rect x="3" y="5" width="18" height="14" rx="1"/>',hotelContext:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5V19C4 23 20 23 20 19V5M4 12C4 16 20 16 20 12"/>',iranMap:'<path d="M3 5L9 2L15 5L21 2V19L15 22L9 19L3 22ZM9 2V19M15 5V22"/>',worldMap:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12H22M5 5H19M5 19H19"/>',website:'<path d="M10 14L14 10M8 16L6 18A4 4 0 0 1 0 12L6 6A4 4 0 0 1 12 6M16 8L18 6A4 4 0 0 1 24 12L18 18A4 4 0 0 1 12 18"/>'};
 button.innerHTML=glyphs[kind]?'<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:1.6">'+glyphs[kind]+'</svg>':V.icons[icons[kind]||'list-selection'];
 button.append(make('bdi',{text:name}));
 return button;
}
// Preserve both toolbox disclosure states while the editor re-renders.
const toolboxOpen={general:true,nsp:true,data:true};
function group(title,attr,key){
 const el=make('details',{class:'nsp-group',[attr]:'','aria-label':title},[make('summary',{text:title})]);
 el.open=toolboxOpen[key];
 el.addEventListener('toggle',()=>{if(el.isConnected)toolboxOpen[key]=el.open;});
 return el;
}
function toolboxButton(name,kind,onclick,attrs={}){
 const button=trayButton(name,kind,onclick,{class:'btn nsp-tool-item',...attrs});
 return button;
}
function selectOrAddControl(p,type){
 if(!p)return false;
 if(type==='hotels')return addControl(p,'hotelContext');
 return addControl(p,type);
}
function view(p){const k=JSON.stringify([state.activeWorkspaceId,p.id]);if(!views.has(k))views.set(k,{});return views.get(k);}
function change(p,field,fn,options={}){
 const owner=state,workspace=owner.activeWorkspaceId;
 const apply=async()=>{
   if(!p||state!==owner||state.activeWorkspaceId!==workspace||p!==storeBy(p.id)||!v329CanMutate()){
    alert('ویرایش کنترل ثبت نشد؛ پروژه یا وضعیت ذخیره تغییر کرده است.');return false;
  }
  const old=p[field],next=copy(old||[]);
  const media=options.imageCandidates?.length?V.media.planDecodedBatch(owner,options.imageCandidates):null;
  if(fn(next,media?.ids||[])===false)return false;
  p[field]=next;if(media?.added)owner.imageLibrary=media.after;
  if(!await v329PersistChange(owner,()=>{
   if(old===undefined)delete p[field];else p[field]=old;
   if(media?.added){if(media.before===undefined)delete owner.imageLibrary;else owner.imageLibrary=media.before;}
  }))return false;
  return v329AfterCommit(owner,()=>{V.media.noteDecodedBatch?.(owner,media);N.onSharedChange?.(p,field,old,next,options);patch();});
 };
 const request=sharedEdits.then(apply).catch(error=>{alert(String(error?.message||error));return false;});
 sharedEdits=request;
 return request;
}
function selectDataTarget(p,target){V.editor.nspSelectDataTarget(p,target);}
async function addControl(p,type){
 if(!labels[type]||!p)return false;
 const id=uid(),pageId=V.editor.currentPage()?.pageId;
 if(!await change(p,'nspDataControls',a=>{
  if(a.length>=40)return false;
  a.push({id,type,name:labels[type],systemName:true,entries:[],...(type==='hotelContext'?{sourceKind:'query',dataMode:'static',sourceProfileId:''}:{})});
 }))return false;
 if(p===pfc()&&pageId===V.editor.currentPage()?.pageId)selectDataTarget(p,{control:id});
 return id;
}
let trayMenuCleanup=null,trayMenuScope=null;
function closeTrayMenu(){
 trayMenuScope=null;
 if(trayMenuCleanup){const cleanup=trayMenuCleanup;trayMenuCleanup=null;cleanup();}
}
function openTrayMenu(editor,p,anchor,control,numberId){
 closeTrayMenu();
 const scope={owner:state,workspace:state.activeWorkspaceId,portfolio:p,id:control?.id};trayMenuScope=scope;
 const current=()=>tab==='visual'&&state===scope.owner&&state.activeWorkspaceId===scope.workspace&&state.activePortfolioId===p.id&&storeBy(p.id)===p&&(!control||collections(p).some(x=>x.id===scope.id));
 const menu=make('div',{class:'nsp-tray-menu pb-imperative no-print','data-nsp-tray-menu':'',role:'menu','aria-label':'Data Context actions'});
 function action(title,icon,fn){
  const item=trayButton(title,icon,()=>{const allowed=current();closeTrayMenu();if(allowed)fn();},{role:'menuitem'});
  menu.append(item);return item;
 }
 if(!control){
  menu.setAttribute('aria-label','Page Number');
  action('Delete','delete',()=>{void V.editor.openPageNumber({remove:true,numberId,legacy:!numberId});});
 }else{
  action('Delete','delete',()=>{void N.removeControl(p,control.id);});
  action('Refresh','refresh',()=>{if(control.type==='hotelContext')void N.refreshHotelContext?.(p,control.id);else{N.patch();V.editor.nspRefresh?.(p.pages.map(pg=>pg.id));}});
  action('Set Data Source','source',()=>{selectDataTarget(p,{control:control.id});V.dock?.show?.('properties');requestAnimationFrame(()=>{const node=document.querySelector('[data-nsp-control-properties] [data-nsp-data-source]');node?.scrollIntoView({block:'nearest'});node?.focus();});});
 }
 // The tray is rebuilt on normal Ant/editor render. Keep this native transient
 // widget in the current runtime body and guard its action against any scope change.
 document.body.append(menu);
 const visible=anchor.nextElementSibling?.querySelector('[data-pb-visible-control]')||anchor;
 const rect=visible.getBoundingClientRect();
 const left=Math.max(8,Math.min(window.innerWidth-230,rect.left+rect.width/2-105));
 menu.style.left=left+'px';menu.style.bottom='calc(var(--nsp-tray-height, 44px) + 6px)';menu.style.zIndex='1400';
 const dismiss=e=>{if(!menu.contains(e.target)&&!visible.contains(e.target))closeTrayMenu();};
 document.addEventListener('pointerdown',dismiss,true);
 trayMenuCleanup=()=>{menu.remove();document.removeEventListener('pointerdown',dismiss,true);};
 menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTrayMenu();const active=[...(document.querySelector('[data-nsp-tray]')?.querySelectorAll('[data-nsp-control]')||[])].find(n=>n.dataset.nspControl===scope.id);(active?.nextElementSibling?.querySelector('[data-pb-visible-control]')||active||visible).focus();}});
 menu.querySelector('button')?.focus();
}
const heightKey='nsp-portfolio-data-tray-height';
let trayHeight=0,trayPinned=true;
const pinKey='nsp-bottom-tray-pinned';
try{trayPinned=localStorage.getItem(pinKey)!=='0';}catch{}
try{trayHeight=Number(localStorage.getItem(heightKey))||0;}catch{}
const clampHeight=value=>Math.round(Math.max(44,Math.min(Math.max(44,window.innerHeight*.45),value)));
function applyTrayHeight(value,handle){trayHeight=clampHeight(value);document.body.style.setProperty('--nsp-tray-height',trayHeight+'px');
 // The React surface has a scoped body rule with its own default height.
 document.body.style.setProperty('--pb-tray-size',trayHeight+'px');
 if(handle){handle.setAttribute('aria-valuenow',String(trayHeight));handle.setAttribute('aria-valuemax',String(Math.max(44,Math.floor(window.innerHeight*.45))));}}
function saveTrayHeight(){try{localStorage.setItem(heightKey,String(trayHeight));}catch{}}
function mountResize(tray){
 const handle=make('div',{class:'nsp-tray-resize','data-nsp-tray-resize':'',role:'separator',tabindex:0,'aria-label':'Resize Data Context panel','aria-orientation':'horizontal','aria-valuemin':44});
 tray.prepend(handle);if(trayHeight)applyTrayHeight(trayHeight,handle);
 else{handle.setAttribute('aria-valuenow','44');handle.setAttribute('aria-valuemax',String(Math.max(44,Math.floor(window.innerHeight*.45))));}
 handle.ondblclick=()=>{applyTrayHeight(tray.getBoundingClientRect().height>45?44:160,handle);saveTrayHeight();};
 handle.title='برای تغییر ارتفاع بکشید یا دوبار کلیک کنید';
 let drag=null;
 handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();drag={id:e.pointerId,y:e.clientY,height:tray.getBoundingClientRect().height};handle.setPointerCapture(e.pointerId);};
 handle.onpointermove=e=>{if(drag?.id===e.pointerId)applyTrayHeight(drag.height+drag.y-e.clientY,handle);};
 const finish=e=>{if(drag?.id===e.pointerId){drag=null;saveTrayHeight();}};
 handle.onpointerup=finish;handle.onpointercancel=finish;handle.onlostpointercapture=finish;
 handle.onkeydown=e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const h=tray.getBoundingClientRect().height;applyTrayHeight(e.key==='Home'?44:e.key==='End'?window.innerHeight*.45:h+(e.key==='ArrowUp'?12:-12),handle);saveTrayHeight();};
}
window.addEventListener('resize',()=>{const h=document.querySelector('[data-nsp-tray-resize]');if(h&&trayHeight)applyTrayHeight(trayHeight,h);});
function setTypeFooter(editor,type){
 const panel=editor.querySelector('[data-v16-panel="properties"]'),old=panel?.querySelector('[data-nsp-control-type]');
 if(!panel)return;if(!type){old?.remove();return;}
 const footer=old||make('div',{class:'nsp-control-type','data-nsp-control-type':'','aria-label':'Control type'});
 footer.textContent='Type: '+type;if(!old)panel.append(footer);
}
function patch(){
 if(trayMenuScope&&(tab!=='visual'||trayMenuScope.owner!==state||trayMenuScope.workspace!==state.activeWorkspaceId||trayMenuScope.portfolio.id!==state.activePortfolioId||storeBy(trayMenuScope.portfolio.id)!==trayMenuScope.portfolio||!collections(trayMenuScope.portfolio).some(x=>x.id===trayMenuScope.id)))closeTrayMenu();
 const editor=document.querySelector('[data-v13-editor]');if(!editor)return;
 const slot=editor.querySelector('[data-v220-toolbox-slot]'),p=pfc(),draft=N.definitionEditor?.isDraft?.();
 if(slot){
  if(!slot.querySelector('[data-nsp-general]')){
   const general=group('General','data-nsp-general','general'),special=group('NSP','data-nsp-tools','nsp'),data=group('Data Context','data-nsp-data-tools','data');
   for(const n of Array.from(slot.children)){const l=n.querySelector('.v227-components');if(l)special.append(l);(n.matches('.v227-components')?special:general).append(n);}
   if(!general.querySelector('[data-v13-type=shape]')){
    const shape=toolboxButton('Shape','shape',null,{'data-v13-action':'add','data-v13-type':'shape',draggable:true});
    shape.disabled=!!general.querySelector('[data-v13-action="add"]:disabled');general.append(shape);
   }
   slot.append(general,special,data);
  }
  if(p&&!draft){
   slot.querySelectorAll('[data-v13-type="pageNumber"]:not([data-number-tool])').forEach(b=>b.remove());
   const general=slot.querySelector('[data-nsp-general]');
   if(general&&!general.querySelector('[data-number-tool]')){
    const tool=toolboxButton('Page Number','pageNumber',null,{'data-number-tool':'','data-v13-action':'add','data-v13-type':'pageNumber',draggable:true});
    tool.disabled=!!general.querySelector('[data-v13-action="add"]:disabled');general.append(tool);
   }
  }
  slot.querySelector('[data-nsp-builtins]')?.remove();
  slot.querySelector('[data-nsp-data-items]')?.remove();
  const host=make('div',{'data-nsp-builtins':''}),dataHost=make('div',{'data-nsp-data-items':''});
  // Page insertion is forbidden while its template/content is locked; portfolio data controls remain independent.
  const currentPage=p?.pages?.find(pg=>pg.id===V.editor.currentPage()?.pageId);
  const pageInsertDisabled=!!(currentPage?.locked||currentPage?.contentLocked);
  const applyPageLock=b=>{if(pageInsertDisabled){b.disabled=true;b.draggable=false;b.setAttribute('data-pb-page-lock-reason','');b.setAttribute('aria-description',document.body.lang==='en'?'This page is locked.':'صفحه قفل است.');}return b;};
  if(pageInsertDisabled)slot.querySelectorAll('[data-nsp-general] [data-v13-action="add"],[data-nsp-general] [data-v13-action="add-once"]').forEach(applyPageLock);
  if(draft)N.definitionEditor?.mountTools?.(host);
  if(p){
   // Each visible NSP component occupies one row, like the General toolbox.
   for(const d of N.toolDefinitions?.()||[]){
    const kind=d.nspBase==='hotelGrid'?'systems':d.nspBase==='hotelView'?'logo':'hotels';
    const b=applyPageLock(toolboxButton(d.name,kind,()=>N.insert(d),{'data-nsp-insert':d.id,draggable:true}));
    b.ondragstart=e=>{if(b.disabled){e.preventDefault();return;}e.dataTransfer?.setData(C,d.id);if(e.dataTransfer)e.dataTransfer.effectAllowed='copy';};
    host.append(b);
   }
   if(!draft){for(const [type,name,icon] of [['ourWebsite','Our Website','website'],['iranResume','Iran Resume','iranMap'],['worldResume','World Resume','worldMap']])host.append(applyPageLock(toolboxButton(name,icon,null,{'data-v13-action':'add','data-v13-type':type,draggable:true})));}
   // Toolbox tools create nonvisual controls in the footer; the footer only manages existing controls.
   if(!draft){
    for(const [type,name] of [['hotels','Hotel Context'],['logo','Hotel Logos'],['systems','System Logos']]){
     const b=toolboxButton(name,type==='hotels'?'hotelContext':type,()=>{void selectOrAddControl(p,type);},
      {'data-nsp-add-control':type,draggable:true,title:name});
     b.ondragstart=e=>{e.dataTransfer?.setData(K,type);if(e.dataTransfer)e.dataTransfer.effectAllowed='copy';};
     dataHost.append(b);
    }
   }
   if(N.definitionEditor)host.append(toolboxButton('Component Editor','systems',()=>N.definitionEditor.navigate(),{'data-nsp-component-editor':''}));
  }
  slot.querySelector('[data-nsp-tools]').append(host);
  const dataGroup=slot.querySelector('[data-nsp-data-tools]');dataGroup.append(dataHost);dataGroup.hidden=!p||!!draft;
 }
 editor.querySelector('[data-nsp-tray]')?.remove();
 if(!p){setTypeFooter(editor,'');N.scheduleLiveHotelContexts?.(null);return;}
 const u=view(p),target=V.editor.nspDataTarget();
 u.control=target?.control;u.section=target?.section;
 const row=make('div',{class:'nsp-tray-row'}),tray=make('aside',{class:'nsp-tray no-print','data-nsp-tray':'','aria-label':'Data Contexts'},[row]);
 mountResize(tray);
 const pin=btn('',()=>{
  trayPinned=!trayPinned;closeTrayMenu();syncPin();
  try{localStorage.setItem(pinKey,trayPinned?'1':'0');}catch{}
 },{'data-tray-pin':''});
 pin.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 3h14M8 3v7l-4 5h16l-4-5V3M12 15v7"/></svg>';
 function syncPin(){
  tray.classList.toggle('tray-collapsed',!trayPinned);
  pin.title=trayPinned?'جمع کردن نوار پایین':'باز کردن و ثابت نگه داشتن نوار پایین';
  pin.setAttribute('aria-label',pin.title);
  pin.setAttribute('aria-expanded',String(trayPinned));
  pin.setAttribute('aria-pressed',String(trayPinned));
 }
 tray.append(pin);syncPin();
 for(const item of state.pageNumberControls||[]){
  const el=trayButton(item.name,'pageNumber',()=>void V.editor.openPageNumber({numberId:item.id}),{'data-nsp-page-number':item.id,'aria-label':'Page Number · '+item.name,'aria-pressed':p.pages.find(pg=>pg.id===V.editor.currentPage()?.pageId)?.pageNumberControlId===item.id});
  el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openTrayMenu(editor,p,el,null,item.id);};row.append(el);
 }
 if(p.pageNumberDefinition||(!Object.hasOwn(p,'pageNumberDefinition')&&V.graphicsCore.scene.legacyNumberMaster(p))){
  const number=trayButton((p.pageNumberDefinition?.name||'Page Number')+' (Default)','pageNumber',()=>{void V.editor.openPageNumber({legacy:true});},{'data-nsp-page-number':'','aria-label':'Page Number'});
  number.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openTrayMenu(editor,p,number,null);};
  row.append(number);
 }
 for(const c of collections(p)){
  // Left click selects the control; Properties is revealed only by an explicit dock/action request.
  const controlButton=trayButton(c.name,c.type,()=>{
   selectDataTarget(p,{control:c.id});
  },{'data-nsp-control':c.id,'aria-pressed':u.control===c.id,...(systemControlName(c)?{'data-pb-system-control-name':''}:{})});
  // Right click / context-menu key provides the actions without the browser's menu.
  controlButton.oncontextmenu=e=>{
   e.preventDefault();
   e.stopPropagation();
   // Opening the menu is not an edit or selection change. The requested
   // command, if still in scope, owns any later selection or mutation.
   openTrayMenu(editor,p,controlButton,c);
  };
  row.append(controlButton);
 }
 N.mountTray?.(p,row,u);
  const inspector=editor.querySelector('[data-nsp-inspector]');
 if(inspector){
  inspector.replaceChildren();
  if(u.control){
   const c=collections(p).find(x=>x.id===u.control);
   if(!c){selectDataTarget(p,null);return;}
   const section=make('section',{'data-nsp-control-properties':''},[make('strong',{text:c.name,...(systemControlName(c)?{'data-pb-system-control-name':''}:{})})]);
   N.mountControl?.(section,p,c);inspector.append(section);
   setTypeFooter(editor,labels[c.type]||c.type);
  }else{setTypeFooter(editor,'');N.mountSection?.(inspector,p,u);}
 }else setTypeFooter(editor,'');
 editor.append(tray);
 row.scrollLeft=u.trayScrollLeft||0;
 row.onscroll=()=>{if(row.isConnected)u.trayScrollLeft=row.scrollLeft;};
 N.scheduleLiveHotelContexts?.(tab==='visual'?p:null);
}
function accept(e){return pfc()&&e.target.closest('[data-v13-editor] .v13-canvas-scroll,[data-nsp-tray]')&&Array.from(e.dataTransfer?.types||[]).some(t=>t===K||t===C);}
document.addEventListener('dragover',e=>{if(accept(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';}},true);
document.addEventListener('drop',e=>{if(!accept(e))return;e.preventDefault();e.stopPropagation();const t=e.dataTransfer.getData(K);if(t)return void selectOrAddControl(pfc(),t);
 const d=N.toolDefinitions?.().find(x=>x.id===e.dataTransfer.getData(C)),surface=e.target.closest('[data-v13-surface]')||document.querySelector('[data-v13-editor] [data-v13-surface]');if(d&&surface)N.insert(d,{surface,x:e.clientX,y:e.clientY});},true);
Object.assign(N,{copy,storeBy,pfc,collections,make,btn,trayButton,patch,change,addControl,view,selectDataTarget,systemControlName});
const before=render;render=function(){const r=before.apply(this,arguments);patch();return r;};patch();
})();
