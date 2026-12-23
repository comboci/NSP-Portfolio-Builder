
(function(){
'use strict';
const V=V13,N=V.nsp,{make,btn,collections,change}=N;
const idOk=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_.:-]{0,127}$/i.test(x);
const named=x=>typeof x==='string'&&x.trim().length>0&&x.length<=100;
const assetList=()=>[...(state.imageLibrary||[]),...(state.globalImageLibrary||[])].filter(x=>!x.catalogArchived);
const pages=p=>p?.pages||[],pageObjects=p=>pages(p).flatMap(x=>[...(x.visualObjects||[]),...(x.snapshot?.objects||[])]);
const scopeFor=o=>(state.portfolios||[]).find(p=>p.id===state.activePortfolioId&&pages(p).some(x=>x.id===o.ownerId));
const pageScope=o=>V.pageOwner(o);
const lookup=(p,b)=>collections(p).find(c=>c.type==='logo'&&c.id===b?.controlId)?.entries.find(x=>x.id===b.variantId);
const bound=(c,e)=>(o=>o.nspBinding?.controlId===c.id&&(!e||o.nspBinding.variantId===e.id));
const dep=(p,c,e)=>(pageObjects(p).some(bound(c,e))||V.editor.nspHistoryUses?.(p,bound(c,e)))||c.type==='hotelContext'&&(pageObjects(p).some(o=>o.mapOptions?.hotelContext===c.id||o.hotelContextId===c.id)||V.editor.nspHistoryUses?.(p,o=>o.mapOptions?.hotelContext===c.id||o.hotelContextId===c.id))||c.type==='systems'&&(e?[e]:c.entries).some(x=>(p.nspHotels||[]).some(h=>h.systems.includes(x.id)));
const resolveImage=(o,p)=>o.nspBinding?{...o,assetId:lookup(p===undefined?scopeFor(o):p,o.nspBinding)?.assetId||'',src:'',image:'',dataUrl:''}:o;
const duplicate=a=>new Set(a.map(x=>x.id)).size!==a.length;
function validate(s){
 N.validateGlobalQueries?.(s);
 for(const p of s.portfolios||[]){
  N.validateProfiles?.(p);
  const a=collections(p);
  if(!Array.isArray(a)||a.length>40||a.some(c=>!c||!idOk(c.id)||!named(c.name)||!['logo','systems','hotelContext'].includes(c.type)||!Array.isArray(c.entries)||c.entries.length>300||
    c.entries.some(e=>!e||!idOk(e.id)||!named(e.name)||e.assetId&&!idOk(e.assetId)||c.type==='systems'&&['nameFa','nameEn'].some(k=>typeof e[k]!=='string'||e[k].length>100))||duplicate(c.entries))||duplicate(a)||duplicate(a.filter(c=>c.type==='systems').flatMap(c=>c.entries)))throw Error('Data Controls نامعتبر است.');
  for(const o of pageObjects(p)){const b=o.nspBinding;if(b&&(o.type!=='image'||b.kind!=='logo'||!idOk(b.variantId)||!idOk(b.controlId)||!lookup(p,b)||o.assetId||o.src||o.image||o.dataUrl||o.tilesJson))throw Error('مرجع Logo در پورتفولیو معتبر نیست.');}
  for(const c of a)if(c.type==='hotelContext'){
   if(c.entries.length||c.sourceProfileId!=null&&c.sourceProfileId!==''&&!idOk(c.sourceProfileId))throw Error('Hotel Context معتبر نیست.');
   N.validateContext?.(p,c,s);
   window.NspResumeMap.snapshot(c.snapshot);
  }
  N.validateHotels?.(p);
 }
 N.validateInstances?.(s);N.validateDefinitions?.(s);return s;
}
function addEntry(p,c,d){
 if(c?.type==='hotelContext')return false;
 d={...d,id:d.id||uid()};
 if(!c||!idOk(d.id)||!named(d.name)||d.assetId&&!assetList().some(x=>x.id===d.assetId))return false;
 return change(p,'nspDataControls',a=>{const row=a.find(x=>x.id===c.id);
  if(!row||row.entries.length>=300||row.entries.some(x=>x.id===d.id)||row.type==='systems'&&a.some(x=>x.type==='systems'&&x.entries.some(e=>e.id===d.id)))return false;
  const entry={id:d.id,name:d.name.trim(),assetId:d.assetId||''};if(row.type==='systems')Object.assign(entry,{nameFa:String(d.nameFa||'').slice(0,100),nameEn:String(d.nameEn||'').slice(0,100)});row.entries.push(entry);
 });}
function editEntry(p,c,e,patch){return change(p,'nspDataControls',a=>{const entry=a.find(x=>x.id===c.id)?.entries.find(x=>x.id===e.id);if(!entry)return false;for(const [k,v] of Object.entries(patch)){
 if(k==='assetId'){if(v&&!assetList().some(x=>x.id===v))return false;entry[k]=v;}
 else if(['name','nameFa','nameEn'].includes(k)&&typeof v==='string'&&v.length<=100&&(k!=='name'||named(v)))entry[k]=v;
 }});}
function controlScope(p){return {owner:state,workspace:state.activeWorkspaceId,p};}
function sameControlScope(s){return state===s.owner&&state.activeWorkspaceId===s.workspace&&N.pfc()===s.p;}
const confirmDataRemoval=(message,presentation)=>V.ui?.confirmAsync?V.ui.confirmAsync(message,{presentation}):V.ui?.reactQuery?Promise.resolve(false):Promise.resolve(confirm(message));
async function removeControl(p,id,confirmed=false){
 if(!p)return false;const c=collections(p).find(x=>x.id===id);if(!c)return false;
 if(dep(p,c)){alert('کنترل وابستگی دارد؛ ابتدا اتصال را جدا کنید.');return false;}
 const scope=controlScope(p);
 if(!confirmed){
  const hotelContext=c.type==='hotelContext'&&V.ui?.confirmAsync;
  const fa='زمینهٔ هتل حذف شود؟ این عملیات قابل بازگشت نیست.';
  const en='Delete this Hotel Context? This cannot be undone.';
  if(!await (hotelContext?V.ui.confirmAsync(fa,{presentation:'delete-hotel-context',localizedMessage:{en,fa},dataControlFocusId:id}):
    confirmDataRemoval('کنترل حذف شود؟','delete-data-control')))return false;
 }
 if(!sameControlScope(scope)||collections(p).find(x=>x.id===id)!==c)return false;
 return change(p,'nspDataControls',a=>{const i=a.findIndex(x=>x.id===id);if(i<0)return false;
  if(dep(p,a[i])){alert('کنترل اکنون وابستگی دارد؛ حذف نشد.');return false;}
  a.splice(i,1);
 });
}
async function removeEntry(p,c,e,confirmed=false){
 if(dep(p,c,e)){alert('این مورد در صفحه‌ها یا هتل‌ها استفاده شده است. ابتدا اتصال را جدا کنید.');return false;}
 const scope=controlScope(p);
 if(!confirmed&&!await confirmDataRemoval('این ورودی حذف شود؟','delete-data-entry'))return false;
 const current=collections(p).find(x=>x.id===c.id);
 if(!sameControlScope(scope)||current!==c||current?.entries.find(x=>x.id===e.id)!==e)return false;
 return change(p,'nspDataControls',a=>{const row=a.find(x=>x.id===c.id),i=row?.entries.findIndex(x=>x.id===e.id);if(i==null||i<0)return false;
  if(dep(p,row,row.entries[i])){alert('این ورودی اکنون استفاده می‌شود؛ حذف نشد.');return false;}
  row.entries.splice(i,1);
 });
}
function field(host,t,e){host.append(make('label',{},[make('span',{text:t}),e]));return e;}
function input(value,onchange,attrs={}){const el=make('input',{type:'text',value:value??'',maxlength:100,...attrs});if(onchange)el.onchange=()=>onchange(el.value);return el;}
function selector(items,value,change,attrs={}){const el=make('select',attrs,items.map(([id,text])=>make('option',{value:id,text,...(id===value?{selected:''}:{})})));if(change)el.onchange=()=>change(el.value);return el;}
const assetInput=(v,c,a={})=>selector([['','— بدون تصویر —'],...assetList().map(x=>[x.id,x.name])],v,c,a);
function mountControl(host,p,c){
 // The stored default is a canonical system identifier. An unchanged blur
 // must not convert it into an authored name or trigger a workspace save.
 field(host,'Name',input(c.name,v=>{if(named(v)&&v.trim()!==c.name)change(p,'nspDataControls',a=>{const target=a.find(o=>o.id===c.id);if(!target||target.name===v.trim())return false;target.name=v.trim();delete target.systemName;});},N.systemControlName(c)?{'data-pb-default-control-name':c.name}:{}));
 if(c.type==='hotelContext'){N.mountHotelContext?.(host,p,c);return;}
 const id={value:''};
 host.append(make('p',{class:'muted',text:'Data Source: Image Library (local)'}));
 const title=field(host,'نام نمایشی',input('',null,{'data-nsp-entry-title':'','data-nsp-data-source':''}));
 // New record identities are generated once by addEntry, never requested from the user.
 host.append(btn('+ افزودن',async()=>{if(!await addEntry(p,c,{id:id.value.trim(),name:title.value.trim()||id.value.trim()}))alert('نام نمایشی معتبر لازم است.');},{'data-nsp-add-entry':''}));
 for(const e of c.entries){const d=make('details',{open:'','data-nsp-entry':e.id},[make('summary',{text:e.name+' · '+e.id})]);
  for(const [k,t] of [['name','نام نمایشی'],...(c.type==='systems'?[['nameFa','نام فارسی'],['nameEn','نام انگلیسی']]:[])])field(d,t,input(e[k],v=>editEntry(p,c,e,{[k]:v}),{'data-nsp-entry-field':k}));
  field(d,'تصویر کتابخانه',assetInput(e.assetId,v=>editEntry(p,c,e,{assetId:v}),{'data-nsp-entry-field':'assetId','aria-label':'تصویر کتابخانه'}));d.append(btn('حذف ورودی',()=>removeEntry(p,c,e)));host.append(d);
 }
 host.append(btn('حذف کنترل',()=>removeControl(p,c.id)));
}
function imagePanel(o,off){
 const p=scopeFor(o);if(!p||o.tilesJson)return '';
 const b=o.nspBinding,ct=collections(p).filter(x=>x.type==='logo'&&x.entries.length);
 const f=make('fieldset',{class:'nsp-property',...(off?{disabled:''}:{})},[make('legend',{text:'Image Source'})]);
 field(f,'منبع',selector([['library','Image Library'],['control','Data Control']],b?'control':'library',null,{'data-nsp-image-source':''}));
 if(b){const logo=selector(ct.map(x=>[x.id,x.name]),b.controlId,null,{'data-nsp-image-control':''});
  for(const option of logo.options)if(ct.some(c=>c.id===option.value&&N.systemControlName(c)))option.setAttribute('data-pb-system-image-logo','');
  field(f,'Logo',logo);
  field(f,'Variant',selector((ct.find(c=>c.id===b.controlId)?.entries||[]).map(x=>[x.id,x.name]),b.variantId,null,{'data-nsp-image-variant':''}));}
 else if(!ct.length)f.append(make('small',{'data-pb-image-logo-hint':'',text:'ابتدا یک Logo و نسخهٔ لوگو به سینی اضافه کنید.'}));return f.outerHTML;
}
document.addEventListener('change',e=>{const el=e.target;if(!el.matches('[data-nsp-image-source],[data-nsp-image-control],[data-nsp-image-variant]'))return;
 const p=N.pfc(),o=V.editor.nspSelected?.();if(!p||o?.type!=='image')return;const k=o.nspBinding,c=collections(p).filter(x=>x.type==='logo'&&x.entries.length),first=c[0];
 if(el.matches('[data-nsp-image-source]')){if(el.value==='library')V.editor.nspBindImage(null);else if(first)V.editor.nspBindImage({kind:'logo',controlId:first.id,variantId:first.entries[0].id});else el.value='library';}
 if(el.matches('[data-nsp-image-control]')&&k){const v=c.find(x=>x.id===el.value);if(v)V.editor.nspBindImage({...k,controlId:v.id,variantId:v.entries[0].id});}
 if(el.matches('[data-nsp-image-variant]')&&k)V.editor.nspBindImage({...k,variantId:el.value});
});
function changes(p,f,a=[],b=[],options={}){
 const m=new Map(a.map(x=>[x.id,x])),n=new Map(b.map(x=>[x.id,x])),changed=new Set([...m.keys(),...n.keys()].filter(k=>JSON.stringify(m.get(k))!==JSON.stringify(n.get(k))));
 let related=new Set(), variants=new Map(),refreshContextSystems=false;
 if(f==='nspHotels')related=changed;
 else if(f==='nspDataControls'){const systems=new Set();for(const id of changed){
  const aa=m.get(id),bb=n.get(id),a0=new Map((aa?.entries||[]).map(x=>[x.id,x])),b0=new Map((bb?.entries||[]).map(x=>[x.id,x]));
  const v=new Set([...a0.keys(),...b0.keys()].filter(k=>JSON.stringify(a0.get(k))!==JSON.stringify(b0.get(k))));
  if((aa||bb).type==='logo')variants.set(id,v);else if((aa||bb).type==='systems') {refreshContextSystems=true;v.forEach(x=>systems.add(x));}
 }related=new Set((p.nspHotels||[]).filter(h=>h.systems.some(id=>systems.has(id))).map(h=>h.id));}
 const touched=pages(p).filter(pg=>(pg.visualObjects||[]).some(o=>o.hotelIds?.some(id=>related.has(id))||refreshContextSystems&&o.hotelContextId&&['hotelView','hotelGrid'].includes(o.nspBase)||o.nspBinding&&variants.get(o.nspBinding.controlId)?.has(o.nspBinding.variantId))).map(pg=>pg.id);
 if(touched.length&&p===N.pfc())V.editor.nspRefresh(touched);
 if(f==='nspDataControls'&&!options.skipPagination)N.scheduleHotelPagination?.(p,new Set([...changed].filter(id=>JSON.stringify(m.get(id)?.snapshot)!==JSON.stringify(n.get(id)?.snapshot))));
}
Object.assign(N,{idOk,named,assetList,pages,pageObjects,scopeFor,pageScope,validate,lookup,resolveImage,addEntry,editEntry,removeControl,removeEntry,field,input,selector,assetInput,mountControl,imagePanel,onSharedChange:changes});
})();
