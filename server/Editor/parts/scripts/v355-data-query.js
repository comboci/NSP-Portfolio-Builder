
/* V356: central named queries, typed source schemas and explicit project-party relations. */
(function(V){
 'use strict';
 const N=V.nsp,{make,btn,field,selector}=N,route='v355-data-profiles';
 const entities=[['projects','Projects'],['persons','Persons'],['companies','Companies']];
 const names={id:'ID',projectCode:'Project Code',projectName:'Project Name',propertyName:'Hotel / Property Name',portfolioExportName:'Portfolio Export Name',description:'Description',website:'Website',displayName:'Display Name',legalName:'Legal Name',countryId:'Country ID',countryCode:'Country Code',country:'Country',provinceId:'Province ID',province:'Province',cityId:'City ID',city:'City',hotelStars:'Hotel Stars',portfolioYear:'Portfolio Year',useInPortfolio:'Use in Portfolio',systemId:'Executed System'};
 const ops={eq:'Equals',ne:'Not equal',in:'In list',contains:'Contains',startsWith:'Starts with',gt:'Greater than',gte:'At least',lt:'Less than',lte:'At most',isNull:'Is empty',isNotNull:'Is not empty'};
 const fixedFields=['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','systemId'];
 const fa={id:'شناسه',projectCode:'کد پروژه',projectName:'نام پروژه',propertyName:'نام هتل / ملک',portfolioExportName:'نام خروجی رزومه',description:'توضیحات',country:'کشور',province:'استان',city:'شهر',hotelStars:'تعداد ستاره',portfolioYear:'سال رزومه',systemId:'سیستم‌های اجراشده',countryId:'شناسه کشور',cityId:'شناسه شهر',provinceId:'شناسه استان',countryCode:'کد کشور',useInPortfolio:'شرط قدیمی رزومه'};
 const verbs={eq:'برابر است با',ne:'مخالف است با',in:'یکی از',contains:'شامل (Like)',startsWith:'شروع می‌شود با',gt:'بزرگ‌تر از',gte:'بزرگ‌تر یا مساوی',lt:'کوچک‌تر از',lte:'کوچک‌تر یا مساوی',isNull:'خالی است',isNotNull:'خالی نیست'};
 const projected=k=>k==='systemId'?'executedSystems':k;
 const optionalDisplayFields=new Set(['portfolioExportName','description','website']);
 const idOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_.:-]{0,127}$/i.test(x);
 const only=(o,keys)=>Object.keys(o).every(k=>keys.includes(k));
 const globalQueries=(scope=state)=>scope?.globalQueries||[];
 const legacyProfiles=p=>p?.nspDataProfiles||[];
 const profiles=(p,scope=state)=>[...globalQueries(scope),...legacyProfiles(p).filter(x=>!globalQueries(scope).some(g=>g.id===x.id))];
 const profile=(p,id,scope=state)=>profiles(p,scope).find(x=>x.id===id);
 const allPortfolios=scope=>[...(scope?.portfolios||[]),...(scope?.projectWorkspaces||[]).flatMap(w=>w.data?.portfolios||[])];
 const bound=(id,scope=state)=>allPortfolios(scope).some(p=>(p.nspDataControls||[]).some(c=>c.sourceKind==='query'&&c.sourceProfileId===id));
 const validEntity=e=>entities.some(x=>x[0]===e);
 const textField=(v,cb,attrs={})=>{const n=make('input',{type:'text',value:v??'',...attrs});if(cb)n.oninput=()=>cb(n.value);return n;};
 const statusText=(el,t)=>{el.textContent=t;};
 const groupNode=()=>({logic:'and',children:[]});
 const clone=x=>JSON.parse(JSON.stringify(x));
 function checkFilter(node,depth=1,budget={count:0}){
  if(!node||typeof node!=='object'||Array.isArray(node)||++budget.count>40||depth>4)throw Error('Invalid or excessively complex data filter.');
  if(Object.hasOwn(node,'children')||Object.hasOwn(node,'logic')){
   if(!only(node,['logic','children'])||!['and','or'].includes(node.logic)||!Array.isArray(node.children)||!node.children.length||node.children.length>20)throw Error('Invalid data filter group.');
   node.children.forEach(x=>checkFilter(x,depth+1,budget));return;
  }
  if(!only(node,['field','operator','value'])||!Object.hasOwn(names,node.field)||!Object.hasOwn(ops,node.operator))throw Error('Invalid data filter field or operator.');
  if(['isNull','isNotNull'].includes(node.operator)){
   if(Object.hasOwn(node,'value')&&node.value!==null)throw Error('Null filters do not accept a value.');return;
  }
  const scalar=x=>typeof x==='boolean'||typeof x==='number'&&Number.isSafeInteger(x)||typeof x==='string'&&x.length>0&&x.length<=300;
  if(node.operator==='in'?!Array.isArray(node.value)||!node.value.length||node.value.length>20||!node.value.every(scalar):!scalar(node.value))throw Error('Invalid data filter value.');
 }
 const selectionKeys=['entity','filter','sort','descending','fields'];
 const selectedParts=x=>x.selections||[{entity:x.entity,filter:x.filter,sort:x.sort,descending:x.descending,fields:null}];
 const primaryPart=parts=>parts.find(s=>s.entity==='projects')||parts[0];
 // The equivalent JSON filter may be serialized with different property
 // ordering; preserve array/condition order, not object insertion order.
 const querySourceStamp=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);

 function validateSelection(x){
  if(!x||!only(x,selectionKeys)||!validEntity(x.entity)||!Object.hasOwn(names,x.sort)||typeof x.descending!=='boolean'||
     x.fields!=null&&(!Array.isArray(x.fields)||!x.fields.length||x.fields.length>100||new Set(x.fields).size!==x.fields.length||x.fields.some(k=>!Object.hasOwn(names,k))))throw Error('Invalid query selection.');
  if(x.filter!==null)checkFilter(x.filter);
 }
 function validateQueryArray(a,limit){
  const ids=new Set(),labels=new Set();
  if(!Array.isArray(a)||a.length>limit)throw Error('Invalid Saved Queries collection.');
  for(const x of a){
   if(!x||!only(x,['id','name','entity','revision','filter','sort','descending','selections','relationMode','relationLogic'])||!idOk(x.id)||!idOk(x.revision)||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||
    ids.has(x.id)||labels.has(x.name.trim().toLocaleLowerCase()))throw Error('Invalid or duplicate query.');
   const primary={entity:x.entity,filter:x.filter,sort:x.sort,descending:x.descending};
   validateSelection(primary);
   if(x.selections!==undefined){
    const parts=x.selections;
    if(!Array.isArray(parts)||!parts.length||parts.length>3||new Set(parts.map(s=>s?.entity)).size!==parts.length||!['separate','related'].includes(x.relationMode)||!['and','or'].includes(x.relationLogic))throw Error('Invalid query sources.');
    parts.forEach(validateSelection);
    const main=primaryPart(parts);
    if(['entity','filter','sort','descending'].some(k=>querySourceStamp(main[k])!==querySourceStamp(primary[k]))||
       x.relationMode==='related'&&(main.entity!=='projects'||parts.length<2))throw Error('Invalid query relationship.');
   }else if(x.relationMode!==undefined||x.relationLogic!==undefined)throw Error('Missing query selections.');
   ids.add(x.id);labels.add(x.name.trim().toLocaleLowerCase());
  }
 }
 function validateProfiles(p){if(p.nspDataProfiles!==undefined)validateQueryArray(p.nspDataProfiles,100);}
 function validateGlobalQueries(s){if(s.globalQueries!==undefined)validateQueryArray(s.globalQueries,500);}
 function validateContext(p,c,scope=state){
  if(c.sourceKind!==undefined&&!['query','legacy'].includes(c.sourceKind))throw Error('Invalid Hotel Context data source.');
  if(c.dataMode!==undefined&&!['static','live'].includes(c.dataMode))throw Error('Invalid Hotel Context data mode.');
  if(c.sourceKind==='query'&&c.sourceProfileId){
   const x=profile(p,c.sourceProfileId,scope);
   if(!x||x.entity!=='projects')throw Error('Hotel Context must reference a saved Projects query.');
  }
 }

 // V357: plan the entire migration before mutating any workspace. Query IDs and
 // revisions are retained unless two genuinely different definitions collide.
 const querySignature=x=>JSON.stringify(Object.fromEntries(Object.keys(x).filter(k=>k!=='id'&&k!=='name').sort().map(k=>[k,x[k]])),(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 // Reserve every legacy ID before allocating any collision aliases. Never
 // coalesce different logical IDs simply because their filter/revision match.
 // Short IDs get an unambiguous repeatable namespace; long IDs use bounded
 // fresh allocation when that namespace cannot fit the existing ID contract.
 function planLegacyMigration(scope,preferLocal=false,makeId=null){
  validateGlobalQueries(scope);
  const portfolios=allPortfolios(scope),next=clone(globalQueries(scope)),initial=new Map(next.map(x=>[x.id,x])),byId=new Map(initial),
   usedNames=new Set(next.map(x=>x.name.trim().toLocaleLowerCase())),aliases=new Map(),patches=[];
  const reserved=new Set();
  for(const p of portfolios){validateProfiles(p);for(const q of legacyProfiles(p))reserved.add(q.id);}
  let added=0,conflicts=0,moved=0;
  function add(old,collision){
   const item=clone(old);
   if(collision){
    conflicts++;
    const prefix='query-migrated-'+old.id.length+'-'+old.id+'-';
    let allocated=false;
    for(let i=1;i<=2000;i++){
     const proposed=makeId?makeId():prefix.length<=120?prefix+i:'query-'+uid();
     if(!idOk(proposed)||reserved.has(proposed))continue;
     const existing=byId.get(proposed);
     if(existing){
      if(!makeId&&prefix.length<=120&&querySignature(existing)===querySignature(old))return existing;
      continue;
     }
     item.id=proposed;allocated=true;break;
    }
    if(!allocated)throw Error('Cannot allocate a unique migrated query ID.');
   }
   let n=2;while(usedNames.has(item.name.trim().toLocaleLowerCase())){
    const suffix=' ('+n+++')';item.name=old.name.trim().slice(0,100-suffix.length)+suffix;
   }
   next.push(item);byId.set(item.id,item);usedNames.add(item.name.trim().toLocaleLowerCase());added++;
   return item;
  }
  for(const p of portfolios){
   if(p.nspDataProfiles===undefined)continue;
   const bindings=new Map();
   for(const old of p.nspDataProfiles){
    moved++;
    const signature=querySignature(old),key=JSON.stringify([old.id,signature]),existing=byId.get(old.id);
    let promoted=aliases.get(key);
    if(!promoted){
     promoted=existing&&querySignature(existing)===signature?existing:add(old,!!existing);
     aliases.set(key,promoted);
    }
    // Existing V356 workspace bindings already resolve global IDs first.
    // A standalone import, in contrast, must bind to its own portable definition.
    const target=!preferLocal&&initial.has(old.id)?initial.get(old.id):promoted;
    bindings.set(old.id,{target,local:old,central:initial.get(old.id)});
   }
   const controls=p.nspDataControls===undefined?undefined:clone(p.nspDataControls);
   for(const c of controls||[]){
    if(c.sourceKind!=='query'||!bindings.has(c.sourceProfileId))continue;
    const oldId=c.sourceProfileId,{target,local,central}=bindings.get(oldId);
    if(target.entity!=='projects')throw Error('A migrated Hotel Context must refer to a Projects query.');
    const source=c.snapshot?.source;
    // In a historical workspace the global definition already has priority.
    // Equal revisions on conflicting definitions cannot prove cache provenance.
    if(!preferLocal&&central&&querySignature(central)!==querySignature(local)&&
       central.revision===local.revision&&source?.kind==='query'&&source.profileId===oldId&&source.revision===local.revision)
     throw Error('Ambiguous historical query revision: '+oldId+'. Preserve the backup and resolve the conflicting definitions before migration.');
    c.sourceProfileId=target.id;c.sourceProfileName=target.name;
    if(target.id!==oldId&&source?.kind==='query'&&source.profileId===oldId&&source.revision===local.revision){
     // Only rebind a demonstrably matching local revision. An older cached
     // result retains its source identity, timestamp, connection and image bytes.
     source.profileId=target.id;
     for(const row of c.snapshot.records||[])for(const image of Object.values(row.hotelImages||{}))
      if(image.sourceProfileId===oldId)image.sourceProfileId=target.id;
    }
   }
   for(const c of controls||[])if(c.type==='hotelContext')validateContext({...p,nspDataProfiles:[]},c,{globalQueries:next});
   patches.push({p,oldProfiles:p.nspDataProfiles,oldControls:p.nspDataControls,oldKeys:Object.keys(p),controls});
  }
  validateQueryArray(next,500);
  return {next,patches,added,conflicts,moved};
 }
 function applyLegacyMigration(plan){
  for(const x of plan.patches){delete x.p.nspDataProfiles;if(x.controls!==undefined)x.p.nspDataControls=x.controls;}
 }
 function undoLegacyMigration(plan){
  for(const x of plan.patches){
   x.p.nspDataProfiles=x.oldProfiles;
   if(x.oldKeys.includes('nspDataControls'))x.p.nspDataControls=x.oldControls;else delete x.p.nspDataControls;
   // Restore original property order as well: storage reconciliation compares
   // the serialized candidate to the last acknowledged payload byte-for-byte.
   const values=new Map(Object.entries(x.p)),keys=[...x.oldKeys.filter(k=>values.has(k)),...Array.from(values.keys()).filter(k=>!x.oldKeys.includes(k))];
   for(const k of Object.keys(x.p))delete x.p[k];
   for(const k of keys)Object.defineProperty(x.p,k,{value:values.get(k),enumerable:true,writable:true,configurable:true});
  }
 }
 function prepareImportedQueries(portfolios,scope){
  if(!Array.isArray(portfolios))throw Error('Invalid imported portfolios.');
  for(const p of portfolios){
   validateProfiles(p);
   const local=new Map(legacyProfiles(p).map(q=>[q.id,q]));
   for(const c of p.nspDataControls||[])if(c.sourceKind==='query'&&c.sourceProfileId&&local.get(c.sourceProfileId)?.entity!=='projects')
    throw Error('Imported Hotel Context lacks its saved Projects query: '+c.sourceProfileId);
  }
  const plan=planLegacyMigration({globalQueries:globalQueries(scope),portfolios},true);
  applyLegacyMigration(plan);return plan.next;
 }
 function prepareRestoredQueries(candidate){
  const plan=planLegacyMigration(candidate);
  if(!plan.patches.length)return {moved:0,added:0,conflicts:0,message:''};
  applyLegacyMigration(plan);candidate.globalQueries=plan.next;
  return {moved:plan.moved,added:plan.added,conflicts:plan.conflicts,message:migrationSummary(plan)};
 }
 function migrationSummary(plan){
  return 'Migrated '+plan.moved+' legacy definitions; '+plan.added+' added to Saved Queries'+(plan.conflicts?' ('+plan.conflicts+' conflicting definitions preserved separately)':'')+'.';
 }
 let migrationBusy=false,migrationNote='',migrationOwner=null;
 async function migrateLegacyQueries(){
  if(migrationBusy)return {ok:false,message:'Query migration is already running.'};
  const owner=state,old=owner.globalQueries;
  migrationOwner=owner;migrationNote='';
  let plan;
  try{plan=planLegacyMigration(owner);}catch(error){
   migrationNote='Query migration not applied: '+String(error.message||error);return {ok:false,message:migrationNote};
  }
  if(!plan.patches.length)return {ok:true,moved:0};
  if(!v329CanMutate())return {ok:false,message:'Query migration requires a writable workspace.'};
  migrationBusy=true;
  try{
   applyLegacyMigration(plan);owner.globalQueries=plan.next;
   if(!await v329PersistChange(owner,()=>{undoLegacyMigration(plan);if(old===undefined)delete owner.globalQueries;else owner.globalQueries=old;})){
    migrationNote='Query migration was not confirmed. Resolve storage status before retrying.';
    return {ok:false,message:migrationNote};
   }
   migrationNote=migrationSummary(plan);
   return {ok:true,moved:plan.moved,message:migrationNote};
  }finally{migrationBusy=false;}
 }
 function portableProfiles(p,scope=state,{preferLocal=false}={}){
  validateGlobalQueries(scope);validateProfiles(p);
  const local=legacyProfiles(p),ids=new Set((p.nspDataControls||[]).filter(c=>c.sourceKind==='query'&&c.sourceProfileId).map(c=>c.sourceProfileId));
  const central=globalQueries(scope).filter(q=>ids.has(q.id));
  // Preserve both conflicting definitions and the actual binding. For a live
  // workspace also validate cache provenance before creating a portable copy.
  const plan=preferLocal
   ?planLegacyMigration({globalQueries:local,portfolios:[{nspDataProfiles:central}]})
   :planLegacyMigration({globalQueries:central,portfolios:[p]});
  for(const id of ids)if(plan.next.find(q=>q.id===id)?.entity!=='projects')
   throw Error('Missing portable Projects query: '+id);
  validateQueryArray(plan.next,100);return plan.next;
 }
 const kind=c=>c?.sourceKind||'legacy';
 const mode=c=>c?.dataMode||'static';
 const snapshotKind=s=>s?.source?.kind||'legacy';
 const validConnectionId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
 let officeConnectionId=null,officeStatusSerial=0,officeStatusPending=null,officeStatusController=null,officeConfigurationPending=false,queryConnectionDirty=false;
 const currentSnapshot=(p,c)=>!!c?.snapshot&&c.snapshot.source.profileId===c.sourceProfileId&&snapshotKind(c.snapshot)===kind(c)&&
  validConnectionId(officeConnectionId)&&c.snapshot.source.connectionId===officeConnectionId&&
  (kind(c)!=='query'||profile(p,c.sourceProfileId)?.revision===c.snapshot.source.revision);
 function adoptOfficeConnection(id){
  const next=validConnectionId(id)?id:null;
  if(next===officeConnectionId)return;
  officeConnectionId=next;schemas=new Map();queryConnectionDirty=true;
  if(queryRead?.expected&&queryRead.expected!==next)queryRead.controller.abort();
  if(!queryBusy&&queryHost?.isConnected){queryConnectionDirty=false;queryBuilder(queryHost);}
  N.officeConnectionChanged?.();
 }
 function resetOfficeStatus(id){
  officeStatusSerial++;officeStatusController?.abort();officeStatusController=null;officeStatusPending=null;adoptOfficeConnection(id);
 }
 function readOfficeStatus(){
  if(officeConfigurationPending)return Promise.reject(Error('Office connection is being saved.'));
  if(officeStatusPending)return officeStatusPending;
  const serial=officeStatusSerial,controller=new AbortController();
  officeStatusController=controller;
  const job=api('office-connection','GET',undefined,controller.signal).then(r=>{
   if(serial!==officeStatusSerial)throw Error('Office configuration changed during status check.');
   if(!r||typeof r.configured!=='boolean'||r.configured&&!validConnectionId(r.connectionId))throw Error('Office connection identity is unavailable. Update the Portfolio server.');
   adoptOfficeConnection(r.configured?r.connectionId:null);return r;
  }).catch(error=>{if(serial===officeStatusSerial)adoptOfficeConnection(null);throw error;});
  officeStatusPending=job;
  const release=()=>{if(officeStatusPending===job){officeStatusPending=null;officeStatusController=null;}};job.then(release,release);
  return job;
 }
 async function checkOfficeConnection(){
  const r=await readOfficeStatus();
  if(!r.configured||!validConnectionId(r.connectionId)||r.connectionId!==officeConnectionId)throw Error('Office connection is not confirmed.');
  return r.connectionId;
 }
 function requestFor(x,part=primaryPart(selectedParts(x)),includeRows=false){
  const r={entity:part.entity,profileId:x.id,revision:x.revision,filter:part.filter,sort:part.sort,descending:part.descending};
  // Output projection and related row ordering belong to Preview, not the
  // full Hotel Context snapshot (which needs fixed downstream metadata).
  if(includeRows&&part.fields!=null)r.fields=part.entity==='projects'?fixedFields.map(projected):part.fields.slice();
  if(part.entity==='projects'&&x.relationMode==='related'){
   const related={logic:x.relationLogic,includeRows};
   for(const p of selectedParts(x))if(p.entity!=='projects'){
    related[p.entity]={filter:p.filter,sort:p.sort,descending:p.descending,...(includeRows&&p.fields!=null?{fields:p.fields.slice()}:{})};
   }
   r.related=related;
  }
  return r;
 }
 // The deadline covers both response headers and body. A logical abort also
 // rejects a transport that has not yet cooperated with AbortSignal.
 async function officeResource(url,options={},reader='json',signal,timeoutMs=105000){
  if(typeof url!=='string'||!url.startsWith('./api/v1/'))throw Error('Invalid Office resource.');
  const controller=new AbortController();
  let timer,stop;
  const interrupted=new Promise((_,reject)=>{
   stop=()=>reject(Error('Office request cancelled or timed out.'));
   controller.signal.addEventListener('abort',stop,{once:true});
  });
  const forward=()=>controller.abort();
  if(signal?.aborted)forward();else signal?.addEventListener('abort',forward,{once:true});
  timer=setTimeout(forward,timeoutMs);
  try{
   return await Promise.race([interrupted,(async()=>{
    if(controller.signal.aborted)throw Error('Office request cancelled or timed out.');
    const response=await fetch(url,{...options,credentials:'same-origin',cache:'no-store',mode:'same-origin',redirect:'error',signal:controller.signal});
    if(!response.ok){
     let result;try{result=await response.json();}catch{}
     throw Object.assign(Error(typeof result?.message==='string'?result.message.slice(0,300):'Office HTTP '+response.status),{status:response.status,code:result?.error});
    }
    const result=reader==='blob'?await response.blob():await response.json();
    if(controller.signal.aborted)throw Error('Office request cancelled or timed out.');
    return result;
   })()]);
  }finally{
   clearTimeout(timer);signal?.removeEventListener('abort',forward);
   controller.signal.removeEventListener('abort',stop);
  }
 }
 async function api(path,method='GET',body,signal){
  const timeout=path==='office-connection'&&method==='GET'?20000:
   path==='office-connection'||path==='office-connection/test'?130000:105000;
  return officeResource('./api/v1/'+path,{method,
   ...(method==='GET'?{}:{headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(body)})},'json',signal,timeout);
 }
 function schemaValid(data,entity,expected){
  if(data?.version!==1||data.entity!==entity||!validConnectionId(expected)||data.connectionId!==expected||!Array.isArray(data.fields)||!data.fields.length||data.fields.length>100||
    new Set(data.fields.map(f=>f?.name)).size!==data.fields.length||
    data.fields.some(f=>!f||!Object.hasOwn(names,f.name)||!['text','integer','boolean','system'].includes(f.type)||typeof f.sortable!=='boolean'||!Array.isArray(f.operators)||!f.operators.length||f.operators.some(o=>!Object.hasOwn(ops,o))))throw Error('Unsupported NSPOffice query schema.');
  if(data.options!=null&&(!data.options||typeof data.options!=='object'||Array.isArray(data.options)||Object.entries(data.options).some(([k,v])=>
    !data.fields.some(f=>f.name===k)||!v||typeof v.complete!=='boolean'||!Array.isArray(v.items)||v.items.length>1000||
    v.items.some(x=>!x||typeof x.label!=='string'||x.label.length>500||!(typeof x.value==='string'&&x.value.length<=300||Number.isSafeInteger(x.value)||typeof x.value==='boolean')))))throw Error('Invalid Office filter options.');
  if(data.supportsRelated!==undefined&&typeof data.supportsRelated!=='boolean'||data.missingOptionalFields!==undefined&&
    (!Array.isArray(data.missingOptionalFields)||data.missingOptionalFields.some(k=>!optionalDisplayFields.has(k))))throw Error('Invalid Office capabilities.');
  return data;
 }
 async function schema(entity,expected,signal){
  return schemaValid(await api('office-query/'+entity+'/schema?connectionId='+encodeURIComponent(expected),'GET',undefined,signal),entity,expected);
 }
 function writeConnection(host){
  host.replaceChildren();
  const title=make('h3',{text:'NSPOffice Connection'}),note=make('p',{class:'muted',text:'Office application URL (for example http://localhost:8085 or http://localhost:8085/NSPOffice). Use a dedicated read-only Office account.'});
  const message=make('p',{role:'status',text:'Loading connection settings…'}),form=make('div',{class:'v355-office-fields'});
  const url=field(form,'Server URL',textField('http://localhost:8085',null,{maxlength:512,autocomplete:'off',placeholder:'http://localhost:8085'}));
  const username=field(form,'User Name',textField('',null,{maxlength:128,autocomplete:'off'}));
  for(const node of [url,username])node.setAttribute('data-pb-office-reload-value','');
  const password=field(form,'Password',make('input',{type:'password',maxlength:512,autocomplete:'new-password',placeholder:'Enter password'}));
  const actions=make('div',{class:'toolbar'}),test=btn('Test Connection',()=>void submit(false)),save=btn('Save',()=>void submit(true),{class:'btn primary'});
  const reload=btn('Reload Settings',()=>void loadSettings());
  actions.append(test,save,reload);host.append(title,note,form,actions,message);
  let busy=false,ready=false,observedConnection=null;
  let savedIdentity=null, testedIdentity=null, passwordIdentity=null;
  const identity=()=>JSON.stringify([url.value.trim(),username.value.trim()]);
  const clearPassword=()=>{
   password.value='';passwordIdentity=null;password.dispatchEvent(new Event('pb-clear-credential'));
  };
  const clearTest=()=>{
   clearPassword();testedIdentity=null;
   password.placeholder=identity()===savedIdentity?'Saved securely — leave blank to retain':'Enter password';
   if(ready&&!busy)statusText(message,'Connection details changed. Test or save again.');
  };
  const forgetPassword=()=>{clearPassword();testedIdentity=null;};
  const detach=new MutationObserver(()=>{
   if(!host.isConnected||!host.contains(password)){
    forgetPassword();detach.disconnect();window.removeEventListener('pagehide',forgetPassword);
   }
  });
  detach.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('pagehide',forgetPassword);
  for(const input of [url,username])input.addEventListener('input',clearTest);
  password.addEventListener('input',()=>{testedIdentity=null;passwordIdentity=identity();});
  const buttons=()=>{test.disabled=save.disabled=busy||!ready;reload.disabled=busy;url.disabled=username.disabled=password.disabled=busy;};
  async function submit(commit){
   if(busy||!ready||officeConfigurationPending)return;
   const target=identity();
   if(testedIdentity!==null&&testedIdentity!==target)clearTest();
   if(passwordIdentity!==target)clearPassword();
   if(!password.value&&target!==savedIdentity){
    statusText(message,'Enter the password for this server and user.');password.focus();return;
   }
   busy=true;buttons();statusText(message,commit?'Testing and saving…':'Testing…');
   if(commit){officeConfigurationPending=true;resetOfficeStatus(null);}
   const payload={baseUrl:url.value.trim(),userName:username.value.trim(),password:password.value,
    expectedConnectionId:observedConnection};
   testedIdentity=null;
   try{const r=await api(commit?'office-connection':'office-connection/test',commit?'PUT':'POST',payload);
    if(r?.status!=='Connected'||r.saved!==commit)throw Error('Connection was not confirmed.');
    if(commit)savedIdentity=target;
    else if(host.isConnected&&target===identity()&&password.value===payload.password)testedIdentity=target;
    if(commit){if(!validConnectionId(r.connectionId))throw Error('Saved connection identity was not confirmed.');officeConfigurationPending=false;observedConnection=r.connectionId;resetOfficeStatus(r.connectionId);password.placeholder='Saved securely — leave blank to retain';}
    const checks=Array.isArray(r.checks)?r.checks.map(c=>String(c.entity)+': '+(c.ok?'OK · '+String(c.detail||''):String(c.detail||'Unavailable'))).join(' · '):
     'Projects: '+(r.projects?'Yes':'No')+' · Persons/Companies: '+(r.parties?'Yes':'No');
    statusText(message,(commit?'Connected · Saved':'Connected · Test only (not saved)')+' · '+checks+
     (r.supportsRelated?' · Related query API: available':' · Related query API: update or verify Office'));
   }catch(error){
    const invalidInput=error.status===400||
     (error.status===503&&/^Enter (the password for the new server or user|a valid Office (password|user name))\.$/.test(error.message))||
     (error.status===502&&/^Office request failed \(HTTP (401|403)\)$/.test(error.message));
    const reloadNeeded=error.code==='OFFICE_SOURCE_CHANGED'||(commit&&!invalidInput);
    if(reloadNeeded){ready=false;resetOfficeStatus(null);}
    const code=typeof error.code==='string'&&/^OFFICE_[A-Z_]{1,48}$/.test(error.code)?' · '+error.code:'';
    statusText(message,String(error.message||error)+code+(reloadNeeded?' · Reload Settings before another save.':''));
   }
   finally{if(testedIdentity===null)clearPassword();if(commit)officeConfigurationPending=false;payload.password='';busy=false;buttons();}
  }
  async function loadSettings(){
   if(busy||officeConfigurationPending)return;testedIdentity=savedIdentity=null;clearPassword();busy=true;ready=false;buttons();
   try{
    const r=await readOfficeStatus();
    if(!host.isConnected)return;
    url.value=r.baseUrl||'http://localhost:8085';username.value=r.userName||'';password.value='';
    for(const node of [url,username])node.dispatchEvent(new Event('pb-office-value-reloaded'));
    observedConnection=r.configured?r.connectionId:null;
    testedIdentity=null;savedIdentity=r.configured&&r.passwordSet?identity():null;
    password.placeholder=r.passwordSet?'Saved securely — leave blank to retain':'Enter password';
    ready=true;statusText(message,(r.configured?'Configured · ':'Not Connected · ')+r.status);
   }catch(error){if(host.isConnected)statusText(message,String(error.message||error));}
   finally{busy=false;buttons();}
  }
  buttons();void loadSettings();
 }
 function toDraft(node){
  if(node===null)return groupNode();
  if(node.children)return {logic:node.logic,children:node.children.map(toDraft)};
  return {field:node.field,operator:node.operator,value:node.operator==='in'?node.value.map(String).join('\n'):node.value==null?'':String(node.value)};
 }
 function compile(node,fields,root=false,depth=1,budget={count:0}){
  if(++budget.count>40||depth>4)throw Error('Maximum 40 filter nodes and 4 levels.');
  if(node.children){
   if(!node.children.length){if(root)return null;throw Error('Remove empty nested groups.');}
   if(node.children.length>20)throw Error('Maximum 20 conditions per group.');
   return {logic:node.logic,children:node.children.map(n=>compile(n,fields,false,depth+1,budget))};
  }
  const f=fields.find(x=>x.name===node.field);
  if(!f)throw Error('فیلد شرط در Office موجود نیست: '+node.field+'؛ شرط ذخیره‌شده حذف نشده است.');
  if(!f.operators.includes(node.operator))throw Error('عملگر '+node.operator+' برای فیلد '+node.field+' پشتیبانی نمی‌شود.');
  if(['isNull','isNotNull'].includes(node.operator))return {field:f.name,operator:node.operator};
  function scalar(value){
   if(f.type==='boolean'){if(!['true','false'].includes(value))throw Error('Choose True or False.');return value==='true';}
   if(f.type==='integer'||f.type==='system'){
    value=value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15));
    if(!/^-?\d+$/.test(value.trim())||!Number.isSafeInteger(Number(value))||f.type==='system'&&Number(value)<=0)throw Error('عدد صحیح وارد کنید برای '+(fa[f.name]||names[f.name])+'.');
    return Number(value);
   }
   value=value.trim();if(!value||value.length>300)throw Error('بین ۱ تا ۳۰۰ نویسه وارد کنید. '+names[f.name]+'.');return value;
  }
  let value;if(node.operator==='in'){
   const parts=String(node.value).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   if(parts.length<1||parts.length>20)throw Error('Enter 1–20 values, one per line.');value=parts.map(scalar);
  }else value=scalar(String(node.value));
  return {field:f.name,operator:node.operator,value};
 }
 let selectedProfile='',draft=null,schemas=new Map(),queryEpoch=0,queryBusy=false,queryOwner=null,queryWorkspace=null,queryHost=null,queryRead=null;
 function startQueryRead(){const job={controller:new AbortController(),expected:null};queryRead=job;return job;}
 function stopQueryRead(job=queryRead){if(!job)return;job.controller.abort();if(queryRead===job)queryRead=null;}
 const titleFor=e=>entities.find(x=>x[0]===e)?.[1]||e;
 function defaultName(preferred=''){
  const used=new Set(globalQueries().map(x=>x.name.trim().toLocaleLowerCase()));let i=1;
  if(preferred&&!used.has(preferred.toLocaleLowerCase()))return preferred;
  while(used.has(('Profile '+i).toLocaleLowerCase()))i++;
  return 'Profile '+i;
 }
 const newPart=entity=>({entity,sort:'id',descending:false,filter:groupNode(),fields:null});
 function fresh(){return {id:'',name:defaultName(),selected:['projects'],parts:{projects:newPart('projects')},relationMode:'related',relationLogic:'and'};}
 function draftFrom(x){
  if(!x)return fresh();
  const selected=selectedParts(x).map(p=>p.entity),parts={};
  for(const p of selectedParts(x)){const filter=toDraft(p.filter);parts[p.entity]={...clone(p),filter:filter.children?filter:{logic:'and',children:[filter]}};}
  const group=parts.projects?.filter;
  const index=group?.logic==='and'?group.children.findIndex(n=>n.field==='useInPortfolio'&&n.operator==='eq'&&n.value==='true'):-1;
  if(index>=0)group.children.splice(index,1);
  if(index>=0&&group.children.length===1&&group.children[0].children)parts.projects.filter=group.children[0];
  return {id:x.id,name:x.name,selected,parts,relationMode:x.relationMode||'related',relationLogic:x.relationLogic||'and'};
 }
 function currentQuery(){
  if(!validConnectionId(officeConnectionId)||!draft?.selected.length||draft.selected.some(e=>schemas.get(e)?.connectionId!==officeConnectionId))throw Error('Connect and load the schema of every selected data type.');
  const name=draft.name.trim();
  if(!name||name.length>100)throw Error('نام کوئری را وارد کنید.');
  const parts=draft.selected.map(entity=>{
   const data=schemas.get(entity),p=draft.parts[entity],fields=data.fields;
   if(!fields.some(x=>x.name===p.sort&&x.sortable))throw Error(titleFor(entity)+': فیلد مرتب‌سازی در دسترس نیست: '+p.sort);
   const projection=entity==='projects'?fixedFields.slice():p.fields===null?fields.map(f=>f.name):p.fields.slice();
   if(!projection.length||projection.some(k=>!fields.some(f=>f.name===k)&&!optionalDisplayFields.has(k)))throw Error('Choose valid fields for '+titleFor(entity)+'.');
   let group=p.filter;
   if(entity==='projects'){
    const flag={field:'useInPortfolio',operator:'eq',value:'true'};
    const rest=group.logic==='and'||!group.children.length?group.children:[group];
    group={logic:'and',children:[flag,...rest]};
   }
   return {entity,filter:compile(group,fields,true),sort:p.sort,descending:p.descending,fields:projection};
  });
  const main=primaryPart(parts),relationMode=draft.selected.includes('projects')&&parts.length>1?draft.relationMode:'separate';
  if(relationMode==='related'&&schemas.get('projects')?.supportsRelated!==true)throw Error('اتصال و فیلتر مرتبط در Office پشتیبانی نمی‌شود؛ تعریف ذخیره‌شده حفظ شده است.');
  return {id:draft.id||'query-'+uid(),revision:uid(),name,entity:main.entity,filter:main.filter,sort:main.sort,descending:main.descending,
   selections:parts,relationMode,relationLogic:draft.relationLogic};
 }
 // A detached view must not leave the replacement view permanently busy.
 function finishQuery(epoch,host,refresh){
  if(epoch!==queryEpoch)return;
  queryBusy=false;
  if(queryConnectionDirty||queryHost!==host){queryConnectionDirty=false;if(queryHost?.isConnected)queryBuilder(queryHost);}
  else if(host.isConnected)refresh();
 }
 function queryBuilder(host,connectNow=false){
  queryHost=host;queryConnectionDirty=false;
  if(queryOwner!==state||queryWorkspace!==state.activeWorkspaceId){
   stopQueryRead();queryOwner=state;queryWorkspace=state.activeWorkspaceId;selectedProfile='';draft=null;schemas=new Map();queryEpoch++;queryBusy=false;
  }

  host.replaceChildren();
  host.dir='rtl';host.classList.add('pb367');
  host.append(make('style',{text:`
  .pb367.v355-query{direction:rtl;text-align:right}
  .pb367 .v355-query-preview :is(td,th){text-align:right;padding:10px;vertical-align:middle}
  .pb367 .v355-query-preview th{background:#edf4f7;color:#284557}
  .pb367 .pb-line{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}
  .pb367 .pb-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) auto;gap:12px;align-items:end;margin:16px 0}
  .pb367 .pb-form label{display:grid;gap:6px;min-width:0}
  .pb367 :is(select,input,textarea){width:100%;min-width:0;direction:rtl;text-align:right}
  .pb367 .pb-line label{flex:1;min-width:180px}
  .pb367 .pb-table{overflow:auto;max-width:100%}
  .pb367 .pb-table table{min-width:100%;width:max-content}
  .pb367 .pb-table td{max-width:360px;white-space:normal;overflow-wrap:anywhere}
  .pb367 .pb-detail{background:#f2f9fa;white-space:pre-wrap}
  .pb367 .pb-tag{display:inline-block;background:#def4ef;color:#00665f;padding:4px 10px;margin:4px;border-radius:6px}
  .pb367 .pb-hide{display:none}
  .pb367 details>summary{cursor:pointer;font-weight:bold}
  .pb367 .pb-error{color:#a82c35}
  @media(max-width:850px){.pb367 .pb-form{grid-template-columns:1fr}}
  `}));
  const shelf=make('details',{},[make('summary',{text:'کوئری‌های ذخیره‌شده'})]);shelf.open=!draft;
  const header=make('div',{class:'pb-line'});
  function headerFocus(){host.querySelector('.pb-line input')?.focus();}
  function editQuery(id){if(queryBusy)return;selectedProfile=id;draft=draftFrom(globalQueries().find(x=>x.id===id));schemas=new Map();queryEpoch++;queryBuilder(host,true);headerFocus();}
  const grid=make('table',{class:'v355-query-preview','aria-label':'Saved Queries'}),head=make('thead'),headRow=make('tr');
  for(const label of ['نام کوئری','عملیات'])headRow.append(make('th',{text:label}));head.append(headRow);grid.append(head);
  const body=make('tbody'),editButtons=[];
  for(const q of globalQueries()){
   const edit=btn('ویرایش',()=>editQuery(q.id));editButtons.push(edit);
   const row=make('tr');row.append(make('td',{text:q.name}),make('td',{},[edit]));body.append(row);
  }
  grid.append(body);const newButton=btn('＋ کوئری جدید',()=>editQuery(''));shelf.append(grid);host.append(newButton,shelf);
  const oldRows=allPortfolios(state).flatMap(legacyProfiles);
  if(migrationOwner===state&&migrationNote)host.append(make('p',{class:'muted','aria-live':'polite',text:migrationNote}));
  if(oldRows.length){
   const legacy=make('div',{class:'toolbar'},[make('span',{text:oldRows.length+' legacy query definitions retained until migration is confirmed.'})]);
   const retry=btn('Retry Query Migration',async()=>{
    if(queryBusy||migrationBusy)return;
    const result=await migrateLegacyQueries();
    if(host.isConnected&&result.ok){selectedProfile='';draft=null;schemas=new Map();queryEpoch++;queryBuilder(host);}
    else if(host.isConnected)alert(result.message||'Query migration not confirmed.');
   });
   legacy.append(retry);host.append(legacy);
  }
  if(!draft)return;
  if(!draft.selected.includes('projects'))host.append(make('p',{text:'کوئری مستقل قدیمی'}));
  const nameInput=field(header,'نام کوئری',textField(draft.name,v=>draft.name=v,{maxlength:100}));
  host.append(header);
  const message=make('p',{role:'status',text:''}),filterHost=make('div',{class:'v355-filter-host'}),output=make('div',{'data-v355-preview':''});
  const footer=make('div',{class:'toolbar v365-actions'});
  host.append(filterHost,footer,message,output);
  const load=btn('اتصال مجدد',()=>void loadSchema(true)),preview=btn('پیش‌نمایش',()=>void runPreview(1)),save=btn('ذخیره کوئری',()=>void saveProfile(),{class:'btn primary'}),remove=btn('حذف کوئری',()=>void deleteProfile(),{class:'btn danger'});
  header.append(load);
  footer.append(make('small',{text:'فقط شرط‌های داخل جدول اعمال می‌شوند.'}),preview,save);
  if(draft.id)footer.append(remove);
  function invalidatePreview(){
   if(!output.childElementCount)return;
   output.replaceChildren();statusText(message,'شرط‌ها تغییر کردند. دوباره پیش‌نمایش بگیرید.');
  }
  header.addEventListener('input',invalidatePreview);
  function updateButtons(){
   const off=queryBusy||!validConnectionId(officeConnectionId)||!draft.selected.length||draft.selected.some(e=>schemas.get(e)?.connectionId!==officeConnectionId);
   preview.disabled=save.disabled=off;remove.disabled=queryBusy||!draft.id;load.disabled=queryBusy||!draft.selected.length;
   newButton.disabled=nameInput.disabled=queryBusy;
   for(const control of editButtons)control.disabled=queryBusy;
   // Lock nested draft editors without overriding their own disabled states.
   filterHost.inert=queryBusy;output.inert=queryBusy;
  }
  function valuePicker(f,node,data,removeCondition){
   let options=data.options?.[f.name];
   if(!options?.items?.length&&['city','province','country'].includes(f.name)){
    const lookup=data.options?.[f.name+'Id'];
    if(lookup?.items?.length&&lookup.items.every(x=>typeof x.label==='string'&&x.label!==String(x.value)))options={complete:false,items:[...new Set(lookup.items.map(x=>x.label))].map(label=>({label,value:label}))};
   }
   if(!options?.items?.length)options=null;
   if(!options&&f.type==='system'&&Array.isArray(data.systemOptions)&&data.systemOptions.length)
    options={complete:false,items:data.systemOptions.map(x=>({value:x.id,label:x.name||x.code||x.id}))};
   if(!options||!['eq','ne','in'].includes(node.operator))return null;
   const multiple=node.operator==='in',selected=new Set(multiple?String(node.value).split(/\r?\n/).filter(Boolean):node.value!==''?[String(node.value)]:[]);
   const items=options.items.map(x=>[String(x.value),x.label]);
   for(const x of selected)if(!items.some(a=>a[0]===x))items.push([x,x+' (saved value)']);
   const wrap=make('div',{}),select=make('select',{...(multiple?{multiple:'',size:Math.min(8,Math.max(3,items.length))}:{}),'aria-label':names[f.name]},
    [...(!multiple?[make('option',{value:'',text:'انتخاب مقدار'})]:[]),...items.map(([v,label])=>make('option',{value:v,text:label,...(selected.has(v)?{selected:''}:{})}))]);
   select.onchange=()=>{
    const values=Array.from(select.selectedOptions).map(x=>x.value).filter(Boolean);
    if(multiple&&values.length>20){alert('Maximum 20 values in one condition. Use additional OR groups.');for(const o of select.options)o.selected=selected.has(o.value);return;}
    selected.clear();values.forEach(v=>selected.add(v));node.value=multiple?values.join('\n'):values[0]||'';if(custom)custom.value=node.value;
   };
   const search=textField('',v=>{const term=v.trim().toLocaleLowerCase();for(const opt of select.options)opt.hidden=!!term&&!opt.textContent.toLocaleLowerCase().includes(term)&&!opt.selected;},{placeholder:'جست‌وجو','aria-label':'Search '+names[f.name]});
   let custom=null;wrap.append(search,select);
   if(!options.complete){
    wrap.append(make('small',{class:'muted',text:'لیست ناقص است. مقدار دلخواه را وارد کنید.'}));
    custom=multiple?make('textarea',{rows:2,placeholder:'One value per line (max 20)'}):textField(node.value,null,{placeholder:'مقدار دستی'});
    custom.value=node.value;custom.oninput=()=>{node.value=custom.value;selected.clear();for(const o of select.options)o.selected=false;};wrap.append(custom);
   }
   return wrap;
  }
  function conditionGrid(group,data,project,depth=0){
   const wrap=make('div',{}),bar=make('div',{class:'pb-line'}),form=make('div',{class:'pb-form'}),error=make('div',{role:'alert',class:'pb-error'});
   bar.append(make('b',{text:depth?'گروه شرط‌ها':'شرط‌های جست‌وجو'}));
   field(bar,'تطبیق رکوردها',selector([['and','همه شرط‌ها (AND)'],['or','حداقل یکی (OR)']],group.logic,v=>{group.logic=v;invalidatePreview();}));
   const choices=data.fields.filter(f=>f.operators.length&&(project?fixedFields.includes(f.name)&&f.name!=='id':!f.name.endsWith('Id')&&f.name!=='id'));
   const label=k=>fa[k]||names[k]||k;
   let editing=null,pending;
   function reset(){
    editing=null;
    const f=choices.find(f=>f.name==='city')||choices[0];
    pending={field:f?.name||'',operator:f?.operators.includes('contains')?'contains':f?.operators[0],value:''};
    renderForm();
   }
   function renderForm(){
    error.textContent='';form.replaceChildren();
    const f=data.fields.find(x=>x.name===pending.field);
    const list=choices.map(x=>[x.name,label(x.name)]);
    if(!list.some(([k])=>k===pending.field))list.unshift([pending.field,label(pending.field)]);
    field(form,'فیلد',selector(list,pending.field,k=>{
     const x=data.fields.find(t=>t.name===k);
     pending={field:k,operator:x?.operators.includes('contains')?'contains':x?.operators[0],value:''};renderForm();
    }));
    field(form,'عملگر',selector((f?.operators||[]).map(k=>[k,verbs[k]||k]),pending.operator,v=>{pending.operator=v;pending.value='';renderForm();}));
    const op=pending.operator;
    let input;
    if(!f||['isNull','isNotNull'].includes(op))input=make('span',{text:'—'});
    else if(f.name==='hotelStars'&&op!=='in')input=selector([['','انتخاب'],...[1,2,3,4,5].map(n=>[String(n),String(n)])],pending.value,v=>pending.value=v);
    else if(f.type==='boolean')input=selector([['','انتخاب'],['true','بله'],['false','خیر']],pending.value,v=>pending.value=v);
    else if(['country','city','province'].includes(f.name)&&op!=='in'){
     const key='geo-'+uid(),options=make('datalist',{id:key});
     for(const x of data.options?.[f.name]?.items||data.options?.[f.name+'Id']?.items||[]){
      if(x.label)options.append(make('option',{value:x.label}));
     }
     input=make('div',{},[textField(pending.value,v=>pending.value=v,{list:key,placeholder:'تایپ یا انتخاب کنید'}),options]);
    }else input=valuePicker(f,pending,data);
    if(!input&&op==='in'){input=make('textarea',{placeholder:'هر مقدار در یک خط'});input.value=pending.value;input.oninput=()=>pending.value=input.value;}
    if(!input)input=textField(pending.value,v=>pending.value=v,{placeholder:'مقدار شرط'});
    form.append(make('label',{},[make('span',{text:'مقدار'}),input]));
    const add=btn(editing?'ثبت ویرایش':'＋ افزودن شرط',()=>{
     if(queryBusy)return;
     try{
      const normalized=toDraft(compile(pending,data.fields));
      const next=group.children.slice();
      if(editing)next[next.indexOf(editing)]=normalized;else next.push(normalized);
      const old=group.children;group.children=next;
      try{currentQuery();}catch(e){group.children=old;throw e;}
      drawFilters();
     }catch(e){error.textContent=String(e.message);}
    },{class:'btn primary'});
    const buttons=make('div',{},[add]);if(editing)buttons.append(btn('انصراف',reset));form.append(buttons);
   }
   const table=make('table',{class:'v355-query-preview'}),tr=make('tr'),body=make('tbody');
   for(const text of ['ردیف','فیلد','عملگر','مقدار','عملیات'])tr.append(make('th',{text}));
   table.append(make('thead',{},[tr]),body);
   group.children.forEach((n,i)=>{
    const row=make('tr'),actions=make('td');
    row.append(make('td',{text:String(i+1)}));
    if(n.children)row.append(make('td',{colspan:3},[conditionGrid(n,data,project,depth+1)]));
    else{
     const options=data.options?.[n.field]?.items||[];
     const value=String(n.value).split('\n').map(v=>options.find(o=>String(o.value)===v)?.label||(n.field==='systemId'?data.systemOptions?.find(o=>String(o.id)===v)?.name:null)||v).join('، ');
     row.append(make('td',{text:label(n.field)}),make('td',{text:verbs[n.operator]}),make('td',{text:value||'—'}));
     actions.append(btn('ویرایش',()=>{editing=n;pending=clone(n);renderForm();form.scrollIntoView({block:'nearest'});}));
    }
    actions.append(btn('حذف',()=>{group.children.splice(i,1);drawFilters();}));
    row.append(actions);body.append(row);
   });
   if(!group.children.length)body.append(make('tr',{},[make('td',{colspan:5,text:'هنوز شرطی اضافه نشده است.'})]));
   reset();wrap.append(bar,form,error,make('div',{class:'pb-table'},[table]));return wrap;
  }
  function drawFilters(){
   invalidatePreview();filterHost.replaceChildren();
   for(const entity of draft.selected){
    const data=schemas.get(entity);
    if(!data)continue;
    if(entity!=='projects')filterHost.append(make('h4',{text:titleFor(entity)+' · کوئری قدیمی'}));
    filterHost.append(conditionGrid(draft.parts[entity].filter,data,entity==='projects'));
   }
   updateButtons();
  }
  async function loadSchema(force=false){
   if(queryBusy||!draft.selected.length)return;
   const epoch=++queryEpoch,owner=state,selected=draft.selected.slice(),job=startQueryRead();
   invalidatePreview();queryBusy=true;updateButtons();statusText(message,'در حال اتصال به Office…');
   try{
    const expected=await checkOfficeConnection();
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    job.expected=expected;
    const rows=await Promise.allSettled(selected.map(e=>schema(e,expected,job.controller.signal)));
    if(await checkOfficeConnection()!==expected)throw Error('Office connection changed; Connect again.');
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    schemas=new Map(rows.filter(r=>r.status==='fulfilled').map(r=>[r.value.entity,r.value]));queryConnectionDirty=false;
    statusText(message,rows.map(r=>r.status==='fulfilled'?'متصل به Office':String(r.reason?.message||'اتصال برقرار نشد')).join(' · '));
   }catch(error){if(epoch===queryEpoch&&host.isConnected){schemas=new Map();statusText(message,String(error.message||error));}}
   finally{stopQueryRead(job);finishQuery(epoch,host,drawFilters);}
  }
  const display=value=>value==null?'':Array.isArray(value)?value.join(', '):typeof value==='object'?JSON.stringify(value):String(value);
  function resultTable(x,part,r){
   const related=x.relationMode==='related'&&part.entity==='projects'?selectedParts(x).filter(p=>p.entity!=='projects'):[];
   // A selected field may be null, but must be present. Reject an old proxy
   // silently returning the unrestricted DTO or an incomplete projection.
   const exactFields=(row,fields,extra=[])=>{
    if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Invalid projected preview row.');
    const keys=[...fields,...extra];
    if(Object.keys(row).length!==keys.length||keys.some(k=>!Object.hasOwn(row,k)))throw Error('Preview field projection mismatch. Reconnect or update the Portfolio server.');
   };
   const relationKeys=related.map(p=>p.entity==='persons'?'relatedPersons':'relatedCompanies');
   const table=make('table',{class:'v355-query-preview'}),head=make('thead'),row=make('tr');
   const project=part.entity==='projects',columns=project?fixedFields.filter(k=>!['description','systemId'].includes(k)):part.fields;
   if(project)row.append(make('th',{text:'جزئیات'}));
   for(const name of columns)row.append(make('th',{text:fa[name]||names[name]}));
   for(const p of related)row.append(make('th',{text:'Related '+titleFor(p.entity)}));
   head.append(row);table.append(head);const body=make('tbody');
   for(const item of r.items){
    exactFields(item,project?fixedFields.map(projected):part.fields,relationKeys);
    const tr=make('tr');let details;
    if(project){
     if(!Array.isArray(item.executedSystems))throw Error('ساختار سیستم‌های اجراشده معتبر نیست.');
     const cell=make('td',{colspan:columns.length+related.length+1,class:'pb-detail'});
     cell.append(make('b',{text:'توضیحات'}),make('div',{text:item.description||'—'}),make('b',{text:'سیستم‌های اجراشده ('+item.executedSystems.length+')'}));
     for(const system of item.executedSystems){
      if(typeof system?.name!=='string')throw Error('نام سیستم نامعتبر است.');
      cell.append(make('span',{class:'pb-tag',text:system.name}));
     }
     details=make('tr',{class:'pb-hide'},[cell]);
     const toggle=btn('◀',()=>{
      const hidden=details.classList.toggle('pb-hide');toggle.textContent=hidden?'◀':'▼';toggle.setAttribute('aria-expanded',String(!hidden));
     });
     toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','جزئیات '+item.projectName);
     tr.append(make('td',{},[toggle]));
    }
    for(const key of columns)tr.append(make('td',{text:display(item[key])}));
    for(const p of related){
     const key=p.entity==='persons'?'relatedPersons':'relatedCompanies',items=item[key];
     if(!Array.isArray(items))throw Error('Invalid related-party preview.');
     const td=make('td',{});
     for(const link of items){
      if(!link?.party||!Array.isArray(link.roles)||link.roles.some(role=>typeof role!=='string'))throw Error('Invalid related-party record.');
      exactFields(link.party,p.fields);
      const text=p.fields.map(k=>names[k]+': '+display(link.party[k])).join(' · ');
      td.append(make('div',{text:text+' · Roles: '+link.roles.join(', ')}));
     }
     tr.append(td);
    }
    body.append(tr);if(details)body.append(details);
   }
   table.append(body);return table;
  }
  async function runPreview(page){
   if(queryBusy)return;let x;
   try{x=currentQuery();}catch(error){statusText(message,error.message);return;}
   const epoch=++queryEpoch,owner=state,signature=JSON.stringify(draft),expected=officeConnectionId,parts=x.relationMode==='related'?[primaryPart(x.selections)]:x.selections;
   const job=startQueryRead();job.expected=expected;
   queryBusy=true;updateButtons();statusText(message,'در حال دریافت اطلاعات…');output.replaceChildren();
   try{
    if(await checkOfficeConnection()!==expected)throw Error('Office connection changed; Connect again.');
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    const results=await Promise.all(parts.map(p=>api('office-query/preview','POST',{...requestFor(x,p,true),page,connectionId:expected},job.controller.signal)));
    if(await checkOfficeConnection()!==expected)throw Error('Office connection changed; Connect again.');
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    if(JSON.stringify(draft)!==signature){statusText(message,'شرط‌ها تغییر کردند. دوباره پیش‌نمایش بگیرید.');return;}
    results.forEach((r,i)=>{
     if(r?.connectionId!==expected||r.entity!==parts[i].entity||r.page!==page||!Array.isArray(r.items)||r.items.length>50||typeof r.hasMore!=='boolean')throw Error('Invalid query preview.');
     output.append(make('h3',{text:'پیش‌نمایش نتایج · '+r.items.length+' ردیف در این صفحه'}),make('div',{class:'pb-table'},[resultTable(x,parts[i],r)]));
    });
    const prev=btn('قبلی',()=>void runPreview(page-1)),next=btn('بعدی',()=>void runPreview(page+1));prev.disabled=page<=1;next.disabled=!results.some(r=>r.hasMore);
    output.append(make('div',{class:'toolbar'},[prev,make('span',{text:'صفحه '+page}),next]));
    output.scrollIntoView({block:'nearest'});statusText(message,'پیش‌نمایش به‌روز شد.');
   }catch(error){if(epoch===queryEpoch&&host.isConnected){output.replaceChildren();statusText(message,error.message);}}
   finally{stopQueryRead(job);finishQuery(epoch,host,updateButtons);}
  }
  async function saveProfile(){
   if(queryBusy||!v329CanMutate())return;let x;
   const owner=state,old=owner.globalQueries,epoch=queryEpoch,expected=officeConnectionId;
   try{
    x=currentQuery();if(bound(x.id)&&x.entity!=='projects')throw Error('A bound query must keep Projects selected.');
    const next=[...globalQueries(owner).filter(v=>v.id!==x.id),x];validateQueryArray(next,500);
    if(x.selections.some(s=>s.filter===null)&&!confirm('Save with All eligible records for the data types that have no filters?'))return;
    queryBusy=true;updateButtons();
    if(await checkOfficeConnection()!==expected)throw Error('Office connection changed; Connect again.');
    if(state!==owner||epoch!==queryEpoch||!host.isConnected||owner.globalQueries!==old)return;
    owner.globalQueries=next;v78SyncGlobal();
    if(!await v329PersistChange(owner,()=>{if(old===undefined)delete owner.globalQueries;else owner.globalQueries=old;}))throw Error('Query was not saved.');
    if(state!==owner||epoch!==queryEpoch)return;
    selectedProfile=x.id;draft=draftFrom(x);queryBusy=false;
    if(host.isConnected){queryBuilder(host);statusText(host.querySelector('[role=status]'),'کوئری ذخیره شد.');}
   }catch(error){if(epoch===queryEpoch&&host.isConnected)statusText(message,error.message);}
   finally{finishQuery(epoch,host,updateButtons);}
  }
  async function deleteProfile(){
   const id=draft.id;if(!id||queryBusy||!v329CanMutate())return;
   if(bound(id)){statusText(message,'This query is used in a Hotel Context. Detach every reference first.');return;}
   if(!confirm('Delete this shared query?'))return;
   const owner=state,old=owner.globalQueries,epoch=queryEpoch;
   queryBusy=true;updateButtons();
   try{
    owner.globalQueries=globalQueries(owner).filter(q=>q.id!==id);v78SyncGlobal();
    if(!await v329PersistChange(owner,()=>{owner.globalQueries=old;}))throw Error('Query was not deleted.');
    if(state!==owner||epoch!==queryEpoch)return;
    selectedProfile='';draft=null;queryBusy=false;if(host.isConnected)queryBuilder(host);
   }catch(error){if(epoch===queryEpoch&&host.isConnected)statusText(message,error.message);}
   finally{finishQuery(epoch,host,updateButtons);}
  }
  drawFilters();
  if(connectNow)void loadSchema(true);
 }
 const settingsBefore=settingsView;
 settingsView=function(){return settingsBefore.apply(this,arguments)+'<section class="panel v355-office" data-v355-office-settings></section><section class="panel"><h3>کوئری‌ها</h3><p class="muted" data-pb-settings-queries>تعریف کوئری‌های مشترک</p><button type="button" class="btn" data-v355-open-query data-pb-settings-queries>باز کردن کوئری‌ها</button></section>';};
 const group=menuGroups.find(g=>g[0]==='عملیات');if(group&&!group[1].some(x=>x[0]===route))group[1].push([route,'کوئری‌ها']);
 let officeQueryVisible=false;
 function mount(){
  const enteredQuery=tab===route&&!officeQueryVisible;officeQueryVisible=tab===route;
  if(tab==='settings'){
   const host=document.querySelector('[data-v355-office-settings]');if(host&&!host.dataset.v355Mounted){host.dataset.v355Mounted='1';writeConnection(host);}
  }
  if(tab===route){
   if(V.ui?.reactQuery)return; // The module owns presentation; domain APIs below remain shared.
   if(enteredQuery&&!queryBusy&&draft){draft=null;selectedProfile='';schemas=new Map();}
   const app=document.getElementById('app');if(!app)return;
   app.replaceChildren(make('h2',{text:'کوئری‌ها'}));
   const host=make('section',{class:'panel v355-query','data-v355-query':''});app.append(host);queryBuilder(host);
   if(enteredQuery)void readOfficeStatus().catch(()=>{});
  }
 }
 document.addEventListener('click',e=>{if(e.target.closest?.('[data-v355-open-query]')){e.preventDefault();void go(route);}},true);
 window.addEventListener('focus',()=>{if(tab===route||tab==='visual'||tab==='settings')void readOfficeStatus().catch(()=>{});});
 const before=render;render=function(){const result=before.apply(this,arguments);mount();return result;};
 Object.assign(N,{dataProfiles:profiles,dataProfile:profile,validateProfiles,validateGlobalQueries,validateContext,portableProfiles,migrateLegacyQueries,prepareImportedQueries,prepareRestoredQueries,sourceKind:kind,dataMode:mode,currentSnapshot,queryRequest:requestFor,officeApi:api,officeResource,officeConnectionId:()=>officeConnectionId,checkOfficeConnection,openQueryBuilder:async()=>{stopQueryRead();queryOwner=state;queryWorkspace=state.activeWorkspaceId;selectedProfile='';draft=null;schemas=new Map();queryEpoch++;queryBusy=false;await go(route);}});
 // Presentation-independent API for the Ant module. No React state enters the
 // workspace, and every write keeps the existing operation receipt/rollback.
 const token=()=>({owner:state,workspace:state.activeWorkspaceId});
 const current=t=>t?.owner===state&&t.workspace===state.activeWorkspaceId;
 const requireToken=t=>{if(!current(t))throw Error('پروژهٔ جاری تغییر کرده است؛ تغییرات قبلی حفظ شدند.');};
 N.queryUi={
  list:()=>clone(globalQueries()),parts:x=>clone(selectedParts(x)),token,current,
  check:checkOfficeConnection,schema,fields:fixedFields.slice(),labels:{...names,...fa},operators:{...verbs},compile,
  async preview(x,page,expected,signal,owner){
   requireToken(owner);x=clone(x);if(!x.id)x.id='query-preview-'+uid();validateQueryArray([x],1);
   if(await checkOfficeConnection()!==expected)throw Error('اتصال Office تغییر کرده است.');
   requireToken(owner);if(signal.aborted)throw Error('درخواست لغو شد.');
   const parts=x.relationMode==='related'?[primaryPart(selectedParts(x))]:selectedParts(x);
   const results=await Promise.all(parts.map(part=>{
    const request=requestFor(x,part,true);
    if(part.entity==='projects')request.fields=fixedFields.map(projected); // Display-only; never change the saved definition.
    return api('office-query/preview','POST',{...request,page,connectionId:expected},signal);
   }));
   requireToken(owner);
   if(signal.aborted)throw Error('اتصال یا درخواست تغییر کرده است؛ پاسخ قبلی اعمال نشد.');
   const confirmedConnection=await checkOfficeConnection();
   // The final connection check can outlive both the query owner and its caller.
   requireToken(owner);
   if(signal.aborted||confirmedConnection!==expected)throw Error('اتصال یا درخواست تغییر کرده است؛ پاسخ قبلی اعمال نشد.');
   results.forEach((r,i)=>{
    if(r?.entity!==parts[i].entity||r.connectionId!==expected||r.page!==page||!Array.isArray(r.items)||r.items.length>50||typeof r.hasMore!=='boolean')throw Error('پاسخ پیش‌نمایش با درخواست یکسان نیست.');
    if(r.hasMore&&r.items.length!==50)throw Error('صفحهٔ پیش‌نمایش ناقص است.');
    const related=x.relationMode==='related'&&parts[i].entity==='projects'?selectedParts(x).filter(p=>p.entity!=='projects'):[];
    const keys=parts[i].entity==='projects'?fixedFields.map(projected):parts[i].fields;
    const extras=related.map(p=>p.entity==='persons'?'relatedPersons':'relatedCompanies');
    const seen=new Set();
    for(const row of r.items){
     if(!row||typeof row!=='object'||Array.isArray(row)||keys&&(Object.keys(row).length!==keys.length+extras.length||[...keys,...extras].some(k=>!Object.hasOwn(row,k))))throw Error('فیلدهای پاسخ پیش‌نمایش با درخواست یکسان نیستند.');
     if(Object.hasOwn(row,'id')){if(typeof row.id!=='string'||!/^\d+$/.test(row.id)||BigInt(row.id)<=0n||seen.has(row.id))throw Error('شناسهٔ پاسخ پیش‌نمایش معتبر یا یکتا نیست.');seen.add(row.id);}
     if(parts[i].entity==='projects'&&(!Array.isArray(row.executedSystems)||row.executedSystems.length>100||row.executedSystems.some(s=>!s||typeof s.name!=='string'||s.name.length>300||s.id!==null&&!(Number.isSafeInteger(s.id)&&s.id>0))))throw Error('پاسخ سیستم‌های اجراشده معتبر نیست.');
     for(const part of related){const links=row[part.entity==='persons'?'relatedPersons':'relatedCompanies'];if(!Array.isArray(links)||links.length>1000||links.some(link=>!link?.party||typeof link.party!=='object'||Array.isArray(link.party)||!Array.isArray(link.roles)||link.roles.some(role=>typeof role!=='string')||part.fields&&(Object.keys(link.party).length!==part.fields.length||part.fields.some(k=>!Object.hasOwn(link.party,k)))))throw Error('پاسخ موجودیت‌های مرتبط معتبر نیست.');}
    }
   });
   return results;
  },
  async save(input,expected,baseRevision,owner){
   requireToken(owner);if(!v329CanMutate())throw Error('ابتدا وضعیت ذخیره را تعیین تکلیف کنید.');
   const previous=globalQueries().find(q=>q.id===input.id);
   if((previous?.revision??null)!==baseRevision)throw Error('کوئری در این فاصله تغییر کرده است؛ پیش‌نویس شما حفظ شد.');
   const nextQuery={...clone(input),id:input.id||'query-'+uid(),revision:uid(),name:input.name.trim()};
   if(bound(nextQuery.id)&&nextQuery.entity!=='projects')throw Error('کوئری متصل به Hotel Context باید Projects را حفظ کند.');
   const before=state.globalQueries,next=[...globalQueries().filter(q=>q.id!==nextQuery.id),nextQuery];validateQueryArray(next,500);
   if(await checkOfficeConnection()!==expected)throw Error('اتصال Office تغییر کرده است؛ ذخیره انجام نشد.');
   requireToken(owner);
   if(state.globalQueries!==before||!v329CanMutate())throw Error('وضعیت ذخیره یا کوئری‌ها تغییر کرده است؛ پیش‌نویس حفظ شد.');
   state.globalQueries=next;v78SyncGlobal();
   if(!await v329PersistChange(state,()=>{if(before===undefined)delete owner.owner.globalQueries;else owner.owner.globalQueries=before;}))throw Error('ثبت کوئری تأیید نشد؛ پیش‌نویس حفظ شد.');
   return clone(nextQuery);
  },
  async remove(query,owner){
   requireToken(owner);if(bound(query.id))throw Error('این کوئری به Hotel Context متصل است؛ ابتدا اتصال آن را صریحاً جدا کنید.');
   if(globalQueries().find(q=>q.id===query.id)?.revision!==query.revision)throw Error('کوئری تغییر کرده است؛ حذف انجام نشد.');
   if(!v329CanMutate())throw Error('ابتدا وضعیت ذخیره را تعیین تکلیف کنید.');
   const before=state.globalQueries;state.globalQueries=globalQueries().filter(q=>q.id!==query.id);v78SyncGlobal();
   if(!await v329PersistChange(state,()=>{owner.owner.globalQueries=before;}))throw Error('حذف کوئری تأیید نشد.');
  },legacyCount:()=>allPortfolios(state).flatMap(legacyProfiles).length,migrate:migrateLegacyQueries
 };
 N.disposeQueryUi=()=>{stopQueryRead();officeStatusController?.abort();};
 mount();
})(V13);
