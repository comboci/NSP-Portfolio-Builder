
(function(){
'use strict';
const V=window.V13;
const recoveryText=(fa,en)=>V.ui?.recoveryText?.(fa,en)??fa;
const recoveryPrompt=(message,defaultValue='',localizedMessage)=>V.ui?.promptAsync?V.ui.promptAsync(message,defaultValue,localizedMessage?{localizedMessage}:undefined):prompt(message,defaultValue);
const recoveryConfirm=(message,localizedMessage)=>V.ui?.confirmAsync?V.ui.confirmAsync(message,localizedMessage?{localizedMessage}:undefined):confirm(message);
const transport=window.NspServerStorage.create(KEY);
const storageLabel=V.storageLabel;
let ready=false,db=null,queue=Promise.resolve(),revision=0,completed=0,lastError='',lastPayload='',pending=0,browserRevision=0;
let recoveryCode='',startupReadTransportFailed=false;
// No revision was acknowledged and the pre-load recovery UI cannot write.
V.canRetireFailedStartupRead=()=>startupReadTransportFailed&&!ready&&V.saveBlocked&&pending===0&&!failedWrites.size&&!V.editor?.hasDrafts?.();
// TASK-038: a later successful write must never conceal an earlier failed scope.
const failedWrites=new Map();
const badge=document.createElement('div');badge.className='nsp-storage-status no-print';badge.style.cssText='position:fixed;bottom:4px;left:8px;z-index:99999;background:#fff;padding:4px;border:1px solid #ccd6da;font-size:11px';document.body.appendChild(badge);
const cover=document.createElement('div');
cover.className='nsp-recovery-cover no-print';
cover.setAttribute('role','status');
cover.textContent=recoveryText('در حال بازیابی پروژه…','Recovering the project…');
document.body.appendChild(cover);
// TASK-044 / V136: diagnostics are in-memory and strictly metadata-only.
// Never export project/portfolio identifiers, file paths, user content, image bytes or raw errors.
const storageIncidents=[];
// Prefer transport codes. Only locally thrown, untyped errors may use an
// anchored code prefix; server detail text is never a control channel.
function writeErrorCode(error){
 if(typeof error?.code==='string')return error.code;
 const match=/^(WRITE_UNCERTAIN|WRITE_CONFLICT|JOURNAL_PENDING|JOURNAL_REVISION_UNCERTAIN):/.exec(String(error?.message||error));
 return match?.[1]||'';
}
const recoveryError=error=>['WRITE_UNCERTAIN','WRITE_CONFLICT','JOURNAL_PENDING','JOURNAL_REVISION_UNCERTAIN'].includes(writeErrorCode(error));
function v136ErrorCode(error,operation){
 const raw=String(error?.code||'').toUpperCase();
 const msg=String(error?.message||error||'').toUpperCase();
 if(raw==='BROWSER_DB_BLOCKED'||msg.includes('BROWSER_DB_BLOCKED'))return 'BROWSER_DB_BLOCKED';
 if(raw==='BROWSER_REVISION_INVALID'||msg.includes('BROWSER_REVISION_INVALID'))return 'BROWSER_REVISION_INVALID';
 if(raw==='SERVER_REJECTED')return 'SERVER_REJECTED';
 if(writeErrorCode(error)==='WRITE_CONFLICT')return 'WRITE_CONFLICT';
 if(msg.includes('RECOVERY_READ_ONLY'))return 'MISSING_ASSET_READ_ONLY';
 if(msg.includes('SQLITE_BUSY')||msg.includes('DATABASE IS LOCKED'))return 'DATABASE_BUSY';
 if(msg.includes('DISK I/O')||msg.includes('SQLITE_IOERR'))return 'STORAGE_IO_ERROR';
 if(msg.includes('DATABASE DISK IMAGE IS MALFORMED')||msg.includes('SQLITE_CORRUPT'))return 'DATABASE_CORRUPT';
 if(operation==='startup')return 'BROWSER_STARTUP_FAILED';
 return 'STORAGE_OPERATION_FAILED';
}
function v136RecordIncident(operation,scope,error,outcome){
 const allowedScopes=['startup','page','project','public-image','browser','backup','restore','storage'];
 const safeScope=allowedScopes.includes(scope)?scope:'storage';
 const revisionNumber=browserRevision;
 storageIncidents.push({at:new Date().toISOString(),backend:V.storageBackend,
  operation:['startup','write','retry','backup','restore'].includes(operation)?operation:'write',
  scope:safeScope,revision:Number.isSafeInteger(revisionNumber)?revisionNumber:null,
  code:error?v136ErrorCode(error,operation):'NONE',outcome:outcome==='succeeded'?'succeeded':'failed',
  sourceVersion:'V136'});
 if(storageIncidents.length>40)storageIncidents.shift();
}
function v136DownloadObject(value,name){
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=name;
 document.body.appendChild(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
V.exportStorageDiagnostics=function(){
 const report={kind:'NSP_REDACTED_DIAGNOSTICS_NOT_BACKUP',appVersion:V.appVersion,
  exportedAt:new Date().toISOString(),sourceVersion:'V136',
  backend:V.storageBackend,
  workspaceRevision:Number.isSafeInteger(V.workspaceRevision)?V.workspaceRevision:null,
  startupReady:ready,readOnlyRecovery:!!V.saveBlocked,incidents:storageIncidents.map(x=>({...x}))};
 v136DownloadObject(report,'NSP_Redacted_Diagnostics_'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');
};
function scopeFor(page,projectId){
 return page
  ?'page:'+JSON.stringify([page.projectId,page.portfolioId,page.pageId])
  :'project:'+String(projectId||'');
}
function failureMessage(){
 return [...failedWrites.values()].sort((a,b)=>a.rev-b.rev)
  .map(item=>item.label+': '+item.message).join('\n');
}
function writeAcknowledged(scope,rev,payload,page){
 const failed=failedWrites.get(scope);
 if(failed&&failed.rev<=rev)failedWrites.delete(scope);
 if(!page){
  const snapshot=JSON.parse(payload);
  if(vGeLegacyFullSaveRequired&&snapshot.activeWorkspaceId===state.activeWorkspaceId&&snapshot.activePortfolioId===state.activePortfolioId){vGeLegacyFullSaveRequired=false;V.startupNotice='';}
  for(const [key,item] of failedWrites){
   if(item.kind!=='page'||item.rev>rev)continue;
   const owner=snapshot.activeWorkspaceId===item.projectId?snapshot:snapshot.projectWorkspaces?.find(p=>p.id===item.projectId)?.data;
   if(owner?.portfolios?.find(p=>p.id===item.portfolioId)?.pages?.some(p=>p.id===item.pageId))failedWrites.delete(key);
  }
 }
 completed=rev;
 lastError=failureMessage();
 lastPayload=payload;
 if(!failedWrites.size)V.lastSavedAt=new Date().toISOString();
}
function uncertainWrite(error){return writeErrorCode(error)==='WRITE_UNCERTAIN';}
function writeRejected(item,error,ticket){
 v136RecordIncident('write',item.kind==='page'?'page':item.kind==='public-image'?'public-image':'project',error,'failed');
 const message=String(error?.message||error);
  if(recoveryError(error)){V.saveBlocked=true;recoveryCode=writeErrorCode(error);}
 failedWrites.set(item.scope,{...item,message});
 lastError=failureMessage();
 V.dirty=true;
 let handled=false;
 if(ticket){
  ticket.handleRejection=rolled=>{
   handled=true; // v329 displays the outcome after its own rollback decision.
   const definitive=error?.code==='AUTHENTICATION_REQUIRED'||error?.code==='SERVER_REJECTED'&&error.definitiveRejection===true;
   if(!definitive)return false;
   if(!rolled||!ticket.cleanQueueAtStart||V.saveBlocked||pending||revision!==item.rev||completed!==revision-1||
      failedWrites.size!==1||failedWrites.get(item.scope)?.rev!==item.rev||!lastPayload)return false;
   try{
    const prior=JSON.parse(lastPayload),current={...state};
    // Full save stamps the candidate before sending it. Restore that metadata only
    // if every other field has returned to the last acknowledged workspace.
    if(Object.hasOwn(prior,'savedAt'))current.savedAt=prior.savedAt;else delete current.savedAt;
    // Key order can change during undo/catalog synchronization. Compare all
    // values canonically, preserving array order and every ownership boundary.
    const canonical=value=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    if(canonical(current)!==canonical(prior))return false;
    if(Object.hasOwn(prior,'savedAt'))state.savedAt=prior.savedAt;else delete state.savedAt;
    failedWrites.delete(item.scope);lastError='';
    completed=revision; // Queue settled by proven rollback; no server revision or receipt changed.
    status();
    return true;
   }catch(error){console.warn('[NSP] Could not reconcile rejected save with acknowledged workspace.',error);return false;}
  };
 }
 window.setTimeout(()=>{
  if(!handled&&failedWrites.get(item.scope)?.rev===item.rev)
   alert('ذخیره تأیید نشد؛ حتی با موفقیت ذخیره‌های دیگر، این تغییر هنوز ثبت نشده است. در صورت تعارض نسخه، داده فعلی را به صورت JSON ذخیره و دوباره بارگذاری کنید.\n'+message);
 },0);
}
function status(){
 V.startupReady=ready;
  if(failedWrites.size&&!V.saveBlocked)lastError=failureMessage();
 V.persistenceState=V.saveBlocked?'recovery':!ready?'loading':lastError?'error':pending?'saving':'saved';
  V.persistencePending=pending>0;V.dirty=pending>0||!!lastError||!!V.saveBlocked;
  if(lastError)V.saveError=lastError;else if(!pending)V.saveError='';
  badge.textContent=storageLabel+': '+({loading:'loading…',recovery:'recovery required',error:'ERROR — retry / JSON backup',saving:'saving…',saved:'saved'}[V.persistenceState]);
  v13UpdateSaveStatus();V.editor?.refreshStorageStatus?.();
}
const request=(store,method,...args)=>transport.request(store,method,...args);
async function openBrowser(){
 db={mode:V.storageBackend}; // compatibility sentinel for read-only recovery UI
 await transport.open();
}
let vGeLegacyFullSaveRequired=false;
function acceptRevision(next){browserRevision=next;V.workspaceRevision=next;return next;}
async function readBrowserSnapshot(){
 const snapshot=await transport.read();acceptRevision(snapshot.revision);return snapshot;
}
async function browserCompareAndWriteRaw(payload,diskOperation=null,deleteId=null,projectScope=null){
 return acceptRevision(projectScope?await transport.write(browserRevision,payload,deleteId,diskOperation,projectScope):await transport.write(browserRevision,payload,deleteId,diskOperation));
}
async function browserCompareAndWrite(payload,diskOperation=null,deleteId=null,projectScope=null){
 if(typeof V.guardWorkspaceWrite!=='function')throw Error('JOURNAL_GUARD_UNAVAILABLE: بررسی Journal آماده نیست.');
 return V.guardWorkspaceWrite(diskOperation,browserRevision,receipt=>browserCompareAndWriteRaw(payload,receipt,deleteId,projectScope));
}
async function write(payload,diskOperation=null,pageScope=null,preparedPlan=null,deleteId=null,projectScope=null){
 if(V.saveBlocked)throw Error('WRITE_CONFLICT: ذخیره مسدود شده؛ ابتدا داده تازه را بازیابی کنید');
 if(deleteId&&(pageScope||diskOperation))throw Error('INVALID_DELETE: mixed write scope.');
 if(projectScope&&(deleteId||diskOperation||pageScope))throw Error('INVALID_WORKSPACE: mixed project asset scope.');
 if(!pageScope||diskOperation||deleteId)return browserCompareAndWrite(payload,diskOperation,deleteId,projectScope);
 // mergeSavedPage has already validated ownership and dependencies using
 // the detached acknowledged snapshot. Avoid parsing BOTH full payloads again.
 const plan=preparedPlan??window.NspServerStorage.planPage(lastPayload,payload,pageScope);
 if(plan.kind==='full')return browserCompareAndWrite(payload,null);
 if(plan.kind!=='page'||plan.projectId!==pageScope.projectId||plan.portfolioId!==pageScope.portfolioId||plan.pageId!==pageScope.pageId)
  throw Error('INVALID_PAGE: prepared scope mismatch.');
 return V.guardWorkspaceWrite(null,browserRevision,async()=>acceptRevision(await transport.writePage(browserRevision,plan)));
}
let v290WriteGeneration=0;
function enqueue(payload,page=null,diskOperation=null,ticket=null,deleteId=null,projectScope=null){
 const generation=v290WriteGeneration;
 const rev=++revision,projectId=state.activeWorkspaceId,scope=deleteId?'delete:'+JSON.stringify(deleteId):projectScope?(projectScope.sourceProjectId?'copy:':'import:')+JSON.stringify(projectScope.targetProjectId):scopeFor(page,projectId);
 const item={scope,rev,kind:deleteId?'delete':projectScope?(projectScope.sourceProjectId?'copy':'import'):page?'page':'project',projectId,
  portfolioId:page?.portfolioId,pageId:page?.pageId,
  label:page?'صفحه '+page.pageId:'ذخیره پروژه '+String(projectId||'')};
 if(ticket){
  ticket.revision=rev;ticket.payload=payload;ticket.state='QUEUED';
  ticket.cleanQueueAtStart=!pending&&!failedWrites.size&&!lastError&&completed===rev-1;
 }
 pending++;
 // Rendering/status errors are not پایگاه داده سرور transaction failures.
 const notify=()=>{try{status();}catch(error){console.warn('[NSP] Storage status UI failed.',error);}};
 let committed=false;
 const attempt=queue.catch(()=>{}).then(async()=>{
  if(generation!==v290WriteGeneration)throw Error('WRITE_PREDECESSOR_FAILED: Snapshot بعد از خطای قبلی تأیید نشد؛ پس از بازگشت تغییر قبلی دوباره ذخیره کنید.');
  const prepared=page?mergeSavedPage(payload,page):null;
  const next=prepared?prepared.payload:payload;
  if(projectScope)await write(next,diskOperation,page,prepared?.plan,deleteId,projectScope);
  else await write(next,diskOperation,page,prepared?.plan,deleteId);
  committed=true;
  if(ticket)ticket.state='COMMITTED';
  lastPayload=next;completed=rev;
  writeAcknowledged(scope,rev,next,page);
 }).catch(error=>{
  v290WriteGeneration++;
  if(committed){
   V.saveBlocked=true;lastError='COMMITTED_ACK_FAILED: ثبت انجام شد ولی ثبت نتیجه در رابط کامل نشد؛ ابتدا داده را حفاظت و بارگذاری مجدد کنید.';
   V.dirty=true;
   if(ticket)ticket.message=lastError;
  }else{
   if(ticket){ticket.state=uncertainWrite(error)?'UNKNOWN':'REJECTED';ticket.message=String(error?.message||error);}
   writeRejected(item,error,ticket);
  }
 }).finally(()=>{pending--;notify();});
 queue=attempt;
 if(ticket)ticket.promise=attempt;
 notify();
 return attempt;
}
save=function(forceProject=false,diskOperation=null,ticket=null,deleteId=null,projectScope=null){if(V.diskOperationActive&&!diskOperation)return false;if(!ready||V.saveBlocked){V.saveError=!ready?'پایگاه داده آماده نیست':'دادهٔ قبلی برای بازیابی محفوظ است';v13UpdateSaveStatus();return false;}const current=!forceProject&&V.editor?.currentPage?.();if(current&&typeof V.queuePageSave==='function'){const p=state.portfolios?.find(x=>x.id===current.portfolioId)?.pages?.find(x=>x.id===current.pageId);return p?V.queuePageSave(current.projectId,current.portfolioId,p):false;}try{v78SyncGlobal();v13SyncPages();state.savedAt=new Date().toISOString();state.schemaVersion=2;const payload=JSON.stringify(state);enqueue(payload,null,diskOperation,ticket,deleteId,projectScope);return true;}catch(e){lastError=String(e?.message||e);try{status();}catch(ui){console.warn('[NSP] Storage status failed.',ui);}alert('ذخیره انجام نشد؛ خروجی JSON تهیه کنید.\n'+lastError);return false;}};
// An operation receipt is separate from the global queue/flush result.
// Only the original, unchanged candidate with no successor may be rolled back.
 V.persistWorkspaceMutation=async function(diskOperation=null,deleteId=null,projectScope=null){
  const owner=state,ticket={state:'NOT_QUEUED',message:''};
  const initialRevision=revision,initialPending=pending;
  let notQueuedPayload=null;
  const stamp=()=>{try{return JSON.stringify(state);}catch(_){return null;}};
  try{
   if(!ready||V.saveBlocked||V.saveError||V.persistencePending||pending){
    ticket.message='ابتدا وضعیت ذخیره قبلی را تعیین تکلیف کنید.';
    notQueuedPayload=stamp();
   }else{
    const accepted=save(true,diskOperation,ticket,deleteId,projectScope);
    if(!ticket.promise){
     ticket.message=V.saveError||'شروع ذخیره انجام نشد.';
     notQueuedPayload=stamp();
    }else{
     if(!accepted&&ticket.state==='QUEUED')ticket.message='نتیجه آغاز ثبت نیازمند بررسی است.';
     await ticket.promise;
    }
   }
  }catch(error){
   ticket.message=String(error?.message||error);
   if(ticket.state==='NOT_QUEUED'&&!ticket.promise)notQueuedPayload=stamp();
  }
  const canRollbackNow=()=>{
   if(state!==owner)return false;
   if(ticket.state==='NOT_QUEUED')return !ticket.promise&&revision===initialRevision&&pending===initialPending&&notQueuedPayload!==null&&stamp()===notQueuedPayload;
   return ticket.state==='REJECTED'&&revision===ticket.revision&&pending===0&&stamp()===ticket.payload;
  };
  return {state:ticket.state==='QUEUED'?'UNKNOWN':ticket.state,message:ticket.message,handleRejection:ticket.handleRejection,canRollback:canRollbackNow(),canRollbackNow,ownerCurrent:state===owner};
 };
V.blockMutationRecovery=function(message,code=recoveryCode){
 V.saveBlocked=true;recoveryCode=code;lastError=String(message);V.dirty=true;
 try{status();}catch(error){console.warn('[NSP] Recovery status UI failed.',error);}
};
V.flushStorage=async function(){
 const awaited=queue;
 await awaited;
 if(queue!==awaited||pending||V.saveBlocked||failedWrites.size||lastError||completed!==revision)
  throw Error(failureMessage()||lastError||'ذخیره کامل نشده است');
};
 V.diskWorkspaceReceipt=async()=>{throw Error('LOCAL_DISK_OPERATION_DISABLED');};
function mergeSavedPage(payload,{projectId,portfolioId,pageId}){
 const saved=JSON.parse(lastPayload||'null');
 const owner=saved?.activeWorkspaceId===projectId?saved:saved?.projectWorkspaces?.find(p=>p.id===projectId)?.data;
 const portfolio=owner?.portfolios?.find(p=>p.id===portfolioId);
 const index=portfolio?.pages?.findIndex(p=>p.id===pageId)??-1;
 if(index<0)throw Error('صفحه هنوز در پروژهٔ ذخیره‌شده وجود ندارد. ابتدا پروژه را ذخیره کنید.');
 const {page,definitions}=JSON.parse(payload);
 const storedDefinitions=owner.customComponents||[];
 const existing=new Set(storedDefinitions.map(d=>d.id));
 const linked=new Set(portfolioComponentInstances({pages:[page]}).map(o=>o.componentId));
 const storedById=new Map(storedDefinitions.map(d=>[d.id,d]));
 // Compare normalized copies rather than JSON field ordering or default differences.
 const commonStamp=d=>{
  const value=v13Copy(d);
  const body={id:value.id,name:v13Text(value.name,'کامپوننت','نام کامپوننت'),width:v13Finite(value.width,1,'عرض',true),height:v13Finite(value.height,1,'ارتفاع',true),revision:value.geRevision||1,objects:v13Objects(value.objects,'اعضای کامپوننت',true),archives:vGeCommonHistory(value.geCommonRevisions,value)};
  return JSON.stringify(body,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 };
 // A page-only save may append definitions but must not silently use an older
 // common revision from lastPayload when the queued page used a newer one.
 for(const d of definitions){
  const persisted=storedById.get(d.id);
  if(persisted&&!d.nspBase&&(persisted.nspBase||commonStamp(persisted)!==commonStamp(d)))
   throw Error('FULL_PROJECT_SAVE_REQUIRED: نسخهٔ کامپوننت صفحه با نسخهٔ ثبت‌شده یکسان نیست؛ ابتدا پروژه را کامل ذخیره کنید.');
 }
 const available=storedDefinitions.concat(definitions.filter(d=>!existing.has(d.id)));
 const additions=V.componentDependencies.collect(available,linked).filter(d=>!existing.has(d.id));
 const storedStyles=new Set((saved.styleLibrary||[]).map(st=>st.id));
 const oldStyles=new Set(backupScenes([{pages:[portfolio.pages[index]]}],[]).map(o=>o.styleId).filter(Boolean));
 // Preserve existing unresolved legacy page links; refuse any newly introduced
 // uncommitted/missing style and missing style in a new definition.
 if(backupScenes([{pages:[page]}],[]).some(o=>o.styleId&&!storedStyles.has(o.styleId)&&!oldStyles.has(o.styleId))||
    backupScenes([],additions).some(o=>o.styleId&&!storedStyles.has(o.styleId)))
  throw Error('FULL_PROJECT_SAVE_REQUIRED: استایل وابستهٔ جدید هنوز در پروژه ذخیره نشده است.');
 if(V.nsp){
  const definitions=portfolio.nspDataControls||[],hotels=new Set((portfolio.nspHotels||[]).map(h=>h.id));
  for(const o of page.visualObjects||[]){
   const contextId=o.hotelContextId||o.mapOptions?.hotelContext;
   if(contextId&&!definitions.some(c=>c.type==='hotelContext'&&c.id===contextId))throw Error('FULL_PROJECT_SAVE_REQUIRED: Hotel Context این صفحه هنوز در پورتفولیو ذخیره نشده است.');
   if(o.nspBinding&&!definitions.some(c=>c.type==='logo'&&c.id===o.nspBinding.controlId&&c.entries.some(e=>e.id===o.nspBinding.variantId)))throw Error('مرجع لوگوی این صفحه در پورتفولیو ذخیره نشده است.');
   if(o.hotelIds?.some(id=>!hotels.has(id)))throw Error('رکورد هتل در پورتفولیو ذخیره نشده است.');
  }
 }
 portfolio.pages[index]=page;
 if(owner.activePortfolioId===portfolioId)owner.pages=portfolio.pages;
 if(additions.length)owner.customComponents=storedDefinitions.concat(additions);
 const knownAssets=new Set([...(owner.imageLibrary||[]),...(saved.globalImageLibrary||[])].map(a=>a.id));
 if([...v111AssetIds({page,additions})].some(id=>!knownAssets.has(id)))
  throw Error('FULL_PROJECT_SAVE_REQUIRED: تصویر وابسته هنوز در پروژه ذخیره نشده است.');
 const plan=additions.length?{kind:'full'}:{kind:'page',projectId,portfolioId,pageId,payload:JSON.stringify(page)};
 return {payload:JSON.stringify(saved),plan};
}
V.queuePageSave=function(projectId,portfolioId,page,ticket=null){
 if(V.diskOperationActive)return false;
 if(!ready||V.saveBlocked){V.saveError=V.saveBlocked?'ذخیره به‌دلیل تعارض نسخه مسدود است':'پایگاه داده آماده نیست';status();return false;}
 if(!page||typeof page.id!=='string'||!projectId||!portfolioId)return false;
 if(vGeLegacyFullSaveRequired){alert('ابتدا ذخیرهٔ کامل پروژه را انجام دهید؛ هویت Workspace یا پورتفولیوی فعال قدیمی هنوز در پایگاه ثبت نشده است.');return false;}
 const pf=(state.portfolios||[]).filter(p=>p.id===portfolioId);
 if(projectId!==state.activeWorkspaceId||pf.length!==1||pf[0].pages.filter(p=>p.id===page.id).length!==1||pf[0].pages.find(p=>p.id===page.id)!==page)return false;
 try{
  const linked=new Set(portfolioComponentInstances({pages:[page]}).map(o=>o.componentId));
  const definitions=V.componentDependencies.collect(state.customComponents||[],linked);
  enqueue(JSON.stringify({page,definitions}),{projectId,portfolioId,pageId:page.id},null,ticket);
  return true;
 }catch(error){lastError=String(error);try{status();}catch(ui){console.warn('[NSP] Page status failed.',ui);}return false;}
};
V.persistPageMutation=async function(projectId,portfolioId,page){
 const owner=state,ticket={state:'NOT_QUEUED',message:''};
 const initialRevision=revision,initialPending=pending;
 const capture=()=>{try{return JSON.stringify(state);}catch(_){return null;}};
 const stamp=capture();
 try{
  if(!V.queuePageSave(projectId,portfolioId,page,ticket))ticket.message=V.saveError||'ثبت صفحه آغاز نشد.';
  if(ticket.promise)await ticket.promise;
 }catch(error){ticket.message=String(error?.message||error);}
 const canRollbackNow=()=>state===owner&&stamp!==null&&capture()===stamp&&(
  ticket.state==='NOT_QUEUED'&&!ticket.promise&&revision===initialRevision&&pending===initialPending||
  ticket.state==='REJECTED'&&initialPending===0&&revision===ticket.revision&&pending===0);
 return {state:ticket.state==='QUEUED'?'UNKNOWN':ticket.state,message:ticket.message,handleRejection:ticket.handleRejection,canRollbackNow,ownerCurrent:state===owner};
};
V.savePage=async function(projectId,portfolioId,page){
 const owner=state,stamp=JSON.stringify(page),outcome=await V.persistPageMutation(projectId,portfolioId,page);
 if(outcome.state!=='COMMITTED')throw Error(outcome.message||'ثبت همین صفحه تأیید نشد.');
 if(state!==owner||state.activeWorkspaceId!==projectId||state.portfolios?.find(p=>p.id===portfolioId)?.pages?.find(p=>p.id===page.id)!==page||JSON.stringify(page)!==stamp||V.saveBlocked)
  throw Error('صفحه ثبت شد، اما وضعیت فعلی صفحه یا مالکیت تغییر کرده است.');
 await V.flushStorage();
 return true;
};
V.saveProject=async function(){
 if(save(true)!==true)return false;
 try{await V.flushStorage();alert('ذخیره کامل پروژه در پایگاه داده تأیید شد.');return true;}
 catch(error){alert('ذخیره پروژه کامل نشد؛ پیش از خروج نسخه JSON تهیه کنید.\n'+String(error));return false;}
};
let storageRetryActive=false;
V.canRetryStorage=()=>ready&&!V.saveBlocked&&!pending&&!storageRetryActive&&!!lastError;
V.retryStorage=async function(){
 if(!ready||V.saveBlocked){
  alert('تلاش مجدد ایمن ممکن نیست؛ تعارض نسخه یا عدم آمادگی پایگاه داده. ابتدا JSON خروجی بگیرید و پروژه را دوباره بارگذاری کنید.');
  return false;
 }
 // A second click must not wait behind the first and enqueue a new write.
 if(!V.canRetryStorage())return false;
 storageRetryActive=true;
 const owner=state;
 try{
  status();
  await queue;
  if(state!==owner||!ready||V.saveBlocked||V.persistencePending)throw Error('وضعیت Workspace هنگام Retry تغییر کرد؛ دوباره تلاش کنید.');
  const failures=[...failedWrites.values()].sort((a,b)=>a.rev-b.rev);
  if(failures.some(item=>item.kind==='copy'))
   throw Error('کپی پروژه از مسیر Retry عمومی قابل بازپخش نیست؛ وضعیت سرور را بازخوانی و همان عملیات کپی را دوباره انتخاب کنید.');
  if(failures.some(item=>item.kind==='import'))
   throw Error('ورود ZIP از مسیر Retry عمومی قابل بازپخش نیست؛ پس از بازخوانی، همان فایل ZIP را دوباره وارد کنید.');
  if(failures.some(item=>item.kind==='delete'))
   throw Error('حذف پروژه از مسیر Retry عمومی قابل بازپخش نیست؛ داده را حفاظت و وضعیت سرور را بازخوانی کنید.');
  if(failures.some(item=>item.kind==='page'&&item.message.includes('FULL_PROJECT_SAVE_REQUIRED')))
   throw Error('این خطا با Retry صفحه برطرف نمی‌شود؛ منابع و مالکیت را بررسی و ذخیرهٔ کامل پروژه را صریحاً انتخاب کنید.');
  if(!failures.length){
   if(save(vGeLegacyFullSaveRequired)!==true)throw Error(V.saveError||'ذخیره آغاز نشد');
  }else{
   for(const item of failures){
    if(!failedWrites.has(item.scope))continue;
    if(state!==owner||!ready||V.saveBlocked||V.persistencePending)throw Error('مالکیت یا وضعیت صف هنگام Retry تغییر کرد.');
    if(item.kind==='public-image')
     throw Error('تغییر نام تصویر عمومی ثبت نشده است؛ همان تصویر را از کتابخانه دوباره نام‌گذاری کنید. ذخیرهٔ صفحه یا پروژه این خطا را رفع نمی‌کند.');
    if(item.projectId!==state.activeWorkspaceId)
     throw Error('پروژهٔ حاوی تغییر ذخیره‌نشده فعال نیست؛ بازپخش Snapshot قدیمی ایمن نیست. از وضعیت فعلی JSON تهیه کنید.');
    if(item.kind==='page'){
     const current=state.portfolios?.find(p=>p.id===item.portfolioId)?.pages?.find(p=>p.id===item.pageId);
     if(!current)throw Error('صفحهٔ ذخیره‌نشده در وضعیت فعلی یافت نشد؛ بازپخش نسخه قدیمی مجاز نیست.');
     if(!V.queuePageSave(item.projectId,item.portfolioId,current))
      throw Error(V.saveError||'ذخیره دوباره صفحه آغاز نشد');
    }else if(save(true)!==true)throw Error(V.saveError||'ذخیره دوباره پروژه آغاز نشد');
    await queue;
    if(failedWrites.has(item.scope))
     throw Error(failedWrites.get(item.scope).message);
   }
  }
  await V.flushStorage();
  v136RecordIncident('retry','storage',null,'succeeded');
  alert('تمام ذخیره‌های معوق در پایگاه داده تأیید شدند.');
  return true;
 }catch(error){
  v136RecordIncident('retry','storage',error,'failed');
  alert('هنوز تغییرات ذخیره‌نشده وجود دارد؛ پیش از خروج خروجی JSON بگیرید.\n'+String(error?.message||error));
  return false;
 }finally{storageRetryActive=false;status();}
};
function hasUnsavedTemplateDraft(){
 return !!V.editor?.hasDrafts?.();
}
function v74DraftExportJSON(){
 return JSON.stringify({app:'NSP Portfolio Builder',appVersion:V.appVersion,schemaVersion:2,
  exportKind:'UNSAVED_DRAFT_NOT_RECOVERY',savedRevision:null,state:JSON.parse(backupPayload()),
  catalogDraft:V.editor?.exportCatalogDraft?.()||null});
}
function v74DownloadDraftJSON(encoded){
 try{
  const url=URL.createObjectURL(v290BackupJSONBlob(encoded));
  const link=document.createElement('a');link.href=url;
  link.download='NSP_Unsaved_Draft_'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  alert('این فایل پیش‌نویس ذخیره‌نشده است؛ بکاپ Recovery تأییدشده نیست.');return true;
 }catch(e){alert('خروجی پیش‌نویس انجام نشد: '+String(e));return false;}
}
V.exportDraft=function(){
 try{return v74DownloadDraftJSON(v74DraftExportJSON());}
 catch(e){alert('خروجی پیش‌نویس انجام نشد: '+String(e));return false;}
};
// Raw recovery preserves even an existing empty textual payload.
function createBrowserBackup(name,rawOnly=false){return transport.createBackup(name,browserRevision,rawOnly);}
V.createBackup=async function(){
 const defaultName=recoveryText('پشتیبان ','Backup ')+new Date().toLocaleString(recoveryText('fa-IR','en-US'));
 const name=await recoveryPrompt(recoveryText('نام نسخهٔ پشتیبان:','Backup name:'),defaultName);
 if(!name?.trim())return;
 try{
  if(hasUnsavedTemplateDraft())throw Error('پیش‌نویس قالب/صفحه هنوز ذخیره نشده است. ابتدا در ویرایشگر ذخیره کنید یا «خروجی پیش‌نویس JSON» بگیرید.');
  if(!ready||V.saveBlocked||V.saveError||V.persistencePending)throw Error('ابتدا وضعیت ذخیره یا تعارض را تعیین تکلیف کنید؛ ساخت بکاپ نام‌دار جدید مجاز نیست.');
  if(save(true)!==true)throw Error(V.saveError||'ذخیره کامل پروژه آغاز نشد');
  await V.flushStorage();
  await createBrowserBackup(name.trim());
 }catch(e){
  if(recoveryError(e)){V.saveBlocked=true;recoveryCode=writeErrorCode(e);lastError=String(e?.message||e);status();}
  alert(recoveryText('بکاپ نام‌دار ایجاد نشد؛ ','Named backup could not be created. ')+String(e?.message||e));
  return;
 }
 const successMessage='پشتیبان نام‌دار از وضعیت تأییدشدهٔ پایگاه داده ساخته شد.';
 if(typeof V.ui?.success==='function')V.ui.success(successMessage);
 else alert(successMessage);
};
function normalizeRestoreWorkspace(payload){
 const candidate=v13NormalizeProject(JSON.parse(payload));
 const workspaces=candidate.projectWorkspaces??[];
 if(!Array.isArray(workspaces))throw Error('فهرست پروژه‌های پشتیبان معتبر نیست.');
 v13Unique(workspaces,'پروژه‌های پشتیبان');
 if(candidate.activeWorkspaceId==null)candidate.activeWorkspaceId=uid();
 v13Id(candidate.activeWorkspaceId,'پروژهٔ فعال پشتیبان');
 candidate.activeWorkspaceName=v13Text(candidate.activeWorkspaceName,candidate.title,'نام پروژهٔ فعال');
 const centralFields=[...v78GlobalFields,'globalImageLibrary'];
 const catalogs=Object.fromEntries(centralFields.map(field=>[field,candidate[field]||[]]));
 candidate.projectWorkspaces=workspaces.map(entry=>{
  if(entry.id===candidate.activeWorkspaceId)throw Error('شناسهٔ پروژهٔ فعال در پشتیبان تکراری است.');
  const raw=v13Record(entry.data,'دادهٔ پروژه');
  V.nsp?.validateGlobalQueries?.(raw);
  if(raw.globalQueries?.length){
   const root=new Map((candidate.globalQueries||[]).map(q=>[q.id,q]));
   const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
   if(raw.globalQueries.some(q=>!root.has(q.id)||canonical(root.get(q.id))!==canonical(q)))
    throw Error('Inactive project contains a conflicting Saved Queries catalog; preserve the backup and resolve it before Restore.');
  }
  if(raw.projectWorkspaces!=null&&(!Array.isArray(raw.projectWorkspaces)||raw.projectWorkspaces.length))throw Error('پروژهٔ غیرفعال دارای فهرست داخلی پروژه‌هاست؛ بازیابی بدون تعیین تکلیف دادهٔ اضافی انجام نشد.');
  const core=v13NormalizeProject({...raw,...catalogs});
  for(const field of [...centralFields,'globalTemplates','projectWorkspaces','activeWorkspaceId','activeWorkspaceName'])delete core[field];
  return {...entry,data:core};
 });
 candidate.globalTemplates=Object.fromEntries(v78GlobalFields.map(field=>[field,v13Copy(candidate[field]||[])]));
 return candidate;
}
function v290RestoreSummary(candidate,current,text=recoveryText,isDraft=false){
 const projectMap=workspace=>new Map([[workspace.activeWorkspaceId,workspace.activeWorkspaceName||workspace.title||'پروژه فعال'],
  ...(workspace.projectWorkspaces||[]).map(p=>[p.id,p.name||p.id])]);
 const after=projectMap(candidate),before=current?projectMap(current):new Map();
 const rows=[];
 for(const [id,title] of before)rows.push(after.has(id)?text('جایگزینی: ','Replace: ')+title+' ← '+after.get(id):(isDraft?text('در پیش‌نویس نیست و کنار گذاشته می‌شود: ','Not in the draft and will be removed: '):text('در نسخه پشتیبان نیست و کنار گذاشته می‌شود: ','Not in the backup and will be removed: '))+title);
 for(const [id,title] of after)if(!before.has(id))rows.push((current?(isDraft?text('افزوده از پیش‌نویس: ','Added from draft: '):text('افزوده از پشتیبان: ','Added from backup: ')):text('در نسخه پشتیبان: ','In the backup: '))+title);
 return [text('کل فضای کاری شامل همه پروژه‌ها و کتابخانه مشترک جایگزین می‌شود.','The entire workspace, including all projects and the shared library, will be replaced.'),
  ...(isDraft?[text('این فایل پیش‌نویس ذخیره‌نشده است؛ پشتیبان بازیابی تأییدشده نیست.','This file is an unsaved draft, not a verified recovery backup.')]:[]),
  ...(!current?[text('وضعیت فعلی قابل خواندن نیست؛ فهرست پروژه‌های فعلی قابل مقایسه نیست.','The current workspace cannot be read, so the current projects cannot be compared.')]:[]),
  ...rows,text('برای افزودن تنها یک پروژه، انصراف دهید و از «ورود پروژه» استفاده کنید.','To add only one project, cancel and use Import Project.'),text('جایگزینی انجام شود؟','Replace the workspace?')].join('\n');
}
// Raw text is not a portable JSON recovery file. Do not expand it into a JSON wrapper.
function vGeDownloadRawStorage(payload){
 if(typeof payload!=='string')throw Error('دادهٔ متنی قابل دریافت نیست؛ نسخهٔ پشتیبان سرور را با مدیر سیستم بررسی کنید.');
 const blob=new Blob([payload],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='NSP_Raw_Storage_NOT_RECOVERY_'+new Date().toISOString().replace(/[:.]/g,'-')+'.raw.txt';
 link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
// Detached preflight used by both explicitly authorized replacement flows.
function prepareWorkspaceReplacement(payload){
 const candidate=normalizeRestoreWorkspace(payload);
 // Migrate on the detached, validated backup BEFORE replacement. Never write
 // legacy definitions first and repair them with a second workspace save.
 if(typeof V.nsp?.prepareRestoredQueries!=='function')throw Error('Query migration is unavailable; Restore was not started.');
 const migration=V.nsp.prepareRestoredQueries(candidate);
 candidate.globalTemplates=Object.fromEntries(v78GlobalFields.map(field=>[field,v13Copy(candidate[field]||[])]));
 // Explicit Restore must not install a pinned/archived revision with a dangling style.
 // Use the backup's own catalog; do not borrow a same-ID style from the current workspace.
 // Startup and RAW recovery remain able to read historical data without rewriting it.
 const styles=new Set((candidate.styleLibrary||[]).map(style=>style.id));
 for(const workspace of [candidate,...candidate.projectWorkspaces.map(project=>project.data)]){
  const missing=backupScenes(workspace.portfolios||[],workspace.customComponents||[],workspace.templates||[],true)
   .find(object=>object.styleId&&!styles.has(object.styleId));
  if(missing)throw Error('استایل وابسته به بازبینی بایگانی‌شده در پشتیبان موجود نیست: '+missing.styleId);
 }
 return {candidate,migration,nextPayload:JSON.stringify(candidate)};
}
async function restore(payload,confirmed=false,isDraft=false){
 const {candidate,migration,nextPayload}=prepareWorkspaceReplacement(payload);
 if(!ready||V.saveBlocked||V.saveError||V.persistencePending)throw Error('ابتدا ذخیره و تعارض قبلی را تعیین تکلیف کنید؛ بازیابی شروع نشد.');
 if(hasUnsavedTemplateDraft())throw Error('پیش از Restore، پیش‌نویس قالب/صفحه را ذخیره کنید یا از آن خروجی JSON مستقل بگیرید.');
 const owner=state,ownerPayload=JSON.stringify(owner),expectedRevision=browserRevision,expectedWrite=revision;
 if(!confirmed){
  // Freeze both localized summaries before opening the dialog. The names and
  // any technical migration detail stay unchanged as the interface switches.
  const detail=migration.message?'\n'+migration.message:'';
  const localizedMessage={
   en:v290RestoreSummary(candidate,owner,(_fa,en)=>en,isDraft)+detail,
   fa:v290RestoreSummary(candidate,owner,(fa)=>fa,isDraft)+detail
  };
  if(!await recoveryConfirm(recoveryText(localizedMessage.fa,localizedMessage.en),localizedMessage))return;
 }
 await V.requireNoPendingDiskOperation?.();
 if(state!==owner||JSON.stringify(owner)!==ownerPayload||browserRevision!==expectedRevision||revision!==expectedWrite||!ready||V.saveBlocked||V.saveError||V.persistencePending||hasUnsavedTemplateDraft())
  throw Error('وضعیت Workspace هنگام آماده‌سازی Restore تغییر کرد؛ دوباره تلاش کنید.');
 // V336-RESTORE-01: UI preparation and cleanup never change the receipt.
 const inertNodes=[];
 let committed=false,restoreFailure=null,uiFailure=null;
 const ui=action=>{try{action();}catch(error){if(!uiFailure)uiFailure=error;console.warn('[NSP] Restore UI failed.',error);}};
 try{
  // Prepare the blocking UI before enqueue; a DOM exception cannot strand ready=false.
  cover.textContent=recoveryText('در حال پشتیبان‌گیری و بازیابی…','Backing up and restoring…');document.body.appendChild(cover);
  for(const node of [document.querySelector('.shell'),document.querySelector('header')].filter(Boolean)){
   inertNodes.push({node,wasInert:node.hasAttribute('inert')});
   node.setAttribute('inert','');
  }
  if(save(true)!==true)throw Error(V.saveError||'ذخیره پروژه قبل از Restore آغاز نشد');
  ready=false;
  await V.flushStorage();
  await createBrowserBackup('Before restore '+new Date().toISOString());
  await write(nextPayload);committed=true;
  state=candidate;lastPayload=nextPayload;selected=state.pages[0]?.id;vGeLegacyFullSaveRequired=false;
  failedWrites.clear();completed=revision;lastError='';V.saveBlocked=false;recoveryCode='';V.startupNotice=migration.message||'';V.recoveryMissingAssets=[];
  v13ResetEditorContext(true);V.media?.clearLibraryHistory?.();
 }catch(error){
  if(committed){
   const message='Restore در پایگاه ثبت شد، اما آماده‌سازی رابط کاربری کامل نشد؛ برای بازخوانی Workspace بارگذاری مجدد کنید.';
   V.blockMutationRecovery(message);
   restoreFailure=Error(message);
  }else{
   if(recoveryError(error)){
    V.blockMutationRecovery(String(error?.message||error),writeErrorCode(error));
   }
   restoreFailure=error;
  }
 }finally{
  ready=true;
  ui(()=>cover.remove());
  for(const {node,wasInert} of inertNodes)if(!wasInert)ui(()=>node.removeAttribute('inert'));
  ui(()=>status());
  ui(()=>render());
  if(uiFailure){
   const message=committed
    ?'Restore در پایگاه ثبت شد، اما تکمیل رابط تأیید نشد؛ داده را حفاظت و Workspace را بازخوانی کنید.'
    :'جایگزینی Workspace تأیید نشد و رابط نیز کامل بازسازی نشد؛ داده را حفاظت و وضعیت ذخیره را بررسی کنید.';
   const detail=restoreFailure?String(restoreFailure?.message||restoreFailure)+'\n'+message:message;
   V.blockMutationRecovery(detail);
   restoreFailure=Error(detail);
  }
 }
 if(restoreFailure)throw restoreFailure;
 return committed;
}
let v74DemoResetPending=false;
reset=async function(){
 if(v74DemoResetPending)return false;
 const message={fa:'تمام داده‌های فعلی برنامه بازنشانی شوند؟ نسخهٔ قبلی پیش از تغییر پشتیبان‌گیری می‌شود.',
  en:'Reset all current workspace data? A backup will be created before the reset.'};
 const owner=state,stamp=JSON.stringify(owner),expectedRevision=browserRevision,expectedWrite=revision;
 v74DemoResetPending=true;
 try{
  if(!await recoveryConfirm(recoveryText(message.fa,message.en),message))return false;
  if(state!==owner||JSON.stringify(owner)!==stamp||browserRevision!==expectedRevision||revision!==expectedWrite||!ready||
     V.saveBlocked||V.saveError||V.persistencePending||hasUnsavedTemplateDraft())return false;
  return await restore(JSON.stringify(v13NormalizeProject(initialProjectData())),true);
 }catch(e){alert(String(e));return false;}
 finally{v74DemoResetPending=false;}
};
V.restoreBackup=async function(){
 try{
  // Listing and export are read-only even during a storage error.
  if(!db)throw Error('پایگاه سرور در دسترس نیست.');
  const rows=await request('backups','getAll');
  if(!rows.length)return alert(recoveryText('پشتیبانی موجود نیست.','No backups are available.'));
  const backupChoiceText=(fa)=>{
   const revisionLabel=row=>row.workspaceRevision==null?(fa?'نسخهٔ فضای کاری نامشخص':'Revision unknown'):
    (fa?'نسخهٔ فضای کاری '+String(row.workspaceRevision).replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]):'Revision '+row.workspaceRevision);
   return (fa?'شمارهٔ نسخهٔ پشتیبان را وارد کنید:':'Enter the backup number:')+'\n'+rows.map((row,i)=>(i+1)+' — '+row.name+' — '+row.createdAt+
    ' — '+revisionLabel(row)+(row.rawOnly?(fa?' — فقط دادهٔ خام':' — RAW ONLY'):'')).join('\n');
  };
  const backupChoice={fa:backupChoiceText(true),en:backupChoiceText(false)};
  const answer=await recoveryPrompt(recoveryText(backupChoice.fa,backupChoice.en),'',backupChoice);
  let row=rows[Number(answer)-1];
  if(!row)return;
  row=await request('backups','get',row.id);
  const action=await recoveryPrompt(recoveryText('۱: دریافت دادهٔ خام (بدون تغییر فضای کاری)\n۲: بازیابی فضای کاری (با تأیید و کنترل ذخیره)','1: Download raw data (no workspace changes)\n2: Restore the workspace (confirmation and save checks required)'),recoveryText('۱','1'));
  const choice=String(action??'').trim();
  if(choice==='1'||choice==='۱'){vGeDownloadRawStorage(row.payload);return;}
  if(choice!=='2'&&choice!=='۲')return;
  if(row.rawOnly)throw Error('این رکورد فقط RAW است؛ Restore مجاز نیست.');
  await restore(row.payload);
 }catch(error){alert('عملیات پشتیبان کامل نشد.\n'+String(error?.message||error));}
};
importData=async function(event){
 const input=event.target,file=input.files[0];input.value='';if(!file)return;
 try{
  const data=await v111ReadBackup(file).catch(error=>{
   if(error instanceof SyntaxError)throw Error(recoveryText('محتوای JSON معتبر نیست.','The file is not valid JSON.'));
   throw error;
  });
  const candidate=normalizeRestoreWorkspace(JSON.stringify(data.state));
  const draft=data.exportKind==='UNSAVED_DRAFT_NOT_RECOVERY'?data.catalogDraft:null;
  if(draft){
   v13Record(draft.page,'پیش‌نویس بوم');
   const catalog=draft.definitionId?candidate.customComponents:candidate.templates;
   if(!catalog.some(item=>item.id===(draft.definitionId||draft.page.id)))throw Error('تعریف مربوط به پیش‌نویس پیدا نشد.');
   if(draft.page.designMode!=='independent')throw Error('ساختار پیش‌نویس معتبر نیست.');
   draft.page.visualObjects=v13Objects(draft.page.visualObjects,'عناصر پیش‌نویس',true);
   v20SceneRecord(draft.page,'پیش‌نویس');
   const assetIds=new Set([...(candidate.globalImageLibrary||[]),...(draft.definitionId?candidate.imageLibrary||[]:[])].map(a=>a.id));
   if([...v111AssetIds(draft.page)].some(id=>!assetIds.has(id)))throw Error('تصویر وابسته به پیش‌نویس در مالکیت مبدأ موجود نیست.');
   if(draft.definitionId&&!draft.page.nspEditorDraft){
    vGeComponentGraph(candidate.customComponents.map(d=>d.id===draft.definitionId?{...d,objects:draft.page.visualObjects}:d));
   }else if(!draft.definitionId&&draft.page.visualObjects.some(o=>o.type==='custom'||o.type==='nspComponent'||o.nspBinding))
    throw Error('پیش‌نویس قالب عمومی دارای وابستگی خصوصی پروژه است.');
  }
   const restored=await restore(JSON.stringify(candidate),false,data.exportKind==='UNSAVED_DRAFT_NOT_RECOVERY');
   if(restored&&draft&&!V.saveBlocked){
    try{V.editor.openCatalogDraft(draft.page,draft.definitionId,true);}
    catch(error){
     const message='Workspace در پایگاه ثبت شد، اما بازکردن پیش‌نویس واردشده تأیید نشد؛ فایل مبدأ را حفظ کنید و پیش از بازخوانی وضعیت پیش‌نویس را بررسی کنید.';
     V.blockMutationRecovery(message);
     alert(message+'\n'+String(error?.message||error));
    }
   }
 }catch(e){alert(recoveryText('ورود فایل کامل نشد؛ ','Restore file import did not complete. ')+String(e?.message||e));}
};
function backupPayload(){v78SyncGlobal();v13SyncPages();return JSON.stringify(state);}
const settingsBefore=settingsView;settingsView=function(){return settingsBefore()+'<div class="panel"><h3>Backup / Restore</h3><div class="toolbar"><button class="btn" onclick="download()">پشتیبان قابل‌انتقال (JSON و تصاویر)</button><button class="btn" onclick="document.getElementById(\'importFile\').click()">بازیابی کل فضای کاری از JSON</button><button class="btn" onclick="V13.createBackup()">پشتیبان نام‌گذاری‌شده</button><button class="btn" onclick="V13.exportDraft()">خروجی پیش‌نویس JSON (برای بازیابی نیست)</button><button class="btn" onclick="V13.restoreBackup()">بازیابی پشتیبان</button></div></div>';};
// A stale tab must export its unsaved edits before loading the newer database state.
V.canRecoverBrowserConflict=()=>ready&&V.saveBlocked&&!pending&&['WRITE_CONFLICT','WRITE_UNCERTAIN'].includes(recoveryCode);
let v74ConflictRecoveryPending=false,v74PlaceholderExportPending=false;
V.recoverBrowserConflict=async function(){
 if(v74ConflictRecoveryPending)return false;
 if(!V.canRecoverBrowserConflict())return alert('در حال حاضر تعارض ذخیرهٔ قابل بازیابی گزارش نشده است.');
 const owner=state,expectedRevision=browserRevision,expectedWrite=revision,expectedRecovery=recoveryCode;
 const current=()=>state===owner&&browserRevision===expectedRevision&&revision===expectedWrite&&
  recoveryCode===expectedRecovery&&V.canRecoverBrowserConflict();
 const first={fa:'پیش از بازخوانی، از تغییرات این پنجره خروجی JSON بگیرید. ادامه می‌دهید؟',
  en:'Export a JSON copy of your changes in this tab before reloading. Continue?'};
 const second={fa:'آیا فایل JSON حاوی تغییرات ذخیره‌نشده را دریافت و نگهداری کرده‌اید؟ تأیید باعث بازخوانی نسخه جدید پایگاه سرور می‌شود.',
  en:'Have you saved the JSON file containing unsaved changes? Confirming reloads the latest server workspace.'};
 v74ConflictRecoveryPending=true;
 try{
  if(!await recoveryConfirm(recoveryText(first.fa,first.en),first)||!current())return false;
  const exported=v74DraftExportJSON();
  if(!current()||!v74DownloadDraftJSON(exported))return false;
  if(!await recoveryConfirm(recoveryText(second.fa,second.en),second)||!current())return false;
  // The user must possess the exact draft that would otherwise be lost.
  if(v74DraftExportJSON()!==exported){
   alert(recoveryText('پیش‌نویس بعد از خروجی تغییر کرده است؛ دوباره خروجی بگیرید.','The draft changed after export. Export it again before reloading.'));
   return false;
  }
  if(!current())return false;
  window.location.reload();return true;
 }catch(error){
  alert(recoveryText('بازیابی کامل نشد: ','Recovery did not complete: ')+String(error?.message||error));
  return false;
 }finally{v74ConflictRecoveryPending=false;}
};
const exportUnverifiedDownload=download;
download=async function(...args){
 if(!V.recoveryMissingAssets?.length)return exportUnverifiedDownload.apply(this,args);
 if(v74PlaceholderExportPending)return false;
 const owner=state,workspace=state.activeWorkspaceId,expectedRevision=browserRevision,expectedWrite=revision,missing=JSON.stringify(V.recoveryMissingAssets);
 const message={fa:'این فایل JSON حاوی تصویر جایگزین است، نه محتوای اصل تصاویر مفقود. نسخهٔ کامل بکاپ محسوب نمی‌شود. خروجی موقت برای بررسی گرفته شود؟',
  en:'This JSON contains placeholders rather than the original missing images. It is not a complete backup. Export a temporary copy for review?'};
 v74PlaceholderExportPending=true;
 try{
  if(!await recoveryConfirm(recoveryText(message.fa,message.en),message)||state!==owner||
     state.activeWorkspaceId!==workspace||browserRevision!==expectedRevision||revision!==expectedWrite||
     JSON.stringify(V.recoveryMissingAssets)!==missing)return false;
  return await exportUnverifiedDownload.apply(this,args);
 }finally{v74PlaceholderExportPending=false;}
};
window.addEventListener('beforeunload',e=>{if(pending||lastError||V.saveBlocked||V.diskOperationActive||V.editor?.hasDrafts?.()){e.preventDefault();e.returnValue='';}});
// TASK-042: browser storage recovery stays locked and never merges storage sources.
function showBrowserStorageRecovery(error,readRevision=false){
 v136RecordIncident('startup','startup',error,'failed');
 ready=false;V.saveBlocked=true;
 const problem=String(error?.message||error);
 V.startupNotice=recoveryText('پایگاه داده سرور بارگذاری نشده و هیچ منبع جانشینی خودکار انتخاب نشد.','The server database was not loaded; no automatic fallback source was selected.');
 lastError='BROWSER_STORAGE_UNAVAILABLE: '+problem;
 cover.replaceChildren();cover.style.cssText+=';padding:20px;overflow:auto';
 cover.dir=recoveryText('rtl','ltr');
 const panel=document.createElement('section');panel.setAttribute('role','alertdialog');
 panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',recoveryText('بازیابی ذخیره‌سازی مرورگر','Browser storage recovery'));
 panel.style.cssText='width:min(700px,100%);max-height:90vh;overflow:auto;background:white;border:2px solid #ad6659;border-radius:12px;padding:20px;color:#153044;text-align:start;box-shadow:0 12px 30px #0002';
 const title=document.createElement('h2');title.textContent=recoveryText('بازیابی منبع ذخیره‌سازی','Storage recovery');panel.appendChild(title);
 function paragraph(msg,host=panel){const p=document.createElement('p');p.textContent=msg;p.style.cssText='white-space:pre-wrap;line-height:1.8;font-size:13px';host.appendChild(p);return p;}
 function button(label,fn,host=panel){const b=document.createElement('button');b.type='button';b.className='btn';b.style.cssText='margin:4px;white-space:normal';b.textContent=label;b.onclick=fn;host.appendChild(b);return b;}
 paragraph(recoveryText('وضعیت جاری پایگاه داده سرور قابل بارگذاری نیست. ویرایش و ذخیره عادی قفل است. مشاهده و دریافت پشتیبان تغییری ایجاد نمی‌کند؛ بازیابی فقط با تأیید صریح و کنترل نسخه انجام می‌شود.','The current server workspace could not be loaded. Editing and normal saving are locked. Viewing or downloading a backup makes no changes. Restoring requires explicit confirmation and a revision check.'));
 const fallbackDetail='پاسخ شناخته‌شدهٔ اعتبارسنجی دریافت نشد؛ وضعیت درخواست و آمادگی سرور را بررسی کنید.';
 const displayProblem=error?.code==='SERVER_REJECTED'&&problem.endsWith(fallbackDetail)?
  problem.slice(0,-fallbackDetail.length)+recoveryText(fallbackDetail,'No recognized validation response was received; check the request status and server readiness.'):problem;
 paragraph(recoveryText('خطا: ','Error: ')+displayProblem);
 if(db){
  button(recoveryText('دریافت دادهٔ خام فعلی پایگاه داده سرور (نه برای بازیابی)','Download current raw server data (not for recovery)'),async()=>{
   try{vGeDownloadRawStorage(await request('projects','get',KEY));}
   catch(error){alert(recoveryText('دریافت دادهٔ خام انجام نشد؛ ','Raw data download did not complete. ')+String(error?.message||error));}
  });
  const checkpoints=document.createElement('div');panel.appendChild(checkpoints);
  let recoveryWriteActive=false;
  button(recoveryText('نمایش بکاپ‌های معتبر سرور','Show valid server backups'),async event=>{
   const trigger=event.currentTarget;trigger.disabled=true;checkpoints.replaceChildren();
   try{
    const rows=await request('backups','getAll');
    let valid=0;
    for(const item of rows){
     const row=await request('backups','get',item.id);
     let candidate;
     try{if(row.rawOnly)throw Error('RAW_ONLY');normalizeRestoreWorkspace(row.payload);candidate=row;}catch(_){
      const line=document.createElement('div');checkpoints.appendChild(line);
      paragraph(String(row.name||recoveryText('پشتیبان','Backup'))+recoveryText(' — دادهٔ خام؛ قابل بازیابی نیست',' — Raw data; cannot be restored'),line);
      button(recoveryText('خروجی دادهٔ خام (نه برای بازیابی)','Download raw data (not for recovery)'),async()=>{
       try{vGeDownloadRawStorage(row.payload);}
       catch(error){alert(String(error?.message||error));}
      },line);continue;
     }
     valid++;
     const line=document.createElement('div');checkpoints.appendChild(line);
     paragraph(String(candidate.name||recoveryText('پشتیبان','Backup'))+' — '+String(candidate.createdAt||''),line);
      button(recoveryText('خروجی دادهٔ خام (نه برای بازیابی)','Download raw data (not for recovery)'),()=>{try{vGeDownloadRawStorage(candidate.payload);}catch(error){alert(String(error?.message||error));}},line);
      button(recoveryText('خروجی JSON بکاپ','Download backup JSON'),async()=>{
      try{await v237SaveBackupJSON({app:'NSP Portfolio Builder',schemaVersion:2,state:normalizeRestoreWorkspace(candidate.payload)},'NSP_Recovery_Backup.json');}
      catch(e){alert(String(e?.message||e));}
     },line);
      if(readRevision)button(recoveryText('بازیابی این فضای کاری','Restore this workspace'),async e=>{
       if(recoveryWriteActive)return;
       const restoreButton=e.currentTarget;
       let replaced=false;
       try{
        const expectedRevision=browserRevision;
        const prepared=prepareWorkspaceReplacement(candidate.payload);
        const summary=v290RestoreSummary(prepared.candidate,null)+(prepared.migration.message?'\n'+prepared.migration.message:'');
        if(!confirm(summary))return;
        recoveryWriteActive=true;restoreButton.disabled=true;
        const assertRevision=()=>{if(browserRevision!==expectedRevision)
         throw Error(recoveryText('نسخهٔ فضای کاری تغییر کرد؛ برای تطبیق دوباره بارگذاری کنید.','The workspace revision changed. Reload before reconciling.'));};
        assertRevision();
        await V.requireNoPendingDiskOperation?.();
        assertRevision();
        await createBrowserBackup('Before recovery (raw) '+new Date().toISOString(),true);
        assertRevision();
        await browserCompareAndWrite(prepared.nextPayload);replaced=true;
        window.location.reload();
       }catch(error){
        if(replaced){alert(recoveryText('فضای کاری در پایگاه جایگزین شد؛ بازخوانی خودکار انجام نشد. صفحه را دوباره بارگذاری کنید.','The workspace was replaced in the database, but automatic reload did not complete. Reload the page.'));return;}
        alert(recoveryText('نتیجه جایگزینی تأیید نشد: ','Workspace replacement was not confirmed: ')+String(error?.message||error));restoreButton.disabled=false;recoveryWriteActive=false;
       }
      },line);
    }
    if(!valid)paragraph(recoveryText('بکاپ سالم برای بازیابی پیدا نشد.','No valid backup was found for recovery.'),checkpoints);
   }catch(e){paragraph(recoveryText('خواندن پشتیبان‌ها ممکن نبود: ','Backups could not be read: ')+String(e?.message||e),checkpoints);}
   finally{trigger.disabled=false;}
  });
 }

 button(recoveryText('خروجی گزارش خطای بدون اطلاعات خصوصی (نه بکاپ)','Export error report without private data (not a backup)'),()=>V.exportStorageDiagnostics());
 button(recoveryText('تلاش مجدد: بارگذاری صفحه','Retry: reload the page'),()=>window.location.reload()).classList.add('primary');
 cover.appendChild(panel);
 document.querySelector('.shell')?.setAttribute('inert','');
 document.querySelector('header')?.setAttribute('inert','');
 status();
}
 // V336-STARTUP-01: a validated snapshot must not enter the corrupt-storage replacement screen
 // because editor reset, route restoration, dashboard fallback or status rendering throws.
 function showBrowserStartupUiFailure(error){
  const message='STARTUP_UI_FAILED: '+recoveryText('دادهٔ پایگاه داده سرور خوانده و اعتبارسنجی شد، اما رابط آماده نشد؛ هیچ بازیابی خودکار یا جایگزینی داده انجام نشد.','The server database was read and validated, but the interface did not start. No automatic recovery or data replacement was performed.');
  V.startupNotice=message;
  V.blockMutationRecovery(message);
  console.warn('[NSP] Startup UI failed after storage validation.',error);
  try{
   cover.replaceChildren();cover.dir=recoveryText('rtl','ltr');
   const panel=document.createElement('section');
   const note=document.createElement('p');note.textContent=message;panel.appendChild(note);
   const raw=document.createElement('button');raw.type='button';raw.className='btn';raw.textContent=recoveryText('دریافت RAW فعلی (بدون تغییر)','Download current raw data (no changes)');
   raw.onclick=async()=>{try{vGeDownloadRawStorage(await request('projects','get',KEY));}catch(e){alert(String(e?.message||e));}};
   panel.appendChild(raw);
   const reload=document.createElement('button');reload.type='button';reload.className='btn';reload.textContent=recoveryText('بازخوانی برنامه','Reload application');
   reload.onclick=()=>window.location.reload();panel.appendChild(reload);
   cover.appendChild(panel);document.body.appendChild(cover);
  }catch(uiError){console.warn('[NSP] Startup UI recovery panel failed.',uiError);}
  alert(message+'\n'+String(error?.message||error));
 }
 (async()=>{
  let readRevision=false,snapshot;
  // Only storage read/validation failures enter the data-replacement recovery path.
  try{
   await openBrowser();
   try{snapshot=await readBrowserSnapshot();}
   catch(error){startupReadTransportFailed=error?.code==='SERVER_REJECTED'&&error.workspaceReadStatus===503;throw error;}
   startupReadTransportFailed=false;readRevision=true;
   if(snapshot.exists){
    if(typeof snapshot.payload!=='string'||!snapshot.payload.trim())throw Error('دادهٔ ذخیره‌شده خالی یا غیرمتنی است؛ ایجاد پروژهٔ تازه مجاز نیست.');
    const raw=JSON.parse(snapshot.payload);
    state=normalizeRestoreWorkspace(snapshot.payload);lastPayload=snapshot.payload;
    vGeLegacyFullSaveRequired=raw.activeWorkspaceId==null||raw.activePortfolioId!==state.activePortfolioId;
   }else if(browserRevision!==0)throw Error('دادهٔ Workspace با وجود Revision قبلی موجود نیست؛ پروژهٔ تازه ایجاد نشد.');
  }catch(error){showBrowserStorageRecovery(error,readRevision);return;}
  // Bind display provenance only once the storage boundary confirms this
  // is the original generated root of a never-saved workspace.
  if(!snapshot.exists&&browserRevision===0&&state===pbBootstrappedProjectRoot&&
     state.activeWorkspaceId&&state.activeWorkspaceName==='پورتفولیوی NSP'&&state.title===state.activeWorkspaceName)
   state.pbDefaultName={id:state.activeWorkspaceId,kind:'project',v:3,seed:'empty-workspace-root'};
  V.saveBlocked=false;recoveryCode='';V.startupNotice=vGeLegacyFullSaveRequired?'شناسه یا پورتفولیوی فعال نسخهٔ قدیمی هنوز با وضعیت نرمال‌شده یکسان نیست؛ ابتدا ذخیرهٔ کامل پروژه را انجام دهید.':'';
  ready=true;
  try{
   if(snapshot.exists){
    selected=state.pages[0]?.id;v13ResetEditorContext(true);
    // Run once against a validated, loaded workspace using the same guarded
    // revision transaction as other central-catalog edits. Never rewrite a raw recovery payload.
    status();
    try{const migration=await V.nsp?.migrateLegacyQueries?.();if(migration&&!migration.ok)V.startupNotice=[V.startupNotice,migration.message].filter(Boolean).join(' — ');}
    catch(error){V.startupNotice=[V.startupNotice,'Query migration not confirmed: '+String(error.message||error)].filter(Boolean).join(' — ');}
   }
   cover.remove();
   try{
    if(typeof window.v215RestoreView==='function')await window.v215RestoreView();
    else render();
   }catch(viewError){
    console.warn('[NSP] Could not restore previous view; showing dashboard.',viewError);
    tab='dashboard';render();
   }
   status();
  }catch(error){showBrowserStartupUiFailure(error);return;}
  // Do not initialize a fresh database when the UI did not initialize.
  if(!snapshot.exists){
   try{
    if(save(true)!==true)V.blockMutationRecovery('ثبت اولیه Workspace آغاز نشد؛ وضعیت ذخیره را بررسی کنید.');
   }catch(error){V.blockMutationRecovery('ثبت اولیه Workspace تأیید نشد؛ '+String(error?.message||error));}
  }
 })();

})();
