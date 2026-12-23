import {mountPortfolio} from '../../repo/server/Frontend/dist/portfolio-module.js';
const session=await (await fetch('/api/v1/session',{credentials:'same-origin'})).json();
const container=document.getElementById('fixture-host');
const printCalls=[];
const services={baseUrl:location.origin+'/',databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>session.role==='manager'},standalone:false,print:(snapshot,styles,finished)=>{printCalls.push({html:snapshot.outerHTML,styles,detached:!snapshot.isConnected,finished});}};
window.qa={mount:()=>mountPortfolio(container,services),container,session,printCalls};window.qa.handle=window.qa.mount();
