// MIG-002: install the server transport before V348 starts its storage IIFE.
// IndexedDB project/backups are NEVER opened in this served editor. The original
// standalone editor remains unchanged. Optional local file-handle journal is
// still guarded by V348; its commit receipt lives atomically in SQL.
const serverWorkspaceClient=window.NspWorkspaceApi.createWorkspaceClient();
V.storageBackend='sqlserver';
openBrowser=async function(){
 db={mode:'sqlserver'}; // compatibility sentinel for read-only recovery UI
 if(document.readyState==='loading')
  await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
};
readBrowserSnapshot=async function(){
 const snapshot=await serverWorkspaceClient.read();
 browserRevision=snapshot.revision;
 V.workspaceRevision=browserRevision;
 return snapshot;
};
browserCompareAndWriteRaw=async function(payload,diskOperation=null){
 const deleteId=V.serverDeleteProjectId;
 if(deleteId)delete V.serverDeleteProjectId;
 if(deleteId&&diskOperation)throw Error('Invalid combined delete and local disk receipt.');
 const next=deleteId?await serverWorkspaceClient.deleteProject(browserRevision,deleteId,payload):
  await serverWorkspaceClient.save(browserRevision,payload,diskOperation);
 browserRevision=next;V.workspaceRevision=next;
 return next;
};
request=async function(store,method,...args){
 if(store==='projects'&&method==='get'&&args[0]===KEY)
  return (await serverWorkspaceClient.read()).payload;
 if(store==='backups'&&method==='getAll')return serverWorkspaceClient.listBackups();
 if(store==='backups'&&method==='get')return serverWorkspaceClient.readBackup(args[0]);
 throw Error('SERVER_UNSUPPORTED_STORAGE_OPERATION: '+store+'/'+method);
};
createBrowserBackup=async function(name,rawOnly=false){
 return serverWorkspaceClient.createBackup(name,browserRevision,rawOnly);
};
V.diskWorkspaceReceipt=(id,baseRevision)=>serverWorkspaceClient.diskReceipt(id,baseRevision);

// Retain V348 mergeSavedPage validation and queue semantics. A newly appended
// component dependency requires full save; ordinary page writes are scoped.
const serverFullWrite=write;
write=async function(payload,diskOperation=null,pageScope=null){
 if(!pageScope||diskOperation||V.serverDeleteProjectId)return serverFullWrite(payload,diskOperation);
 if(V.saveBlocked)throw Error('WRITE_CONFLICT: ذخیره مسدود است.');
 const {projectId,portfolioId,pageId}=pageScope;
 const owner=(root)=>root.activeWorkspaceId===projectId?root:root.projectWorkspaces?.find(p=>p.id===projectId)?.data;
 const prior=owner(JSON.parse(lastPayload)),next=owner(JSON.parse(payload));
 const currentPage=next?.portfolios?.find(p=>p.id===portfolioId)?.pages?.find(p=>p.id===pageId);
 if(!prior||!currentPage)throw Error('INVALID_PAGE: مالکیت صفحه تأیید نشد.');
 if(JSON.stringify(prior.customComponents||[])!==JSON.stringify(next.customComponents||[]))
  return serverFullWrite(payload,null);
 return V.guardWorkspaceWrite(null,browserRevision,async()=>{
  const revision=await serverWorkspaceClient.savePage(browserRevision,projectId,portfolioId,pageId,JSON.stringify(currentPage));
  browserRevision=revision;V.workspaceRevision=revision;
  return revision;
 });
};
