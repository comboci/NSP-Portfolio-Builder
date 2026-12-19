
(function installGraphicsDiagnostics(){
 'use strict';
 const V=window.V13,core=V.graphicsCore.diagnostics,route='graphics-diagnostics';
 const labels={error:'خطا',warning:'هشدار',info:'اطلاع',geometry:'هندسه',text:'متن و فونت',images:'تصویر',components:'کامپوننت',structure:'ساختار صفحه'};
 const fixes={geometry:'مختصات، مقیاس، ناحیه یا محدودهٔ چاپ را بررسی کنید.',text:'کادر، سبک و فونت همین متن را بررسی کنید.',images:'فایل تصویر، ماسک، برش و کیفیت تصویر را بررسی کنید.',components:'تعریف، وابستگی‌ها یا دادهٔ متصل همین نمونه را بررسی کنید.',structure:'ساختار صفحه، اتصال یا نسخه را بررسی کنید.'};
 let active=null,generation=0;
 const menu=menuGroups.find(g=>g[0]==='عملیات');
 if(menu&&!menu[1].some(item=>item[0]===route))menu[1].push([route,'عیب‌یابی گرافیک']);
 const currentPortfolio=()=>state.portfolios?.find(p=>p.id===state.activePortfolioId);
 const selectOptions=values=>'<option value="">همه</option>'+values.map(k=>'<option value="'+k+'">'+labels[k]+'</option>').join('');
 function view(){
  const pf=currentPortfolio(),pages=pf?.pages||[],disabled=pages.length?'':'disabled';
  const projectName=state.activeWorkspaceName||state.title||'پروژه';
  const scopeName=(kind,id,name,marker)=>'<span data-ge09-scope-name'+pbDefaultNameAttr(kind,id,name,marker)+'>'+esc(name)+'</span>';
  return '<section class="panel ge09-center no-print" data-ge09-center><h2>مرکز عیب‌یابی گرافیک</h2>'+
   '<p><span data-ge09-caption="scope">دامنه: </span>'+scopeName('project',state.activeWorkspaceId,projectName,state.pbDefaultName)+' / '+
   (pf?.name?scopeName('portfolio',pf.id,pf.name,pf.pbDefaultName):'<span data-ge09-caption="no-portfolio">بدون پورتفولیو</span>')+
   ' <span data-ge09-caption="readonly">· این بررسی طرح و فایل پروژه را تغییر نمی‌دهد.</span></p>'+
   '<div class="toolbar"><label>صفحه <select aria-label="صفحه" data-ge09-scan-page '+disabled+'><option value="">همه (تا ۵۰۰ صفحه)</option>'+
   pages.slice(0,500).map((p,i)=>{
    const prefix=(i+1)+' · ',title=p.title||'صفحه',english=pbEnglishDefaultName('page',p.id,p.title,p.pbDefaultName);
    return '<option value="'+esc(p.id)+'"'+(english?' data-ge09-page-option-en="'+esc(prefix+english)+'"':'')+'>'+esc(prefix+title)+'</option>';
   }).join('')+'</select></label>'+
   '<button type="button" class="btn primary" data-ge09-action="scan" '+disabled+'>بررسی</button>'+
   '<button type="button" class="btn" data-ge09-action="cancel" disabled>لغو</button>'+
   '<button type="button" class="btn" data-ge09-action="export" disabled>خروجی گزارش JSON</button></div>'+
   '<p data-ge09-status role="status">'+(pages.length?'بررسی هنوز آغاز نشده است.':'ابتدا پورتفولیویی با صفحه باز کنید.')+'</p>'+
   '<div class="toolbar"><label>شدت <select aria-label="شدت" data-ge09-filter="severity">'+selectOptions(core.severities)+'</select></label>'+
   '<label>دسته <select aria-label="دسته" data-ge09-filter="category">'+selectOptions(core.categories)+'</select></label>'+
   '<label>جست‌وجو <input type="search" data-ge09-filter="search" maxlength="160"></label></div>'+
   '<div data-ge09-results></div></section>';
 }
 function isCurrent(job){
  return active===job&&job.generation===generation&&tab===route&&job.host.isConnected&&
   job.owner===state&&job.projectId===state.activeWorkspaceId&&job.portfolio===currentPortfolio()&&
   job.pages===job.portfolio.pages&&job.revision===V.workspaceRevision;
 }
 const summary=(host,text,phase,counts=[])=>{const status=host.querySelector('[data-ge09-status]');if(status){status.dataset.ge09Summary=phase;status.dataset.ge09Counts=counts.join(',');status.textContent=text;}};
 const setRunning=(host,on)=>{
  host.querySelector('[data-ge09-action="scan"]').disabled=on||!currentPortfolio()?.pages?.length;
  host.querySelector('[data-ge09-action="cancel"]').disabled=!on;
  host.querySelector('[data-ge09-action="export"]').disabled=on||!active?.report||!isCurrent(active);
 };
 function exportReport(job){
  if(!job||!isCurrent(job)||!job.report||!job.reportMeta){
   alert('گزارش معتبر نیست؛ ابتدا دوباره بررسی کنید.');return;
  }
  const payload={
   kind:'NSP-Graphics-Diagnostics',schemaVersion:1,appVersion:V.appVersion,
   exportedAt:new Date().toISOString(),
   workspace:{id:job.projectId,name:state.activeWorkspaceName||state.title||''},
   portfolio:{id:job.portfolio.id,name:job.portfolio.name||''},
   scope:job.reportMeta,
   summary:core.summarize(job.report.issues),
   reportMeta:{totalInput:job.report.totalInput,invalid:job.report.invalid,duplicates:job.report.duplicates,truncated:job.report.truncated},
   issues:job.report.issues
  };
  let url,a;
  try{
   const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
   url=URL.createObjectURL(blob);
   a=document.createElement('a');a.href=url;
   a.download='NSP_Graphics_Diagnostics_'+payload.exportedAt.replace(/[:.]/g,'-')+'.json';
   document.body.appendChild(a);a.click();
  }catch(error){alert('خروجی گزارش انجام نشد: '+String(error?.message||error));}
  finally{if(a)a.remove();if(url)setTimeout(()=>URL.revokeObjectURL(url),3000);}
 }
 function rows(job){
  if(!isCurrent(job)||!job.report)return;
  const query=Object.fromEntries(Array.from(job.host.querySelectorAll('[data-ge09-filter]'),el=>[el.dataset.ge09Filter,el.value]));
  const list=core.filter(job.report.issues,query),out=job.host.querySelector('[data-ge09-results]');out.replaceChildren();
  const title=document.createElement('p');title.textContent=list.length+' نتیجهٔ مطابق · '+job.report.issues.length+' کل نتیجه';title.dataset.ge09ResultCounts=[list.length,job.report.issues.length].join(',');out.append(title);
  if(!list.length)return;
  const maxPage=Math.max(0,Math.ceil(list.length/50)-1);job.listPage=Math.max(0,Math.min(maxPage,job.listPage));
  const nav=document.createElement('div');nav.className='toolbar';
  const control=(text,change,disabled)=>{
   const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=text;b.disabled=disabled;
   b.onclick=()=>{job.listPage+=change;rows(job);};return b;
  };
  nav.append(control('قبلی',-1,job.listPage===0),document.createTextNode((job.listPage+1)+' / '+(maxPage+1)),control('بعدی',1,job.listPage===maxPage));out.append(nav);
  const table=document.createElement('table');table.className='ge09-table';
  const body=document.createElement('tbody');table.append(body);
  for(const issue of list.slice(job.listPage*50,job.listPage*50+50)){
   const tr=document.createElement('tr');tr.dataset.ge09Severity=issue.severity;
   for(const [code,value] of [[issue.severity,labels[issue.severity]],[issue.category,labels[issue.category]],['page',issue.pageNumber?'صفحه '+issue.pageNumber:'—']]){
    const td=document.createElement('td');td.dataset.ge09Label=code;
    if(code==='page'&&issue.pageNumber)td.dataset.ge09Page=String(issue.pageNumber);
    td.textContent=value;tr.append(td);
   }
   const detail=document.createElement('td'),msg=document.createElement('div'),tip=document.createElement('small');
   msg.dataset.ge09Issue=issue.type;tip.dataset.ge09Tip=issue.category;msg.textContent=issue.message;tip.textContent=fixes[issue.category];detail.append(msg,tip);tr.append(detail);
   const action=document.createElement('td');
   if(issue.pageId){
    const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=issue.objectId||issue.objectToken?'رفتن به عنصر':'بازکردن صفحه';
    b.onclick=()=>jump(job,issue);action.append(b);
   }
   tr.append(action);body.append(tr);
  }
  out.append(table);
 }
 function jump(job,issue){
  if(!isCurrent(job)||!job.pages.some(p=>String(p.id)===issue.pageId)){
   alert('گزارش متعلق به نمای قبلی است. ابتدا دوباره بررسی کنید.');return;
  }
  V.pageEditScope='project';
  if(!visualOpenPage(issue.pageId))return;
  if((issue.objectToken||issue.objectId)&&!V.editor.focusPreflightObject?.(issue.pageId,issue.objectToken,issue.objectId)){
   alert('صفحه باز شد؛ عنصر دیگر در صحنهٔ فعلی پیدا نشد.');
  }
 }
 function sourceIssues(page,index,cache,scope){
  const document=V.resolvePage(page,{nspScope:scope}),scene=document.objects||[],out=[],defs=state.customComponents||[];
  const push=(severity,type,o,message)=>out.push({severity,type,index,pageId:String(page.id),objectId:String(o?.id||''),
   objectToken:o?V.graphicsCore.scene.key(o):'',message});
  for(const item of V.textFlow?.relationProblems?.(page,scope)||[])
   push(item.severity,item.type,null,item.message);
  if(page.flowGenerated&&!/^v2:[0-9a-f]{64}$/.test(page.flowFingerprint||''))
   push('warning','continuationEvidence',null,'امضای کامل این صفحهٔ ادامه مشخص نیست؛ قبل از بازآرایی نسخهٔ موجود را حفظ کنید.');
  const blocks=new Map(scene.filter(o=>o.type==='block'&&o.ownerId===page.id).map(o=>[o.id,o]));
  const styles=new Set((state.styleLibrary||[]).map(s=>s.id));
  for(const o of scene){
   if(o.ownerId!==page.id||o.origin!=='page')continue;
   if(o.blockId&&!blocks.has(o.blockId))push('warning','regionParent',o,'والد Region این عنصر پیدا نشد.');
   else if(o.blockId){
    const seen=new Set([o.id]);let parent=o.blockId;
    while(parent){
     if(seen.has(parent)){push('error','regionCycle',o,'چرخه در رابطهٔ Region؛ دادهٔ قدیمی خودکار تغییر نمی‌کند.');break;}
     seen.add(parent);const b=blocks.get(parent);
     if(!b){push('warning','regionAncestor',o,'یکی از اجداد Region موجود نیست.');break;}
     parent=b.blockId;
    }
   }
   if(o.type==='text'&&o.flowFullText!=null&&
      !(scope?.pages||[]).some(p=>p.flowGenerated?.sourcePageId===page.id&&p.flowGenerated.sourceObjectId===o.id))
    push('warning','textFlowDetachedManuscript',o,'متن کامل مبدأ ادامهٔ متصل ندارد؛ برای جلوگیری از تکرار، بازآرایی صریح از طراح لازم است.');
   if(vGeFlowStyleStale(o))
     push('warning','textFlowStyleChanged',o,'معیارهای فعلی استایل و آخرین تقسیم متن یکسان نیست یا نسخهٔ قبلی آن‌ها را ثبت نکرده است. بازآرایی را از مبدأ انجام دهید.');
   if(o.styleId&&!styles.has(o.styleId))push('warning','textMissingStyle',o,'استایل مشترک پیدا نشد؛ ظاهر مستقل ممکن است نمایش داده شود.');
   if(o.type==='custom'){
    if(o.geCommonPin){
     // Match the instance-local renderer closure, not a cache keyed by a live ID.
     try{
      const {def,definitions}=vGeCommonScene(o);
      if(!def||V.componentDependencies.graph(definitions,[def.id]).size!==definitions.length)
       throw Error('مجموعهٔ بستهٔ نسخهٔ سنجاق‌شده کامل نیست.');
      if(o.geCommonPin.ownerId===undefined&&o.geCommonPin.root!==o.componentId)
       push('warning','componentLegacyPinIdentity',o,'هویت تاریخی Pin قدیمی ثبت نشده است؛ اختلاف شناسه می‌تواند ناشی از Import باشد. نسخه خودکار بازسازی نمی‌شود.');
     }catch(error){push('error','componentDependency',o,String(error.message||error));}
    }else{
     if(!cache.has(o.componentId)){
      try{V.componentDependencies.graph(defs,[o.componentId]);cache.set(o.componentId,'');}
      catch(error){cache.set(o.componentId,String(error.message||error));}
     }
     if(cache.get(o.componentId))push('error','componentDependency',o,cache.get(o.componentId));
    }
   }else if(o.type==='nspComponent'){
    const definition=V.nsp?.definitionEditor?.lookup?.(o.nspDefinitionId);
    if(o.geHotelLink==='live'){
     const effective=V.nsp?.definitionEditor?.liveInstance?.(o);
     if(effective?.issue)push('warning','componentLiveFallback',o,effective.issue);
    }else if(!definition)push('warning','componentMissingDefinition',o,'نسخهٔ سنجاق‌شده باقی است، اما تعریف جاری برای مقایسه/ارتقا پیدا نشد.');
    else if(definition.nspStatus==='published'&&Number(definition.nspVersion)>Number(o.nspVersion))
      push('info','componentVersion',o,'نسخهٔ منتشرشدهٔ جدیدتر موجود است؛ این نمونه خودکار ارتقا نیافته است.');
   }
  }
  for(const block of blocks.values()){
   if(!block.geAutoLayout)continue;
   try{
    const children=scene.filter(o=>o.origin==='page'&&o.ownerId===page.id&&o.blockId===block.id&&(block.geAutoLayout.includeRegions||o.type!=='block'));
    const plan=V.geLayout.validate(document,block,children,block.geAutoLayout,{page,scope});
    if(plan.overflow.size||plan.blocked.length)push('warning','regionBoundsAutoLayout',block,
     'طرح Auto Layout در صورت اعمال دوباره '+plan.overflow.size+' عضو سرریز و '+plan.blocked.length+' عضو غیرقابل حرکت دارد.');
   }catch(error){push('warning','regionBoundsAutoLayout',block,String(error.message||error));}
  }
  return out;
 }
 async function scan(host){
  const portfolio=currentPortfolio(),pages=portfolio?.pages;
  if(!pages?.length)return;
  const selected=host.querySelector('[data-ge09-scan-page]').value;
  const work=pages.map((page,index)=>({page,index})).filter(x=>!selected||x.page.id===selected).slice(0,500);
  if(!work.length)return;
  const job={generation:++generation,host,owner:state,portfolio,pages,projectId:state.activeWorkspaceId,revision:V.workspaceRevision,listPage:0,report:null};
  active=job;host.querySelector('[data-ge09-results]').replaceChildren();setRunning(host,true);
  const report=[],cache=new Map();let scanned=0,incomplete=0,omitted=0;
  try{
   for(const {page,index} of work){
    if(!isCurrent(job))return;
    summary(host,'در حال بررسی صفحه '+(index+1)+'؛ '+scanned+' از '+work.length,'scanning',[index+1,scanned,work.length]);
    const snap=v13Copy(page);
    try{
     const checks=await V.graphicsDiagnostics.scanPage(snap,index,()=>isCurrent(job),job.portfolio);
     if(!isCurrent(job))return;
     if(checks.incomplete)incomplete++;
     for(const issue of [...checks.issues,...sourceIssues(snap,index,cache,job.portfolio)]){
      if(report.length<core.MAX_ISSUES)report.push(issue);else omitted++;
     }
    }catch(error){
     if(!isCurrent(job))return;
     incomplete++;
     const issue={severity:'warning',type:'diagnosticIncomplete',pageId:String(page.id),index,message:'بررسی کامل نشد: '+String(error.message||error).slice(0,500)};
     if(report.length<core.MAX_ISSUES)report.push(issue);else omitted++;
    }
    scanned++;
    await new Promise(resolve=>setTimeout(resolve,0));
   }
   if(!isCurrent(job))return;
   job.report=core.report(report);
   const total=core.summarize(job.report.issues),skip=selected?0:Math.max(0,pages.length-work.length);
   job.reportMeta={scannedAt:new Date().toISOString(),selectedPageId:selected||null,portfolioPageCount:pages.length,
    scannedPageCount:scanned,incompletePageCount:incomplete,unscannedPageCount:Math.max(0,pages.length-scanned),
    omittedIssueCount:omitted,completeWithinScope:!(incomplete||skip||omitted||job.report.invalid||job.report.truncated),
    pages:work.map(({page,index})=>({pageId:String(page.id),pageNumber:index+1,title:page.title||''}))};
   summary(host,'بررسی '+scanned+' صفحه: '+total.error+' خطا، '+total.warning+' هشدار، '+total.info+' اطلاع.'+
    (incomplete||skip||omitted||job.report.invalid?' بررسی کامل نیست: '+incomplete+' صفحه با محدودیت، '+skip+' صفحه بررسی‌نشده، '+(omitted+job.report.invalid)+' نتیجه خارج از گزارش.':
     ' این گزارش جایگزین بررسی PDF خروجی نیست.'),'complete',[scanned,total.error,total.warning,total.info,incomplete,skip,omitted+job.report.invalid]);
   rows(job);
  }finally{
   if(active===job&&host.isConnected)setRunning(host,false);
  }
 }
 document.addEventListener('click',event=>{
  const b=event.target.closest?.('[data-ge09-action]'),host=b?.closest('[data-ge09-center]');
  if(!host||b.disabled)return;
  event.preventDefault();event.stopPropagation();
  if(b.dataset.ge09Action==='scan')void scan(host);
  else if(b.dataset.ge09Action==='export'){
   if(active?.host===host)exportReport(active);
   else alert('گزارش معتبر نیست؛ ابتدا دوباره بررسی کنید.');
  }
  else if(b.dataset.ge09Action==='cancel'){
   generation++;active=null;setRunning(host,false);summary(host,'بررسی لغو شد؛ هیچ تغییر یا نتیجهٔ ناقصی اعمال نشده است.','cancelled');
  }
 },true);
 document.addEventListener('input',event=>{
  if(!active||!event.target.matches?.('[data-ge09-filter]'))return;
  active.listPage=0;rows(active);
 },true);
 const prior=render;render=function(){
  const result=prior.apply(this,arguments);
  if(tab===route){
   const app=document.getElementById('app'),pane=app?.querySelector('[data-ge09-center]');
   if(pane&&active?.host===pane)return result;
   app.innerHTML=view();
  }
  return result;
 };
})();
