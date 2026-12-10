
(function(){
 'use strict';let pending=false;
 function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;
  for(const frame of document.querySelectorAll('[data-v13-canvas-host] [data-v13-object-token]')){
   const indicator=frame.querySelector(':scope > [data-nsp-text-overflow]'),text=frame.querySelector(':scope > .v13-object-text');
   if(indicator&&text)indicator.hidden=!(text.scrollHeight>frame.clientHeight+1||text.scrollWidth>frame.clientWidth+1);
  }
 });}
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
 for(const name of ['pointerup','change','input','keyup'])document.addEventListener(name,schedule,true);
 window.addEventListener('resize',schedule);document.fonts?.addEventListener('loadingdone',schedule);
})();
