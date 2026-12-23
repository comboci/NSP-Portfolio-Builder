// Server ZIP/delete paths retain the original V348 project validation and
// rendering. Explicit portable import/export remains; no project-folder permissions.
async function serverZipRequest(path,body,contentType=null){
 const headers={'X-NSP-Write':'1'};
 if(contentType)headers['Content-Type']=contentType;
 const response=await fetch('./api/v1/transport/zip/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers,body});
 if(!response.ok){
  let detail='';
  try{
   const type=response.headers.get('content-type')||'';
   if(type.includes('json')){
    const data=await response.json();
    const message=data?.message||data?.detail||data?.error||data?.title;
    if(typeof message==='string')detail=message;
   }else if(type.includes('text/plain'))detail=await response.text();
  }catch{/* Preserve HTTP status when the response is not readable. */}
  detail=detail.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,' ').trim().slice(0,1200);
  throw Error('ZIP server HTTP '+response.status+'؛ '+(detail||'فایل یا تنظیمات سرور را بررسی کنید.'));
 }
 return response;
}
function showServerZipError(title,error){
 const message=String(error?.message||error);
 // In-app RTL modal using the existing editor dialog styling. Keep all
 // server-provided strings as plain text, never markup.
 const dialog=document.createElement('dialog');
 if(typeof dialog.showModal!=='function'){alert(title+': '+message);return;}
 dialog.dir='rtl';dialog.className='v280-zip-progress no-print';dialog.dataset.pbZipTransportError='';
 dialog.setAttribute('aria-label',title);
 const heading=document.createElement('h3');heading.textContent=title;
 const detail=document.createElement('p');detail.textContent=message;
 detail.style.whiteSpace='pre-wrap';detail.style.overflowWrap='anywhere';detail.style.maxHeight='40vh';detail.style.overflow='auto';
 const form=document.createElement('form');form.method='dialog';
 const button=document.createElement('button');button.type='submit';button.textContent='تأیید';button.autofocus=true;
 form.append(button);dialog.append(heading,detail,form);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.appendChild(dialog);
 try{dialog.showModal();}catch{dialog.remove();alert(title+': '+message);}
}
async function serverReadZip(file,progress=null){
 if(!file||file.size<=0||file.size>64*1024*1024)fail('حجم ZIP نامعتبر است.');
 await progress?.(1);
 const result=await serverZipRequest('import',file,'application/zip');
 await progress?.(2);
 const data=await result.json();
 if(typeof data.projectJson!=='string'||!data.images||!Number.isInteger(data.entryCount))fail('پاسخ ZIP نامعتبر است.');
 const raw=JSON.parse(data.projectJson);arrays(raw);
 await progress?.(2,data.entryCount,data.entryCount);
 return {raw,readImage:async name=>{
  imageName(prefix+name);
  if(!Object.prototype.hasOwnProperty.call(data.images,name))fail('تصویر وابسته موجود نیست: '+name);
  const encoded=data.images[name];if(typeof encoded!=='string'||encoded.length>maxAsset*4/3+8)fail('تصویر نامعتبر است.');
  const binary=atob(encoded),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new Blob([bytes]);
 }};
}
async function serverImportZip(file,owner,progress,confirmReplacement,chooseDistinctName){
 await vPb03AssertClear();
 const zip=await serverReadZip(file,progress);
 await progress?.(3);
 const hydrated=await hydrate(zip.raw,zip.readImage,decodeImage,progress);
 await progress?.(4);
 if(!canApplyBackupImport(owner))return false;
 const clash=v418DistinctZipNameConflict(hydrated.payload,v76ListProjects());
 if(clash&&chooseDistinctName){
  const V=window.V13,revision=V.workspaceRevision,base=JSON.stringify(owner);
  const selected=await chooseDistinctName(clash,value=>v418CheckDistinctZipName(value,v76ListProjects()));
  if(!selected)return false;
  if(!canApplyBackupImport(owner)||V.workspaceRevision!==revision||JSON.stringify(owner)!==base)fail('Workspace تغییر کرده است.');
  const explicit=v418CheckDistinctZipName(selected,v76ListProjects());
  if(!explicit.name)fail(explicit.error);
  // Change metadata for this hydrated incoming project only. Preserve origin ID,
  // original archive bytes, all project content, and the existing entry.
  hydrated.payload.project.name=explicit.name;
 }
 const plan=v277PrepareOpen(hydrated.payload,owner);
 if(!plan)return false;
 await progress?.(5);
 if(plan.duplicate){
  const name=plan.target.activeWorkspaceName;
  const fa='پروژه «'+name+'» از ZIP جایگزین شود؟ پشتیبان‌های قبلی حفظ می‌شوند.';
  const message=window.V13.ui?.recoveryText?.(fa,'Replace the existing project “'+name+'” with the version from this ZIP? Previous backups will be kept.')??fa;
  const accepted=confirmReplacement?await confirmReplacement(message):await confirm(message);
  if(!accepted)return false;
 }
 if(!v277PlanCurrent(plan))fail('Workspace تغییر کرده است.');
 await progress?.(6);
 if(!v277PlanCurrent(plan))fail('Workspace تغییر کرده است.');
 await progress?.(7);
 const committed=await v277CommitOpen(plan,null,true);
 if(committed)for(const [src,entry] of hydrated.originals)originalImages.set(src,entry);
 return committed;
}
function chooseRepositoryZip(){
 if(busy||!v76ValidateCanSwitch())return;
 const V=window.V13;
 if(V.saveBlocked||V.saveError||V.persistencePending){alert('ابتدا وضعیت ذخیره را مشخص کنید.');return;}
 const owner=state;
 const input=document.createElement('input');input.type='file';input.accept='.zip,application/zip';input.hidden=true;
 document.body.appendChild(input);
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];input.remove();if(!file)return;
  let progress=null,error=null,acquired=false;
  try{
   if(busy||!canApplyBackupImport(owner))return;
   busy=true;acquired=true;progress=v280ProgressDialog(file.name);
   if(await serverImportZip(file,owner,progress.update,progress.confirmReplacement,progress.chooseDistinctName))await progress.success();
  }catch(e){error=e;}
  finally{progress?.close();if(acquired)busy=false;}
  if(error)showServerZipError('ورود ZIP تأیید نشد',error);
 },{once:true});
 input.addEventListener('cancel',()=>input.remove(),{once:true});
 try{input.click();}catch(e){input.remove();alert(String(e?.message||e));}
};
window.v268ImportRepositoryZip=chooseRepositoryZip;
window.V268ZipTransport={readRepositoryZip:serverReadZip,importRepositoryZip:(file,owner,_root,progress)=>serverImportZip(file,owner,progress)};
async function v345ExportProjectZip(projectId){
 const V=window.V13;
 if(busy||V.persistencePending||V.saveError||V.saveBlocked||V.diskOperationActive)return false;
 const owner=state,revision=V.workspaceRevision;
 busy=true;let dialog=null;
 try{
  dialog=document.createElement('dialog');dialog.dir='rtl';dialog.className='v280-zip-progress no-print';dialog.dataset.pbZipExportProgress='';
  const title=document.createElement('h3');title.textContent='خروجی پروژه ZIP';
  const status=document.createElement('p');status.setAttribute('role','status');
  const bar=document.createElement('progress');bar.max=3;bar.value=0;bar.setAttribute('aria-label','مراحل تکمیل‌شده خروجی پروژه');
  dialog.append(title,status,bar);dialog.addEventListener('cancel',e=>e.preventDefault());
  document.body.appendChild(dialog);dialog.showModal();
  status.textContent='آماده‌سازی پروژه و تصاویر';await v348YieldPaint();
  const raw=projectPayload(projectId);
  await includeManagedPageImages(raw,async sha=>{
   const scoped='./api/v1/projects/'+encodeURIComponent(projectId)+'/assets/'+sha;
   const response=await fetch(scoped,{credentials:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok)fail('اصل تصویر مدیریت‌شده در محدودهٔ این پروژه در دسترس نیست.');
   const content=await response.blob(),ext=extByMime[content.type];
   if(!ext||!content.size||content.size>maxAsset)fail('نوع یا حجم تصویر مدیریت‌شده معتبر نیست.');
   return decodeImage(content,'nsp-'+sha+'.'+ext);
  });
  const packed=await pack(raw,originalImages,digest,null,async(_stage,done,total,name)=>{
   status.textContent='آماده‌سازی تصاویر: '+done+' از '+total+(name?' — '+name:'');await v348YieldPaint();
  });
  const unchanged=()=>state===owner&&V.workspaceRevision===revision&&!V.persistencePending&&!V.saveError&&!V.saveBlocked;
  if(!unchanged())fail('پروژه هنگام تهیه خروجی تغییر کرده است.');
  if(packed.svgFallbackCount){
   dialog.close();
   const fa='اصل '+packed.svgFallbackCount+' تصویر SVG برای این خروجی در دسترس نیست. فایل ZIP از تصویرهای تخت‌شده استفاده می‌کند. برای حفظ فایل‌های اصلی، ZIP ورودی را نگه دارید. با این خروجی ادامه می‌دهید؟';
   const en='Original SVG files are unavailable for '+packed.svgFallbackCount+' image references. This ZIP will use raster copies instead. Keep the input ZIP to preserve the originals. Continue exporting?';
   const confirmed=typeof V.ui?.confirmAsync==='function'?await V.ui.confirmAsync(fa,{intent:'normal',localizedMessage:{fa,en}}):confirm(fa);
   if(!confirmed)return false;
   if(!unchanged())fail('پروژه هنگام تهیه خروجی تغییر کرده است.');
   dialog.showModal();
  }
  if(packed.payload?.manifest?.imageCount!==packed.files.size)fail('تعداد تصاویر نامعتبر است.');
  const folder=safeFolder(raw.project.name),form=new FormData();
  form.append('folder',folder);form.append('project',new Blob([packed.json],{type:'application/json'}),'project.json');
  for(const [name,bytes] of packed.files)form.append('image',new Blob([bytes]),name);
  bar.value=1;status.textContent='ساخت ZIP روی سرور';await v348YieldPaint();
  const response=await serverZipRequest('export',form);
  const blob=await response.blob();
  if(!blob.size||blob.size>64*1024*1024||!unchanged())fail('ZIP یا Revision خروجی تأیید نشد.');
  bar.value=2;status.textContent='بسته آماده است؛ شروع دریافت';await v348YieldPaint();
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='NSP_Project_'+folder+'_V'+V.appVersion+'.zip';
  try{document.body.appendChild(a);a.click();}
  finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  bar.value=3;return true;
 }catch(e){dialog?.remove();dialog=null;showServerZipError('خروجی ZIP تأیید نشد',e);return false;}
 finally{dialog?.remove();busy=false;}
};
window.v345ExportProjectZip=v345ExportProjectZip;
window.V13.deleteManagedProject=async function(id){
 const V=window.V13;
 if(busy||v348DeleteActive||!v76ValidateCanSwitch()||V.persistencePending||V.saveError||V.saveBlocked)return false;
 const project=v76ListProjects().find(p=>p.id===id);
 if(!project)return false;
 const owner=state,revision=V.workspaceRevision,ownerPayload=JSON.stringify(owner);
 busy=true;v348DeleteActive=true;let progress=null,ok=false;
 try{
  await vPb03AssertClear();
  const unchanged=()=>state===owner&&JSON.stringify(owner)===ownerPayload&&revision===V.workspaceRevision&&!V.persistencePending&&!V.saveError&&!V.saveBlocked;
  if(!unchanged())fail('Workspace تغییر کرده است.');
  // The React interaction guard rejects a confirmation behind another dialog.
  // Ask first; a progress dialog is only opened after the user has responded.
  const approved=await (typeof V.ui?.confirmAsync==='function'?V.ui.confirmAsync('پروژه «'+project.name+'» و صفحات آن از پایگاه داده حذف شوند؟ بکاپ‌ها و فایل‌های Asset مشترک حفظ می‌شوند.'):Promise.resolve(confirm('پروژه «'+project.name+'» و صفحات آن از پایگاه داده حذف شوند؟ بکاپ‌ها و فایل‌های Asset مشترک حفظ می‌شوند.')));
  progress=v348CreateDeleteProgress();
  if(!approved){progress.note('cancelled','کاربر حذف را تأیید نکرد.');return false;}
  await progress.step(0,'شروع','بررسی وضعیت Workspace سروری.');
  await progress.step(2,'شناسایی پروژه','شناسه پروژه در فهرست بررسی شد. فایل محلی حذف نمی‌شود.');
  await progress.step(3,'تأیید کاربر','حذف پروژه تأیید شد؛ تصاویر مشترک و بکاپ‌ها حفظ می‌شوند.');
  await progress.step(4,'آماده‌سازی','کنترل Revision و ثبت اتمیک حذف در پایگاه داده.');
  if(!unchanged())fail('Workspace تغییر کرده است.');
  await progress.step(5,'ثبت در '+V.storageLabel,'در انتظار تأیید تراکنش و CAS؛ این مرحله درصد زمانی ندارد.');
  if(!unchanged())fail('Workspace تغییر کرده است.');
  ok=await v276DeleteProjectRegistry(id,null,progress);
  if(!ok){progress.note('error','ثبت یا تکمیل رابط تأیید نشد؛ وضعیت ذخیره را بررسی کنید.');return false;}
  await progress.step(7,'تأیید نهایی','حذف تراکنشی پروژه و بازسازی فهرست تأیید شد.');
  progress.note('success','پروژه از پایگاه داده حذف شد؛ فایل‌های Asset و بکاپ‌ها حفظ شدند.');
  return true;
 }catch(e){v348DeleteNotice(progress,'error',String(e?.message||e));return false;}
 finally{busy=false;v348DeleteActive=false;progress?.finish(ok===true);}
};
