
(function(){
 'use strict';
 function recordOf(target){return target?.closest?.('.v232-page-row[data-v232-page]')||null;}
 let opening=false;
 async function open(row){
  if(!row||opening||typeof v77EditPortfolio!=='function')return false;
  const {v232Project:project,v232Portfolio:portfolio,v232Page:page}=row.dataset;
  if(!project||!portfolio||!page)return false;
  opening=true;
  try{return await v77EditPortfolio(project,portfolio,page);}
  finally{opening=false;}
 }
 // A double-click anywhere on the row, including the title, opens that exact page.
 document.addEventListener('dblclick',e=>{
  const row=recordOf(e.target);
  if(!row)return;
  e.preventDefault();e.stopPropagation();open(row);
 },true);
 // A deliberately labelled button keeps one-click access available too.
 document.addEventListener('click',e=>{
  const button=e.target.closest?.('[data-v232-single-open]');
  const row=recordOf(button);
  if(!row)return;
  e.preventDefault();e.stopPropagation();open(row);
 },true);
 document.addEventListener('keydown',e=>{
  const row=recordOf(e.target);
  if(!row||e.target.closest?.('button,input,textarea,select'))return;
  if(e.key==='Enter'||e.key===' '){
   e.preventDefault();e.stopPropagation();open(row);
  }
 },true);
})();
