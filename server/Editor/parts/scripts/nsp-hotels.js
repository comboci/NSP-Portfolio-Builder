
(function(){
'use strict';
const V=V13,N=V.nsp,{make,btn,field,input,assetInput,selector,idOk}=N;
const kinds=['hotelText','hotelView','hotelGrid'],fields=['name','city','stars','year','systems','province','country','description','resumeText'],roles=['large','small','square','rectangle'],fonts=['Calibri','Tahoma','Vazirmatn','Arial','Noto Sans Arabic','Times New Roman','Source Sans Pro','Source Sans Pro Semibold'];
const bounds=(x,min,max,def)=>x==null||x===''||!Number.isFinite(Number(x))?def:Math.max(min,Math.min(max,Number(x)));
const e=(v,list,def)=>list.includes(v)?v:def,clr=(s,d)=>/^(#[0-9a-f]{6}|transparent)$/i.test(String(s))?s:d;
const order=v=>Array.isArray(v)?[...new Set(v.filter(x=>fields.includes(x)))]:fields.slice();
const supportsHotelPagination=kind=>['hotelText','hotelView','hotelGrid'].includes(kind);
const builtins=N.builtins=[],fieldNames={name:'نام هتل',city:'شهر',stars:'ستاره‌ها',year:'سال اجرا',systems:'سیستم‌ها',province:'استان',country:'کشور',description:'توضیح',resumeText:'متن رزومه'};
const hotelKeys=['hotelName','projectName','city','stars','year'];
const systems=p=>N.collections(p).filter(c=>c.type==='systems').flatMap(c=>c.entries);
function cleanHotel(x){
 const h={id:x.id,images:{},systems:Array.isArray(x.systems)?[...new Set(x.systems.filter(idOk))].slice(0,60):[]};
 for(const k of hotelKeys)h[k]=String(x[k]??'').trim().slice(0,120);
 if(!/^[1-5]$/.test(h.stars))h.stars='';
 for(const k of roles)if(idOk(x.images?.[k]?.assetId))h.images[k]={assetId:x.images[k].assetId};
 return h;
}
function validateHotels(p){
 const a=p.nspHotels;if(a==null)return;
 if(!Array.isArray(a)||a.length>600||new Set(a.map(h=>h?.id)).size!==a.length||a.some(h=>!h||!idOk(h.id)||
  hotelKeys.some(k=>typeof h[k]!=='string'||h[k].length>120)||h.stars&&!/^[1-5]$/.test(h.stars)||!Array.isArray(h.systems)||h.systems.length>60||
  h.systems.some(k=>!idOk(k))||!h.images||Array.isArray(h.images)||Object.keys(h.images).some(k=>!roles.includes(k)||!idOk(h.images[k]?.assetId))))throw Error('رکوردهای هتل معتبر نیستند.');
}
function addHotel(p,h){if(!p||!idOk(h?.id))return false;return N.change(p,'nspHotels',a=>{if(a.length>=600||a.some(x=>x.id===h.id))return false;a.push(cleanHotel(h));});}
function editHotel(p,id,x){return N.change(p,'nspHotels',a=>{const i=a.findIndex(y=>y.id===id);if(i<0)return false;a[i]=cleanHotel({...a[i],...(typeof x==='function'?x(a[i]):x),id});});}
let hotelConfirmationPending=false;
async function confirmHotelRecord(p,id,fa,en){
 if(hotelConfirmationPending||!p||N.pfc()!==p)return null;
 const owner=state,workspace=state.activeWorkspaceId,pageId=V.editor.currentPage()?.pageId;
 const record=p.nspHotels?.find(x=>x.id===id);if(!record)return null;
 const stamp=JSON.stringify(record),valid=()=>state===owner&&state.activeWorkspaceId===workspace&&N.pfc()===p&&V.editor.currentPage()?.pageId===pageId&&JSON.stringify(p.nspHotels?.find(x=>x.id===id))===stamp;
 hotelConfirmationPending=true;
 try{
  const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(fa,{localizedMessage:{fa,en}}):V.ui?.reactQuery?false:confirm(fa);
  return accepted===true&&valid()?{stamp,valid}:null;
 }finally{hotelConfirmationPending=false;}
}
async function removeHotel(p,id){
 const used=()=>N.pageObjects(p).some(o=>o.hotelIds?.includes(id))||V.editor.nspHistoryUses?.(p,o=>o.hotelIds?.includes(id));
 if(used()){alert('این رکورد در یک صفحه استفاده می‌شود. ابتدا آن را از کامپوننت جدا کنید.');return;}
 const approved=await confirmHotelRecord(p,id,'رکورد حذف شود؟','Delete this hotel record?');if(!approved)return;
 return N.change(p,'nspHotels',a=>{
  if(!approved.valid())return false;
  if(used()){alert('رکورد اکنون در یک صفحه استفاده می‌شود؛ حذف نشد.');return false;}
  const i=a.findIndex(x=>x.id===id);if(i<0||JSON.stringify(a[i])!==approved.stamp)return false;a.splice(i,1);
 });
}
function mountTray(p,row,u){if(!(p.nspHotels||[]).length)return;const b=N.trayButton('دادهٔ محلی قدیمی هتل‌ها','hotels',()=>N.selectDataTarget(p,{section:'hotels'}),{'data-nsp-hotels':'','aria-pressed':u.section==='hotels'});b.oncontextmenu=e=>e.preventDefault();row.append(b);}
function mountSection(inspector,p,u){
 if(u.section!=='hotels')return;
 const h=make('section',{'data-nsp-hotel-records':''},[make('strong',{text:'اطلاعات محلی هتل‌ها'})]);
 const id=field(h,'Hotel/Project ID',input('',null,{'data-nsp-new-hotel-id':''})),name=field(h,'نام هتل',input('',null,{'data-nsp-new-hotel-name':''}));
 h.append(btn('+ رکورد',async()=>{if(!await addHotel(p,{id:id.value.trim(),hotelName:name.value}))alert('شناسهٔ معتبر غیرتکراری لازم است.');},{'data-nsp-new-hotel':''}));
 for(const x of p.nspHotels||[]){
  const box=make('details',{'data-nsp-hotel':x.id},[make('summary',{text:(x.hotelName||x.projectName||x.id)+' · '+x.id})]);box.open=x.id===u.hotel;box.ontoggle=()=>{if(box.open)u.hotel=x.id;};
  for(const [k,t] of [['hotelName','نام هتل'],['projectName','نام پروژه'],['city','شهر'],['stars','ستاره (۱–۵)'],['year','سال اجرا']])
   field(box,t,input(x[k],v=>{u.hotel=x.id;editHotel(p,x.id,{[k]:v});},{'data-nsp-hotel-field':k}));
  const missing=unresolvedSystems(x,p);
  if(missing.length){
   const warning=make('p',{class:'note',role:'status',text:'سامانه‌های ثبت‌شده ولی تعریف‌نشده: '+missing.join('، ')});box.append(warning);
   for(const id of missing)box.append(btn('قطع پیوند سامانهٔ تعریف‌نشده: '+id,async()=>{
    const approved=await confirmHotelRecord(p,x.id,'فقط ارجاع این رکورد به سامانهٔ بی‌تعریف حذف شود؟','Remove only this record’s reference to the missing system?');if(!approved)return;
    return N.change(p,'nspHotels',rows=>{
     if(!approved.valid())return false;
     const index=rows.findIndex(row=>row.id===x.id);if(index<0||JSON.stringify(rows[index])!==approved.stamp||!unresolvedSystems(rows[index],p).includes(id))return false;
     rows[index]=cleanHotel({...rows[index],systems:rows[index].systems.filter(value=>value!==id)});
    });
   }));
  }
  for(const s of systems(p)){const ck=make('input',{type:'checkbox','data-nsp-hotel-system':s.id});ck.checked=x.systems.includes(s.id);
   ck.onchange=()=>{u.hotel=x.id;const checked=ck.checked;void editHotel(p,x.id,current=>({
    systems:checked?[...current.systems,s.id]:current.systems.filter(id=>id!==s.id)
   }));};field(box,s.name,ck);}
  for(const k of roles)field(box,k,assetInput(x.images[k]?.assetId,v=>{u.hotel=x.id;void editHotel(p,x.id,current=>({images:{...current.images,[k]:{assetId:v}}}));},{'data-nsp-hotel-role':k}));
  box.append(btn('حذف رکورد',()=>removeHotel(p,x.id)));h.append(box);
 }inspector.append(h);
}
function options(v={}){
 const im=v?.imageEdit||{};
 return {contextFilter:typeof v.contextFilter==='string'?v.contextFilter.slice(0,200):'',contextRecordIds:Array.isArray(v.contextRecordIds)?[...new Set(v.contextRecordIds.filter(idOk))].slice(0,2000):[],paginate:v.paginate===true,fields:order(v.fields),order:order(v.order),elementOrder:order(v.elementOrder||v.order),showImage:v.showImage!==false,imageRole:e(v.imageRole,roles,'large'),
 systemMode:e(v.systemMode,['none','text','icon','both'],'both'),
 cardLocation:e(v.cardLocation,['city','city-country'],'city'),cardSystemsHeading:v.cardSystemsHeading!==false,cardSpacedStars:v.cardSpacedStars===true,cardKeepWords:v.cardKeepWords===true,
 cardRadius:bounds(v.cardRadius,0,80,0),
 fontFamily:fonts.includes(v.fontFamily)||window.NspSystemFonts?.isFamily(v.fontFamily)?v.fontFamily:'Tahoma',
 fontWeight:e(v.fontWeight,['normal','bold'],'normal'),
 fontSize:bounds(v.fontSize,6,150,20),color:clr(v.color,'#152638'),background:clr(v.background,'#ffffff'),borderColor:clr(v.borderColor,'#dcd3c5'),borderWidth:bounds(v.borderWidth,0,16,1),
 align:e(v.align,['left','center','right','justify'],'right'),direction:e(v.direction,['rtl','ltr'],'rtl'),layoutDirection:e(v.layoutDirection,['rtl','ltr'],'ltr'),systemLabelLanguage:e(v.systemLabelLanguage,['auto','fa','en','generic'],'auto'),
 lineHeight:bounds(v.lineHeight,.8,4,1.45),bullet:e(v.bullet,['','•','–','◦','★'],''),recordFlow:e(v.recordFlow,['newline','inline'],'newline'),recordSeparator:typeof v.recordSeparator==='string'?v.recordSeparator.slice(0,24):' ؛ ',starsFormat:e(v.starsFormat,['parentheses','symbols'],'parentheses'),indent:bounds(v.indent,0,150,0),separator:typeof v.separator==='string'?v.separator.slice(0,24):' · ',multiLine:v.multiLine===true,
 recordGap:bounds(v.recordGap,0,150,10),manualText:typeof v.manualText==='string'?v.manualText.replace(/\r\n?/g,'\n').slice(0,8000):'',spacing:bounds(v.spacing,0,100,10),cols:Math.floor(bounds(v.cols,1,12,4)),count:Math.floor(bounds(v.count,1,100,4)),gap:bounds(v.gap,0,140,12),cardW:bounds(v.cardW,0,2200,0),cardH:bounds(v.cardH,0,2200,0),
 sort:e(v.sort,['selected','name','year'],'selected'),iconSize:bounds(v.iconSize,8,110,24),iconLayout:e(v.iconLayout,['row','column'],'row'),
 imageEdit:{zoom:bounds(im.zoom,1,8,1),x:bounds(im.x,-200,200,0),y:bounds(im.y,-200,200,0),cropX:bounds(im.cropX,0,95,0),cropY:bounds(im.cropY,0,95,0),cropW:bounds(im.cropW,5,100,100),cropH:bounds(im.cropH,5,100,100)}};
}
function primitive(id,type,x,y,w,h,a={}){return {id,type,name:type,x,y,w:Math.max(1,w),h:Math.max(1,h),origin:'component',ownerId:'nsp-definition',fontSize:20,fontFamily:'Tahoma',direction:'rtl',textAlign:'right',color:'#152638',background:'transparent',visible:true,...a};}
function text(id,val,x,y,w,h,o,a={}){const s=o.nspOptions;return primitive(id,'text',x,y,w,h,{fontFamily:s.fontFamily,fontSize:s.fontSize,fontWeight:s.fontWeight,color:s.color,direction:s.direction,textAlign:s.align,lineHeight:s.lineHeight,...a,text:String(val??'')});}
function records(o,p){
 let a;const settings=options(o.nspOptions),filter=settings.contextFilter.trim().toLocaleLowerCase('fa');
 if(o.hotelContextId){
  const c=N.collections(p).find(x=>x.type==='hotelContext'&&x.id===o.hotelContextId),snapshot=window.NspResumeMap.snapshot(c?.snapshot);
  const wanted=new Set(settings.contextRecordIds),assets=new Set(N.assetList().map(a=>a.id));
  a=(snapshot?.records||[]).filter(r=>!wanted.size||wanted.has(r.recordId)).map(r=>({
   id:r.recordId,hotelName:r.hotelNameFa||r.hotelName||r.hotelNameEn||'',projectName:r.projectName||'',
   province:r.provinceFa||r.provinceEn||'',country:r.countryFa||r.countryEn||r.country||r.countryCode||'',
   description:r.description||'',resumeText:r.resumeText||'',city:r.cityFa||r.cityEn||'',
   stars:Number.isInteger(r.stars)&&r.stars>=1&&r.stars<=5?String(r.stars):'',year:r.projectYear==null?'':String(r.projectYear),
   systems:[],contextSystems:Array.isArray(r.implementedSystems)?r.implementedSystems.slice():[],
   images:Object.fromEntries(roles.filter(role=>r.hotelImages?.[role]?.assetId&&assets.has(r.hotelImages[role].assetId)).map(role=>[role,{assetId:r.hotelImages[role].assetId}]))
  })).sort((x,y)=>x.id.localeCompare(y.id,'en',{numeric:true}));
 }else {const b=new Map((p?.nspHotels||[]).map(x=>[x.id,x]));a=(o.hotelIds||[]).map(i=>b.get(i)).filter(Boolean);}
 if(filter)a=a.filter(r=>[r.hotelName,r.projectName,r.city,r.year].some(v=>String(v||'').toLocaleLowerCase('fa').includes(filter)));
 if(settings.sort==='name')a.sort((x,y)=>x.hotelName.localeCompare(y.hotelName,'fa'));
 if(settings.sort==='year')a.sort((x,y)=>x.year.localeCompare(y.year,'fa'));return a;}
const unresolvedSystems=(h,p)=>{
 const available=new Set(systems(p).map(r=>r.id));return (h.systems||[]).filter(id=>!available.has(id));
};
const systemLabelKey=value=>String(value??'').normalize('NFC').trim().toLowerCase();
function contextLogoIndex(p){
 // Office supplies names, not System Logo IDs. Only a unique, explicitly
 // configured label/translation can stand in for the missing relationship.
 const byAlias=new Map();
 for(const entry of systems(p))for(const alias of new Set([entry.name,entry.nameFa,entry.nameEn].map(systemLabelKey).filter(Boolean))){
  if(!byAlias.has(alias))byAlias.set(alias,entry);
  else byAlias.set(alias,null); // Never pick the first of ambiguous entries.
 }
 const available=new Set(N.assetList().map(asset=>asset.id));
 return {byAlias,available};
}
const systemRows=(h,p,index=null)=>{
 if(h.contextSystems){
  const {byAlias,available}=index??contextLogoIndex(p);
  return h.contextSystems.map((name,i)=>{
   const match=byAlias.get(systemLabelKey(name));
   if(!match)return {id:h.id+':system:'+i,name,nameFa:'',nameEn:'',assetId:''};
   return {...match,assetId:available.has(match.assetId)?match.assetId:''};
  });
 }
 const by=new Map(systems(p).map(q=>[q.id,q]));
 return (h.systems||[]).map(id=>by.get(id)||{id,missing:true,name:'سامانهٔ تعریف‌نشده: '+id,
   nameFa:'سامانهٔ تعریف‌نشده: '+id,nameEn:'Undefined system: '+id,assetId:''});
};
const systemCaption=(row,options)=>{
 const mode=options.systemLabelLanguage==='auto'||!options.systemLabelLanguage
  ?(options.direction==='ltr'?'en':'fa'):options.systemLabelLanguage;
 const keys=mode==='generic'?['name','nameFa','nameEn']:mode==='en'?['nameEn','name','nameFa']:['nameFa','name','nameEn'];
 return keys.map(k=>String(row[k]||'').trim()).find(Boolean)||'';
};
const tools={records,systems:systemRows,systemCaption,primitive,text};
// V332 / V331-RT-002: preserve the requested font size and measure natural
// wrapping for every Hotel Names record (including final custom slot styles).
const v332TextHeightCache=new Map(),v332TextHeightLimit=1024;
const v332ClearTextHeights=()=>v332TextHeightCache.clear();
document.fonts?.addEventListener?.('loading',v332ClearTextHeights);
document.fonts?.addEventListener?.('loadingdone',v332ClearTextHeights);
document.fonts?.addEventListener?.('loadingerror',v332ClearTextHeights);
function v332TextHeight(row){
 const value=String(row.text??''),typography=V.textTypography.effective(row);
 const border=Math.max(0,Math.min(30,Number(row.borderWidth)||0));
 if(!Number.isFinite(row.w)||row.w-2*border<1)throw Error('عرض کادر متن کافی نیست.');
 const key=JSON.stringify([value,row.w,border,typography.fontFamily,typography.fontSize,typography.fontWeight,typography.fontStyle,typography.direction,typography.textAlign,typography.lineHeight]);
 const cacheable=document.fonts?.status==='loaded';
 if(cacheable&&v332TextHeightCache.has(key))return v332TextHeightCache.get(key);
 const probe=V.textTypography.measureFrame(row);
 let height;
 try{height=probe.measuredHeight(value);}
 finally{probe.dispose();}
 if(cacheable&&document.fonts?.status==='loaded'){
  if(v332TextHeightCache.size>=v332TextHeightLimit)v332TextHeightCache.delete(v332TextHeightCache.keys().next().value);
  v332TextHeightCache.set(key,height);
 }
 return height;
}
function layoutText(o,p,slotEffects={}){
 // V333: accept visual overrides only; bound text, geometry and identity are not style fields.
 const styleKeys=['opacity','rotation','flipH','flipV','transformPivot','cornerRadius','borderColor','borderWidth','shadowX','shadowY','shadowBlur','shadowStrength','fontFamily','fontSize','fontWeight','fontStyle','color','colorSource','direction','textAlign','verticalAlign','lineHeight','background'];
 slotEffects=Object.fromEntries(styleKeys.filter(key=>Object.hasOwn(slotEffects,key)&&slotEffects[key]!==undefined).map(key=>[key,slotEffects[key]]));
 const s=o.nspOptions,h=s.fontSize*s.lineHeight,draw=[],rows=[];let y=8;
 const issue=message=>{draw.nspIssue=[...new Set([draw.nspIssue,message].filter(Boolean))].join(' ');};
 for(const q of records(o,p)){
  const rating=q.stars?(s.starsFormat==='symbols'?'★'.repeat(+q.stars):'('+q.stars+(s.direction==='rtl'?' ستاره)':' stars)')):'';
  const resolved=systemRows(q,p);
  if(s.fields.includes('systems')&&resolved.some(z=>z.missing))issue('یک سیستم انتخاب‌شده در System Logos تعریف نشده است.');
  const vals={name:q.hotelName||q.projectName,city:q.city,stars:rating,year:q.year,province:q.province,country:q.country,description:q.description,resumeText:q.resumeText,systems:resolved.map(z=>systemCaption(z,s)).join(s.direction==='ltr'?', ':'، ')};
  const a=s.order.concat(fields.filter(k=>!s.order.includes(k))).filter(k=>s.fields.includes(k)&&vals[k]).map(k=>vals[k]);if(!a.length)continue;
  rows.push({id:q.id,lines:s.multiLine?a:[a.join(s.separator)]});
 }
 // Standalone editable hotel list; bound records have priority.
 if(!o.hotelContextId&&!(o.hotelIds||[]).length&&!rows.length&&s.manualText.trim()){
  const lines=s.manualText.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,120);
  for(let i=0;i<lines.length;i++)rows.push({id:'manual-'+i,lines:[lines[i]]});
 }
 if(!s.multiLine&&s.recordFlow==='inline'&&rows.length){
  const value=rows.map(row=>(s.bullet?s.bullet+' ':'')+row.lines[0]).join(s.recordSeparator);
  if(o.w<=16||o.h<=8){issue('کادر Hotel Names برای نمایش متن کافی نیست.');return draw;}
  const row=text(o.id+'-text-inline',value,8,8,o.w-16,o.h-8,o,slotEffects);
  draw.push(row);
  try{if(v332TextHeight(row)>row.h)issue('تمام متن Hotel Names در کادر جا نمی‌شود؛ ارتفاع یا عرض را افزایش دهید.');}
  catch(error){issue('اندازهٔ واقعی Hotel Names قابل تأیید نیست؛ کادر و فونت را بررسی کنید.');}
  return draw;
 }
 for(let r=0;r<rows.length;r++){
  const row=rows[r];
  for(let i=0;i<row.lines.length;i++){
   const detail=s.multiLine&&i>0,indent=detail?s.indent:0,mark=s.multiLine?detail:!i;
   if(y>=o.h||o.w<=16+indent){issue('بخشی از Hotel Names در کادر جا نمی‌شود؛ کادر را بزرگ یا متن را تنظیم کنید.');return draw;}
   const primitiveRow=text(o.id+'-text-'+row.id+'-'+i,(mark&&s.bullet?s.bullet+' ':'')+row.lines[i],8+(s.direction==='ltr'?indent:0),y,o.w-16-indent,h,o,slotEffects);
   let height;
   try{height=v332TextHeight(primitiveRow);}
   catch(error){issue('اندازهٔ واقعی Hotel Names قابل تأیید نیست؛ کادر و فونت را بررسی کنید.');return draw;}
   if(y+height>o.h+.02){
    issue('تمام متن Hotel Names در کادر جا نمی‌شود؛ ارتفاع یا عرض را افزایش دهید.');
    return draw;
   }
   draw.push({...primitiveRow,h:height});
   y+=height;
  }
  if(r<rows.length-1)y+=s.recordGap;
 }
 return draw;
}
// V331 / V330-RT-001: fit bound card text using the same typography and
// natural-height renderer as preflight. Never edit the underlying record or slot.
// Bounded cache; clear when available fonts change. Static authored text is untouched.
const v331CardFitCache=new Map(),v331CardFitLimit=1024;
const v331InvalidateCardFit=()=>v331CardFitCache.clear();
document.fonts?.addEventListener?.('loading',v331InvalidateCardFit);
document.fonts?.addEventListener?.('loadingdone',v331InvalidateCardFit);
document.fonts?.addEventListener?.('loadingerror',v331InvalidateCardFit);
function v331FitCardText(p,keepWords=false){
 const value=String(p.text??'');
 if(p.type!=='text'||!p.nspLayoutPart||!value.trim()||!V.graphicsCore.scene.shouldPaint(p))return {primitive:p,ok:true};
 const typography=V.textTypography.effective(p),border=Math.max(0,Math.min(30,Number(p.borderWidth)||0));
 const h=Number(p.h)-2*border,w=Number(p.w)-2*border;
 // Renderer clamps size at 6px. Leave a local layout rounding margin and keep
 // the requested line-height; actual wrapping is measured, never estimated by length.
 const upper=Math.max(6,Math.floor(Math.min(typography.fontSize,(h-.5)/typography.lineHeight)*4)/4);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1)return {primitive:{...p,fontSize:6},ok:false};
 const key=JSON.stringify([value,keepWords,p.w,p.h,border,typography.fontFamily,typography.fontWeight,typography.fontStyle,typography.direction,typography.textAlign,typography.lineHeight,upper]);
 const cacheable=document.fonts?.status==='loaded';
 const cached=cacheable?v331CardFitCache.get(key):null;
 if(cached)return {primitive:{...p,fontSize:cached.size},ok:cached.ok};
 const words=keepWords?[...new Set(value.match(/[^\s]+/gu)||[])]:[];
 function fits(size){
  // The print preflight reads integer client sizes. Preserve a small
  // local rounding allowance for the opt-in word-preserving title.
  const probe=V.textTypography.measureFrame({...p,fontSize:size,...(keepWords?{h:Math.max(1,p.h-2)}:{})});
  try{return probe.fits(value,0,keepWords)&&words.every(word=>probe.fitsSingleLine(word));}
  finally{probe.dispose();}
 }
 let size=upper,ok=false;
 try{
  if(fits(upper))ok=true;
  else if(upper>6&&fits(6)){
   // Search in quarter-pixel increments. A measured successful lower bound is
   // retained even if the number of iterations is exhausted.
   let lo=24,hi=Math.round(upper*4);
   for(let i=0;i<11&&hi-lo>1;i++){
    const mid=Math.floor((lo+hi)/2);
    if(fits(mid/4))lo=mid;else hi=mid;
   }
   size=lo/4;ok=true;
  }else size=6;
 }catch(error){
  // Keep the complete text and let the unchanged print preflight detect overflow.
  // Do not cache an unavailable measurement as a successful fit.
  return {primitive:{...p,fontSize:size},ok:false};
 }
 if(cacheable&&document.fonts?.status==='loaded'){
  if(v331CardFitCache.size>=v331CardFitLimit)v331CardFitCache.delete(v331CardFitCache.keys().next().value);
  v331CardFitCache.set(key,{size,ok});
 }
 return {primitive:{...p,fontSize:size},ok};
}
// Shared projections for rendering and print preflight, never written back to the instance.
function renderScene(o,scope){
 if(!scope)return {draw:[],issue:''};
 const live=N.definitionEditor?.liveInstance?.(o)||{instance:o,issue:''};
 o=live.instance;
 const n={...o,nspOptions:options(o.nspOptions)};
 const logoIndex=n.hotelContextId&&n.nspOptions.fields.includes('systems')&&n.nspOptions.systemMode!=='none'?contextLogoIndex(scope):null;
 const renderTools=logoIndex?{...tools,systems:(hotel,portfolio)=>systemRows(hotel,portfolio,logoIndex)}:tools;
 // V333: card builders accept renderer tools, Hotel Names accepts slot style overrides.
 // Keep the signatures separate: tools.text must never replace bound content.
 const a=n.nspBase==='hotelText'
  ?(n.nspUseLayout===false&&N.applySlots?[]:layoutText(n,scope))
  :(n.nspBase==='hotelView'?N.layoutView:N.layoutGrid)?.(n,scope,renderTools)||[];
 const projected=N.applySlots?.(n,a,scope,renderTools)||a;
 const fitIssues=[];
 const draw=n.nspBase==='hotelView'||n.nspBase==='hotelGrid'?projected.map(p=>{
  // Keep actual Hotel View system caption words atomic; leave heading, icons, Grid, and user styling alone.
  const keepWords=(n.nspOptions.cardKeepWords&&p.nspLayoutPart==='name')||(n.nspBase==='hotelView'&&p.nspSystemCaption===true);
  const fit=v331FitCardText(keepWords?{...p,nspKeepWords:true}:p,keepWords);
  if(!fit.ok)fitIssues.push('متن یکی از فیلدهای کارت هتل در کادر نهایی با حداقل اندازهٔ فونت جا نمی‌شود یا قابل اندازه‌گیری نیست؛ کادر را بزرگ کنید.');
  return fit.primitive;
 }):projected;
 return {draw,issue:[...new Set([live.issue,n.nspBase==='hotelText'&&n.nspUseLayout===false?null:a.nspIssue,projected.nspIssue,...fitIssues].filter(Boolean))].join(' ')};
}
function content(o,opts){
 const p=Object.hasOwn(opts,'nspScope')?opts.nspScope:N.scopeFor(o);if(!p)return '';
 const {draw,issue}=renderScene(o,p);
 const token=V.graphicsCore.scene.key(o),selected=opts.editor&&(opts.selectedId===token||opts.selectedIds?.has?.(token));
 // Empty controls stay selectable in the designer; no sample hotel data is printed.
 const empty=!records({...o,nspOptions:options(o.nspOptions)},p).length&&(o.hotelContextId||(o.hotelIds||[]).length||!options(o.nspOptions).manualText.trim());
 const placeholder=opts.editor&&empty?'<div data-nsp-hotel-text-placeholder="1" aria-hidden="true" style="position:absolute;inset:5px;border:1px dashed #9aaeb4;display:grid;place-content:center;color:#647683;font:14px Calibri,sans-serif">'+esc({hotelText:'Hotel Names',hotelView:'Hotel View',hotelGrid:'Hotel Grid'}[o.nspBase]||o.name)+' · '+(o.hotelContextId?'No Data':'Not Connected')+'</div>':'';
 const warning=issue&&opts.editor?'<div class="nsp-layout-warning no-print" data-pb-hotel-warning="'+esc(issue)+'" style="position:absolute;inset:auto 0 0;background:#fff0da;color:#753900;font:12px Tahoma;z-index:10;padding:3px;text-align:start">'+esc(issue)+'</div>':'';
 return '<div class="nsp-component-content" aria-label="'+esc(o.name)+'"'+(issue?' data-nsp-layout-issue="'+esc(issue)+'"':'')+' style="position:absolute;inset:0;overflow:hidden;pointer-events:none">'+V.renderObjects(draw,{...opts,nspScope:p,editor:false,editableOrigin:null,selectedId:null,selectedIds:new Set(),showHandles:false})+placeholder+warning+'</div>';
}
function slot(id,k,type,x,y,w,h,t=''){return primitive(id,type,x,y,w,h,{name:k,nspField:k,text:t});}
function builtin(id,name,nspBase,width,height,objects){const d={id,name,nspBase,width,height,objects,nspVersion:1,nspStatus:'published'};builtins.push(d);return d;}
builtin('nsp-hotel-text','Hotel Names','hotelText',350,118,[slot('nsp-slot-hotel-text','hotelText','text',8,8,334,102,'Hotel Names')]);
const effectiveDefinitions=(stored=state.customComponents||[])=>{
 const map=new Map(builtins.map(d=>[d.id,d]));
 for(const d of stored)if(d.nspBase)map.set(d.id,d);
 return [...map.values()];
};
const definitions=()=>effectiveDefinitions().filter(d=>d.nspStatus==='published');
function createInstance(d){if(!d||d.nspStatus!=='published'||!kinds.includes(d.nspBase))return null;return {name:d.name,w:d.nspBase==='hotelGrid'?900:d.width,h:d.nspBase==='hotelGrid'?480:d.height,background:'transparent',nspBase:d.nspBase,nspDefinitionId:d.id,nspVersion:d.nspVersion,nspDesignSize:{w:d.width,h:d.height},nspSlots:N.copy(d.objects),nspUseLayout:builtins.includes(d),nspOptions:options(d.nspBase==='hotelText'?{fontSize:16,lineHeight:1.35,recordGap:4,fields:['name','city','stars']}:{}),hotelIds:[]};}
function insert(d,drop){const o=createInstance(d);return o&&N.pfc()?V.editor.nspInsert(o,drop):false;}
function validateInstances(s){
 for(const p of s.portfolios||[]){const ids=new Set((p.nspHotels||[]).map(x=>x.id));for(const o of N.pageObjects(p)){
  const contextId=o.hotelContextId||o.mapOptions?.hotelContext;
  if(contextId&&!N.collections(p).some(c=>c.type==='hotelContext'&&c.id===contextId))throw Error('مرجع Hotel Context در همین پورتفولیو وجود ندارد.');
  if(o.type!=='nspComponent')continue;
  if(o.hotelContextId!=null&&o.hotelContextId!==''&&!idOk(o.hotelContextId))throw Error('شناسهٔ Hotel Context معتبر نیست.');
  if(!kinds.includes(o.nspBase)||!idOk(o.nspDefinitionId)||!Number.isInteger(o.nspVersion)||o.nspVersion<1||!Array.isArray(o.nspSlots)||o.nspSlots.length>200||
   !o.nspDesignSize||!Number.isFinite(o.nspDesignSize.w)||o.nspDesignSize.w<1||!Number.isFinite(o.nspDesignSize.h)||o.nspDesignSize.h<1||
   !Array.isArray(o.hotelIds)||o.hotelIds.length>(o.nspBase==='hotelView'?1:100)||o.hotelIds.some(id=>!ids.has(id)))throw Error('نمونهٔ هتل معتبر نیست.');
   o.nspOptions=options(o.nspOptions||{});if(N.validateSlots)o.nspSlots=N.validateSlots(o.nspSlots,o.nspBase);
   if(o.nspSlotOverrides!==undefined){
    const next=N.definitionEditor.cleanOverrides(o.nspSlotOverrides,o.nspSlots,o.nspUseLayout);
    if(next.length)o.nspSlotOverrides=next;else delete o.nspSlotOverrides;
   }
 }}
}
function panel(o,off){
 const p=N.scopeFor(o),v=options(o.nspOptions);if(!p)return '';
 const f=make('fieldset',{class:'nsp-property','data-nsp-hotel-props':'',...(off?{disabled:''}:{})},[make('legend',{text:o.name+' · v'+o.nspVersion})]);
 // Use the explicit field caption, not the enclosing label's option text, for names.
 const pick=(t,k,a,x=v[k])=>field(f,t,selector(a,x,null,{'data-nsp-hprop':k,'aria-label':t,'data-pb-hotel-caption':t}));
 const inp=(t,k,x=v[k],type='number')=>field(f,t,input(x,null,{type,'data-nsp-hprop':k,step:'any'}));
 const check=(t,k,on,attr='data-nsp-hprop')=>field(f,t,make('input',{type:'checkbox',[attr]:k,...(on?{checked:''}:{})}));
 field(f,'Hotel Context',selector([['','— دادهٔ محلی / بدون اتصال —'],...N.collections(p).filter(c=>c.type==='hotelContext').map(c=>[c.id,c.name])],o.hotelContextId||'',null,{'data-nsp-hprop':'hotelContextId','aria-label':'Hotel Context','data-pb-hotel-caption':'Hotel Context'}));
 inp('فیلتر نام، شهر یا سال','contextFilter',v.contextFilter,'text');
 pick('مرتب‌سازی','sort',[['selected','ترتیب پایدار'],['name','نام'],['year','سال']]);
 if(supportsHotelPagination(o.nspBase)){check('صفحه‌بندی خودکار','paginate',v.paginate);f.append(btn('تولید / بازآرایی صفحات',()=>{void N.generateHotelPages?.(p,V.editor.currentPage()?.pageId,o.id);},{'data-nsp-generate-pages':o.id}),btn('مستقل‌سازی صفحات ادامه',()=>{void N.detachHotelPages?.(p,V.editor.currentPage()?.pageId,o.id);},{'data-nsp-detach-pages':o.id}));}
 if(o.nspBase==='hotelText'&&!o.hotelContextId){
  const editor=make('textarea',{rows:'6',placeholder:'هر هتل یک سطر','data-nsp-hprop':'manualText'});
  // Serialize textarea content through the DOM before returning fieldset.outerHTML.
  editor.defaultValue=v.manualText;
  field(f,'فهرست متنی هتل‌ها (هر هتل یک سطر)',editor);
  f.append(make('p',{class:'muted',text:'اینجا هتل‌ها را تایپ یا از فهرست کپی کنید. نمونه زرد فقط راهنماست و با انتخاب کنترل پنهان می‌شود. در صورت اتصال به رکوردهای هتل، رکوردها به‌جای این متن نمایش داده می‌شوند.'}));
 }
 if(!o.hotelContextId){
 pick('افزودن هتل','hotelSelect',[['','— انتخاب —'],...(p.nspHotels||[]).filter(h=>!o.hotelIds.includes(h.id)).map(h=>[h.id,h.hotelName||h.projectName||h.id])],'');
 for(const id of o.hotelIds){const h=p.nspHotels.find(x=>x.id===id);f.append(make('div',{},[make('span',{text:h?.hotelName||id}),...['up','down','remove'].map((n,i)=>btn(['↑','↓','×'][i],null,{'data-nsp-hotel-seq':n,'data-nsp-hotel-id':id}))]));}
 }
 if(o.nspBase==='hotelText')pick('ترکیب','preset',[['','سفارشی'],['name','نام'],['name,stars','نام و ستاره'],['name,city','نام و شهر'],['name,city,stars','نام، شهر و ستاره'],['name,year','نام و سال'],['name,city,year','نام، شهر و سال'],[fields.join(','),'همه']],'');
 fields.forEach(k=>check(fieldNames[k],k,v.fields.includes(k),'data-nsp-hfield'));
 inp('ترتیب name,city,stars,year,systems','order',v.order.join(','),'text');
 const fontChoices=fonts.includes(v.fontFamily)?fonts:[...fonts,v.fontFamily];
 const fontControl=pick('فونت','fontFamily',fontChoices.map(x=>[x,x]));
 fontControl.insertAdjacentHTML('afterend',window.NspFontPicker.button(off));
 inp('اندازه','fontSize');pick('ضخامت','fontWeight',[['normal','معمولی'],['bold','ضخیم']]);inp('رنگ','color',undefined,'color');
 pick('چینش','align',[['right','راست'],['center','وسط'],['left','چپ'],['justify','دوطرفه']]);pick('جهت متن','direction',[['rtl','RTL'],['ltr','LTR']]);pick('زبان نام سامانه','systemLabelLanguage',[['auto','طبق جهت متن'],['fa','فارسی'],['en','English'],['generic','نام عمومی']]);inp('فاصلهٔ خطوط','lineHeight');
 if(o.nspBase==='hotelText'){pick('Bullet','bullet',[['','بدون'],['•','•'],['–','–'],['◦','◦'],['★','★']]);inp('تورفتگی جزئیات','indent');inp('جداکننده','separator',v.separator,'text');pick('نمایش ستاره','starsFormat',[['parentheses','تعداد در پرانتز'],['symbols','نماد ستاره']]);check('چندخطی','multiLine',v.multiLine);if(!v.multiLine){pick('جریان رکوردها','recordFlow',[['newline','هر هتل خط جدید'],['inline','پشت سر هم']]);if(v.recordFlow==='inline')inp('جداکننده رکورد','recordSeparator',v.recordSeparator,'text');}inp('فاصله رکوردها','recordGap');}
 else{check('نمایش عکس','showImage',v.showImage);pick('نقش تصویر','imageRole',roles.map(k=>[k,k]));pick('سیستم‌ها','systemMode',[['none','None'],['text','Text'],['icon','Icon'],['both','Icon + Text']]);
  pick('متن مکان','cardLocation',[['city','فقط شهر'],['city-country','شهر و کشور']]);check('فاصله بین ستاره‌ها','cardSpacedStars',v.cardSpacedStars);
  check('جلوگیری از شکستن نام هتل وسط کلمه','cardKeepWords',v.cardKeepWords);
  if(o.nspBase==='hotelView')check('عنوان خودکار سیستم‌ها','cardSystemsHeading',v.cardSystemsHeading);
  if(o.nspBase==='hotelGrid')inp('گردی گوشهٔ کارت (px)','cardRadius');
  inp('اندازه آیکون','iconSize');pick('چیدمان آیکون','iconLayout',[['row','ردیف'],['column','ستون']]);inp('فاصله','spacing');inp('رنگ کادر','borderColor',undefined,'color');inp('ضخامت کادر','borderWidth');
  for(const [k,t] of [['zoom','بزرگنمایی'],['x','جابجایی X'],['y','جابجایی Y'],['cropX','Crop X'],['cropY','Crop Y'],['cropW','Crop Width'],['cropH','Crop Height']])inp(t,'imageEdit.'+k,v.imageEdit[k]);
  if(o.nspBase==='hotelGrid'){for(const [k,t] of [['cols','ستون'],['count','سقف رکورد'],['gap','فاصله کارت'],['cardW','عرض کارت (۰ خودکار)'],['cardH','ارتفاع کارت (۰ خودکار)']])inp(t,k);
   pick('ترتیب ستون','layoutDirection',[['ltr','LTR'],['rtl','RTL']]);f.append(make('p',{text:'ردیف سرریز رسم نمی‌شود؛ داده‌ها محفوظ می‌مانند.'}));}
 }
 if(N.definitionEditor?.instanceTools)f.append(N.definitionEditor.instanceTools(o));
 return f.outerHTML;
}
document.addEventListener('change',ev=>{
 const el=ev.target,k=el.dataset.nspHprop,f=el.dataset.nspHfield;if(!k&&!f)return;
 const o=V.editor.nspSelected();if(o?.type!=='nspComponent')return;const s=options(o.nspOptions);
 if(k==='source')return;
 if(k==='hotelContextId'){V.editor.nspPatch({hotelContextId:el.value});return;}
 if(k==='hotelSelect'){if(el.value)V.editor.nspPatch({hotelIds:o.nspBase==='hotelView'?[el.value]:[...o.hotelIds,el.value]});return;}
 if(f)s.fields=el.checked?[...s.fields,f]:s.fields.filter(x=>x!==f);
 else if(k==='preset'){if(!el.value)return;s.fields=el.value.split(',');}
 else if(k==='order')s.order=s.elementOrder=el.value.split(',').map(x=>x.trim());
 else if(k.startsWith('imageEdit.'))s.imageEdit[k.slice(10)]=el.value;
 else s[k]=el.type==='checkbox'?el.checked:el.value;
 V.editor.nspPatch({nspOptions:s});
});
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-nsp-hotel-seq]');if(!b)return;const o=V.editor.nspSelected(),a=o?.hotelIds?.slice(),i=a?.indexOf(b.dataset.nspHotelId);if(i==null||i<0)return;const k=b.dataset.nspHotelSeq,j=i+(k==='up'?-1:1);
 if(k==='remove')a.splice(i,1);else if(j>=0&&j<a.length)[a[i],a[j]]=[a[j],a[i]];V.editor.nspPatch({hotelIds:a});});
Object.assign(N,{kinds,fields,roles,fonts,supportsHotelPagination,toolDefinitions:definitions,cleanOptions:options,validateHotels,validateInstances,addHotel,editHotel,removeHotel,mountTray,mountSection,builtin,slot,insert,createInstance,effectiveDefinitions,renderScene,renderContent:content,propPanel:panel,layoutText,layoutTools:tools,records,systems:systemRows,unresolvedSystems});
})();
