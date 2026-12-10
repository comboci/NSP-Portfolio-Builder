
(function(){
 'use strict';
 function openMenus(){return Array.from(document.querySelectorAll('.v13-tools details[open]'));}
 window.addEventListener('click',event=>{
  const summary=event.target.closest?.('.v13-tools details > summary');
  const owner=summary?.parentElement;
  for(const menu of openMenus()){
   if(menu===owner||(owner&&menu.contains(owner)))continue;
   if(!owner&&menu.contains(event.target))continue;
   menu.open=false;
  }
 },true);
 window.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const opened=openMenus();if(!opened.length)return;
  for(const menu of opened)menu.open=false;
  event.preventDefault();
 },true);
})();
