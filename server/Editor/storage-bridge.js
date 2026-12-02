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
 const next=await serverWorkspaceClient.save(browserRevision,payload,diskOperation);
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
