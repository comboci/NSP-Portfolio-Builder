
/* V355: typed query profiles owned by a Portfolio; no credentials in project data. */
(function(V){
 'use strict';
 const N=V.nsp,{make,btn,field,selector}=N,route='v355-data-profiles';
 const entities=[['projects','Projects'],['persons','Persons'],['companies','Companies']];
 const names={id:'ID',projectCode:'Project Code',projectName:'Project Name',propertyName:'Hotel / Property Name',displayName:'Display Name',legalName:'Legal Name',countryId:'Country ID',countryCode:'Country Code',country:'Country',provinceId:'Province ID',province:'Province',cityId:'City ID',city:'City',hotelStars:'Hotel Stars',portfolioYear:'Portfolio Year',useInPortfolio:'Use in Portfolio',systemId:'Executed System'};
 const ops={eq:'Equals',ne:'Not equal',in:'In list',contains:'Contains',startsWith:'Starts with',gt:'Greater than',gte:'At least',lt:'Less than',lte:'At most',isNull:'Is empty',isNotNull:'Is not empty'};
 const idOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_.:-]{0,127}$/i.test(x);
 const only=(o,keys)=>Object.keys(o).every(k=>keys.includes(k));
 const profiles=p=>p?.nspDataProfiles||[];
 const profile=(p,id)=>profiles(p).find(x=>x.id===id);
 const validEntity=e=>entities.some(x=>x[0]===e);
 const textField=(v,cb,attrs={})=>{const n=make('input',{type:'text',value:v??'',...attrs});if(cb)n.oninput=()=>cb(n.value);return n;};
 const statusText=(el,t)=>{el.textContent=t;};
 const groupNode=()=>({logic:'and',children:[]});
 const leafNode=()=>({field:'',operator:'eq',value:''});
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
 function validateProfiles(p){
  if(p.nspDataProfiles===undefined)return;
  const a=p.nspDataProfiles,ids=new Set(),labels=new Set();
  if(!Array.isArray(a)||a.length>100)throw Error('Invalid Data Profiles collection.');
  for(const x of a){
   if(!x||!only(x,['id','name','entity','revision','filter','sort','descending'])||!idOk(x.id)||!idOk(x.revision)||typeof x.name!=='string'||!x.name.trim()||x.name.length>100||
    ids.has(x.id)||labels.has(x.name.trim().toLocaleLowerCase())||!validEntity(x.entity)||!Object.hasOwn(names,x.sort)||typeof x.descending!=='boolean')throw Error('Invalid or duplicate Data Profile.');
   if(x.filter!==null)checkFilter(x.filter);
   ids.add(x.id);labels.add(x.name.trim().toLocaleLowerCase());
  }
 }
 function validateContext(p,c){
  if(c.sourceKind!==undefined&&!['query','legacy'].includes(c.sourceKind))throw Error('Invalid Hotel Context data source.');
  if(c.dataMode!==undefined&&!['static','live'].includes(c.dataMode))throw Error('Invalid Hotel Context data mode.');
  if(c.sourceKind==='query'&&c.sourceProfileId){
   const x=profile(p,c.sourceProfileId);
   if(!x||x.entity!=='projects')throw Error('Hotel Context must reference a Projects Data Profile in its own portfolio.');
  }
 }
 const kind=c=>c?.sourceKind||'legacy';
 const mode=c=>c?.dataMode||'static';
 const snapshotKind=s=>s?.source?.kind||'legacy';
 const currentSnapshot=(p,c)=>!!c?.snapshot&&c.snapshot.source.profileId===c.sourceProfileId&&snapshotKind(c.snapshot)===kind(c)&&
  (kind(c)!=='query'||profile(p,c.sourceProfileId)?.revision===c.snapshot.source.revision);
 const requestFor=x=>({entity:x.entity,profileId:x.id,revision:x.revision,filter:x.filter,sort:x.sort,descending:x.descending});
 async function api(path,method='GET',body,signal){
  const response=await fetch('./api/v1/'+path,{method,credentials:'same-origin',cache:'no-store',signal,
   ...(method==='GET'?{}:{headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(body)})});
  let result;try{result=await response.json();}catch{throw Error('Invalid Office response (HTTP '+response.status+').');}
  if(!response.ok)throw Error(typeof result?.message==='string'?result.message.slice(0,300):'Office HTTP '+response.status);
  return result;
 }
 function schemaValid(data,entity){
  if(data?.version!==1||data.entity!==entity||!Array.isArray(data.fields)||!data.fields.length||data.fields.length>100||
    data.fields.some(f=>!f||!Object.hasOwn(names,f.name)||!['text','integer','boolean','system'].includes(f.type)||typeof f.sortable!=='boolean'||!Array.isArray(f.operators)||!f.operators.length||f.operators.some(o=>!Object.hasOwn(ops,o))))throw Error('Unsupported NSPOffice query schema.');
  return data;
 }
 const cache=new Map();
 async function schema(entity,force=false){
  if(force)cache.delete(entity);
  if(!cache.has(entity)){const job=api('office-query/'+entity+'/schema').then(s=>schemaValid(s,entity));cache.set(entity,job);job.catch(()=>{if(cache.get(entity)===job)cache.delete(entity);});}
  return cache.get(entity);
 }
 function writeConnection(host){
  host.replaceChildren();
  const title=make('h3',{text:'NSPOffice Connection'}),note=make('p',{class:'muted',text:'Office application URL (for example http://localhost:8085 or http://localhost:8085/NSPOffice). Use a dedicated read-only Office account.'});
  const message=make('p',{role:'status',text:'Loading connection settings…'}),form=make('div',{class:'v355-office-fields'});
  const url=field(form,'Server URL',textField('http://localhost:8085',null,{maxlength:512,autocomplete:'off',placeholder:'http://localhost:8085'}));
  const username=field(form,'User Name',textField('',null,{maxlength:128,autocomplete:'off'}));
  const password=field(form,'Password',make('input',{type:'password',maxlength:512,autocomplete:'new-password',placeholder:'Enter password'}));
  const actions=make('div',{class:'toolbar'}),test=btn('Test Connection',()=>void submit(false)),save=btn('Save',()=>void submit(true),{class:'btn primary'});
  actions.append(test,save);host.append(title,note,form,actions,message);
  let busy=false,ready=false;
  const buttons=()=>{test.disabled=save.disabled=busy||!ready;};
  async function submit(commit){
   if(busy||!ready)return;busy=true;buttons();statusText(message,commit?'Testing and saving…':'Testing…');
   const payload={baseUrl:url.value.trim(),userName:username.value.trim(),password:password.value};
   password.value='';
   try{const r=await api(commit?'office-connection':'office-connection/test',commit?'PUT':'POST',payload);
    if(r?.status!=='Connected'||r.saved!==commit)throw Error('Connection was not confirmed.');
    if(commit){cache.clear();password.placeholder='Saved securely — leave blank to retain';}
    statusText(message,(commit?'Connected · Saved':'Connected · Test only (not saved)')+' · Projects: '+(r.projects?'Yes':'No')+' · Persons/Companies: '+(r.parties?'Yes':'No'));
   }catch(error){statusText(message,String(error.message||error));}
   finally{payload.password='';busy=false;buttons();}
  }
  buttons();void api('office-connection').then(r=>{
   if(!host.isConnected)return;url.value=r.baseUrl||'http://localhost:8085';username.value=r.userName||'';
   password.placeholder=r.passwordSet?'Saved securely — leave blank to retain':'Enter password';
   ready=true;statusText(message,(r.configured?'Configured · ':'Not Connected · ')+r.status);buttons();
  }).catch(error=>{if(host.isConnected){ready=true;statusText(message,String(error.message||error));buttons();}});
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
  if(!f||!f.operators.includes(node.operator))throw Error('Choose a valid field and operator.');
  if(['isNull','isNotNull'].includes(node.operator))return {field:f.name,operator:node.operator};
  function scalar(value){
   if(f.type==='boolean'){if(!['true','false'].includes(value))throw Error('Choose True or False.');return value==='true';}
   if(f.type==='integer'||f.type==='system'){
    if(!/^-?\d+$/.test(value.trim())||!Number.isSafeInteger(Number(value))||f.type==='system'&&Number(value)<=0)throw Error('Enter a valid integer for '+names[f.name]+'.');
    return Number(value);
   }
   value=value.trim();if(!value||value.length>300)throw Error('Enter 1–300 characters for '+names[f.name]+'.');return value;
  }
  let value;if(node.operator==='in'){
   const parts=String(node.value).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   if(parts.length<1||parts.length>20)throw Error('Enter 1–20 values, one per line.');value=parts.map(scalar);
  }else value=scalar(String(node.value));
  return {field:f.name,operator:node.operator,value};
 }
 let selectedPortfolio='',selectedProfile='',draft=null,loadedSchema=null,queryEpoch=0,queryBusy=false,previewPage=1,previewMore=false,queryOwner=null,queryWorkspace=null;
 const chosenPortfolio=()=>N.storeBy(selectedPortfolio);
 function fresh(entity='projects'){
  const used=new Set(profiles(chosenPortfolio()).map(x=>x.name.trim().toLocaleLowerCase()));let i=1;
  while(used.has(('Profile '+i).toLocaleLowerCase()))i++;
  return {id:'',name:'Profile '+i,entity,sort:'id',descending:false,filter:groupNode()};
 }
 function draftFrom(x){if(!x)return fresh();const filter=toDraft(x.filter);return {...clone(x),filter:filter.children?filter:{logic:'and',children:[filter]}};}
 function currentQuery(){
  if(!draft||!loadedSchema||loadedSchema.entity!==draft.entity)throw Error('Load the Office schema first.');
  const fields=loadedSchema.fields,name=draft.name.trim();
  if(!name||name.length>100)throw Error('Enter a Data Profile name.');
  if(!fields.some(x=>x.name===draft.sort&&x.sortable))throw Error('Choose a valid sort field.');
  return {id:draft.id||uid(),revision:uid(),name,entity:draft.entity,filter:compile(draft.filter,fields,true),sort:draft.sort,descending:draft.descending};
 }
 function queryBuilder(host){
  if(queryOwner!==state||queryWorkspace!==state.activeWorkspaceId){
   queryOwner=state;queryWorkspace=state.activeWorkspaceId;selectedPortfolio=state.activePortfolioId||'';selectedProfile='';draft=null;loadedSchema=null;queryEpoch++;queryBusy=false;
  }
  const list=state.portfolios||[];
  if(!list.length){host.replaceChildren(make('p',{text:'Create a portfolio before defining a Data Profile.'}));return;}
  if(!list.some(p=>p.id===selectedPortfolio)){selectedPortfolio=state.activePortfolioId&&list.some(p=>p.id===state.activePortfolioId)?state.activePortfolioId:list[0].id;selectedProfile='';draft=null;loadedSchema=null;}
  const p=chosenPortfolio();if(!draft)draft=draftFrom(profile(p,selectedProfile));
  host.replaceChildren();
  host.append(make('p',{class:'muted',text:'Profiles are saved inside the selected portfolio. They can be reused by multiple Hotel Contexts. Projects, Persons and Companies are read-only Office queries.'}));
  const header=make('div',{class:'v355-query-header'});
  field(header,'Portfolio',selector(list.map(x=>[x.id,x.name]),p.id,v=>{selectedPortfolio=v;selectedProfile='';draft=null;loadedSchema=null;queryEpoch++;queryBusy=false;queryBuilder(host);}));
  function editQuery(id){if(queryBusy)return;selectedProfile=id;draft=draftFrom(profile(p,id));loadedSchema=null;queryEpoch++;queryBusy=false;queryBuilder(host);}
  const grid=make('table',{class:'v355-query-preview','aria-label':'Saved Queries'}),head=make('thead'),headRow=make('tr');
  for(const label of ['Query Name','Data Type','Actions'])headRow.append(make('th',{text:label}));head.append(headRow);grid.append(head);
  const body=make('tbody');for(const q of profiles(p)){
   const row=make('tr');row.append(make('td',{text:q.name}),make('td',{text:entities.find(x=>x[0]===q.entity)?.[1]||q.entity}),make('td',{},[btn('Edit',()=>editQuery(q.id))]));body.append(row);
  }
  grid.append(body);host.append(make('h3',{text:'Saved Queries'}),btn('New Query',()=>editQuery('')),grid);
  field(header,'Query Name',textField(draft.name,v=>draft.name=v,{maxlength:100}));
  const entity=selector(entities,draft.entity,v=>{draft.entity=v;draft.filter=groupNode();draft.sort='id';loadedSchema=null;queryEpoch++;queryBusy=false;queryBuilder(host);});
  // A bound Projects profile must retain its entity contract.
  entity.disabled=!!draft.id&&N.collections(p).some(c=>kind(c)==='query'&&c.sourceProfileId===draft.id);
  field(header,'Data Type',entity);host.append(header);
  const filterHost=make('div',{class:'v355-filter-host'}),controls=make('div',{class:'v355-query-header'}),actions=make('div',{class:'toolbar'}),message=make('p',{role:'status',text:''}),output=make('div',{'data-v355-preview':''});
  host.append(make('h3',{text:'Filter Conditions'}),filterHost,controls,actions,message,output);
  const load=btn('Connect',()=>void loadSchema(true)),preview=btn('Preview',()=>void runPreview(1)),save=btn('Save Query',()=>void saveProfile(),{class:'btn primary'}),remove=btn('Delete Query',()=>void deleteProfile(),{class:'btn danger'});
  actions.append(load,preview,save,remove);
  function updateButtons(){const off=queryBusy||!loadedSchema||loadedSchema.entity!==draft.entity;preview.disabled=save.disabled=off;remove.disabled=queryBusy||!draft.id;load.disabled=queryBusy;}
  function drawGroup(group,depth=1,root=true,removeSelf=null){
   const box=make('fieldset',{class:'v355-filter-group'});
   const legend=make('legend',{text:root?'Match records':'Condition group'});box.append(legend);
   const head=make('div',{class:'toolbar'});
   head.append(selector([['and','AND — all conditions'],['or','OR — any condition']],group.logic,v=>group.logic=v),
    btn('+ Condition',()=>{if(group.children.length<20){group.children.push(leafNode());drawFilters();}}));
   if(depth<3)head.append(btn('+ Group',()=>{if(group.children.length<20){group.children.push(groupNode());drawFilters();}}));
   if(removeSelf)head.append(btn('Remove Group',removeSelf,{class:'btn danger'}));
   box.append(head);
   if(!group.children.length)box.append(make('small',{class:'muted',text:root?'No filters — all eligible records.':'Add at least one condition.'}));
   for(const [index,node] of group.children.entries()){
    const remove=()=>{group.children.splice(index,1);drawFilters();};
    if(node.children){box.append(drawGroup(node,depth+1,false,remove));continue;}
    const row=make('div',{class:'v355-filter-row'});
    const fields=loadedSchema.fields;
    let f=fields.find(x=>x.name===node.field);
    row.append(selector([['','Choose field'],...fields.map(x=>[x.name,names[x.name]])],node.field,v=>{node.field=v;node.operator=fields.find(x=>x.name===v)?.operators[0]||'eq';node.value='';drawFilters();}));
    const operators=selector((f?.operators||['eq']).map(x=>[x,ops[x]]),node.operator,v=>{node.operator=v;node.value='';drawFilters();});
    operators.disabled=!f;row.append(operators);
    let value;
    if(['isNull','isNotNull'].includes(node.operator))value=make('span',{class:'muted',text:'No value'});
    else if(f?.type==='boolean')value=selector([['','Select value'],['true','True'],['false','False']],node.value,v=>node.value=v);
    else if(f?.type==='system'&&Array.isArray(loadedSchema.systemOptions)&&loadedSchema.systemOptions.length&&node.operator==='eq'){
     const options=[['','Select executed system'],...loadedSchema.systemOptions.filter(x=>/^\d+$/.test(x.id)).map(x=>[x.id,(x.name||x.code||x.id)+' ('+x.id+')'])];
     if(node.value&&!options.some(x=>x[0]===node.value))options.push([node.value,'ID '+node.value]);
     value=selector(options,node.value,v=>node.value=v);
    }
    else if(node.operator==='in'&&f?.type==='system'&&Array.isArray(loadedSchema.systemOptions)&&loadedSchema.systemOptions.length){
     const selected=new Set(String(node.value).split(/\r?\n/).filter(Boolean)),items=loadedSchema.systemOptions.filter(x=>/^\d+$/.test(x.id));
     const options=items.map(x=>make('option',{value:x.id,text:(x.name||x.code||x.id)+' ('+x.id+')',...(selected.has(x.id)?{selected:''}:{})}));
     for(const id of selected)if(!items.some(x=>x.id===id))options.push(make('option',{value:id,text:'ID '+id,selected:''}));
     value=make('select',{multiple:'',size:4,'aria-label':'Executed systems'},options);value.onchange=()=>node.value=Array.from(value.selectedOptions).map(x=>x.value).join('\n');
    }
    else if(node.operator==='in'){value=make('textarea',{rows:3,placeholder:'One value per line (max 20)','aria-label':'Filter values'});value.value=node.value;value.oninput=()=>node.value=value.value;}
    else value=textField(node.value,v=>node.value=v,{maxlength:300,placeholder:f?.type==='system'?'System definition ID':f?.type==='integer'?'Integer':'Value','aria-label':'Filter value'});
    row.append(value,btn('Remove',remove,{class:'btn danger'}));box.append(row);
   }
   return box;
  }
  function drawFilters(){
   filterHost.replaceChildren();controls.replaceChildren();
   if(!loadedSchema){filterHost.append(make('p',{class:'muted',text:'Connect NSPOffice and load its query schema.'}));updateButtons();return;}
   filterHost.append(drawGroup(draft.filter));
   const sorts=loadedSchema.fields.filter(f=>f.sortable).map(f=>[f.name,names[f.name]]);
   field(controls,'Sort By',selector(sorts,draft.sort,v=>draft.sort=v));
   field(controls,'Order',selector([['asc','Ascending'],['desc','Descending']],draft.descending?'desc':'asc',v=>draft.descending=v==='desc'));
   updateButtons();
  }
  async function loadSchema(force=false){
   const epoch=++queryEpoch,entity=draft.entity,owner=state;
   queryBusy=true;updateButtons();statusText(message,'Loading fields…');
   try{const data=await schema(entity,force);
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    loadedSchema=data;statusText(message,'Connected · Fields loaded.');
   }catch(error){if(epoch===queryEpoch&&host.isConnected){loadedSchema=null;statusText(message,String(error.message||error));}}
   finally{if(epoch===queryEpoch){queryBusy=false;if(host.isConnected)drawFilters();}}
  }
  async function runPreview(page){
   if(queryBusy)return;let x;
   try{x=currentQuery();}catch(error){statusText(message,error.message);return;}
   const epoch=++queryEpoch,owner=state;
   queryBusy=true;updateButtons();statusText(message,'Querying Office…');output.replaceChildren();
   try{const r=await api('office-query/preview','POST',{...requestFor(x),page});
    if(epoch!==queryEpoch||state!==owner||!host.isConnected)return;
    if(r?.entity!==x.entity||r.page!==page||!Array.isArray(r.items)||r.items.length>50||typeof r.hasMore!=='boolean')throw Error('Invalid query preview.');
    previewPage=page;previewMore=r.hasMore;
    const table=make('table',{class:'v355-query-preview'}),thead=make('thead'),tr=make('tr');
    ['ID','Name','Hotel / Property','Country','City','Stars','Year'].forEach(t=>tr.append(make('th',{text:t})));thead.append(tr);table.append(thead);
    const body=make('tbody');
    for(const item of r.items){const row=make('tr');for(const value of [item.id,item.name,item.propertyName,item.country,item.city,item.stars,item.year])row.append(make('td',{text:String(value??'')}));body.append(row);}
    table.append(body);output.append(table);
    const prev=btn('Previous',()=>void runPreview(previewPage-1)),next=btn('Next',()=>void runPreview(previewPage+1));prev.disabled=page<=1;next.disabled=!previewMore;
    output.append(make('div',{class:'toolbar'},[prev,make('span',{text:'Page '+page+' · '+r.items.length+' records'}),next]));
    statusText(message,r.items.length?'Preview loaded. No data was changed.':'No matching records.');
   }catch(error){if(epoch===queryEpoch&&host.isConnected)statusText(message,error.message);}
   finally{if(epoch===queryEpoch){queryBusy=false;if(host.isConnected)updateButtons();}}
  }
  async function saveProfile(){
   if(queryBusy||p!==chosenPortfolio())return;let x;
   try{x=currentQuery();const check={nspDataProfiles:[...profiles(p).filter(v=>v.id!==x.id),x]};validateProfiles(check);}
   catch(error){statusText(message,error.message);return;}
   if(x.filter===null&&!confirm('Save a query for all eligible '+x.entity+'?'))return;
   queryBusy=true;updateButtons();const owner=state,epoch=queryEpoch;
   try{
    if(!await N.change(p,'nspDataProfiles',a=>{const i=a.findIndex(y=>y.id===x.id);if(x.entity!=='projects'&&N.collections(p).some(c=>kind(c)==='query'&&c.sourceProfileId===x.id))return false;if(i<0)a.push(x);else a[i]=x;validateProfiles({nspDataProfiles:a});}))throw Error('Data Profile was not saved.');
    if(state!==owner||epoch!==queryEpoch)return;
    selectedProfile=x.id;draft=draftFrom(x);queryBusy=false;queryBuilder(host);host.querySelector('[role=status]').textContent='Data Profile saved. Use Set Data Source in Hotel Context.';
   }catch(error){if(epoch===queryEpoch)statusText(message,error.message);}
   finally{if(epoch===queryEpoch){queryBusy=false;updateButtons();}}
  }
  async function deleteProfile(){
   const id=draft.id;if(!id||queryBusy||!confirm('Delete this Data Profile?'))return;
   if(N.collections(p).some(c=>kind(c)==='query'&&c.sourceProfileId===id)){statusText(message,'Detach the profile from all Hotel Contexts first.');return;}
   queryBusy=true;updateButtons();try{
    if(!await N.change(p,'nspDataProfiles',a=>{if(N.collections(p).some(c=>kind(c)==='query'&&c.sourceProfileId===id))return false;const i=a.findIndex(x=>x.id===id);if(i<0)return false;a.splice(i,1);}))throw Error('Profile was not deleted.');
    selectedProfile='';draft=fresh();queryBusy=false;if(host.isConnected)queryBuilder(host);
   }catch(error){statusText(message,error.message);}finally{queryBusy=false;updateButtons();}
  }
  drawFilters();if(!loadedSchema)void loadSchema();
 }
 const settingsBefore=settingsView;
 settingsView=function(){return settingsBefore.apply(this,arguments)+'<section class="panel v355-office" data-v355-office-settings></section><section class="panel"><h3>Data Query Builder</h3><p class="muted">Define reusable data profiles for Projects, Persons and Companies.</p><button type="button" class="btn" data-v355-open-query>Open Data Query Builder</button></section>';};
 const group=menuGroups.find(g=>g[0]==='عملیات');if(group&&!group[1].some(x=>x[0]===route))group[1].push([route,'Data Query Builder']);
 function mount(){
  if(tab==='settings'){
   const host=document.querySelector('[data-v355-office-settings]');if(host&&!host.dataset.v355Mounted){host.dataset.v355Mounted='1';writeConnection(host);}
  }
  if(tab===route){
   const app=document.getElementById('app');if(!app)return;
   app.replaceChildren(make('h2',{text:'Data Query Builder'}));
   const host=make('section',{class:'panel v355-query','data-v355-query':''});app.append(host);queryBuilder(host);
  }
 }
 document.addEventListener('click',e=>{if(e.target.closest?.('[data-v355-open-query]')){e.preventDefault();void go(route);}},true);
 const before=render;render=function(){const result=before.apply(this,arguments);mount();return result;};
 Object.assign(N,{dataProfiles:profiles,dataProfile:profile,validateProfiles,validateContext,sourceKind:kind,dataMode:mode,currentSnapshot,queryRequest:requestFor,officeApi:api,openQueryBuilder:async(p)=>{queryOwner=state;queryWorkspace=state.activeWorkspaceId;selectedPortfolio=p?.id||state.activePortfolioId;selectedProfile='';draft=null;loadedSchema=null;queryEpoch++;queryBusy=false;await go(route);}});
 mount();
})(V13);
