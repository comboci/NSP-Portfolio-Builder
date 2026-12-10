
(function v224TemplateNavigation(){
 'use strict';
 const V=window.V13;
 const previousRender=render;
 render=function(){
   const result=previousRender.apply(this,arguments);
   if(tab!=='visual'||V.pageEditScope!=='template')return result;
   if(navExpanded['فایل']===false){
     navExpanded['فایل']=true;
     previousRender.apply(this,arguments);
   }
   document.querySelectorAll('#nav .nav-subitem').forEach(button=>{
     const active=button.getAttribute('onclick')==="go('v137library')";
     button.classList.toggle('active',active);
     button.classList.toggle('v224-template-active',active);
     if(active)button.setAttribute('aria-current','page');
     else button.removeAttribute('aria-current');
   });
   return result;
 };
 const style=document.createElement('style');style.id='v224-template-nav-css';
 style.textContent='#nav .nav-subitem.v224-template-active{background:#d9f0e6!important;color:#12674f!important;font-weight:700!important;box-shadow:inset -3px 0 #178462}';
 document.head.appendChild(style);
})();
