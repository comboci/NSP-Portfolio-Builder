
/* Record pagination uses the existing durable page transaction and shared renderer. */
(function(V){
 'use strict';const N=V.nsp,busy=new Set(),pending=new Map();
 const stable=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 async function stamp(page){const copy=N.copy(page);delete copy.nspRepeat;const bytes=new TextEncoder().encode(stable(copy));
  if(globalThis.NspSha256)return globalThis.NspSha256.hex(bytes);
  if(globalThis.crypto?.subtle)return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  throw Error('اعتبارسنجی سلامت صفحات در این محیط در دسترس نیست.');}
 const managed=(p,pageId,objectId)=>p.pages.filter(pg=>pg.nspRepeat?.sourcePageId===pageId&&pg.nspRepeat.sourceObjectId===objectId);
 function protectedObject(page,o){const seen=new Set();while(o){if(o.locked||seen.has(o.id))return true;seen.add(o.id);o=o.blockId?page.visualObjects.find(x=>x.id===o.blockId):null;}return page.locked||page.contentLocked;}
 async function generate(p,pageId,objectId){
  if(!p||busy.has(p)||p!==N.pfc())return false;
  const owner=state,workspace=state.activeWorkspaceId,page=p.pages.find(pg=>pg.id===pageId),o=page?.visualObjects?.find(x=>x.id===objectId);
  if(!page||!o||!N.supportsHotelPagination(o.nspBase)||protectedObject(page,o))return false;
  if(!o.hotelContextId){alert('ابتدا Hotel Context را انتخاب کنید.');return false;}
  if(page.nspRepeat||page.flowGenerated||page.visualObjects.some(x=>x.flowId||x.flowFullText!=null||x.flowContinuationId)){alert('این صفحه به جریان دیگری تعلق دارد؛ از یک صفحهٔ مبدأ مستقل استفاده کنید.');return false;}
  if(page.visualObjects.some(x=>x.id!==objectId&&N.supportsHotelPagination(x.nspBase)&&x.nspOptions?.paginate)||p.pages.some(pg=>pg.nspRepeat?.sourcePageId===pageId&&pg.nspRepeat.sourceObjectId!==objectId)){alert('در هر صفحه فقط یک کنترل هتل می‌تواند مالک صفحه‌بندی باشد.');return false;}
  const context=N.collections(p).find(c=>c.id===o.hotelContextId&&c.type==='hotelContext');
  if(!context?.snapshot){alert('Hotel Context دادهٔ بارگذاری‌شده ندارد.');return false;}
  const pages=p.pages,old=managed(p,pageId,objectId),sourceStamp=stable(page),dataStamp=stable(context.snapshot);
  const unchanged=()=>state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p&&p.pages===pages&&stable(page)===sourceStamp&&stable(N.collections(p).find(c=>c.id===o.hotelContextId)?.snapshot)===dataStamp;
  busy.add(p);
  try{
   await document.fonts?.ready;if(!unchanged())return false;
   for(const pg of old){if(pg.locked||pg.contentLocked||pg.nspRepeat.baseline!==await stamp(pg))throw Error('یکی از صفحات ادامه تغییر دستی دارد؛ ابتدا آن‌ها را مستقل کنید.');}
   const base={...o,nspOptions:N.cleanOptions({...o.nspOptions,contextRecordIds:[]})},rows=N.records(base,p),chunks=[];
   if(o.nspBase==='hotelView')for(const row of rows)chunks.push([row.id]);
   else {
    let at=0;
    while(at<rows.length){let low=0,high=rows.length-at;
     while(low<high){const n=Math.ceil((low+high)/2),ids=rows.slice(at,at+n).map(r=>r.id),candidate={...base,nspOptions:{...base.nspOptions,contextRecordIds:ids}};
      const result=N.renderScene(candidate,p);if(result.issue)high=n-1;else low=n;
     }
     if(!low)throw Error('یک رکورد کامل در کادر جا نمی‌شود؛ اندازهٔ کادر یا فونت را اصلاح کنید.');
     chunks.push(rows.slice(at,at+low).map(r=>r.id));at+=low;
     if(chunks.length>150)throw Error('صفحه‌بندی بیش از ۱۵۰ صفحه مجاز نیست.');
    }
   }
   // A valid empty snapshot/filter removes only unchanged managed continuations.
   if(!chunks.length)chunks.push([]);
   if(pages.length-old.length+chunks.length-1>150)throw Error('تعداد کل صفحات از سقف ۱۵۰ عبور می‌کند.');
   const source=N.copy(page),sourceObject=source.visualObjects.find(x=>x.id===objectId);sourceObject.nspOptions.contextRecordIds=chunks[0];
   const index=page.visualObjects.findIndex(x=>x.id===objectId),generated=[];
   for(let i=1;i<chunks.length;i++){
    const previous=old[i-1],identity=previous?.nspRepeat?.identities;
    if(identity){for(const id of Object.values(identity.objects||{}))if(!previous.visualObjects.some(o=>o.id===id))throw Error('مرجع شناسهٔ صفحهٔ ادامه معتبر نیست.');for(const id of Object.values(identity.layers||{}))if(!previous.layers?.some(l=>l.id===id))throw Error('مرجع لایهٔ ادامه معتبر نیست.');}
    const pg=v100CloneScene(source,false,previous?{...identity,pageId:previous.id,createdAt:previous.createdAt,createdBy:previous.createdBy,createdByKind:previous.createdByKind}:null),target=pg.visualObjects[index];target.nspOptions={...target.nspOptions,paginate:false,contextRecordIds:chunks[i]};
    pg.title=String(page.title||'صفحه')+' — '+(i+1);
    const identities={objects:Object.fromEntries(source.visualObjects.map((o,i)=>[o.id,pg.visualObjects[i].id])),layers:Object.fromEntries((source.layers||[]).map((l,i)=>[l.id,pg.layers[i].id])),groups:{}};
    source.visualObjects.forEach((o,i)=>{if(o.groupId&&o.groupId!==pg.visualObjects[i].groupId)identities.groups[o.groupId]=pg.visualObjects[i].groupId;});
    pg.nspRepeat={sourcePageId:pageId,sourceObjectId:objectId,contextId:o.hotelContextId,identities,baseline:await stamp(pg)};generated.push(pg);
   }
   if(!unchanged())return false;
   // A concurrent edit of an old continuation is checked again after all awaits.
   for(const pg of old)if(pg.nspRepeat.baseline!==await stamp(pg))throw Error('صفحات ادامه حین صفحه‌بندی تغییر کردند؛ بازنویسی انجام نشد.');
   if(!unchanged())return false;
   const oldIds=new Set(old.map(pg=>pg.id)),next=[];
   for(const pg of pages){if(oldIds.has(pg.id))continue;if(pg.id===pageId)next.push(source,...generated);else next.push(pg);}
   const c={type:'page',id:pageId,portfolioId:p.id};
   if(!await V.gePageTxn(c,pages,next,'صفحه‌بندی Hotel Context'))return false;
   if(state===owner&&N.storeBy(p.id)===p)render();return true;
  }catch(error){alert('صفحه‌بندی انجام نشد: '+error.message);return false;}finally{busy.delete(p);}
 }
 async function detach(p,pageId,objectId){
  if(!p||p!==N.pfc()||busy.has(p))return false;const page=p.pages.find(pg=>pg.id===pageId),o=page?.visualObjects?.find(x=>x.id===objectId);
  if(!o||protectedObject(page,o))return false;const old=managed(p,pageId,objectId);if(old.some(pg=>pg.locked||pg.contentLocked))return false;
  const ids=new Set(old.map(pg=>pg.id)),next=p.pages.map(pg=>{if(pg.id!==pageId&&!ids.has(pg.id))return pg;const copy=N.copy(pg);delete copy.nspRepeat;if(copy.id===pageId){const target=copy.visualObjects.find(x=>x.id===objectId);target.nspOptions.paginate=false;}return copy;});
  if(await V.gePageTxn({type:'page',id:pageId,portfolioId:p.id},p.pages,next,'مستقل‌سازی صفحات هتل'))render();
 }
 N.generateHotelPages=generate;N.detachHotelPages=detach;
 // A property event queues a page write. Start page transactions only after
 // that receipt; an early microtask would be denied by the pending-save guard.
 // Serialize each portfolio and recheck ownership after every wait.
 function afterSaved(p,action){
  if(!p||p!==N.pfc())return Promise.resolve(false);
  const owner=state,workspace=state.activeWorkspaceId,previous=pending.get(p)||Promise.resolve();
  const current=()=>state===owner&&state.activeWorkspaceId===workspace&&N.storeBy(p.id)===p&&N.pfc()===p;
  const next=previous.catch(()=>false).then(async()=>{
   if(!current())return false;
   try{await V.flushStorage();}catch{return false;}
   return current()?action(current):false;
  });
  pending.set(p,next);
  const retire=()=>{if(pending.get(p)===next)pending.delete(p);};
  void next.then(retire,retire);
  return next;
 }
 N.queueHotelPagination=(p,pageId,objectId)=>afterSaved(p,()=>{
  const page=p.pages.find(pg=>pg.id===pageId),o=page?.visualObjects?.find(x=>x.id===objectId);
  return !page?.nspRepeat&&o?.nspOptions?.paginate&&o.hotelContextId&&N.supportsHotelPagination(o.nspBase)
   ?generate(p,pageId,objectId):false;
 });
 N.scheduleHotelPagination=(p,ids)=>{
  if(!ids.size)return;
  void afterSaved(p,async current=>{
   for(const pg of p.pages.slice())for(const o of pg.visualObjects||[]){
    if(!current())return false;
    if(!pg.nspRepeat&&o.nspOptions?.paginate&&o.hotelContextId&&ids.has(o.hotelContextId)&&N.supportsHotelPagination(o.nspBase))await generate(p,pg.id,o.id);
   }
   return true;
  });
 };
 document.addEventListener('click',event=>{const b=event.target.closest?.('[data-nsp-generate-pages],[data-nsp-detach-pages]');if(!b||b.matches(':disabled'))return;const p=N.pfc(),page=V.editor.currentPage(),o=V.editor.nspSelected();if(!p||!page||!o)return;const id=b.dataset.nspGeneratePages||b.dataset.nspDetachPages;if(id!==o.id)return;void (b.hasAttribute('data-nsp-generate-pages')?generate:detach)(p,page.pageId,id);});
})(V13);
