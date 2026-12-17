'use strict';
// For a single, positively isolated loopback BrowserContext. No request interception.
const paths=new Set(['/api/v1/office-query/project-image','/api/v1/office-query/project-images',
 '/api/v1/office-query/snapshot','/api/v1/office-query/preview','/api/v1/pages','/api/v1/workspace']);
const clean=e=>typeof e==='string'&&/^net::ERR_[A-Z0-9_]{1,70}$/.test(e)?e:'UNCLASSIFIED_BROWSER_ERROR';
const normalized=(value,origin)=>{try{const u=new URL(value);return u.origin===origin&&paths.has(u.pathname)?u.pathname:null;}catch{return null;}};
function passive(origin,clock=()=>performance.now()){
 if(!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))throw Error('Expected exact owned IPv4 loopback origin');
 const hist={cdp:{},playwright:{}},failures={cdp:[],playwright:[]},seen=new Map();
 let droppedConcurrency=0, omittedFailures=0;
 const slots=(lane,method,route)=>hist[lane][method+' '+route]??={issued:0,headers:0,finished:0,failed:0,statuses:{},errors:{},canceled:0,canceledUnknown:0};
 const methods=new Set(['GET','PUT','POST']);
 const started=(lane,id,url,method)=>{
  const route=normalized(url,origin);
  if(lane==='cdp'&&seen.has(id))seen.delete(id); // redirected connection identities are never conflated
  if(!route||!methods.has(method))return null;
  const s=slots(lane,method,route),tag={s,route,method,at:clock(),status:null};s.issued++;
  if(lane==='cdp'){if(seen.size>=160){droppedConcurrency++;return null;}seen.set(id,tag);}
  return tag;
 };
 const header=(tag,status)=>{if(!tag||!Number.isInteger(status))return;tag.status=status;tag.s.headers++;tag.s.statuses[status]=(tag.s.statuses[status]||0)+1;};
 const stop=(lane,tag,error,canceled)=>{
  if(!tag)return;
  if(error==null){tag.s.finished++;return;}
  tag.s.failed++;const reason=clean(error);tag.s.errors[reason]=(tag.s.errors[reason]||0)+1;
  if(canceled===true)tag.s.canceled++;else if(typeof canceled!=='boolean')tag.s.canceledUnknown++;
  if(failures[lane].length<24)failures[lane].push({route:tag.route,method:tag.method,lastHeaderStatus:tag.status,errorText:reason,canceled:typeof canceled==='boolean'?canceled:null,elapsedMs:Math.max(0,Math.round(clock()-tag.at))});else omittedFailures++;
 };
 return {
  startCDP:e=>started('cdp',e.requestId,e.request?.url,e.request?.method),
  headersCDP:e=>header(seen.get(e.requestId),e.response?.status),
  finishCDP:e=>{const t=seen.get(e.requestId);seen.delete(e.requestId);stop('cdp',t,null,null);},
  failCDP:e=>{const t=seen.get(e.requestId);seen.delete(e.requestId);stop('cdp',t,e.errorText??'',e.canceled);},
  startPW:(url,m)=>started('playwright',null,url,m),headerPW:header,
  finishPW:t=>stop('playwright',t,null,null),failPW:(t,q)=>stop('playwright',t,q?.errorText??'',null),
  snapshot:()=>({hist,failures,observedCDPActive:seen.size,droppedConcurrency,omittedFailures})
 };
}
async function attach({page,ctx,origin}){
 const diag=passive(origin), c=await ctx.newCDPSession(page);await c.send('Network.enable');
 const p=new WeakMap();page.on('request',q=>{const t=diag.startPW(q.url(),q.method());if(t)p.set(q,t);});
 page.on('response',q=>diag.headerPW(p.get(q.request()),q.status()));
 page.on('requestfinished',q=>{diag.finishPW(p.get(q));p.delete(q);});
 page.on('requestfailed',q=>{diag.failPW(p.get(q),q.failure());p.delete(q);});
 const binds=[['Network.requestWillBeSent',diag.startCDP],['Network.responseReceived',diag.headersCDP],['Network.loadingFinished',diag.finishCDP],['Network.loadingFailed',diag.failCDP]];
 for(const [e,f] of binds)c.on(e,f);
 return {snapshot:diag.snapshot,close:async()=>{for(const [e,f] of binds)c.off(e,f);let timer;try{await Promise.race([c.detach().catch(()=>{}),new Promise(ok=>{timer=setTimeout(ok,700);})]);}finally{clearTimeout(timer);}}};
}
module.exports={attach,passive};
