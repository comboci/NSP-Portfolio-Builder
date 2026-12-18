
(function(){
'use strict';
const V=window.V13;
let inlineInput=null,menuContext=null,blankSurface=null;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(a,label,other='')=>'<button type="button" '+a+' '+other+'>'+label+'</button>';
const rule='<div class="v241-context-rule" role="separator"></div>';
function close(){document.getElementById('v137-menu')?.remove();}
function show(e,html,token){
 close();
 menuContext=V.mediaContext.capture();
 const menu=document.createElement('div');
 menu.id='v137-menu';menu.className='v236-object-menu v241-context no-print';
 menu.setAttribute('role','menu');
 Object.assign(menu.style,{position:'fixed',zIndex:'2147483640',direction:'rtl'});
 menu.dataset.v236X=String(e.clientX);menu.dataset.v236Y=String(e.clientY);
 if(token)menu.dataset.v241Token=token;
 menu.innerHTML=html;document.body.appendChild(menu);
 const box=menu.getBoundingClientRect();
 menu.style.left=Math.max(8,Math.min(window.innerWidth-box.width-8,e.clientX))+'px';
 menu.style.top=Math.max(8,Math.min(window.innerHeight-box.height-8,e.clientY))+'px';
}
function onContext(e){
 if(!e.target?.closest?.('[data-v13-editor]'))return;
 const input=e.target.closest?.('[data-v18-inline-editor]');
 const node=e.target.closest?.('[data-v13-canvas-host] [data-v13-object-token]');
 const paper=e.target.closest?.('[data-v13-editor] [data-v13-surface]');
 if(!input&&!node&&!paper)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(input){
  inlineInput=input;
  show(e,'<div class="v241-context-title">ویرایش متن</div>'+
    btn('data-v241-inline-all','انتخاب همهٔ متن · Ctrl+A')+
    btn('data-v241-inline-paste','چسباندن متن · Ctrl+V'));
  return;
 }
 inlineInput=null;blankSurface=null;
 if(!node){
  const slot=paper?.closest('[data-v287-active]');
  if(slot&&slot.dataset.v287Active!=='true')return;
  blankSurface=paper;
  show(e,'<div class="v241-context-title">صفحه · فضای خالی</div>'+
   btn('data-v241-blank-paste','چسباندن آبجکت · Ctrl+V',V.editor?.canPasteObjects?.()?'':'disabled')+
   btn('data-v236-paste-text','چسباندن متن از کلیپ‌بورد')+rule+
   btn('data-v13-action="add" data-v13-type="text"','افزودن متن'));
  return;
 }
 const token=node.dataset.v13ObjectToken,obj=V.editor?.selectContextObject?.(token,true);
 if(!obj)return;
 const isText=obj.type==='text',region=obj.type==='block',custom=obj.type==='custom';
 const common='<div class="v241-context-title">آبجکت · '+esc(obj.name||obj.type)+'</div>'+
  (isText?btn('data-v241-object-all','انتخاب همهٔ متن · Ctrl+A'):'')+
  btn('data-v13-action="clipboard-copy"','کپی آبجکت · Ctrl+C')+
  btn('data-v13-action="clipboard-cut"','برش آبجکت · Ctrl+X')+
  btn('data-v13-action="clipboard-paste"','چسباندن آبجکت · Ctrl+V',V.editor?.canPasteObjects?.()?'':'disabled')+
  btn('data-v236-paste-text','چسباندن متن از کلیپ‌بورد')+rule;
 const extra=custom?
  btn('data-v137-action="edit-component" data-v137-id="'+esc(obj.componentId)+'"','ویرایش تعریف کامپوننت')+
  btn('data-v137-action="detach-component"','قطع ارتباط کامپوننت')+
  btn('data-v137-action="duplicate-instance"','تکثیر نمونه')+
  btn('class="danger" data-v137-action="delete-instance"','حذف نمونه'):
  btn('data-v137-action="new-component"','تبدیل انتخاب به کامپوننت')+
  btn('class="danger" data-v13-action="delete-object"',region?'حذف Region و محتوا':'حذف آبجکت');
 show(e,common+extra,token);
}
window.addEventListener('contextmenu',onContext,true);
// In the React module, the outer Window sees a retargeted shadow host.
// Listen on the runtime document as well, only for the actual blank paper.
// Object, inline text and form controls keep their existing handlers.
document.addEventListener('contextmenu',e=>{
 const target=e.target;
 if(e.defaultPrevented||!target?.closest?.('[data-v13-editor] [data-v13-surface]'))return;
 if(target.closest('[data-v13-object-token],input,textarea,select,button,[contenteditable],[data-v18-inline-editor]'))return;
 onContext(e);
},true);

window.addEventListener('pointerdown',e=>{
 if(inlineInput&&e.target.closest?.('#v137-menu'))e.stopPropagation();
},true);
async function clipboard(){
 try{const s=await navigator.clipboard?.readText?.();if(s)return s;}catch(e){}
 return prompt('در Firefox متن را با Ctrl+V اینجا Paste و سپس تأیید کنید:','');
}
window.addEventListener('click',async e=>{
 const opened=e.target.closest?.('#v137-menu.v241-context'),context=menuContext;
 const current=()=>opened?.isConnected&&menuContext===context&&tab==='visual'&&V.mediaContext.matches(context);
 const blankPaste=e.target.closest?.('[data-v241-blank-paste]');
 if(opened&&blankPaste){
  e.preventDefault();e.stopImmediatePropagation();
  const surface=blankSurface,fresh=V.mediaContext.capture();
  if(blankPaste.disabled||!surface?.isConnected||!context||tab!=='visual'||fresh.owner!==context.owner||
    fresh.page!==context.page||fresh.context!==context.context||fresh.epoch!==context.epoch){close();return;}
  const x=Number(opened.dataset.v236X),y=Number(opened.dataset.v236Y);
  close();
  V.editor?.pasteObjectsAt?.({surface,x,y});
  return;
 }
 if(opened&&!current()){e.preventDefault();e.stopImmediatePropagation();opened.remove();return;}
 const all=e.target.closest?.('[data-v241-inline-all]'),paste=e.target.closest?.('[data-v241-inline-paste]'),
       objectAll=e.target.closest?.('[data-v241-object-all]');
 if(!all&&!paste&&!objectAll)return;
 e.preventDefault();e.stopImmediatePropagation();
 const menu=e.target.closest('#v137-menu'),token=menu?.dataset.v241Token;
 if(all&&inlineInput?.isConnected){inlineInput.focus({preventScroll:true});inlineInput.select();}
 if(objectAll&&token)V.editor?.selectAllTextForToken?.(token);
 if(paste&&inlineInput?.isConnected){
  const input=inlineInput,s=await clipboard();
  if(!current()||inlineInput!==input)return;
  if(s!==null&&s!==undefined&&input.isConnected){
   input.setRangeText(s,input.selectionStart,input.selectionEnd,'end');
   input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true});
  }
 }
 close();if(!paste)inlineInput=null;
},true);
window.addEventListener('pointerdown',e=>{
 const menu=document.getElementById('v137-menu');
 if(menu&&!menu.contains(e.target)){close();inlineInput=null;}
},true);
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.getElementById('v137-menu')){close();inlineInput=null;}
},true);
})();
