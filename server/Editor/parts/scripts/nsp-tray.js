
(function(){
'use strict';
const V=V13,N=V.nsp={},K='application/x-nsp-data-control',C='application/x-nsp-component',views=new Map();let sharedEdits=Promise.resolve();
const copy=x=>JSON.parse(JSON.stringify(x)),storeBy=id=>(state.portfolios||[]).find(p=>p.id===id),pfc=()=>storeBy(V.editor.currentPage()?.portfolioId);
const collections=p=>p?.nspDataControls||[],labels={logo:'Logo',systems:'System Logos',hotelContext:'Hotel Context'};
function make(tag,a={},kids=[]){const e=document.createElement(tag);for(const[k,v] of Object.entries(a))if(k==='text')e.textContent=v;else if(k==='onclick')e.onclick=v;else e.setAttribute(k,String(v));e.append(...kids);return e;}
const btn=(text,onclick,attrs={})=>make('button',{class:'btn',type:'button',text,onclick,...attrs});
function trayButton(name,kind,onclick,attrs){
 const button=btn('',onclick,{title:name,...attrs});
 const icons={logo:'file-media',systems:'layers',hotels:'list-selection',hotelContext:'list-selection'};
 const glyphs={hotelContext:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5V19C4 23 20 23 20 19V5M4 12C4 16 20 16 20 12"/>',iranMap:'<path d="M3 5L9 2L15 5L21 2V19L15 22L9 19L3 22ZM9 2V19M15 5V22"/>',worldMap:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12H22M5 5H19M5 19H19"/>',website:'<path d="M10 14L14 10M8 16L6 18A4 4 0 0 1 0 12L6 6A4 4 0 0 1 12 6M16 8L18 6A4 4 0 0 1 24 12L18 18A4 4 0 0 1 12 18"/>'};
 button.innerHTML=glyphs[kind]?'<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:1.6">'+glyphs[kind]+'</svg>':V.icons[icons[kind]||'list-selection'];
 button.append(make('bdi',{text:name}));
 return button;
}
// Preserve both toolbox disclosure states while the editor re-renders.
const toolboxOpen={general:true,nsp:true};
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
  if(fn(next)===false)return false;
   p[field]=next;
   if(!await v329PersistChange(owner,()=>{if(old===undefined)delete p[field];else p[field]=old;}))return false;
   return v329AfterCommit(owner,()=>{N.onSharedChange?.(p,field,old,next,options);patch();});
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
  a.push({id,type,name:labels[type],entries:[]});
 }))return false;
 if(p===pfc()&&pageId===V.editor.currentPage()?.pageId)selectDataTarget(p,{control:id});
 return id;
}
let trayMenuCleanup=null;
function closeTrayMenu(){
 if(trayMenuCleanup){const cleanup=trayMenuCleanup;trayMenuCleanup=null;cleanup();}
}
function openTrayMenu(editor,p,anchor,control){
 closeTrayMenu();
 const menu=make('div',{class:'nsp-tray-menu','data-nsp-tray-menu':'',role:'menu','aria-label':'عملیات کنترل داده'});
 function action(title,fn){
  const item=btn(title,()=>{closeTrayMenu();fn();},{role:'menuitem'});
  menu.append(item);return item;
 }
 if(control){
  action('حذف',()=>{void N.removeControl(p,control.id);});
  if(control.type==='hotelContext')action('Refresh',()=>{void N.refreshHotelContext?.(p,control.id);});
 }
 editor.querySelector('[data-nsp-tray]').append(menu);
 const rect=anchor.getBoundingClientRect();
 const left=Math.max(8,Math.min(window.innerWidth-230,rect.left+rect.width/2-105));
 menu.style.left=left+'px';
 const dismiss=e=>{if(!menu.contains(e.target)&&!anchor.contains(e.target))closeTrayMenu();};
 document.addEventListener('pointerdown',dismiss,true);
 trayMenuCleanup=()=>{menu.remove();document.removeEventListener('pointerdown',dismiss,true);};
 menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTrayMenu();anchor.focus();}});
 menu.querySelector('button')?.focus();
}
function patch(){
 const editor=document.querySelector('[data-v13-editor]');if(!editor)return;
 const slot=editor.querySelector('[data-v220-toolbox-slot]'),p=pfc(),draft=N.definitionEditor?.isDraft?.();
 if(slot){
  if(!slot.querySelector('[data-nsp-general]')){
   const general=group('General','data-nsp-general','general'),special=group('NSP','data-nsp-tools','nsp');
   for(const n of Array.from(slot.children)){const l=n.querySelector('.v227-components');if(l)special.append(l);(n.matches('.v227-components')?special:general).append(n);}
   if(!general.querySelector('[data-v13-type=shape]'))general.append(make('button',{class:'btn',type:'button','data-v13-action':'add','data-v13-type':'shape',draggable:true,text:'مستطیل / Shape'}));
   slot.append(general,special);
  }
  slot.querySelector('[data-nsp-builtins]')?.remove();
  const host=make('div',{'data-nsp-builtins':''});
  if(draft)N.definitionEditor?.mountTools?.(host);
  if(p){
   // Each visible NSP component occupies one row, like the General toolbox.
   for(const d of N.toolDefinitions?.()||[]){
    const kind=d.nspBase==='hotelGrid'?'systems':d.nspBase==='hotelView'?'logo':'hotels';
    const b=toolboxButton(d.name,kind,()=>N.insert(d),{'data-nsp-insert':d.id,draggable:true});
    b.ondragstart=e=>{e.dataTransfer?.setData(C,d.id);if(e.dataTransfer)e.dataTransfer.effectAllowed='copy';};
    host.append(b);
   }
   if(!draft){for(const [type,name,icon] of [['ourWebsite','Our Website','website'],['iranResume','Iran Resume','iranMap'],['worldResume','World Resume','worldMap']])host.append(toolboxButton(name,icon,null,{'data-v13-action':'add','data-v13-type':type,draggable:true}));}
   // Toolbox tools create nonvisual controls in the footer; the footer only manages existing controls.
   if(!draft){
    host.append(make('div',{class:'nsp-tool-separator',role:'separator'}));
    for(const [type,name] of [['hotels','Hotel Context'],['logo','لوگوی هتل'],['systems','لوگوهای سیستم']]){
     const b=toolboxButton(name,type==='hotels'?'hotelContext':type,()=>{void selectOrAddControl(p,type);},
      {'data-nsp-add-control':type,draggable:true,title:name});
     b.ondragstart=e=>{e.dataTransfer?.setData(K,type);if(e.dataTransfer)e.dataTransfer.effectAllowed='copy';};
     host.append(b);
    }
   }
   if(N.definitionEditor)host.append(toolboxButton('Component Editor','systems',()=>N.definitionEditor.navigate(),{'data-nsp-component-editor':''}));
  }
  slot.querySelector('[data-nsp-tools]').append(host);
  slot.querySelector('[data-nsp-data-tools]')?.remove();
 }
 // A rerender invalidates the tray and its anchor; release the old context menu.
 closeTrayMenu();
 editor.querySelector('[data-nsp-tray]')?.remove();
 if(!p)return;
 const u=view(p),target=V.editor.nspDataTarget();
 u.control=target?.control;u.section=target?.section;
 const row=make('div',{class:'nsp-tray-row'}),tray=make('aside',{class:'nsp-tray no-print','data-nsp-tray':'','aria-label':'کنترل‌های غیرچاپی پورتفولیو'},[row]);
 for(const c of collections(p)){
  // Left click selects the control and opens only its Properties inspector.
  const controlButton=trayButton(c.name,c.type,()=>{
   selectDataTarget(p,{control:c.id});
  },{'data-nsp-control':c.id,'aria-pressed':u.control===c.id});
  // Right click / context-menu key provides the actions without the browser's menu.
  controlButton.oncontextmenu=e=>{
   e.preventDefault();
   e.stopPropagation();
   // Selection rebuilds the editor: use its new live button as the menu anchor.
   selectDataTarget(p,{control:c.id});
   const activeEditor=document.querySelector('[data-v13-editor]');
   const anchor=Array.from(activeEditor?.querySelectorAll('[data-nsp-control]')||[])
    .find(button=>button.getAttribute('data-nsp-control')===c.id);
   if(activeEditor&&anchor)openTrayMenu(activeEditor,p,anchor,c);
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
   const section=make('section',{'data-nsp-control-properties':''},[make('strong',{text:c.name})]);
   N.mountControl?.(section,p,c);inspector.append(section);
  }else N.mountSection?.(inspector,p,u);
 }
 editor.append(tray);
 row.scrollLeft=u.trayScrollLeft||0;
 row.onscroll=()=>{if(row.isConnected)u.trayScrollLeft=row.scrollLeft;};
}
function accept(e){return pfc()&&e.target.closest('[data-v13-editor] .v13-canvas-scroll,[data-nsp-tray]')&&Array.from(e.dataTransfer?.types||[]).some(t=>t===K||t===C);}
document.addEventListener('dragover',e=>{if(accept(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';}},true);
document.addEventListener('drop',e=>{if(!accept(e))return;e.preventDefault();e.stopPropagation();const t=e.dataTransfer.getData(K);if(t)return void selectOrAddControl(pfc(),t);
 const d=N.toolDefinitions?.().find(x=>x.id===e.dataTransfer.getData(C)),surface=e.target.closest('[data-v13-surface]')||document.querySelector('[data-v13-editor] [data-v13-surface]');if(d&&surface)N.insert(d,{surface,x:e.clientX,y:e.clientY});},true);
Object.assign(N,{copy,storeBy,pfc,collections,make,btn,trayButton,patch,change,addControl,view,selectDataTarget});
const before=render;render=function(){const r=before.apply(this,arguments);patch();return r;};patch();
})();
