
(function(){
 'use strict';
 const V=window.V13;
 let mounted=null,frame=0,serial=0,opening=false,transition=null,historyReveal=null,hotelRefreshView=null;
 function eligible(){
  const c=V.mediaContext?.current?.();
  return tab==='visual'&&V.pageEditScope==='project'&&c?.type==='page'&&c.portfolioId!=='@template'&&
    (state.pages||[]).some(p=>p.id===c.id);
 }
 function scope(){return JSON.stringify([state.activeWorkspaceId,state.activePortfolioId]);}
 function valid(m){return !!m&&mounted===m&&m.scroll.isConnected&&m.owner===state&&m.scope===scope()&&eligible();}
 function byId(m,id){return m?.slotById.get(id)||null;}
 function viewport(m){
  const b=m.scroll.getBoundingClientRect();
  return {top:b.top+m.scroll.clientTop,bottom:b.top+m.scroll.clientTop+m.scroll.clientHeight};
 }
 function choose(m){
  const view=viewport(m),center=(view.top+view.bottom)/2;
  if(m.scroll.scrollHeight-m.scroll.clientHeight-m.scroll.scrollTop<=2&&m.scroll.scrollTop>2)return m.slots.at(-1)?.dataset.v287Page;
  // Binary search ordered pages, including different paper sizes.
  let lo=0,hi=m.slots.length-1;
  while(lo<=hi){
   const mid=(lo+hi)>>1,b=m.slots[mid].querySelector('.v287-page-paper').getBoundingClientRect();
   if(center<b.top)hi=mid-1;
   else if(center>b.bottom)lo=mid+1;
   else return m.slots[mid].dataset.v287Page;
  }
  let best=null,dist=Infinity;
  for(const i of [hi,lo]){
   const slot=m.slots[i];if(!slot)continue;
   const b=slot.querySelector('.v287-page-paper').getBoundingClientRect();
   const d=center<b.top?b.top-center:center>b.bottom?center-b.bottom:0;
   if(d<dist){dist=d;best=slot;}
  }
  return best?.dataset.v287Page;
 }
 function setPlaceholder(slot,message){
  const n=document.createElement('div');n.className='v287-page-placeholder';n.textContent=message;
  slot.querySelector('.v287-page-preview')?.replaceChildren(n);
 }
 function makePassiveRulers(paper,size){
  for(const horizontal of [true,false]){
   const length=horizontal?size.width:size.height,mm=horizontal?size.widthMm:size.heightMm;
   if(!Number.isFinite(length)||!Number.isFinite(mm)||length<=0||mm<=0)continue;
   const ruler=document.createElement('div');
   ruler.className='v208-ruler '+(horizontal?'v208-ruler-top':'v208-ruler-side')+' v288-passive-ruler no-print';
   ruler.setAttribute('aria-hidden','true');ruler.style.setProperty('--v208-ruler-step',String(length*10/mm)+'px');
   if(horizontal){const unit=document.createElement('span');unit.className='v208-ruler-unit';unit.textContent='mm';ruler.appendChild(unit);}
   paper.appendChild(ruler);
  }
 }
 function paint(m,slot){
  if(!valid(m)||slot.dataset.v287Active==='true')return;
  // Rulers belong to each page, not to the editor's selected page.
  V.v284AddRulerTicks?.(slot);
  if(slot.dataset.v287Ready==='true')return;
  const page=m.pages[Number(slot.dataset.v287Index)],preview=slot.querySelector('.v287-page-preview');
  if(!page||page.id!==slot.dataset.v287Page||!preview)return;
  try{
   preview.innerHTML=V.renderDocument(page,Number(slot.dataset.v287Index)+1);
   preview.querySelectorAll('[data-v13-surface]').forEach(n=>n.removeAttribute('data-v13-surface'));
   slot.dataset.v287Ready='true';m.hydrated.add(slot);
  }catch(error){
   setPlaceholder(slot,'پیش‌نمایش صفحه در دسترس نیست');slot.dataset.v287Ready='true';m.hydrated.add(slot);
  }
 }
 function syncVisible(m,force=false){
  if(!valid(m))return;
  const id=choose(m);if(!id)return;
  const changed=id!==m.visible;
  if(!changed&&!force)return;
  m.visible=id;
  const index=m.indexById.get(id)+1,activeIndex=m.indexById.get(m.active)+1;
  if(m.indicator)m.indicator.textContent='نمایش: '+index+' از '+m.pages.length+(id!==m.active?' | ویرایش: '+activeIndex:'');
  if(m.editButton){m.editButton.hidden=id===m.active;m.editButton.textContent='ویرایش صفحه '+index;}
  const sidebar=m.sidebar;
  if(!sidebar)return;
  if(m.highlighted&&m.highlighted!==m.rowById.get(id)){
   m.highlighted.classList.remove('is-active');m.highlighted.removeAttribute('aria-current');
  }
  const row=m.rowById.get(id);m.highlighted=row;
  if(row){row.classList.add('is-active');row.setAttribute('aria-current','page');}
  // Never compete with wheel/touch/keyboard navigation in the thumbnail panel.
  if(!row||!sidebar.clientHeight||sidebar.matches(':hover')||
     sidebar.contains(document.activeElement)||Date.now()<m.sidebarManualUntil)return;
  const a=sidebar.getBoundingClientRect(),b=row.getBoundingClientRect();
  const top=a.top+sidebar.clientTop,bottom=top+sidebar.clientHeight;
  if(b.top<top)sidebar.scrollTop+=b.top-top;
  else if(b.bottom>bottom)sidebar.scrollTop+=b.bottom-bottom;
 }
 function distanceTo(slot,view){
  const b=slot.getBoundingClientRect();
  return b.bottom<view.top?view.top-b.bottom:b.top>view.bottom?b.top-view.bottom:0;
 }
 function scheduleFrame(m){
  if(!valid(m)||frame)return;
  frame=requestAnimationFrame(()=>{
   frame=0;if(!valid(m)||!m.scroll.clientHeight||!m.scroll.clientWidth)return;
   syncVisible(m);
   const view=viewport(m),extra=Math.max(650,m.scroll.clientHeight*1.5),pending=[];
   // Inspect the nearby range only. No save, editor activation or full render is reachable from scroll.
   let lo=0,hi=m.slots.length;
   while(lo<hi){const mid=(lo+hi)>>1;if(m.slots[mid].getBoundingClientRect().bottom<view.top-extra)lo=mid+1;else hi=mid;}
   for(let i=lo;i<m.slots.length;i++){
    const slot=m.slots[i],b=slot.getBoundingClientRect();if(b.top>view.bottom+extra)break;
    if(slot.dataset.v287Active==='true')continue;
    if(slot.dataset.v287Ready!=='true'||slot.querySelector('.v288-passive-ruler:not([data-v219-ticks])'))pending.push({slot,distance:distanceTo(slot,view)});
   }
   // Keep small portfolios cached; evict only remote previews in larger documents.
   if(m.hydrated.size>7){
    const far=[...m.hydrated].map(slot=>({slot,d:distanceTo(slot,view)})).filter(x=>x.d>extra*2).sort((a,b)=>b.d-a.d);
    for(const {slot} of far){if(m.hydrated.size<=7)break;setPlaceholder(slot,'صفحه '+(Number(slot.dataset.v287Index)+1));delete slot.dataset.v287Ready;m.hydrated.delete(slot);}
   }
   pending.sort((a,b)=>a.distance-b.distance);
   if(pending.length){
    paint(m,pending[0].slot);
    if(pending.length>1)scheduleFrame(m);
   }
  });
 }
 function scrollTo(m,id,centerHorizontal=false){
  const slot=byId(m,id);if(!slot)return false;
  const b=slot.getBoundingClientRect(),v=viewport(m);
  m.scroll.scrollTop+=b.top-v.top;
  if(centerHorizontal){
   const page=slot.querySelector('.v287-page-paper').getBoundingClientRect(),sc=m.scroll.getBoundingClientRect();
   const left=sc.left+m.scroll.clientLeft;
   if(page.width<=m.scroll.clientWidth)m.scroll.scrollLeft+=(page.left+page.width/2)-(left+m.scroll.clientWidth/2);
   else m.scroll.scrollLeft+=page.left-left-30;
  }
  scheduleFrame(m);return true;
 }
 V.v287ScrollToActive=function(){return valid(mounted)?scrollTo(mounted,mounted.active,true):false;};
 V.v288VisiblePageId=function(){return valid(mounted)?choose(mounted):null;};
 V.v288VisiblePaper=function(){const id=V.v288VisiblePageId();return byId(mounted,id)?.querySelector('.v287-page-paper')||null;};
 V.v288ScrollToPage=function(id){return valid(mounted)&&id?scrollTo(mounted,id,true):false;};
 function activeOffscreen(m){
  if(!valid(m))return false;
  const paper=byId(m,m.active)?.querySelector('.v287-page-paper');
  if(!paper)return false;
  const view=viewport(m),b=paper.getBoundingClientRect();
  return b.bottom<=view.top||b.top>=view.bottom;
 }
 function settleHistoryReveal(token,remaining=3){
  requestAnimationFrame(()=>{
   if(token!==historyReveal)return;
   const next=mounted;
   if(next&&(next.owner!==token.owner||next.scope!==token.scope||next.active!==token.id)){
    historyReveal=null;return;
   }
   if(valid(next)&&activeOffscreen(next)){
    scrollTo(next,token.id,true);syncVisible(next,true);
   }
   if(remaining>1)settleHistoryReveal(token,remaining-1);
   else historyReveal=null;
  });
 }
 function cancelHotelRefreshView(event){if(event.isTrusted)hotelRefreshView=null;}
 // Only an explicit Hotel Context refresh may arm this one-shot correction.
 // Unrelated renders and moved, inactive, or offscreen editing pages are not eligible.
 for(const type of ['pointerdown','wheel','touchstart','keydown','resize'])window.addEventListener(type,cancelHotelRefreshView,true);
 V.v397BeginHotelRefreshView=function(contextId){
  const m=mounted;
  hotelRefreshView=null;
  if(!valid(m)||activeOffscreen(m)||!m.scroll.scrollTop||
     m.pages.find(p=>p.id===m.active)?.nspRepeat?.contextId!==contextId)return null;
  return hotelRefreshView={owner:m.owner,scope:m.scope,id:m.active,contextId,zoom:m.stack.style.zoom,ready:false};
 };
 V.v397CompleteHotelRefreshView=function(token,success){
  if(!token||token!==hotelRefreshView)return;
  const m=mounted;
  if(!success||!valid(m)||m.owner!==token.owner||m.scope!==token.scope||m.active!==token.id||
     m.stack.style.zoom!==token.zoom){hotelRefreshView=null;return;}
  token.ready=true;
  token.until=performance.now()+1600;
 };
 function settleHotelRefreshView(m,old,same){
  const token=hotelRefreshView;
  if(!token||!token.ready)return;
  const top=old?.top;
  if(!same||m.owner!==token.owner||m.scope!==token.scope||m.active!==token.id||
     m.stack.style.zoom!==token.zoom||old?.active!==token.id||
     m.pages.find(p=>p.id===m.active)?.nspRepeat?.contextId!==token.contextId||
     !top||m.scroll.scrollTop!==top){hotelRefreshView=null;return;}
  if(token.surface){hotelRefreshView=null;return;}
  token.surface=m;
  const left=old.left;
  function stop(){if(hotelRefreshView===token)hotelRefreshView=null;}
  function check(frames){
   requestAnimationFrame(()=>{
    if(token!==hotelRefreshView)return;
    if(!valid(m)||performance.now()>token.until||m.stack.style.zoom!==token.zoom||
       m.active!==token.id||m.scroll.scrollTop!==0&&m.scroll.scrollTop!==top){stop();return;}
    // The scoped native surface received its old position synchronously in mount.
    // The host can clear that position when it attaches the surface to the visible tree.
    // Repair only that precise zero reset; never overwrite another scroll position.
    if(m.scroll.scrollTop===0&&m.scroll.clientHeight&&m.scroll.scrollHeight>m.scroll.clientHeight&&activeOffscreen(m)){
     stop();m.scroll.scrollTop=top;
     if(m.scroll.scrollLeft===0)m.scroll.scrollLeft=left;
     syncVisible(m,true);scheduleFrame(m);return;
    }
    if(frames>1)check(frames-1);else stop();
   });
  }
  check(8);
 }
 function revealEditHint(m){
  syncVisible(m,true);
  if(m.editButton&&!m.editButton.hidden)m.editButton.focus({preventScroll:true});
 }
 // Scroll is view-only. Protect editing shortcuts and mutation controls from
 // inadvertently operating on an editing page that is completely offscreen.
 function guardOffscreenEdit(event){
  const m=mounted;if(!activeOffscreen(m))return;
  const target=event.target,editor=m.scroll.closest('[data-v13-editor]');
  if(!editor||document.querySelector('dialog[open]'))return;
  let revealHistory=false;
  if(event.type==='keydown'||event.type==='paste'){
   if(target?.closest?.('input,textarea,select,[contenteditable="true"]')||target?.isContentEditable)return;
   if(event.type==='keydown'){
    const k=String(event.key||'').toLowerCase(),ctrl=event.ctrlKey||event.metaKey;
    revealHistory=ctrl&&!event.altKey&&['z','y'].includes(k)&&editor.contains(target)&&
      !!target?.closest?.('.v13-canvas-scroll,.v284-history');
    if(!(ctrl&&!event.altKey&&['c','x','v','d','g','z','y'].includes(k))&&
       !(!ctrl&&!event.altKey&&['delete','backspace'].includes(k)))return;
   }
  }else{
   if(!editor.contains(target))return;
   const control=target.closest?.('[data-v13-action],[data-v227-text-format],[data-v96-align-run],[data-v83-add],[data-v83-toggle],[data-v83-remove-guide],[data-v91-history-step],[data-v13-property],[data-v103-effect-number],[data-v13-page-style]');
   if(!control)return;
   if(control.matches('[data-v13-action="project-pages-back"],[data-v13-action="save"],[data-v13-action="page-content"],[data-v13-action="template-pages-back"]'))return;
   revealHistory=event.type==='click'&&!control.disabled&&control.matches('[data-v13-action="undo"],[data-v13-action="redo"]');
  }
  // A deliberate history action belongs to the editing page, not to the
  // passive page in view. Reveal that same page before passing the action
  // through, while keeping the existing offscreen guard for every other edit.
  if(revealHistory&&scrollTo(m,m.active,true)&&valid(m)&&!activeOffscreen(m)){
   syncVisible(m,true);
   // React can reattach the new paper after the history command renders.
   // Reapply only this reveal, and only while that same page/owner is active.
   historyReveal={owner:m.owner,scope:m.scope,id:m.active};
   settleHistoryReveal(historyReveal);
   return;
  }
  if(event.cancelable)event.preventDefault();
  event.stopImmediatePropagation();
  revealEditHint(m);return true;
 }
 // The embedded owner may deliver both capture listeners on the same ShadowRoot.
 V.v288GuardOffscreenObjectDelete=guardOffscreenEdit;
 window.addEventListener('keydown',guardOffscreenEdit,true);
 window.addEventListener('paste',guardOffscreenEdit,true);
 window.addEventListener('click',guardOffscreenEdit,true);
 window.addEventListener('input',guardOffscreenEdit,true);
 window.addEventListener('change',guardOffscreenEdit,true);
 async function activate(m,id){
  if(!valid(m)||!id||id===m.active||opening||!V.v287CanActivate?.())return;
  const ticket=++serial;opening=true;
  try{
   await V.v287ActivatePage(id,()=>valid(m)&&ticket===serial,()=>{
    transition={scope:m.scope,id,top:m.scroll.scrollTop,left:m.scroll.scrollLeft,owner:m.owner};
   });
  }finally{opening=false;transition=null;}
 }
 function capture(){
  const m=mounted;if(!m||!m.scroll.isConnected)return null;
  return {scope:m.scope,owner:m.owner,active:m.active,top:m.scroll.scrollTop,left:m.scroll.scrollLeft,slots:m.slots,pages:m.pages,sidebarTop:m.sidebar?.scrollTop||0,sidebarManualUntil:m.sidebarManualUntil};
 }
 function disposeMounted(){
  if(frame)cancelAnimationFrame(frame);frame=0;
  mounted?.listeners.abort();mounted=null;
 }
 V.v288DisposeContinuous=disposeMounted;
 function mount(old){
  // A render retires the previous stack/listeners before React removes the
  // old imperative surface. Do not retain its model through event closures.
  disposeMounted();
  if(!eligible())return;
  const c=V.mediaContext.current(),editor=document.querySelector('[data-v13-editor]'),
    scroll=editor?.querySelector('.v13-canvas-scroll'),host=scroll?.querySelector('[data-v13-canvas-host]');
  if(!host||!scroll)return;
  const pages=(state.pages||[]).slice(),active=c.id,zoom=host.style.zoom||'1';
  const stack=document.createElement('div');stack.className='v287-page-stack';stack.dataset.v287Stack='1';
  stack.style.zoom=zoom;host.style.removeProperty('zoom');host.before(stack);scroll.classList.add('v287-continuous');
  const same=old&&old.owner===state&&old.scope===scope();
  const preserve=transition&&transition.owner===state&&transition.scope===scope()&&transition.id===active;
  const reusable=new Map();
  if(same&&preserve)old.slots.forEach((slot,i)=>{
   if(slot.dataset.v287Ready==='true'&&slot.dataset.v287Active==='false')reusable.set(slot.dataset.v287Page,{slot,page:old.pages[i],index:i});
  });
  const slots=pages.map((page,index)=>{
   const isActive=page.id===active,previous=reusable.get(page.id);
   const slot=document.createElement('section');slot.className='v287-page-slot';
   slot.dataset.v287Page=page.id;slot.dataset.v287Index=String(index);slot.dataset.v287Active=String(isActive);
   const regionPrefix=(index+1)+' — ',regionLabel=regionPrefix+(page.title||'صفحه');
   slot.setAttribute('aria-label',regionLabel);
   const defaultEnglish=pbEnglishDefaultName('page',page.id,page.title,page.pbDefaultName);
   if(defaultEnglish){slot.dataset.pbV287PageLabelFa=regionLabel;slot.dataset.pbV287PageLabelEn=regionPrefix+defaultEnglish;}
   const paper=document.createElement('div');paper.className='v287-page-paper';
   const size=V.v287MeasurePage(page);paper.style.width=size.width+'px';paper.style.height=size.height+'px';slot.appendChild(paper);
   if(isActive)paper.appendChild(host);
   else{
    slot.tabIndex=0;
    const preview=document.createElement('div');preview.className='v287-page-preview';preview.inert=true;preview.setAttribute('aria-hidden','true');paper.appendChild(preview);
    makePassiveRulers(paper,size);
    if(previous&&previous.page===page&&previous.index===index){
     const content=previous.slot.querySelector('.v287-page-preview');
     if(content){preview.replaceChildren(...content.childNodes);slot.dataset.v287Ready='true';}
    }
    if(slot.dataset.v287Ready!=='true')setPlaceholder(slot,'صفحه '+(index+1));
   }
   stack.appendChild(slot);return slot;
  });
  const sidebar=scroll.closest('.v85-portfolio-layout')?.querySelector('.v85-page-stack');
  const m={scroll,stack,slots,pages,active,visible:null,scope:scope(),owner:state,sidebar,listeners:new AbortController(),
   sidebarManualUntil:same?old.sidebarManualUntil||0:0,
   slotById:new Map(slots.map(slot=>[slot.dataset.v287Page,slot])),
   indexById:new Map(pages.map((page,i)=>[page.id,i])),
   rowById:new Map([...sidebar?.querySelectorAll('[data-v85-page]')||[]].map(row=>[row.dataset.v85Page,row])),
   hydrated:new Set(slots.filter(slot=>slot.dataset.v287Ready==='true'))};
  mounted=m;
  const signal=m.listeners.signal;
  if(preserve){scroll.scrollLeft=transition.left;scroll.scrollTop=transition.top;}
  else if(same&&old.active===active){scroll.scrollLeft=old.left;scroll.scrollTop=old.top;}
  else scrollTo(m,active,true);
  settleHotelRefreshView(m,old,same);
  if(sidebar){
   if(same)sidebar.scrollTop=old.sidebarTop;
   for(const row of m.rowById.values()){
    row.classList.remove('is-active');row.removeAttribute('aria-current');
    row.classList.toggle('v288-editing',row.dataset.v85Page===active);
   }
   const manual=()=>{m.sidebarManualUntil=Date.now()+1000;};
   sidebar.addEventListener('wheel',manual,{passive:true,signal});
   sidebar.addEventListener('touchstart',manual,{passive:true,signal});
   sidebar.addEventListener('pointerdown',manual,{passive:true,signal});
   sidebar.addEventListener('keydown',manual,{signal});
  }
  const bar=editor.querySelector('.v13-tools');
  if(bar){
   const wrap=document.createElement('span');wrap.className='v287-current-page';
   const indicator=document.createElement('span');indicator.setAttribute('aria-live','off');
   const button=document.createElement('button');button.type='button';button.className='v288-edit-visible';button.hidden=true;
   button.title='انتقال ویرایشگر به صفحه‌ای که اکنون در دید است';
   button.addEventListener('click',event=>{event.stopPropagation();activate(m,choose(m));},{signal});
   wrap.append(indicator,button);bar.appendChild(wrap);m.indicator=indicator;m.editButton=button;
  }
  syncVisible(m,true);
  const view=viewport(m);
  m.slots.filter(slot=>slot.dataset.v287Active==='false'&&distanceTo(slot,view)===0).slice(0,2).forEach(slot=>paint(m,slot));
  // Scroll ONLY updates view state and lazy previews, never the editing context.
  scroll.addEventListener('scroll',()=>scheduleFrame(m),{passive:true,signal});
  scroll.addEventListener('wheel',()=>{historyReveal=null;},{passive:true,signal});
  scroll.addEventListener('touchstart',()=>{historyReveal=null;},{passive:true,signal});
  scroll.addEventListener('pointerdown',()=>{historyReveal=null;},{passive:true,signal});
  stack.addEventListener('click',event=>{
   const slot=event.target.closest?.('.v287-page-slot[data-v287-active="false"]');if(!slot)return;
   event.preventDefault();event.stopPropagation();activate(m,slot.dataset.v287Page);
  },{signal});
  stack.addEventListener('keydown',event=>{
   const slot=event.target.closest?.('.v287-page-slot[data-v287-active="false"]');
   if(!slot||!['Enter',' '].includes(event.key))return;
   event.preventDefault();event.stopPropagation();activate(m,slot.dataset.v287Page);
  },{signal});
  scheduleFrame(m);
 }
 V.v287CanvasRefreshed=function(c,only=null){
  const m=mounted;if(!valid(m)||c.id!==m.active)return;
  const slot=byId(m,c.id),page=(state.pages||[]).find(p=>p.id===c.id),paper=slot?.querySelector('.v287-page-paper');
  if(page&&paper){const size=V.v287MeasurePage(page);paper.style.width=size.width+'px';paper.style.height=size.height+'px';}
  m.pages=(state.pages||[]).slice();
  for(const slot of m.hydrated){if(!only||only.includes(slot.dataset.v287Page))delete slot.dataset.v287Ready;}
  // Keep tracking the stale DOM until it is repainted or evicted.
  scheduleFrame(m);
 };
 window.addEventListener('resize',()=>{if(valid(mounted))scheduleFrame(mounted);},{passive:true});
 const previousRender=render;
 render=function(){const old=capture();const result=previousRender.apply(this,arguments);mount(old);return result;};
 mount(null);
})();
