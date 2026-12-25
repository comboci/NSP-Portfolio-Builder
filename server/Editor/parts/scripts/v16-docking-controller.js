
(function(){
 'use strict';
 // RR-027 — two independently dockable tool areas, persisted by editor profile.
 const V=window.V13=window.V13||{};
 const PREF_KEY='nsp-portfolio-builder-dock-profiles';
 const baseIds=['properties','layers','history','toolbox'],allIds=[...baseIds,'pages'],sides=['left','right'];
 let ids=baseIds;
 const contexts=['template','page','component'];
 const shortNames={properties:'ویژگی‌ها',layers:'لایه‌ها',history:'تاریخچه',toolbox:'جعبه‌ابزار',pages:'صفحات'};
 let legacyPagesPinned=true;
 try{const legacy=JSON.parse(localStorage.getItem('nsp-portfolio-builder:v283:right-docks')||'null');if(typeof legacy?.pages==='boolean')legacyPagesPinned=legacy.pages;}catch(error){}
 const defaultPrefs=()=>({
  pinned:{properties:false,layers:false,history:false,toolbox:false,pages:legacyPagesPinned},
  side:{properties:'left',layers:'left',history:'left',toolbox:'left',pages:'right'},
  visible:{properties:true,layers:true,history:true,toolbox:true,pages:true},
  activeBySide:{left:'properties',right:'pages'}
 });
 const profiles=Object.fromEntries(contexts.map(c=>[c,defaultPrefs()]));
 let prefs=profiles.page,dock=null,dragId=null;
 try{
  const saved=JSON.parse(localStorage.getItem(PREF_KEY)||'null');
  for(const context of contexts){
   const incoming=saved?.profiles?.[context],target=profiles[context];
   if(!incoming||typeof incoming!=='object')continue;
   for(const id of allIds){
    if(typeof incoming.pinned?.[id]==='boolean')target.pinned[id]=incoming.pinned[id];
    if(incoming.side?.[id]==='left'||incoming.side?.[id]==='right')
     target.side[id]=incoming.side[id];
    if(typeof incoming.visible?.[id]==='boolean')target.visible[id]=incoming.visible[id];
   }
   if(typeof incoming.pinned?.settings==='boolean')
    target.pinned.properties=incoming.pinned.settings||target.pinned.properties;
   const legacyActive=incoming.active==='settings'?'properties':incoming.active;
   if(allIds.includes(legacyActive))target.activeBySide.left=legacyActive;
   for(const side of sides){
    const active=incoming.activeBySide?.[side];
    if(allIds.includes(active))target.activeBySide[side]=active;
   }
  }
 }catch(error){}
 const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const pinIcon='<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6zm4 11v7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 // Keep the stored active pinned tab identical to the tab rendered by syncDock.
 // Hidden, unpinned or moved panels cannot remain active when a visible pinned
 // fallback exists. Retain the prior preference if the side has no pinned tabs.
 function normalizeActivePinnedTabs(){
  let changed=false;
  for(const side of sides){
   const pinned=ids.filter(id=>prefs.side[id]===side&&prefs.visible[id]!==false&&prefs.pinned[id]);
   if(pinned.length&&!pinned.includes(prefs.activeBySide[side])){
    prefs.activeBySide[side]=pinned[0];changed=true;
   }
  }
  return changed;
 }
 function savePrefs(){
  normalizeActivePinnedTabs();
  try{localStorage.setItem(PREF_KEY,JSON.stringify({version:4,profiles}));}
  catch(error){console.warn('[NSP] Dock layout could not be saved',error);}
 }
 function clearTimer(){
  if(dock?.timer){clearTimeout(dock.timer);dock.timer=null;}
 }
 function clearHoverTimer(){
  if(dock?.hoverTimer){clearTimeout(dock.hoverTimer);dock.hoverTimer=null;}
 }
 function scheduleHoverOpen(id){
  if(!dock||prefs.visible[id]===false||prefs.pinned[id])return;
  clearTimer();
  if(dock.flyout===id)return;
  clearHoverTimer();
  const owner=dock;
  owner.hoverTimer=setTimeout(()=>{
   owner.hoverTimer=null;
   if(dock!==owner||!owner.edges[id]?.isConnected||!owner.edges[id].matches(':hover'))return;
   openPanel(id,false);
  },220);
 }
 function showFrame(frame,visible,animate){
  const owner=dock,previous=owner.motions.get(frame);
  frame.inert=!visible;
  frame.setAttribute('aria-hidden',String(!visible));
  frame.classList.toggle('v17-flyout-active',animate&&visible);
  if(animate&&previous?.visible===visible)return;
  const wasHidden=frame.hidden;
  let start=null;
  if(previous){
   const style=getComputedStyle(frame);
   start={opacity:style.opacity,transform:style.transform,clipPath:style.clipPath};
   previous.animation.onfinish=null;previous.animation.cancel();owner.motions.delete(frame);
  }
  if(!animate||reducedMotion.matches||typeof frame.animate!=='function'){
   frame.hidden=!visible;return;
  }
  if(!previous&&wasHidden===!visible)return;
  const goesRight=prefs.side[frame.dataset.v16Panel]==='right';
  const opened={opacity:1,transform:'translateX(0px)',clipPath:'inset(0 0 0 0%)'};
  const closed={opacity:0,transform:'translateX('+(goesRight?'10px':'-10px')+')',clipPath:goesRight?'inset(0 0 0 100%)':'inset(0 100% 0 0)'};
  frame.hidden=false;
  const animation=frame.animate([start||(visible?closed:opened),visible?opened:closed],{
   duration:visible?200:180,easing:'cubic-bezier(.2,.75,.25,1)',fill:'both'
  });
  owner.motions.set(frame,{animation,visible});
  animation.onfinish=()=>{
   if(dock!==owner||owner.motions.get(frame)?.animation!==animation)return;
   frame.hidden=!visible;owner.motions.delete(frame);animation.cancel();
  };
 }
 function commitFocusBeforeHiding(frame){
  const active=document.activeElement;
  if(frame&&active&&frame.contains(active)&&active.matches('input,textarea,select'))active.blur();
 }
 function pageMenuOpen(frame){return frame?.dataset.v16Panel==='pages'&&!!document.querySelector('.v235-page-context,.v223-page-context,[data-pb-page-context-menu]');}
 function belongsToFrame(frame,target){
  return frame.contains(target)||target?.closest?.('[data-font-owner]')?.dataset.fontOwner===frame.id||!!(pageMenuOpen(frame)&&target?.closest?.('.v235-page-context,.v223-page-context,[data-pb-page-context-menu]'));
 }
 function closeFlyout(force){
  if(!dock?.flyout)return;
  const frame=dock.frames[dock.flyout];
  if(!force&&(pageMenuOpen(frame)||belongsToFrame(frame,document.activeElement)||frame.matches(':hover')||dock.edges[dock.flyout]?.matches(':hover')||!document.hasFocus()))return;
  if(force)commitFocusBeforeHiding(frame);
  dock.flyout=null;clearTimer();syncDock();
 }
 function scheduleClose(){
  clearTimer();if(!dock?.flyout)return;
  const owner=dock;
  owner.timer=setTimeout(()=>{if(dock===owner)closeFlyout(false);},350);
 }
 function revealPinnedTab(id){
  // Scroll only the tab strip. Native scrollIntoView can also scroll the
  // document and shift the canvas; preventScroll on focus alone leaves the
  // keyboard-selected tab clipped when the group exceeds its width.
  const tab=dock?.tabs[id],strip=dock?.sides[prefs.side[id]]?.tabsBar;
  if(!tab||tab.hidden||!strip||strip.hidden)return;
  const t=tab.getBoundingClientRect(),r=strip.getBoundingClientRect();
  const delta=t.left<r.left?t.left-r.left:t.right>r.right?t.right-r.right:0;
  if(delta)strip.scrollLeft+=delta;
 }
 function revealPinnedSelections(){
  for(const side of sides)revealPinnedTab(prefs.activeBySide[side]);
 }
 function openPanel(id,explicit){
  if(!dock||!ids.includes(id)||(!explicit&&prefs.visible[id]===false))return;
  if(prefs.visible[id]===false){prefs.visible[id]=true;savePrefs();}
  clearHoverTimer();clearTimer();
  if(prefs.pinned[id]){
   const side=prefs.side[id];
   // All pinned panes remain visible; focusing one must not hide or blur another.
   closeFlyout(true);
   prefs.activeBySide[side]=id;
   savePrefs();
  }else{
   const current=dock.flyout&&dock.frames[dock.flyout];
   // Hovering another rail tab replaces the previous flyout. Commit an active
   // field before hiding it; never leave two flyouts visible during animation.
   if(current&&dock.flyout!==id)commitFocusBeforeHiding(current);
   dock.flyout=id;
  }
  syncDock();
  if(prefs.pinned[id])revealPinnedTab(id);
 }
 function togglePin(id){
  if(!dock||!ids.includes(id))return;
  clearHoverTimer();clearTimer();
  commitFocusBeforeHiding(dock.frames[id]);
  const side=prefs.side[id];
  prefs.pinned[id]=!prefs.pinned[id];
  if(prefs.pinned[id]){
   prefs.activeBySide[side]=id;
   dock.flyout=null;
  }else{
   dock.flyout=id;
   if(prefs.activeBySide[side]===id)
    prefs.activeBySide[side]=ids.find(other=>prefs.side[other]===side&&prefs.pinned[other])||id;
  }
  savePrefs();syncDock();revealPinnedSelections();
  (prefs.pinned[id]?dock.pins[id]:dock.edges[id])?.focus({preventScroll:true});
 }
 function hidePanel(id){
  if(!dock||!ids.includes(id)||prefs.visible[id]===false)return;
  clearTimer();clearHoverTimer();
  commitFocusBeforeHiding(dock.frames[id]);
  prefs.visible[id]=false;
  if(dock.flyout===id)dock.flyout=null;
  savePrefs();syncDock();revealPinnedSelections();
  if(id==='pages'&&dock.emptyRestore&&!dock.emptyRestore.hidden)dock.emptyRestore.focus({preventScroll:true});
 }
 function movePanel(id,side){
  if(!dock||!ids.includes(id)||!sides.includes(side)||prefs.side[id]===side)return;
  clearTimer();clearHoverTimer();
  if(dock.flyout===id)closeFlyout(true);
  commitFocusBeforeHiding(dock.frames[id]);
  prefs.side[id]=side;
  if(prefs.pinned[id])prefs.activeBySide[side]=id;
  else dock.flyout=id;
  for(const otherSide of sides){
   const active=prefs.activeBySide[otherSide];
   if(!ids.some(key=>prefs.side[key]===otherSide&&prefs.pinned[key]&&key===active))
    prefs.activeBySide[otherSide]=ids.find(key=>prefs.side[key]===otherSide&&prefs.pinned[key])||active;
  }
  savePrefs();syncDock();revealPinnedSelections();
  (prefs.pinned[id]?dock.pins[id]:dock.edges[id])?.focus({preventScroll:true});
 }
 function syncDock(){
  if(!dock||!dock.grid.isConnected)return;
  const panelWidth=innerWidth<1080?230:280;
  // Standalone template/component editors have additional controls above the
  // grid. A fixed viewport subtraction can put the bottom tab strip outside
  // the screen, causing the browser to scroll the entire document on selection.
  // Limit only the dock chrome, not the canvas or paper geometry.
  if(dock.grid.dataset.v16Standalone==='true'){
   const gridTop=dock.grid.getBoundingClientRect().top+window.scrollY;
   dock.grid.style.setProperty('--v16-standalone-dock-height',Math.max(0,innerHeight-Math.max(0,gridTop)-12)+'px');
  }
  const focusedSwitchSide=sides.find(side=>dock.sides[side].tabsBar.contains(document.activeElement));
  const formerlyFocused=document.activeElement;
  // Repair a stale persisted tab on initialization as well as on mutation.
  if(normalizeActivePinnedTabs())savePrefs();
  for(const side of sides){
   const area=dock.sides[side],available=ids.filter(id=>prefs.side[id]===side&&prefs.visible[id]!==false);
   const pinned=available.filter(id=>prefs.pinned[id]),auto=available.filter(id=>!prefs.pinned[id]);
   const railWidth=auto.length?36:0,pinnedWidth=pinned.length?panelWidth:0;
   dock.grid.style.setProperty('--v218-'+side+'-width',(pinnedWidth+railWidth)+'px');
   area.root.style.setProperty('--v16-pinned-width',pinnedWidth+'px');
   area.root.style.setProperty('--v16-rail-width',railWidth+'px');
   area.root.classList.toggle('v16-no-pinned',!pinned.length);
   area.root.style.display=available.length?'grid':'none';
   area.rail.hidden=!auto.length;area.well.hidden=!pinned.length;
   // A single pinned pane already has a draggable, accessible full-width header.
   // Offer tab navigation only when there is a second pinned pane to navigate to.
   const showTabs=pinned.length>1;
   area.tabsBar.hidden=!showTabs;
   area.root.classList.toggle('v16-has-pinned-tabs',showTabs);
    area.well.style.setProperty('--v223-pinned-count',String(Math.max(1,pinned.length)));
  }
  for(const id of ids){
   const side=prefs.side[id],area=dock.sides[side];
   const frame=dock.frames[id],tab=dock.tabs[id],edge=dock.edges[id];
   const group=dock.tabGroups[id],heading=dock.headings[id],pin=dock.pins[id];
   const isPinned=prefs.pinned[id],isVisible=prefs.visible[id]!==false;
   const active=isVisible&&(isPinned?prefs.activeBySide[side]===id:dock.flyout===id);
   if(group.parentNode!==area.tabsBar)area.tabsBar.appendChild(group);
   if(edge.parentNode!==area.rail)area.rail.appendChild(edge);
   const frameHost=isPinned?area.well:area.root;
   if(frame.parentNode!==frameHost)frameHost.appendChild(frame);
   const wasFlyout=frame.classList.contains('v16-is-flyout');
   frame.classList.toggle('v16-is-pinned',isPinned);
   frame.classList.toggle('v16-is-flyout',!isPinned);
   showFrame(frame,active,!isPinned&&wasFlyout&&(active||!dock.flyout));
   // The strip is a persistent tab selector, not a second panel header.
   // Keep the active tab visible beside all other pinned tabs.
   const navigable=isVisible&&isPinned&&!area.tabsBar.hidden;
   frame.setAttribute('role',navigable?'tabpanel':'region');
   frame.setAttribute('aria-labelledby',navigable?tab.id:heading.querySelector('strong').id);
   group.hidden=!navigable;group.dataset.active=String(navigable&&active);
   tab.hidden=!navigable;tab.tabIndex=navigable&&active?0:-1;
   tab.setAttribute('aria-selected',String(navigable&&active));
   tab.setAttribute('aria-expanded',String(navigable&&active));
   // The full-width active header remains independent of switcher overflow.
   heading.hidden=false;pin.hidden=false;
   const pinHost=heading;
   if(pin.parentNode!==pinHost)pinHost.appendChild(pin);
   const add=dock.adds[id];
   if(add){const companion=add.nextElementSibling?.matches('.pb-ant-island')?add.nextElementSibling:null;
    add.hidden=isPinned&&!active;
    if(add.parentNode!==pinHost){pinHost.insertBefore(add,pin);if(companion)pinHost.insertBefore(companion,pin);}
   }
   edge.hidden=!isVisible||isPinned;edge.setAttribute('aria-expanded',String(!isPinned&&active));
   pin.setAttribute('aria-pressed',String(isPinned));
   pin.title=isPinned?'برداشتن سنجاق و جمع‌شدن خودکار':'سنجاق‌کردن و بازماندن پنل';
   pin.setAttribute('aria-label',pin.title+' — '+dock.names[id]);
   for(const move of dock.moves[id]){
    const other=side==='left'?'راست':'چپ';
    move.textContent=side==='left'?'→':'←';
    move.title='انتقال '+dock.names[id]+' به سمت '+other;
    move.setAttribute('aria-label',move.title);
   }
  }
  if(dock.emptyRestore)dock.emptyRestore.hidden=prefs.visible.pages!==false;
  // Switching from an alternate button removes that button from the visible strip.
  // Transfer focus only when that original control actually became hidden.
  if(focusedSwitchSide&&formerlyFocused?.closest('[hidden]'))
   dock.pins[prefs.activeBySide[focusedSwitchSide]]?.focus({preventScroll:true});
 }
 function createArea(side){
  const root=document.createElement('aside');
  root.className='v16-dock-root v218-dock-'+side;
  root.dataset.v218Side=side;
  root.setAttribute('aria-label','پنل‌های '+(side==='left'?'سمت چپ':'سمت راست'));
  const rail=document.createElement('div');
  rail.className='v16-auto-tabs';rail.setAttribute('aria-label','پنل‌های جمع‌شونده');
  const well=document.createElement('div');well.className='v16-dock-well';
  const tabsBar=document.createElement('div');tabsBar.className='v16-dock-tabs';
  tabsBar.setAttribute('role','tablist');
  tabsBar.setAttribute('aria-label','پنل‌های سنجاق‌شده');
  well.appendChild(tabsBar);root.append(rail,well);
  return {root,rail,well,tabsBar};
 }
 function makeMoveButton(id){
  const button=document.createElement('button');
  button.type='button';button.className='v218-side-button';
  button.dataset.v218Move=id;button.textContent='→';
  button.addEventListener('click',()=>movePanel(id,prefs.side[id]==='left'?'right':'left'));
  return button;
 }
 function clearDrag(){
  dragId=null;
  if(dock){
   dock.grid.classList.remove('v218-drag-active');
   dock.grid.querySelectorAll('.v218-drop-over').forEach(node=>node.classList.remove('v218-drop-over'));
  }
 }
 function mountDock(){
  clearDrag();clearHoverTimer();clearTimer();
  dock?.motions.forEach(({animation})=>{animation.onfinish=null;animation.cancel();});
  dock=null;ids=baseIds;
  const inspector=document.querySelector('[data-v13-editor] .v13-inspector');
  let grid=inspector?.closest('.v13-editor-grid');
  const empty=V.pageEditScope==='project'&&!grid?document.querySelector('.v85-portfolio-layout > .v17-page-workspace > .v88-empty-pages'):null;
  const layout=(grid||empty)?.closest('.v85-portfolio-layout');
  const pages=V.pageEditScope==='project'?layout?.querySelector(':scope > .v85-sidebar, :scope > .v283-pages-slot > .v85-sidebar'):null;
  if(!grid&&!(empty&&pages))return;
  const children=inspector?Array.from(inspector.children):[];
  const details=inspector?baseIds.map(id=>children.find(node=>node.tagName==='DETAILS'&&node.dataset.v16Pane===id)):[];
  if(details.some(detail=>!detail))return;
  const extraNodes=children.filter(node=>!details.includes(node));
  const oldPagesSlot=pages?.parentElement?.matches('.v283-pages-slot')?pages.parentElement:null;
  if(empty){
   // An empty portfolio still has Pages, but no page-bound inspector or canvas.
   ids=['pages'];grid=document.createElement('div');
   grid.className='v13-editor-grid v16-empty-dock-grid';
   empty.before(grid);grid.append(empty);
  }else if(pages)ids=allIds;
  if(pages)details.push(pages);
  prefs=profiles[V.pageEditScope]||profiles.page;
  const left=createArea('left'),right=createArea('right');
  dock={grid,sides:{left,right},tabs:{},tabGroups:{},edges:{},frames:{},pins:{},
   headings:{},moves:{},names:{},adds:{},emptyRestore:null,flyout:null,timer:null,hoverTimer:null,motions:new Map()};
  for(const [index,detail] of details.entries()){
   const id=ids[index],summary=id==='pages'?null:detail.querySelector('summary');
   const name=summary?.textContent||shortNames[id];
   const tab=document.createElement('button');
   tab.type='button';tab.className='v16-tool-tab';tab.id='v16-tab-'+id;
   tab.dataset.v16Tab=id;tab.dataset.v218DragPane=id;tab.draggable=true;
   tab.textContent=shortNames[id];
   tab.setAttribute('aria-controls','v16-panel-'+id);
   tab.setAttribute('role','tab');
   tab.title='برای جابه‌جایی پنل بکشید — '+name;
   const group=document.createElement('div');
   group.className='v17-dock-tab-group';group.dataset.v16Tone=id;group.dataset.pbDockPanelHeader=id;
   group.setAttribute('role','presentation');
   const pinnedMove=makeMoveButton(id);
   group.append(tab,pinnedMove);
   const edge=document.createElement('button');
   edge.type='button';edge.className='v16-edge-tab';edge.id='v16-edge-'+id;
   edge.dataset.v16Edge=id;edge.dataset.v218DragPane=id;edge.draggable=true;
   edge.textContent=shortNames[id];edge.setAttribute('aria-controls','v16-panel-'+id);
   edge.title='برای جابه‌جایی پنل بکشید — '+name;edge.dataset.v16Tone=id;
   const frame=document.createElement('section');
   frame.className='v16-tool-window';frame.hidden=true;frame.id='v16-panel-'+id;
   frame.dataset.v16Panel=id;frame.dataset.v16Tone=id;
   frame.setAttribute('role','region');
   const heading=document.createElement('div');heading.className='v16-tool-title';heading.dataset.pbDockPanelHeader=id;
   const title=document.createElement('strong');
   title.id='v221-dock-heading-'+id;title.textContent=shortNames[id];title.draggable=true;title.dataset.v218DragPane=id;
   title.title='برای جابه‌جایی پنل بکشید';
   const floatingMove=makeMoveButton(id);
   const pin=document.createElement('button');
   pin.type='button';pin.className='v16-pin-button';pin.dataset.v16Pin=id;pin.dataset.pbDockHeaderAction='pin';
   pin.innerHTML=pinIcon;
   heading.append(title,floatingMove,pin);
   const body=document.createElement('div');
   body.className='v13-inspector v16-panel-body';
   if(id==='pages'){
    const bar=detail.querySelector('.v85-pages-bar'),add=bar?.querySelector('[data-v137-action="new-page"]');
    if(add){add.dataset.pbDockHeaderAction='add';add.classList.add('v16-page-add');heading.insertBefore(add,pin);dock.adds[id]=add;}
    bar?.remove();detail.classList.remove('v283-dock-panel');detail.removeAttribute('aria-hidden');body.appendChild(detail);
   }else Array.from(detail.childNodes).forEach(node=>{if(node!==summary)body.appendChild(node);});
   if(empty){
    // The usual View menu does not exist until there is a page to edit.
    const close=document.createElement('button');close.type='button';close.className='v219-close';
    close.dataset.v219Close=id;close.dataset.pbDockHeaderAction='close';
    close.setAttribute('aria-label','بستن پنل صفحات');close.textContent='×';
    heading.append(close);
    floatingMove.remove();pinnedMove.remove();
   }
   frame.append(heading,body);
   dock.tabs[id]=tab;dock.tabGroups[id]=group;dock.edges[id]=edge;
   dock.frames[id]=frame;dock.pins[id]=pin;dock.headings[id]=heading;
   dock.moves[id]=[pinnedMove,floatingMove];dock.names[id]=name;
   tab.addEventListener('click',()=>openPanel(id,true));
   edge.addEventListener('click',()=>openPanel(id,true));
   pin.addEventListener('click',()=>togglePin(id));
   edge.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse'||event.pointerType==='pen')scheduleHoverOpen(id);
   });
   edge.addEventListener('pointerleave',()=>{clearHoverTimer();if(dock?.flyout===id)scheduleClose();});
   frame.addEventListener('pointerenter',()=>{clearHoverTimer();clearTimer();});
   frame.addEventListener('pointerleave',scheduleClose);
   frame.addEventListener('focusin',clearTimer);
   frame.addEventListener('focusout',scheduleClose);
  }
  const propertiesBody=dock.frames.properties?.querySelector('.v16-panel-body');
  if(propertiesBody)extraNodes.forEach(node=>propertiesBody.appendChild(node));
  if(pages){oldPagesSlot?.remove();layout.classList.add('v16-pages-integrated');}
  if(empty){
   const restore=document.createElement('button');restore.type='button';restore.className='btn';
   restore.dataset.v16EmptyRestore='pages';restore.textContent='نمایش صفحات';restore.hidden=true;
   restore.addEventListener('click',()=>{openPanel('pages',true);dock?.pins.pages?.focus({preventScroll:true});});
   empty.append(restore);dock.emptyRestore=restore;
   grid.prepend(left.root);
  }else inspector.replaceWith(left.root);
  grid.appendChild(right.root);
  grid.classList.add('v16-workspace','v218-two-sided');
  grid.dataset.v16Standalone=String(V.pageEditScope==='template'||V.pageEditScope==='component');
  for(const side of sides){
   const area=dock.sides[side];
   area.root.addEventListener('pointerenter',clearTimer);
   area.root.addEventListener('pointerleave',()=>{clearHoverTimer();scheduleClose();});
   // Hover overlays do not make a pinned pane modal. When keyboard navigation
   // reaches a control beneath a same-side overlay, reveal that control first
   // without changing the saved pinned selection, geometry or entered data.
   function revealWellForFocus(event){
    if(dock?.flyout&&prefs.side[dock.flyout]===side&&area.well.contains(event.target))
     closeFlyout(true);
   }
   area.well.addEventListener('focusin',revealWellForFocus);
   area.root.addEventListener('keydown',event=>{
    if(event.key!=='Escape')revealWellForFocus(event);
    const button=event.target.closest('[data-v16-tab],[data-v16-edge]');
    if(!button)return;
    const pinned=button.hasAttribute('data-v16-tab');
    // Closed panes stay closed until an explicit Show command. Navigate only the visible rail/tab set.
    const available=ids.filter(id=>prefs.visible[id]!==false&&prefs.side[id]===side&&prefs.pinned[id]===pinned);
    if(!available.length)return;
    const current=button.dataset.v16Tab||button.dataset.v16Edge;
    let index=available.indexOf(current);
    if(event.key==='ArrowLeft'||event.key==='ArrowDown')index=(index+1)%available.length;
    else if(event.key==='ArrowRight'||event.key==='ArrowUp')
     index=(index-1+available.length)%available.length;
    else if(event.key==='Home')index=0;
    else if(event.key==='End')index=available.length-1;
    else return;
    event.preventDefault();
    const id=available[index];openPanel(id,true);
    (pinned?dock.tabs[id]:dock.edges[id]).focus({preventScroll:true});
   });
  }
  for(const side of sides){
   const drop=document.createElement('div');
   drop.className='v218-drop-zone v218-drop-'+side;
   drop.dataset.v218DropSide=side;
   drop.textContent='رهاکردن پنل در '+(side==='left'?'سمت چپ':'سمت راست');
   drop.setAttribute('aria-label',drop.textContent);
   grid.appendChild(drop);
  }
  syncDock();revealPinnedSelections();
 }
 document.addEventListener('dragstart',event=>{
  const node=event.target.closest?.('[data-v218-drag-pane]');
  if(!node||!dock?.grid.contains(node)||!event.dataTransfer)return;
  const id=node.dataset.v218DragPane;
  if(!ids.includes(id)){event.preventDefault();return;}
  dragId=id;
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain','nsp-dock:'+id);
  dock.grid.classList.add('v218-drag-active');
 },true);
 document.addEventListener('dragover',event=>{
  if(!dragId||!dock)return;
  const destination=event.target.closest?.('[data-v218-drop-side],[data-v218-side]');
  if(!destination||!dock.grid.contains(destination))return;
  event.preventDefault();
  if(event.dataTransfer)event.dataTransfer.dropEffect='move';
  dock.grid.querySelectorAll('.v218-drop-over').forEach(node=>node.classList.remove('v218-drop-over'));
  destination.classList.add('v218-drop-over');
 },true);
 document.addEventListener('drop',event=>{
  if(!dragId||!dock)return;
  const destination=event.target.closest?.('[data-v218-drop-side],[data-v218-side]');
  if(!destination||!dock.grid.contains(destination))return;
  event.preventDefault();event.stopPropagation();
  const side=destination.dataset.v218DropSide||destination.dataset.v218Side;
  const id=dragId;clearDrag();movePanel(id,side);
 },true);
 document.addEventListener('dragend',clearDrag,true);
 document.addEventListener('pointerdown',event=>{
  if(!dock?.flyout)return;
  const frame=dock.frames[dock.flyout];
  if(!belongsToFrame(frame,event.target)&&!event.target.closest('[data-v16-edge]'))
   closeFlyout(true);
 });
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&dock?.flyout&&!pageMenuOpen(dock.frames[dock.flyout])){
   const id=dock.flyout;closeFlyout(true);dock.edges[id].focus();event.preventDefault();
  }
 });
 window.addEventListener('resize',()=>{if(dock){syncDock();revealPinnedSelections();}},{passive:true});
 const previousRender=render;
 render=function(){const result=previousRender.apply(this,arguments);mountDock();return result;};
 V.dock={
  propertiesBody:()=>dock?.frames?.properties?.querySelector('.v16-panel-body'),
  open:function(id){openPanel(id==='settings'?'properties':id,true);},
  move:function(id,side){movePanel(id==='settings'?'properties':id,side);},
  show:function(id){openPanel(id==='settings'?'properties':id,true);},
  hide:function(id){hidePanel(id==='settings'?'properties':id);},
  visible:function(id){return ids.includes(id)&&prefs.visible[id]!==false;},
  reset:function(){
   for(const id of ids){prefs.pinned[id]=true;prefs.side[id]='left';prefs.visible[id]=true;}
   prefs.activeBySide={left:'properties',right:'layers'};
   if(dock)dock.flyout=null;savePrefs();syncDock();
  }
 };
})();
