
(function(){
 'use strict';
 const V=window.V13,copy=v=>JSON.parse(JSON.stringify(v));
 const MAX_PAGES=150,MAX_CHARS=300000;
 let chain=Promise.resolve();
 const requests=new Map();
 const contextKey=(c,o)=>JSON.stringify([c.portfolioId,c.id,o]);
 const unlocked=(p,o)=>{
  if(!p||!o||p.locked||p.contentLocked||o.locked)return false;
  const objects=p.visualObjects||[],seen=new Set();
  for(let parent=o.blockId;parent;){
   if(seen.has(parent))return false;
   seen.add(parent);
   const region=objects.find(x=>x.id===parent&&x.type==='block');
   if(!region||region.locked)return false;
   parent=region.blockId;
  }
  return true;
 };
 const capture=(c,objectId)=>{
  const portfolio=state.portfolios?.find(p=>p.id===c.portfolioId);
  const page=portfolio?.pages?.find(p=>p.id===c.id);
  const object=page?.visualObjects?.find(o=>o.id===objectId&&o.type==='text');
  return {owner:state,portfolio,page,object,stamp:JSON.stringify(object)};
 };
 const ownsRequest=(c,objectId,req)=>{
  const live=capture(c,objectId);
  return requests.get(contextKey(c,objectId))===req&&(!req.guard||req.guard())&&live.owner===req.owner&&live.portfolio===req.portfolio&&
   live.portfolio?.id===state.activePortfolioId&&live.stamp===req.stamp&&unlocked(live.page,live.object)&&
   !V.saveBlocked&&!V.saveError;
 };
 const id=(pageId,objectId)=>'flow-v3:'+encodeURIComponent(pageId)+'/'+encodeURIComponent(objectId);
 // Sign the whole local scene, not a list of frequently edited fields. Normalize
 // the same persisted page defaults so save/reopen does not look like an edit.
 function sceneProjection(page){
  const p=copy(page);
  delete p.flowFingerprint;
  for(const field of ['templateId','masterTemplateId','sectionId','sectionDesignId','sectionLinked','legacyLayout'])delete p[field];
  for(const [key,fallback] of Object.entries({title:'صفحه',body:'',image:'',chartLabels:'',chartValues:''})){
   p[key]=v13Text(p[key],fallback,'صفحه');
  }
  p.locked=v13Bool(p.locked,false,'صفحه');
  p.contentLocked=v13Bool(p.contentLocked,false,'صفحه');
  p.visualObjects=v13Objects(p.visualObjects,'عناصر صفحه',true);
  if(p.snapshot?.v13){
   delete p.snapshot.objects;
   p.snapshot.width=v13Finite(p.snapshot.width,595,'عرض قالب ثابت',true);
   p.snapshot.height=v13Finite(p.snapshot.height,842,'ارتفاع قالب ثابت',true);
  }
  v20SceneRecord(p,'صفحه');
  return JSON.stringify(p,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
   ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 }
 async function sign(projection){
  const bytes=new TextEncoder().encode(projection);
  return 'v2:'+await globalThis.NspSha256.hex(bytes);
 }
 async function signature(page){return sign(sceneProjection(page));}
 async function isClean(page){
  // V291 signatures did not cover styles/transforms/layers. A match against
  // that format is not evidence the page was not manually edited.
  if(!/^v2:[0-9a-f]{64}$/.test(page?.flowFingerprint||''))return false;
  try{return page.flowFingerprint===await signature(page);}catch{return false;}
 }
 function splitWithFit(full,fits){
  if(full.length>MAX_CHARS)throw Error('متن برای تقسیم خودکار بسیار بزرگ است.');
  if(!full)return [''];
  if(fits(full,0))return [full];
  const points=[0];
  if(typeof Intl.Segmenter==='function'){
   for(const part of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(full)){
    if(part.index>0&&V.graphicsCore.richText.isSafeBoundary(full,part.index))points.push(part.index);
   }
  }else{
   // Older browsers: preserve code points, marks and adjacent joiners.
   let offset=0,join=false;
   for(const char of full){
    const joiner=char==='\u200c'||char==='\u200d';
    if(offset&&!join&&!joiner&&!/\p{Mark}/u.test(char)&&V.graphicsCore.richText.isSafeBoundary(full,offset))points.push(offset);
    join=joiner;offset+=char.length;
   }
  }
  points.push(full.length);
  const out=[];let index=0;
  while(index<points.length-1){
   if(out.length>=MAX_PAGES)throw Error('بیش از ۱۵۰ صفحه برای متن لازم است؛ کادر را بزرگ‌تر کنید.');
   let lo=index+1,hi=points.length-1,best=index;
   while(lo<=hi){
    const mid=(lo+hi)>>1;
    if(fits(full.slice(points[index],points[mid]),points[index])){best=mid;lo=mid+1;}
    else hi=mid-1;
   }
   if(best===index)throw Error('ارتفاع کادر متن برای یک خط کافی نیست؛ ارتفاع کادر را افزایش دهید.');
   let cut=best;
   // Prefer a nearby word or line boundary without splitting a grapheme.
   if(best<points.length-1){
    for(let candidate=best;candidate>index&&points[best]-points[candidate]<=120;candidate--){
     if(/\s/u.test(full[points[candidate]-1])){cut=candidate;break;}
    }
   }
   out.push(full.slice(points[index],points[cut]));index=cut;
  }
  if(out.join('')!==full)throw Error('متن اصلی و مجموع متن صفحات برابر نیست.');
  return out;
 }
 // Preserve the synchronous entry point used by the live Inline preview.
 function split(text,obj,style){
  const full=String(text??'');
  if(!full)return [''];
  const probe=V.textTypography.measureFrame(obj,style,obj.geFlowRuns||obj.geTextRuns||[],full);
  try{return splitWithFit(full,probe.fits);}finally{probe.dispose();}
 }
 const sameSource=(p,sourcePageId,sourceObjectId)=>p.flowGenerated?.sourcePageId===sourcePageId&&
  p.flowGenerated.sourceObjectId===sourceObjectId;
 function managed(portfolio,sourcePageId,sourceObjectId){
  return (portfolio.pages||[]).filter(p=>sameSource(p,sourcePageId,sourceObjectId))
    .sort((a,b)=>(a.flowGenerated.index||0)-(b.flowGenerated.index||0));
 }
 function hasContinuations(c,objectId){
  if(c?.type!=='page'||c.portfolioId==='@template')return false;
  const portfolio=state.portfolios?.find(p=>p.id===c.portfolioId);
  return !!portfolio&&managed(portfolio,c.id,objectId).length>0;
 }
 // A12 / GE-021: only explicit relation identities may authorize recovery.
 // A signed legacy scene alone does not establish the provenance of its text.
 const flowMarkers=p=>(p?.visualObjects||[]).filter(o=>o&&Object.hasOwn(o,'flowContinuationId'));
 const relationId=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(x);
 const validPair=r=>!!r&&relationId(r.sourcePageId)&&relationId(r.sourceObjectId);
 const hasRecovery=p=>!!p&&(p.flowGenerated!=null||flowMarkers(p).length>0);
 function canRewriteContinuation(p){
  const r=p?.flowGenerated,markers=flowMarkers(p);
  return !!r&&r.contentPolicy==='isolated-v1'&&validPair(r)&&typeof r.flowId==='string'&&!!r.flowId&&
   Number.isSafeInteger(r.index)&&r.index>0&&markers.length===1&&markers[0].type==='text'&&
   markers[0].flowContinuationId===r.flowId&&unlocked(p,markers[0]);
 }
 function canDetachContinuation(p){
  return !!p&&!p.locked&&!p.contentLocked&&flowMarkers(p).every(o=>unlocked(p,o));
 }
 function stripContinuation(p){
  const next=copy(p);
  delete next.flowGenerated;delete next.flowFingerprint;
  // Only page-local inbound link metadata is removed. Keep text, full
  // manuscripts, styles, assets, geometry, identities and other metadata.
  for(const o of flowMarkers(next))delete o.flowContinuationId;
  return next;
 }
 function detachedPages(pages,sourceId,ids){
  const match=p=>p.flowGenerated?.sourcePageId===sourceId&&ids.has(p.flowGenerated.sourceObjectId);
  if(pages.some(p=>match(p)&&!canDetachContinuation(p)))return null;
  return pages.map(p=>match(p)?stripContinuation(p):p);
 }
 function recoveryContext(c){
  if(c?.type!=='page'||c.portfolioId==='@template'||V.saveBlocked||V.saveError||V.persistencePending)return null;
  const owner=state,portfolio=(owner.portfolios||[]).find(p=>p.id===(c.portfolioId||owner.activePortfolioId));
  const pages=portfolio?.pages,page=pages?.find(p=>p.id===c.id);
  return portfolio&&portfolio.id===owner.activePortfolioId&&pages===owner.pages&&page&&!page.locked&&!page.contentLocked
   ?{owner,portfolio,pages,page}:null;
 }
 async function persistDetachment(c,ctx,targets,sourceId,objectId){
  const {owner,portfolio,pages,page}=ctx;
  if(!targets.length||targets.some(p=>!canDetachContinuation(p))){
   alert('یکی از صفحات، کادرهای ادامه یا Region والد قفل یا ناسازگار است؛ هیچ رابطه‌ای تغییر نکرد.');return false;
  }
  const targetSet=new Set(targets);
  if(!confirm(targets.length+' صفحه با همهٔ متن‌ها، تصاویر، هندسه و شناسه‌ها مستقل می‌شوند. فقط رابطه و نشانگرهای ادامه حذف می‌شوند. متن کامل موجود در مبدأ حفظ می‌شود؛ محتوای تکراری احتمالی خودکار حذف یا بازسازی نمی‌شود. تقسیم مجدد متن کاملِ جداشده به فرمان صریح نیاز دارد. ادامه می‌دهید؟'))return false;
  const live=recoveryContext(c);
  if(!live||live.owner!==owner||live.portfolio!==portfolio||live.pages!==pages||live.page!==page||
     targets.some(p=>!pages.includes(p)||!canDetachContinuation(p)))return false;
  const next=pages.map(p=>targetSet.has(p)?stripContinuation(p):p);
  const guard=relationId(sourceId)&&pages.some(p=>p.id===sourceId)?[sourceId]:[];
  if(relationId(sourceId)&&relationId(objectId))
   requests.delete(contextKey({portfolioId:portfolio.id,id:sourceId},objectId));
   if(!await V.gePageTxn(c,pages,next,'حفظ مستقل صفحات ادامه',null,guard))return false;
   return v329AfterCommit(owner,()=>{
    if(owner.activePortfolioId!==portfolio.id||owner.portfolios?.find(p=>p.id===portfolio.id)!==portfolio||portfolio.pages!==next||owner.pages!==next)
     throw Error('دامنهٔ صفحات ثبت‌شده تغییر کرده است.');
    render();
   });
 }
 async function detach(c,objectId){
  const ctx=recoveryContext(c),origin=ctx?.page.visualObjects?.find(o=>o.id===objectId&&o.type==='text');
  if(!ctx||!unlocked(ctx.page,origin)||ctx.page.flowGenerated)return false;
  return persistDetachment(c,ctx,managed(ctx.portfolio,ctx.page.id,objectId),ctx.page.id,objectId);
 }
 async function recoverPage(c){
  const ctx=recoveryContext(c);
  if(!ctx||!hasRecovery(ctx.page))return false;
  const r=ctx.page.flowGenerated;
  // Valid source pair: preserve the entire exact group in this portfolio.
  // Malformed/marker-only record: recover only the selected page.
  const targets=validPair(r)?managed(ctx.portfolio,r.sourcePageId,r.sourceObjectId):[ctx.page];
  const source=validPair(r)?ctx.pages.find(p=>p.id===r.sourcePageId):null;
  const origin=source?.visualObjects?.find(o=>o.id===r.sourceObjectId&&o.type==='text');
  if(source&&(source.locked||source.contentLocked||origin&&!unlocked(source,origin))){
   alert('مبدأ جریان یا Region آن قفل است؛ ابتدا قفل را باز کنید.');return false;
  }
  return persistDetachment(c,ctx,targets,validPair(r)?r.sourcePageId:null,validPair(r)?r.sourceObjectId:null);
 }
 function needsResume(c,objectId){
  const portfolio=state.portfolios?.find(p=>p.id===(c?.portfolioId||state.activePortfolioId));
  const page=portfolio?.pages?.find(p=>p.id===c?.id);
  const origin=page?.visualObjects?.find(o=>o.id===objectId&&o.type==='text');
  return !!(c?.type==='page'&&portfolio&&origin&&origin.flowFullText!=null&&
   !managed(portfolio,page.id,objectId).length);
 }
 function relationProblems(page,portfolio){
  const r=page?.flowGenerated,markers=flowMarkers(page),issues=[];
  if(r==null){
   if(markers.length)issues.push({severity:'error',type:'textFlowMarkerWithoutPage',message:'نشانگر ادامه بدون رابطهٔ صفحه وجود دارد؛ فقط با فرمان مستقل‌سازی این صفحه تعیین تکلیف شود.'});
   return issues;
  }
  if(!validPair(r))issues.push({severity:'error',type:'textFlowInvalidRelation',message:'شناسه‌های مبدأ صفحهٔ ادامه معتبر نیستند؛ بازیابی فقط برای همین صفحه مجاز است.'});
  const source=validPair(r)?portfolio?.pages?.find(p=>p.id===r.sourcePageId):null;
  const origin=source?.visualObjects?.find(o=>o.id===r.sourceObjectId&&o.type==='text');
  if(!origin||source?.flowGenerated||source?.id===page.id)
   issues.push({severity:'error',type:'textFlowOrphan',message:'مبدأ معتبر این ادامه در همین پورتفولیو پیدا نشد؛ محتوا حفظ شده است.'});
  else if(typeof origin.flowFullText!=='string')
   issues.push({severity:'error',type:'textFlowMissingManuscript',message:'متن کامل مبدأ در دسترس نیست؛ ادامه نباید به‌صورت خودکار بازسازی یا حذف شود.'});
  if(typeof r.flowId!=='string'||!r.flowId||markers.length!==1||markers[0].type!=='text'||markers[0].flowContinuationId!==r.flowId)
   issues.push({severity:'error',type:'textFlowMarkerMismatch',message:'نشانگرهای کادر ادامه با رابطهٔ صفحه هم‌خوان نیستند؛ تعیین تکلیف صریح لازم است.'});
  if(validPair(r)){
   const siblings=managed(portfolio||{pages:[]},r.sourcePageId,r.sourceObjectId);
   if(siblings.some((p,i)=>p.flowGenerated.index!==i+1||p.flowGenerated.flowId!==r.flowId)||
      origin?.flowId&&origin.flowId!==r.flowId)
    issues.push({severity:'error',type:'textFlowGroupConflict',message:'ترتیب یا شناسهٔ صفحات همین جریان ناسازگار است؛ بازآرایی خودکار مسدود است.'});
  }
  if(r.contentPolicy!=='isolated-v1')
   issues.push({severity:'warning',type:'textFlowLegacyContent',message:'منشأ محتوای ادامهٔ قدیمی قطعی نیست؛ ابتدا صفحات را مستقل کنید و تکرار احتمالی را دستی بررسی کنید.'});
  return issues;
 }
 async function reflow(c,objectId,request){
  if(!c||c.type!=='page'||c.portfolioId==='@template'||!request||!ownsRequest(c,objectId,request))return false;
  try{await V.flushStorage();}catch{return false;}
  if(!ownsRequest(c,objectId,request)||V.persistencePending)return false;
  const owner=state,portfolio=owner.portfolios?.find(p=>p.id===c.portfolioId);
  if(!portfolio||portfolio.id!==owner.activePortfolioId||V.saveBlocked||V.saveError)return false;
  const source=portfolio.pages?.find(p=>p.id===c.id);
  if(!source||source.flowGenerated)return false;
  const origin=source.visualObjects?.find(o=>o.id===objectId&&o.type==='text');
  if(!unlocked(source,origin)||Object.hasOwn(origin,'flowContinuationId'))return false;
  const old=managed(portfolio,source.id,origin.id),flowId=old[0]?.flowGenerated.flowId||id(source.id,origin.id),before=state.pages;
  const sameFlow=p=>sameSource(p,source.id,origin.id);
  if(!old.length&&origin.flowFullText!=null&&!request.resume)return false;
  if(old.length&&(typeof origin.flowFullText!=='string'||origin.flowId&&origin.flowId!==flowId||
     old.some((p,i)=>!canRewriteContinuation(p)||p.flowGenerated.index!==i+1||p.flowGenerated.flowId!==flowId||
      before.some(other=>other.flowGenerated?.sourcePageId===p.id)))){
   alert('ادامهٔ قدیمی، قفل‌شده یا رابطهٔ ناسازگار وجود دارد. بازآرایی بدون تغییر متوقف شد؛ ابتدا از امکان مستقل‌سازی امن استفاده کنید.');return false;
  }
  let base,existing,chunks;
  const full=String(origin.flowFullText??origin.text??''),doc=V.resolvePage(source,{nspScope:portfolio});
  const shown=doc.objects.find(o=>o.id===objectId)||origin;
  const rich=V.graphicsCore.richText,runs=origin.geFlowRuns||origin.geTextRuns||[];
  const sourceStyles=JSON.stringify(owner.styleLibrary||[]);
  const prefs=JSON.stringify(owner.printOptions||{});
  const stillCurrent=()=>ownsRequest(c,objectId,request)&&!V.persistencePending&&owner===state&&owner.activePortfolioId===portfolio.id&&state.pages===before&&
   JSON.stringify(owner.printOptions||{})===prefs&&
   portfolio.pages===before&&before.includes(source)&&!V.saveBlocked&&!V.saveError&&
   sceneProjection(source)===base&&JSON.stringify(owner.styleLibrary||[])===sourceStyles&&
   old.every((p,i)=>before.includes(p)&&p.flowFingerprint===existing[i].stamp&&sceneProjection(p)===existing[i].projection);
  try{
   base=sceneProjection(source);
   existing=old.map(p=>({stamp:p.flowFingerprint,projection:sceneProjection(p)}));
   for(const item of existing){
    const valid=/^v2:[0-9a-f]{64}$/.test(item.stamp||'')&&item.stamp===await sign(item.projection);
    if(!stillCurrent())return false;
    if(!valid){
     alert('صفحهٔ ادامه تغییر کرده یا از نسخه‌ای با امضای ناقص آمده است. برای حفظ نسخه‌های موجود، تقسیم متوقف شد. در صورت نیاز از «حفظ صفحات ادامه به‌صورت مستقل» استفاده کنید.');return false;
    }
   }
   if(!stillCurrent())return false;
   if(!full)chunks=[''];
   else{
    const probe=V.textTypography.measureFrame(shown,doc.style,runs,full);
    try{
     const font=await probe.ready(full);
     if(!stillCurrent())return false;
     // Do not persist pagination while a declared font face is still loading.
     if(font.reason==='deadline')throw Error('آماده‌شدن فونت متن در مهلت بررسی تأیید نشد.');
     chunks=splitWithFit(full,probe.fits);
    }finally{probe.dispose();}
   }
  }catch(error){
   alert('تقسیم متن انجام نشد: '+String(error?.message||error));return false;
  }
  if(chunks.length===1&&!old.length&&!origin.flowFullText)return true;
  const master=copy(source),idx=master.visualObjects.findIndex(o=>o.id===objectId);
  if(idx<0)return false;
  const masterText=master.visualObjects[idx];masterText.text=chunks[0];
  const useRuns=origin.geTextRuns!==undefined||origin.geFlowRuns!==undefined;
  if(useRuns)masterText.geTextRuns=rich.sliceRuns(runs,0,chunks[0].length,full);
  if(chunks.length>1){
   masterText.flowFullText=full;masterText.flowId=flowId;masterText.geFlowStyleMetrics=vGeStyleMetrics(origin.styleId);
   if(useRuns)masterText.geFlowRuns=runs;
  }else{delete masterText.flowFullText;delete masterText.flowId;delete masterText.geFlowRuns;delete masterText.geFlowStyleMetrics;}
  let offset=chunks[0].length;
  const continuation=[];
  // Only repeat short/static text. Independent manuscripts and text with
  // unverified metrics are source-only; never clone their full text.
  const omit=new Set();
  try{
   const linkedSources=new Set(before.filter(p=>p.flowGenerated?.sourcePageId===source.id).map(p=>p.flowGenerated.sourceObjectId));
   for(const raw of source.visualObjects||[]){
    if(chunks.length<2||raw.type!=='text'||raw.id===objectId)continue;
    if(raw.flowFullText!=null||raw.flowId||Object.hasOwn(raw,'flowContinuationId')||linkedSources.has(raw.id)){
     omit.add(raw.id);continue;
    }
    const other=doc.objects.find(o=>o.origin==='page'&&o.ownerId===source.id&&o.id===raw.id);
    if(!other){omit.add(raw.id);continue;}
    let probe;
    try{
     probe=V.textTypography.measureFrame(other,doc.style,raw.geTextRuns||[],String(raw.text??''));
     const text=String(raw.text??''),font=await probe.ready(text);
     if(!stillCurrent())return false;
     if(font.reason==='deadline'||!probe.fits(text,0))omit.add(raw.id);
    }catch(error){
     // Unknown/hidden/vector metrics are not proof that repetition is safe.
     // Preserve source artwork; omit only from a newly created continuation.
     if(!stillCurrent())return false;
     omit.add(raw.id);
    }finally{probe?.dispose();}
   }
   const prototype=copy(master);
   prototype.visualObjects=prototype.visualObjects.filter(o=>!omit.has(o.id)&&o.type!=='pageNumber');
   const keep=new Set(prototype.visualObjects.map(o=>o.id));
   if(Array.isArray(prototype.objectOrder))prototype.objectOrder=prototype.objectOrder.filter(token=>{
    try{const t=JSON.parse(token);return !Array.isArray(t)||keep.has(t[2]);}catch{return true;}
   });
   const prototypeIndex=prototype.visualObjects.findIndex(o=>o.id===objectId);
   if(!stillCurrent())return false;
   for(let i=1;i<chunks.length;i++){
    const existing=old[i-1];
    const page=existing?copy(existing):v100CloneScene(prototype);
    let target;
    if(existing)target=page.visualObjects.find(o=>o.flowContinuationId===flowId);
    else{
     target=page.visualObjects[prototypeIndex];
     page.title=String(source.title||'صفحه')+' — ادامه '+(i+1);
    }
    if(!target||target.type!=='text')throw Error('کادر متن ادامه وجود ندارد.');
    // Existing automatic continuations are verified above. Match the frame
    // that measured this manuscript; preserve unrelated page artwork.
    for(const k of ['fontFamily','fontSize','fontWeight','fontStyle','styleId','lineHeight','textAlign',
     'direction','verticalAlign','color','colorSource','geTypography','borderWidth','borderColor']){
     if(origin[k]!==undefined)target[k]=copy(origin[k]);else delete target[k];
    }
    target.w=shown.w;target.h=shown.h;
    const container=target.blockId?page.visualObjects.find(x=>x.type==='block'&&x.id===target.blockId):null;
    const size=V.v287MeasurePage(page),bounds=container||{x:0,y:0,w:size.width,h:size.height};
    const {affine}=V.graphicsCore;
    if(target.blockId&&!container||affine.quad(affine.matrix(target,target.w,target.h),target.w,target.h)
     .some(([x,y])=>x<bounds.x-.01||y<bounds.y-.01||x>bounds.x+bounds.w+.01||y>bounds.y+bounds.h+.01))
     throw Error('اندازهٔ تازه در کادر قدیمی صفحهٔ ادامه جا نمی‌شود. نسخهٔ موجود حفظ شد.');
    target.text=chunks[i];
    if(useRuns)target.geTextRuns=rich.sliceRuns(runs,offset,offset+chunks[i].length,full);
    else delete target.geTextRuns;
    offset+=chunks[i].length;
    delete target.geFlowRuns;delete target.geFlowStyleMetrics;delete target.flowFullText;delete target.flowId;
    target.flowContinuationId=flowId;
    page.flowGenerated={flowId,sourcePageId:source.id,sourceObjectId:objectId,index:i,contentPolicy:'isolated-v1'};
    page.flowFingerprint=await signature(page);
    continuation.push(page);
   }
   if(!stillCurrent())return false;
  }catch(error){alert('ساخت صفحه ادامه متوقف شد: '+String(error?.message||error));return false;}
  const rest=before.filter(p=>p.id!==source.id&&!sameFlow(p));
  const sourceAt=before.findIndex(p=>p.id===source.id);
  if(sourceAt<0)return false;
  const at=before.slice(0,sourceAt).filter(p=>!sameFlow(p)).length;
  const next=[...rest.slice(0,at),master,...continuation,...rest.slice(at)];
   if(!await V.gePageTxn(c,before,next,'تقسیم متن و صفحات ادامه'))return false;
   return v329AfterCommit(owner,()=>{
    if(owner.activePortfolioId!==portfolio.id||owner.portfolios?.find(p=>p.id===portfolio.id)!==portfolio||portfolio.pages!==next||owner.pages!==next)
     throw Error('دامنهٔ صفحات ثبت‌شده تغییر کرده است.');
    render();
   });
 }
 const resumeConfirmPending=new Set();
 async function schedule(c,objectId,options={}){
  // Geometry/layout edits never start pagination. Only the explicit flow action does.
  if(options.resume!==true)return false;
  if(!c||!objectId||c.type!=='page'||c.portfolioId==='@template')return false;
  const context={type:c.type,id:c.id,portfolioId:c.portfolioId||state.activePortfolioId};
  const key=contextKey(context,objectId);
  if(resumeConfirmPending.has(key))return false;
  const req=capture(context,objectId);
  if(typeof options.guard==='function')req.guard=options.guard;
  if(req.portfolio?.id!==state.activePortfolioId||!unlocked(req.page,req.object)||
     Object.hasOwn(req.object,'flowContinuationId')||V.saveBlocked||V.saveError)return false;
  if(needsResume(context,objectId)){
   const fa='متن کامل مبدأ باقی است ولی ادامهٔ متصل ندارد. بازآرایی تازه ممکن است محتوای صفحات مستقل موجود را تکرار کند. هیچ صفحهٔ مستقلی حذف نمی‌شود. تقسیم تازه انجام شود؟';
   const en='Source retains full text without linked continuations. Reflow may duplicate existing independent content. No independent page will be deleted. Split again?';
   const editorContext=typeof req.guard==='function'?null:V.mediaContext?.capture?.();
   resumeConfirmPending.add(key);
   try{
    const accepted=V.ui?.confirmAsync
      ? await V.ui.confirmAsync(fa,{intent:'normal',localizedMessage:{en,fa}})
      : confirm(fa);
    if(!accepted)return false;
    const live=capture(context,objectId);
    if(live.owner!==req.owner||live.portfolio!==req.portfolio||live.page!==req.page||
       live.stamp!==req.stamp||live.portfolio?.id!==state.activePortfolioId||
       !unlocked(live.page,live.object)||Object.hasOwn(live.object,'flowContinuationId')||
       V.saveBlocked||V.saveError||(req.guard&&!req.guard())||
       (editorContext&&!V.mediaContext?.matches?.(editorContext))||!needsResume(context,objectId))return false;
    req.resume=true;
   }finally{resumeConfirmPending.delete(key);}
  }
  requests.set(key,req);
  chain=chain.catch(()=>false).then(()=>reflow(context,objectId,req)).finally(()=>{
   if(requests.get(key)===req)requests.delete(key);
  });
  return chain;
 }
 function schedulePage(c){
  const page=state.portfolios?.find(p=>p.id===c?.portfolioId)?.pages.find(p=>p.id===c?.id);
  if(!page||c.type!=='page'||page.flowGenerated)return Promise.resolve(false);
  const ids=(page.visualObjects||[]).filter(o=>o.type==='text'&&!o.flowContinuationId).map(o=>o.id);
  let pending=Promise.resolve(true);
  ids.forEach(key=>{pending=schedule(c,key);});
  return pending;
 }
 V.textFlow={split,reflow:schedule,schedule,schedulePage,idle:()=>chain,signature,isClean,hasContinuations,detach,detachedPages,hasRecovery,recoverPage,needsResume,relationProblems,canRewriteContinuation};
})();
