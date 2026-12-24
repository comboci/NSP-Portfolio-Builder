
/* V137 — independent pages, categorized global templates and linked custom
   components. Legacy master/section records are not part of the active page-first model. */
(function(){
 'use strict';
 const V=window.V13,copy=v13Copy,html=esc;
 addPage=function(){return newPage();};
 const groups=()=>state.templateCategories||[];
 const templates=()=>state.templates||[];
 const components=()=>state.customComponents||[];
 let filter='all',searchQuery='',treeInitialized=false;
 const expandedGroups=new Set();
 const group=id=>groups().find(g=>g.id===id);
 const systemGroupNamesEn=new Map([
  ['cover',['جلد','Cover']],['contents',['فهرست','Table of Contents']],
  ['about',['معرفی','Introduction']],['projects',['پروژه‌ها','Projects']],
  ['gallery',['گالری','Gallery']],['final',['صفحه پایانی','Closing Page']],['other',['سایر','Other']]
 ]);
 const generatedGroupName=n=>'گروه جدید '+n.toLocaleString('fa-IR');
 function systemGroupDisplayEn(g){
  const pair=systemGroupNamesEn.get(g.id);
  if(g.pbSystemTemplateGroup===g.id&&pair?.[0]===g.name)return pair[1];
  const marker=g.pbGeneratedTemplateGroupName;
  if(marker?.id===g.id&&marker?.v===1&&Number.isSafeInteger(marker.ordinal)&&marker.ordinal>0&&g.name===generatedGroupName(marker.ordinal))
   return 'New group '+marker.ordinal;
  return g.name;
 }
 function groupNameAttribute(fa,en){
  return fa===en?'':' data-pb-template-group-name-en="'+html(en)+'"';
 }
 function groupPath(id,english=false){
  const names=[],seen=new Set();let current=group(id);
  while(current&&!seen.has(current.id)){
   names.unshift(english?systemGroupDisplayEn(current):current.name);seen.add(current.id);current=group(current.parentId);
  }
  return names;
 }
 function groupWithin(candidateId,ancestorId){
  const visited=new Set();let id=candidateId;
  while(id&&!visited.has(id)){
   if(id===ancestorId)return true;
   visited.add(id);id=group(id)?.parentId||null;
  }
  return false;
 }
 function expandToGroup(id){
  const visited=new Set();let g=group(id);
  while(g&&!visited.has(g.id)){
   visited.add(g.id);expandedGroups.add(g.id);g=group(g.parentId);
  }
 }
 function initTree(){
  if(treeInitialized)return;treeInitialized=true;
  for(const g of groups().filter(g=>!g.parentId))expandedGroups.add(g.id);
 }
 function allowed(){if(V.saveBlocked||V.saveError||V.persistencePending){alert('ابتدا وضعیت ذخیره را تعیین تکلیف کنید.');return false;}return true;}
  async function persist(rollbackBeforeQueue){
   const owner=state;
   if(!await v329PersistChange(owner,()=>{if(typeof rollbackBeforeQueue!=='function')throw Error('Rollback مشخص نشده است.');rollbackBeforeQueue();}))return false;
   return v329AfterCommit(owner,()=>render());
  }
 function pageDestination(){
  const owner=state,portfolio=owner.portfolios?.find(p=>p.id===owner.activePortfolioId);
  if(owner.projectRegistryEmpty===true||!portfolio||portfolio.pages!==owner.pages){
   alert('برای ساخت صفحه، ابتدا یک پورتفولیو ایجاد یا انتخاب کنید.');return null;
  }
  return {owner,portfolio};
 }
 async function newPage(templateId,destination=pageDestination()){
  if(!destination||!allowed())return false;
  const {owner,portfolio}=destination,before=portfolio.pages;
  if(owner!==state||portfolio!==owner.portfolios.find(p=>p.id===owner.activePortfolioId)||owner.pages!==before)return false;
  const initial=templateId?templates().find(t=>t.id===templateId):null;
  if(templateId&&!initial)return false;
  const ordinal=state.pages.length+1;
  const title='صفحه '+ordinal;
  const author=state.activeWorkspaceCreator?{value:state.activeWorkspaceCreator,kind:state.activeWorkspaceCreatorKind==='local-default'&&state.activeWorkspaceCreator==='کاربر محلی'?'local-default':'custom'}:v225AuthorPreference();
  const p={id:uid(),createdAt:new Date().toISOString(),createdBy:author.value,createdByKind:author.kind,title,
   body:'',image:'',chartLabels:'',chartValues:'',visualObjects:[],locked:false,contentLocked:false,snapshot:null};
  p.designMode='independent';
  p.pbDefaultName=pbMakeDefaultName('page',p.id,title,true,ordinal);
  try{if(initial)writeTemplateToPage(initial,p);}catch(error){alert(String(error.message||error));return false;}
  const next=before.concat(p);
  owner.pages=portfolio.pages=next;
  if(!await v329PersistChange(owner,()=>{owner.pages=portfolio.pages=before;}))return false;
  return v329AfterCommit(owner,()=>portfolio===owner.portfolios.find(x=>x.id===owner.activePortfolioId)&&
   owner.pages===next&&portfolio.pages===next&&visualOpenPage(p.id));
 }
 function templateContents(p=V.editor?.currentPage?.()?page():null){
  if(!p)return null;
  const objects=copy(p.visualObjects||[]);
  if(V.textFlow?.hasRecovery(p)||objects.some(o=>o.flowFullText!=null||o.flowId!=null)||
     V.pageOwner(p)?.pages.some(pg=>pg.flowGenerated?.sourcePageId===p.id))
   throw Error('قالب عمومی نمی‌تواند رابطه یا متن کامل جریان یک صفحه را منتقل کند.');
  const publicIds=new Set((state.globalImageLibrary||[]).map(a=>a.id));
  for(const o of objects){
   if(o.type==='custom'||o.type==='nspComponent'||o.nspBinding)throw Error('قالب عمومی نمی‌تواند به اتصال دادهٔ محلی وابسته باشد.');
   if(o.type==='image'&&!o.assetId&&(o.src||o.image||o.dataUrl))throw Error('عکس بدون شناسه عمومی در قالب مجاز نیست.');
  }
  for(const id of v111AssetIds(objects)){
   if(!publicIds.has(id))throw Error('تصویر خصوصی یا ناموجود در قالب عمومی مجاز نیست: '+id);
  }
  const scene=V.resolvePage(p);
  const localOrder=new Map(scene.objects.filter(o=>o.origin==='page').map((o,i)=>[o.id,i]));
  objects.sort((a,b)=>(localOrder.get(a.id)??Infinity)-(localOrder.get(b.id)??Infinity));
  return {objects,layers:copy((scene.layers||[]).filter(l=>l.origin==='page')),style:copy(p.pageStyleOverrides||{})};
 }
 async function saveTemplate(updateId){
  if(!allowed())return;
  let contents;try{contents=templateContents();}catch(e){return alert(String(e?.message||e));}
  if(!contents)return alert('ابتدا صفحه‌ای در ویرایشگر باز کنید.');
  if(updateId){
   const target=templates().find(t=>t.id===updateId);if(!target)return;
   if(!confirm('طراحی قالب «'+target.name+'» با طراحی فعلی صفحه جایگزین شود؟'))return;
   const before=templates().slice();
   state.templates=before.map(t=>t===target?{...t,...contents,updatedAt:new Date().toISOString()}:t);
   await persist(()=>{state.templates=before;});
   return;
  }
  await createTemplate(contents);
 }
 async function createTemplate(contents={objects:[],layers:[],style:{}},targetGroupId=null){
  if(!allowed())return;
  const usedNames=new Set(templates().map(t=>String(t.name||'').trim()));
  const suggestion=ordinal=>V.ui?.templateWorkflowText?.('new-name',{ordinal})??'قالب جدید '+ordinal.toLocaleString('fa-IR');
  let defaultNumber=1;
  while(usedNames.has(suggestion(defaultNumber)))defaultNumber++;
  const name=prompt('نام قالب جدید:',suggestion(defaultNumber));
  if(!name?.trim())return;
  let chosen=group(targetGroupId||filter);
  if(!chosen){
   const options=groups();
   const englishPrompt=V.ui?.templateWorkflowText?.('choose-group',{groups:options.map(g=>groupPath(g.id,true).join(' / '))});
   const pick=prompt(englishPrompt??('قالب در کدام گروه ساخته شود؟\n'+options.map((g,i)=>(i+1)+' — '+groupPath(g.id).join(' / ')).join('\n')),'1');
   if(pick===null)return;
   chosen=options[Number(pick)-1];
   if(!chosen)return alert('گروه معتبر نیست.');
  }
  const created={id:uid(),name:name.trim(),categoryId:chosen.id,createdAt:new Date().toISOString(),...contents};
  const owner=state;
  templates().push(created);
  if(!await persist(()=>{owner.templates=owner.templates.filter(t=>t.id!==created.id);}))return;
  if(await v329AfterCommit(owner,()=>{filter=chosen.id;expandToGroup(chosen.id);return render();}))return created;
 }
 function instantiate(t,p,keepDefaultLayer=false){
  const original=copy(t.objects||[]);
  const ids=new Map(original.map(o=>[o.id,uid()]));
  const gids=new Map(),lids=new Map();
  const layers=copy(t.layers||[]).map(l=>{
   const id=keepDefaultLayer&&l.id==='default'?'default':uid();lids.set(l.id,id);
   return {...l,id,origin:'page',ownerId:p.id,key:JSON.stringify(['page',p.id,id]),templateSourceId:t.id};
  });
  const objects=original.map(o=>{
   o.id=ids.get(o.id);
   if(o.blockId)o.blockId=ids.get(o.blockId)||'';
   if(o.groupId){if(!gids.has(o.groupId))gids.set(o.groupId,uid());o.groupId=gids.get(o.groupId);o.groupOrigin='page';o.groupOwnerId=p.id;}
   o.layerId=lids.get(o.layerId)||'default';o.layerOrigin='page';o.layerOwnerId=p.id;
   o.templateSourceId=t.id;
   for(const k of ['origin','ownerId','groupKey','layerKey'])delete o[k];
   return o;
  });
  return {objects,layers};
 }
 function openTemplate(id){
  if(!allowed())return;
  const t=templates().find(x=>x.id===id);if(!t)return;
  const p={id:t.id,designMode:'independent',title:t.name,pageStyleOverrides:copy(t.style||{})};
  const scene=instantiate(t,p,true);p.visualObjects=scene.objects;p.layers=scene.layers;
  V.editor.openCatalogDraft(p);
 }
 V.saveCatalogDraft=async function(stay=false){
  const p=V.editor.catalogDraft();if(!p||!allowed())return false;
  const definitionId=V.editor.catalogDefinitionId();
  if(definitionId)return saveComponentDraft(definitionId,p,stay);
  if(!p.title.trim())return alert('نام قالب را وارد کنید.');
  const existing=templates().find(t=>t.id===p.id);if(!existing)return false;
  let contents;try{contents=templateContents(p);}catch(e){alert(String(e?.message||e));return false;}
  const before=templates().slice(),original=JSON.stringify(p);
  state.templates=before.map(t=>t===existing?{...t,...contents,name:p.title.trim(),updatedAt:new Date().toISOString()}:t);
  if(!await persist(()=>{state.templates=before;}))return false;
  if(JSON.stringify(V.editor.catalogDraft())!==original)return false;
  if(stay){V.editor.ackSavedCatalogDraft?.();V.refreshStatus?.();render();return true;}
  V.editor.closeCatalogDraft();await go('v137library');return true;
 };
 function templateKeepsFlow(p){
  if(V.textFlow?.hasRecovery(p))return false;
  const owner=V.pageOwner(p),replaced=(p.visualObjects||[]).filter(o=>o.templateSourceId);
  if(replaced.some(o=>o.flowFullText!=null||o.flowId!=null))return false;
  const doomed=new Set(replaced.map(o=>o.id));
  return !owner?.pages.some(pg=>pg.flowGenerated?.sourcePageId===p.id&&doomed.has(pg.flowGenerated.sourceObjectId));
 }
 function writeTemplateToPage(t,p){
  if(t.objects?.some(o=>Object.hasOwn(o,'flowContinuationId')||o.flowFullText!=null||o.flowId!=null))
   throw Error('قالب دارای نشانگر یا متن کامل جریان قدیمی است؛ پیش از اعمال، محتوای آن را تعیین تکلیف کنید.');
  const next=instantiate(t,p);
  const previous=V.resolvePage(p);
  const standalone=(p.visualObjects||[]).filter(o=>!o.templateSourceId);
  const survivingIds=new Set(standalone.map(o=>o.id));
  const usedLayers=new Set(previous.objects.filter(o=>survivingIds.has(o.id)).map(o=>o.layerId));
  p.visualObjects=standalone.map(o=>o.blockId&&!survivingIds.has(o.blockId)?{...o,blockId:''}:o).concat(next.objects);
  p.layers=(p.layers||[]).filter(l=>!l.templateSourceId||usedLayers.has(l.id)).concat(next.layers);
  const layerIds=new Set(p.layers.map(l=>l.id).concat('default'));
  const localToken=id=>JSON.stringify(['page',p.id,id]);
  p.objectOrder=previous.objects.filter(o=>survivingIds.has(o.id)).concat(next.objects).map(o=>localToken(o.id));
  p.layerOrder=previous.layers.filter(l=>layerIds.has(l.id)).concat(next.layers).map(l=>localToken(l.id));
  p.pageTemplateId=t.id;
  p.pageStyleOverrides=Object.assign({},t.style||{});
 }
 async function persistTemplateToPage(owner,portfolioId,target,template){
  if(owner!==state||owner.activePortfolioId!==portfolioId||!owner.pages.includes(target)||!v329CanMutate())return false;
  const completeHistory=V.editor.beginTemplatePageHistory?.(owner,portfolioId,target);
  const previous=copy(target),undoNumber=V.preparePortfolioNumberMutation(owner);
  if(!undoNumber)return false;
  const undo=()=>{Object.keys(target).forEach(k=>delete target[k]);Object.assign(target,previous);undoNumber();};
  try{writeTemplateToPage(template,target);}catch(error){undo();alert(String(error?.message||error));return false;}
  const pageScope=undoNumber.changed?null:[owner.activeWorkspaceId,portfolioId,target];
  const persisted=await v329PersistChange(owner,undo,{pageScope});
  if(persisted)completeHistory?.();
  return persisted;
 }
 async function applyTemplate(id){
  if(!allowed())return;
  const p=page(),t=templates().find(x=>x.id===id);
  if(!p||!t)return alert('صفحه یا قالب انتخاب نشده است.');
  if(p.locked||p.contentLocked)return alert('صفحه قفل است.');
  const owner=state,portfolioId=owner.activePortfolioId;
  const stillSelected=()=>owner===state&&owner.activePortfolioId===portfolioId&&page()===p&&
   templates().find(x=>x.id===id)===t&&allowed()&&!p.locked&&!p.contentLocked;
  if((p.visualObjects||[]).some(o=>o.templateSourceId)&&
    !confirm('عناصر قالب قبلی جایگزین شوند؟ آبجکت‌های مستقلی که اضافه کرده‌اید حفظ می‌شوند.'))return;
  if(!stillSelected())return;
  if(tab==='v137library'){
   const portfolio=(owner.portfolios||[]).find(x=>x.id===portfolioId);
   const pageEn=pbEnglishDefaultName('page',p.id,p.title,p.pbDefaultName)??p.title;
   const portfolioEn=portfolio?(pbEnglishDefaultName('portfolio',portfolio.id,portfolio.name,portfolio.pbDefaultName)??portfolio.name):null;
   const fa='قالب «'+t.name+'» روی صفحه «'+(p.title||'بدون عنوان')+'» در پورتفولیوی «'+(portfolio?.name||'نامشخص')+'» اعمال شود؟\nعناصر مستقل صفحه حفظ خواهند شد.';
   const en='Apply template “'+t.name+'” to page “'+(pageEn||'Untitled')+'” in portfolio “'+(portfolioEn||'Unknown')+'”?\nIndependent objects on the page will be kept.';
   const accepted=V.ui?.confirmAsync
    ? await V.ui.confirmAsync(fa,{localizedMessage:{en,fa}})
    : confirm(V.ui?.templateWorkflowText?.('apply',{name:t.name,page:pageEn,portfolio:portfolioEn})??fa);
   if(!accepted||!stillSelected())return;
  }
  if(!templateKeepsFlow(p))return alert('ابتدا صفحات ادامه را از جریان مبدأ مستقل کنید.');
   if(await persistTemplateToPage(owner,portfolioId,p,t))
    await v329AfterCommit(owner,()=>render());
 }

 // V235: embedded categorized template chooser, scoped to one selected portfolio page.
 V.templateChooser={
  open(pageId){
   if(tab!=='visual'||V.pageEditScope!=='project')return false;
   const source=state.pages?.find(p=>p.id===pageId) ,owner=state,portfolioId=state.activePortfolioId;
   if(!source)return false;
   document.querySelector('[data-v235-template-overlay]')?.remove();
   const focus=document.activeElement,root=document.createElement('div');
   root.className='v235-template-overlay no-print';root.dataset.v235TemplateOverlay='1';root.dataset.v235TemplatePage=pageId;
   root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
   root.setAttribute('aria-label','انتخاب قالب صفحه');
   const chooserEnglish=text=>' data-pb-chooser-en="'+html(text)+'"';
   const pageTitle=source.title||'صفحه';
   const pageTitleEn=pbEnglishDefaultName('page',source.id,source.title,source.pbDefaultName)??(source.title||'Page');
   let chosenGroup='all',query='',busy=false;
   function close(){
    root.remove();document.removeEventListener('keydown',key,true);
    if(focus?.isConnected)focus.focus({preventScroll:true});
   }
   function cards(){
    const list=templates().filter(t=>(chosenGroup==='all'||groupWithin(t.categoryId,chosenGroup))&&
      (!query||[t.name,groupPath(t.categoryId).join(' / '),groupPath(t.categoryId,true).join(' / ')].join(' ').toLocaleLowerCase().includes(query)));
    const mount=root.querySelector('[data-v235-template-results]');if(!mount)return;
    mount.innerHTML=list.length?
      '<div class="v235-template-count"'+chooserEnglish(list.length.toLocaleString('en')+(list.length===1?' template found':' templates found'))+'>'+list.length.toLocaleString('fa-IR')+' قالب پیدا شد</div>'+
      '<div class="v235-template-grid">'+list.slice(0,30).map(t=>
        '<button type="button" class="v235-template-choice" data-v235-choose-template="'+html(t.id)+'" title="نسبت دادن «'+html(t.name)+'» به صفحه"'+chooserEnglish('Apply “'+t.name+'” · '+groupPath(t.categoryId,true).join(' / '))+'>'+
        '<div class="v235-template-thumb">'+templateThumb(t)+'</div><strong>'+html(t.name)+'</strong>'+
        '<small'+chooserEnglish(groupPath(t.categoryId,true).join(' / '))+'>'+html(groupPath(t.categoryId).join(' / '))+'</small></button>').join('')+'</div>'+
      (list.length>30?'<p class="muted"'+chooserEnglish('Showing the first 30 templates. Search to find more.')+'>۳۰ مورد اول نمایش داده شده؛ برای موارد دیگر جستجو کنید.</p>':''):
      '<p class="muted"'+chooserEnglish('No templates match this filter.')+'>قالبی با این فیلتر پیدا نشد.</p>';
   }
   root.innerHTML='<div class="v235-template-dialog" role="document">'+
    '<header><div><strong'+chooserEnglish('Choose a template for “'+pageTitleEn+'”')+'>انتخاب قالب برای «'+html(pageTitle)+'»</strong>'+
    '<small'+chooserEnglish('Browse the template library, choose a category, or search.')+'>از کتابخانهٔ اصلی قالب‌ها، دسته‌بندی یا جستجو استفاده کنید.</small></div>'+
    '<button type="button" class="btn" data-v235-close'+chooserEnglish('Cancel')+'>انصراف ×</button></header>'+
    '<div class="v235-template-search"><label>جستجو در قالب‌ها <input type="search" data-v235-template-search placeholder="نام قالب یا دسته‌بندی"></label></div>'+
    '<div class="v235-template-body"><aside class="v235-template-categories">'+
    '<button type="button" data-v235-category="all" class="v235-active"'+chooserEnglish('All templates')+'>همهٔ قالب‌ها</button>'+
    groups().map(g=>'<button type="button" data-v235-category="'+html(g.id)+'" style="padding-inline-start:'+(10+12*(groupPath(g.id).length-1))+'px"'+chooserEnglish('▸ '+systemGroupDisplayEn(g))+'>'+
      '▸ '+html(g.name)+'</button>').join('')+'</aside>'+
    '<section data-v235-template-results class="v235-template-results" aria-live="polite"></section></div></div>';
   cards();
   const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
   document.addEventListener('keydown',key,true);
   root.addEventListener('click',async e=>{
    if(e.target===root||e.target.closest?.('[data-v235-close]')){close();return;}
    const groupButton=e.target.closest?.('[data-v235-category]');
    if(groupButton){
     chosenGroup=groupButton.dataset.v235Category;
     root.querySelectorAll('[data-v235-category]').forEach(b=>b.classList.toggle('v235-active',b===groupButton));
     cards();return;
    }
    const item=e.target.closest?.('[data-v235-choose-template]');
    if(!item||busy)return;
    const target=state.pages?.find(p=>p.id===pageId),template=templates().find(t=>t.id===item.dataset.v235ChooseTemplate);
     if(state!==owner||state.activePortfolioId!==portfolioId||target!==source||!template){alert('مالکیت صفحه یا قالب تغییر کرده است.');return;}
    if(!allowed()||target.locked||target.contentLocked)return;
    if(!templateKeepsFlow(target))return alert('ابتدا صفحات ادامه را از جریان مبدأ مستقل کنید.');
    if((target.visualObjects||[]).some(o=>o.templateSourceId)&&
      !confirm('عناصر قالب فعلی صفحه جایگزین شوند؟ آبجکت‌های مستقل حفظ می‌شوند.'))return;
    busy=true;
     try{
      if(await persistTemplateToPage(owner,portfolioId,target,template))
       await v329AfterCommit(owner,()=>{close();return visualOpenPage(pageId);});
     }finally{busy=false;}
   });
   root.addEventListener('input',e=>{
    if(!e.target.matches?.('[data-v235-template-search]'))return;
    query=e.target.value.trim().toLocaleLowerCase();cards();
   });
   document.body.appendChild(root);
   root.querySelector('[data-v235-template-search]')?.focus();
   return true;
  }
 };
 async function addGroup(parentId=null){
  if(!allowed())return;
  const parent=parentId?group(parentId):null;
  if(parentId&&!parent)return alert('گروه والد پیدا نشد.');
  const siblings=groups().filter(g=>(g.parentId||null)===(parentId||null));
  const siblingNames=new Set(siblings.map(g=>g.name.trim().toLocaleLowerCase()));
  const visibleNames=new Set(siblings.map(g=>systemGroupDisplayEn(g).trim().toLocaleLowerCase()));
  let ordinal=1,proposal=generatedGroupName(ordinal);
  while(siblingNames.has(proposal.toLocaleLowerCase())||visibleNames.has(('New group '+ordinal).toLocaleLowerCase()))
    proposal=generatedGroupName(++ordinal);
  const fallback=parent?'نام زیرگروه در «'+parent.name+'»:':'نام گروه اصلی جدید:';
  const display=V.ui?.templateWorkflowText?.('new-folder',parent?{name:systemGroupDisplayEn(parent)}:{});
  const displayProposal=V.ui?.templateWorkflowText?.('group-default-name',{ordinal})??proposal;
  const hosted=V.ui?.promptDefaultName;
  const answer=hosted?await hosted(display??fallback,displayProposal,parentId):{value:prompt(fallback,proposal),usedDefault:false};
  const proposed=answer?.usedDefault===true?proposal:answer?.value;
  if(typeof proposed!=='string'||!proposed.trim())return;
  const clean=proposed.trim();
  if(clean.length>80)return alert('نام گروه حداکثر ۸۰ نویسه است.');
  if(siblingNames.has(clean.toLocaleLowerCase()))return alert('در این شاخه گروه هم‌نام وجود دارد.');
  const created={id:uid(),name:clean,parentId:parentId||null};
  if(answer.usedDefault===true)created.pbGeneratedTemplateGroupName={id:created.id,v:1,ordinal};
  groups().push(created);
  if(await persist(()=>{state.templateCategories=groups().filter(g=>g.id!==created.id);})){
   filter=created.id;expandToGroup(created.id);render();
  }
 }
 async function renameGroup(id){
  if(!allowed())return;const g=group(id);if(!g)return;
  const value=prompt('نام گروه:',g.name);if(!value?.trim())return;
  const next=value.trim();
  if(next.length>80)return alert('نام گروه حداکثر ۸۰ نویسه است.');
  if(groups().some(x=>x.id!==id&&(x.parentId||null)===(g.parentId||null)&&
     x.name.trim().toLocaleLowerCase()===next.toLocaleLowerCase()))return alert('در این شاخه گروه هم‌نام وجود دارد.');
  const previous=g.name,hadOrigin=Object.hasOwn(g,'pbSystemTemplateGroup'),origin=g.pbSystemTemplateGroup;
  const hadGenerated=Object.hasOwn(g,'pbGeneratedTemplateGroupName'),generated=g.pbGeneratedTemplateGroupName;
  if(next===previous)return;
  g.name=next;delete g.pbSystemTemplateGroup;delete g.pbGeneratedTemplateGroupName;
  await persist(()=>{g.name=previous;if(hadOrigin)g.pbSystemTemplateGroup=origin;if(hadGenerated)g.pbGeneratedTemplateGroupName=generated;});
 }
 async function moveGroup(id){
  if(!allowed())return;const g=group(id);if(!g)return;
  const possible=[{id:null,fa:'گروه‌بندی قالب‌ها (ریشه)',en:'Template groups (root)'},
   ...groups().filter(p=>!groupWithin(p.id,id)).map(p=>({id:p.id,fa:groupPath(p.id).join(' / '),en:groupPath(p.id,true).join(' / ')}))];
  const faQuestion='انتقال «'+g.name+'» به زیر کدام گروه؟',enQuestion='Move group “'+systemGroupDisplayEn(g)+'” under which group?';
  const fa=faQuestion+'\n'+possible.map((p,i)=>(i+1)+' — '+p.fa).join('\n');
  const en=enQuestion+'\n'+possible.map((p,i)=>(i+1)+' — '+p.en).join('\n');
  // Keep the intended destination stable when only the prompt language changes.
  const originalParent=g.parentId||null,initial=String(Math.max(1,possible.findIndex(p=>p.id===originalParent)+1));
  const pick=V.ui?.promptAsync
   ? await V.ui.promptAsync(faQuestion,initial,{localizedMessage:{en,fa}})
   : prompt(V.ui?.templateWorkflowText?.('move-folder',{name:systemGroupDisplayEn(g),groups:possible.map(p=>p.en)})??fa,initial);
  if(pick===null)return;
  const next=possible[Number(pick)-1];if(!next||next.id!==null&&(!group(next.id)||groupWithin(next.id,id)))return alert('مقصد نامعتبر است.');
  if(!allowed()||group(id)!==g||(g.parentId||null)!==originalParent)return;
  if(groups().some(x=>x.id!==id&&(x.parentId||null)===next.id&&x.name.trim().toLocaleLowerCase()===g.name.trim().toLocaleLowerCase()))
   return alert('در مقصد، گروه هم‌نام وجود دارد.');
  const oldParent=g.parentId||null;g.parentId=next.id;
  if(await persist(()=>{g.parentId=oldParent;})){filter=g.id;expandToGroup(g.id);render();}
 }
 async function deleteGroup(id){
  if(!allowed())return;const g=group(id);if(!g)return;
  if(groups().length<=1)return alert('حداقل یک گروه قالب باید باقی بماند.');
  if(groups().some(child=>child.parentId===id))return alert('ابتدا زیرگروه‌های این گروه را جابه‌جا یا حذف کنید.');
  if(templates().some(t=>t.categoryId===id))return alert('ابتدا قالب‌های این گروه را جابه‌جا یا حذف کنید.');
  const originalName=g.name;
  const fa='گروه خالی «'+originalName+'» حذف شود؟',en='Delete empty group “'+systemGroupDisplayEn(g)+'”?';
  const accepted=V.ui?.confirmAsync
   ? await V.ui.confirmAsync(fa,{localizedMessage:{en,fa}})
   : confirm(V.ui?.templateWorkflowText?.('delete-folder',{name:systemGroupDisplayEn(g)})??fa);
  if(!accepted)return;
  // The dialog can stay open while a different locale or workspace state arrives.
  const current=group(id);
  if(!allowed()||current!==g||current.name!==originalName||groups().length<=1||
   groups().some(child=>child.parentId===id)||templates().some(t=>t.categoryId===id))return;
  const before=groups().slice();
  state.templateCategories=groups().filter(x=>x.id!==id);
  if(await persist(()=>{state.templateCategories=before;})){
   if(filter===id)filter=g.parentId||'all';
   expandedGroups.delete(id);render();
  }
 }
 async function copyTemplate(id){
  if(!allowed())return;
  const source=templates().find(t=>t.id===id);if(!source)return;
  const proposal=V.ui?.templateWorkflowText?.('copy-name',{name:source.name})??source.name+' (کپی)';
  const name=prompt('نام کپی قالب:',proposal);if(!name?.trim())return;
  const created={...copy(source),id:uid(),name:name.trim(),createdAt:new Date().toISOString()};
  templates().push(created);
  await persist(()=>{state.templates=templates().filter(t=>t!==created);});
 }
 function previewTemplate(id){
  const t=templates().find(k=>k.id===id);if(!t)return;
  const p={id:'template-preview-'+t.id,designMode:'independent',pageStyleOverrides:t.style||{}};
  const next=instantiate(t,p,true);p.visualObjects=next.objects;p.layers=next.layers;
  const dialog=document.createElement('dialog');
  dialog.setAttribute('data-pb-template-preview','');
  dialog.style.cssText='max-width:95vw;max-height:92vh;overflow:auto;';
  dialog.innerHTML='<form method="dialog" class="toolbar"><strong>'+html(t.name)+'</strong><button class="btn" autofocus>بستن</button></form>'+V.renderDocument(p,1);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.appendChild(dialog);dialog.showModal();
 }
 async function renameTemplate(id){
  if(!allowed())return;const t=templates().find(x=>x.id===id);if(!t)return;
  const name=prompt('نام قالب:',t.name);if(!name?.trim())return;
  const previous=t.name;t.name=name.trim();await persist(()=>{t.name=previous;});
 }
 async function moveTemplate(id){
  if(!allowed())return;const t=templates().find(x=>x.id===id);if(!t)return;
  // The prompt display follows the locale, while the ordinal always maps to the
  // same captured destination ID. Authored group names are not translated.
  const options=groups().map(g=>({id:g.id,fa:groupPath(g.id).join(' / '),en:groupPath(g.id,true).join(' / ')}));
  const fa='قالب به کدام گروه منتقل شود؟\n'+options.map((g,i)=>(i+1)+' — '+g.fa).join('\n');
  const en='Move the template to which group?\n'+options.map((g,i)=>(i+1)+' — '+g.en).join('\n');
  const initial=String(Math.max(1,options.findIndex(g=>g.id===t.categoryId)+1)),originalCategory=t.categoryId;
  const pick=V.ui?.promptAsync
   ? await V.ui.promptAsync('قالب به کدام گروه منتقل شود؟',initial,{localizedMessage:{en,fa}})
   : prompt(V.ui?.templateWorkflowText?.('move-group',{groups:options.map(g=>g.en)})??fa,initial);
  if(pick===null)return;
  const selected=options[Number(pick)-1],g=selected&&group(selected.id);
  if(!g)return alert('گروه معتبر نیست.');
  if(!allowed()||templates().find(x=>x.id===id)!==t||t.categoryId!==originalCategory)return;
  const previous=t.categoryId;t.categoryId=g.id;
  if(await persist(()=>{t.categoryId=previous;})){filter=g.id;expandToGroup(g.id);render();}
 }

 const v210TreeMime='application/x-nsp-template-library-node';
 let v210Drag=null,v210Hover=null;
 function v210Current(drag){
  return !!drag&&drag.owner===state&&drag.workspace===state.activeWorkspaceId&&tab==='v137library'&&
   drag.groups===groups()&&drag.templates===templates()&&
   (drag.kind==='group'?group(drag.id):templates().find(t=>t.id===drag.id))===drag.record&&
   !V.saveBlocked&&!V.saveError&&!V.persistencePending&&!V.printPending&&!V.printCheckPending;
 }
 function v210Candidate(drag,target){
  if(!v210Current(drag)||!target?.isConnected||!target.closest('.v206-library'))return false;
  const kind=target.dataset.v210DropKind,id=target.dataset.v210DropId||null;
  if(drag.kind==='group'){
   const moving=group(drag.id);if(!moving||!['group','root'].includes(kind))return false;
   const destination=kind==='root'?null:group(id);
   if(kind==='group'&&(!destination||groupWithin(destination.id,moving.id)))return false;
   const parentId=destination?.id||null;
   if((moving.parentId||null)===parentId)return false;
   return !groups().some(other=>other.id!==moving.id&&(other.parentId||null)===parentId&&
    other.name.trim().toLocaleLowerCase()===moving.name.trim().toLocaleLowerCase());
  }
  if(drag.kind!=='template')return false;
  const moving=templates().find(t=>t.id===drag.id);if(!moving)return false;
  if(kind==='group')return !!group(id)&&moving.categoryId!==id;
  if(kind!=='template'||id===moving.id)return false;
  const anchor=templates().find(t=>t.id===id);if(!anchor||!group(anchor.categoryId))return false;
  const all=templates(),sourceIndex=all.indexOf(moving),anchorIndex=all.indexOf(anchor);
  return moving.categoryId!==anchor.categoryId||sourceIndex!==anchorIndex+1;
 }
 function v210SetHover(node,valid){
  if(v210Hover&&v210Hover!==node)v210Hover.classList.remove('v210-drop-allowed','v210-drop-forbidden');
  v210Hover=node;
  if(!node)return;
  node.classList.toggle('v210-drop-allowed',valid);
  node.classList.toggle('v210-drop-forbidden',!valid);
 }
 function v210ResetDrag(){
  v210Drag=null;
  if(v210Hover)v210Hover.classList.remove('v210-drop-allowed','v210-drop-forbidden');
  v210Hover=null;
  document.querySelectorAll('.v206-library .v210-dragging').forEach(el=>el.classList.remove('v210-dragging'));
  document.querySelector('.v206-library')?.classList.remove('v210-drag-active');
 }
 async function v210Move(drag,kind,destinationId){
  // Never construct a selector from stored IDs, nor re-resolve a stale drag
  // against a replacement workspace with identical IDs.
  if(!v210Current(drag)||!allowed())return;
  const main=document.querySelector('.shell>main'),top=main?.scrollTop||0;
  let done=false;
  if(drag.kind==='group'){
   const moving=group(drag.id),destination=kind==='group'?group(destinationId):null;
   if(!moving||!['group','root'].includes(kind)||(kind==='group'&&!destination))return;
   const parentId=destination?.id||null;
   if(parentId&&groupWithin(parentId,moving.id))return alert('نمی‌توان یک گروه را به داخل خودش یا زیرشاخه‌هایش منتقل کرد.');
   if((moving.parentId||null)===parentId)return;
   if(groups().some(other=>other.id!==moving.id&&(other.parentId||null)===parentId&&
       other.name.trim().toLocaleLowerCase()===moving.name.trim().toLocaleLowerCase()))
    return alert('گروهی با همین نام در مقصد وجود دارد.');
   const oldParent=moving.parentId||null;
   moving.parentId=parentId;
   done=await persist(()=>{moving.parentId=oldParent;});
   if(done){
    filter=moving.id;
    expandToGroup(moving.id);
    render();
   }
  }else if(drag.kind==='template'){
   const moving=templates().find(t=>t.id===drag.id);
   if(!moving)return;
   if(kind==='group'){
    const destination=group(destinationId);
    if(!destination||moving.categoryId===destination.id)return;
    const before=moving.categoryId;
    moving.categoryId=destination.id;
    done=await persist(()=>{moving.categoryId=before;});
    if(done){filter=destination.id;expandToGroup(destination.id);render();}
   }else if(kind==='template'){
    const anchor=templates().find(t=>t.id===destinationId);
    if(!anchor||anchor.id===moving.id||!group(anchor.categoryId))return;
    const oldCategory=moving.categoryId,oldOrder=templates().slice(),arr=templates();
    if(oldCategory===anchor.categoryId&&arr.indexOf(moving)===arr.indexOf(anchor)+1)return;
    moving.categoryId=anchor.categoryId;
    arr.splice(arr.indexOf(moving),1);
    arr.splice(arr.indexOf(anchor)+1,0,moving);
    done=await persist(()=>{
     state.templates=oldOrder;moving.categoryId=oldCategory;
    });
    if(done){filter=anchor.categoryId;expandToGroup(anchor.categoryId);render();}
   }
  }
  if(done&&main?.isConnected)main.scrollTop=top;
 }
 document.addEventListener('dragstart',event=>{
  const node=event.target.closest?.('.v206-library [data-v210-drag-kind]');
  if(!node||!event.dataTransfer)return;
  const kind=node.dataset.v210DragKind,id=node.dataset.v210DragId;
  if(!['group','template'].includes(kind)||!(kind==='group'?group(id):templates().some(t=>t.id===id))||
     V.saveBlocked||V.saveError||V.persistencePending){
   event.preventDefault();return;
  }
  v210Drag={kind,id,owner:state,workspace:state.activeWorkspaceId,groups:groups(),templates:templates(),
   record:kind==='group'?group(id):templates().find(t=>t.id===id)};
  // Only public drag identifiers belong in the drag payload.
  event.dataTransfer.setData(v210TreeMime,JSON.stringify({kind,id}));
  event.dataTransfer.setData('text/plain',kind+':'+id);
  event.dataTransfer.effectAllowed='move';
  node.classList.add('v210-dragging');
  node.closest('.v206-library')?.classList.add('v210-drag-active');
 },true);
 document.addEventListener('dragover',event=>{
  if(!v210Drag||!event.target.closest?.('.v206-library'))return;
  if(!v210Current(v210Drag)){v210ResetDrag();return;}
  const node=event.target.closest('[data-v210-drop-kind]');
  const valid=v210Candidate(v210Drag,node);
  v210SetHover(node,valid);
  if(!valid){if(event.dataTransfer)event.dataTransfer.dropEffect='none';return;}
  event.preventDefault();
  if(event.dataTransfer)event.dataTransfer.dropEffect='move';
 },true);
 document.addEventListener('drop',event=>{
  if(!v210Drag||!event.target.closest?.('.v206-library'))return;
  event.preventDefault();event.stopImmediatePropagation();
  const node=event.target.closest('[data-v210-drop-kind]'),valid=v210Candidate(v210Drag,node);
  const drag=v210Drag,kind=node?.dataset.v210DropKind,id=node?.dataset.v210DropId||'';
  v210ResetDrag();
  if(valid)v210Move(drag,kind,id).catch(e=>alert('جابه‌جایی درخت کامل نشد: '+String(e?.message||e)));
 },true);
 document.addEventListener('dragend',v210ResetDrag,true);
 async function deleteTemplate(id){
  if(!allowed())return;const t=templates().find(x=>x.id===id);if(!t)return;
  const originalName=t.name;
  const fa='قالب «'+originalName+'» حذف شود؟',en='Delete template “'+originalName+'”?';
  const accepted=V.ui?.confirmAsync
   ? await V.ui.confirmAsync(fa,{localizedMessage:{en,fa}})
   : confirm(V.ui?.templateWorkflowText?.('delete',{name:originalName})??fa);
  if(!accepted)return;
  // Do not delete a template that changed while the confirmation was open.
  const current=templates().find(x=>x.id===id);
  if(!allowed()||current!==t||current.name!==originalName)return;
  const before=templates().slice();state.templates=templates().filter(x=>x.id!==id);await persist(()=>{state.templates=before;});
 }
 function templateThumb(t){
  try{
   const p={id:'thumb-'+t.id,designMode:'independent',title:t.name,pageStyleOverrides:copy(t.style||{})};
   const scene=instantiate(t,p,true);p.visualObjects=scene.objects;p.layers=scene.layers;
   return '<div class="v206-thumb-render" aria-hidden="true">'+V.renderDocument(p,1)+'</div>';
  }catch(e){
   return '<div class="v206-thumb-fallback" aria-hidden="true">▧</div>';
  }
 }

 // RR-022: inline decorative assets avoid external requests and leave the data model untouched.
 const v213FolderIcon='<svg class="v213-tree-icon v213-folder-icon" aria-hidden="true" width="28" height="24" viewBox="0 0 28 24" fill="none" xmlns="http://www.w3.org/2000/svg">'+
  '<path d="M2.8 6.5V4.9A2.1 2.1 0 0 1 4.9 2.8h7.2l2.7 3H24a2 2 0 0 1 2 2v11.6a2.3 2.3 0 0 1-2.3 2.3H4.5a2 2 0 0 1-2-2V7.1" fill="#F9BD34" stroke="#B6781A" stroke-width="1.3"/>'+
  '<path d="M3.5 7.1h21.7v2.3H3.5z" fill="#FFE89A"/><path d="M4.2 10.1h20.2v10.2H4.2z" fill="#FDD45A"/>'+
  '<path d="M4.6 19.7h19.4" stroke="#C1852B" stroke-width="1.1" opacity=".75"/></svg>';
 const v213TemplateIcon='<svg class="v213-tree-icon v213-template-icon" aria-hidden="true" width="26" height="25" viewBox="0 0 26 25" fill="none" xmlns="http://www.w3.org/2000/svg">'+
  '<rect x="3" y="2.5" width="20" height="20" rx="2.3" fill="#EEF7FA" stroke="#53718D" stroke-width="1.6"/>'+
  '<rect x="5.6" y="5.3" width="14.8" height="14.6" rx=".7" fill="#E4F3FF"/>'+
  '<circle cx="16.6" cy="9.4" r="2" fill="#F7C247"/>'+
  '<path d="m6 18 5.4-6.8 3.7 3.5 2.2-2.1 3.1 5.4V20H6z" fill="#4EAC83"/>'+
  '<path d="m6 18 5.4-6.8 3.7 3.5" stroke="#32775C" stroke-width=".9"/></svg>';
 const v213LibraryIcon='<svg class="v213-tree-icon v213-library-icon" aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">'+
  '<path d="m4 7 9-4 9 4-9 4z" fill="#B5E5C2" stroke="#3B9583"/>'+
  '<path d="m4 12 9 4 9-4M4 17l9 4 9-4" stroke="#D2F4E3" stroke-width="2.7" stroke-linejoin="round"/>'+
  '<path d="m4 12 9 4 9-4M4 17l9 4 9-4" stroke="#407F74" stroke-width=".8" stroke-linejoin="round"/></svg>';
 function templateSearchMatches(t,query){
  return !query||[t.name,groupPath(t.categoryId).join(' '),groupPath(t.categoryId,true).join(' ')]
   .join(' ').toLocaleLowerCase().includes(query);
 }
 function matchingSearchGroups(query,matchingTemplates){
  if(!query)return null;
  const byId=new Map(groups().map(g=>[g.id,g])),visible=new Set();
  const includeBranch=id=>{
   for(let g=byId.get(id);g&&!visible.has(g.id);g=byId.get(g.parentId))visible.add(g.id);
  };
  for(const g of groups()){
   const names=[groupPath(g.id).join(' '),groupPath(g.id,true).join(' ')];
   if(names.some(name=>name.toLocaleLowerCase().includes(query)))includeBranch(g.id);
  }
  for(const t of matchingTemplates)includeBranch(t.categoryId);
  return visible;
 }
 function treeNode(g,depth=0,search=null){
  if(depth>40||(search&&!search.groups.has(g.id)))return '';
  const children=groups().filter(child=>child.parentId===g.id);
  const leaves=templates().filter(t=>t.categoryId===g.id);
  const expanded=expandedGroups.has(g.id)||!!search;
  const active=filter===g.id;
  const id=html(g.id),label=html(g.name),nameAttr=groupNameAttribute(g.name,systemGroupDisplayEn(g));
  const toggle=children.length||leaves.length
   ?'<button type="button" class="v206-tree-toggle" data-v137-action="toggle-group" data-v137-id="'+id+'" aria-label="'+(expanded?'بستن':'بازکردن')+' شاخهٔ '+label+'" aria-expanded="'+expanded+'"><span class="v206-tree-chevron" aria-hidden="true">'+(expanded?'⌄':'›')+'</span></button>'
   :'<span class="v206-tree-toggle v206-tree-nochildren">·</span>';
  const row='<div class="v206-tree-row '+(active?'v206-current':'')+'" data-v210-drop-kind="group" data-v210-drop-id="'+id+'" style="--v206-depth:'+depth+'">'+
   toggle+'<span class="v210-drag-grip" draggable="true" data-v210-drag-kind="group" data-v210-drag-id="'+id+'" title="برای جابه‌جایی گروه و تمام زیرشاخه‌هایش بکشید" aria-hidden="true">⠿</span>'+
   '<button type="button" class="v206-tree-title" draggable="true" data-v210-drag-kind="group" data-v210-drag-id="'+id+'" data-v137-action="select-group" data-v137-id="'+id+'">'+v213FolderIcon+'<span'+nameAttr+'>'+label+'</span></button>'+
   '<details class="v206-small-menu"><summary data-pb-template-menu-trigger data-pb-menu-aria-en="Group actions: '+html(systemGroupDisplayEn(g))+'" title="عملیات گروه" aria-label="عملیات '+label+'">•••</summary>'+
   '<div class="v206-pop" data-pb-template-menu-items><button type="button" data-v137-action="add-group" data-v137-id="'+id+'">＋ زیرگروه جدید</button>'+
   '<button type="button" data-v137-action="create-template" data-v137-id="'+id+'">＋ قالب جدید</button>'+
   '<button type="button" data-v137-action="rename-group" data-v137-id="'+id+'">تغییر نام</button>'+
   '<button type="button" data-v137-action="move-group" data-v137-id="'+id+'">انتقال گروه</button>'+
   '<button type="button" class="v206-danger" data-v137-action="delete-group" data-v137-id="'+id+'">حذف گروه خالی</button></div></details></div>';
  if(!expanded)return '<div class="v206-branch">'+row+'</div>';
  const nested=children.map(child=>treeNode(child,depth+1,search)).join('')+
   leaves.filter(t=>!search||search.templates.has(t.id))
   .map(t=>{
    const tid=html(t.id),tname=html(t.name);
    return '<div class="v214-tree-template-row" data-v210-drop-kind="template" data-v210-drop-id="'+tid+'" style="--v206-depth:'+(depth+1)+'">'+
     '<button type="button" class="v206-tree-leaf" draggable="true" data-v210-drag-kind="template" data-v210-drag-id="'+tid+'" data-v210-drop-kind="template" data-v210-drop-id="'+tid+'" data-v137-action="open-template" data-v137-id="'+tid+'" title="ویرایش قالب؛ برای انتقال بکشید">'+v213TemplateIcon+'<span>'+tname+'</span></button>'+
     '<details class="v206-small-menu v214-template-menu"><summary data-pb-template-menu-trigger data-pb-menu-aria-en="Template actions: '+tname+'" title="عملیات قالب" aria-label="عملیات '+tname+'">•••</summary>'+
     '<div class="v206-pop" data-pb-template-menu-items>'+
     '<button type="button" data-v137-action="open-template" data-v137-id="'+tid+'">ویرایش در طراح</button>'+
     '<button type="button" data-v137-action="preview-template" data-v137-id="'+tid+'">پیش‌نمایش</button>'+
     '<button type="button" data-v137-action="rename-template" data-v137-id="'+tid+'">تغییر نام</button>'+
     '<button type="button" data-v137-action="copy-template" data-v137-id="'+tid+'">کپی قالب</button>'+
     '<button type="button" data-v137-action="move-template" data-v137-id="'+tid+'">انتقال به گروه دیگر</button>'+
     '<button type="button" class="v206-danger" data-v137-action="delete-template" data-v137-id="'+tid+'">حذف قالب</button>'+
     '</div></details></div>';
   }).join('');
  return '<div class="v206-branch">'+row+(nested?'<div class="v206-tree-children">'+nested+'</div>':'')+'</div>';
 }
 function templateCard(t){
  const id=html(t.id),name=html(t.name),faPath=groupPath(t.categoryId).join(' / '),enPath=groupPath(t.categoryId,true).join(' / ');
  return '<article class="v206-template-card" draggable="true" data-v210-drag-kind="template" data-v210-drag-id="'+id+'" data-v210-drop-kind="template" data-v210-drop-id="'+id+'" title="قالب را بکشید و روی گروه دلخواه یا قالب دیگر رها کنید">'+
   '<div class="v206-card-head"><span class="v206-card-symbol" title="قالب صفحه">▧</span>'+
    '<details class="v206-card-menu"><summary data-pb-template-menu-trigger data-pb-menu-aria-en="Template actions: '+name+'" title="عملیات قالب" aria-label="عملیات '+name+'">•••</summary><div class="v206-card-options" data-pb-template-menu-items>'+
    '<button type="button" data-v137-action="open-template" data-v137-id="'+id+'">ویرایش در طراح</button>'+
    '<button type="button" data-v137-action="preview-template" data-v137-id="'+id+'">پیش‌نمایش</button>'+
    '<button type="button" data-v137-action="copy-template" data-v137-id="'+id+'">کپی قالب</button>'+
    '<button type="button" data-v137-action="rename-template" data-v137-id="'+id+'">تغییر نام</button>'+
    '<button type="button" data-v137-action="move-template" data-v137-id="'+id+'">انتقال به گروه دیگر</button>'+
    '<button type="button" data-v137-action="new-page" data-v137-id="'+id+'">صفحهٔ جدید از قالب</button>'+
    '<button type="button" data-v137-action="apply-template" data-v137-id="'+id+'">اعمال به صفحهٔ فعلی</button>'+
    '<button type="button" class="v206-danger" data-v137-action="delete-template" data-v137-id="'+id+'">حذف قالب</button>'+
    '</div></details></div>'+
   '<button type="button" class="v206-thumb" data-v137-action="open-template" data-v137-id="'+id+'" title="ورود به صفحه طراحی قالب">'+
    templateThumb(t)+(t.objects?.length?'':'<span class="v206-blank-tip">قالب خالی — آمادهٔ طراحی</span>')+'</button>'+
   '<div class="v206-card-body"><strong>'+name+'</strong><span'+groupNameAttribute(faPath,enPath)+'>'+html(faPath)+'</span></div>'+
   '<div class="v206-card-foot"><button class="btn primary" type="button" data-v137-action="open-template" data-v137-id="'+id+'">طراحی / ویرایش</button>'+
    '<button class="btn" type="button" data-v137-action="preview-template" data-v137-id="'+id+'">پیش‌نمایش</button></div></article>';
 }
 function library(){
  initTree();
  if(filter!=='all'&&!group(filter))filter='all';
  const selected=filter==='all'?null:group(filter),query=searchQuery.trim().toLocaleLowerCase();
  const matchingTemplates=templates().filter(t=>templateSearchMatches(t,query));
  const search=query?{groups:matchingSearchGroups(query,matchingTemplates),templates:new Set(matchingTemplates.map(t=>t.id))}:null;
  const shown=matchingTemplates.filter(t=>filter==='all'||groupWithin(t.categoryId,filter));
  const cards=shown.slice(0,30).map(templateCard).join('');
  const faSelected=selected?groupPath(selected.id).join(' / '):'',enSelected=selected?groupPath(selected.id,true).join(' / '):'';
  return '<section class="v206-library" aria-label="کتابخانه قالب‌های صفحه">'+
   '<div class="v206-library-head"><div><h2>طراحی قالب‌ها</h2><p class="muted" data-pb-template-instructions>برای ساخت گروه یا قالب از منوی ⋮ کنار گروه یا کلیک راست استفاده کنید. جابه‌جایی درخت با کشیدن و رهاکردن انجام می‌شود.</p></div></div>'+
   '<div class="v206-searchrow"><label>جستجو در گروه‌ها و قالب‌ها <input type="search" data-v137-search value="'+html(searchQuery)+'" placeholder="نام گروه یا قالب..."></label></div>'+
   '<div class="v206-library-workspace"><aside class="v206-sidebar" aria-label="درخت گروه‌بندی قالب‌ها">'+
    '<div class="v206-sidebar-heading" data-v210-drop-kind="root" data-v210-drop-id="" title="گروه را برای بازگشت به ریشه روی این سربرگ رها کنید"><strong>'+v213FolderIcon+'<span data-pb-template-group-chrome>گروه‌بندی قالب‌ها</span></strong>'+
    '<details class="v206-small-menu v211-root-menu"><summary data-pb-template-menu-trigger title="عملیات گروه‌بندی" aria-label="عملیات گروه‌بندی">•••</summary>'+
    '<div class="v206-pop" data-pb-template-menu-items><button type="button" data-v137-action="add-group" data-v137-id="">＋ گروه اصلی جدید</button></div></details></div>'+
    '<button type="button" class="v206-tree-all '+(filter==='all'?'v206-current':'')+'" data-v137-action="select-group" data-v137-id="all"><span class="v213-all-label">'+v213LibraryIcon+'<span data-pb-template-group-chrome>همهٔ قالب‌ها</span></span><small>'+templates().length+'</small></button>'+
    '<div class="v206-tree-scroll">'+groups().filter(g=>!g.parentId).map(g=>treeNode(g,0,search)).join('')+'</div></aside>'+
   '<main class="v206-gallery" aria-label="قالب‌های گروه انتخاب‌شده">'+
    '<div class="v206-gallery-header"><div><strong'+(selected?groupNameAttribute(faSelected,enSelected):' data-pb-template-group-chrome')+'>'+(selected?html(faSelected):'همهٔ قالب‌ها')+'</strong>'+
    '<p class="muted" data-pb-template-visible-count="'+shown.length+'" data-pb-template-count-scope="'+(selected?'group':'library')+'">'+shown.length.toLocaleString('fa-IR')+' قالب'+(selected?' در این شاخه و زیرشاخه‌هایش':' در کتابخانه')+'</p></div></div>'+
    (cards?'<div class="v206-card-grid">'+cards+'</div>':
     '<div class="v206-empty"><strong data-pb-template-empty-state>'+(query?'هیچ قالبی با جست‌وجو مطابقت ندارد.':
      selected?'در این گروه هنوز قالبی نیست.':'هنوز قالبی در کتابخانه نیست.')+'</strong>'+
     '<p data-pb-template-empty-state>'+(query?'عبارت جست‌وجو را تغییر دهید یا پاک کنید.':'از ⋮ گروه یا کلیک راست، «قالب جدید» را انتخاب کنید.')+'</p></div>')+
    (shown.length>30?'<p class="muted">۳۰ قالب اول نمایش داده شده است؛ برای پیدا کردن موارد دیگر جستجو کنید.</p>':'')+
    '</main></div></section>';
 }
 
/* Two independently editable NSP corporate page templates; JSON import/export. */
const nspCuratedPacks=[];
function nspValidatePack(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.schema!=='nsp.template-pack.v1')throw Error('فرمت بسته JSON نامعتبر است.');
 if(typeof raw.packId!=='string'||!/^[a-z0-9][a-z0-9-]{2,85}$/.test(raw.packId)||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>150)throw Error('شناسه یا نام قالب نامعتبر است.');
 if(!Array.isArray(raw.pages)||raw.pages.length<1||raw.pages.length>20)throw Error('تعداد صفحه‌های قالب نامعتبر است.');
 const keys=new Set(),pages=[];
 for(const p of raw.pages){
  if(!p||typeof p!=='object'||typeof p.key!=='string'||!/^[a-z0-9][a-z0-9-]{0,65}$/.test(p.key)||keys.has(p.key))throw Error('شناسه صفحه تکراری یا نامعتبر است.');
  keys.add(p.key);
  if(typeof p.title!=='string'||!p.title.trim()||p.title.length>150)throw Error('عنوان صفحه نامعتبر است.');
  if(!Array.isArray(p.objects)||p.objects.length>300||p.objects.some(o=>!o||!['text','shape','circle','line'].includes(o.type)))throw Error('آبجکت غیرمجاز در JSON وجود دارد.');
  const objects=v13Objects(copy(p.objects),'آبجکت بسته',true);
  if(objects.some(o=>o.x<0||o.y<0||o.x+o.w>595||o.y+o.h>842))throw Error('آبجکت بیرون از صفحه A4 است.');
  if(p.layers!=null&&(!Array.isArray(p.layers)||p.layers.length))throw Error('لایه‌بندی جداگانه در فرمت نسخه اول پشتیبانی نمی‌شود.');
  const style=p.style||{};
  if(!style||typeof style!=='object'||Array.isArray(style)||style.orientation&&style.orientation!=='portrait')throw Error('تنظیمات صفحه نامعتبر است.');
  for(const k of ['background','textColor','accent'])if(style[k]!=null&&(typeof style[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(style[k])))throw Error('رنگ نامعتبر در قالب.');
  pages.push({key:p.key,title:p.title.trim(),categoryId:typeof p.categoryId==='string'?p.categoryId:'about',objects,layers:[],style:copy(style)});
 }
 return {packId:raw.packId,name:raw.name.trim(),pages};
}
function nspPresetsUI(){
 const cards=nspCuratedPacks.map(pack=>{
  const p=pack.pages[0];
  const preview=templateThumb({id:pack.packId,name:p.title,objects:p.objects,layers:[],style:p.style});
  return '<article class="nsp-preset-card"><strong>'+html(pack.name)+'</strong>'+
   '<small>مرجع: '+html(pack.source?.company||'NSP')+'  •  سکشن‌های '+html((pack.sections||[]).join(', '))+'  •  '+pack.pages.length.toLocaleString('fa-IR')+' صفحه</small>'+
   '<div class="nsp-preset-thumb">'+preview+'</div><div class="nsp-preset-actions">'+
   '<button type="button" class="btn primary" data-nsp-preset="pages" data-nsp-pack="'+html(pack.packId)+'">ساخت صفحه و ویرایش</button>'+
   '<button type="button" class="btn" data-nsp-preset="library" data-nsp-pack="'+html(pack.packId)+'">افزودن به کتابخانه</button>'+
   '<button type="button" class="btn" data-nsp-preset="json" data-nsp-pack="'+html(pack.packId)+'">دریافت JSON</button></div></article>';
 }).join('');
 return '<section class="nsp-curated"><div class="nsp-curated-head"><div><strong>کتابخانه تمپلیت‌های NSP</strong><p>پنج بستهٔ قالب قابل‌ویرایش، شامل شش صفحهٔ آماده؛ تصاویر و لوگوهای رقبا کپی نشده‌اند.</p></div>'+
 '<label class="btn">بارگذاری فایل JSON<input type="file" data-nsp-template-file accept=".json,application/json" hidden></label></div>'+
 '<div class="nsp-curated-grid"><article class="nsp-preset-card"><strong>ABB — تجربه مهمان (پیش‌نمایش آزمایشی)</strong>'+
'<small>ویزارد چهارمرحله‌ای با تصویر هتل، کنترلر و آبجکت‌های قابل ویرایش. فعلاً مستقل از موتور اصلی برنامه.</small>'+
'<div class="nsp-preset-actions"><a class="btn primary" href="templates/abb-guest-experience-pilot/wizard-standalone.html" target="_blank" rel="noopener">اجرای ویزارد ABB</a>'+
'<a class="btn" href="templates/abb-guest-experience-pilot/template.json" download>دریافت JSON نمونه</a></div></article>'+cards+'</div>'+
'<p class="muted">ورود مستقیم این JSON به موتور اصلی هنوز پشتیبانی نمی‌شود. ابتدا نمونهٔ مستقل ABB را اجرا و بررسی کنید. افزودن دوباره یک قالب قدیمی، ویرایش قبلی آن را بازنویسی نمی‌کند.</p></section>';
}
function nspDownloadPack(pack){
 const blob=new Blob([JSON.stringify(pack,null,2)+'\n'],{type:'application/json;charset=utf-8'});
 const u=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=u;a.download=pack.packId+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
let nspBusy=false;
async function nspInstallPack(raw,makePages){
 if(nspBusy)return;
 nspBusy=true;
 try{
  if(!allowed())return;
  const destination=makePages?pageDestination():null;
  if(makePages&&!destination)return;
  const pack=nspValidatePack(raw),old=templates().slice(),pending=[],ids=[];
  for(const pg of pack.pages){
   const id='nsp-'+pack.packId+'-'+pg.key;ids.push(id);
   if(old.some(t=>t.id===id))continue;
   const cat=groups().some(g=>g.id===pg.categoryId)?pg.categoryId:groups().some(g=>g.id==='about')?'about':groups()[0]?.id;
   if(!cat)throw Error('دسته‌بندی برای قالب پیدا نشد.');
   pending.push({id,name:pack.pages.length===1?pack.name:pg.title,categoryId:cat,createdAt:new Date().toISOString(),
    sourcePackId:pack.packId,objects:copy(pg.objects),layers:[],style:copy(pg.style)});
  }
  if(pending.length){
   state.templates=old.concat(pending);
   if(!await persist(()=>{state.templates=old;}))return;
  }
  if(makePages){
   for(const id of ids){
    if(!await newPage(id,destination))return;
   }
  }else{
   const cat=pending[0]?.categoryId||templates().find(t=>t.id===ids[0])?.categoryId;
   if(cat){filter=cat;expandToGroup(cat);}
   render();
   alert(pending.length?'قالب در کتابخانه ذخیره شد. اکنون می‌توانید آن را باز و ویرایش کنید.':'این قالب قبلاً افزوده شده؛ ویرایش‌های موجود محفوظ هستند.');
  }
 }catch(e){alert('ورود قالب ناموفق بود: '+String(e?.message||e));}
 finally{nspBusy=false;}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-nsp-preset]');if(!b)return;
 e.preventDefault();e.stopPropagation();
 const pack=nspCuratedPacks.find(x=>x.packId===b.dataset.nspPack);if(!pack)return;
 if(b.dataset.nspPreset==='json')nspDownloadPack(pack);
 else await nspInstallPack(pack,b.dataset.nspPreset==='pages');
});
document.addEventListener('change',async e=>{
 const input=e.target.closest('[data-nsp-template-file]');if(!input)return;
 const file=input.files?.[0];input.value='';if(!file)return;
 try{
  if(file.size>2*1024*1024)throw Error('حداکثر اندازه فایل دو مگابایت است.');
  const data=JSON.parse(await file.text());await nspInstallPack(data,false);
 }catch(e){alert('خواندن فایل قالب ناموفق بود: '+String(e?.message||e));}
});

function componentFromSelection(list,name){
  const affine=V.graphicsCore.affine;
  const corners=list.flatMap(o=>{
   const m=affine.matrix(o,o.w,o.h),h=o.type==='line'?affine.clamp(o.strokeWidth,1,50,o.h):o.h;
   return [[o.x,o.y],[o.x+o.w,o.y+o.h],...affine.quad(m,o.w,h,0,(o.h-h)/2)];
  });
  const x=Math.min(...corners.map(p=>p[0])),y=Math.min(...corners.map(p=>p[1]));
  const width=Math.max(...corners.map(p=>p[0]))-x,height=Math.max(...corners.map(p=>p[1]))-y;
  const ids=new Set(list.map(o=>o.id));
  return {id:uid(),name,width,height,geRevision:1,createdAt:new Date().toISOString(),
   objects:list.map(o=>{
    const child=copy(o);child.x-=x;child.y-=y;child.once=false;
    if(child.blockId&&!ids.has(child.blockId))delete child.blockId;
    if(o.layerVisible===false)child.visible=false;
    for(const k of ['origin','ownerId','layerKey','layerVisible','renderVisible','groupKey','groupOrigin','groupOwnerId','layerOrigin','layerOwnerId','templateSourceId'])delete child[k];
    return child;
   })};
 }
 async function newComponent(){
  if(!allowed())return;
  const list=V.editor?.customSelection?.();if(!list)return alert('یک یا چند آبجکت مستقل را در ادیتور انتخاب کنید.');
  const name=prompt('نام کامپوننت سفارشی:');if(!name?.trim())return;
  const def=componentFromSelection(list,name.trim());
  try{vGeComponentGraph([...components(),def]);}catch(e){alert(String(e.message||e));return;}
  components().push(def);
  if(!V.editor?.replaceWithComponent?.(def)){
   state.customComponents=components().filter(x=>x!==def);render();return alert('تبدیل انتخاب ذخیره نشد.');
  }
  // The page write commits new linked definitions together with their first instance.
  try{await V.flushStorage();}
  catch(e){alert('ذخیرهٔ تعریف و نمونهٔ کامپوننت تأیید نشد. تغییرات در حافظه باقی مانده‌اند.\n'+String(e?.message||e));}
  render();
 }
 function editComponent(id){
  if(!allowed()||!V.editor.currentPage())return;
  const def=components().find(x=>x.id===id);if(!def)return;
  const p={id:uid(),designMode:'independent',title:def.name,
   visualObjects:copy(def.objects).map(o=>({...o,layerId:'default',layerOrigin:'page'}))};
  V.editor.openCatalogDraft(p,def.id);
 }
 async function saveComponentDraft(id,p,stay=false){
  const def=components().find(x=>x.id===id);if(!def)return false;
  const name=p.title.trim();
  if(!name)return alert('نام کامپوننت را وارد کنید.');
  const scene=V.resolvePage(p);
  if(!scene.objects.length)return alert('کامپوننت باید دست‌کم یک آبجکت داشته باشد.');
  const graphProblems=(list)=>{
   const byId=new Map(list.map(o=>[o.id,o]));
   if(byId.size!==list.length)return true;
   return list.some(o=>{const seen=new Set([o.id]);for(let id=o.blockId;id;){
    const parent=byId.get(id);if(!parent||parent.type!=='block'||seen.has(id))return true;
    seen.add(id);id=parent.blockId;
   }return false;});
  };
  if(graphProblems(p.visualObjects||[]))return alert('رابطهٔ Region تعریف نامعتبر است؛ ابتدا ساختار را اصلاح کنید.');
  const next=componentFromSelection(scene.objects,name);
  const before=components().slice(),original=JSON.stringify(p);
  let candidate;
  try{
   const revision=(def.geRevision||1)+1;
   if(!Number.isSafeInteger(revision))throw Error('شماره نسخه از سقف مجاز عبور کرد.');
   const history=vGeArchiveCommon(def,before);
   const updated={...def,name,geRevision:revision,geCommonRevisions:history,objects:next.objects,width:next.width,height:next.height,updatedAt:new Date().toISOString()};
   vGeCommonHistory(v13Copy(history),updated);
   candidate=before.map(item=>item===def?updated:item);
   vGeComponentGraph(candidate);
  }catch(e){alert(String(e.message||e));return false;}
  state.customComponents=candidate;
  if(!await persist(()=>{state.customComponents=before;}))return false;
  if(JSON.stringify(V.editor.catalogDraft())!==original)return false;
  if(stay){V.editor.ackSavedCatalogDraft?.();V.refreshStatus?.();render();return true;}
  V.editor.closeCatalogDraft();await go('visual');return true;
 }
 async function deleteComponent(id){
  if(!allowed())return;const def=components().find(x=>x.id===id);if(!def)return;
  const dependents=V.componentDependencies.parents(components(),id);
  const seen=new WeakSet();
  function hasLiveReference(value){
   if(!value||typeof value!=='object'||seen.has(value))return false;
   seen.add(value);
   if(value.type==='custom'&&value.componentId===id)return true;
   return Object.entries(value).some(([k,v])=>!['geCommonPin','geCommonRevisions','nspRevisions'].includes(k)&&hasLiveReference(v));
  }
  if(dependents.length||V.editor.catalogDefinitionId?.()===id||hasLiveReference(V.mediaContext?.references?.()))
   return alert('این کامپوننت در تعریف، پیش‌نویس، تاریخچه یا کلیپ‌بورد استفاده شده است؛ ابتدا مرجع وابسته را تعیین تکلیف کنید.');
  if((state.portfolios||[]).some(p=>portfolioComponentInstances(p).some(o=>o.componentId===id)||
     V.editor.nspHistoryUses?.(p,o=>o.type==='custom'&&o.componentId===id)))
   return alert('نمونه یا تاریخچهٔ این کامپوننت هنوز وجود دارد؛ ابتدا مرجع وابسته را تعیین تکلیف کنید.');
  const archived=def.geCommonRevisions?.length||0;
  if(!confirm('کامپوننت «'+def.name+'»'+(archived?' و '+archived+' نسخهٔ آرشیوی آن':'')+' حذف شود؟ قبل از حذف نسخه‌های آرشیو خروجی پروژه بگیرید.'))return;
  const before=components().slice();state.customComponents=components().filter(x=>x.id!==id);await persist(()=>{state.customComponents=before;});
 }
 function commonDependencies(id){
  const def=components().find(x=>x.id===id&&!x.nspBase);if(!def)return;
  try{
   const graph=V.componentDependencies.graph(components(),[id]),child=graph.get(id);
   const renderName=x=>x.name||x.id;
   const upstream=V.componentDependencies.parents(components(),id).map(renderName);
   const downstream=[...graph.values()].filter(x=>x.def.id!==id).map(x=>renderName(x.def));
   const english=V.ui?.recoveryText?.('fa','en')==='en';
   const positions=[];
   for(const p of state.portfolios||[])for(const pg of p.pages||[])
    if(portfolioComponentInstances({pages:[pg]}).some(o=>o.componentId===id)){
     const portfolioName=english?(pbEnglishDefaultName('portfolio',p.id,p.name,p.pbDefaultName)??p.name):p.name;
     const pageTitle=english?(pbEnglishDefaultName('page',pg.id,pg.title,pg.pbDefaultName)??pg.title):pg.title;
     positions.push(portfolioName+' / '+pageTitle);
    }
   const list=xs=>xs.join(english?', ':'، ')||'—';
   const archived=list((def.geCommonRevisions||[]).map(r=>'v'+r.revision));
   const summary=english?[def.name,'Direct parents: '+list(upstream),'Dependencies (including nested): '+list(downstream),
    'Current revision: '+(def.geRevision||1)+'; Archived revisions: '+archived,
    'Depth: '+child.depth+'; Expanded elements: '+child.expanded,'Pages with direct instances: '+list(positions)]:
    [def.name,'والد مستقیم: '+list(upstream),'وابستگی‌ها (شامل تو در تو): '+list(downstream),
     'نسخهٔ جاری: '+(def.geRevision||1)+'؛ نسخه‌های آرشیوی: '+archived,
     'عمق: '+child.depth+'؛ عناصر گسترش‌یافته: '+child.expanded,'صفحات نمونهٔ مستقیم: '+list(positions)];
   (V.ui?.info||alert)(summary.join('\n'));
  }catch(error){alert(String(error.message||error));}
 }
function componentsPage(){
 const entries=components().filter(d=>!d.nspBase);
 const definitions=V.nsp?.definitionEditor?.list?.()||[];
 const copyButton=id=>'<button type="button" data-v137-action="copy-library-component" data-v137-id="'+html(id)+'">کپی</button>';
 const formatComponentCount=new Intl.NumberFormat('fa');
 const registry='<h3 data-pb-component-count="builtin" data-pb-count="'+definitions.length+'">کامپوننت‌های NSP ('+formatComponentCount.format(definitions.length)+')</h3><div class="v227-component-grid">'+definitions.map(d=>{
  const id=html(d.id),published=d.nspStatus==='published';
  return '<article class="v227-component-item"><strong><bdi'+(V.nsp?.builtins?.includes(d)?' data-pb-builtin-component="'+html(d.nspBase)+'"':'')+'>'+html(d.name)+'</bdi> · v'+Number(d.nspVersion||1)+'</strong>'+
   '<small data-pb-component-status="'+(published?'published':'draft')+'">'+(published?'منتشرشده':'پیش‌نویس')+'</small><div class="v227-component-actions">'+
   (published?copyButton(d.id)+'<button type="button" data-v137-action="insert-nsp-library" data-v137-id="'+id+'">درج در صفحه</button>':'')+
   '<button type="button" data-nsp-def-action="duplicate" data-nsp-def-id="'+id+'">تکثیر</button>'+
   '<button type="button" data-nsp-def-action="edit" data-nsp-def-id="'+id+'">ویرایش</button></div></article>';
 }).join('')+'</div>';
 return '<section class="panel v353-components-library"><h2>کامپوننت‌های من</h2>'+registry+
  '<p role="status" data-library-copy-status aria-live="polite"></p><h3 data-pb-component-count="personal" data-pb-count="'+entries.length+'">کامپوننت‌های شخصی ('+formatComponentCount.format(entries.length)+')</h3>'+
  '<p class="muted" data-pb-component-help="guide">برای ساخت کامپوننت جدید، آبجکت‌های صفحه را انتخاب کنید و از منوی انتخاب «تبدیل انتخاب به کامپوننت» استفاده کنید. برای درج کامپوننت ذخیره‌شده روی نام آن کلیک کنید.</p>'+
  (entries.length?'<div class="v227-component-grid">'+entries.map(c=>
   '<div class="v227-component-item"><button type="button" class="v227-component-button" data-v137-action="insert-component" data-v137-id="'+html(c.id)+'" title="درج کامپوننت در صفحه">'+
   '<span class="v227-component-icon" aria-hidden="true">▣</span><span>'+html(c.name)+' · v'+(c.geRevision||1)+'</span></button>'+
   '<div class="v227-component-actions">'+copyButton(c.id)+'<button type="button" data-v137-action="edit-component" data-v137-id="'+html(c.id)+'">ویرایش</button>'+
   '<button type="button" data-v137-action="component-dependencies" data-v137-id="'+html(c.id)+'">وابستگی</button>'+
   '<button type="button" data-v137-action="delete-component" data-v137-id="'+html(c.id)+'">حذف</button></div></div>'
  ).join('')+'</div>':'<p class="muted" data-pb-component-help="empty">هنوز کامپوننت شخصی ندارید.</p>')+'</section>';
}

 dashboard=function(){
  return '<h2>پروژه‌ها و پورتفولیوها</h2><div class="grid">'+
   '<div class="stat">پروژه‌ها<b>'+((state.projectWorkspaces||[]).length+1)+'</b></div>'+
   '<div class="stat">پورتفولیوها<b>'+state.portfolios.length+'</b></div>'+
   '<div class="stat">صفحات<b>'+state.pages.length+'</b></div>'+
   '</div>'+
   '<div class="panel"><div class="toolbar"><button class="btn primary" data-v137-action="new-page">+ صفحه</button> '+
   '<button class="btn" onclick="go(\'v137library\')">طراحی قالب‌ها</button> '+
   '<button class="btn" onclick="go(\'v76projects\')">پروژه‌ها</button></div></div>';
 };
 for(const g of menuGroups)g[1]=g[1].filter(it=>!(it[0]==='templates'));
 const menu=menuGroups.find(g=>g[0]==='قالب‌ها');if(menu)menu[1].unshift(['v137library','کتابخانه قالب‌ها']);
 const beforeGo=go;go=function(to){
  if(to==='v8portfolios')to='v76projects';
  if(to==='pages')to='visual';
  return beforeGo(to==='templates'?'v137library':to);
 };
 const beforeRender=render;
 function renderLibraryRoute(receiver,args,view,content){
  let result;
  tab='dashboard';
  try{result=beforeRender.apply(receiver,args);}finally{tab=view;}
  document.getElementById('app').innerHTML=content();
  document.querySelectorAll('#nav .nav-subitem').forEach(b=>b.classList.toggle('active',(b.getAttribute('onclick')||'').includes("go('"+view+"')")));
  document.querySelector('#nav>button.active')?.classList.remove('active');
  return result;
 }
 // Resolve the definition only after an authorized navigation completes.
 // A cancelled or superseded route must not edit another project or page.
 async function withComponentPage(id,action){
  const owner=state,workspace=state.activeWorkspaceId,portfolio=state.activePortfolioId,pageId=selected;
  const definition=components().find(c=>c.id===id&&!c.nspBase);
  if(!definition)return false;
  if(tab==='v353components'&&await go('visual')===false)return false;
  if(tab!=='visual'||state!==owner||state.activeWorkspaceId!==workspace||state.activePortfolioId!==portfolio||
     selected!==pageId||!allowed()||components().find(c=>c.id===id)!==definition)return false;
  const current=V.editor?.currentPage?.();
  if(!current||current.projectId!==workspace||current.portfolioId!==portfolio||current.pageId!==pageId)return false;
  return action(definition);
 }
 render=function(){
  if(tab==='v353components'){return renderLibraryRoute(this,arguments,tab,componentsPage);}
  if(tab==='v137library'){return renderLibraryRoute(this,arguments,tab,library);}
  const result=beforeRender.apply(this,arguments);
  if(tab==='visual'){
   document.querySelectorAll('[data-v13-editor] [data-v13-action="add"]:not(:disabled)')
    .forEach(button=>{button.draggable=true;});
  }
  return result;
 };
 document.addEventListener('click',async function(e){
  const b=e.target.closest('[data-v137-action]');if(!b||b.disabled)return;
  e.preventDefault();e.stopPropagation();
  const id=b.dataset.v137Id;
  b.closest('#v137-menu')?.remove();
  switch(b.dataset.v137Action){
   case 'new-page':await newPage(id);break;
   case 'save-template':await saveTemplate();break;
   case 'create-template':{const t=await createTemplate(undefined,id||null);if(t)openTemplate(t.id);break;}
   case 'select-group':filter=id||'all';if(filter!=='all')expandToGroup(filter);render();break;
   case 'toggle-group':if(expandedGroups.has(id))expandedGroups.delete(id);else expandedGroups.add(id);render();break;
   case 'move-group':await moveGroup(id);break;
   case 'open-template':openTemplate(id);break;
   case 'save-catalog-draft':await V.saveCatalogDraft();break;
   case 'close-catalog-draft':await go(V.editor.catalogDefinitionId()?'visual':'v137library');break;
   case 'apply-template':await applyTemplate(id);break;
   case 'add-group':await addGroup(id||null);break;
   case 'rename-group':await renameGroup(id);break;
   case 'delete-group':await deleteGroup(id);break;
   case 'copy-template':await copyTemplate(id);break;
   case 'preview-template':previewTemplate(id);break;
   case 'update-template':await saveTemplate(id);break;
   case 'rename-template':await renameTemplate(id);break;
   case 'move-template':await moveTemplate(id);break;
   case 'delete-template':await deleteTemplate(id);break;
   case 'copy-library-component':{
    if(tab!=='v353components')break;
    const message=document.querySelector('[data-library-copy-status]');
    const ok=V.editor.copyLibraryComponent(id);
    if(message)message.textContent=ok?'کامپوننت کپی شد. در صفحهٔ همین پروژه Ctrl+V بزنید.':'ابتدا پروژه‌ای را باز کنید و وضعیت انتشار را بررسی کنید.';
    break;
   }
   case 'insert-nsp-library':{
    if(tab!=='v353components'||!allowed())break;
    const owner=state,workspace=state.activeWorkspaceId,portfolio=state.activePortfolioId,pageId=selected;
    const def=V.nsp.toolDefinitions().find(d=>d.id===id);
    if(!def||!workspace||!portfolio||!pageId){alert('ابتدا صفحهٔ مقصد را باز کنید.');break;}
    if(await go('visual')===false||state!==owner||tab!=='visual'||!allowed())break;
    const current=V.editor.currentPage?.();
    if(current?.projectId!==workspace||current?.portfolioId!==portfolio||current?.pageId!==pageId||
       V.nsp.toolDefinitions().find(d=>d.id===id)!==def||!V.nsp.insert(def))alert('صفحهٔ مقصد آماده نیست. کامپوننت را کپی کرده و در صفحهٔ دلخواه بچسبانید.');
    break;
   }
   case 'new-component':await newComponent();break;
   case 'insert-component':await withComponentPage(id,def=>V.editor?.insertCustom?.(def));break;
   case 'edit-component':await withComponentPage(id,()=>editComponent(id));break;
   case 'component-dependencies':commonDependencies(id);break;
   case 'delete-component':await deleteComponent(id);break;
   case 'duplicate-instance':V.editor.runComponentAction('duplicate');break;
   case 'delete-instance':V.editor.runComponentAction('delete-object');break;
   case 'detach-component':V.editor?.detachCustom?.();break;
  }
 },true);
 const componentDragType='application/x-nsp-component';
 document.addEventListener('dragstart',event=>{
  const button=event.target.closest('[data-v137-action="insert-component"]');
  if(!button||!event.dataTransfer)return;
  event.dataTransfer.setData(componentDragType,button.dataset.v137Id);
  event.dataTransfer.effectAllowed='copy';
 });
 document.addEventListener('dragover',event=>{
  if(!event.target.closest('[data-v13-editor] [data-v13-surface]')||
     !event.dataTransfer?.types.includes(componentDragType))return;
  event.preventDefault();event.dataTransfer.dropEffect='copy';
 });
 document.addEventListener('drop',event=>{
  const surface=event.target.closest('[data-v13-editor] [data-v13-surface]');
  if(!surface||!event.dataTransfer?.types.includes(componentDragType))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!allowed())return;
  const id=event.dataTransfer.getData(componentDragType);
  V.editor?.insertCustom?.(components().find(c=>c.id===id),{surface,x:event.clientX,y:event.clientY});
 },true);
 document.addEventListener('change',async function(e){
  if(e.target.matches('[data-v137-search]')){searchQuery=e.target.value;render();}
  if(e.target.matches('[data-v137-filter]')){filter=e.target.value;render();}
  if(e.target.matches('[data-v137-apply]')&&e.target.value)await applyTemplate(e.target.value);
 },true);
 document.addEventListener('contextmenu',function(e){
  if(e.target.closest?.('input,textarea,select,[contenteditable],[data-v18-inline-editor]'))return;
  const node=e.target.closest('[data-v13-editor] [data-v13-object-token]');
  // Keep the active continuous-canvas slot and scroll anchor intact.
  // Rebuilding the viewport here schedules a scroll event that dismisses
  // the newly opened object menu immediately after a genuine right-click.
  const object=node&&V.editor?.selectContextObject?.(node.dataset.v13ObjectToken,true);
  if(!object||!V.editor.currentPage())return;
  e.preventDefault();document.getElementById('v137-menu')?.remove();
  const menu=document.createElement('div');menu.id='v137-menu';menu.className='no-print v236-object-menu';
  menu.dataset.v236X=String(e.clientX);menu.dataset.v236Y=String(e.clientY);
  menu.style.cssText='position:fixed;z-index:2147483640;left:'+Math.max(0,Math.min(innerWidth-245,e.clientX))+'px;top:'+Math.max(0,Math.min(innerHeight-300,e.clientY))+'px;padding:8px;background:white;border:1px solid #c7d7df;box-shadow:0 6px 16px #0003;direction:rtl';
  const actions=object.type==='custom'?V.editor.componentContextActions():null;
  const common='<button type="button" data-v13-action="clipboard-copy">کپی آبجکت · Ctrl+C</button>'+
   '<button type="button" data-v13-action="clipboard-cut" '+(V.editor.canCutContextSelection?.()?'':'disabled')+'>برش آبجکت · Ctrl+X</button>'+
   '<button type="button" data-v13-action="clipboard-paste" '+(V.editor.canPasteObjects?.()?'':'disabled')+'>چسباندن آبجکت · Ctrl+V</button>'+
   '<button type="button" data-v236-paste-text>چسباندن متن از کلیپ‌بورد</button>'+
   '<div class="v236-context-separator"></div>';
  menu.innerHTML=common+(V.editor.contextArrangeCommands?.()||'')+(actions?
   '<button type="button" data-v137-action="edit-component" data-v137-id="'+html(object.componentId)+'">ویرایش تعریف کامپوننت</button>'+
   '<button type="button" data-v137-action="detach-component" '+(actions.remove?'':'disabled')+'>قطع ارتباط کامپوننت</button>'+
   '<button type="button" data-v137-action="duplicate-instance" '+(actions.duplicate?'':'disabled')+'>تکثیر کامپوننت</button>'+
   '<button type="button" class="danger" data-v137-action="delete-instance" '+(actions.remove?'':'disabled')+'>حذف کامپوننت</button>':
   '<button type="button" data-v137-action="new-component" '+(allowed()&&V.editor.customSelection?.()?'':'disabled')+'>تبدیل انتخاب به کامپوننت</button>'+
   '<button type="button" class="danger" data-v13-action="delete-object" '+(V.editor.canDeleteContextSelection?.()?'':'disabled')+'>حذف آبجکت</button>');
  document.body.appendChild(menu);
 },true);
 document.addEventListener('pointerdown',e=>{
   const menu=document.getElementById('v137-menu');
   if(menu&&!menu.contains(e.target)&&!e.target.closest?.('[data-pb-blank-context-menu]'))menu.remove();
 },true);
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'){const menu=document.getElementById('v137-menu');if(menu&&!menu.hasAttribute('data-pb-blank-context')){menu.remove();e.preventDefault();}}
 },true);
 document.addEventListener('scroll',e=>{
   const menu=document.getElementById('v137-menu');
   if(menu&&!menu.contains(e.target)&&!e.target.closest?.('[data-pb-blank-context-menu]'))menu.remove();
 },true);
 document.addEventListener('click',async e=>{
   const button=e.target.closest?.('[data-v236-paste-text]');if(!button)return;
   e.preventDefault();e.stopPropagation();
   const menu=button.closest('#v137-menu'),position=menu?{
    x:Number(menu.dataset.v236X),y:Number(menu.dataset.v236Y)
   }:null;
   menu?.remove();
   const context=V.mediaContext.capture();
   const current=()=>tab==='visual'&&context.page&&V.mediaContext.matches(context);
   if(!current())return;
   let text='';
   try{if(navigator.clipboard?.readText)text=await navigator.clipboard.readText();}
   catch(error){/* Firefox file:// can reject direct clipboard read */ }
   if(!current())return;
   if(!text){
    const pasted=prompt('برای Paste در Firefox متن را با Ctrl+V در این کادر بچسبانید و تأیید کنید:','');
    if(pasted===null)return;text=pasted;
   }
   if(text&&current())V.editor.insertClipboardText(text,position);
 },true);
 document.addEventListener('click',e=>{
   const menu=e.target.closest?.('#v137-menu');
   const button=e.target.closest?.('button');
   // The later v241 blank-canvas dispatcher owns its scoped commands. In the
   // embedded runtime both document and window capture listeners share the
   // shadow root, so removing the source here would invalidate its handler.
   if(menu&&button&&!(menu.hasAttribute('data-pb-blank-context')&&button.hasAttribute('data-v241-blank-command')&&!button.hasAttribute('data-v236-paste-text')&&!button.hasAttribute('data-v13-action')))menu.remove();
 },true);
 const css=document.createElement('style');
 css.textContent="\n/* Browser V206 — Tree View template catalog. */\n.v206-library{--v206-accent:#6e34da;--v206-ink:#172942;--v206-line:#e0e2ee;color:var(--v206-ink);max-width:100%}\n.v206-library-head{display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap;padding:10px 4px 16px}\n.v206-library-head h2{font-size:23px;margin:0 0 7px}\n.v206-library-head p{margin:0;line-height:1.8}\n.v206-top-actions,.v206-gallery-plus{display:flex;gap:10px;flex-wrap:wrap}\n.v206-library .primary{background:var(--v206-accent);border-color:var(--v206-accent);color:#fff}\n.v206-searchrow{display:flex;justify-content:flex-start;margin-bottom:15px}\n.v206-searchrow label{min-width:min(100%,340px);margin:0;color:#46536b;font-weight:600}\n.v206-searchrow input{display:block;width:100%;margin-top:7px}\n.v206-library-workspace{display:grid;grid-template-columns:minmax(235px,285px) minmax(0,1fr);gap:16px;align-items:start;direction:inherit}\n.v206-sidebar,.v206-gallery{min-width:0;border:1px solid var(--v206-line);border-radius:13px;background:#fff;box-shadow:0 3px 16px #26344b0b}\n.v206-sidebar{padding:12px;position:sticky;top:15px;max-height:calc(100vh - 160px);overflow-y:auto;overflow-x:visible}\n.v206-sidebar-heading{display:flex;justify-content:space-between;align-items:center;padding:10px 8px 14px;border-bottom:1px solid var(--v206-line)}\n.v206-sidebar-heading strong{font-size:15px}\n.v206-root-add{width:28px;height:28px;color:var(--v206-accent);border:1px solid #cfc5ed;border-radius:7px;background:#f5efff;font-size:18px}\n.v206-tree-scroll{padding-top:8px}\n.v206-tree-all{width:100%;display:flex;justify-content:space-between;padding:11px 9px;border:0;border-radius:8px;background:transparent;text-align:right;color:#39465d;font-weight:600;margin-top:8px}\n.v206-tree-all.v206-current{background:#f1eafd;color:#5b26b6}\n.v206-tree-row{display:flex;align-items:center;gap:3px;padding:3px 4px;border-radius:9px;margin-inline-start:calc(var(--v206-depth) * 11px);position:relative}\n.v206-tree-row.v206-current,.v206-tree-row:hover{background:#f3edff}\n.v206-tree-title{flex:1;min-width:0;display:flex;align-items:center;gap:5px;text-align:start;border:0;background:transparent;color:#2a3550;padding:8px 2px;overflow-wrap:anywhere}\n.v206-current .v206-tree-title{color:#6427c0;font-weight:700}\n.v206-tree-toggle{width:24px;min-width:24px;height:31px;background:transparent;border:0;font-size:18px;color:#59677b}\n.v206-tree-nochildren{display:inline-grid;place-items:center;color:#b8bdc8}\n.v206-tree-children{border-inline-start:1px solid #ded7f3;margin-inline-start:14px}.v206-tree-chevron{display:inline-block}.v206-library:dir(rtl) .v206-tree-toggle[aria-expanded=false] .v206-tree-chevron{transform:scaleX(-1)}\n.v206-tree-leaf{display:block;width:calc(100% - var(--v206-depth) * 11px);margin-block:2px;margin-inline-start:calc(var(--v206-depth) * 11px);margin-inline-end:0;min-width:0;text-align:start;border:0;border-radius:7px;padding:8px;background:transparent;color:#334057;overflow-wrap:anywhere}\n.v206-tree-leaf:hover{background:#f3effa;color:#6332bf}\n.v206-small-menu,.v206-card-menu{position:relative;flex:0 0 auto}\n.v206-small-menu summary,.v206-card-menu summary{list-style:none;display:grid;place-items:center;border:0;cursor:pointer;font-size:18px;width:27px;height:28px;color:var(--v206-accent);border-radius:7px;background:transparent}\n.v206-small-menu summary::-webkit-details-marker,.v206-card-menu summary::-webkit-details-marker{display:none}\n.v206-small-menu summary:hover,.v206-card-menu summary:hover{background:#ece2ff}\n.v206-pop,.v206-card-options{display:grid;gap:2px;position:absolute;right:0;top:100%;z-index:40;min-width:170px;background:white;border:1px solid #d6d8ea;box-shadow:0 9px 24px #28315d33;border-radius:9px;padding:6px}\n.v206-pop button,.v206-card-options button{border:0;background:transparent;text-align:right;padding:9px;border-radius:6px;color:#32405a;white-space:nowrap}\n.v206-pop button:hover,.v206-card-options button:hover{background:#f1ebff}\n.v206-pop button.v206-danger,.v206-card-options button.v206-danger{color:#b02c48}\n.v206-gallery{padding:18px;min-height:470px}\n.v206-gallery-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid var(--v206-line);padding-bottom:16px;margin-bottom:20px}\n.v206-gallery-header strong{font-size:17px}\n.v206-gallery-header p{margin:7px 0 0}\n.v206-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:17px;align-items:start}\n.v206-template-card{background:#fff;border:1px solid #e0e0ef;border-radius:12px;padding:10px;min-width:0;box-shadow:0 4px 12px #1f23610d;position:relative}\n.v206-template-card:hover{border-color:#9869eb;box-shadow:0 6px 21px #5435ad24}\n.v206-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}\n.v206-card-symbol{color:#7b50d2;font-size:21px}\n.v206-card-menu summary{font-size:16px}\n.v206-card-options{right:auto;left:0;top:100%;z-index:55;min-width:210px}\n.v206-thumb{display:block;position:relative;width:100%;height:197px;overflow:hidden;border:1px solid #e5e6f0;border-radius:8px;background:linear-gradient(150deg,#edf1ff,#f5f8fe);padding:0}\n.v206-thumb-render{position:absolute;right:calc(50% - 70px);top:6px;width:595px;height:842px;transform:scale(.235);transform-origin:top right;pointer-events:none}\n.v206-thumb-render .v13-document{margin:0!important;box-shadow:0 2px 10px #23334b22;pointer-events:none}\n.v206-thumb-fallback{font-size:65px;color:#a0a6d0;display:grid;place-items:center;height:100%}\n.v206-blank-tip{position:absolute;bottom:10px;right:10px;left:10px;background:#ffffffde;border-radius:7px;padding:5px;color:#586078;font-size:11px}\n.v206-card-body{padding:12px 2px 9px;display:flex;flex-direction:column;gap:6px;text-align:center}\n.v206-card-body strong{font-size:14px;overflow-wrap:anywhere}\n.v206-card-body span{font-size:11px;color:#728198;overflow-wrap:anywhere}\n.v206-card-foot{display:flex;gap:7px;flex-wrap:wrap;justify-content:center}\n.v206-card-foot .btn{font-size:11px;padding:7px 8px}\n.v206-empty{border:1px dashed #c6b6e8;text-align:center;border-radius:12px;padding:65px 20px;color:#677087}\n.v206-empty strong{color:#35415a}\n.v206-empty p{line-height:1.9}\n@media(max-width:950px){.v206-library-workspace{grid-template-columns:1fr}.v206-sidebar{position:static;max-height:none}.v206-gallery{min-height:270px}.v206-card-grid{grid-template-columns:repeat(auto-fill,minmax(165px,1fr))}}\n@media print{.v206-library{display:none!important}}\n"+'.v137-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:14px 0}.v137-tools{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}.v137-tools details{position:relative}.v137-tools summary{cursor:pointer}.v137-dropdown{position:absolute;right:0;top:100%;min-width:300px;max-height:290px;overflow:auto;background:#fff;padding:8px;border:1px solid #cbd6df;z-index:60;box-shadow:0 8px 20px #0002}';
 document.head.appendChild(css);

 // RR-003: only one portaled popover can be open, outside scroll/menus cannot clip it.
 let v207Popup=null;
 function v207ClosePopup(focus){
  if(!v207Popup)return;
  const {details,popup,summary}=v207Popup;v207Popup=null;
  popup.removeAttribute('style');
  if(details.isConnected){details.appendChild(popup);details.open=false;}
  else popup.remove();
  if(focus&&summary.isConnected)summary.focus({preventScroll:true});
 }
 document.addEventListener('click',event=>{
  const summary=event.target.closest?.('.v206-small-menu > summary, .v206-card-menu > summary');
  if(summary){
   event.preventDefault();
   const details=summary.parentElement;
   if(v207Popup?.details===details){v207ClosePopup(false);return;}
   v207ClosePopup(false);
   const popup=details.querySelector(':scope > .v206-pop, :scope > .v206-card-options');
   if(!popup)return;
   details.open=true;
   document.body.appendChild(popup);
   popup.style.cssText='position:fixed;left:0;right:auto;top:0;bottom:auto;z-index:2147483000;max-height:calc(100vh - 16px);overflow-y:auto;';
   const anchor=summary.getBoundingClientRect(),box=popup.getBoundingClientRect();
   const width=box.width,height=box.height;
   popup.style.left=Math.max(8,Math.min(innerWidth-width-8,anchor.right-width))+'px';
   const desired=anchor.bottom+4;
   popup.style.top=(desired+height<=innerHeight-8?desired:Math.max(8,anchor.top-height-4))+'px';
   v207Popup={details,popup,summary};
   return;
  }
  if(!v207Popup)return;
  if(!v207Popup.popup.contains(event.target))v207ClosePopup(false);
  else if(event.target.closest?.('[data-v137-action]'))Promise.resolve().then(()=>v207ClosePopup(false));
 },true);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&v207Popup){event.preventDefault();v207ClosePopup(true);}
 },true);
 window.addEventListener('resize',()=>v207ClosePopup(false),{passive:true});
 window.addEventListener('scroll',event=>{
  if(v207Popup&&!v207Popup.popup.contains(event.target))v207ClosePopup(false);
 },true);

 // RR-020: right-click menus use the existing v137 actions/persistence.
 let v211ContextMenu=null;
 function v211CloseContext(){
  if(v211ContextMenu){v211ContextMenu.remove();v211ContextMenu=null;}
 }
 document.addEventListener('contextmenu',event=>{
  if(!event.target.closest?.('.v206-library'))return;
  const group=event.target.closest('.v206-tree-row[data-v210-drop-kind="group"]');
  const template=event.target.closest('.v214-tree-template-row[data-v210-drop-id], .v206-tree-leaf[data-v210-drag-id], .v206-template-card[data-v210-drag-id]');
  const root=event.target.closest('.v206-sidebar-heading[data-v210-drop-kind="root"], .v206-tree-all');
  if(!group&&!template&&!root)return;
  event.preventDefault();event.stopPropagation();
  v207ClosePopup(false);v211CloseContext();
  const kind=group?'group':template?'template':'root';
  const id=group?.dataset.v210DropId||template?.dataset.v210DragId||template?.dataset.v210DropId||'';
  const entries=kind==='root'
    ?[['add-group','＋ گروه اصلی جدید']]
    :kind==='group'
    ?[['add-group','＋ زیرگروه جدید'],['create-template','＋ قالب جدید'],null,
      ['rename-group','تغییر نام'],['move-group','انتقال گروه'],['delete-group','حذف گروه خالی']]
    :[['open-template','ویرایش در طراح'],['preview-template','پیش‌نمایش'],null,
      ['copy-template','کپی قالب'],['rename-template','تغییر نام'],
      ['move-template','انتقال به گروه دیگر'],['delete-template','حذف قالب']];
  const menu=document.createElement('div');
  menu.className='v211-context-menu no-print';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label',kind==='root'?'عملیات گروه‌بندی':kind==='group'?'عملیات گروه':'عملیات قالب');
  for(const entry of entries){
   if(!entry){
    const sep=document.createElement('div');sep.className='v211-context-separator';
    sep.setAttribute('role','separator');menu.appendChild(sep);continue;
   }
   const [action,label]=entry,button=document.createElement('button');
   button.type='button';button.setAttribute('role','menuitem');
   button.dataset.v137Action=action;button.dataset.v137Id=id;button.textContent=label;
   if(action==='delete-group'||action==='delete-template')button.className='v206-danger';
   menu.appendChild(button);
  }
  document.body.appendChild(menu);v211ContextMenu=menu;
  const bounds=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-bounds.width-8,event.clientX))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-bounds.height-8,event.clientY))+'px';
  menu.querySelector('button')?.focus({preventScroll:true});
 },true);
 document.addEventListener('click',event=>{
  if(!v211ContextMenu)return;
  if(v211ContextMenu.contains(event.target)&&event.target.closest?.('[data-v137-action]')){
   Promise.resolve().then(v211CloseContext);return;
  }
  v211CloseContext();
 },true);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&v211ContextMenu){event.preventDefault();v211CloseContext();}
 },true);
 window.addEventListener('resize',v211CloseContext);
 window.addEventListener('scroll',v211CloseContext,true);
 // MIG-010: native session history, without serializing UI state into the URL.
 // This template is served by ASP.NET Core. A route is UI metadata, not project data.
 const v215ViewKey='nsp-pb-view-v207:'+location.pathname;
 const v215HistoryField='__nspPortfolioBuilderRoute';
 const v216HashPrefix='#nsp-pb-view=';
 let v215ViewReady=false,v215ActiveTemplateId=null,v215Current=null;
 let v215Restoring=false,v215Queued=null;
 const v215OriginalOpenDraft=V.editor.openCatalogDraft;
 V.editor.openCatalogDraft=function(page,definitionId,...args){
  v215ActiveTemplateId=definitionId==null&&templates().some(t=>t.id===page?.id)?page.id:null;
  return v215OriginalOpenDraft.call(this,page,definitionId,...args);
 };
 const v215OriginalCloseDraft=V.editor.closeCatalogDraft;
 V.editor.closeCatalogDraft=function(...args){
  v215ActiveTemplateId=null;
  return v215OriginalCloseDraft.apply(this,args);
 };
 function v215CaptureView(){
  const editing=tab==='visual'?V.editor.currentPage?.():null;
  const draft=tab==='visual'&&!editing?V.editor.catalogDraft?.():null;
  const templateId=tab==='visual'&&draft&&!V.editor.catalogDefinitionId?.()?
   (v215ActiveTemplateId|| (templates().some(t=>t.id===draft.id)?draft.id:null)):null;
  return {
   v:217,pathname:location.pathname,updatedAt:Date.now(),
   workspaceId:state.activeWorkspaceId||null,portfolioId:state.activePortfolioId||null,
   tab,filter,searchQuery:searchQuery.slice(0,200),
   expanded:[...expandedGroups].slice(0,400),navExpanded:{...navExpanded},
   pageId:editing?.pageId||null,templateId:templateId||null,
   componentDraft:!!(draft&&V.editor.catalogDefinitionId?.()),
   scrollTop:document.querySelector('.shell>main')?.scrollTop||0
  };
 }
 function v215Valid(view){
  return !!(view&&typeof view==='object'&&!Array.isArray(view)&&
   typeof view.tab==='string'&&(!view.pathname||view.pathname===location.pathname));
 }
 function v215Native(view){
  return v215Valid(view)&&view.v===217&&typeof view.trail==='string'&&
   Number.isSafeInteger(view.position)&&view.position>=0;
 }
 function v215RouteKey(view){
  return JSON.stringify([view.tab,view.workspaceId||null,view.portfolioId||null,
   view.pageId||null,view.templateId||null,!!view.componentDraft,view.filter||'all']);
 }
 function v215SameEntry(a,b){
  return v215Native(a)&&v215Native(b)&&a.trail===b.trail&&a.position===b.position;
 }
 function v215ReadLegacy(){
  if(!location.hash.startsWith(v216HashPrefix))return null;
  try{
   const route=JSON.parse(decodeURIComponent(location.hash.slice(v216HashPrefix.length)));
   if(route?.v===216&&typeof route.tab==='string')return route;
  }catch(error){console.warn('[NSP] Legacy route ignored',error);}
  return null;
 }
 function v215ReadView(entry=history.state?.[v215HistoryField],allowStorage=true){
  const legacy=v215ReadLegacy();
  let remembered=null;
  if(allowStorage)try{
   const candidate=JSON.parse(sessionStorage.getItem(v215ViewKey)||'null');
   if(v215Valid(candidate))remembered=candidate;
  }catch(e){}
  // The traversed entry wins over a more recent tab-wide snapshot.
  if(legacy){
   const matches=x=>v215Valid(x)&&x.tab===legacy.tab&&x.filter===legacy.filter&&
    (x.pageId||null)===(legacy.pageId||null)&&(x.templateId||null)===(legacy.templateId||null)&&
    (!legacy.workspaceId||x.workspaceId===legacy.workspaceId)&&(!legacy.portfolioId||x.portfolioId===legacy.portfolioId);
   return {...(matches(entry)?entry:matches(remembered)?remembered:{}),...legacy,pathname:location.pathname};
  }
  return v215Valid(entry)?entry:remembered;
 }
 function v215CleanUrl(){
  // Only remove the legacy NSP fragment. Preserve the IIS application path,
  // query string and unrelated anchors; no new URL or server rewrite is needed.
  return location.pathname+location.search+(location.hash.startsWith(v216HashPrefix)?'':location.hash);
 }
 function v215WriteView(view,mode,anchor){
  const route={...view,trail:anchor?.trail||uid(),position:anchor?.position??0};
  if(mode==='push')route.position++;
  const existing=history.state;
  try{
   history[mode==='push'?'pushState':'replaceState'](
    {...((existing&&typeof existing==='object')?existing:{}),[v215HistoryField]:route},'',v215CleanUrl());
   v215Current=route;
  }catch(error){
   // No fallback to a visible fragment. The per-tab snapshot still supports F5.
   console.warn('[NSP] History route save failed',error);
  }
  try{sessionStorage.setItem(v215ViewKey,JSON.stringify(view));}catch(e){}
 }
 function v215SaveView(replaceOnly=false){
  if(!v215ViewReady||v215Restoring)return;
  const view=v215CaptureView(),entry=history.state?.[v215HistoryField];
  // Avoid writing into an entry that has already been traversed but whose
  // popstate callback has not run yet.
  if(v215Current&&!v215SameEntry(v215Current,entry))return;
  const changed=v215Current&&v215RouteKey(view)!==v215RouteKey(v215Current);
  if(!changed&&v215Current&&!location.hash.startsWith(v216HashPrefix)){
   const previous={...v215Current};delete previous.trail;delete previous.position;delete previous.updatedAt;
   const next={...view};delete next.updatedAt;
   if(JSON.stringify(previous)===JSON.stringify(next))return;
  }
  v215WriteView(view,changed&&!replaceOnly?'push':'replace',v215Current);
 }
 function v215SameScope(saved){
  return (!saved.workspaceId||saved.workspaceId===(state.activeWorkspaceId||null))&&
   (!saved.portfolioId||saved.portfolioId===(state.activePortfolioId||null));
 }
 async function v215ApplyView(saved,traversing=false){
  if(!saved){
   treeInitialized=false;expandedGroups.clear();initTree();tab='dashboard';render();return true;
  }
  const knownTabs=new Set(['dashboard','v137library','v76projects','visual',
   ...menuGroups.flatMap(item=>item[1].map(link=>link[0]))]);
  let destination=knownTabs.has(saved.tab)?saved.tab:'dashboard';
  if(traversing){
   const current=v215CaptureView();
   if(v215RouteKey(current)===v215RouteKey(saved))return true;
   if(V.saveBlocked||V.saveError||V.diskOperationActive)return false;
   // Use the normal leave path so save/discard/cancel and in-flight persistence
   // are respected. Never replace a dirty editor via a raw history callback.
   if(tab==='visual'&&await go('v76projects')===false)return false;
   if(V.persistencePending||V.saveBlocked||V.saveError)return false;
   // Restore an exact page across scopes only via the existing validated
   // project/portfolio selectors. Refresh alone never switches persisted scope.
   if(destination==='visual'&&saved.pageId&&!v215SameScope(saved)){
    const project=v76ListProjects().find(p=>p.id===saved.workspaceId);
    const portfolio=project?.data?.portfolios?.find(p=>p.id===saved.portfolioId);
    if(!portfolio?.pages?.some(p=>p.id===saved.pageId))destination='v76projects';
    else{
     if(saved.workspaceId!==state.activeWorkspaceId&&!(await v76SwitchProject(saved.workspaceId,false)))return false;
     if(saved.portfolioId!==state.activePortfolioId&&!(await v8SelectPortfolio(saved.portfolioId)))return false;
    }
   }
  }
  const sameScope=v215SameScope(saved);
  expandedGroups.clear();treeInitialized=true;
  if(sameScope){
   for(const id of Array.isArray(saved.expanded)?saved.expanded:[])
    if(typeof id==='string'&&group(id))expandedGroups.add(id);
  }
  filter=saved.filter==='all'||(typeof saved.filter==='string'&&group(saved.filter))?saved.filter:'all';
  searchQuery=sameScope&&typeof saved.searchQuery==='string'?saved.searchQuery.slice(0,200):'';
  if(sameScope&&saved.navExpanded&&typeof saved.navExpanded==='object'){
   for(const [name] of menuGroups)
    if(typeof saved.navExpanded[name]==='boolean')navExpanded[name]=saved.navExpanded[name];
  }
  if(destination==='visual'&&saved.componentDraft){
   // A discarded/closed working draft cannot be reconstructed from history.
   destination=knownTabs.has('nsp-component-editor')?'nsp-component-editor':'v137library';
  }
  if(destination==='visual'&&saved.templateId){
   if(templates().some(t=>t.id===saved.templateId)){
    openTemplate(saved.templateId);
    if(v215CaptureView().templateId!==saved.templateId)return false;
   }else{tab='v137library';render();}
  }else if(destination==='visual'&&saved.pageId){
   if(saved.workspaceId===state.activeWorkspaceId&&saved.portfolioId===state.activePortfolioId&&
     (state.pages||[]).some(p=>p.id===saved.pageId)){
    V.pageEditScope='project';
    if(await visualOpenPage(saved.pageId)===false)return false;
   }else{tab='v76projects';render();}
  }else{
   tab=destination;render();
  }
  if(Number.isFinite(saved.scrollTop)){
   const main=document.querySelector('.shell>main');if(main)main.scrollTop=Math.max(0,saved.scrollTop);
  }
  return true;
 }
 function v215LocationEntry(){
  return {entry:history.state?.[v215HistoryField],href:location.href};
 }
 function v215StillAt(target){
  const current=v215LocationEntry();
  return current.href===target.href&&
   (v215SameEntry(current.entry,target.entry)||(!v215Native(current.entry)&&!v215Native(target.entry)));
 }
 async function v215OnPopState(){
  if(!v215ViewReady)return;
  v215Queued=v215LocationEntry();
  if(v215Restoring)return;
  v215Restoring=true;
  try{
   while(v215Queued){
    const target=v215Queued;v215Queued=null;
    const previous=v215Current;
    let applied=false;
    try{
     // An unmarked legacy/initial entry is not the latest sessionStorage view.
     const saved=v215ReadView(target.entry,false)||{tab:'dashboard',filter:'all'};
     applied=await v215ApplyView(saved,true);
    }catch(error){console.warn('[NSP] History traversal failed',error);}
    if(!v215StillAt(target))continue;
    if(!applied&&v215Native(previous)&&v215Native(target.entry)&&
      previous.trail===target.entry.trail&&previous.position!==target.entry.position){
     // Cancellation restores the previous history position, not a new entry.
     history.go(previous.position-target.entry.position);
     break;
    }
    // If a legacy entry has no position, keep the actual safe view in that
    // entry rather than guessing how far to move through browser history.
    v215WriteView(v215CaptureView(),'replace',v215Native(target.entry)?target.entry:null);
   }
  }finally{v215Restoring=false;}
 }
 const v215PreviousRender=render;
 render=function(){
  const result=v215PreviousRender.apply(this,arguments);
  v215SaveView();return result;
 };
 window.addEventListener('popstate',v215OnPopState);
 window.addEventListener('pagehide',()=>v215SaveView(true));
 window.v215RestoreView=async function(){
  v215ViewReady=false;v215ActiveTemplateId=null;
  const entry=history.state?.[v215HistoryField],saved=v215ReadView(entry);
  try{
   if(await v215ApplyView(saved)===false){tab='v76projects';render();}
  }catch(error){console.warn('[NSP] Route restore failed',error);tab='dashboard';render();}
  v215ViewReady=true;
  v215WriteView(v215CaptureView(),'replace',v215Native(entry)?entry:null);
 };

 render();
})();
