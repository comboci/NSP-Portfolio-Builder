
(function(){
 'use strict';
 const V=window.V13;
 const safeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function options(){
  const obj=state.printOptions&&typeof state.printOptions==='object'?state.printOptions:{};
  return {...V.graphicsCore.printPolicy.normalize(obj),qualityDpi:[150,200,300].includes(obj.qualityDpi)?obj.qualityDpi:200};
 }
 function optionToken(){return JSON.stringify(options());}
 const findPrintPortfolio=id=>(state.portfolios||[]).find(p=>p.id===id)||null;
 const printStoreReady=()=>!V.persistencePending&&!V.saveError&&!V.saveBlocked;
 const noPrintPortfolio=Object.freeze({});
 // A revision proves persisted data, not a local in-place edit or template
 // draft. Capture the precise page content as well, without copying assets.
 const pageStamp=pages=>JSON.stringify(pages);
 const printContext=(scope=findPrintPortfolio(state.activePortfolioId))=>{
  const draft=scope?null:V.editor?.printRecord?.()||null;
  return {owner:state,workspaceId:state.activeWorkspaceId,activePortfolioId:state.activePortfolioId,
   scope,scopeId:scope?.id??null,sourcePages:scope?.pages??null,draft,
   sourceStamp:pageStamp(scope?.pages??(draft?[draft]:[])),revision:V.workspaceRevision,options:optionToken()};
 };
 const contextCurrent=ctx=>!!ctx&&printStoreReady()&&ctx.owner===state&&ctx.workspaceId===state.activeWorkspaceId&&
  ctx.activePortfolioId===state.activePortfolioId&&ctx.revision===V.workspaceRevision&&ctx.options===optionToken()&&
  (ctx.scope?(findPrintPortfolio(ctx.scopeId)===ctx.scope&&ctx.scope.pages===ctx.sourcePages&&pageStamp(ctx.scope.pages)===ctx.sourceStamp):
   (!ctx.draft||V.editor?.printRecord?.()===ctx.draft&&pageStamp([ctx.draft])===ctx.sourceStamp));
 function assertPrintPages(root,pages){
  const articles=[...root.querySelectorAll('.v13-document[data-v13-page-id]')];
  if(!Array.isArray(pages)||!pages.length||articles.length!==pages.length||
     new Set(pages.map(p=>String(p.id))).size!==pages.length)
   throw Error('تعداد یا شناسهٔ صفحات خروجی با نسخهٔ ثابت مطابقت ندارد.');
  pages.forEach((page,i)=>{
   const article=articles[i];
   if(article.dataset.v13PageId!==String(page.id)||!article.querySelector(':scope > .v13-page-surface'))
    throw Error('ترتیب یا ساختار صفحات خروجی با نسخهٔ ثابت مطابقت ندارد.');
  });
  return articles;
 }
 const renderScopedPrintPage=(page,index,ctx)=>V.renderDocument(page,index,{nspScope:ctx.scope||noPrintPortfolio});
 V.capturePrintContext=printContext;V.printContextCurrent=contextCurrent;V.renderScopedPrintPage=renderScopedPrintPage;
 // The Projects command may print a nonactive portfolio. Keep that exact
 // route-owned scope (not a persisted selection) for preview and repeat print.
 let routeTarget=null;
 const routeTargetCurrent=target=>!!target&&target.owner===state&&target.workspaceId===state.activeWorkspaceId&&
  target.activePortfolioId===state.activePortfolioId&&findPrintPortfolio(target.scope.id)===target.scope;
 V.beginPrintRoute=scope=>{
  if(!scope||findPrintPortfolio(scope.id)!==scope)return null;
  const target={owner:state,workspaceId:state.activeWorkspaceId,activePortfolioId:state.activePortfolioId,scope,preparing:true,previous:routeTarget};
  routeTarget=target;return target;
 };
 V.endPrintRoute=(target,entered)=>{
  if(routeTarget!==target)return false;
  if(!entered||tab!=='preview'||!routeTargetCurrent(target)){
   routeTarget=tab==='preview'&&routeTargetCurrent(target.previous)?target.previous:null;return false;
  }
  target.preparing=false;target.previous=null;return true;
 };
 V.captureRoutePrintContext=()=>{
  if(tab!=='preview')return null;
  if(routeTarget&&!routeTargetCurrent(routeTarget))return null;
  const scope=routeTarget?.scope||findPrintPortfolio(state.activePortfolioId);
  return scope?printContext(scope):null;
 };
 const renderBeforePrintRoute=render;
 render=function(){
  if(tab!=='preview'&&routeTarget&&!routeTarget.preparing)routeTarget=null;
  return renderBeforePrintRoute.apply(this,arguments);
 };
 V.printBinderGuide=(size,width,height)=>{
  const {binder}=V.graphicsCore.printPolicy.plan(size,options());
  if(!binder)return '';
  const scale=V.graphicsCore.printSampling.paperScale(size,width,height)*25.4/96;
  const x=binder.x/scale,y=binder.y/scale,w=Math.min(width-x,binder.w/scale),h=Math.min(height-y,binder.h/scale);
  if(!(scale>0&&w>0&&h>0))return '';
  return '<span class="ge10-binder-guide" aria-hidden="true" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px"></span>';
 };
 function solidBackground(value){
  const color=String(value||'').trim().toLowerCase();
  return /^(#[\da-f]{3}|#[\da-f]{6})$/.test(color)?color:null;
 }
 function physicalPlan(doc,settings){
  const size=V.pageSize(doc.style||{}),scale=V.graphicsCore.printSampling.paperScale(size,doc.width,doc.height)*25.4/96;
  return {size,scale,plan:V.graphicsCore.printPolicy.plan(size,settings),color:solidBackground(doc.style?.background)};
 }
 function configureOutput(root,pages,settings,context){
  const articles=assertPrintPages(root,pages),rules=new Map();
  pages.forEach((page,i)=>{
   const article=articles[i],surface=article.querySelector(':scope > .v13-page-surface');
   if(article.dataset.v13PageId!==String(page.id)||!surface)throw Error('شناسهٔ صفحهٔ نسخهٔ ثابت با خروجی هم‌خوان نیست.');
   const {plan,color,size}=physicalPlan(V.resolvePage(page,{nspScope:context.scope||noPrintPortfolio}),settings);
   if(article.style.getPropertyValue('--v13-paper-width').trim()!==size.widthMm+'mm'||
    article.style.getPropertyValue('--v13-paper-height').trim()!==size.heightMm+'mm')throw Error('ابعاد کاغذ نسخهٔ ثابت با طرح فعلی هم‌خوان نیست.');
   if(!settings.bleedEnabled)return;
   if(!color||!plan.settings.bleedMm)throw Error('برای اضافه‌برش فقط پس‌زمینهٔ تخت و مقدار مثبت پذیرفته می‌شود.');
   const probe=document.createElement('span');probe.style.backgroundColor=color;
   // A color-only background shorthand can expose "initial" in inline CSSOM.
   // Validate the actual surface so non-flat CSS backgrounds still fail closed.
   const background=getComputedStyle(surface);
   if(probe.style.backgroundColor!==background.backgroundColor||background.backgroundImage!=='none')throw Error('پس‌زمینهٔ نسخهٔ ثابت با طرح چاپ فعلی هم‌خوان نیست.');
   const {sheet}=plan,b=plan.settings.bleedMm;
   const name=('nsp-bleed-'+sheet.w+'-'+sheet.h).replaceAll('.','_');
   rules.set(name,'@page '+name+'{size:'+sheet.w+'mm '+sheet.h+'mm;margin:0}');
   article.style.setProperty('page',name,'important');
   article.style.setProperty('--ge10-sheet-width',sheet.w+'mm');article.style.setProperty('--ge10-sheet-height',sheet.h+'mm');
   article.style.setProperty('--ge10-bleed',b+'mm');article.style.setProperty('--ge10-bleed-background',color);
   article.dataset.ge10Bleed='true';
  });
  if(rules.size){const style=document.createElement('style');style.media='print';style.textContent=Array.from(rules.values()).join('\n');root.prepend(style);}
 }
 async function setPrintOptions(name,value){
  if(V.printPending||V.printCheckPending||!v329CanMutate()){v329Refresh();return false;}
  const owner=state,before=owner.printOptions;
  const next={...(state.printOptions||{}),...options()};
  if(name==='paper'){if(!['A3','A4','A5'].includes(value))return;next.paper=value;}
  if(name==='safeMarginMm'){value=Number(value);if(!Number.isFinite(value))return;next.safeMarginMm=Math.max(0,Math.min(30,value));}
  if(name==='qualityDpi'){const dpi=Number(value);if(![150,200,300].includes(dpi))return;next.qualityDpi=dpi;}
  if(name==='bleedEnabled')next.bleedEnabled=value===true;
  if(name==='bleedMm'||name==='binderClearanceMm'){if(!Number.isFinite(Number(value)))return;next[name]=Number(value);}
  if(name==='binderSide'){if(!['none','left','right','top','bottom'].includes(value))return;next.binderSide=value;}
  owner.printOptions={...next,...V.graphicsCore.printPolicy.normalize(next)};
  if(!await v329PersistChange(owner,()=>{if(before===undefined)delete owner.printOptions;else owner.printOptions=before;}))return false;
  return v329AfterCommit(owner,()=>render());
 }
 window.v82SetPrintOption=setPrintOptions;
 const originalSize=V.pageSize;
 V.pageSize=function(style){
  const size=originalSize(style);
  // Explicit page formats override the global paper-size default.
  if(!style?.paperSize&&options().paper!=='A4'){
   const landscape=style&&style.orientation==='landscape';
   const paper=options().paper,d=paper==='A3'?[297,420]:[148,210];
   size.paper=paper;size.widthMm=landscape?d[1]:d[0];size.heightMm=landscape?d[0]:d[1];
  }
  return size;
 };
 function resolvedPages(pages,context){
  return (pages||[]).map((page,index)=>({page,index,doc:V.resolvePage(page,{nspScope:context?context.scope:V.pageOwner(page)})}));
 }
 function getAsset(id){
  if(!id)return null;
  return (state.imageLibrary||[]).concat(state.globalImageLibrary||[]).find(a=>a.id===id)||null;
 }
 function imagePresent(obj){
  if(obj.assetId)return !!getAsset(obj.assetId);
  return /^(https:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i.test(String(obj.src||obj.image||obj.dataUrl||''));
 }
 const {identity:printIdentity,finite:printNum,clamp:printCap,compose:printCompose,
  matrix:printTransform,quad:printQuad,clip:printClip}=V.graphicsCore.affine;
 const v113PrintDpi=V.graphicsCore.printSampling.imageDpi;
 function pageObjectNode(node){
  let current=node?.closest?.('[data-v13-object-id]');
  if(!current)return null;
  for(;;){
   const parent=current.parentElement?.closest('[data-v13-object-id]');
   if(!parent)return current;
   current=parent;
  }
 }
 function diagnosticElement(node){
  const chain=[];
  let cur=node?.closest?.('[data-v13-object-id]'),top=cur;
  while(cur){
   const parent=cur.parentElement?.closest('[data-v13-object-id]'),order=cur.parentElement?
     Array.prototype.indexOf.call(cur.parentElement.children,cur):0;
   chain.unshift(order+':'+String(cur.dataset.v13ObjectToken||cur.dataset.v13ObjectId).slice(0,160));
   top=cur;cur=parent;
  }
  return {top,path:chain.join('/').slice(0,1780)};
 }
 function collectIssues(root,pages=state.pages,{indexOffset=0,settings=options(),context=null}={}){
  const issues=[],seen=new Set();
  const identity=V.graphicsCore.scene.key;
  const push=(severity,type,pageId,index,objectId,message,objectToken='',elementPath='')=>{
   const k=JSON.stringify([severity,type,pageId,objectToken||objectId,elementPath]);
   if(seen.has(k))return;seen.add(k);
   issues.push({severity,type,pageId,index,objectId,objectToken,elementPath,message});
  };
  for(const {page,index:relativeIndex,doc} of resolvedPages(pages,context)){
   const index=relativeIndex+indexOffset;
   const pageId=String(page.id||''),style=doc.style||{},size=V.pageSize(style);
   const width=Number(doc.width)||size.width,height=Number(doc.height)||size.height;
   const {plan,scale,color}=physicalPlan(doc,settings);
   // The renderer is uniformly scaled from the top-left; a fitted letterbox is not the trim edge.
   const trimW=plan.trim.w/scale,trimH=plan.trim.h/scale;
   const safeX=settings.safeMarginMm/scale,safeY=settings.safeMarginMm/scale;
   if(settings.bleedEnabled){
    const coverage=V.graphicsCore.printPolicy.bleedCoverage(plan,color?[plan.sheet]:[]);
    if(!coverage.enabled||!coverage.complete||!color)push('error','unsupportedBleed',pageId,index,'','اضافه‌برش به مقدار مثبت و پس‌زمینهٔ تخت نیاز دارد.');
   }
   const owner=context?(context.scope||noPrintPortfolio):V.nsp?.pageScope?.(page);
   const printVisible=o=>V.graphicsCore.scene.shouldPaint(o,{pageIndex:index+1});
   function visit(o,parent=printIdentity,clips=[],target=o,depth=0,path='',customDefinitions){
    if(!printVisible(o)||depth>8)return;
    const id=String(target.id||''),label=o.name||o.type||o.id||'عنصر',token=identity(target);
    const scenePath=depth?path+':'+String(o.id||''):'';
    const issue=(level,kind,text)=>push(level,kind,pageId,index,id,text,token,scenePath.slice(0,1780));
    const w=Math.max(1,printNum(o.w,120)),h=Math.max(1,printNum(o.h,60));
    const m=printCompose(parent,printTransform(o,w,h));
    const border=o.type==='vectorPath'||o.sourceTextLayout?0:printCap(o.borderWidth,0,30,0);
    const component=['custom','nspComponent'].includes(o.type);
    const lineH=o.type==='line'?printCap(o.strokeWidth,1,50,h):h;
    // Lines render their centered stroke with overflow visible; component and
    // image descendants are clipped by the actual transformed parent frame.
    const box=printQuad(m,w,lineH,0,(h-lineH)/2);
    const frame=w>2*border&&h>2*border?printQuad(m,w-2*border,h-2*border,border,border):null;
    const area=clips.reduce(printClip,box);
    if(!area.length)return;
    if(!component||border>0||(o.background&&o.background!=='transparent')){
     const exceeds=(x0,y0,x1,y1)=>area.some(([x,y])=>x<x0-.2||y<y0-.2||x>x1+.2||y>y1+.2);
     if(exceeds(0,0,Math.min(width,trimW),Math.min(height,trimH)))issue('error','pageBounds','عنصر «'+label+'» پس از تبدیل بیرون از محدودهٔ طرح قابل چاپ است.');
     else if(exceeds(safeX,safeY,trimW-safeX,trimH-safeY))
      issue('warning','safeMargin','عنصر «'+label+'» وارد حاشیهٔ امن '+settings.safeMarginMm+' میلی‌متری شده است.');
     if(plan.binder&&V.graphicsCore.printPolicy.binderIntersection(plan,area.map(([x,y])=>[x*scale,y*scale])).intersects)
      issue('warning','binderClearance','عنصر «'+label+'» در ناحیهٔ پانچ/حلقه داخل خط برش قرار دارد؛ محتوا را از این نوار دور کنید.');
     if(settings.bleedEnabled&&exceeds(.20/scale,.20/scale,trimW-.20/scale,trimH-.20/scale))
      issue('error','artworkAtBleedEdge','عنصر «'+label+'» به خط برش رسیده است. این حالت فقط رنگ تخت صفحه را امتداد می‌دهد؛ برای لبهٔ تصویری از خروجی حرفه‌ای جداگانه استفاده کنید.');
    }
    if(o.type==='nspComponent'){
     if((o.nspOptions?.fields||['systems']).includes('systems')&&(o.nspBase==='hotelText'||o.nspOptions?.systemMode!=='none')){
      const missing=new Set();
      for(const hotel of V.nsp?.records?.(o,owner)||[])
       for(const key of V.nsp.unresolvedSystems?.(hotel,owner)||[])missing.add(key);
      if(missing.size)issue('error','unresolvedHotelSystem','سامانهٔ تعریف‌نشده برای «'+label+'»: '+Array.from(missing).join('، '));
     }
     const draw=V.nsp?.renderScene?.(o,owner)?.draw||[];
     if(frame){
      const inner=printCompose(m,[1,0,0,1,border,border]);
      for(const child of draw)visit(child,inner,clips.concat([frame]),target,depth+1,scenePath);
     }
    }
    if(o.type==='custom'){
     const {def,definitions}=vGeCommonScene(o,customDefinitions);
     if(frame&&def?.width>0&&def.height>0){
      const inner=printCompose(m,[w/def.width,0,0,h/def.height,border,border]);
      for(const child of def.objects||[])visit(child,inner,clips.concat([frame]),target,depth+1,scenePath,definitions);
     }
    }
    if(o.type!=='image'||!frame||!printClip(area,printQuad(printIdentity,width,height)).length)return;
    const image=V.nsp?.resolveImage?.(o,owner)||o;
    if(!(typeof image.tilesJson==='string'&&image.tilesJson.trim())){
     if(!imagePresent(image))issue('error','missingImage','تصویر «'+label+'» در کتابخانهٔ همین پروژه یا کتابخانهٔ عمومی پیدا نشد.');
     // SVG viewBox uses the object width/height; the actual CSS image viewport
     // is the border-box minus its two borders.
     const rW=(w-2*border)/w,rH=(h-2*border)/h;
     const dpi=v113PrintDpi(getAsset(image.assetId),image.imageEdit,w,h,doc,size,image.objectFit,
      printCompose(m,[Math.max(0,rW),0,0,Math.max(0,rH),0,0]));
     if(rW>0&&rH>0&&dpi!==null&&dpi<settings.qualityDpi)
      issue('warning','imageDpi','تصویر «'+label+'» پس از برش/بزرگ‌نمایی حدود '+dpi+' DPI در برابر هدف '+settings.qualityDpi+' دارد.');
     else if(dpi===null&&imagePresent(image))
      issue('warning','unknownImageDpi','اندازهٔ پیکسلی معتبر برای محاسبهٔ DPI تصویر «'+label+'» در دسترس نیست.');
     return;
    }
    let tiles;
    try{tiles=JSON.parse(image.tilesJson);}catch{tiles=null;}
    if(!Array.isArray(tiles?.cells)){
     issue('error','invalidTile','اطلاعات Image Tiles در «'+label+'» معتبر نیست.');return;
    }
    const rows=Math.floor(printCap(tiles.rows,1,12,1)),cols=Math.floor(printCap(tiles.cols,1,12,1)),gap=printCap(tiles.gap,0,60,0);
    const actualW=(w-2*border-(cols-1)*gap)/cols,actualH=(h-2*border-(rows-1)*gap)/rows;
    const cellW=Math.max(1,(w-(cols-1)*gap)/cols),cellH=Math.max(1,(h-(rows-1)*gap)/rows);
    const cellScale=printCompose(m,[actualW/cellW,0,0,actualH/cellH,0,0]);
    for(const cell of tiles.cells.slice(0,rows*cols)){
     const assetId=typeof cell==='string'?cell:cell?.assetId;
     if(assetId&&!getAsset(assetId))issue('error','missingTileImage','یک تصویر Tile در «'+label+'» گم شده است.');
    }
    if(actualW<=0||actualH<=0)return;
    tiles.cells.slice(0,rows*cols).forEach((cell,i)=>{
     const part={...image,assetId:'',...(typeof cell==='string'?{assetId:cell}:cell||{})};
     const x=border+i%cols*(actualW+gap),y=border+Math.floor(i/cols)*(actualH+gap);
     if(!clips.reduce(printClip,printQuad(m,actualW,actualH,x,y)).length)return;
     const dpi=v113PrintDpi(getAsset(part.assetId),part.imageEdit,cellW,cellH,doc,size,part.objectFit,cellScale);
     if(dpi!==null&&dpi<settings.qualityDpi)issue('warning','imageDpiTile'+i,'Tile '+(i+1)+' از «'+label+'» حدود '+dpi+' DPI در برابر هدف '+settings.qualityDpi+' دارد.');
     else if(dpi===null&&part.assetId&&imagePresent(part))issue('warning','unknownImageDpiTile'+i,
      'اندازهٔ پیکسلی معتبر برای محاسبهٔ DPI در Tile '+(i+1)+' از «'+label+'» در دسترس نیست.');
    });
   }
   for(const o of doc.objects||[])visit(o);
   // Source-only discrepancy: resolvePage clamps independent source objects.
   // Do not treat hidden content or a non-printing Region Block as output.
   const visible=new Set((doc.objects||[]).filter(printVisible).map(o=>String(o.id)));
   for(const o of Array.isArray(page.visualObjects)?page.visualObjects:[]){
    if(!visible.has(String(o.id)))continue;
    const x=Number(o.x),y=Number(o.y),w=Number(o.w),h=Number(o.h);
    if([x,y,w,h].every(Number.isFinite)&&(x<0||y<0||x+w>width+.2||y+h>height+.2))
     push('warning','sourceBounds',pageId,index,String(o.id||''),'هندسهٔ ذخیره‌شده خارج از کادر طراحی است و نمایش چاپی آن محدود شده است.',identity({origin:'page',ownerId:pageId,id:o.id}));
   }
  }
  const zone=root||document.querySelector('#app .print-zone');
  if(zone){
   zone.querySelectorAll('.v13-document[data-v13-page-id]').forEach(article=>{
    const pageId=article.dataset.v13PageId,index=Math.max(0,(pages||[]).findIndex(p=>String(p.id)===pageId))+indexOffset;
    if(zone.dataset.printMeasure==='true'&&(!article.clientWidth||!article.clientHeight)){
     push('error','diagnosticIncomplete',pageId,index,'','ابعاد محلی صفحهٔ چاپ قابل سنجش نیست؛ دوباره پیش‌بررسی کنید.');
     return;
    }
    article.querySelectorAll('.v13-object[data-v13-object-id]').forEach(el=>{
     const website=el.querySelector(':scope > [data-nsp-website]');
     if(website){
      const parts=window.NspWebsite.overflow(website);
      if(parts.length){
       const {top,path}=diagnosticElement(el),token=top.dataset.v13ObjectToken||'';
       const names=parts.map(part=>part==='globe'?'نماد کره':'عنوان').join(' و ');
       push('error','websiteOverflow',pageId,index,top.dataset.v13ObjectId,
        'وب‌سایت «'+el.dataset.v13ObjectId+'»: '+names+' از کادر چاپ بیرون است؛ کادر را بزرگ‌تر کنید.',token,path);
      }
     }
     const inner=el.querySelector(':scope > .v13-object-text, :scope > [data-nsp-page-number-text]');
     if(!inner)return;
     const {top,path}=diagnosticElement(el),token=top.dataset.v13ObjectToken||'';
     const issue=(axis)=>push('error','textOverflow'+axis,pageId,index,top.dataset.v13ObjectId,
      'متن عنصر «'+el.dataset.v13ObjectId+'» از '+(axis==='X'?'عرض':'ارتفاع')+' کادر محلی عبور کرده است.',token,path);
     const glyph=inner.querySelector(':scope > svg');
     if(glyph){
      try{
       const ink=glyph.getBBox(),box=glyph.viewBox.baseVal;
       if(!(box.width>0&&box.height>0)||![ink.x,ink.y,ink.width,ink.height].every(Number.isFinite))throw Error('bounds');
       if(ink.width>0&&(ink.x<box.x-.2||ink.x+ink.width>box.x+box.width+.2))issue('X');
       if(ink.height>0&&(ink.y<box.y-.2||ink.y+ink.height>box.y+box.height+.2))issue('Y');
      }catch{
       push('warning','diagnosticIncomplete',pageId,index,top.dataset.v13ObjectId,
         'اندازهٔ محلی حروف برداری قابل تأیید نبود.',token,path);
      }
      return;
     }
     if(!inner.textContent.trim())return;
     // scrollWidth/Height use local layout units and include styled rich runs.
     if(inner.scrollWidth>Math.min(inner.clientWidth,el.clientWidth)+1)issue('X');
     if(inner.scrollHeight>Math.min(inner.clientHeight,el.clientHeight)+1)issue('Y');
    });
    article.querySelectorAll('[data-nsp-layout-issue]').forEach(node=>{
     const {top:parent,path}=diagnosticElement(node);
     push('error','nspLayoutIssue',pageId,Math.max(0,index),parent?.dataset.v13ObjectId||'',node.dataset.nspLayoutIssue,parent?.dataset.v13ObjectToken||'',path);
    });
    article.querySelectorAll('img').forEach(img=>{
     if(img.complete&&img.naturalWidth===0){
      const parent=pageObjectNode(img);
      push('error','brokenImage',pageId,Math.max(0,index),parent?.dataset.v13ObjectId||'','یک تصویر روی صفحه بارگذاری نشده است.',parent?.dataset.v13ObjectToken||'');
     }
    });
   });
  }
  return issues;
 }
 function renderReport(issues,context){
  const host=document.getElementById('v82-preflight-results');
  if(!host)return;
  const errors=issues.filter(i=>i.severity==='error').length,warnings=issues.length-errors;
  host.innerHTML='<strong data-v82-error-count="'+errors+'" data-v82-warning-count="'+warnings+'">پیش‌بررسی چاپ: '+errors+' خطا و '+warnings+' هشدار</strong>'+
   (issues.length?'<ol>'+issues.map(i=>'<li><button type="button" class="v82-issue" data-pb-v82-page-number="'+(i.index+1)+'" data-v82-page="'+safeText(i.pageId)+'" data-v82-object="'+safeText(i.objectId)+'" data-v82-token="'+safeText(i.objectToken||'')+'" data-v82-severity="'+safeText(i.severity)+'" data-v82-issue-kind="'+safeText(i.type)+'" data-v82-issue-message="'+safeText(i.message)+'">'+
   (i.severity==='error'?'خطا':'هشدار')+'، صفحه '+(i.index+1)+' — '+safeText(i.message)+'</button></li>').join('')+'</ol>':
   '<p>خطای قابل‌تشخیصی در این بررسی پیدا نشد. بررسی نتیجه چاپ در نرم‌افزار مقصد همچنان لازم است.</p>');
  host.querySelectorAll('button[data-v82-page]').forEach(button=>{
   button.addEventListener('click',async()=>{
    const pageId=button.dataset.v82Page,objectId=button.dataset.v82Object,token=button.dataset.v82Token;
    if(!contextCurrent(context)||!context.scope||!context.sourcePages.some(p=>String(p.id)===pageId))return;
    if(context.scope.id!==state.activePortfolioId){
     // An explicit diagnostic jump may select the target, but merely printing never does.
     if(!await v77EditPortfolio(context.workspaceId,context.scopeId,pageId)||state!==context.owner||
        state.activeWorkspaceId!==context.workspaceId||state.activePortfolioId!==context.scopeId)return;
    }else{
     if(context.sourcePages!==state.pages)return;
     V.pageEditScope='project';if(!visualOpenPage(pageId))return;
    }
    if((token||objectId)&&!V.editor?.focusPreflightObject?.(pageId,token,objectId))
      alert('صفحه باز شد، اما عنصر گزارش‌شده دیگر در طرح پیدا نشد.');
   });
  });
 }
 async function appendFontIssues(issues,root,pages){
  if(!root?.isConnected)return;
  const indices=new Map(pages.map((p,index)=>[String(p.id),index]));
  for(const {element,requested,status,reason} of await V.textTypography.documentIssues(root)){
   const pageId=element.closest('.v13-document[data-v13-page-id]')?.dataset.v13PageId;
   if(!indices.has(pageId))continue;
   const label=requested||'نامشخص';
   const message=reason==='face-load-failed'?'بارگیری فونت «'+label+'» ناموفق بود؛ پیش‌نمایش ممکن است از فونت جایگزین استفاده کند.':
    status==='fallback'?'فونت «'+label+'» از فونت جایگزین قابل تشخیص نبود؛ احتمال جایگزینی وجود دارد.':
    'آماده‌بودن فونت «'+label+'» تأیید نشد؛ ظاهر و شکست خطوط را در خروجی بررسی کنید.';
   const {top:owner,path}=diagnosticElement(element);
   const type=reason==='face-load-failed'?'fontLoadFailed':status==='fallback'?'fontFallback':'fontUnverified';
   issues.push({severity:'warning',type,pageId,index:indices.get(pageId),
    objectId:owner.dataset.v13ObjectId,objectToken:owner.dataset.v13ObjectToken||'',
    elementPath:(path+'/'+label+'/'+reason).slice(0,1800),message});
  }
 }
 let reportToken=0;
 window.v82RunPreflight=async function(){
  // React reparents the actual print surface outside the legacy #app node.
  // Select only the route-owned document preview within this scoped runtime,
  // never the frozen output snapshot or another mounted preview.
  const token=++reportToken,roots=document.querySelectorAll('[data-pb-print-document-preview]'),
   root=tab==='preview'&&roots.length===1?roots[0]:null;
  const report=document.getElementById('v82-preflight-results');
  if(report)report.textContent='در حال بررسی فونت‌ها و طرح چاپ…';
  const context=V.captureRoutePrintContext(),pages=context?.sourcePages||[];
  if(!root?.isConnected||!contextCurrent(context)){if(report)report.textContent='ابتدا ذخیرهٔ پروژه و پیش‌نمایش را تأیید کنید.';return [];}
  const current=()=>token===reportToken&&report===document.getElementById('v82-preflight-results')&&root.isConnected&&contextCurrent(context);
  try{
   await waitForPrintAssets(root);
   if(!current())return [];
   assertPrintPages(root,pages);
   const issues=collectIssues(root,pages,{context});
   await appendFontIssues(issues,root,pages);
   if(!current())return [];
   renderReport(issues,context);return issues;
  }catch(error){
   if(current()&&report)report.textContent='پیش‌بررسی کامل نشد: '+String(error?.message||error);
   return [];
  }
 };
 const oldPreview=preview;
 preview=function(){
  const config=options();
  const select=(key,values,chosen,caption)=>'<select data-pb-print-option="'+key+'" aria-label="'+caption+'" onchange="window.v82SetPrintOption(\''+key+'\',this.value)">'+
   values.map(([value,title])=>'<option value="'+value+'" '+(value===chosen?'selected':'')+'>'+title+'</option>').join('')+'</select>';
  const number=(key,value,max,caption)=>'<input data-pb-print-option="'+key+'" aria-label="'+caption+'" type="number" min="0" max="'+max+'" step="1" value="'+value+'" onchange="window.v82SetPrintOption(\''+key+'\',this.value)">';
  const setup='<section class="panel no-print v82-preflight"><h3>پیش‌بررسی چاپ حرفه‌ای و PDF مرورگر</h3>'+
   '<div class="toolbar"><label>اندازه کاغذ <select data-pb-print-option="paper" aria-label="اندازه کاغذ" onchange="window.v82SetPrintOption(\'paper\',this.value)">'+
   ['A4','A5','A3'].map(x=>'<option value="'+x+'" '+(config.paper===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
   '<label>حاشیهٔ امن چاپ (میلی‌متر) <input data-pb-print-option="safeMarginMm" aria-label="حاشیهٔ امن چاپ (میلی‌متر)" type="number" min="0" max="30" step="1" value="'+config.safeMarginMm+'" onchange="window.v82SetPrintOption(\'safeMarginMm\',this.value)"></label>'+
   '<label>هدف کیفیت تصویر '+select('qualityDpi',[[150,'150 DPI'],[200,'200 DPI'],[300,'300 DPI']],config.qualityDpi,'هدف کیفیت تصویر')+'</label>'+
   '<label>جهت فیزیکی پانچ (داخل خط برش) '+select('binderSide',[['none','خاموش'],['left','چپ'],['right','راست'],['top','بالا'],['bottom','پایین']],config.binderSide,'جهت فیزیکی پانچ (داخل خط برش)')+'</label>'+
   '<label>فاصلهٔ پانچ (میلی‌متر) '+number('binderClearanceMm',config.binderClearanceMm,50,'فاصلهٔ پانچ (میلی‌متر)')+'</label>'+
   '<label><input data-pb-print-option="bleedEnabled" aria-label="بزرگ‌تر کردن برگه با امتداد رنگ تخت" type="checkbox" '+(config.bleedEnabled?'checked':'')+' onchange="window.v82SetPrintOption(\'bleedEnabled\',this.checked)"> بزرگ‌تر کردن برگه با امتداد رنگ تخت</label>'+
   '<label>اضافه‌برش از هر لبه (میلی‌متر) '+number('bleedMm',config.bleedMm,20,'اضافه‌برش از هر لبه (میلی‌متر)')+'</label>'+
   '<button type="button" class="btn primary" onclick="window.v82RunPreflight()">بررسی خطاهای چاپ</button></div>'+
   '<p class="muted">پانچ فقط هشدار داخل کادر برش است و پس‌زمینه را سفید نمی‌کند. اضافه‌برش اختیاری فقط رنگ تخت را امتداد می‌دهد و اندازهٔ برگه را بزرگ‌تر می‌کند. چاپ روی ۱۰۰٪ و بدون سربرگ/پابرگ؛ خروجی مرورگر PDF/X و TrimBox/BleedBox تأییدشده نیست.</p>'+
   '<div id="v82-preflight-results" role="status"></div></section>';
  return setup+oldPreview();
 };
 const frozenContexts=new WeakMap();
 function createPrintSnapshot(pages,markup,ctx=printContext()){
  if(document.getElementById('v37-print-snapshot'))return null;
  if(!contextCurrent(ctx)||!Array.isArray(pages)||!pages.length||pageStamp(pages)!==ctx.sourceStamp){
   alert('پیش‌نمایش قدیمی یا ذخیره در حال انجام است؛ پیش‌نمایش را دوباره باز کنید.');return null;
  }
  const root=document.createElement('div');
  root.id='v37-print-snapshot';root.className='print-zone pb-imperative';
  root.setAttribute('aria-hidden','true');root.inert=true;
  root.innerHTML=markup??pages.map((page,index)=>renderScopedPrintPage(page,index+1,ctx)).join('');
  try{assertPrintPages(root,pages);}catch(error){alert(String(error.message||error));return null;}
  // Frozen Preview markup is reused for print. Keep fragment references inside
  // the frozen snapshot rather than pointing to hidden preview SVG definitions.
  const printPaintIds=new Map();
  for(const node of root.querySelectorAll('svg defs [id]')){
   if(!/^nsp-vector-paint-/.test(node.id))continue;
   const id=node.id;node.id='v37-print-'+id;printPaintIds.set(id,node.id);
  }
  for(const path of root.querySelectorAll('svg [fill], svg [stroke]')){
   for(const name of ['fill','stroke']){
    const original=path.getAttribute(name),id=original?.match(/^url\(#(nsp-vector-paint-[0-9]+)\)$/)?.[1];
    if(id&&printPaintIds.has(id))path.setAttribute(name,'url(#'+printPaintIds.get(id)+')');
   }
  }
  frozenContexts.set(root,{context:ctx,pagesStamp:pageStamp(pages)});
  document.body.appendChild(root);
  return root;
 }
 V.createPrintSnapshot=createPrintSnapshot;
 async function waitForPrintAssets(root,timeoutMs=4000){
  let timer;
  const controller=new AbortController();
  const assertActive=()=>{
   if(controller.signal.aborted||root.isConnected===false)throw Error('پیش‌نمایش دیگر فعال نیست.');
   if(root.querySelector('[data-print-missing-image]'))throw Error('یک تصویر ثبت‌شده در خروجی پیدا نشد.');
  };
  function waitImage(img){
   img.loading='eager';
   const failure=()=>Error('یک تصویر چاپ بارگیری یا رمزگشایی نشد.');
   const assertReady=()=>{if(controller.signal.aborted||!img.complete||img.naturalWidth<=0)throw failure();};
   if(typeof img.decode==='function')return Promise.resolve().then(()=>img.decode()).then(assertReady,()=>{throw failure();});
   if(img.complete)return Promise.resolve().then(assertReady);
   return new Promise((resolve,reject)=>{
    img.addEventListener('load',()=>{try{assertReady();resolve();}catch(error){reject(error);}},{once:true,signal:controller.signal});
    img.addEventListener('error',()=>reject(failure()),{once:true,signal:controller.signal});
    // Cover completion between the initial check and listener registration.
    if(img.complete){try{assertReady();resolve();}catch(error){reject(error);}}
   });
  }
  const pendingMap=!!root.querySelector('[data-nsp-map-pending]');
  try{
   const work=(async()=>{
    assertActive();
    if(pendingMap)await window.NspResumeMap.hydrate(root);
    assertActive();
    if(root.querySelector('[data-nsp-map-pending]'))throw Error('داده نقشه برای چاپ آماده نیست.');
    // Discover images and font requirements AFTER the map has hydrated.
    const waits=[document.fonts?.ready||Promise.resolve(),...Array.from(root.querySelectorAll('img'),waitImage)];
    root.querySelectorAll('svg image').forEach(node=>{
     const src=node.getAttribute('href')||node.getAttribute('xlink:href');
     if(!src){waits.push(Promise.reject(Error('برای یک تصویر SVG منبعی ثبت نشده است.')));return;}
     const img=new Image();img.src=src;waits.push(waitImage(img));
    });
    await Promise.all(waits);
    assertActive();
    if(root.querySelector('[data-nsp-map-pending]'))throw Error('داده نقشه برای چاپ آماده نیست.');
   })();
   await Promise.race([work,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('آماده‌شدن نقشه، فونت یا تصویر در مهلت چاپ تأیید نشد.')),pendingMap&&timeoutMs===4000?25000:timeoutMs);
   })]);
  }finally{clearTimeout(timer);controller.abort();}
 }
 V.waitForPrintAssets=waitForPrintAssets;
 V.graphicsDiagnostics=Object.freeze({async scanPage(page,index,stillCurrent,scope){
  const template=document.createElement('template');
  template.innerHTML=V.renderDocument(page,index+1,{nspScope:scope});
  let excluded=0;
  const local=url=>/^(?:data:image\/|blob:|#)/i.test(String(url||''));
  for(const node of template.content.querySelectorAll('img[src],svg image')){
   const url=node.getAttribute('src')||node.getAttribute('href')||node.getAttribute('xlink:href');
   if(url&&!local(url)){node.remove();excluded++;}
  }
  const root=document.createElement('div');
  root.className='ge09-measure no-print pb-imperative';root.dataset.ge09Measure='';root.setAttribute('aria-hidden','true');root.inert=true;
  root.append(template.content);document.body.append(root);
  let ready=true;
  try{
   try{await waitForPrintAssets(root,1800);}catch{ready=false;}
   if(!stillCurrent())return {issues:[],incomplete:true};
   const documentBox=root.querySelector('article.v13-document[data-v13-page-id]');
   if(!documentBox?.clientWidth||!documentBox.clientHeight)return {incomplete:true,issues:[{
    severity:'warning',type:'diagnosticIncomplete',index,pageId:String(page.id),
    message:'ابعاد محلی صفحه برای بررسی متن و سرریز در دسترس نبود؛ نتیجهٔ سالم تأیید نشد.'
   }]};
   const issues=collectIssues(root,[page],{indexOffset:index,context:{scope}}),fonts=[];
   await appendFontIssues(fonts,root,[page]);
   if(!stillCurrent())return {issues:[],incomplete:true};
   issues.push(...fonts.map(item=>({...item,index})));
   if(!ready)issues.push({severity:'warning',type:'diagnosticIncomplete',index,pageId:String(page.id),
    message:'آماده‌شدن همهٔ تصویرها یا فونت‌های این صفحه در مهلت محدود تأیید نشد.'});
   if(excluded)issues.push({severity:'warning',type:'imageExternalUnverified',index,pageId:String(page.id),
    message:excluded+' تصویر بیرونی بارگیری نشد؛ بررسی آن به‌صورت جداگانه لازم است.'});
   return {issues,incomplete:!ready||excluded>0||issues.some(i=>['diagnosticIncomplete','fontUnverified','fontLoadFailed'].includes(i.type))};
  }finally{root.remove();}
 }});
 V.inspectPrintPreview=async function(root,pages,ctx,markup){
  const host=root.querySelector('[data-ge10-print-report]');
  if(!host||V.printPending||V.printCheckPending)return;
  delete host.dataset.ge10Errors;delete host.dataset.ge10Warnings;
  if(!contextCurrent(ctx)){host.hidden=false;host.textContent='پیش‌نمایش قدیمی یا ذخیره در حال انجام است؛ پیش‌نمایش را دوباره باز کنید.';return;}
  // The UI may portal painted document nodes out of the legacy dialog.
  // Validate an independent immutable snapshot from the exact same pages and
  // markup as the native print path, not the presentation or its placeholders.
  const measured=createPrintSnapshot(pages,markup,ctx);
  if(!measured)return;
  measured.dataset.printMeasure='true';V.printCheckPending=true;
  try{
  const token=String(++reportToken);host.dataset.job=token;host.hidden=false;
  host.textContent='در حال بررسی خروجی…';
  let readiness='';
  try{await waitForPrintAssets(measured);}catch(error){readiness=String(error?.message||error);}
  if(!contextCurrent(ctx)||!root.isConnected||host.dataset.job!==token)return;
  if(pageStamp(pages)!==ctx.sourceStamp){host.textContent='صفحات پیش‌نمایش تغییر کرده‌اند؛ دوباره باز کنید.';return;}
  let issues=[];
  try{assertPrintPages(measured,pages);issues=collectIssues(measured,pages,{settings:JSON.parse(ctx.options),context:ctx});}
  catch(error){readiness=String(error?.message||error);}
  await appendFontIssues(issues,measured,pages);
  if(!contextCurrent(ctx)||!root.isConnected||host.dataset.job!==token||pageStamp(pages)!==ctx.sourceStamp)return;
  const errorCount=issues.filter(issue=>issue.severity==='error').length+(readiness?1:0);
  const warningCount=issues.length+(readiness?1:0)-errorCount;
  host.dataset.ge10Errors=String(errorCount);host.dataset.ge10Warnings=String(warningCount);
  const rows=(readiness?'<li><span data-ge10-readiness-prefix>خطا: </span>'+safeText(readiness)+'</li>':'')+
   issues.slice(0,80).map(issue=>{
    const severity=issue.severity==='error'?'error':'warning',index=issue.index+1;
    return '<li><span data-ge10-severity="'+severity+'" data-ge10-page="'+index+'">'+safeText((severity==='error'?'خطا':'هشدار')+'، صفحه '+index+': ')+'</span><span data-ge10-issue="'+safeText(issue.type)+'">'+safeText(issue.message)+'</span></li>';
   }).join('');
  host.innerHTML='<strong data-ge10-count>'+errorCount+' خطا، '+warningCount+' هشدار</strong>'+
   (rows?'<ol>'+rows+'</ol>':'')+(issues.length>80?'<p data-ge10-cap>نمایش محدود به ۸۰ مورد؛ گزارش کامل را از مرکز بررسی گرافیک باز کنید.</p>':'')+
   '<p data-ge10-tip>برای انتخاب عنصر و موقعیت آن، مرکز بررسی گرافیک را در همان پورتفولیو باز کنید.</p>';
  }finally{measured.remove();V.printCheckPending=false;}
 };
 const uncheckedNotice=document.createElement('p');
 uncheckedNotice.id='nsp-unchecked-print-notice';
 uncheckedNotice.textContent='برای چاپ یا ذخیره PDF، ابتدا از دکمه چاپ / PDF داخل Portfolio Builder استفاده کنید تا پیش‌بررسی کامل شود.';
 document.body.appendChild(uncheckedNotice);
 const oldPrintAll=printAll;
 printAll=async function(snapshot,pages,{stillCurrent=()=>true}={}){
  if(V.printPending||V.printCheckPending)return false;
  let started=false;
  V.printCheckPending=true;
  const initialOwner=state,initialWorkspace=state.activeWorkspaceId,initialPortfolio=state.activePortfolioId;
  try{
   if(!snapshot&&tab!=='preview'&&(await go('preview')===false||tab!=='preview'))return false;
   if(!stillCurrent()||state!==initialOwner||state.activeWorkspaceId!==initialWorkspace||
      state.activePortfolioId!==initialPortfolio)return false;
   if(!snapshot){
    const context=V.captureRoutePrintContext();
    if(!contextCurrent(context))throw Error('ذخیرهٔ پروژه هنوز تأیید نشده است.');
    const activePages=context.sourcePages||[];
    if(pages!==undefined&&pages!==activePages)
     throw Error('برای چاپ مجموعهٔ دیگری از پیش‌نمایش ثابت همان پورتفولیو استفاده کنید.');
    pages=v13Copy(activePages);
    if(!pages.length){alert('ابتدا یک صفحه به پورتفولیو اضافه کنید.');return false;}
    snapshot=createPrintSnapshot(pages,undefined,context);
   }
   if(!snapshot?.isConnected||!pages?.length)return false;
   const frozenRecord=frozenContexts.get(snapshot),frozen=frozenRecord?.context;
   const exactPages=()=>!!frozenRecord&&pageStamp(pages)===frozenRecord.pagesStamp&&pageStamp(pages)===frozen.sourceStamp;
   if(!contextCurrent(frozen)||!exactPages())throw Error('تنظیمات یا نسخهٔ پروژه تغییر کرده است؛ پیش‌نمایش را دوباره باز کنید.');
   const settings=JSON.parse(frozen.options);
   snapshot.dataset.printMeasure='true';
   // Require every resolved visual asset before reviewing and emitting one frozen copy.
   await waitForPrintAssets(snapshot);
   if(!stillCurrent()||!snapshot.isConnected)return false;
   if(!contextCurrent(frozen)||!exactPages())throw Error('نسخهٔ ثابت پیش‌نمایش دیگر معتبر نیست.');
   assertPrintPages(snapshot,pages);
   const issues=collectIssues(snapshot,pages,{settings,context:frozen});
   await appendFontIssues(issues,snapshot,pages);
   if(!stillCurrent()||!snapshot.isConnected)return false;
   if(!contextCurrent(frozen)||!exactPages())throw Error('نسخهٔ ثابت پیش‌نمایش دیگر معتبر نیست.');
   ++reportToken;
   if(frozen.scope&&frozen.scope.id===state.activePortfolioId)renderReport(issues,frozen);
   const errors=issues.filter(i=>i.severity==='error'),warnings=issues.length-errors.length;
   if(errors.length){
    const first=errors[0];
    if(typeof V.ui?.printHardError==='function')V.ui.printHardError(errors.length,first.type,first.message);
    else alert('چاپ متوقف شد: '+errors.length+' خطا در پیش‌بررسی وجود دارد. '+first.message);
    return false;
   }
   if(warnings&&!confirm(warnings+' هشدار پیش‌بررسی چاپ شناسایی شد. با این وضعیت چاپ ادامه پیدا کند؟'))return false;
   if(!stillCurrent()||!snapshot.isConnected)return false;
   if(!contextCurrent(frozen)||!exactPages())throw Error('نسخهٔ ثابت پیش‌نمایش دیگر معتبر نیست.');
   configureOutput(snapshot,pages,settings,frozen);
   delete snapshot.dataset.printMeasure;
   document.body.classList.add('v37-print-active');
   started=oldPrintAll(snapshot,pages)===true;
   return started;
  }catch(error){
   if(stillCurrent())alert('چاپ متوقف شد؛ خروجی کامل تأیید نشد. '+String(error?.message||error));
   return false;
  }finally{
   V.printCheckPending=false;
   if(!started&&snapshot){
    snapshot.remove();
    if(!V.printPending)document.body.classList.remove('v37-print-active');
   }
  }
 };

})();
