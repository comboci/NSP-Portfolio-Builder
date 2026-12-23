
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
 if(token)menu.dataset.v241Token=token;else menu.dataset.pbBlankContext='';
 menu.innerHTML=html;document.body.appendChild(menu);
 const box=menu.getBoundingClientRect();
 menu.style.left=Math.max(8,Math.min(window.innerWidth-box.width-8,e.clientX))+'px';
 menu.style.top=Math.max(8,Math.min(window.innerHeight-box.height-8,e.clientY))+'px';
}
function onContext(e){
 if(!e.target?.closest?.('[data-v13-editor]'))return;
 if(e.target.closest?.('input,textarea,select,[contenteditable],[data-v18-inline-editor]'))return;
 const node=e.target.closest?.('[data-v13-canvas-host] [data-v13-object-token]');
 const paper=e.target.closest?.('[data-v13-editor] [data-v13-surface]');
 if(!node&&!paper)return;
 e.preventDefault();e.stopImmediatePropagation();
 inlineInput=null;blankSurface=null;
 if(!node){
  const slot=paper?.closest('[data-v287-active]');
  if(slot&&slot.dataset.v287Active!=='true')return;
  blankSurface=paper;
  const info=V.editor.blankPageContext?.(),disabled=info?.editable?'':'disabled';
  const lang=(document.body.getAttribute('lang')||'').toLowerCase().startsWith('en')?'en':'fa';
  const words=lang==='en'?{title:'Blank canvas',paste:'Paste object',pasteText:'Paste text',all:'Select all',properties:'Page properties',add:'Add text',writing:'Page direction',ltr:'Left to right',rtl:'Right to left',orientation:'Paper orientation',portrait:'Portrait',landscape:'Landscape',paper:'Paper size'}:{title:'صفحه · فضای خالی',paste:'چسباندن آبجکت',pasteText:'چسباندن متن',all:'انتخاب همه',properties:'ویژگی‌های صفحه',add:'افزودن متن',writing:'جهت نوشتار صفحه',ltr:'چپ به راست',rtl:'راست به چپ',orientation:'حالت کاغذ',portrait:'عمودی',landscape:'افقی',paper:'اندازه کاغذ'};
  const option=(action,value,label,active)=>btn('data-v241-blank-command="'+action+'" data-v241-blank-value="'+value+'" role="menuitemradio" aria-checked="'+active+'"',esc(label),disabled);
  const group=(label,items)=>'<div class="v241-context-title">'+esc(label)+'</div>'+items.join('');
  const formats=info?.pageId?rule+
   group(words.writing,[option('writing-direction','ltr',words.ltr,info.writingDirection==='ltr'),option('writing-direction','rtl',words.rtl,info.writingDirection==='rtl')])+
   group(words.orientation,[option('orientation','portrait',words.portrait,info.orientation==='portrait'),option('orientation','landscape',words.landscape,info.orientation==='landscape')])+
   group(words.paper,['A4','A5','A3'].map(value=>option('paper',value,value,info.paperSize===value))):'';
  show(e,'<div class="v241-context-title">'+esc(words.title)+'</div>'+
   btn('data-v241-blank-paste data-v241-blank-command="paste"',esc(words.paste),info?.editable&&V.editor?.canPasteObjects?.()?'':'disabled')+
   btn('data-v236-paste-text data-v241-blank-command="paste-text"',esc(words.pasteText),disabled)+
   btn('data-v241-blank-command="select-all"',esc(words.all),info?.canSelectAll?'':'disabled')+rule+
   btn('data-v241-blank-command="properties"',esc(words.properties))+
   btn('data-v13-action="add" data-v13-type="text" data-v241-blank-command="add-text"',esc(words.add),disabled)+formats);
  return;
 }
 const token=node.dataset.v13ObjectToken,obj=V.editor?.selectContextObject?.(token,true);
 if(!obj)return;
 const isText=obj.type==='text',region=obj.type==='block',custom=obj.type==='custom';
 const common='<div class="v241-context-title">آبجکت · '+esc(obj.name||obj.type)+'</div>'+
  (isText?btn('data-v241-object-all','انتخاب همهٔ متن · Ctrl+A'):'')+
  btn('data-v13-action="clipboard-copy"','کپی آبجکت · Ctrl+C')+
  btn('data-v13-action="clipboard-cut"','برش آبجکت · Ctrl+X',V.editor?.canCutContextSelection?.()?'':'disabled')+
  btn('data-v13-action="clipboard-paste"','چسباندن آبجکت · Ctrl+V',V.editor?.canPasteObjects?.()?'':'disabled')+
  btn('data-v236-paste-text','چسباندن متن از کلیپ‌بورد')+rule;
 const extra=custom?
  btn('data-v137-action="edit-component" data-v137-id="'+esc(obj.componentId)+'"','ویرایش تعریف کامپوننت')+
  btn('data-v137-action="detach-component"','قطع ارتباط کامپوننت')+
  btn('data-v137-action="duplicate-instance"','تکثیر نمونه')+
  btn('class="danger" data-v137-action="delete-instance"','حذف نمونه'):
  btn('data-v137-action="new-component"','تبدیل انتخاب به کامپوننت',V.editor?.customSelection?.()?'':'disabled')+
  btn('class="danger" data-v13-action="delete-object"',region?'حذف Region و محتوا':'حذف آبجکت',V.editor?.canDeleteContextSelection?.()?'':'disabled');
 show(e,common+(V.editor?.contextArrangeCommands?.()||'')+extra,token);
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
 const blank=e.target.closest?.('[data-v241-blank-command]');
 if(opened&&blank&&['select-all','properties','writing-direction','orientation','paper'].includes(blank.dataset.v241BlankCommand)){
  e.preventDefault();e.stopImmediatePropagation();
  const info=V.editor.blankPageContext?.(),command=blank.dataset.v241BlankCommand,value=blank.dataset.v241BlankValue;
  if(blank.disabled||!blankSurface?.isConnected||!current()||!info){close();return;}
  close();
  if(command==='select-all'){V.editor.selectAllCanvasObjects?.();return;}
  if(command==='properties'){V.editor.showPageProperties?.();return;}
  const field=command==='writing-direction'?'writingDirection':command==='orientation'?'orientation':'paperSize';
  if(info.pageId&&info.editable)await V.editor.changePageFormat?.(info.pageId,field,value);
  return;
 }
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
 if(menu&&!menu.contains(e.target)&&!e.target.closest?.('[data-pb-blank-context-menu]')){close();inlineInput=null;}
},true);
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&document.getElementById('v137-menu')){
  const blank=document.getElementById('v137-menu')?.hasAttribute('data-pb-blank-context'),surface=blankSurface;
  close();inlineInput=null;
  if(blank&&surface?.isConnected){const canvas=surface.closest('.v13-canvas-scroll');if(canvas){canvas.tabIndex=-1;canvas.focus({preventScroll:true});}}
 }
},true);
})();
