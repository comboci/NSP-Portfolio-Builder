import {mountPortfolio} from '../bin750/EditorSource/frontend/portfolio-module.js';
const session=await (await fetch('/api/v1/session')).json();
mountPortfolio(document.querySelector('#portfolio-root'),{baseUrl:location.origin+'/',databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>session.role==='manager'},standalone:false});
