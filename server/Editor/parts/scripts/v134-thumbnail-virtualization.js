
/* TASK-071 / V134: only hydrate nearby portfolio thumbnails. All page edits
   and inherited source data remain owned by the existing shared renderer. */
(function(){
 'use strict';
 const V=window.V13, FRAME_W=145, FRAME_H=190, OVERSCAN=160;
 let stack=null, observer=null, fallback=null, owner=null, projectId='', portfolioId='', editTimer=null;
 // A host can detach the authored stack after the last legacy render.
 // Watch only during this stack's lifetime; one watcher is reused on reentry.
 const detachedStack=typeof MutationObserver==='function'?new MutationObserver(()=>{
  if(stack&&!stack.isConnected&&tab!=='visual')retireStack();
 }):null;
 function current(){
  return !!stack&&stack.isConnected&&owner===state&&
   projectId===state.activeWorkspaceId&&portfolioId===state.activePortfolioId;
 }
 function rows(){return stack?Array.from(stack.querySelectorAll('[data-v85-page]')):[];}
 function near(row){
  if(!stack)return false;
  const a=stack.getBoundingClientRect(),b=row.getBoundingClientRect();
  return b.bottom>=a.top-OVERSCAN&&b.top<=a.bottom+OVERSCAN&&
   b.right>=a.left-OVERSCAN&&b.left<=a.right+OVERSCAN;
 }
 function clear(row){
  const inner=row.querySelector('[data-v134-thumb-inner]'),frame=row.querySelector('[data-v134-thumb-frame]');
  if(!inner||inner.dataset.v134Ready!=='true')return;
  inner.replaceChildren();
  inner.removeAttribute('data-v134-ready');
  if(frame)frame.dataset.v134ThumbState='idle';
 }
 function paint(row){
  if(!current()||!stack.contains(row))return;
  const frame=row.querySelector('[data-v134-thumb-frame]'),inner=row.querySelector('[data-v134-thumb-inner]');
  if(!frame||!inner||inner.dataset.v134Ready==='true')return;
  const index=Number(row.dataset.v85Index),page=(state.pages||[])[index];
  if(!Number.isSafeInteger(index)||index<0||!page||page.id!==row.dataset.v85Page)return;
  try{
   const resolved=V.resolvePage(page),w=Number(resolved.width)||595,h=Number(resolved.height)||842;
   const availableW=Math.min(FRAME_W,frame.clientWidth||FRAME_W);
   const availableH=frame.clientHeight||FRAME_H;
   const scale=Math.max(.08,Math.min(.23,availableW/w,availableH/h));
   inner.style.left=Math.max(0,(availableW-w*scale)/2)+'px';
   inner.style.top=Math.max(0,(availableH-h*scale)/2)+'px';
   inner.style.transform='scale('+scale+')';
   // Reuse the already resolved scene. This is only done for visible/nearby rows.
   inner.innerHTML=V.renderDocument(page,index+1,{document:resolved});
   inner.dataset.v134Ready='true';
   frame.dataset.v134ThumbState='ready';
  }catch(error){
   inner.textContent='پیش‌نمایش در دسترس نیست';
   inner.style.cssText='left:8px;top:14px;right:8px;transform:none;font-size:11px;color:#8a3541;white-space:normal';
   inner.dataset.v134Ready='true';
   frame.dataset.v134ThumbState='error';
  }
 }
 function dispose(){
  detachedStack?.disconnect();
  if(editTimer!==null){clearTimeout(editTimer);editTimer=null;}
  if(observer){observer.disconnect();observer=null;}
  if(fallback&&stack){
   stack.removeEventListener('scroll',fallback);
   window.removeEventListener('resize',fallback);
  }
  fallback=null;
 }
 function retireStack(){
  dispose();stack=null;owner=null;projectId='';portfolioId='';
 }
 function mount(){
  const next=document.querySelector('.v85-page-stack');
  if(next===stack&&current())return;
  retireStack();stack=next;
  if(!stack)return;
  owner=state;projectId=state.activeWorkspaceId;portfolioId=state.activePortfolioId;
  detachedStack?.observe(document.body,{childList:true,subtree:true});
  if(typeof IntersectionObserver==='function'){
   const observedStack=stack;
   const watching=new IntersectionObserver(entries=>{
    if(observer!==watching||stack!==observedStack||!current())return;
    for(const entry of entries){
     if(entry.isIntersecting)paint(entry.target);
     else clear(entry.target);
    }
   },{root:stack,rootMargin:OVERSCAN+'px',threshold:0});
   observer=watching;rows().forEach(row=>observer.observe(row));
  }else{
   // Older hosts retain bounded thumbnails rather than eagerly rendering all pages.
   fallback=()=>{if(!current())return;rows().forEach(row=>near(row)?paint(row):clear(row));};
   stack.addEventListener('scroll',fallback,{passive:true});
   window.addEventListener('resize',fallback);
   fallback();
  }
 }
 V.thumbnails={
  pageChanged(context){
   if(context?.type!=='page'||!current()||context.portfolioId&&context.portfolioId!==portfolioId)return;
   if(editTimer!==null)clearTimeout(editTimer);
   const targetId=context.id,expectedStack=stack,expectedOwner=owner,expectedProject=projectId,expectedPortfolio=portfolioId;
   const expectedPage=(state.pages||[]).find(p=>p.id===targetId);
   if(!expectedPage){editTimer=null;return;}
   const timer=setTimeout(()=>{
    if(editTimer!==timer)return;
    editTimer=null;if(!current()||stack!==expectedStack||owner!==expectedOwner||projectId!==expectedProject||
     portfolioId!==expectedPortfolio||!(state.pages||[]).includes(expectedPage))return;
    const row=rows().find(row=>row.dataset.v85Page===targetId);
    if(!row)return;
    const page=(state.pages||[]).find(p=>p.id===targetId);
    if(page){
     const style=page.locked&&page.snapshot?.v13?(page.snapshot.style||{}):(page.pageStyleOverrides||{});
     const physical=V.pageSize(style),landscape=style.orientation==='landscape';
     const frame=row.querySelector('[data-v134-thumb-frame]');
     if(frame)frame.style.height=(landscape?110:190)+'px';
     const badge=row.querySelector('[data-v244-format]');
     if(badge)badge.textContent=physical.paper+' · '+(landscape?'Landscape / افقی':'Portrait / عمودی');
    }
    clear(row);
    if(near(row))paint(row);
   },160);
   editTimer=timer;
  },
  stats(){
   return {pages:current()?rows().length:0,hydrated:current()?rows().filter(row=>
    row.querySelector('[data-v134-thumb-inner]')?.dataset.v134Ready==='true').length:0};
  }
 };
 const renderBeforeThumbnails=render;
 render=function(){
  const old=stack&&stack.isConnected?stack:null,top=old?.scrollTop||0,left=old?.scrollLeft||0;
  const focused=document.activeElement,focusedRow=focused?.closest?.('[data-v85-page]');
  const focusInfo=old&&focusedRow&&old.contains(focusedRow)?{
   pageId:focusedRow.dataset.v85Page,
   move:focused?.dataset?.v85Move,
   action:focused?.dataset?.v13Action
  }:null;
  const result=renderBeforeThumbnails.apply(this,arguments);
  const next=document.querySelector('.v85-page-stack');
  if(next&&old&&next!==old&&owner===state&&projectId===state.activeWorkspaceId&&portfolioId===state.activePortfolioId){
   next.scrollTop=top;next.scrollLeft=left;
   if(focusInfo){
    const row=Array.from(next.querySelectorAll('[data-v85-page]')).find(el=>el.dataset.v85Page===focusInfo.pageId);
    const buttons=row?Array.from(row.querySelectorAll('button')):[];
    const button=focusInfo.move!==undefined?
     buttons.find(el=>el.dataset.v85Move===focusInfo.move):
     focusInfo.action?buttons.find(el=>el.dataset.v13Action===focusInfo.action):null;
    (button&&!button.disabled?button:row)?.focus({preventScroll:true});
   }
  }
  mount();
  return result;
 };
 mount();
})();
