
(function(){
 'use strict';
 const KEY='nsp-portfolio-builder:v283:right-docks';
 const pinIcon='<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6zm4 11v7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 const media=matchMedia('(min-width:851px)');
 let preferences={nav:true,pages:true};
 try{
  const saved=JSON.parse(localStorage.getItem(KEY)||'null');
  if(saved)for(const k of ['nav','pages'])if(typeof saved[k]==='boolean')preferences[k]=saved[k];
 }catch(e){/* file:// or privacy mode: keep a session-only UI preference */}
 function store(){try{localStorage.setItem(KEY,JSON.stringify(preferences));}catch(e){}}
 function active(){return media.matches&&document.body.classList.contains('v285-docks');}
 function menuOpen(slot){return slot.dataset.kind==='pages'&&!!document.querySelector('.v235-page-context,.v223-page-context,[data-pb-page-context-menu]');}
 function setOpen(slot,value){
  const rail=slot.querySelector(':scope > .v283-edge-tab');
  const isOpen=!!value&&active()&&slot.dataset.pinned==='false';
  // Do not leave keyboard focus in an invisible flyout.
  if(!isOpen&&slot.dataset.open==='true'&&slot.dataset.pinned==='false'&&slot.querySelector(':scope > .v283-dock-panel')?.contains(document.activeElement))rail?.focus({preventScroll:true});
  slot.dataset.open=String(isOpen);
  rail?.setAttribute('aria-expanded',String(isOpen));
  applyLayout();
 }
 function applyLayout(){
  const shell=document.querySelector('.shell');
  const layout=document.querySelector('#app .v85-portfolio-layout,.pb-imperative .v85-portfolio-layout');
  const navSlot=document.querySelector('.v283-nav-slot');
  const pagesSlot=layout?.querySelector('.v283-pages-slot');
  // An unpinned but revealed dock reserves its entire width, including its rail.
  // The toolbar and canvas therefore cannot overlap the dock.
  if(shell){
   if(active()&&!preferences.nav)shell.style.setProperty('--v283-nav-width',navSlot?.dataset.open==='true'?'267px':'32px');
   else shell.style.removeProperty('--v283-nav-width');
  }
  if(layout){
   const panelWidth=matchMedia('(max-width:1080px)').matches?165:215;
   if(active()&&pagesSlot&&!preferences.pages){
    layout.style.setProperty('--v283-pages-width',pagesSlot?.dataset.open==='true'?(panelWidth+32)+'px':'32px');
    layout.style.setProperty('--v283-pages-gap','6px');
   }else{layout.style.removeProperty('--v283-pages-width');layout.style.removeProperty('--v283-pages-gap');}
  }
 }
 function setPinned(slot,pinned,savePreference){
  const key=slot.dataset.kind;
  if(savePreference){preferences[key]=pinned;store();}
  slot.dataset.pinned=String(pinned);
  setOpen(slot,false);
  const pin=slot.querySelector('.v283-dock-pin');
  if(pin){
   const label=pinned?'جمع‌شدن خودکار':'ثابت کردن پنل';
   pin.setAttribute('aria-pressed',String(pinned));
   pin.setAttribute('aria-label',label);
   pin.title=label;
   pin.innerHTML=pinIcon;
  }
  applyLayout();
 }
 function closeWhenOutside(slot){
  if(slot.isConnected&&!slot.matches(':hover')&&!slot.contains(document.activeElement)&&!menuOpen(slot))setOpen(slot,false);
 }
 function mountSlot(panel,key,label,restoreOpen=false){
  if(!panel)return;
  let slot=panel.parentElement;
  if(!slot.classList.contains('v283-dock-slot')){
   slot=document.createElement('div');slot.className='v283-dock-slot v283-'+key+'-slot no-print';
   slot.dataset.kind=key;
   panel.before(slot);slot.appendChild(panel);panel.classList.add('v283-dock-panel');
   if(!panel.id)panel.id='v283-'+key+'-panel';
   const rail=document.createElement('button');
   rail.type='button';rail.className='v283-edge-tab';rail.textContent=label;
   rail.title='نمایش '+label;rail.setAttribute('aria-label','نمایش '+label);
   rail.setAttribute('aria-controls',panel.id);rail.setAttribute('aria-expanded','false');
   slot.prepend(rail);
   let timer=0;
   rail.addEventListener('pointerenter',()=>{clearTimeout(timer);setOpen(slot,true);});
   rail.addEventListener('focus',()=>setOpen(slot,true));
   rail.addEventListener('click',()=>{setOpen(slot,true);panel.querySelector('.v283-dock-pin')?.focus({preventScroll:true});});
   slot.addEventListener('pointerenter',()=>clearTimeout(timer));
   slot.addEventListener('pointerleave',()=>{clearTimeout(timer);timer=setTimeout(()=>{
    // The page menu is outside the panel in document.body.
    if(!menuOpen(slot))setOpen(slot,false);
   },230);});
   slot.addEventListener('focusout',()=>setTimeout(()=>closeWhenOutside(slot),0));
   slot.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&slot.dataset.open==='true'&&!menuOpen(slot)){
     e.preventDefault();e.stopPropagation();rail.focus({preventScroll:true});setOpen(slot,false);
    }
   });
  }
  // The application's render routine replaces navigation contents but not its root.
  const host=key==='pages'?(panel.querySelector('.v85-sidebar-head')||panel):panel;
  let bar=host.querySelector(':scope > .v85-pages-bar, :scope > .v283-pinbar');
  if(!bar){
   bar=document.createElement('div');bar.className='v283-pinbar';
   const title=document.createElement('span');title.textContent=label;bar.append(title);
   host.prepend(bar);
  }
  if(!bar.querySelector('.v283-dock-pin')){
   const pin=document.createElement('button');pin.type='button';pin.className='v283-dock-pin';
   pin.addEventListener('click',e=>{
    e.preventDefault();e.stopPropagation();
    const pinned=slot.dataset.pinned!=='true';
    setPinned(slot,pinned,true);
    if(!pinned){
     const rail=slot.querySelector(':scope > .v283-edge-tab');
     rail?.focus({preventScroll:true});setOpen(slot,false);
    }else pin.focus({preventScroll:true});
   });
   bar.append(pin);
  }
  setPinned(slot,preferences[key],false);
  if(restoreOpen)setOpen(slot,true);
 }
 let mountedTab=null;
 function rememberFlyouts(){
  const open={};
  if(active()&&mountedTab===tab)document.querySelectorAll('.v283-dock-slot[data-open="true"]').forEach(slot=>{
   if(slot.matches(':hover')||slot.contains(document.activeElement)||menuOpen(slot))open[slot.dataset.kind]=true;
  });
  return open;
 }
 function mount(open={}){
  document.body.classList.toggle('v285-docks',!!document.getElementById('nav'));
  mountSlot(document.getElementById('nav'),'nav','منوها',open.nav);
  const pages=document.querySelector('#app .v85-sidebar,.pb-imperative .v85-sidebar');
  if(pages&&!pages.closest('[data-v16-panel="pages"]'))mountSlot(pages,'pages','صفحات',open.pages);
  mountedTab=tab;
  applyLayout();
 }
 document.addEventListener('pointerdown',e=>{
  if(!active())return;
  document.querySelectorAll('.v283-dock-slot[data-open="true"]').forEach(slot=>{
   if(!slot.contains(e.target)&&!(menuOpen(slot)&&e.target.closest?.('.v235-page-context,.v223-page-context,[data-pb-page-context-menu]')))setOpen(slot,false);
  });
 },true);
 // Close a temporary page panel once its external context menu has been dismissed.
 document.addEventListener('click',()=>setTimeout(()=>{
  document.querySelectorAll('.v283-dock-slot[data-open="true"]').forEach(closeWhenOutside);
 },0));
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape')setTimeout(()=>{
   document.querySelectorAll('.v283-dock-slot[data-open="true"]').forEach(slot=>{if(!menuOpen(slot))setOpen(slot,false);});
  },0);
 });
 const onMediaChange=()=>mount(),listenDockMediaChange=window.V13?.hostServices?.listenDockMediaChange;
 if(typeof listenDockMediaChange==='function')listenDockMediaChange(media,onMediaChange);
 else media.addEventListener('change',onMediaChange);
 window.addEventListener('resize',applyLayout,{passive:true});
 const previousRender=render;
 render=function(){const open=rememberFlyouts();const result=previousRender.apply(this,arguments);mount(open);return result;};
 mount();
})();
