// Explicit server transport. The storage queue owns the revision and mutation
// receipts; this adapter never writes editor globals or overrides functions.
(function(root){
'use strict';
let pendingAccountLogin=null;
function reauthenticateForSave(){
 if(typeof root.V13?.hostServices?.reauthenticate==='function'&&root.V13.hostServices.hasReauthentication===true)return root.V13.hostServices.reauthenticate();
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

function planPage(previousPayload,payload,scope){
 const {projectId,portfolioId,pageId}=scope;
 const owner=root=>root.activeWorkspaceId===projectId?root:root.projectWorkspaces?.find(p=>p.id===projectId)?.data;
 const prior=owner(JSON.parse(previousPayload)),next=owner(JSON.parse(payload));
 const currentPage=next?.portfolios?.find(p=>p.id===portfolioId)?.pages?.find(p=>p.id===pageId);
 if(!prior||!currentPage)throw Error('INVALID_PAGE: مالکیت صفحه تأیید نشد.');
 if(JSON.stringify(prior.customComponents||[])!==JSON.stringify(next.customComponents||[]))return {kind:'full'};
 return {kind:'page',projectId,portfolioId,pageId,payload:JSON.stringify(currentPage)};
}
function create(workspaceKey,client=root.NspWorkspaceApi.createWorkspaceClient(undefined,reauthenticateForSave)){
 return Object.freeze({
  async open(){
   if(document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  },
  read:()=>client.read(),
  async request(store,method,...args){
   if(store==='projects'&&method==='get'&&args[0]===workspaceKey)return (await client.read()).payload;
   if(store==='backups'&&method==='getAll')return client.listBackups();
   if(store==='backups'&&method==='get')return client.readBackup(args[0]);
   throw Error('SERVER_UNSUPPORTED_STORAGE_OPERATION: '+store+'/'+method);
  },
  createBackup:(name,revision,rawOnly=false)=>client.createBackup(name,revision,rawOnly),
  write(revision,payload,deleteId,diskOperation=null,projectScope=null){
   if(diskOperation!==null)throw Error('LOCAL_DISK_OPERATION_DISABLED');
   if(projectScope&&deleteId)throw Error('INVALID_WORKSPACE: mixed project scope.');
   return deleteId?client.deleteProject(revision,deleteId,payload):projectScope?client.save(revision,payload,diskOperation,projectScope):client.save(revision,payload,diskOperation);
  },
  writePage(revision,plan){return client.savePage(revision,plan.projectId,plan.portfolioId,plan.pageId,plan.payload);}
 });
}
root.NspServerStorage=Object.freeze({create,planPage});
})(globalThis);
