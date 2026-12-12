// MIG-002: install the server transport before V348 starts its storage IIFE.
// Server storage is authoritative. The template has no browser database or
// local project folder journal. All writes retain the server CAS contract.
// A rejected write can resume after the same local manager signs in again.
// Keep the editor, the original request payload and its expected revision in place.
let pendingAccountLogin=null;
function reauthenticateForSave(){
 const account=document.querySelector('a[data-nsp-local-account]')?.dataset.nspLocalAccount;
 if(!account)return false;
 if(pendingAccountLogin)return pendingAccountLogin;
 const dialog=document.createElement('dialog');
 dialog.className='v13-dialog no-print';
 dialog.dir='rtl';
 dialog.setAttribute('aria-labelledby','nsp-reauth-title');
 dialog.innerHTML='<form method="post"><h3 id="nsp-reauth-title">ورود دوباره برای ذخیره</h3>'+
  '<p>برای ادامهٔ همین ذخیره، دوباره با حساب خود وارد شوید.</p>'+
  '<label>نام کاربری<input name="username" autocomplete="username" readonly></label>'+
  '<label>رمز عبور<input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>'+
  '<p role="status" aria-live="polite"></p><div class="toolbar">'+
  '<button type="submit" class="btn primary">ورود و ادامهٔ ذخیره</button>'+
  '<button type="button" class="btn" data-cancel>انصراف</button></div></form>';
 const form=dialog.querySelector('form'),password=form.elements.password;
 const submit=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
 const controller=new AbortController();
 form.elements.username.value=account;
 form.querySelector('[data-cancel]').onclick=()=>dialog.close('cancel');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  submit.disabled=true;
  status.textContent='در حال ورود…';
  try{
   const options={credentials:'same-origin',cache:'no-store',mode:'same-origin',redirect:'error',signal:controller.signal};
   const login=await fetch('./api/v1/auth/login',{...options,method:'POST',
    headers:{'Content-Type':'application/json','X-NSP-Write':'1'},
    body:JSON.stringify({userName:account,password:password.value})});
   if(!login.ok){
    status.textContent=login.status===429?'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.':
     login.status===401?'ورود تأیید نشد. رمز همین حساب را دوباره وارد کنید.':'سرور درخواست ورود را نپذیرفت.';
    return;
   }
   const response=await fetch('./api/v1/session',options);
   const session=response.ok?await response.json():null;
   if(session?.user!==account||session.role!=='manager'){
    status.textContent='دسترسی ذخیره برای این حساب تأیید نشد.';
    return;
   }
   if(dialog.open)dialog.close('resume');
  }catch{
   if(dialog.open)status.textContent='ورود تأیید نشد. اتصال به سرور را بررسی کنید.';
  }finally{
   password.value='';
   submit.disabled=false;
   if(dialog.open)password.focus();
  }
 };
 document.body.append(dialog);
 try{dialog.showModal();}catch{dialog.remove();return false;}
 password.focus();
 pendingAccountLogin=new Promise(resolve=>{
  dialog.addEventListener('close',()=>{
   controller.abort();
   password.value='';
   dialog.remove();
   pendingAccountLogin=null;
   resolve(dialog.returnValue==='resume');
  },{once:true});
 });
 return pendingAccountLogin;
}
const serverWorkspaceClient=window.NspWorkspaceApi.createWorkspaceClient(undefined,reauthenticateForSave);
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
 if(diskOperation!==null)throw Error('LOCAL_DISK_OPERATION_DISABLED');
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
V.diskWorkspaceReceipt=async()=>{throw Error('LOCAL_DISK_OPERATION_DISABLED');};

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
