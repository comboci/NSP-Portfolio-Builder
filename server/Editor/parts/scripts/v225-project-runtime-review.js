
(function v225ProjectRuntimeReview(){
 'use strict';
 // Only one portfolio action menu may remain open; pointer, keyboard and Escape agree.
 function closeOutside(event){
  const target=event.target;
  const owner=target?.closest?.('.v223-pf-tools');
  document.querySelectorAll('.v223-pf-tools[open]').forEach(menu=>{
   if(menu!==owner)menu.open=false;
  });
 }
 document.addEventListener('pointerdown',closeOutside,true);
 document.addEventListener('click',closeOutside,true);
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const menus=document.querySelectorAll('.v223-pf-tools[open]');
  if(menus.length){menus.forEach(menu=>menu.open=false);event.preventDefault();}
 },true);
 let root=null,frozen=null,previewEpoch=0,focusOrigin=null;
 const inertBackground=new Map();
 function focusable(){return root?[...root.querySelectorAll('button:not(:disabled),[href],input:not(:disabled),select:not(:disabled),[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hidden&&!el.closest('[inert]')&&el.getClientRects().length):[];}
 function focusPreview(backward=false){const items=focusable();(items[backward?items.length-1:0]||root)?.focus({preventScroll:true});}
 function removePortfolioPreview(){
  if(root){root.remove();root=null;frozen=null;}
  for(const [el,previous] of inertBackground)el.inert=previous;
  inertBackground.clear();
  const previous=focusOrigin;focusOrigin=null;
  if(previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});
  document.body.classList.remove('v225-preview-open','v225-printing');
 }
 window.v225ClosePortfolioPreview=function(){
  if(window.V13.printPending||window.V13.printCheckPending)return false;
  previewEpoch++;removePortfolioPreview();
  go('v76projects');
 };
 window.v225OpenPortfolioPreview=async function(projectId,portfolioId){
  const V=window.V13;
  if(V.printPending||V.printCheckPending||document.getElementById('v222-print-root'))return false;
  if(V.persistencePending||V.saveError||V.saveBlocked)return alert('ابتدا وضعیت ذخیرهٔ پروژه را مشخص کنید.');
  if(!v76ValidateCanSwitch())return;
  const epoch=++previewEpoch,trigger=document.activeElement;
  if(projectId!==state.activeWorkspaceId&&!await v76SwitchProject(projectId,false))return;
  if(epoch!==previewEpoch||projectId!==state.activeWorkspaceId)return;
  const owner=state,active=state.activePortfolioId;
  if(await go('v76projects')===false||tab!=='v76projects'||epoch!==previewEpoch||state!==owner||
     projectId!==state.activeWorkspaceId||active!==state.activePortfolioId)return;
  const portfolio=(state.portfolios||[]).find(p=>p.id===portfolioId);
  if(!portfolio)return alert('پورتفولیوی انتخاب‌شده پیدا نشد.');
  if(!Array.isArray(portfolio.pages)||!portfolio.pages.length)return alert('این پورتفولیو هنوز صفحه‌ای برای پیش‌نمایش ندارد.');
  const context=V.capturePrintContext(portfolio);
  if(!V.printContextCurrent(context))return alert('ذخیرهٔ پروژه هنوز تأیید نشده است.');
  removePortfolioPreview();
  const pages=v13Copy(portfolio.pages),items=pages.map((p,i)=>V.renderScopedPrintPage(p,i+1,context));
  const output=items.map((markup,i)=>'<section class="v225-preview-paper" aria-label="صفحه '+(i+1)+'">'+markup+'</section>').join('');
  frozen={pages,markup:items.join(''),context,owner};
  if(!output.trim())return alert('صفحات پورتفولیو برای پیش‌نمایش رندر نشدند.');
  root=document.createElement('section');root.id='v225-portfolio-preview';root.setAttribute('role','dialog');
  root.setAttribute('aria-modal','true');root.setAttribute('aria-label','پیش‌نمایش پورتفولیو');root.tabIndex=-1;
  root.innerHTML='<header class="v225-preview-header"><strong>'+esc(portfolio.name)+' — '+pages.length+' صفحه</strong>'+
   '<div class="v225-preview-actions"><button class="btn primary" data-v225-print>چاپ / PDF</button>'+
   '<button class="btn" type="button" data-ge10-portfolio-check>پیش‌بررسی</button>'+
   '<button class="btn" data-v225-cancel>انصراف و بازگشت به پروژه‌ها</button></div></header>'+
   '<div class="ge10-local-report no-print" data-ge10-print-report role="status" hidden></div>'+
   '<div class="v225-preview-pages">'+output+'</div>';
  document.body.appendChild(root);document.body.classList.add('v225-preview-open');focusOrigin=trigger;
  for(const el of document.body.children){
   if(el===root||el.matches('script,style,[data-checked-print-recovery]'))continue;
   inertBackground.set(el,el.inert);el.inert=true;
  }
  root.querySelector('[data-v225-cancel]')?.focus({preventScroll:true});
 };
 document.addEventListener('click',event=>{
  if(!root)return;
  const button=event.target.closest?.('[data-v225-print],[data-v225-cancel],[data-ge10-portfolio-check]');
  if(!button)return;
  event.preventDefault();
  if(button.hasAttribute('data-v225-cancel')){window.v225ClosePortfolioPreview();return;}
  const V=window.V13,origin=root,current=frozen;
  if(!current||V.printPending||V.printCheckPending)return;
  if(button.hasAttribute('data-ge10-portfolio-check')){void V.inspectPrintPreview(origin,current.pages,current.context);return;}
  const snapshot=V.createPrintSnapshot(current.pages,current.markup,current.context);
  if(snapshot)void printAll(snapshot,current.pages,{stillCurrent:()=>root===origin&&frozen===current&&state===current.owner&&origin.isConnected});
 },true);
 document.addEventListener('focusin',event=>{
  if(root&&!root.contains(event.target)&&!event.target.closest?.('[data-checked-print-recovery]'))focusPreview();
 },true);
 window.addEventListener('afterprint',()=>document.body.classList.remove('v225-printing'));
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&root&&!window.V13.printPending&&!window.V13.printCheckPending){
   e.preventDefault();e.stopImmediatePropagation();window.v225ClosePortfolioPreview();return;
  }
  if(root&&e.key==='Tab'&&!e.target.closest?.('[data-checked-print-recovery]')){
   const items=focusable(),active=document.activeElement;
   if(!items.length||!items.includes(active)||(e.shiftKey?active===items[0]:active===items.at(-1))){
    e.preventDefault();focusPreview(e.shiftKey);
   }
  }
 },true);
})();
