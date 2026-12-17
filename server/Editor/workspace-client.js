'use strict';
function createWorkspaceClient(fetcher = globalThis.fetch.bind(globalThis), reauthenticate) {
 const fail=(code,message)=>Object.assign(new Error(code+": "+message),{code});
 const validRevision=n=>Number.isSafeInteger(n)&&n>=0;
 const validReceipt=s=>s===null||(typeof s==="string"&&s.length>0&&s.length<=150&&!/[\x00-\x1f\x7f]/.test(s));
 // Only source-defined validation messages may enter the UI. Never echo an
 // arbitrary response body, JSON parser excerpt, payload value or stack trace.
 const validationDetails=new Set([
  'Expected revision is invalid.','Disk operation receipt is invalid.',
  'Workspace write request is required.','Workspace request requires application/json.',
  'Invalid workspace HTTP request body.','Workspace HTTP request is too large.',
  'Workspace must be nonempty and <=16 million UTF-16 characters.',
  'Invalid project registry flag.','Duplicate visual object identity.',
  'Invalid active portfolio identity.','Duplicate portfolio identity.','Duplicate page identity.',
  'Active portfolio does not exist.','Page mirror does not match the active portfolio.',
  'Empty project registry contains project data.','Duplicate project identity.',
  'Missing inactive project data.','Nested project registry is not supported.',
  'Invalid page-first workspace.','Duplicate project ID.','Duplicate portfolio ID.','Duplicate page ID.',
  'Too many pages in workspace.','Project data must be an object.','Invalid scoped identity.',
  'Duplicate JSON property.','Reserved internal asset marker.','Inline image exceeds 24 MiB.',
  'Invalid image base64.','Invalid inline image signature or size.','Conflicting image identity.',
  'Expected JSON object.','Invalid workspace.','Invalid page write.','Page identity mismatch.',
  'Invalid page payload.','Invalid pages.','Invalid project data.','Invalid server deletion.',
  'Deletion must remove exactly the requested project, no other project.',
  'Page not found in the specified project/portfolio.',
  'Project deletion would change unrelated workspace data. Save the current workspace and retry.',
  'Project registry is empty.',
  'SQL Server identity collision: the database key collation cannot represent these distinct identifiers. No workspace change was committed.'
 ]);
 const safeValidation=message=>typeof message==='string'&&message.length<=300&&(
  validationDetails.has(message)||
  /^(?:Missing|Invalid) collection: (?:portfolios|pages|visualObjects|projectWorkspaces|templates|styleLibrary|globalImageAlbums|templateCategories|globalQueries|globalImageLibrary)$/.test(message)||
  /^Expected object: (?:page|visual object|project data|portfolio|inactive project)$/.test(message)||
  /^Duplicate property in (?:page|visual object|project data|portfolio|inactive project)\.$/.test(message)||
  /^Missing(?: or duplicate)? (?:project|portfolio|page) (?:collection|identity)\.$/.test(message));
 async function rejection(response){
  let detail='',definitiveRejection=false;
  if([400,413,415,422].includes(response.status)){
   try{
    // Bound the body before decoding; Content-Length is not trusted.
    const reader=response.body?.getReader();let text='',bytes=0;
    if(reader){
     const decoder=new TextDecoder();
     try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>8192)break;text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}
     finally{await reader.cancel();}
     if(bytes>8192)text='';
    }
    if(text==='Missing anti-CSRF header.'){
     detail='Missing anti-CSRF header.';definitiveRejection=true;
    }else if(text){
     const result=JSON.parse(text);
     if(['INVALID_WORKSPACE','INVALID_JSON','INVALID_PAGE','INVALID_DELETE'].includes(result?.error)){
      definitiveRejection=true;detail=result.error;
      if(result.error==='INVALID_JSON'){
       detail+=': ساختار JSON معتبر نیست.';
       if(Number.isSafeInteger(result.lineNumber)&&result.lineNumber>=0&&Number.isSafeInteger(result.bytePositionInLine)&&result.bytePositionInLine>=0)
        detail+=' line='+result.lineNumber+', byte='+result.bytePositionInLine;
      }
      else if(safeValidation(result.message))detail+=': '+result.message;
     }
    }
   }catch{/* Unknown responses remain bounded generic rejections. */}
  }
  return Object.assign(fail('SERVER_REJECTED','HTTP '+response.status+(detail?' · '+detail:'. پاسخ شناخته‌شدهٔ اعتبارسنجی دریافت نشد؛ وضعیت درخواست و آمادگی سرور را بررسی کنید.')),{definitiveRejection});
 }
 async function request(path,method="GET",body) {
  const write=method!=="GET";
  const init={method,credentials:"same-origin",cache:"no-store",
   headers:{Accept:"application/json",...(write?{"Content-Type":"application/json","X-NSP-Write":"1"}:{})},
   ...(write?{body:JSON.stringify(body)}:{})};
  async function send(){
   try{return await fetcher("./api/v1/"+path,init);}
   catch(error){
    throw fail(write?"WRITE_UNCERTAIN":"SERVER_UNAVAILABLE",write?"No definitive server acknowledgement. Export the draft and reload before any further write.":"The server workspace API could not be reached.");
   }
  }
  let response=await send();
  if(response.status===401 && write && typeof reauthenticate==="function"){
   // The server rejected this request before writing. Replay its original CAS
   // revision and payload only after the caller explicitly confirms the session.
   let confirmed=false;
   try{confirmed=(await reauthenticate())===true;}
   catch{/* No retry without confirmed reauthentication. */}
   if(confirmed)response=await send();
  }
  if(!response.ok){
   if(response.status===401)throw fail("AUTHENTICATION_REQUIRED","نشست کاربری تأیید نشد (HTTP 401). با همان حساب دوباره وارد شوید.");
   if(response.status===409)throw fail("WRITE_CONFLICT","The server revision changed. Export the draft and reload; no automatic overwrite.");
   if(write&&![400,403,404,413,415,422].includes(response.status))
    throw fail("WRITE_UNCERTAIN","The server did not confirm the outcome (HTTP "+response.status+").");
   const error=await rejection(response);
   if(!write&&path==="workspace")error.workspaceReadStatus=response.status;
   throw error;
  }
  try{return await response.json();}
  catch(error){throw fail(write?"WRITE_UNCERTAIN":"INVALID_SERVER_RESPONSE","Invalid JSON response; no fallback or automatic retry.");}
 }
 function checkSnapshot(value){
  if(!value||typeof value.exists!=="boolean"||!validRevision(value.revision)||!validReceipt(value.lastDiskOperation)||
     (value.exists?(value.revision<1||typeof value.payload!=="string"):value.revision!==0||value.payload!==null||value.lastDiskOperation!==null))
   throw fail("INVALID_SERVER_RESPONSE","Invalid workspace snapshot.");
  return value;
 }
 const read=async()=>checkSnapshot(await request("workspace"));
 async function save(expectedRevision,payload,receipt=null,projectScope=null){
  if(!validRevision(expectedRevision)||expectedRevision>=Number.MAX_SAFE_INTEGER||typeof payload!=="string"||!payload||!validReceipt(receipt))
   throw fail("INVALID_WORKSPACE","Invalid local write request.");
  const isCopy=projectScope&&Object.hasOwn(projectScope,"sourceProjectId");
  if(projectScope&&(receipt!==null||!validId(projectScope.targetProjectId)||
    isCopy&&(!validId(projectScope.sourceProjectId)||projectScope.sourceProjectId===projectScope.targetProjectId)))
   throw fail("INVALID_WORKSPACE","Invalid project asset scope.");
  const scoped=projectScope?(isCopy?{projectCopy:projectScope}:{projectImport:projectScope}):{};
  const result=await request("workspace","PUT",{expectedRevision,payload,diskOperation:receipt,...scoped});
  if(!result||result.revision!==expectedRevision+1)
   throw fail("WRITE_UNCERTAIN","The returned revision cannot prove the requested commit.");
  return result.revision;
 }
 const validId=s=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=150&&!/[\x00-\x1f\x7f]/.test(s);
 async function scopedWrite(path,method,body){
  if(!validRevision(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>=Number.MAX_SAFE_INTEGER||!validId(body.projectId)||typeof body.payload!=="string"||!body.payload)
   throw fail("INVALID_WORKSPACE","Invalid scoped write.");
  const result=await request(path,method,body);
  if(!result||result.revision!==body.expectedRevision+1)throw fail("WRITE_UNCERTAIN","The scoped commit revision is not confirmed.");
  return result.revision;
 }
 async function savePage(expectedRevision,projectId,portfolioId,pageId,payload){
  if(!validId(portfolioId)||!validId(pageId))throw fail("INVALID_PAGE","Invalid page scope.");
  return scopedWrite("pages","PUT",{expectedRevision,projectId,portfolioId,pageId,payload});
 }
 async function deleteProject(expectedRevision,projectId,payload){
  return scopedWrite("projects/delete","POST",{expectedRevision,projectId,payload});
 }
 function checkBackup(row,withPayload=false){
  if(!row||!Number.isSafeInteger(row.id)||row.id<1||typeof row.name!=="string"||!validRevision(row.workspaceRevision)||row.workspaceRevision<1||
      typeof row.createdAtUtc!=="string"||typeof row.rawOnly!=="boolean"||(withPayload&&typeof row.payload!=="string"))
   throw fail("INVALID_SERVER_RESPONSE","Invalid backup record.");
  return {...row,createdAt:row.createdAtUtc};
 }
 async function listBackups(){
  const rows=await request("backups");
  if(!Array.isArray(rows))throw fail("INVALID_SERVER_RESPONSE","Invalid backup list.");
  return rows.map(row=>checkBackup(row));
 }
 async function readBackup(id){
  if(!Number.isSafeInteger(id)||id<1)throw fail("INVALID_BACKUP","Invalid backup ID.");
  return checkBackup(await request("backups/"+id),true);
 }
 async function createBackup(name,expectedRevision,rawOnly=false){
  if(typeof name!=="string"||!name.trim()||!validRevision(expectedRevision)||expectedRevision<1||typeof rawOnly!=="boolean")
   throw fail("INVALID_BACKUP","Invalid backup request.");
  const result=await request("backups","POST",{name,expectedRevision,rawOnly});
  try{const row=checkBackup(result);if(row.workspaceRevision!==expectedRevision||row.rawOnly!==rawOnly)throw Error("Backup revision mismatch");return row;}
  catch(error){throw fail("WRITE_UNCERTAIN","The server did not return a definitive backup receipt.");}
 }
 async function diskReceipt(id,baseRevision){
  if(typeof id!=="string"||!id||!validRevision(baseRevision)||baseRevision<1||baseRevision>=Number.MAX_SAFE_INTEGER)
   throw fail("JOURNAL_REVISION_UNCERTAIN","Invalid disk journal base.");
  const snapshot=await read();
  const committed=snapshot.lastDiskOperation===id;
  if(!snapshot.exists||!snapshot.payload||snapshot.revision!==(committed?baseRevision+1:baseRevision))
   throw fail("JOURNAL_REVISION_UNCERTAIN","The exact disk operation transition cannot be attributed; preserve journal and file.");
  return committed;
 }
 return {read,save,savePage,deleteProject,listBackups,readBackup,createBackup,diskReceipt};
}
if(typeof module==='object'&&module.exports)module.exports={createWorkspaceClient};
else window.NspWorkspaceApi=Object.freeze({createWorkspaceClient});
