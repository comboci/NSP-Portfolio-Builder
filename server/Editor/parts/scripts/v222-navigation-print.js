
(function v222NavigationPrint(){
 'use strict';
 const V=window.V13;
 const rulerKey='nsp-portfolio-builder-rulers-visible';
 try{V.rulersVisible=localStorage.getItem(rulerKey)!=='false';}
 catch(e){V.rulersVisible=true;}
 document.body.classList.toggle('v284-hide-rulers',!V.rulersVisible);
 const file=menuGroups.find(g=>g[0]==='فایل');
 const ops=menuGroups.find(g=>g[0]==='عملیات');
 const groups=[
   ['فایل',[['v137library','طراحی قالب‌ها'],['v76projects','پروژه‌ها']]],
   ['عملیات',[['image-library','کتابخانه تصاویر'],['v93styles','کتابخانه استایل مرکزی'],
     ['v353components','کامپوننت‌های من'],['library','کتابخانه تحقیق Work'],['settings','تنظیمات و داده‌ها']]]
 ];
 menuGroups.splice(0,menuGroups.length,...groups);
 const originalGo=go;
 go=function(path){
   if(path==='global-image-library')path='image-library';
   if(path==='templates')path='v137library';
   return originalGo(path);
 };
 function addRulerToggle(){
   const panel=document.querySelector('[data-v13-editor] .v284-guides-body')||document.querySelector('[data-v13-editor] .v219-view-body');
   if(!panel)return;
   let b=panel.querySelector('[data-v222-toggle-ruler]');
   if(!b){
     b=document.createElement('button');b.type='button';
     b.className='v219-pane-item';b.dataset.v222ToggleRuler='1';
     const controls=panel.querySelector('.v83-guide-toolbar');
     if(controls)controls.before(b);else panel.appendChild(b);
   }
   b.textContent=V.rulersVisible?'پنهان‌کردن خط‌کش‌ها':'نمایش خط‌کش‌ها';
   b.dataset.v219Visible=String(V.rulersVisible);
   b.setAttribute('aria-pressed',String(V.rulersVisible));
 }
 document.addEventListener('click',e=>{
   if(!e.target.closest('[data-v222-toggle-ruler]'))return;
   e.preventDefault();V.rulersVisible=!V.rulersVisible;
   try{localStorage.setItem(rulerKey,String(V.rulersVisible));}catch(err){}
   document.body.classList.toggle('v284-hide-rulers',!V.rulersVisible);
   addRulerToggle(); // No render(), project mutation or page save.
 });
 let previewRoot=null,previewSnapshot=null,closing=false,focusOrigin=null,inertBackground=new Map();
 function previewFocusable(root){
  return Array.from(root.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])'))
   .filter(el=>!el.hidden&&!el.closest('[inert]')&&el.getClientRects().length>0);
 }
 function movePreviewFocus(root,backward){
  const all=previewFocusable(root);
  (all[backward?all.length-1:0]||root).focus({preventScroll:true});
 }
 function closePreview(restore=true){
   if(!previewRoot)return;
   previewRoot.remove();previewRoot=null;previewSnapshot=null;
   for(const [el,wasInert] of inertBackground)el.inert=wasInert;
   inertBackground.clear();
   const previous=focusOrigin;focusOrigin=null;
   if(restore&&previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});
   document.body.classList.remove('v222-design-print');
 }
 function design(){
   const doc=V.editor?.printRecord?.();
   if(!doc)return null;
   return doc;
 }
 function openPreview(trigger){
   if(V.printPending||V.printCheckPending||document.getElementById('v225-portfolio-preview'))return null;
   const model=design();
   if(!model){alert('ابتدا یک صفحه یا قالب را در طراح باز کنید.');return null;}
   const portfolio=V.pageEditScope==='project'?(state.portfolios||[]).find(p=>p.id===state.activePortfolioId):null;
   const context=V.capturePrintContext(portfolio||(V.nsp?.pageScope?.(model)||null));
   if(!V.printContextCurrent(context)){alert('ذخیرهٔ پروژه هنوز تأیید نشده است.');return null;}
   const pages=v13Copy(portfolio?(portfolio.pages||[]):[model]);
   if(!pages.length){alert('پورتفولیو صفحه‌ای برای پیش‌نمایش ندارد.');return null;}
   const previous=trigger||focusOrigin||document.activeElement;
   closePreview(false);
   const markup=pages.map((page,index)=>V.renderScopedPrintPage(page,index+1,context)).join('');
   const root=document.createElement('div');
   root.className='v222-print-root';root.id='v222-print-root';
   root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','پیش‌نمایش چاپ');
   root.tabIndex=-1;
   root.innerHTML='<div class="v222-print-header no-print">'+
     '<strong data-pb-preview-count="'+pages.length+'">پیش‌نمایش PDF — <span data-pb-preview-name'+(portfolio?.name||model.title||model.name?'':' data-pb-preview-system-name')+'>'+esc(portfolio?.name||model.title||model.name||'صفحه طراحی')+'</span> ('+pages.length+' صفحه)</strong>'+
     '<div class="v222-print-actions"><button class="btn primary" type="button" data-v222-print-from-preview>چاپ / PDF</button>'+
     '<button class="btn" type="button" data-ge10-preview-check>پیش‌بررسی</button>'+
     '<button class="btn" type="button" data-v222-close-preview>بستن ×</button></div></div>'+
     '<div class="ge10-local-report no-print" data-ge10-print-report role="status" hidden></div>'+
     '<div class="v222-print-content">'+markup+'</div>';
   document.body.appendChild(root);previewRoot=root;focusOrigin=previous;
   for(const el of document.body.children){
    // The React shell renders this very dialog in its portal container.
    // Keep that container interactive while the editor background is inert.
    if(el===root||el.matches('script,style,[data-checked-print-recovery],.pb-portals'))continue;
    inertBackground.set(el,el.inert);el.inert=true;
   }
   previewSnapshot={owner:state,pages,markup,context};
   root.querySelector('[data-v222-close-preview]')?.focus({preventScroll:true});
   return root;
 }
 async function printCurrent(trigger){
   if(closing||V.printPending||V.printCheckPending)return;
   const root=previewRoot||openPreview(trigger);
   if(!root)return;
   closing=true;
   const printButton=root.querySelector('[data-v222-print-from-preview]');
   if(printButton)printButton.disabled=true;
   try{
    const frozen=previewSnapshot;
    if(!frozen||frozen.owner!==state)return;
    const stillCurrent=()=>previewRoot===root&&previewSnapshot===frozen&&frozen.owner===state&&root.isConnected;
    const snapshot=V.createPrintSnapshot(frozen.pages,frozen.markup,frozen.context);
    if(snapshot)await printAll(snapshot,frozen.pages,{stillCurrent});
   }finally{
    closing=false;if(printButton)printButton.disabled=false;
    if(previewRoot===root&&!root.contains(document.activeElement))movePreviewFocus(root,false);
   }
 }
 document.addEventListener('click',e=>{
   const button=e.target.closest('[data-v222-print-preview],[data-v222-print-direct],[data-v222-print-from-preview],[data-v222-close-preview],[data-ge10-preview-check]');
   if(!button)return;
   e.preventDefault();
   if(button.hasAttribute('data-v222-print-preview')){openPreview(button);return;}
   if(button.hasAttribute('data-v222-close-preview')){if(!V.printPending&&!V.printCheckPending)closePreview();return;}
   if(button.hasAttribute('data-ge10-preview-check')){
    if(previewRoot&&previewSnapshot)void V.inspectPrintPreview(previewRoot,previewSnapshot.pages,previewSnapshot.context,previewSnapshot.markup);
    return;
   }
   printCurrent(button);
 },true);
 document.addEventListener('focusin',e=>{
   if(previewRoot&&!previewRoot.contains(e.target)&&!e.target.closest?.('[data-checked-print-recovery]'))
    movePreviewFocus(previewRoot,false);
 },true);
 document.addEventListener('keydown',e=>{
   const root=previewRoot;if(!root)return;
   if(e.key==='Escape'&&!V.printPending&&!V.printCheckPending){e.preventDefault();e.stopImmediatePropagation();closePreview();return;}
   if(e.key!=='Tab'||e.target.closest?.('[data-checked-print-recovery]'))return;
   const all=previewFocusable(root),first=all[0],last=all[all.length-1],active=document.activeElement;
   if(!first||!all.includes(active)||(e.shiftKey?active===first:active===last)){
    e.preventDefault();movePreviewFocus(root,e.shiftKey);
   }
 },true);
 const beforeRender=render;
 render=function(){
   const result=beforeRender.apply(this,arguments);
   addRulerToggle();
   return result;
 };
 const style=document.createElement('style');style.id='v222-print-and-nav';
 style.textContent=`
 .v222-print-root{position:fixed;inset:0;z-index:2147481000;background:#edf1f4;
   overflow:auto;display:flex;flex-direction:column;direction:rtl;padding:10px 18px 30px}
 .v222-print-header{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;
   background:white;border:1px solid #ccdce2;border-radius:9px;padding:12px;margin-bottom:15px}
 .v222-print-actions{display:flex;align-items:center;gap:8px}
 .v222-print-content{display:flex;align-items:center;flex-direction:column;gap:10px}
 .v222-print-content .v13-document{margin:5px auto 15px;max-width:none;flex:none}
 .v222-print-root .v13-document{box-shadow:0 4px 16px #112e3d35}
 .v219-view-body [data-v222-toggle-ruler]{display:block;width:100%;text-align:right}
 @media print{
   body.v222-design-print>.app-header,body.v222-design-print>.shell,
   body.v222-design-print>input,body.v222-design-print>.v81-picker-backdrop,
   body.v222-design-print>.v222-lightbox{display:none!important}
   body.v222-design-print .v222-print-root{position:static!important;inset:auto!important;display:block!important;
     margin:0!important;padding:0!important;border:0!important;overflow:visible!important;background:#fff!important}
   body.v222-design-print .v222-print-header{display:none!important}
   body.v222-design-print .v222-print-content{display:block!important;margin:0!important;padding:0!important}
   body.v222-design-print .v13-document{margin:0!important;box-shadow:none!important;page-break-after:always!important;break-after:page!important}
   body.v222-design-print .v222-print-content>.v13-document:last-child{page-break-after:auto!important;break-after:auto!important}
   body.v222-design-print .v13-page-surface{print-color-adjust:exact;-webkit-print-color-adjust:exact}
   @page{margin:0}
 }
 `;
 document.head.appendChild(style);
 render();
})();
