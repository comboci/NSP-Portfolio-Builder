

(function(){
'use strict';
// V265 repository-project format is a disk transport, not a replacement for the
// app's validated image catalogue and server project registry.
const prefix='../../Image/';
const maxAsset=24*1024*1024,maxTotal=48*1024*1024;
const mimeByExt={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml'};
const extByMime={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'};
let busy=false;
const projectFolders=new Map(), originalImages=new Map();
function fail(message){throw Error(message)}
function safeFolder(name){
 const result=String(name||'Project').normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/\s+/g,'-').replace(/^[. -]+|[. -]+$/g,'').slice(0,90).replace(/[. -]+$/g,'');
 if(!result||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(result))return 'Project-'+(result||'NSP');
 return result;
}
function validFolder(name){
 return typeof name==='string'&&name.length>0&&name.length<=180&&!/[\\/:*?"<>|\u0000-\u001f]/.test(name)&&!/[. ]$/.test(name)&&name!=='.'&&name!=='..'&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
}
function imageName(path){
 if(typeof path!=='string'||!path.startsWith(prefix))fail('مسیر تصویر باید نسبت به پوشه پروژه و داخل Image باشد.');
 const name=path.slice(prefix.length);
 if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,180}\.(png|jpe?g|webp|gif|svg)$/i.test(name)||name.includes('..'))fail('مسیر تصویر غیرمجاز است: '+path);
 return name;
}
function fileMime(name){const m=mimeByExt[name.split('.').pop().toLowerCase()];if(!m)fail('نوع تصویر پشتیبانی نمی‌شود.');return m}
function arrays(payload){
 if(payload?.manifest?.requiredCapabilities?.some(cap=>!['illustrator-vector-path-v1','illustrator-positioned-text-v1','illustrator-vector-clip-v1','illustrator-design-space-v1','resume-map-v1','our-website-v1','structured-svg-v1','hotel-context-v1','managed-page-image-v1'].includes(cap)))fail('این پروژه به ابزار طراحی جدیدتری نیاز دارد.');
 if(payload?.app!=='NSP Portfolio Builder'||payload.kind!=='NSP-Project-Backup'||payload.schemaVersion!==2||!Array.isArray(payload.project?.data?.portfolios))fail('فایل، پروژه کامل NSP با Schema 2 نیست.');
 const privateImages=payload.project.data.imageLibrary??[],publicImages=payload.publicImages??[];
 if(!Array.isArray(privateImages)||!Array.isArray(publicImages))fail('کتابخانه تصاویر نامعتبر است.');
 const ids=new Set();
 for(const a of [...privateImages,...publicImages]){
  if(!a||typeof a.id!=='string'||!a.id||ids.has(a.id))fail('شناسه تصویر خالی یا تکراری است.');
  ids.add(a.id);
 }
 return [...privateImages,...publicImages];
}
function hasExternal(payload){return arrays(payload).some(a=>a.path!=null&&!a.src)}
function sameBytes(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i])}
function readDataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error||Error('خواندن تصویر ناموفق بود.'));reader.readAsDataURL(blob)})}
function loadImage(url){return new Promise((resolve,reject)=>{const image=new window.Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('فایل تصویر قابل رندر نیست.'));image.src=url})}
async function decodeImage(blob,name){
 const mime=fileMime(name),typed=new Blob([blob],{type:mime});
 if(!typed.size||typed.size>maxAsset)fail('حجم فایل تصویر نامعتبر است: '+name);
 const url=URL.createObjectURL(typed);
 try{
  const img=await loadImage(url),w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h||w>12000||h>12000||w*h>50000000)fail('ابعاد تصویر خارج از محدوده است: '+name);
  if(mime!=='image/svg+xml')return {src:await readDataURL(typed),width:w,height:h};
  // SVG is never inserted as HTML. Rasterization in image context preserves
  // compatibility with the existing PNG/JPEG/WebP/GIF-only image validator.
  const scale=Math.min(1,2400/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d');if(!ctx)fail('Canvas در دسترس نیست.');
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const src=canvas.toDataURL('image/png');
  if(!src.startsWith('data:image/png;base64,'))fail('تبدیل تصویر SVG ناموفق بود.');
  return {src,width:canvas.width,height:canvas.height};
 }finally{URL.revokeObjectURL(url)}
}
const managedUri=/^\/api\/v1\/assets\/([0-9a-f]{64})$/;
const portableManagedPrefix='nsp-zip-managed:';
const managedHolderId=sha=>'zip-managed-'+sha;
function managedPages(payload){
 const d=payload?.project?.data;
 return [...(d?.portfolios||[]).flatMap(p=>p.pages||[]),...(d?.pages||[])];
}
async function includeManagedPageImages(payload,load){
 const local=payload.project.data.imageLibrary??=([]);
 const assets=new Map(arrays(payload).map(a=>[a.id,a]));
 const checked=new Map();
 for(const p of managedPages(payload)){
  const match=typeof p.image==='string'&&p.image.match(managedUri);
  if(!match)continue;
  const sha=match[1],id=managedHolderId(sha);
  if(!checked.has(sha)){
   const loaded=await load(sha),source=dataBytes(loaded.src),prior=assets.get(id);
   if(await digest(source.bytes)!==sha)fail('هش تصویر مدیریت‌شده هنگام خروجی یکسان نیست.');
   if(prior){
    if(!local.includes(prior)||await digest(dataBytes(prior.src).bytes)!==sha)
     fail('شناسهٔ تصویر مدیریت‌شده با تصویر دیگری تداخل دارد.');
   }else{
    const holder={id,name:'ZIP managed '+sha.slice(0,8)+'.'+source.ext,src:loaded.src,width:loaded.width,height:loaded.height,catalogArchived:true};
    local.push(holder);assets.set(id,holder);
   }
   checked.set(sha,true);
  }
  p.image=portableManagedPrefix+sha;
 }
 if(checked.size)payload.manifest={...payload.manifest,requiredCapabilities:[...new Set([...(payload.manifest?.requiredCapabilities||[]),'managed-page-image-v1'])]};
}
async function restoreManagedPageImages(payload){
 const local=new Map((payload.project.data.imageLibrary||[]).map(a=>[a.id,a]));
 const checked=new Set();
 for(const p of managedPages(payload)){
  if(typeof p.image!=='string'||!p.image.startsWith(portableManagedPrefix))continue;
  const sha=p.image.slice(portableManagedPrefix.length);
  if(!/^[0-9a-f]{64}$/.test(sha))fail('شناسه تصویر مدیریت‌شده در ZIP معتبر نیست.');
  if(!checked.has(sha)){
   const holder=local.get(managedHolderId(sha));
   if(!holder||await digest(dataBytes(holder.src).bytes)!==sha)fail('اصل تصویر مدیریت‌شده از فایل ZIP تأیید نشد.');
   checked.add(sha);
  }
  p.image='/api/v1/assets/'+sha;
 }
}
function zipOriginalKey(source){
 if(!source||typeof source.path!=='string'||!/^[0-9a-f]{64}$/.test(source.sourceHash??'')||!/^[0-9a-f]{64}$/.test(source.runtimeHash??''))return null;
 return JSON.stringify([source.path,source.sourceHash,source.runtimeHash]);
}
async function hydrate(raw,readFile,convert=decodeImage,progress=null){
 const payload=JSON.parse(JSON.stringify(raw)),cache=new Map(),originals=new Map();
 const assets=arrays(payload);let total=0,done=0;
 for(const a of assets){
  if(progress)await progress(3,done++,assets.length,a.name||a.id);
  if(a.path==null){if(!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(a.src||''))fail('اصل تصویر در فایل پروژه موجود نیست: '+a.id);continue;}
  if(a.src)fail('تصویر نمی‌تواند هم‌زمان داده تعبیه‌شده و مسیر خارجی داشته باشد.');
  const name=imageName(a.path);
  if(!cache.has(name)){
   const blob=await readFile(name);
   if(!blob||typeof blob.size!=='number'||blob.size<=0||blob.size>maxAsset)fail('فایل تصویر موجود نیست یا حجم آن نامعتبر است: '+name);
   total+=blob.size;if(total>maxTotal)fail('حجم مجموع تصاویر پروژه بیش از حد مجاز است.');
   const decoded=await convert(blob,name);
   if(!/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(decoded.src||''))fail('تصویر خوانده نشد: '+name);
   const bytes=new Uint8Array(await blob.arrayBuffer());
   const sourceHash=await digest(bytes),runtimeHash=await digest(dataBytes(decoded.src).bytes);
   cache.set(name,{...decoded,blob,sourceHash,runtimeHash});
  }
  const {src,width,height,blob,sourceHash,runtimeHash}=cache.get(name);
  // repositorySource: source metadata, not image data; persist after refresh.
  a.repositorySource={path:prefix+name,sourceHash,runtimeHash};
  a.src=src;a.width=width;a.height=height;a.size=dataBytes(src).bytes.length;delete a.path;delete a.thumbnail;
  const originalKey=zipOriginalKey(a.repositorySource);if(originalKey&&!originals.has(originalKey))originals.set(originalKey,{name,blob});
 }
 await restoreManagedPageImages(payload);
 // Limit the expanded transport too, including repeated Base64 image data.
 v290BackupJSONBlob(JSON.stringify(payload));
 if(progress)await progress(3,assets.length,assets.length);
 return {payload,originals};
}
function dataBytes(src){
 const m=String(src||'').match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/i);
 if(!m)fail('داده اصلی تصویر برای ذخیره موجود نیست.');
 const raw=atob(m[2]),bytes=new Uint8Array(raw.length);
 if(!raw.length||raw.length>maxAsset)fail('حجم تصویر برای ذخیره نامعتبر است.');
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return {bytes,ext:extByMime[m[1].toLowerCase()]};
}
async function digest(bytes){return globalThis.NspSha256.hex(bytes);}
async function pack(raw,sourceMap=originalImages,hash=digest,readOriginal=null,progress=null){
 const payload=JSON.parse(JSON.stringify(raw)),files=new Map(),srcCache=new Map();
 const assets=arrays(payload);let total=0,done=0,svgFallbackCount=0;
 for(const a of assets){
  if(progress)await progress(5,done++,assets.length,a.name||a.id);
  const source=a.repositorySource,originalKey=zipOriginalKey(source);
  let entries=srcCache.get(a.src);if(!entries){entries=new Map();srcCache.set(a.src,entries)}
  let file=entries.get(originalKey);
  if(!file){
   const {bytes,ext}=dataBytes(a.src);
   const original=originalKey?sourceMap.get(originalKey):null;
   if(original&&original.blob.size>0&&original.blob.size<=maxAsset&&await digest(bytes)===source.runtimeHash){
    const name=imageName(prefix+original.name),originalBytes=new Uint8Array(await original.blob.arrayBuffer());
    if(prefix+name===source.path&&await digest(originalBytes)===source.sourceHash)file={name,bytes:originalBytes};
   }
   if(!file){
    // Retain prior external originals only if both byte fingerprints match.
    // A missing or changed original falls back to a new content-named raster.
    if(readOriginal&&source&&typeof source.sourceHash==='string'&&typeof source.runtimeHash==='string'){
     try{
      const name=imageName(source.path);
      if(await digest(bytes)===source.runtimeHash){
       const old=await readOriginal(name);
       if(old&&old.size>0&&old.size<=maxAsset){
        const oldBytes=new Uint8Array(await old.arrayBuffer());
        if(await digest(oldBytes)===source.sourceHash)file={name,bytes:oldBytes};
       }
      }
     }catch(e){/* Invalid or unavailable original: export current image. */}
    }
    if(!file)file={name:'nsp-'+await hash(bytes)+'.'+ext,bytes};
    imageName(prefix+file.name);
   }
   if(!file.bytes.length||file.bytes.length>maxAsset)fail('حجم فایل تصویر نامعتبر است.');
   const existing=files.get(file.name);
   if(existing&&!sameBytes(existing,file.bytes))fail('تعارض نام تصویر؛ ذخیره متوقف شد.');
   if(!existing){total+=file.bytes.length;if(total>maxTotal)fail('حجم مجموع تصاویر بیش از حد مجاز است.');files.set(file.name,file.bytes)}
   entries.set(originalKey,file);
  }
  if(typeof source?.path==='string'&&/\.svg$/i.test(source.path)&&!/\.svg$/i.test(file.name))svgFallbackCount++;
  a.path=prefix+file.name;a.size=file.bytes.length;delete a.src;delete a.thumbnail;delete a.hash;delete a.repoImagePath;delete a.repositorySource;
 }
 const vectorRequirements=new Set(payload.manifest?.requiredCapabilities||[]);
 (function visit(value){if(!value||typeof value!=='object')return;if(value.type==='vectorPath')vectorRequirements.add('illustrator-vector-path-v1');if(value.svgData)vectorRequirements.add('structured-svg-v1');if(['iranResume','worldResume'].includes(value.type))vectorRequirements.add('resume-map-v1');if(value.type==='ourWebsite')vectorRequirements.add('our-website-v1');if(value.type==='hotelContext'||value.hotelContextId)vectorRequirements.add('hotel-context-v1');if(value.sourceTextLayout)vectorRequirements.add('illustrator-positioned-text-v1');if(value.vectorClips?.length)vectorRequirements.add('illustrator-vector-clip-v1');if(value.coordinateSpace)vectorRequirements.add('illustrator-design-space-v1');for(const item of Object.values(value))if(item&&typeof item==='object')visit(item);})(payload.project.data.portfolios);
 if(vectorRequirements.size)payload.manifest={...(payload.manifest||{}),requiredCapabilities:[...vectorRequirements]};
 payload.manifest={...(payload.manifest||{}),format:'NSP-Repository-Project',version:1,relativeImageRoot:prefix,pageCount:payload.project.data.portfolios.reduce((n,p)=>n+(p.pages||[]).length,0),imageCount:files.size};
 const json=JSON.stringify(payload,null,2)+'\n';
 if(/data:image\//i.test(json))fail('پروژه دارای تصویر تعبیه‌شده خارج از کتابخانه است؛ ابتدا آن را به المان تصویری تبدیل کنید.');
 if(progress)await progress(5,assets.length,assets.length);
 return {payload,json,files,svgFallbackCount};
}
function projectPayload(projectId){
 const project=v76ListProjects().find(p=>p.id===projectId);
 if(!project)fail('پروژه پیدا نشد.');
 const data=project.active?v76CoreSnapshot():v13Copy(project.data);
 for(const p of data.portfolios||[]){const definitions=window.V13.nsp.portableProfiles(p,state);if(definitions.length)p.nspDataProfiles=definitions;}
 delete data.globalQueries;
 for(const key of ['activeWorkspaceId','activeWorkspaceName','projectWorkspaces','globalTemplates','globalImageLibrary','globalImageAlbums','styleLibrary','templates','templateCategories','projectRegistryEmpty'])delete data[key];
 const shared=backupDependencies(data.portfolios||[],data.customComponents||[],data.imageLibrary||[]);
 for(const asset of shared.publicImages){
  const original=(state.globalImageLibrary||[]).find(a=>a.id===asset.id);
  if(original?.repositorySource)asset.repositorySource=v13Copy(original.repositorySource);
 }
 const known=new Set([...(data.imageLibrary||[]),...shared.publicImages].map(a=>a.id));
 if([...v111AssetIds(data)].some(id=>!known.has(id)))fail('اصل یکی از تصاویر پروژه در دسترس نیست.');
 return {app:'NSP Portfolio Builder',kind:'NSP-Project-Backup',schemaVersion:2,appVersion:window.V13.appVersion,project:{workspaceId:project.id,name:project.name,data},...shared};
}

function normalizeName(n){return String(n||'').trim().normalize('NFKC').toLowerCase()}
// Optional additive Schema 2 metadata. Absence is supported for older files.
function v291ProjectFileId(project){
 const id=project?.workspaceId;
 if(id===undefined)return null;
 if(typeof id!=='string'||!id||id.length>200||/[\s\x00-\x1f\x7f]/.test(id))
  fail('شناسه پروژه در فایل معتبر نیست.');
 return id;
}
function v277ResolveImportProject(payload,projects){
 const name=String(payload.project.name||payload.project.data.title||'پروژه محلی');
 const id=v291ProjectFileId(payload.project);
 const rows=payload.project.data.portfolios;
 const ids=new Set(rows.map(p=>p?.id));
 if(ids.size!==rows.length||rows.some(p=>typeof p?.id!=='string'||!p.id))
  fail('شناسه‌های پورتفولیو در فایل یکتا و معتبر نیستند.');
 const sameName=projects.filter(p=>normalizeName(p.name)===normalizeName(name));
 const matches=projects.filter(p=>id&&p.id===id);
 if(matches.length>1)fail('چند پروژه با شناسه یکسان وجود دارد؛ ورود متوقف شد.');
 if(sameName.length>1)fail('چند پروژه هم‌نام وجود دارد؛ ابتدا نام پروژه‌های موجود را از هم متمایز کنید.');
 if(id){
  const exact=matches[0];
  if(sameName.some(p=>p!==exact))fail('نام پروژه یکسان ولی شناسه متفاوت است؛ پروژه موجود جایگزین نشد.');
  return exact||null;
 }
 const exact=sameName[0];
 const overlaps=p=>(p.data.portfolios||[]).some(pf=>ids.has(pf.id));
 if(exact){
  // Older Copy created a different name with the same portfolio IDs. Require
  // the original name AND portfolio evidence; name alone is not ownership.
  if(overlaps(exact)||(!(exact.data.portfolios||[]).length&&!(exact.data.pages||[]).length))return exact;
  fail('نام پروژه یکسان ولی شناسه متفاوت است. برای حفاظت از پروژه موجود، ابتدا نام آن را تغییر دهید.');
 }
 if(projects.some(overlaps))fail('شناسه پورتفولیو مشترک است اما نام پروژه قدیمی تطابق ندارد؛ جایگزینی انجام نشد.');
 return null;
}
// Same display name does not establish ownership of the existing workspace.
function v418DistinctZipNameConflict(payload,projects){
 const id=v291ProjectFileId(payload.project);
 if(!id||projects.some(p=>p.id===id))return null;
 const name=String(payload.project.name||payload.project.data.title||'پروژه محلی');
 const matches=projects.filter(p=>normalizeName(p.name)===normalizeName(name));
 return matches.length===1?name:null;
}
function v418CheckDistinctZipName(value,projects){
 const next=String(value||'').trim(),normalized=normalizeName(next);
 if(!normalized||next.length>160||/[\p{Cc}\p{Zl}\p{Zp}]/u.test(next))return {error:'نام معتبر و غیرخالی وارد کنید (حداکثر ۱۶۰ نویسه).'};
 if(projects.some(p=>normalizeName(p.name)===normalized))return {error:'این نام قبلاً استفاده شده است؛ نام دیگری برای فایل ورودی بنویسید.'};
 return {name:next};
}
function v277PrepareOpen(payload,owner){
 if(!canApplyBackupImport(owner))return null;
 const core=v13Copy(payload.project.data);
 const name=String(payload.project.name||core.title||'پروژه محلی');
 const duplicate=v277ResolveImportProject(payload,v76ListProjects());
 for(const k of ['projectWorkspaces','activeWorkspaceId','activeWorkspaceName','globalTemplates','globalImageLibrary','globalImageAlbums','styleLibrary'])delete core[k];
 const privateRemap=new Map(),globalIds=new Set((state.globalImageLibrary||[]).map(a=>a.id));
 for(const asset of core.imageLibrary||[])if(globalIds.has(asset.id))privateRemap.set(asset.id,uid());
 const shared=importBackupDependencies(payload,core.portfolios,core.customComponents||[],core.imageLibrary||[],privateRemap);
 for(const p of core.portfolios||[]){
  const definitions=window.V13.nsp.portableProfiles(p,core,{preferLocal:true});
  if(definitions.length)p.nspDataProfiles=definitions;
 }
 delete core.globalQueries;
 shared.globalQueries=window.V13.nsp.prepareImportedQueries(core.portfolios||[],state);
 for(const asset of core.imageLibrary||[])if(privateRemap.has(asset.id))asset.id=privateRemap.get(asset.id);
 for(const album of core.imageAlbums||[])album.imageIds=(album.imageIds||[]).map(id=>privateRemap.get(id)||id);
 core.globalImageAlbums=v13Copy(state.globalImageAlbums||[]);
 if(duplicate){
  if(core.activeWorkspaceCreator==null){
   core.activeWorkspaceCreator=duplicate.createdBy??duplicate.data.activeWorkspaceCreator;
   core.activeWorkspaceCreatorKind=duplicate.createdBy!=null?duplicate.createdByKind:duplicate.data.activeWorkspaceCreatorKind;
  }
  core.activeWorkspaceCreatedAt??=duplicate.createdAt??duplicate.data.activeWorkspaceCreatedAt;
 }
 if(!shared.templateCategories.length)delete shared.templateCategories;
 const target=v13NormalizeProject(Object.assign(core,shared));
 const original=state,oldSelected=selected;
 const registry=state.projectWorkspaces.filter(p=>p.id!==duplicate?.id);
 if(state.projectRegistryEmpty!==true&&state.activeWorkspaceId!==duplicate?.id)registry.push({id:state.activeWorkspaceId,name:state.activeWorkspaceName,createdBy:state.activeWorkspaceCreator,createdByKind:state.activeWorkspaceCreatorKind,createdAt:state.activeWorkspaceCreatedAt,data:v76CoreSnapshot()});
 target.projectRegistryEmpty=false;target.activeWorkspaceId=duplicate?.id||v291ProjectFileId(payload.project)||uid();target.activeWorkspaceName=name;target.projectWorkspaces=registry;

  return {original,oldSelected,target,duplicate,owner,revision:window.V13.workspaceRevision,ownerPayload:JSON.stringify(owner),committed:false};
}
function v277PlanCurrent(plan){
  return !!plan&&canApplyBackupImport(plan.owner)&&window.V13.workspaceRevision===plan.revision&&JSON.stringify(plan.owner)===plan.ownerPayload;
}
async function v277CommitOpen(plan,diskOperation=null,nativeZip=false){
 if(!v277PlanCurrent(plan))fail('پروژه در زمان ورود تغییر کرده است؛ دوباره اقدام کنید.');
 const {original,oldSelected,target}=plan,V=window.V13;
 state=target;selected=state.pages[0]?.id||null;
 let outcome;
 try{outcome=nativeZip&&!plan.duplicate?await V.persistWorkspaceMutation(diskOperation,null,{targetProjectId:target.activeWorkspaceId}):
  await V.persistWorkspaceMutation(diskOperation);}
 catch(error){outcome={state:'UNKNOWN',message:String(error?.message||error),canRollback:false};}
 if(outcome.state!=='COMMITTED'){
   if(state===target&&outcome.canRollbackNow?.()){
   state=original;selected=oldSelected;
   try{render();}catch(error){console.warn('[NSP] Open rollback UI failed.',error);}
  }else{
    V.blockMutationRecovery?.('وضعیت ثبت ورود نامطمئن است؛ دادهٔ حافظه را حفاظت کنید. ذخیره مجدد تا تعیین تکلیف مسدود است.');
    if(state===target){try{v13ResetEditorContext(true);}catch(error){console.warn('[NSP] Context recovery failed.',error);}}
   }
   if(state===original&&outcome.state==='REJECTED')V.blockMutationRecovery?.('ثبت پروژه جایگزین رد شد؛ بازپخش همان Scope روی پروژه قبلی مجاز نیست.');
   throw Error((state===original?'ورود ثبت نشد؛ وضعیت قبلی بازگردانده شد.':'نتیجه ورود مشخص نیست؛ بازگردانی حدسی انجام نشد.')+' '+String(outcome.message||''));
 }
 // The journal receipt is written atomically with the browser workspace.
 plan.committed=true;
 if(state!==target||V.saveBlocked){
  V.blockMutationRecovery?.('ورود در پایگاه ثبت شد ولی مالکیت یا نمایش فعلی نیازمند بازخوانی است.');
  throw Error('ورود ثبت شد؛ رابط باید بازخوانی شود.');
 }
 try{
  v13ResetEditorContext(true);V.media?.clearLibraryHistory?.();v77ExpandedProjects.add(target.activeWorkspaceId);if(await go('v76projects')===false)throw Error('نمایش فهرست پروژه‌ها کامل نشد.');render();
  const missing=(target.imageLibrary||[]).filter(a=>a.missingOriginal===true);if(missing.length)alert(missing.length+' تصویر قدیمی با جای‌نگهدار مشخص شده است.');
 }catch(error){
  V.blockMutationRecovery?.('ورود در پایگاه ثبت شد اما نمایش کامل نشد؛ پس از حفاظت داده بارگذاری مجدد کنید.');
  throw Error('ورود ثبت شد، نمایش کامل نشد: '+String(error?.message||error));
 }
 return true;
}
async function openProjectFile(file,owner){
 await vPb03AssertClear();
 const raw=await v111ReadBackup(file).catch(error=>{
  // A browser parser message may contain raw file content and is not localized.
  // Keep the diagnostic cause, but present the stable, user-safe syntax error.
  if(error instanceof SyntaxError)throw Error('محتوای JSON معتبر نیست.',{cause:error});
  throw error;
 });
 if(hasExternal(raw))fail('این فایل قدیمی به تصاویر بیرونی وابسته است؛ فایل مستقل نسخه ۲۶۸ یا جدیدتر را انتخاب کنید.');
 const {payload}=await hydrate(raw,()=>fail('تصویر باید داخل JSON باشد.'));
 const plan=v277PrepareOpen(payload,owner);
 if(!plan)return false;
 if(plan.duplicate&&!confirm('پروژه «'+plan.duplicate.name+'» در برنامه وجود دارد. نسخه فایل جایگزین شود؟ تغییرات و منابع خصوصی پروژه فعلی جایگزین خواهند شد.'))return false;
 return v277CommitOpen(plan);
}

async function openRepositoryZip(file,owner){
 await vPb03AssertClear();
 if(!canApplyBackupImport(owner))return false;
 if(!file.size||file.size>64*1024*1024)fail('حجم فایل ZIP پروژه نامعتبر است.');
 const response=await window.fetch('./api/v1/transport/zip/import',{
  method:'POST',headers:{'Content-Type':'application/zip','X-NSP-Write':'1'},body:file
 });
 if(!response.ok)fail('سرور نتوانست فایل ZIP پروژه را اعتبارسنجی کند.');
 const decoded=await response.json();
 if(typeof decoded?.projectJson!=='string'||!decoded.images||typeof decoded.images!=='object'||Array.isArray(decoded.images))
  fail('پاسخ بررسی ZIP پروژه نامعتبر است.');
 const raw=JSON.parse(decoded.projectJson);
 const {payload,originals}=await hydrate(raw,name=>{
  if(!Object.hasOwn(decoded.images,name))fail('اصل تصویر در فایل ZIP موجود نیست.');
  const encoded=decoded.images[name];
  if(typeof encoded!=='string'||encoded.length>Math.ceil(maxAsset/3)*4)fail('حجم تصویر ZIP نامعتبر است.');
  const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));
  return new Blob([bytes],{type:fileMime(name)});
 });
 // Restore the explicit incoming-name choice for a new ID with one name
 // conflict. Keep all existing-ID and ambiguous multi-match guards intact.
 const conflict=v418DistinctZipNameConflict(payload,v76ListProjects());
 const chooseName=window.V13?.ui?.promptAsync;
 if(conflict&&typeof chooseName==='function'){
  const revision=window.V13.workspaceRevision,ownerPayload=JSON.stringify(owner);
  while(true){
   const next=await chooseName('نام جدید پروژهٔ ورودی','',{localizedMessage:{
    fa:'پروژه‌ای همنام با شناسه متفاوت وجود دارد. نام جدید فقط برای فایل ورودی است؛ پروژه موجود تغییر نمی‌کند.',
    en:'A project with the same name but a different ID already exists. Enter a new name for the incoming file only; the existing project will not change.'}});
   if(next==null)return false;
   if(!canApplyBackupImport(owner)||window.V13.workspaceRevision!==revision||JSON.stringify(owner)!==ownerPayload)
    fail('پروژه در زمان ورود تغییر کرده است؛ دوباره اقدام کنید.');
   const result=v418CheckDistinctZipName(next,v76ListProjects());
   if(!result.name){alert(result.error);continue;}
   payload.project.name=result.name;delete payload.project.data.pbDefaultName;
   break;
  }
 }
 const plan=v277PrepareOpen(payload,owner);
 if(!plan)return false;
 if(plan.duplicate){
  const message='پروژه «'+plan.duplicate.name+'» در برنامه وجود دارد. نسخه فایل جایگزین شود؟ تغییرات و منابع خصوصی پروژه فعلی جایگزین خواهند شد.';
  const ask=window.V13?.ui?.confirmAsync;
  if(!(typeof ask==='function'?await ask(message):confirm(message)))return false;
 }
 if(!await v277CommitOpen(plan))return false;
 for(const [src,original] of originals)originalImages.set(src,original);
 return true;
}
function selectRepositoryFile(zipOnly=false){
 if(busy||!v76ValidateCanSwitch())return;
 const owner=state,input=document.createElement('input');
 input.type='file';input.accept=zipOnly?'.zip,application/zip':'.json,.zip,application/json,application/zip';
 input.hidden=true;document.body.appendChild(input);
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];input.remove();if(!file||busy)return;
  busy=true;
  try{
   if(zipOnly||/\.zip$/i.test(file.name))await openRepositoryZip(file,owner);
   else await openProjectFile(file,owner);
  }catch(e){alert('ورود پروژه انجام نشد: '+String(e?.message||e));}
  finally{busy=false;}
 },{once:true});
 input.addEventListener('cancel',()=>input.remove(),{once:true});input.click();
}
function openRepository(){return selectRepositoryFile();}
function chooseRepositoryZip(){return selectRepositoryFile(true);}
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const v of bytes)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function zipParts(files){
 const parts=[],central=[],enc=new TextEncoder();let offset=0,centralSize=0;
 if(files.size>65535)fail('تعداد فایل‌های ZIP بیش از حد مجاز است.');
 for(const [name,bytes] of files){
  const n=enc.encode(name),crc=crc32(bytes),l=new Uint8Array(30),v=new DataView(l.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,0x21,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,n.length,true);
  parts.push(l,n,bytes);
  const c=new Uint8Array(46),d=new DataView(c.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,0x21,true);d.setUint32(16,crc,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);
  central.push(c,n);centralSize+=c.length+n.length;offset+=l.length+n.length+bytes.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.size,true);e.setUint16(10,files.size,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return [...parts,...central,end];
}
function downloadZip(folder,packed){
 if(!validFolder(folder)||!packed?.files||typeof packed.json!=='string')fail('بسته خروجی پروژه معتبر نیست.');
 // Same limits as readRepositoryZip, so an exported archive can be imported again.
 if(packed.payload?.manifest?.imageCount!==packed.files.size)fail('تعداد تصاویر بسته با فهرست پروژه یکسان نیست.');
 const files=new Map([['project file/'+folder+'/project.json',new TextEncoder().encode(packed.json)],...[...packed.files].map(([name,bytes])=>['Image/'+name,bytes])]);
 if(files.size>1200)fail('تعداد فایل‌های ZIP بیشتر از سقف ورود پروژه است.');
 const blob=new Blob(zipParts(files),{type:'application/zip'});
 if(blob.size>64*1024*1024)fail('حجم ZIP از سقف قابل ورود مجدد (۶۴ مگابایت) بیشتر است.');
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='NSP_Project_'+folder+'_V'+window.V13.appVersion+'.zip';
 try{document.body.appendChild(a);a.click();}
 finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 return true;
}
async function saveRepository(projectId){
 if(busy||!v76ValidateCanSwitch())return;const owner=state;busy=true;
 try{const raw=projectPayload(projectId);
  for(const a of arrays(raw)){if(!a.src)fail('داده تصویر موجود نیست: '+a.name);dataBytes(a.src);delete a.path;delete a.repositorySource;}
  raw.manifest={format:'NSP-Embedded-Project',version:1,pageCount:raw.project.data.portfolios.reduce((n,p)=>n+p.pages.length,0),imageCount:arrays(raw).length};
  v290BackupJSONBlob(JSON.stringify(raw,null,2));
  if(!canApplyBackupImport(owner))return;await v237SaveBackupJSON(raw,'project.json');
 }catch(e){if(e?.name!=='AbortError')alert('ذخیره پروژه انجام نشد: '+String(e?.message||e))}finally{busy=false}
}
window.v265OpenRepository=openRepository;
window.v265SaveRepository=saveRepository;
// Pure transport helpers are also exercised by the repository validation script.
window.V265RepositoryTransport={imageName,safeFolder,validFolder,hasExternal,hydrate,pack,zipParts,crc32};
// V268: import a self-contained project ZIP produced by downloadZip().
// Parse the archive before changing application state; images are resolved
// through the existing hydrate / project import / library persistence flow.
// Server CAS is the authoritative concurrency mechanism. No browser filesystem journal.
window.V13.guardWorkspaceWrite=async function(operation,expectedRevision,write){
 if(operation!==null&&operation!==undefined)throw Error('LOCAL_DISK_OPERATION_DISABLED');
 return write(null);
};
async function vPb03AssertClear(){return;}
window.V13.requireNoPendingDiskOperation=vPb03AssertClear;
function v276ProjectStamp(p){
 return JSON.stringify({name:p.name,portfolios:p.data.portfolios||[],images:p.data.imageLibrary||[],albums:p.data.imageAlbums||[],components:p.data.customComponents||[]});
}
// V348: the deletion status lives outside #app so the project list may be
// re-rendered without destroying it. Phase counts reflect completed milestones,
// not guessed time/byte percentages. Do not interrupt a destructive transaction.
let v348DeleteActive=false;
function v348YieldPaint(){
 return new Promise(resolve=>{
  let done=false,frame=0,second=0,timer;
  const finish=()=>{
   if(done)return;done=true;
   clearTimeout(timer);
   if(frame)cancelAnimationFrame(frame);
   if(second)cancelAnimationFrame(second);
   resolve();
  };
  timer=setTimeout(finish,120); // background/hidden tabs may suspend animation frames
  if(typeof requestAnimationFrame==='function')
   frame=requestAnimationFrame(()=>{second=requestAnimationFrame(finish);});
 });
}
function v348CreateDeleteProgress(){
 const dialog=document.createElement('dialog');
 dialog.dir='rtl';dialog.className='no-print';
 dialog.setAttribute('data-nsp-delete-progress','');
 dialog.setAttribute('aria-labelledby','v348-delete-title');
 dialog.setAttribute('aria-describedby','v348-delete-stage');
 dialog.style.cssText='width:min(92vw,540px);max-width:92vw;box-sizing:border-box;padding:22px;border:1px solid #b7cbd4;border-radius:12px;background:white;color:#152638;box-shadow:0 12px 45px #142b3c33;font:14px/1.65 Tahoma,Arial,sans-serif;';
 const title=document.createElement('h3');title.id='v348-delete-title';title.textContent='حذف پروژه';title.style.cssText='margin:0 0 12px;font-size:18px';
 const stage=document.createElement('p');stage.id='v348-delete-stage';stage.setAttribute('role','status');stage.style.cssText='font-weight:bold;margin:0 0 8px';stage.textContent='مرحله ۱ از ۸ — شروع و مجوز دسترسی';
 const bar=document.createElement('progress');bar.max=8;bar.value=0;bar.setAttribute('aria-label','مراحل تکمیل‌شدهٔ حذف پروژه');bar.style.cssText='display:block;width:100%;height:18px;accent-color:#087b80';
 const detail=document.createElement('p');detail.style.cssText='min-height:44px;margin:12px 0 6px;overflow-wrap:anywhere;white-space:pre-wrap';detail.textContent='درخواست دسترسی به پوشه پروژه آغاز شد.';
 const elapsed=document.createElement('p');elapsed.style.cssText='color:#586c76;font-size:12px;margin:0 0 12px';
 const close=document.createElement('button');close.type='button';close.className='btn primary';close.textContent='بستن';close.disabled=true;
 dialog.append(title,stage,bar,detail,elapsed,close);
 let done=false,result=null,lastPaint=performance.now(),timer=0;
 const began=lastPaint;
 const clock=()=>{elapsed.textContent='زمان سپری‌شده: '+Math.floor((performance.now()-began)/1000).toLocaleString('fa-IR')+' ثانیه';};
 clock();
 close.addEventListener('click',()=>{if(done)dialog.close();});
 dialog.addEventListener('cancel',event=>{if(!done)event.preventDefault();});
 dialog.addEventListener('close',()=>{clearInterval(timer);dialog.remove();});
 document.body.append(dialog);
 try{dialog.showModal();}catch(error){dialog.remove();throw error;}
 timer=setInterval(clock,1000);
 return {
  async step(index,label,message=''){
   stage.textContent='مرحله '+(index+1).toLocaleString('fa-IR')+' از ۸ — '+label;
   bar.value=index;detail.textContent=message;clock();
   await v348YieldPaint();lastPaint=performance.now();
  },
  async scan(count,name){
   detail.textContent='پوشه‌های بررسی‌شده: '+count.toLocaleString('fa-IR')+'\nدر حال بررسی: '+name;
   if(performance.now()-lastPaint>=80){await v348YieldPaint();lastPaint=performance.now();}
  },
  note(kind,message){result={kind,message};},
  finish(ok){
   if(done)return;done=true;clearInterval(timer);clock();
   const final=result||{kind:ok?'success':'error',message:ok?'حذف تأیید شد.':'حذف کامل تأیید نشد؛ وضعیت ذخیره و پیام‌های قبلی را بررسی کنید.'};
   const labels={success:'حذف پروژه تکمیل شد',cancelled:'حذف پروژه لغو شد',partial:'حذف ناقص؛ بررسی لازم است',error:'حذف پروژه تأیید نشد'};
   title.textContent=labels[final.kind]||labels.error;
   stage.textContent=final.kind==='success'?'تمام مراحل لازم تأیید شد.':'عملیات پایان یافته است؛ نتیجه را بررسی کنید.';
   if(final.kind==='success')bar.value=bar.max;
   bar.style.accentColor=final.kind==='success'?'#087b80':final.kind==='cancelled'?'#64748b':'#b45309';
   detail.textContent=final.message;close.disabled=false;close.focus();
  }
 };
}
function v348DeleteNotice(progress,kind,message){
 if(progress)progress.note(kind,message);
 else if(kind!=='success'&&kind!=='cancelled')alert(message);
}
// V280: progress reports completed work, not an estimated timer.
const v280ImportStages=['ارسال فایل ZIP به سرور','دریافت نتیجه استخراج و CRC سرور','آماده‌سازی تصاویر','اعتبارسنجی پروژه و وابستگی‌ها','آماده‌سازی و تأیید جایگزینی','کنترل Revision پیش از ثبت','ثبت تراکنشی پایگاه داده و بازگشت به فهرست'];
function v280ProgressDialog(fileName){
 const dialog=document.createElement('dialog');
 dialog.className='v280-zip-progress no-print';dialog.dir='rtl';dialog.dataset.pbZipImportProgress='';dialog.setAttribute('aria-labelledby','v280-zip-title');
 dialog.innerHTML='<h3 id="v280-zip-title">در حال ورود پروژه ZIP</h3><p class="v280-zip-file" data-v280-file></p><div class="v280-zip-step" data-v280-step></div><progress max="7" value="0" aria-label="مراحل تکمیل‌شده ورود پروژه" data-v280-overall></progress><p data-v280-label role="status" aria-live="polite"></p><progress aria-label="پیشرفت مرحله جاری" data-v280-current></progress><p class="muted" data-v280-detail></p><p class="muted" data-pb-zip-progress-hint>لطفاً تا ثبت نهایی پروژه پنجره برنامه را نبندید.</p>';
 const node=k=>dialog.querySelector('[data-v280-'+k+']');
 node('file').textContent=String(fileName||'project.zip');
 const overall=node('overall'),current=node('current'),step=node('step'),label=node('label'),detail=node('detail');
 let closed=false,lastStage=0,lastPaint=0;
 const yieldPaint=()=>new Promise(resolve=>setTimeout(resolve,16));
 dialog.addEventListener('cancel',e=>e.preventDefault());
 document.body.appendChild(dialog);
 try{dialog.showModal();}catch(e){dialog.remove();throw e;}
 async function update(stage,done=null,total=null,item=''){
  if(closed)return;
  const n=Math.max(1,Math.min(7,Number(stage)||1)),changed=n!==lastStage;
  lastStage=n;overall.value=n-1;
  step.textContent='مرحله '+n+' از ۷';
  label.textContent=v280ImportStages[n-1];
  const counted=Number.isFinite(done)&&Number.isFinite(total)&&total>=0;
  if(counted){current.max=Math.max(1,total);current.value=total===0?1:Math.min(total,Math.max(0,done));}
  else current.removeAttribute('value');
  detail.textContent=(counted?done+' از '+total+' مورد تکمیل‌شده':'')+(item?(counted?' — ':'')+String(item):'');
  const now=Date.now();
  if(changed||now-lastPaint>=50||(counted&&done===total)){
   lastPaint=now;await yieldPaint();
  }
 }
 async function success(){
  if(closed)return;
  overall.value=7;current.max=1;current.value=1;step.textContent='۷ از ۷ مرحله تکمیل شد';
  label.textContent='پروژه با موفقیت اضافه شد.';detail.textContent='در حال نمایش لیست پروژه‌ها';
  await new Promise(resolve=>setTimeout(resolve,450));
 }
 async function confirmReplacement(message){
  if(closed)return false;
  // A native progress dialog must not block the host's confirmation surface.
  if(dialog.open)dialog.close();
  const accepted=await confirm(message);
  if(accepted&&!closed)dialog.showModal();
  return accepted;
 }
 async function chooseDistinctName(existing,validate){
  if(closed||!dialog.open)return null;
  const form=document.createElement('form'),legend=document.createElement('label'),input=document.createElement('input');
  const msg=document.createElement('p'),error=document.createElement('p'),submit=document.createElement('button'),cancel=document.createElement('button');
  const previous=document.activeElement;
  form.dataset.v418ZipRename='';form.noValidate=true;
  msg.dataset.pbZipExistingName=String(existing);
  msg.textContent='پروژه‌ای با نام «'+existing+'» و شناسه‌ای متفاوت وجود دارد. پروژهٔ موجود بدون تغییر می‌ماند؛ نام تازه فقط برای فایل ورودی است.';
  legend.textContent='نام جدید پروژهٔ ورودی';input.type='text';input.maxLength=160;input.autocomplete='off';input.title='نام جدید پروژهٔ ورودی';
  error.id='v418-zip-rename-error';error.setAttribute('aria-live','polite');input.setAttribute('aria-describedby',error.id);
  submit.className='btn primary';submit.type='button';submit.textContent='ورود با نام جدید';
  cancel.className='btn';cancel.type='button';cancel.textContent='انصراف ورود ZIP';
  legend.append(input);form.append(msg,legend,error,submit,cancel);dialog.append(form);
  return new Promise(resolve=>{
   function finish(value){
    dialog.removeEventListener('cancel',escape);
    dialog.removeEventListener('close',cancelled);
    form.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(value);
   }
   function cancelled(){finish(null);}
   function escape(event){event.preventDefault();cancelled();}
   dialog.addEventListener('cancel',escape);dialog.addEventListener('close',cancelled);
   cancel.addEventListener('click',cancelled);
   input.addEventListener('input',()=>{error.textContent='';input.removeAttribute('aria-invalid');});
   function applyName(event){
    event.preventDefault();const result=validate(input.value);
    if(!result.name){error.textContent=result.error;input.setAttribute('aria-invalid','true');input.focus();return;}
    finish(result.name);
   }
   submit.addEventListener('click',applyName);
   form.addEventListener('submit',applyName);
   input.addEventListener('keydown',event=>{if(event.key==='Enter')applyName(event);});
   input.focus();
  });
 }
 function close(){
  if(closed)return;closed=true;
  if(dialog.open)dialog.close();dialog.remove();
 }
 return {update,success,close,confirmReplacement,chooseDistinctName};
}
// NSP:compose repository-bridge.js
function addZipImportButton(){
 const toolbar=document.querySelector('.v223-projects-bar .toolbar');
 const filePanel=tab==='file-actions'?document.querySelector('#app .panel'):null;
 const parent=toolbar||filePanel;
 if(parent&&!parent.querySelector('[data-v268-import-zip]')){
  const b=document.createElement('button');b.type='button';b.className='btn';
  b.dataset.v268ImportZip='1';b.textContent='ورود پروژه ZIP';
  b.title='ورود project.json و تصاویر نسبی از فایل ZIP بدون ساخت دستی لایه‌ها';
  parent.appendChild(b);
 }
}
document.addEventListener('click',function(e){
 if(!e.target.closest?.('[data-v268-import-zip]'))return;
 e.preventDefault();chooseRepositoryZip();
});
const v268PreviousRender=render;
render=function(){const result=v268PreviousRender.apply(this,arguments);addZipImportButton();return result;};
addZipImportButton();
})();
