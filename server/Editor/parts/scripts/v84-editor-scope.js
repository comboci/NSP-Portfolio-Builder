/* V84: Explicit separation between system template editing and project portfolio editing. */
window.V13.pageEditScope='global';
document.addEventListener('click',function(event){
 const b=event.target.closest('button[onclick]');
 if(!b)return;
 const expr=b.getAttribute('onclick')||'';
 if((expr.includes("go('visual')")||expr.includes('go("visual")'))&&
    !expr.includes('v77EditPortfolio'))window.V13.pageEditScope='global';
},true);
