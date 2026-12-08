'use strict';
function createWorkspaceClient(fetcher = globalThis.fetch.bind(globalThis), reauthenticate) {
 const fail=(code,message)=>Object.assign(new Error(code+": "+message),{code});
 const validRevision=n=>Number.isSafeInteger(n)&&n>=0;
 const validReceipt=s=>s===null||(typeof s==="string"&&s.length>0&&s.length<=150&&!/[\x00-\x1f\x7f]/.test(s));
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
   throw fail("SERVER_REJECTED","HTTP "+response.status+". Check database readiness, authentication, and request size.");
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
 async function save(expectedRevision,payload,receipt=null){
  if(!validRevision(expectedRevision)||expectedRevision>=Number.MAX_SAFE_INTEGER||typeof payload!=="string"||!payload||!validReceipt(receipt))
   throw fail("INVALID_WORKSPACE","Invalid local write request.");
  const result=await request("workspace","PUT",{expectedRevision,payload,diskOperation:receipt});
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
