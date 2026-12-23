
(function v223RuntimePolish(){
 'use strict';
 const V=window.V13;
 let menu=null,menuOrigin=null,menuScrollOrigins=null;
 const close=()=>{menu?.remove();menu=null;menuOrigin=null;menuScrollOrigins=null;};
 const menuItems=()=>[...menu.querySelectorAll('button:not(:disabled)')];
 const html=esc;
 window.v223ExportProject=async function(projectId){
  // The project export is a portable ZIP including image files, not a JSON-only backup.
  if(typeof window.v345ExportProjectZip!=='function'){
   alert('خروجی کامل ZIP پروژه هنوز آماده نیست.');return false;
  }
  return window.v345ExportProjectZip(projectId);
 };

 let v235PageClipboard=null,v235MenuScope=null;
 V.clearPageClipboard=()=>{v235PageClipboard=null;};
 V.pageClipboardReferences=portfolioId=>{
  const clip=v235PageClipboard;
  return clip?.owner===state&&(portfolioId===undefined||clip.portfolioId===portfolioId)?clip.page:null;
 };
 const pageMenuText={
  fa:{rename:'تغییر نام صفحه…',template:'انتخاب قالب از کتابخانه…',clipboardCopy:'کپی برای چسباندن در محل دیگر',writingDirection:'جهت نوشتار صفحه',ltr:'چپ به راست',rtl:'راست به چپ',orientation:'حالت کاغذ',portrait:'عمودی',landscape:'افقی',paper:'اندازه کاغذ',actions:'عملیات صفحه',copyLabel:'کپی صفحه در زیر صفحهٔ اصلی',copy:'کپی',cutLabel:'برش صفحه',cut:'برش',pasteLabel:'چسباندن صفحه بعد از این صفحه',paste:'چسباندن',deleteLabel:'حذف صفحه',delete:'حذف'},
  en:{rename:'Rename page…',template:'Choose template from library…',clipboardCopy:'Copy to paste elsewhere',writingDirection:'Page direction',ltr:'Left to right',rtl:'Right to left',orientation:'Paper orientation',portrait:'Portrait',landscape:'Landscape',paper:'Paper size',actions:'Page actions',copyLabel:'Copy page below original',copy:'Copy',cutLabel:'Cut page',cut:'Cut',pasteLabel:'Paste page after this page',paste:'Paste',deleteLabel:'Delete page',delete:'Delete'}
 };
 document.addEventListener('contextmenu',e=>{
  const card=e.target.closest?.('.v85-page-item[data-v85-page]');
  if(!card||V.pageEditScope!=='project'||!state.pages?.some(p=>p.id===card.dataset.v85Page))return;
  e.preventDefault();e.stopPropagation();close();
  const pageId=card.dataset.v85Page,current=state.pages.find(p=>p.id===pageId);
  v235MenuScope={owner:state,portfolioId:state.activePortfolioId,page:current};
  const style=current.locked&&current.snapshot?.v13?(current.snapshot.style||{}):(current.pageStyleOverrides||{});
  const orientation=style.orientation==='landscape'?'landscape':'portrait',paper=V.pageSize(style).paper,writingDirection=style.writingDirection==='ltr'?'ltr':'rtl';
  const disabled=current.locked||current.contentLocked?'disabled':'';
  menu=document.createElement('div');menu.className='v223-page-context v235-page-context no-print';
  menu.setAttribute('role','menu');menu.dataset.v236X=String(e.clientX);menu.dataset.v236Y=String(e.clientY);
  const lang=(document.body.getAttribute('lang')||'').toLowerCase().startsWith('en')?'en':'fa';
  const labels=pageMenuText[lang];
  menu.lang=lang;menu.dir=lang==='en'?'ltr':'rtl';
  menu.setAttribute('aria-label',labels.actions);
  const canPaste=v235PageClipboard?.owner===state&&v235PageClipboard.workspace===state.activeWorkspaceId;
  const pageAction=(action,label,extra='',inner=label)=>'<button type="button" role="menuitem" data-v235-page-action="'+action+'" data-v235-page-id="'+html(pageId)+'" aria-label="'+html(label)+'" title="'+html(label)+'" '+extra+'>'+inner+'</button>';
  const option=(action,value,label,active)=>'<button type="button" class="v244-page-option" role="menuitemradio" aria-checked="'+active+'" data-v235-page-action="'+action+'" data-v244-value="'+value+'" data-v235-page-id="'+html(pageId)+'" '+disabled+'>'+(active?'<span aria-hidden="true" class="v283-option-check">✓</span>':'')+label+'</button>';
  const icon=(path)=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const shortcut=(action,label,short,path,extra='')=>pageAction(action,label,extra,icon(path)+'<span>'+short+'</span>');
  const title=(lang==='en'?pbEnglishDefaultName('page',pageId,current.title,current.pbDefaultName):null)??(current.title||(lang==='en'?'Page':'صفحه'));
  menu.innerHTML='<div class="v223-page-context-title">'+html(title)+'</div>'+
   pageAction('rename',labels.rename,disabled)+
   pageAction('template',labels.template)+
   pageAction('clipboard-copy',labels.clipboardCopy)+
   '<div class="v244-page-menu-heading">'+html(labels.writingDirection)+'</div><div class="v283-option-row v283-orientation" role="group" aria-label="'+html(labels.writingDirection)+'">'+
   [['ltr',labels.ltr],['rtl',labels.rtl]].map(([v,label])=>option('writing-direction',v,label,writingDirection===v)).join('')+
   '</div><div class="v244-page-menu-heading">'+html(labels.orientation)+'</div><div class="v283-option-row v283-orientation" role="group" aria-label="'+html(labels.orientation)+'">'+
   [['portrait',labels.portrait],['landscape',labels.landscape]].map(([v,label])=>option('orientation',v,label,orientation===v)).join('')+
   '</div><div class="v244-page-menu-heading">'+html(labels.paper)+'</div><div class="v283-option-row v283-paper" role="group" aria-label="'+html(labels.paper)+'">'+
   ['A4','A5','A3'].map(v=>option('paper',v,v,paper===v)).join('')+'</div>'+
   '<div class="v244-page-menu-rule" role="separator"></div>'+
   '<div class="v283-page-shortcuts" role="group" aria-label="'+html(labels.actions)+'">'+
   shortcut('copy',labels.copyLabel,labels.copy,'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>')+
   shortcut('cut',labels.cutLabel,labels.cut,'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l12 12M8 16L20 4M14 14l-3-3"/>',disabled)+
   shortcut('paste',labels.pasteLabel,labels.paste,'<rect x="7" y="3" width="10" height="4" rx="1"/><path d="M7 5H5a2 2 0 0 0-2 2v13h18V7a2 2 0 0 0-2-2h-2M12 10v7M9 14l3 3 3-3"/>',canPaste?'':'disabled')+
   shortcut('delete',labels.deleteLabel,labels.delete,'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>','class="danger"')+'</div>';
  menuOrigin=card;
  // A scroll notification may arrive after the pointer has already opened
  // this menu at the new page-list position. Snapshot the actual ancestor
  // offsets so only subsequent movement invalidates that anchor.
  menuScrollOrigins=new Map();
  for(let node=card;node;node=node.parentElement)menuScrollOrigins.set(node,[node.scrollLeft,node.scrollTop]);
  document.body.appendChild(menu);
  const rect=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-rect.width-8,e.clientX))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-rect.height-8,e.clientY))+'px';
  menu.addEventListener('keydown',handleMenuKey);
  menuItems()[0]?.focus({preventScroll:true});
 });
 document.addEventListener('pointerdown',e=>{
  if(menu&&!menu.contains(e.target)&&!e.target.closest?.('[data-pb-page-context-menu]'))close();
 },true);
 async function v244ApplyPageFormat(id,action,value){
  const field=action==='paper'?'paperSize':action==='orientation'?'orientation':action==='writing-direction'?'writingDirection':null;
  if(!field||(field==='paperSize'&&!['A3','A4','A5'].includes(value))||
     (field==='orientation'&&!['portrait','landscape'].includes(value))||
     (field==='writingDirection'&&!['ltr','rtl'].includes(value)))return false;
  const page=state.pages?.find(p=>p.id===id);
  if(!page)return false;
  if(page.locked||page.contentLocked){alert('ابتدا قفل این صفحه را باز کنید.');return false;}
  if(V.pageEditScope!=='project'||V.saveBlocked||V.saveError||V.persistencePending){
   alert('ابتدا وضعیت ذخیرهٔ فعلی را مشخص کنید.');return false;
  }
  return V.editor.changePageFormat(id,field,value);
 }
 document.addEventListener('click',async e=>{
  const btn=e.target.closest?.('[data-v235-page-action]');
  if(!btn){
   if(menu&&!e.target.closest?.('.v223-page-context,[data-pb-page-context-menu]'))close();
   return;
  }
  e.preventDefault();e.stopPropagation();
  const id=btn.dataset.v235PageId,action=btn.dataset.v235PageAction,scope=v235MenuScope,origin=menuOrigin;
  if(!menu?.contains(btn))return;
  close();v235MenuScope=null;
  const source=state.pages?.find(p=>p.id===id);
  if(!source||!scope||scope.owner!==state||scope.portfolioId!==state.activePortfolioId||scope.page!==source||
     tab!=='visual'||V.pageEditScope!=='project')return;
  if(action==='rename'){await V.editor.renamePage(id);return;}
  if(action==='orientation'||action==='paper'||action==='writing-direction'){await v244ApplyPageFormat(id,action,btn.dataset.v244Value);return;}
  if(action==='template'){V.templateChooser?.open(id);return;}
  if(action==='copy'){await V.duplicatePageAfter(id);return;}
  if(action==='clipboard-copy'||action==='cut'){
   if(action==='cut'&&(source.locked||source.contentLocked))return alert('ابتدا قفل صفحه را باز کنید.');
   if(V.textFlow?.hasRecovery?.(source)||state.pages.some(p=>p.flowGenerated?.sourcePageId===id))
    return alert('پیش از انتقال صفحه، رابطهٔ ادامه را از کادر مبدأ مستقل کنید.');
   const owner=state,portfolioId=state.activePortfolioId,clip={owner,workspace:owner.activeWorkspaceId,portfolioId,page:v13Copy(source),source,cut:action==='cut'};
   if(action==='cut'){
    if(!v329CanMutate())return;
    if(!confirm('صفحه برای انتقال علامت‌گذاری شود؟ مبدأ تا ثبت قطعی چسباندن باقی می‌ماند.'))return;
   }
   // V340: cut is an intent, not a destructive write backed only by volatile clipboard.
   v235PageClipboard=clip;return;
  }
  if(action==='paste'){
   const clip=v235PageClipboard,owner=state;
   if(!clip||clip.owner!==owner||clip.workspace!==owner.activeWorkspaceId||!v329CanMutate())return;
   if(clip.portfolioId!==owner.activePortfolioId&&
      (clip.page.visualObjects||[]).some(o=>o.nspBinding||o.type==='nspComponent'||o.hotelIds?.length))
    return alert('صفحه به دادهٔ پورتفولیوی مبدأ وابسته است؛ انتقال مستقیم مجاز نیست.');
   if(!clip.cut){await V.duplicatePageAfter(id,clip.page);return;}
   let clone;
   try{clone=v100CloneScene(clip.page);}catch(error){alert('کپی صفحه نامعتبر است: '+String(error));return;}
   clone.title=String(clip.page.title||'صفحه');
   if(clip.cut){
    const from=owner.portfolios.find(p=>p.id===clip.portfolioId),to=owner.portfolios.find(p=>p.id===owner.activePortfolioId);
    const fromPages=from?.pages,toPages=to?.pages,oldSelected=selected;
    const original=fromPages?.find(p=>p.id===clip.source.id);
    if(!from||!to||toPages!==owner.pages||!toPages.includes(source)||original!==clip.source||
       JSON.stringify(original)!==JSON.stringify(clip.page)||original.locked||original.contentLocked||
       V.textFlow?.hasRecovery?.(original)||fromPages.some(p=>p.flowGenerated?.sourcePageId===original.id))
     return alert('صفحه یا پورتفولیوی مبدأ تغییر کرده است؛ انتقال انجام نشد. دوباره «برش» را انتخاب کنید.');
    if(from===to&&original===source)return alert('برای انتقال، صفحهٔ مقصد دیگری را انتخاب کنید.');
    const remaining=fromPages.filter(p=>p!==original),next=from===to?remaining:toPages.slice();
    const position=next.indexOf(source);if(position<0)return;
    next.splice(position+1,0,clone);
    from.pages=from===to?next:remaining;to.pages=next;owner.pages=next;
    const undo=()=>{from.pages=fromPages;to.pages=toPages;owner.pages=toPages;selected=oldSelected;v13SyncPages();};
    if(!await v329PersistChange(owner,undo))return;
    await v329AfterCommit(owner,()=>{
     if(v235PageClipboard===clip)v235PageClipboard=null;
     render();return visualOpenPage(clone.id);
    });
    return;
   }
   return;
  }
  if(action==='delete'){
   // The detached thumbnail menu cannot anchor a keyboard-accessible confirmation.
   if(!V.ui?.confirmAsync){await V.deletePortfolioPage(id);return;}
   const owner=state,revision=V.workspaceRevision;
   const accepted=await V.ui.confirmAsync('این صفحه حذف شود؟',{intent:'normal'});
   const stillCurrent=()=>owner===state&&revision===V.workspaceRevision&&scope.portfolioId===state.activePortfolioId&&
      !!state.pages?.includes(source)&&tab==='visual'&&V.pageEditScope==='project';
   if(!accepted){
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(!stillCurrent()||!origin?.isConnected||!origin.getClientRects().length)return;
     // Leave focus alone if the user or another host interaction already owns it.
     const root=origin.getRootNode(),focus=root.activeElement,outer=origin.ownerDocument.activeElement;
     if(focus&&focus!==document.body||outer&&outer!==origin.ownerDocument.body&&outer!==root.host)return;
     origin.focus({preventScroll:true});
    }));
    return;
   }
   if(stillCurrent())await V.deletePortfolioPage(id,true);
  }
 });
 // Keyboard events local to the popup must not become editor shortcuts.
 function handleMenuKey(e){
  if(!menu||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return;
  const focused=e.target.closest?.('button');
  if(!menu.contains(focused))return;
  if(!['Escape','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.key==='Escape'){
   const origin=menuOrigin;
   close();
   if(origin?.isConnected)origin.focus({preventScroll:true});
   return;
  }
  const items=menuItems(),i=items.indexOf(focused);
  if(!items.length)return;
  const next=items[e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowDown'?(i+1)%items.length:i<=0?items.length-1:i-1];
  next.focus({preventScroll:true});
  // Bring the focused button into view without scrolling the surrounding editor.
  const itemRect=next.getBoundingClientRect(),menuRect=menu.getBoundingClientRect();
  if(itemRect.top<menuRect.top)menu.scrollTop+=itemRect.top-menuRect.top;
  else if(itemRect.bottom>menuRect.bottom)menu.scrollTop+=itemRect.bottom-menuRect.bottom;
 }
 document.addEventListener('scroll',e=>{
  if(!menu||menu.contains(e.target)||e.target.closest?.('[data-pb-page-context-menu]'))return;
  const openedAt=menuOrigin?.isConnected&&menuScrollOrigins?.get(e.target);
  if(openedAt&&e.target.scrollLeft===openedAt[0]&&e.target.scrollTop===openedAt[1])return;
  close();
 },true);
 const sheet=document.createElement('style');sheet.id='v223-page-context-style';
 sheet.textContent=`
 .v223-page-context{position:fixed;z-index:2147482000;background:#fff;border:1px solid #b6d1c5;
  border-radius:9px;min-width:210px;max-width:min(380px,90vw);max-height:55vh;overflow:auto;padding:7px;
  box-shadow:0 11px 28px #0c322729}
 .v223-page-context-title{font-weight:bold;font-size:12px;color:#2d6f55;border-bottom:1px solid #e0eee6;padding:8px}
 .v223-page-context button{display:block;width:100%;border:0;border-radius:5px;background:transparent;
  padding:9px;text-align:start;cursor:pointer;color:#315844}
 .v223-page-context button:hover,.v223-page-context button:focus-visible{background:#e8f4ea}
 .v223-page-context .muted{padding:9px;font-size:11px}
 .v223-page-context .v244-page-menu-heading{font-size:11px;font-weight:700;padding:8px 8px 4px;color:#476777}
 .v223-page-context .v244-page-menu-rule{border-top:1px solid #dbe7e4;margin:5px 2px}
 .v223-page-context .v244-page-option[aria-checked="true"]{background:#e5f4ee;color:#145d57;font-weight:700}
 @media print{.v223-page-context{display:none!important}}
 `;
 document.head.appendChild(sheet);
})();
