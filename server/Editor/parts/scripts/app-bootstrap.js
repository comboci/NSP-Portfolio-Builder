
window.V13=window.V13||{};
const research=JSON.parse(document.getElementById('seed').textContent);
const KEY='workspace';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||('id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
// Release policy: increment the app release for every delivered revision; preserve the existing file identity, storage key and schema unless a migration is intentional.
Object.assign(window.V13,{appVersion:Number(document.querySelector('meta[name="application-version"]').content),schemaVersion:2,storageKey:KEY,dirty:false,saveError:'',startupNotice:'',saveBlocked:false,lastSavedAt:null});
// Show the canonical release version instead of retaining a hard-coded header label.
document.getElementById('nsp-app-version').textContent='Version '+window.V13.appVersion;
function v13Copy(value){return JSON.parse(JSON.stringify(value))}
function v13Record(value,label){if(!value||typeof value!=='object'||Array.isArray(value))throw Error(label+' ساختار معتبر ندارد.');return value}
function v13Id(value,label){if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(value))throw Error(label+' شناسه معتبر ندارد.');return value}
function v13Text(value,fallback,label){if(value==null)return fallback;if(typeof value!=='string')throw Error(label+' باید متن باشد.');return value}
function v13Bool(value,fallback,label){if(value==null)return fallback;if(typeof value!=='boolean')throw Error(label+' باید درست/نادرست باشد.');return value}
function v13Unique(items,label){const seen=new Set();for(const x of items){v13Record(x,label);v13Id(x.id,label);if(seen.has(x.id))throw Error('شناسه تکراری در '+label);seen.add(x.id)}}
function v13Finite(value,fallback,label,positive=false){if(value==null)return fallback;if(typeof value!=='number'||!Number.isFinite(value)||(positive&&value<=0))throw Error(label+' عدد معتبر ندارد.');return value}
function v13Objects(value,label,allowOnce=false){if(value==null)return [];if(!Array.isArray(value))throw Error(label+' باید فهرست باشد.');v13Unique(value,label);return value.map(o=>{o.type=v13Text(o.type,'text',label);o.x=v13Finite(o.x,0,label);o.y=v13Finite(o.y,0,label);o.w=v13Finite(o.w,100,label,true);o.h=v13Finite(o.h,30,label,true);o.fontSize=v13Finite(o.fontSize,20,label,true);o.name=v13Text(o.name,'عنصر',label);o.text=v13Text(o.text,'',label);o.color=v13Text(o.color,'#152638',label);if(o.colorSource!=null&&!['template','custom'].includes(o.colorSource))throw Error(label+' منبع رنگ معتبر ندارد.');o.background=v13Text(o.background,'transparent',label);o.visible=v13Bool(o.visible,true,label);o.locked=v13Bool(o.locked,false,label);v20VisualFields(o,label,false);
if(o.once!=null&&(typeof o.once!=='boolean'||(o.once&&(!allowOnce||!['text','image'].includes(o.type)))))throw Error(label+'؛ Once فقط برای متن و تصویر داخل صفحه مجاز است.');
if(o.type==='pageNumber')o.showOnFirstPage=v13Bool(o.showOnFirstPage,false,label+'؛ نمایش شماره در صفحه اول');
else if(o.showOnFirstPage!=null)throw Error(label+'؛ گزینهٔ نمایش شماره فقط برای شماره صفحه است.');
if(o.type==='nspComponent'&&o.geHotelLink!==undefined&&!['live','pinned'].includes(o.geHotelLink))throw Error('حالت پیوند هتل معتبر نیست.');
if(o.type==='custom'&&o.geCommonPin!==undefined)vGeCommonPin(o.geCommonPin,o.componentId);
return o})}
// The generated portfolio-number render token is never a page object.
function v363DerivedNumberToken(value){
 if(typeof value!=='string')return false;
 try{const t=JSON.parse(value);return Array.isArray(t)&&t.length===3&&t[0]==='portfolioNumber'&&typeof t[1]==='string'&&!!t[1]&&typeof t[2]==='string'&&t[2].startsWith('shared-page-number-');}catch{return false;}
}
function v20SceneToken(value,label) {
 if(typeof value!=='string')throw Error(label+' شناسهٔ ترکیبی معتبر ندارد.');
 let parts;try{parts=JSON.parse(value);}catch(e){throw Error(label+' شناسهٔ ترکیبی معتبر ندارد.');}
 if(!Array.isArray(parts)||parts.length!==3||!['page'].includes(parts[0]))throw Error(label+' مبدأ معتبر ندارد.');
 v13Id(parts[1],label);v13Id(parts[2],label);return value;
}
function v20SceneOrder(value,label) {
 if(!Array.isArray(value))throw Error(label+' باید فهرست باشد.');
 const seen=new Set();return value.map(token=>{v20SceneToken(token,label);if(seen.has(token))throw Error(label+' شناسهٔ تکراری دارد.');seen.add(token);return token;});
}
function v20Layers(value,label,snapshot) {
 if(!Array.isArray(value))throw Error(label+' باید فهرست باشد.');
 const seen=new Set();return value.map(layer=>{
  v13Record(layer,label);v13Id(layer.id,label);
  layer.name=v13Text(layer.name,'لایه',label);layer.visible=v13Bool(layer.visible,true,label);
  let token=layer.id;
  if(snapshot){token=JSON.stringify([layer.origin,layer.ownerId,layer.id]);v20SceneToken(token,label);layer.key=token;}
  if(seen.has(token))throw Error(label+' شناسهٔ تکراری دارد.');seen.add(token);return layer;
 });
}
function vGe06LayoutLimits(value){
 const raw=v13Record(value,'قیود Auto Layout'),out={};
 for(const [name,v] of Object.entries(raw)){
  if(!['minW','maxW','minH','maxH'].includes(name)||typeof v!=='number'||!Number.isFinite(v)||v<1||v>100000)
   throw Error('مقدار قید Auto Layout معتبر نیست.');
  out[name]=v;
 }
 if((out.minW||1)>(out.maxW||100000)||(out.minH||1)>(out.maxH||100000))
  throw Error('حداقل نمی‌تواند از حداکثر بزرگ‌تر باشد.');
 return out;
}
function vGe06LayoutConfig(value){
 const v=v13Record(value,'Auto Layout'),p=v13Record(v.padding,'حاشیهٔ Auto Layout');
 if(Object.keys(v).some(k=>!['mode','padding','gap','rowGap','columnGap','columns','align','justify','reactive','includeRegions','fitTextHeight'].includes(k))||
    Object.keys(p).some(k=>!['top','right','bottom','left'].includes(k))||
    (['reactive','includeRegions','fitTextHeight'].some(k=>v[k]!==undefined&&typeof v[k]!=='boolean'))||
    !['row','column','grid'].includes(v.mode)||!['start','center','end','stretch'].includes(v.align)||
    !['start','center','end'].includes(v.justify)||!Number.isInteger(v.columns)||v.columns<1||v.columns>40||
    ![p.top,p.right,p.bottom,p.left,v.gap,v.rowGap,v.columnGap].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=100000))
  throw Error('تنظیم Auto Layout معتبر نیست.');
 return {mode:v.mode,padding:{top:p.top,right:p.right,bottom:p.bottom,left:p.left},gap:v.gap,rowGap:v.rowGap,
  columnGap:v.columnGap,columns:v.columns,align:v.align,justify:v.justify,...(v.reactive===true?{reactive:true}:{}),...(v.includeRegions===true?{includeRegions:true}:{}),
   ...(v.fitTextHeight===true?{fitTextHeight:true}:{})};
}
function vGe07TextSettings(value){
 const raw=v13Record(value,'استایل پاراگراف'),out={};
 const limits={wordSpacing:[-2,30],latinTracking:[-2,12],baselineStep:[0,100]};
 for(const [key,v] of Object.entries(raw)){
  if(!Object.hasOwn(limits,key)||typeof v!=='number'||!Number.isFinite(v)||v<limits[key][0]||v>limits[key][1])
   throw Error('فاصله یا گام استایل متن معتبر نیست.');
  if(v)out[key]=v;
 }
 return out;
}
function vGe07RenderedText(o,text,runs=o.geTextRuns||[]){
 const tracking=o.geTypography?.latinTracking||0,rich=window.V13.graphicsCore?.richText;
 if(!rich||!runs.length&&!tracking||o.sourceTextLayout||text.length>rich.MAX_TEXT)return esc(text);
 const groups=[];
 for(const part of rich.parts(text,runs,tracking)){
  const last=groups.at(-1),safe=esc(part.text);
  const str=part.tracking?'<span style="letter-spacing:'+part.tracking+'px">'+safe+'</span>':safe;
  if(last?.style===part.style)last.parts.push(str);
  else groups.push({style:part.style,parts:[str]});
 }
 return groups.map(g=>{
  const st=g.style,style=[];
  if(st.bold!==undefined)style.push('font-weight:'+(st.bold?'700':'400'));
  if(st.italic!==undefined)style.push('font-style:'+(st.italic?'italic':'normal'));
  if(st.color)style.push('color:'+st.color);
  const body=g.parts.join(''),attributes=style.length?' style="'+style.join(';')+'"':'';
  if(st.dir)return '<bdi dir="'+st.dir+'" class="ge07-rich-run"'+attributes+'>'+body+'</bdi>';
  return style.length?'<span class="ge07-rich-run"'+attributes+'>'+body+'</span>':body;
 }).join('');
}
// V334-TILE-01: normalization and dependency collection share the same Tile contract.
// The caller passes parsed JSON; validation never rewrites the stored tilesJson string.
function vGeValidateTileData(d,label){
 v13Record(d,label);
 if(!Number.isInteger(d.rows)||d.rows<1||d.rows>12||!Number.isInteger(d.cols)||d.cols<1||d.cols>12||!Array.isArray(d.cells)||d.cells.length>144)throw Error('Invalid tile grid');
 v13Finite(d.gap,0,label);
 if(d.count!=null&&(!Number.isInteger(d.count)||d.count<1||d.count>d.rows*d.cols))throw Error('Invalid Tile Count');
 if(d.stash!=null){
  v13Record(d.stash,label);
  for(const key of Object.keys(d.stash))if(!/^(?:[0-9]|1[01]):(?:[0-9]|1[01])$/.test(key))throw Error('Invalid hidden tile coordinate');
 }
 for(const c of d.cells.concat(Object.values(d.stash||{}))){
  if(c==null||c==='')continue;
  if(typeof c==='string'){v13Id(c,label);continue;}
  v13Record(c,label);
  if(c.assetId)v13Id(c.assetId,label);
  if(c.tilesJson)throw Error('Nested tile metadata is not allowed');
  v20VisualFields(c,label,true);
 }
 return d;
}
const v20PageNumberShapes=Object.freeze({
 plain:'Plain',circle:'Circle',rounded:'Rounded',corner:'Corner Tab',
 capsule:'Capsule',outline:'Outline',underline:'Underline','resume-tab':'Resume Footer'
});
function v20PageNumberFillShape(shape){
 return Object.hasOwn(v20PageNumberShapes,shape)&&!['plain','outline','underline'].includes(shape);
}
function v20VisualFields(object,label,sparse) {
 if(['pageNumberDigits','pageNumberShape','pageNumberPosition','pageNumberMargin','pageNumberShapeColor'].some(k=>object[k]!==undefined)){
  if(object.type!=='pageNumber')throw Error(label+'؛ تنظیمات شماره صفحه نامعتبر است.');
  const choices={pageNumberDigits:['en','fa'],pageNumberShape:Object.keys(v20PageNumberShapes),pageNumberPosition:['free','top-left','top-center','top-right','bottom-left','bottom-center','bottom-right']};
  for(const [k,values] of Object.entries(choices))if(object[k]!==undefined&&!values.includes(object[k]))throw Error(label+'؛ تنظیم شماره صفحه معتبر نیست.');
  if(object.pageNumberMargin!==undefined&&(!Number.isFinite(object.pageNumberMargin)||object.pageNumberMargin<0||object.pageNumberMargin>300))throw Error(label+'؛ فاصله شماره صفحه معتبر نیست.');
  if(object.pageNumberShapeColor!==undefined&&!/^#[0-9a-f]{6}$/i.test(object.pageNumberShapeColor))throw Error(label+'؛ رنگ شکل شماره صفحه معتبر نیست.');
 }
 if(object.svgData!==undefined){if(object.type!=='vectorPath')throw Error('SVG فقط برای Vector Path مجاز است.');object.svgData=window.NspSvgImport.clean(object.svgData);}
 if(object.type==='ourWebsite')object.websiteOptions=window.NspWebsite.clean(object.websiteOptions);
 if(['iranResume','worldResume'].includes(object.type))object.mapOptions=window.NspResumeMap.clean(object.mapOptions);
 if(['geTypography','geTextRuns','geFlowRuns'].some(k=>object[k]!==undefined)){
  if(object.type!=='text'||object.sourceTextLayout)throw Error(label+'؛ استایل غنی فقط برای کادر متن پایه است.');
  if(object.geTypography!==undefined)object.geTypography=vGe07TextSettings(object.geTypography);
  const rich=window.V13.graphicsCore?.richText;
  if(object.geTextRuns!==undefined){
   if(!rich)throw Error(label+'؛ ماژول استایل متن در دسترس نیست.');
   object.geTextRuns=rich.normalizeRuns(String(object.text??''),object.geTextRuns);
  }
  if(object.geFlowRuns!==undefined){
   if(!rich||typeof object.flowFullText!=='string')throw Error(label+'؛ استایل کامل متن بدون جریان معتبر نیست.');
   object.geFlowRuns=rich.normalizeRuns(object.flowFullText,object.geFlowRuns);
  }
 }
 if(object.geAutoLayout!==undefined){
  if(object.type!=='block')throw Error(label+' Auto Layout فقط برای Region است.');
  object.geAutoLayout=vGe06LayoutConfig(object.geAutoLayout);
 }
 if(object.geLayoutLimits!==undefined){
  if(object.type==='block')throw Error(label+' محدودیت عضو برای Region مجاز نیست.');
  object.geLayoutLimits=vGe06LayoutLimits(object.geLayoutLimits);
 }
 if(object.gePaint!==undefined){
  if(!['shape','circle','line','text','vectorPath'].includes(object.type)||object.sourceTextLayout)
   throw Error(label+'؛ نوع Gradient پشتیبانی نمی‌شود.');
  object.gePaint=window.NSPIllustrator.graphicGradient(object.gePaint,
    object.type==='line'?['stroke']:object.type==='vectorPath'?['fill','stroke']:['fill']);
 }
 window.NSPIllustrator.validate(object);
 if(object.styleId!=null&&object.styleId!=='')v13Id(object.styleId,label+'؛ شناسه استایل');
 else if(object.styleId!=null&&typeof object.styleId!=='string')throw Error(label+'؛ استایل نامعتبر است.');
 for(const k of ['assetId','imageEdit','tilesJson'])if(object[k]!=null&&typeof object[k]!=='string')throw Error(label+' '+k+' must be text');
 if(object.assetId)v13Id(object.assetId,label);
 for(const k of ['imageEdit','tilesJson'])if(object[k]){let d;try{d=JSON.parse(object[k]);}catch{throw Error(label+' invalid '+k);}v13Record(d,label);
 if(k==='imageEdit'){for(const n of ['zoom','x','y','brightness','contrast','saturation','grayscale','sepia','blur','sharpen','radius','cropX','cropY','cropW','cropH','hueRotate'])if(d[n]!=null)v13Finite(d[n],0,label);
  if(d.hueRotate!=null&&(d.hueRotate< -180||d.hueRotate>180))throw Error('چرخش فام معتبر نیست.');
  if(d.gradient!==undefined){
   const g=window.V13.graphicsCore?.imageTreatment;
   if(!g)throw Error('ماژول Gradient در دسترس نیست.');
   const checked=g.normalizeGradient(d.gradient);
   if(checked)d.gradient=checked;else delete d.gradient;
   object.imageEdit=JSON.stringify(d);
  }if(d.shape!=null&&!['rectangle','circle','ellipse','diamond','hexagon','custom'].includes(d.shape))throw Error('Invalid frame shape');
  if(d.maskPoints!=null&&(!Array.isArray(d.maskPoints)||d.maskPoints.length<3||d.maskPoints.length>24||d.maskPoints.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>100))))throw Error('Invalid image mask vertices');}
 if(k==='tilesJson')vGeValidateTileData(d,label);}

 const enums={verticalAlign:['top','middle','bottom'],objectFit:['contain','cover','fill','none'],strokeStyle:['solid','dashed','dotted'],layerOrigin:['page'],groupOrigin:['page']};
 for(const key of Object.keys(enums))if(object[key]!=null&&!enums[key].includes(object[key]))throw Error(label+' مقدار '+key+' معتبر ندارد.');
 if(object.rotation!=null){object.rotation=v13Finite(object.rotation,0,label);if(Math.abs(object.rotation)>360)throw Error(label+' زاویهٔ چرخش معتبر ندارد.');}
 for(const name of ['flipH','flipV','aspectRatioLocked'])if(object[name]!=null)object[name]=v13Bool(object[name],false,label);
 if(object.transformPivot!=null&&!['center','top-left','top-center','top-right','middle-left','middle-right','bottom-left','bottom-center','bottom-right'].includes(object.transformPivot))throw Error(label+' مبدأ تبدیل معتبر ندارد.');
 for(const key of ['layerId','layerOwnerId','groupId','groupOwnerId']){
  if(object[key]!=null&&object[key]!=='')v13Id(object[key],label);
  else if(object[key]!=null&&typeof object[key]!=='string')throw Error(label+' شناسه معتبر ندارد.');
 }
 if(object.strokeColor!=null)object.strokeColor=v13Text(object.strokeColor,'#000000',label);
 if(object.strokeWidth!=null)object.strokeWidth=v13Finite(object.strokeWidth,1,label,true);
 if(!sparse&&object.type==='line'){
  if(object.strokeColor==null)object.strokeColor=object.background&&object.background!=='transparent'?object.background:'#000000';
  if(object.strokeWidth==null)object.strokeWidth=Math.max(1,Math.min(50,Number(object.h)||1));
  if(object.strokeStyle==null)object.strokeStyle='solid';
 }
 return object;
}
function v20SceneRecord(record,label) {
 for(const [styleKey,objectsKey] of [['pageStyleOverrides','visualObjects'],['style','objects']])if(record[styleKey]&&Array.isArray(record[objectsKey]))record[styleKey]=window.NSPIllustrator.pageStyle(record,record[styleKey]);
 if(record.snapshot?.style)record.snapshot.style=window.NSPIllustrator.pageStyle(record,record.snapshot.style);
 for(const style of [record.pageStyleOverrides,record.style,record.snapshot?.style])if(style?.coordinateSpace!=null)window.NSPIllustrator.coordinateSpace(style.coordinateSpace);
 if(record.layers!=null)record.layers=v20Layers(record.layers,label+'؛ لایه‌ها',false);
 for(const field of ['layerOrder','objectOrder'])if(record[field]!=null){
  // Old editor operations could persist a derived render token. Discard only
  // that transient token; malformed real page tokens still fail validation.
  if(field==='objectOrder'&&Array.isArray(record[field]))record[field]=record[field].filter(t=>!v363DerivedNumberToken(t));
  record[field]=v20SceneOrder(record[field],label+'؛ ترتیب');
 }
 delete record.objectOverrides;
 delete record.layerOverrides;
 if(record.snapshot?.v13){
  if(record.snapshot.layers!=null)record.snapshot.layers=v20Layers(record.snapshot.layers,label+'؛ لایه‌های ثابت',true);
  if(record.snapshot.objectOrder!=null)record.snapshot.objectOrder=v20SceneOrder(record.snapshot.objectOrder,label+'؛ ترتیب ثابت');
 }
 return record;
}

function v291NormalizePageTemplate(t,categoryIds,publicImageIds){
  t.name=v13Text(t.name,'قالب','نام قالب');t.layout=v13Text(t.layout,'standard','چیدمان');
  t.overrides=t.overrides==null?{}:v13Record(t.overrides,'تنظیمات قالب');
  if(!t.categoryId)t.categoryId=categoryIds.has(t.id)?t.id:t.id==='project'?'projects':'other';
  v13Id(t.categoryId,'شناسه گروه قالب');
  if(!categoryIds.has(t.categoryId))throw Error('گروه قالب پیدا نشد: '+t.name);
  t.objects=v13Objects(t.objects,'عناصر قالب',true);
  if(t.objects.some(o=>o.type==='custom'||o.type==='nspComponent'||o.nspBinding))throw Error('قالب عمومی نمی‌تواند به کامپوننت پروژه وابسته باشد.');
  for(const id of v111AssetIds(t.objects)){
   if(!publicImageIds.has(id))throw Error('تصویر عمومی موردنیاز قالب «'+t.name+'» موجود نیست: '+id);
  }
  if(t.layers!=null)v20SceneRecord(t,'قالب صفحه');
  t.style=t.style==null?{}:v13Record(t.style,'استایل قالب');
}
function initialProjectData(){
 const portfolio={id:'portfolio-original',name:'پورتفولیوی اصلی',pages:[]};
 return {designModel:'page-first',title:'پورتفولیوی NSP',templates:[],portfolios:[portfolio],activePortfolioId:portfolio.id};
}
// G05: Declarative project-local dependency graph. Hotel components use
// a separate versioned contract and cannot be Common Component children.
const vGeComponentDepth=8,vGeComponentExpansion=8192;
function vGeComponentGraph(definitions,roots=null,startLevel=1){
 const defs=Array.isArray(definitions)?definitions:[],byId=new Map();
 for(const d of defs){if(!d?.id||byId.has(d.id))throw Error('شناسهٔ تعریف کامپوننت خالی یا تکراری است.');byId.set(d.id,d);}
 const visited=new Map(),pending=new Set();
 function walk(id,level){
  if(level>vGeComponentDepth)throw Error('عمق کامپوننت‌های تو در تو بیش از حد مجاز است.');
  if(pending.has(id))throw Error('ارجاع دوری بین کامپوننت‌ها مجاز نیست.');
  const memo=visited.get(id);
  if(memo){if(level+memo.depth-1>vGeComponentDepth)throw Error('عمق کامپوننت‌های تو در تو بیش از حد مجاز است.');return memo;}
  const def=byId.get(id);
  if(!def||!Array.isArray(def.objects))throw Error('تعریف وابستهٔ کامپوننت در همین پروژه پیدا نشد.');
  pending.add(id);
  const edges=[];let expanded=def.objects.length,depth=1;
  if(expanded>vGeComponentExpansion)throw Error('تعداد عناصر کامپوننت بیش از حد مجاز است.');
  for(const o of def.objects){
   if(o?.type!=='custom')continue;
   const child=byId.get(o.componentId);
   if(def.nspBase||!child||child.nspBase)throw Error('وابستگی باید به یک کامپوننت عمومی سازگار در همین پروژه اشاره کند.');
   edges.push(o.componentId);
   const nested=walk(o.componentId,level+1);
   // Keep the live dependency available for explicit relink. Validate the
   // separately scoped pinned closure, which is the actual rendering source.
   if(o.geCommonPin?.ownerId!==undefined&&o.geCommonPin.ownerId!==o.componentId)throw Error('هویت نسخهٔ سنجاق‌شده با مرجع جاری سازگار نیست.');
   const pinned=o.geCommonPin?vGeComponentGraph(o.geCommonPin.definitions,[o.geCommonPin.root],level+1).get(o.geCommonPin.root):null;
   if(o.geCommonPin&&!pinned)throw Error('وابستگی سنجاق‌شده نامعتبر است.');
   expanded+=Math.max(nested.expanded,pinned?.expanded||0);
   depth=Math.max(depth,nested.depth+1,(pinned?.depth||0)+1);
   if(expanded>vGeComponentExpansion)throw Error('گسترش کامپوننت تو در تو بیش از حد مجاز است.');
  }
  pending.delete(id);
  const result={def,children:[...new Set(edges)],depth,expanded};
  visited.set(id,result);return result;
 }
 const seeds=roots===null?defs.map(d=>d.id):[...new Set(roots)];
 for(const id of seeds)walk(id,startLevel);
 return visited;
}
window.V13.componentDependencies=Object.freeze({
 graph:vGeComponentGraph,
 collect:(defs,roots)=>[...vGeComponentGraph(defs,roots).values()].map(x=>x.def),
 parents:(defs,id)=>defs.filter(d=>d.objects?.some(o=>o.type==='custom'&&o.componentId===id)),
 limits:Object.freeze({depth:vGeComponentDepth,expansion:vGeComponentExpansion})
});
let vGePinValidationDepth=0;
function vGeCommonPin(pin,expectedOwner){
 if(vGePinValidationDepth>=vGeComponentDepth)throw Error('عمق Pin تودرتو بیش از حد مجاز است.');
 vGePinValidationDepth++;
 try{
  v13Record(pin,'نسخهٔ سنجاق‌شده');
  if(!Array.isArray(pin.definitions)||!pin.definitions.length||pin.definitions.length>128||
     new TextEncoder().encode(JSON.stringify(pin)).length>2_000_000)throw Error('حجم نسخهٔ سنجاق‌شده نامعتبر است.');
  v13Unique(pin.definitions,'نسخه‌های سنجاق‌شده');
  v13Id(pin.root,'نسخهٔ مبدأ');
  // New pins record owner identity separately from closure-local root; do not invent legacy provenance.
  if(pin.ownerId!==undefined){
   v13Id(pin.ownerId,'مالک نسخهٔ سنجاق‌شده');
   if(expectedOwner!==undefined&&pin.ownerId!==expectedOwner)throw Error('هویت نسخهٔ سنجاق‌شده با مرجع جاری سازگار نیست.');
  }
  for(const d of pin.definitions){
   if(d.nspBase||d.geCommonRevisions!==undefined||d.nspRevisions!==undefined||
      !Number.isSafeInteger(d.geRevision)||d.geRevision<1||!Array.isArray(d.objects)||
      d.objects.some(o=>!o||o.type==='nspComponent'||o.nspBinding))
     throw Error('تعریف سنجاق‌شده ناسازگار است.');
   d.width=v13Finite(d.width,1,'عرض',true);d.height=v13Finite(d.height,1,'ارتفاع',true);
   d.objects=v13Objects(d.objects,'نسخهٔ عناصر',true);
   const members=new Map(d.objects.map(o=>[o.id,o]));
   for(const o of d.objects){
    const seen=new Set([o.id]);
    for(let id=o.blockId;id;){
     const ancestor=members.get(id);
     if(!ancestor||ancestor.type!=='block'||seen.has(id))throw Error('رابطهٔ Region نسخهٔ سنجاق‌شده نامعتبر است.');
     seen.add(id);id=ancestor.blockId;
    }
   }
  }
  if(new TextEncoder().encode(JSON.stringify(pin)).length>2_000_000)throw Error('حجم نسخهٔ نرمال‌شدهٔ سنجاق‌شده بیش از سقف است.');
  if(vGeComponentGraph(pin.definitions,[pin.root]).size!==pin.definitions.length)
    throw Error('همهٔ نسخه‌های سنجاق‌شده باید به مبدأ مربوط باشند.');
  return pin;
 }finally{vGePinValidationDepth--;}
}
const vGeCommonArchiveLimit=12,vGeCommonArchiveBytes=8_000_000;
function vGeCaptureCommon(definitions,root,styles=state.styleLibrary||[]){
 const records=window.V13.componentDependencies.collect(definitions,[root]).map(d=>({
  id:d.id,name:d.name,width:d.width,height:d.height,geRevision:d.geRevision||1,objects:v13Copy(d.objects)
 }));
 const byStyle=new Map(styles.map(st=>[st.id,st]));
 function freezeText(list){
  for(const o of list){
   if(o.type==='text'&&o.styleId){
    const st=byStyle.get(o.styleId);
    if(!st)throw Error('استایل مرکزی نسخهٔ سنجاق‌شده در دسترس نیست.');
    o.fontFamily=st.fontFamily;o.fontSize=st.fontSize;o.fontWeight=st.fontWeight;
    o.color=st.color;o.colorSource='custom';delete o.styleId;
   }
   if(o.geCommonPin)for(const d of o.geCommonPin.definitions||[])freezeText(d.objects||[]);
  }
 }
 for(const d of records)freezeText(d.objects);
 return vGeCommonPin({root,ownerId:root,definitions:records},root);
}
function vGeCommonHistory(value,owner){
 if(value==null)return [];
 if(!Array.isArray(value)||value.length>vGeCommonArchiveLimit||new TextEncoder().encode(JSON.stringify(value)).length>vGeCommonArchiveBytes)
  throw Error('آرشیو کامپوننت عمومی نامعتبر یا بیش از سقف است.');
 const result=[];let last=owner.geRevision||1;
 for(const item of value){
  v13Record(item,'آرشیو نسخه');
  if(!Number.isSafeInteger(item.revision)||item.revision<1||item.revision>=last||
     typeof item.capturedAt!=='string'||!Number.isFinite(Date.parse(item.capturedAt)))
    throw Error('ترتیب یا تاریخ ثبت نسخهٔ کامپوننت معتبر نیست.');
  const pin=vGeCommonPin(item.pin,owner.id),root=pin.definitions.find(d=>d.id===pin.root);
  if(root?.geRevision!==item.revision)throw Error('شمارهٔ نسخهٔ آرشیو با تعریف مبدأ سازگار نیست.');
  // Preserve additive archive metadata without inventing provenance.
  result.push({...item,revision:item.revision,capturedAt:item.capturedAt,pin});last=item.revision;
 }
 if(new TextEncoder().encode(JSON.stringify(result)).length>vGeCommonArchiveBytes)throw Error('حجم آرشیو نرمال‌شده بیش از سقف است.');
 return result;
}
function vGeArchiveCommon(previous,definitions){
 const entry={revision:previous.geRevision||1,capturedAt:new Date().toISOString(),pin:vGeCaptureCommon(definitions,previous.id)};
 const prior=vGeCommonHistory(v13Copy(previous.geCommonRevisions||[]),previous);
 const history=[entry,...prior];
 if(history.length>vGeCommonArchiveLimit||new TextEncoder().encode(JSON.stringify(history)).length>vGeCommonArchiveBytes)
  throw Error('سقف آرشیو تکمیل شده است؛ هیچ نسخه‌ای حذف نشد. تعریف جدید با شناسهٔ مستقل بسازید.');
 return history;
}
function vGeCommonScene(o,inherited){
 const pin=Object.hasOwn(o,'geCommonPin')?o.geCommonPin:null;
 if(Object.hasOwn(o,'geCommonPin')&&(!pin||pin.ownerId!==undefined&&pin.ownerId!==o.componentId||!Array.isArray(pin.definitions)||!pin.root))return {def:undefined,definitions:[]};
 const definitions=pin?pin.definitions:(inherited||state.customComponents||[]);
 return {def:definitions.find(d=>d.id===(pin?pin.root:o.componentId)),definitions};
}
function v363ValidatePageNumberDefinition(value){
 if(value===null)return null;
 v13Record(value,'Portfolio Page Number');
 if(value.type!=='pageNumber')throw Error('Invalid Portfolio Page Number type.');
 for(const k of ['origin','ownerId','layerId','layerOrigin','layerOwnerId','layerKey','layerVisible','renderVisible','groupId','groupOrigin','groupOwnerId','groupKey','blockId','pageNumberVisibility','templateSourceId','geLayoutLimits'])
  if(Object.hasOwn(value,k))throw Error('Portfolio Page Number must not contain page-local references.');
 return v13Objects([value],'Portfolio Page Number',false)[0];
}
function v13NormalizeProject(input){
 const s=v13Copy(v13Record(input,'پروژه'));
 if(s.imageLibrary!=null){if(!Array.isArray(s.imageLibrary))throw Error('Image Library must be an array');v13Unique(s.imageLibrary,'Image Library');for(const a of s.imageLibrary){a.name=v13Text(a.name,'Image','Image name');for(const n of ['width','height'])if(a[n]!=null)a[n]=v13Finite(a[n],1,'Image '+n,true);if(a.size!=null)a.size=v13Finite(a.size,0,'Image size');if(a.thumbnail!=null&&(typeof a.thumbnail!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(a.thumbnail)))throw Error('Invalid thumbnail');if(typeof a.src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(a.src))throw Error('Invalid library image');}}

 // V93 TASK-014: one shared style library, without project-level style definitions.
 if(s.styleLibrary==null)s.styleLibrary=[];
 if(!Array.isArray(s.styleLibrary))throw Error('کتابخانهٔ مرکزی استایل نامعتبر است.');
 v13Unique(s.styleLibrary,'استایل مرکزی');
 const v93Names=new Set();
 for(const st of s.styleLibrary){
  st.name=v13Text(st.name,'','نام استایل').trim();
  if(!st.name||st.name.length>80||v93Names.has(st.name.toLowerCase()))throw Error('نام استایل خالی یا تکراری است.');
  v93Names.add(st.name.toLowerCase());
  st.fontFamily=v13Text(st.fontFamily,'Tahoma','فونت استایل').trim();
  st.fontSize=v13Finite(st.fontSize,20,'اندازهٔ استایل',true);
  st.color=v13Text(st.color,'#152638','رنگ استایل');
  st.fontWeight=v13Text(st.fontWeight,'normal','ضخامت استایل');
  if(!st.fontFamily||st.fontFamily.length>120||st.fontSize<6||st.fontSize>200
   ||!/^#[0-9a-f]{6}$/i.test(st.color)||!['normal','bold'].includes(st.fontWeight))
   throw Error('ویژگی‌های استایل مرکزی معتبر نیست.');
 }
 if(s.globalImageLibrary==null)s.globalImageLibrary=[];
 if(!Array.isArray(s.globalImageLibrary))throw Error('Global image library must be an array');
 v13Unique(s.globalImageLibrary,'Global image library');
 const privateIds=new Set((s.imageLibrary||[]).map(a=>a.id));
 for(const a of s.globalImageLibrary){
  if(privateIds.has(a.id))throw Error('شناسهٔ تصویر عمومی با تصویر خصوصی پروژه مشترک است: '+a.id);
  a.name=v13Text(a.name,'Image','Public image name');
  if(typeof a.src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(a.src))throw Error('Invalid public image source');
  if(a.thumbnail!=null&&(typeof a.thumbnail!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(a.thumbnail)))throw Error('Invalid public thumbnail');
 }
 // V112 TASK-028: albums are organizational metadata; they never own or
 // delete physical image files. Each project can only group its own assets;
 // public albums are central and can only point to published assets.
 function albumRecords(key,allowed,label){
  if(s[key]==null)s[key]=[];
  if(!Array.isArray(s[key]))throw Error('فهرست آلبوم‌های '+label+' نامعتبر است.');
  v13Unique(s[key],'آلبوم‌های '+label);
  const names=new Set(),available=new Set(allowed.map(a=>a.id));
  for(const album of s[key]){
   album.name=v13Text(album.name,'','نام آلبوم').trim();
   const normalized=album.name.toLocaleLowerCase();
   if(!album.name||album.name.length>80||names.has(normalized))
    throw Error('نام آلبوم در '+label+' خالی، طولانی یا تکراری است.');
   names.add(normalized);
   if(!Array.isArray(album.imageIds))album.imageIds=[];
   album.imageIds=[...new Set(album.imageIds.filter(id=>typeof id==='string'&&available.has(id)))];
   album.parentId=album.parentId==null||album.parentId===''?null:v13Id(album.parentId,'شناسهٔ والد آلبوم');
   if(album.catalogKind!=null&&!['hotel-logo','images'].includes(album.catalogKind))throw Error('نوع کتابخانهٔ آلبوم نامعتبر است.');
  }
  const map=new Map(s[key].map(a=>[a.id,a]));
  for(const album of s[key]){
   const visited=new Set([album.id]);let parent=album.parentId;
   while(parent){
    if(visited.has(parent))throw Error('چرخه در پوشه‌های '+label);
    visited.add(parent);const item=map.get(parent);
    if(!item||(item.catalogKind||'images')!==(album.catalogKind||'images'))
     throw Error('والد آلبوم در همان کتابخانه موجود نیست: '+album.name);
    parent=item.parentId||null;
   }
  }
 }
 albumRecords('imageAlbums',s.imageLibrary||[],'خصوصی پروژه');
 albumRecords('globalImageAlbums',s.globalImageLibrary||[],'عمومی');
 if(s.schemaVersion!=null&&(!Number.isInteger(s.schemaVersion)||s.schemaVersion>2||s.schemaVersion<1))throw Error('نسخه ساختار این فایل پشتیبانی نمی‌شود.');
 if(s.designModel!=='page-first')throw Error('این فایل از معماری قدیمی است. برای شروع از مدل جدید، پروژهٔ تازه بسازید.');
 for(const field of ['master','masterTemplates','sectionTypes','sectionDesigns'])delete s[field];
 if(!Array.isArray(s.templates))throw Error('فهرست قالب‌های صفحه خالی یا نامعتبر است.');
 v13Unique(s.templates,'قالب صفحه');
 // V137: global template groups are organizational, never a page type or section.
 if(s.templateCategories==null)s.templateCategories=[{id:'cover',name:'جلد'},{id:'contents',name:'فهرست'},{id:'about',name:'معرفی'},{id:'projects',name:'پروژه‌ها'},{id:'gallery',name:'گالری'},{id:'final',name:'صفحه پایانی'},{id:'other',name:'سایر'}];
 if(!Array.isArray(s.templateCategories)||!s.templateCategories.length)throw Error('دسته‌بندی قالب‌ها نامعتبر است.');
 v13Unique(s.templateCategories,'گروه قالب');
 for(const g of s.templateCategories){
  g.name=v13Text(g.name,'گروه','نام گروه');
  g.parentId=g.parentId==null||g.parentId===''?null:v13Id(g.parentId,'والد گروه قالب');
 }
 const categoryIds=new Set(s.templateCategories.map(g=>g.id));
 const categoryMap=new Map(s.templateCategories.map(g=>[g.id,g]));
 for(const g of s.templateCategories){
  const seen=new Set([g.id]);let parent=g.parentId;
  while(parent){
   if(seen.has(parent))throw Error('چرخه در ساختار گروه‌بندی قالب‌ها: '+g.name);
   seen.add(parent);
   const item=categoryMap.get(parent);
   if(!item)throw Error('والد گروه قالب پیدا نشد: '+g.name);
   parent=item.parentId||null;
  }
 }
 const publicImageIds=new Set((s.globalImageLibrary||[]).map(a=>a.id));
 for(const t of s.templates)v291NormalizePageTemplate(t,categoryIds,publicImageIds);
 if(s.customComponents==null)s.customComponents=[];
 if(!Array.isArray(s.customComponents))throw Error('فهرست کامپوننت‌ها نامعتبر است.');
 v13Unique(s.customComponents,'کامپوننت سفارشی');
 for(const c of s.customComponents){
  c.name=v13Text(c.name,'کامپوننت','نام کامپوننت');
  c.width=v13Finite(c.width,1,'عرض',true);c.height=v13Finite(c.height,1,'ارتفاع',true);
  c.objects=v13Objects(c.objects,'اعضای کامپوننت',true);
  if(c.geRevision!==undefined&&(!Number.isSafeInteger(c.geRevision)||c.geRevision<1))throw Error('شمارهٔ نسخهٔ تعریف نامعتبر است.');
  if(c.geCommonRevisions!==undefined){
   if(c.nspBase)throw Error('آرشیو عمومی روی تعریف تخصصی مجاز نیست.');
   c.geCommonRevisions=vGeCommonHistory(c.geCommonRevisions,c);
  }
  if(c.objects.some(o=>o.type==='nspComponent'||o.nspBinding||c.nspBase&&o.type==='custom'))throw Error('کامپوننت تخصصی یا اتصال داده در تعریف عمومی مجاز نیست.');
  const blocks=new Set(c.objects.filter(o=>o.type==='block').map(o=>o.id));
  if(c.objects.some(o=>o.blockId&&!blocks.has(o.blockId)))throw Error('والد Region Block در تعریف کامپوننت پیدا نشد.');
 }
 const componentGraph=vGeComponentGraph(s.customComponents);
 if(!Array.isArray(s.portfolios))throw Error('فهرست پورتفولیوها معتبر نیست.');v13Unique(s.portfolios,'پورتفولیو');
 if(!s.portfolios.length&&Array.isArray(s.pages)&&s.pages.length)
  throw Error('صفحه‌های ذخیره‌شده بدون پورتفولیوی مالک هستند؛ پیش از بازیابی، نسخهٔ خام را حفظ کنید.');
 for(const pfo of s.portfolios){pfo.name=v13Text(pfo.name,'پورتفولیو','نام پورتفولیو');if(!Array.isArray(pfo.pages))throw Error('صفحات پورتفولیو نامعتبر است.');v13Unique(pfo.pages,'صفحه');if(Object.hasOwn(pfo,'pageNumberDefinition'))pfo.pageNumberDefinition=v363ValidatePageNumberDefinition(pfo.pageNumberDefinition);for(const p of pfo.pages){
  p.title=v13Text(p.title,'صفحه','عنوان');p.body=v13Text(p.body,'','متن صفحه');p.image=v13Text(p.image,'','تصویر');p.chartLabels=v13Text(p.chartLabels,'','برچسب نمودار');p.chartValues=v13Text(p.chartValues,'','داده نمودار');
  if(p.pageNumberVisibility!==undefined&&!['inherit','hidden','shown'].includes(p.pageNumberVisibility))throw Error('Invalid page number visibility.');
  if(p.designMode!=='independent')throw Error('این صفحه متعلق به معماری پیشین است.');
  if(p.pageTemplateId!=null)v13Id(p.pageTemplateId,'شناسه قالب اولیه صفحه');
  for(const key of ['templateId','masterTemplateId','sectionId','sectionDesignId','sectionLinked','legacyLayout'])delete p[key];
  p.locked=v13Bool(p.locked,false,'قفل قالب');p.contentLocked=v13Bool(p.contentLocked,false,'قفل محتوا');
  p.visualObjects=v13Objects(p.visualObjects,'عناصر صفحه',true);for(const o of p.visualObjects)if(o.type==='custom'&&(!componentGraph.has(o.componentId)||componentGraph.get(o.componentId).def.nspBase))throw Error('تعریف کامپوننت صفحه در پروژه پیدا نشد.');if(p.snapshot!=null){v13Record(p.snapshot,'تصویر ثابت قالب');if(p.snapshot.v13){delete p.snapshot.objects;p.snapshot.width=v13Finite(p.snapshot.width,595,'عرض قالب ثابت',true);p.snapshot.height=v13Finite(p.snapshot.height,842,'ارتفاع قالب ثابت',true);}}
  if(p.pageStyleOverrides!=null)v13Record(p.pageStyleOverrides,'تنظیمات صفحه');v20SceneRecord(p,'صفحه');
 }}
 if(!s.portfolios.some(p=>p.id===s.activePortfolioId))s.activePortfolioId=s.portfolios[0]?.id||null;
 s.pages=s.portfolios.find(p=>p.id===s.activePortfolioId)?.pages||[];s.title=v13Text(s.title,'پورتفولیوی NSP','عنوان پروژه');s.schemaVersion=2;
 const imageIds=new Set((s.imageLibrary||[]).concat(s.globalImageLibrary||[]).map(a=>a.id));
 function checkImages(value){if(!value||typeof value!=='object')return;if(value.assetId&&!imageIds.has(value.assetId))throw Error('تصویر ارجاع‌شده در کتابخانه موجود نیست: '+value.assetId);if(value.tilesJson){const t=JSON.parse(value.tilesJson);if(!t||!Array.isArray(t.cells)||t.stash!=null&&(typeof t.stash!=='object'||Array.isArray(t.stash)))throw Error('ساختار Cell یا Stash تصاویر معتبر نیست؛ داده بازنویسی نشد.');for(const cell of [...t.cells,...Object.values(t.stash||{})]){const id=typeof cell==='string'?cell:cell?.assetId;if(id&&!imageIds.has(id))throw Error('تصویر Tile در کتابخانه موجود نیست: '+id);}}for(const [key,item] of Object.entries(value))if(!['imageLibrary','globalImageLibrary','projectWorkspaces','globalTemplates','templates'].includes(key))checkImages(item);}
 checkImages(s);window.V13.nsp?.validate?.(s);return s;
}
function isIndependentPage(p){return p?.designMode==='independent';}
let state=v13NormalizeProject(initialProjectData());let tab='dashboard';let selected=state.pages[0]?.id;
window.V13.lastSavedAt=state.savedAt||null;
function v13SyncPages(){const p=state.portfolios?.find(x=>x.id===state.activePortfolioId);if(p&&Array.isArray(state.pages))p.pages=state.pages;}
function v13UpdateSaveStatus(){let el=document.getElementById('v13-save-status');if(!el){el=document.createElement('div');el.id='v13-save-status';el.className='no-print';el.setAttribute('role','status');el.style.cssText='font-size:12px;flex-basis:100%;color:#d1e0e6';document.querySelector('header')?.appendChild(el)}const v=window.V13;let label=v.saveBlocked?'وضعیت ذخیره نیاز به بررسی دارد؛ پیش از بارگذاری مجدد از داده‌ها نسخه بگیرید.':v.saveError?'ذخیره انجام نشد؛ فایل پروژه را دریافت کنید.':v.persistencePending?'در حال ثبت تغییرات در پایگاه داده…':(v.dirty||window.V13.editor?.hasDrafts?.())?'تغییرات ذخیره‌نشده':'';if(v.startupNotice)label+=(label?' — ':'')+v.startupNotice;el.textContent=label;el.hidden=!label;el.style.color=v.saveBlocked||v.saveError?'#ffd2c9':'#d1e0e6';}
let save=()=>false; // The Server Database adapter installs the writer before opening the workspace.
function v13ResetEditorContext(discardDrafts=false){visualSelected=null;visualHistory={past:[],future:[]};visualDrag=null;if(discardDrafts){window.V13.editor?.resetAll?.()}else{window.V13.editor?.resetSelection?.()}}
function v13SelectPage(id){if(!state.pages.some(p=>p.id===id))return;v13ResetEditorContext();selected=id;render();}
window.V13.normalizeProject=v13NormalizeProject;window.V13.resetEditorContext=v13ResetEditorContext;window.V13.refreshStatus=v13UpdateSaveStatus;
const page=()=>state.pages.find(x=>x.id===selected);const menuGroups=[['قالب‌ها',[['templates','کتابخانه قالب‌های صفحه'],['visual','قالب صفحات']]],['فایل',[['file-actions','ورود پروژه']]],['عملیات',[['global-image-library','کتابخانه تصاویر عمومی'],['library','کتابخانه تحقیق Work']]],['تنظیمات',[['settings','تنظیمات و داده‌ها']]]];let navExpanded={};function toggleNavGroup(title){navExpanded[title]=!(navExpanded[title]!==false);render()}function go(t){tab=t;render()}function render(){document.getElementById('nav').innerHTML=`<button class="${tab==='dashboard'?'active':''}" onclick="go('dashboard')">داشبورد</button>`+menuGroups.map(([title,items])=>`<div class="nav-group"><button type="button" class="nav-group-toggle" aria-expanded="${navExpanded[title]!==false}" onclick="toggleNavGroup('${title}')">${title} <span>${navExpanded[title]===false?'◀':'▼'}</span></button>${navExpanded[title]===false?'':items.map(([k,v])=>`<button class="nav-subitem ${tab===k?'active':''}" onclick="go('${k}')">${v}</button>`).join('')}</div>`).join('');document.getElementById('app').innerHTML=({dashboard,visual,library,preview,'image-library':imageLibraryView,'global-image-library':globalImageLibraryView,'file-actions':fileActions,v93styles:v93StyleLibraryView,settings:settingsView,'editorial-sections':window.editorialSectionsView})[tab]?.()||dashboard();}function fileActions(){return '<h2>باز کردن پروژه</h2><div class="panel"><button type="button" class="btn primary" onclick="v265OpenRepository()">باز کردن پروژه</button></div>'}function dashboard(){return `<h2>داشبورد پروژه</h2><div class="grid"><div class="stat">صفحات پورتفولیو<b>${state.pages.length}</b></div><div class="stat">سکشن‌های تحقیق<b>${research.sections.length}</b></div><div class="stat">قالب‌های فرزند<b>${state.templates.length}</b></div><div class="stat">صفحات قفل‌شده<b>${state.pages.filter(p=>p.locked).length}</b></div></div><div class="panel"><h3>معماری سند</h3><p>قالب مادر ← قالب‌های فرزند با Override ← صفحات مستقل با قابلیت Snapshot و قفل محتوا</p><p class="note">داده‌های تحقیق Work، ایده‌های پیشنهادی‌اند؛ هیچ ویژگی رقبا بدون تأیید نباید به‌عنوان توانمندی NSP منتشر شود.</p><div class="toolbar"><button class="btn primary" onclick="go('pages')">شروع ویرایش صفحات</button><button class="btn" onclick="go('templates')">مدیریت قالب‌ها</button></div></div>`}function sections(){return `<h2>ترتیب صفحات</h2><div class="panel"><p class="muted">ترتیب صفحات با دکمه‌های بالا و پایین تغییر می‌کند. هر سکشن می‌تواند چند صفحه داشته باشد.</p><button class="btn primary" onclick="addPage()">افزودن صفحه</button>${state.pages.map((p,i)=>`<div class="item"><b>${i+1}. ${esc(p.title)}</b> <span class="tag">${esc(p.sectionId)}</span> ${p.locked?'<span class="tag">قفل قالب</span>':''}<div class="toolbar"><button class="btn" onclick="move(${i},-1)">↑</button><button class="btn" onclick="move(${i},1)">↓</button><button class="btn" onclick="edit('${p.id}')">ویرایش</button><button class="btn danger" onclick="removePage('${p.id}')">حذف</button></div></div>`).join('')}</div>`}function move(i,d){const j=i+d;if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=state.pages.length||j>=state.pages.length)return;return window.V13.movePortfolioPage?.(state.pages[i].id,j)}function addPage(){const p={id:uid(),createdAt:new Date().toISOString(),sectionId:'CUSTOM',title:'صفحه جدید',templateId:'standard',body:'',image:'',chartLabels:'',chartValues:'',locked:false,contentLocked:false,snapshot:null};const previousSelected=selected;state.pages.push(p);selected=p.id;if(!save()){state.pages.splice(state.pages.indexOf(p),1);selected=previousSelected;render();alert('افزودن صفحه ذخیره نشد؛ وضعیت قبلی بازگردانده شد.');return;}v13ResetEditorContext();go('pages')}function removePage(id,confirmed=false){return window.V13.deletePortfolioPage?.(id,confirmed)}function edit(id){if(!state.pages.some(p=>p.id===id))return;v13ResetEditorContext();selected=id;go('pages')}function v122SavePageFields(p){return typeof window.V13.queuePageSave==='function'
 ?window.V13.queuePageSave(state.activeWorkspaceId,state.activePortfolioId,p):save();}
function setPage(k,v){let p=page();if(!p||p.contentLocked&&['title','body','image','chartLabels','chartValues'].includes(k))return;const hadKey=Object.prototype.hasOwnProperty.call(p,k),previousValue=p[k];p[k]=v;if(!v122SavePageFields(p)){if(hadKey)p[k]=previousValue;else delete p[k];render();alert('تغییر محتوای صفحه ذخیره نشد؛ مقدار قبلی بازگردانده شد.');return;}render()}function toggleLock(){}
function pages(){return '<p>طراح صفحه در حال آماده‌سازی است.</p>';}
function paper(p,i){return window.V13.renderDocument?.(p,i)||'';}
function templates(){return '<p>کتابخانه قالب‌ها در حال آماده‌سازی است.</p>';}
function v77SelectedImages(){
 const project=state.activeWorkspaceId||'legacy';
 if(window.v77ImagesProject!==project){window.v77ImagesProject=project;window.v77ImagesSelected=new Set();}
 return window.v77ImagesSelected||(window.v77ImagesSelected=new Set());
}
function v77SelectionCount(){
 const n=v77SelectedImages().size,label=document.getElementById('v77-count'),button=document.getElementById('v77-delete-images');
 if(label)label.textContent=n+' تصویر انتخاب‌شده';
 if(button)button.disabled=n===0;
}
function v77SelectImage(id,checked){const set=v77SelectedImages();if(checked)set.add(id);else set.delete(id);v77SelectionCount();}
function v77SelectAllImages(){
 const set=v77SelectedImages();
 document.querySelectorAll('.v75-image-card:not([hidden]) input[data-image-id]').forEach(el=>{el.checked=true;set.add(el.dataset.imageId);});
 v77SelectionCount();
}
function v77ClearImageSelection(){
 v77SelectedImages().clear();document.querySelectorAll('input[data-image-id]').forEach(el=>el.checked=false);v77SelectionCount();
}
function v77DeleteSelectedImages(){const ids=[...v77SelectedImages()];if(ids.length)window.V13.media.bulkRemove(ids);}
window.v77ClearImageSelection=v77ClearImageSelection;

/* V81: only the active project's images and the separately shared public catalog. */
let v81ProjectImageTab='project';
function v81SetProjectImageTab(next){if(next!=='project'&&next!=='public')return;v81ProjectImageTab=next;v77ClearImageSelection();render();}

/* V112 TASK-028: project-local and public album organization.
   Membership is metadata only; album deletion NEVER deletes an image, revokes
   another project's ownership, or mutates the immutable original file. */
const v112Filter={private:'all',public:'all'},v112PublicSelection=new Set();
let v112ProjectFilterOwner=null,v112Busy=false;
function v112Albums(scope){
 if(scope!=='private'&&scope!=='public')return [];
 if(scope==='private'&&v112ProjectFilterOwner!==state.activeWorkspaceId){
  v112Filter.private='all';v112ProjectFilterOwner=state.activeWorkspaceId;
 }
 const field=scope==='private'?'imageAlbums':'globalImageAlbums';
 if(!Array.isArray(state[field]))state[field]=[];
 const images=scope==='private'?state.imageLibrary||[]:state.globalImageLibrary||[];
 const known=new Set(images.map(a=>a.id));
 for(const album of state[field]){
  if(!Array.isArray(album.imageIds))album.imageIds=[];
  album.imageIds=[...new Set(album.imageIds.filter(id=>known.has(id)))];
 }
 if(v112Filter[scope]!=='all'&&!state[field].some(a=>a.id===v112Filter[scope]))v112Filter[scope]='all';
 return state[field];
}
function v112IsVisible(scope,id){
 const chosen=v112Filter[scope];
 return chosen==='all'||v112Albums(scope).some(a=>a.id===chosen&&a.imageIds.includes(id));
}
function v112Selected(scope){return scope==='private'?v77SelectedImages():v112PublicSelection;}
function v112SetPublic(id,checked){if(checked)v112PublicSelection.add(id);else v112PublicSelection.delete(id);render();}
function v112SelectAllPublic(){
 document.querySelectorAll('.v75-image-card:not([hidden]) input[data-v112-public-id]').forEach(el=>v112PublicSelection.add(el.dataset.v112PublicId));
 render();
}
function v112FilterAlbum(scope,id){
 if(!['private','public'].includes(scope))return;
 if(id!=='all'&&!v112Albums(scope).some(a=>a.id===id))return;
 v112Filter[scope]=id;v112Selected(scope).clear();render();
}
async function v112Change(scope,mutator){
 if(!['private','public'].includes(scope)||v112Busy||!v329CanMutate())return false;
 const field=scope==='private'?'imageAlbums':'globalImageAlbums';
 const albums=v112Albums(scope),before=v13Copy(albums),oldFilter=v112Filter[scope],owner=state;
 const undo=()=>{owner[field]=before;v112Filter[scope]=oldFilter;};
 v112Busy=true;
 try{
  try{mutator(albums);}catch(error){undo();v78SyncGlobal();v329Refresh();alert(String(error?.message||error));return false;}
  if(!await v329PersistChange(owner,undo))return false;
  return await v329AfterCommit(owner,()=>render());
 }finally{v112Busy=false;}
}
function v112Name(scope,name,exclude){
 name=String(name||'').trim();
 if(!name||name.length>80||/[\u0000-\u001f\u007f]/.test(name))throw Error('نام آلبوم باید بین ۱ تا ۸۰ نویسه باشد.');
 if(v112Albums(scope).some(a=>a.id!==exclude&&a.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('آلبومی با همین نام موجود است.');
 return name;
}
function v112AddAlbum(scope){
 const raw=prompt('نام آلبوم جدید '+(scope==='public'?'عمومی':'خصوصی')+':');
 if(raw===null)return;
 try{
  const name=v112Name(scope,raw),id=uid();
  v112Change(scope,albums=>{albums.push({id,name,imageIds:[]});v112Filter[scope]=id;});
 }catch(e){alert(e.message);}
}
function v112RenameAlbum(scope){
 const id=v112Filter[scope],album=v112Albums(scope).find(a=>a.id===id);
 if(!album)return alert('برای تغییر نام ابتدا آلبوم را انتخاب کنید.');
 const raw=prompt('نام جدید آلبوم:',album.name);if(raw===null)return;
 try{const name=v112Name(scope,raw,id);v112Change(scope,albums=>{albums.find(a=>a.id===id).name=name;});}
 catch(e){alert(e.message);}
}
function v112RemoveAlbum(scope){
 const id=v112Filter[scope],album=v112Albums(scope).find(a=>a.id===id);
 if(!album)return alert('ابتدا آلبوم موردنظر را انتخاب کنید.');
 if(v112Albums(scope).some(a=>a.parentId===id))return alert('ابتدا زیرپوشه‌ها را انتقال یا حذف کنید.');
 if(!confirm('آلبوم «'+album.name+'» حذف شود؟ هیچ تصویر یا مالکیتی حذف نمی‌شود.'))return;
 v112Change(scope,albums=>{
  const idx=albums.findIndex(a=>a.id===id);
  if(idx>=0)albums.splice(idx,1);
  v112Filter[scope]='all';
 });
}
function v112EditMembership(scope,remove=false){
 const target=document.getElementById('v112-target-'+scope)?.value;
 const album=v112Albums(scope).find(a=>a.id===target);
 if(!album)return alert('آلبوم مقصد را انتخاب کنید.');
 const source=scope==='private'?state.imageLibrary||[]:state.globalImageLibrary||[];
 const allowed=new Set(source.map(a=>a.id)),selected=[...v112Selected(scope)].filter(id=>allowed.has(id));
 if(!selected.length)return alert('ابتدا چند تصویر را انتخاب کنید.');
 v112Change(scope,albums=>{
  const item=albums.find(a=>a.id===target);
  if(remove)item.imageIds=item.imageIds.filter(id=>!selected.includes(id));
  else item.imageIds=[...new Set([...item.imageIds,...selected])];
 });
}
function v112AlbumToolbar(scope){
 const albums=v112Albums(scope),picked=v112Filter[scope],select=v112Selected(scope);
 const options='<option value="all" '+(picked==='all'?'selected':'')+'>همهٔ تصاویر</option>'+
  albums.map(a=>'<option value="'+esc(a.id)+'" '+(picked===a.id?'selected':'')+'>'+esc(a.name)+' ('+a.imageIds.length+')</option>').join('');
 const target='<option value="">انتخاب آلبوم…</option>'+albums.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('');
 return '<div class="v112-album-panel"><div class="toolbar">'+
   '<label>نمایش آلبوم <select onchange="v112FilterAlbum(\''+scope+'\',this.value)">'+options+'</select></label>'+
   '<button type="button" class="btn" onclick="v112AddAlbum(\''+scope+'\')">+ آلبوم</button>'+
   '<button type="button" class="btn" '+(picked==='all'?'disabled':'')+' onclick="v112RenameAlbum(\''+scope+'\')">تغییر نام آلبوم</button>'+
   '<button type="button" class="btn danger" '+(picked==='all'?'disabled':'')+' onclick="v112RemoveAlbum(\''+scope+'\')">حذف آلبوم (بدون حذف تصویر)</button></div>'+
   '<div class="toolbar"><label>عضویت تصاویر انتخاب‌شده <select id="v112-target-'+scope+'">'+target+'</select></label>'+
   '<button type="button" class="btn" '+(!albums.length||!select.size?'disabled':'')+' onclick="v112EditMembership(\''+scope+'\')">افزودن منتخب‌ها به آلبوم</button>'+
   '<button type="button" class="btn" '+(!albums.length||!select.size?'disabled':'')+' onclick="v112EditMembership(\''+scope+'\',true)">برداشتن منتخب‌ها</button>'+
   (scope==='public'?'<button type="button" class="btn" onclick="v112SelectAllPublic()">انتخاب همهٔ تصاویر نمایان</button>'+
     '<button type="button" class="btn" onclick="v112PublicSelection.clear();render()">لغو انتخاب</button>':'')+
   '<small>'+select.size+' تصویر انتخاب‌شده</small></div></div>';
}
function v112Meta(asset){
 const size=Number(asset.size)||0,bytes=size?(size>=1024*1024?(size/1048576).toFixed(1)+' MB':(size/1024).toFixed(1)+' KB'):'';
 const mime=String(asset.mime||asset.type||'').slice(0,40);
 return esc([Number(asset.width||0)+' × '+Number(asset.height||0),bytes,mime].filter(Boolean).join(' · '));
}

function v81PublicCard(a){
 return '<article class="v75-image-card" data-v72-name="'+esc(a.name||'')+'">'+
 '<label class="v77-image-select"><input type="checkbox" data-v112-public-id="'+esc(a.id)+'" '+
 (v112PublicSelection.has(a.id)?'checked':'')+' onchange="v112SetPublic(this.dataset.v112PublicId,this.checked)"> انتخاب</label>'+
 '<img loading="lazy" src="'+esc(a.thumbnail||a.src||'')+'" alt="'+esc(a.name||'تصویر عمومی')+'">'+
 '<strong>'+esc(a.name||'تصویر عمومی')+'</strong><small>'+v112Meta(a)+'</small>'+
 '<div class="toolbar"><button class="btn" onclick="V13.media.addPublicToProject(\''+a.id+'\')">افزودن به این پروژه</button>'+
 '<button class="btn" onclick="V13.media.renamePublic(\''+a.id+'\')">تغییر نام</button>'+
 '<button class="btn danger" title="انتشار عمومی قابل برگشت نیست" onclick="V13.media.explainPublicDelete(\''+a.id+'\')">حذف (مسدود)</button></div></article>';
}
function imageLibraryView(){
 const privateImages=Array.isArray(state.imageLibrary)?state.imageLibrary:[],
   publicImages=Array.isArray(state.globalImageLibrary)?state.globalImageLibrary:[],
   selected=v77SelectedImages();
 for(const id of [...selected])if(!privateImages.some(x=>x.id===id))selected.delete(id);
 for(const id of [...v112PublicSelection])if(!publicImages.some(x=>x.id===id))v112PublicSelection.delete(id);
 const isPrivate=v81ProjectImageTab==='project',scope=isPrivate?'private':'public';
 const shownPrivate=privateImages.filter(a=>v112IsVisible('private',a.id)),
   shownPublic=publicImages.filter(a=>v112IsVisible('public',a.id));
 const privateCards=shownPrivate.map(a=>'<article class="v75-image-card" data-v72-name="'+esc(a.name||'')+'">'+
  '<label class="v77-image-select"><input type="checkbox" data-image-id="'+esc(a.id)+'" '+(selected.has(a.id)?'checked':'')+
  ' onchange="v77SelectImage(this.dataset.imageId,this.checked)"> انتخاب</label>'+
  '<img loading="lazy" src="'+esc(a.thumbnail||a.src||'')+'" alt="'+esc(a.name||'تصویر')+'">'+
  '<strong>'+esc(a.name||'تصویر')+'</strong><small>'+v112Meta(a)+'</small>'+
  '<div class="toolbar"><button class="btn" onclick="V13.media.shareToProject(\''+a.id+'\')">اشتراک با پروژه دیگر</button>'+
  '<button class="btn" onclick="V13.media.publish(\''+a.id+'\')">انتشار عمومی</button>'+
  '<button class="btn" onclick="V13.media.rename(\''+a.id+'\')">تغییر نام</button>'+
  '<button class="btn" onclick="V13.media.replaceAsset(\''+a.id+'\')">ورود نسخهٔ مستقل</button>'+
  '<button class="btn" onclick="V13.media.downloadOriginal(\''+a.id+'\')">دریافت اصل تصویر</button>'+
  '<button class="btn danger" onclick="V13.media.remove(\''+a.id+'\')">حذف</button></div></article>').join('');
 const chosen=isPrivate?privateCards:shownPublic.map(v81PublicCard).join('');
 return '<section class="v75-gallery" aria-label="تصاویر پروژه"><h2>تصاویر پروژه — Version '+window.V13.appVersion+'</h2>'+
  '<p class="muted">پروژه فعال: <b>'+esc(state.activeWorkspaceName||state.title)+'</b>. آلبوم‌های اختصاصی هر پروژه از کتابخانهٔ عمومی جدا هستند.</p>'+
  '<div class="toolbar v81-image-tabs" role="tablist">'+
  '<button type="button" role="tab" class="btn '+(!isPrivate?'primary':'')+'" aria-selected="'+(!isPrivate)+'" onclick="v81SetProjectImageTab(\'public\')">عمومی ('+publicImages.length+')</button>'+
  '<button type="button" role="tab" class="btn '+(isPrivate?'primary':'')+'" aria-selected="'+isPrivate+'" onclick="v81SetProjectImageTab(\'project\')">اختصاصی این پروژه ('+privateImages.length+')</button></div>'+
  '<div class="panel">'+(isPrivate?
    '<div class="toolbar"><label class="btn primary">+ افزودن تصاویر به این پروژه<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" style="display:none" onchange="V13.media.importFiles(this)"></label>'+
    '<button class="btn" onclick="v77SelectAllImages()">انتخاب همهٔ تصاویر نمایان</button><button class="btn" onclick="v77ClearImageSelection()">لغو انتخاب</button>'+
    '<button class="btn danger" id="v77-delete-images" '+(selected.size?'':'disabled')+' onclick="v77DeleteSelectedImages()">حذف تصاویر انتخاب‌شده</button>'+
    '<span id="v77-count">'+selected.size+' تصویر انتخاب‌شده</span></div>':
    '<p class="muted">تصاویر عمومی قابل مشاهده در تمام پروژه‌ها هستند؛ عضویت آلبوم عمومی، مالکیت هیچ پروژه‌ای را تغییر نمی‌دهد.</p>')+
  v112AlbumToolbar(scope)+
  '<label>جست‌وجوی تصویر<input type="search" placeholder="نام تصویر" oninput="V13.media.search(this.value)"></label>'+
  (chosen?'<div class="v75-image-grid">'+chosen+'</div>':'<p class="v75-empty">در این آلبوم تصویری ثبت نشده است.</p>')+
  '</div></section>';
}
function globalImageLibraryView(){
 const publicImages=Array.isArray(state.globalImageLibrary)?state.globalImageLibrary:[],
   shown=publicImages.filter(a=>v112IsVisible('public',a.id));
 for(const id of [...v112PublicSelection])if(!publicImages.some(a=>a.id===id))v112PublicSelection.delete(id);
 return '<section class="v75-gallery" aria-label="کتابخانه تصاویر عمومی"><h2>کتابخانه تصاویر عمومی — Version '+window.V13.appVersion+'</h2>'+
 '<p class="muted">آلبوم‌های عمومی در سطح سیستم مشترک‌اند؛ تصاویر خصوصی پروژه‌های دیگر نمایش داده نمی‌شوند.</p>'+
 '<div class="panel"><div class="toolbar"><label class="btn primary">+ افزودن تصویر عمومی<input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" style="display:none" onchange="V13.media.importPublicFiles(this)"></label></div>'+
 v112AlbumToolbar('public')+
 '<label>جست‌وجوی تصویر<input type="search" placeholder="نام تصویر" oninput="V13.media.search(this.value)"></label>'+
 (shown.length?'<div class="v75-image-grid">'+shown.map(v81PublicCard).join('')+'</div>':
 '<p class="v75-empty">در این آلبوم تصویر عمومی وجود ندارد.</p>')+'</div></section>';
}
const workResearchCatalog=[{"company_id":"C03","title":"INNCOM Hospitality IoT","kind":"بروشور شرکتی","date":"۲۰۲۵","status":"reviewed","page":"جلد و صفحه ۳","url":"https://buildings.honeywell.com/content/dam/hbtbt/en/documents/document-lists/inncom/brochures/INNCOM_Hospitality_IoT_Brochure_01-00149.pdf","idea":"جلد با تیتر بسیار درشت، تصویر انسانی و برند کوچک؛ صفحات داخلی با ستون‌بندی متن، تصویر هتل و اسکرین‌شات داشبورد.","suggested":"جلد راهکار هتلی / معرفی تجربه مهمان"},{"company_id":"C04","title":"Guest Room Hotel Solutions","kind":"کاتالوگ تجهیزات و GRMS","date":"۲۰۲۴","status":"partial","page":"جلد، فهرست و فصل‌های معماری RCU و پنل","url":"https://www.legrand.com.vn/sites/g/files/ocwmcr406/files/2024-02/202401_legrand_guest_room_hotel_solutions_brochure_hd.pdf","idea":"ترکیب عکس واقعی اتاق با پنل‌های کنترلی؛ تفکیک مزایای راهکار، معماری RCU و خانواده‌های تجهیزات برای صفحات فنی.","suggested":"معرفی GRMS / کاتالوگ تجهیزات"},{"company_id":"C04","title":"International Hospitality Brochure 2026","kind":"فهرست بروشور رسمی","date":"۲۰۲۶","status":"indexed","page":"صفحه منابع؛ دریافت فایل از وب‌سایت","url":"https://www.legrandintegratedsolutions.com/guest_room_management_systems_brochure","idea":"نسخهٔ ۲۰۲۶ در فهرست رسمی Legrand معرفی شده، اما پیوند مستقیم هنگام بررسی بازنشانی شد؛ فعلاً صفحهٔ رسمی مرجع است.","suggested":"مطالعهٔ تکمیلی کاتالوگ"},{"company_id":"C08","title":"Hotel Renegade Case Study","kind":"مطالعه موردی پروژه","date":"۲۰۲۵","status":"reviewed","page":"صفحات ۱، ۲ و ۵","url":"https://www.crestron.com/Crestron/media/Crestron/WidenResources/Web%20Marketing%20Resources/Case%20Studies/CS_2025_Hotel%20Renegade.pdf?ext=.pdf","idea":"عکس بزرگ پروژه، معرفی کوتاه، مشخصات در ستون کناری؛ سپس چالش، راهکار و نتیجه با جداکننده‌های ظریف و تصاویر بزرگ.","suggested":"مطالعه موردی پروژه / معرفی پروژه اجراشده"},{"company_id":"C01","title":"EcoStruxure for Hotels - GRMS","kind":"بروشور راهکار","date":"۲۰۲۵","status":"indexed","page":"سند رسمی؛ بررسی تصویری تکمیلی لازم است","url":"https://www.se.com/ie/en/download/document/998-24134550/","idea":"منبع مناسب برای مطالعهٔ روایت سه‌محوری تجربه مهمان، بهره‌وری عملیاتی و مدیریت انرژی؛ چیدمان صفحات هنوز بازبینی بصری نشده است.","suggested":"معرفی راهکار / مزایای کسب‌وکار"},{"company_id":"C07","title":"Hospitality Brochures & Product Sheets","kind":"فهرست کاتالوگ‌های رسمی","date":"به‌روز","status":"indexed","page":"مجموعه بروشورهای منطقه‌ای و دیتاشیت‌ها","url":"https://www.vingcard.com/en/resources","idea":"تقسیم منابع به بروشورهای هتلی، راهکارهای دسترسی و برگه‌های مشخصات هر محصول؛ الگوی طبقه‌بندی کاتالوگ.","suggested":"فهرست تجهیزات / مشخصات محصول"},{"company_id":"C02","title":"ABB KNX in Hotel Rooms","kind":"ارائه فنی راهکار","date":"۲۰۲۴","status":"partial","page":"معرفی، نقشه راهکار و نمونه پروژه","url":"https://library.e.abb.com/public/b063157941cf403093efa4fa51b8b9d1/ABB-Hospitality-KNX-in-Hotel-Rooms_PR_EN_V1-1_9AKK108470A0975.pdf","idea":"تفکیک راهکارهای اتاق هتل به روشنایی، پرده، HVAC و یکپارچگی؛ بازبینی تصویری PDF در زمان تحقیق با خطای دسترسی مواجه شد.","suggested":"نقشه راهکارها / معماری اتاق"}];
const workResearchExtraCatalog=[{"company_id":"C04","company":"Legrand","title":"Guest Room Hotel Solutions (official catalogue)","url":"https://assets.legrand.com/webf/vn/VN_EN_Legrand%20Guest%20Room%20Hotel%20Solutions%20Brochure.pdf","kind":"کاتالوگ کامل GRMS","date":"۲۰۲۴","status":"partial","page":"جلد، فهرست، نقشه RCU و صفحات معرفی پنل‌ها","idea":"چیدمان عکس هتل + مزایای کلیدی + معماری سیستم","suggested":"معرفی GRMS و معماری اتاق","sourcePage":"https://www.legrand.com.vn/en/documents"},{"company_id":"C04","company":"Legrand","title":"Hospitality Buildings – Integrated Solutions","url":"https://www.legrand.com/sites/default/files/Documents_PDF_Legrand/Solutions/vertical_area/EXB215048_complet_Hospitality_Buildings_EN.pdf","kind":"بروشور هتلی","date":"آرشیوی","status":"reviewed","page":"جلد و فهرست؛ فصل Guest Rooms صفحه ۸","idea":"طبقه‌بندی محتوا بر اساس فضاهای مختلف هتل","suggested":"فصل‌بندی پورتفولیو","sourcePage":"https://www.legrandintegratedsolutions.com/guest_room_management_systems_brochure"},{"company_id":"C02","company":"ABB","title":"Hospitality GRMS Brochure 2025","url":"https://search.abb.com/library/Download.aspx?Action=Launch&DocumentID=9AKK108469A8908&DocumentPartId=&LanguageCode=en","kind":"کاتالوگ GRMS","date":"۲۰۲۵","status":"partial","page":"جلد دو تصویری و صفحات نخست معرفی GRMS","idea":"تیتر برجسته با فضای سفید و تصویر واقعی اتاق","suggested":"Hero و معرفی مزایا","sourcePage":"https://new.abb.com/buildings/hospitality"},{"company_id":"C02","company":"ABB","title":"Hospitality Portfolio 2026","url":"https://search.abb.com/library/Download.aspx?Action=Launch&DocumentID=9AKK108473A0060&DocumentPartId=&LanguageCode=en","kind":"پورتفولیوی سازمانی","date":"۲۰۲۶","status":"partial","page":"اسلاید ۵ با پنج ستون مزیت","idea":"آیکون‌های هم‌سبک و پنج ستون ارزش پیشنهادی","suggested":"Benefits و پایداری","sourcePage":"https://new.abb.com/buildings/hospitality"},{"company_id":"C02","company":"ABB","title":"First Class Solutions for Hotels","url":"https://search.abb.com/library/Download.aspx?Action=Launch&DocumentID=9AKK106930A2119&DocumentPartId=&LanguageCode=en","kind":"کاتالوگ هتل","date":"آرشیوی","status":"indexed","page":"لینک رسمی ABB؛ مطالعه تکمیلی لازم","idea":"مقایسه چیدمان راهکارها در نسخه‌های مختلف","suggested":"راهکارهای هتل","sourcePage":"https://new.abb.com/buildings/hospitality"},{"company_id":"C07","company":"Vingcard","title":"Hospitality International Brochure","url":"https://www.vingcard.com/documents/Industry-brochures/hospitality/regional-hotel-brochures/international-brochures/Brochure%20Hotel%20International%20English%20.pdf","kind":"کاتالوگ شرکتی","date":"نسخه رسمی","status":"partial","page":"جلد تصویری راهروی هتل، فهرست و فصل قفل‌ها","idea":"کاور تصویری و دسته‌بندی شفاف تجهیزات","suggested":"Company Cover و Product Index","sourcePage":"https://www.vingcard.com/en/resources"},{"company_id":"C07","company":"Vingcard","title":"Vingcard Novel Brochure","url":"https://www.vingcard.com/documents/product-sheets/electronic-locks/vingcard-novel/Brochure%20Vingcard%20Novel%20English.pdf","kind":"بروشور محصول","date":"نسخه رسمی","status":"indexed","page":"صفحه دانلود ناشر؛ تصاویر هنوز بازبینی نشده","idea":"تصویر محصول درشت کنار مشخصات اصلی","suggested":"Product Showcase","sourcePage":"https://www.vingcard.com/en/products/electronic-hotel-locks"},{"company_id":"C07","company":"Vingcard","title":"Mobile Access Solution","url":"https://www.vingcard.com/documents/solution-brochures/mobile-access/Brochure%20Mobile%20Access%20English.pdf","kind":"بروشور راهکار","date":"نسخه رسمی","status":"partial","page":"تجربه مهمان و مزایای کلیدی","idea":"روایت کاربر و مزایای راهکار در بلوک کوتاه","suggested":"Customer Journey","sourcePage":"https://www.vingcard.com/en/resources"},{"company_id":"C03","company":"Honeywell","title":"Step Up to INNCOM","url":"https://buildings.honeywell.com/content/dam/hbtbt/en/documents/document-lists/inncom/brochures/Step_Up_To_INNCOM_Brochure_01-00139.pdf","kind":"بروشور راهکار","date":"۲۰۲۳","status":"partial","page":"سطوح راهکار مدیریت انرژی و گسترش‌پذیری","idea":"مقایسه سطوح از محصول پایه تا سامانه یکپارچه","suggested":"Comparison / Upgrade Path"},{"company_id":"C03","company":"Honeywell","title":"INNCOM Services Brochure","url":"https://buildings.honeywell.com/content/dam/hbtbt/en/documents/document-lists/download-center/INNCOM%20Services%20Brochure.pdf","kind":"معرفی خدمات","date":"نسخه رسمی","status":"indexed","page":"مشاوره، راه‌اندازی، آموزش و پشتیبانی","idea":"بخش خدمات با دسته‌بندی کوتاه و واضح","suggested":"Service Grid"},{"company_id":"C08","company":"Crestron","title":"Rosewood Hotels Case Study (2026)","url":"https://www.crestron.com/Crestron/media/Crestron/WidenResources/Web%20Marketing%20Resources/Case%20Studies/CS_2026_Rosewood_Hotels.pdf?ext=.pdf","kind":"نمونه پروژه","date":"۲۰۲۶","status":"partial","page":"تصاویر بزرگ هتل و شرح فناوری","idea":"عکس بزرگ همراه روایت پروژه و ویژگی‌های فنی","suggested":"Project Case Study","sourcePage":"https://www.crestron.com/news/case-studies"},{"company_id":"C08","company":"Crestron","title":"Matild Palace Case Study","url":"https://www.crestron.com/getattachment/256bd361-fb6f-4af9-937e-e52bcf3696ac/CS_2023_Matild-Palace_FINAL.pdf?ext=.pdf&lang=en-US","kind":"مطالعه موردی؛ PDF رسمی","date":"۲۰۲۳","status":"indexed","page":"PDF پنج‌صفحه‌ای رسمی","idea":"معرفی چالش، راهکار و ارزش اجرا","suggested":"Case Study Framework","sourcePage":"https://www.crestron.com/News/Case-Studies/2023/Matild-Palace"},{"company_id":"C01","company":"Schneider Electric","title":"SpaceLogic Hotel Room Controller","url":"https://www.se.com/us/en/download/document/998-23859000/","kind":"بروشور محصول؛ PDF در صفحه","date":"۲۰۲۵","status":"indexed","page":"PDF رسمی کنترلر اتاق","idea":"تصویر محصول + قابلیت‌ها + اطلاعات فنی","suggested":"Product Datasheet"},{"company_id":"C01","company":"Schneider Electric","title":"Five Essential Hotel Strategies","url":"https://www.se.com/us/en/download/document/998-23641621/","kind":"راهنمای هتل؛ PDF در صفحه","date":"۲۰۲۶","status":"indexed","page":"پنج راهبرد مدیریت هتل","idea":"ساختار پنج مزیت/راهکار برای صفحه تصمیم‌گیری","suggested":"Five Benefits / ROI"},{"company_id":"C01","company":"Schneider Electric","title":"Hotels of the Future eGuide","url":"https://www.se.com/us/en/download/document/49049032/","kind":"راهنمای صنعت؛ PDF در صفحه","date":"۲۰۲۴","status":"indexed","page":"سند آینده هتل‌ها","idea":"روایت چشم‌انداز و ارزش راهکارهای هوشمند","suggested":"Vision / Trends"}];
const workResearchCatalogAll=workResearchCatalog.concat(workResearchExtraCatalog);
function workResearchIndex(){
  const firms=new Map();
  for(const sec of research.sections){
    for(const ref of sec.references||[]){
      let f=firms.get(ref.company_id);
      if(!f){f={id:ref.company_id,name:ref.company,sections:[],docs:new Map()};firms.set(ref.company_id,f)}
      if(!f.sections.some(x=>x.id===sec.id))f.sections.push({id:sec.id,title:sec.title_fa});
      for(const doc of ref.documents||[]){if(/^https:\/\//i.test(doc.url||''))f.docs.set(doc.source_id,doc.url)}
    }
  }
  return [...firms.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
}
let workResearchMode="companies";
function workResearchSwitch(mode){
  if(!["companies","sections","inspiration"].includes(mode))return;
  workResearchMode=mode;render();if(mode==="inspiration")workFeatureTryFetch();
}
function workResearchFilter(q){
  const term=String(q||"").trim().toLocaleLowerCase();
  document.querySelectorAll("[data-work-firm]").forEach(el=>{
    el.hidden=!!term&&!String(el.getAttribute("data-work-firm")||"").toLocaleLowerCase().includes(term);
  });
}

let workBatchDialog=null,workBatchAbort=null,workBatchBusy=false;
function workDownloadAllSources(includeResearch){
 const firms=workResearchIndex(),names=new Map(firms.map(f=>[f.id,f.name]));
 const sources=workResearchCatalogAll.map(x=>({title:x.title,company:names.get(x.company_id)||x.company_id,url:x.url,sourcePage:x.sourcePage||x.url}));
 if(includeResearch){
  for(const firm of firms){
   for(const [ref,url] of firm.docs){
    sources.push({title:'Work '+ref,company:firm.name,url,sourcePage:url});
   }
  }
 }
 const seen=new Set();
 return sources.filter(x=>/^https:\/\//i.test(x.url||'')&&!seen.has(x.url)&&(seen.add(x.url),true))
 .map((x,i)=>({...x,ordinal:i+1,direct:/\.pdf(?:[?#]|$)|\/Download\.aspx\?/i.test(x.url)}));
}
function workResourceDownloadList(){return workDownloadAllSources(false);}

/* V245: explicit filesystem selection, local links only for verified PDF files. */
let workLocalDirectory=null;
let workLocalFileHandles=new Map();
function workResourceFilename(x){
 return String(x.ordinal).padStart(2,'0')+'_'+String(x.company).replace(/[^a-zA-Z0-9_-]/g,'_')+'_'+String(x.title).replace(/[\\/:*?"<>|]/g,'_').slice(0,70)+'.pdf';
}
async function workIsValidLocalPdf(source){
 const file=typeof source?.getFile==='function'?await source.getFile():source;
 if(!file||file.size<8)return false;
 const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
 if(String.fromCharCode(...header)!=='%PDF-')return false;
 const tail=await file.slice(-4096).text();
 return tail.includes('%%EOF');
}

async function workScanLocalFileList(fileList){
 const available=new Map();
 for(const file of Array.from(fileList||[])){
  if(file?.name?.toLowerCase().endsWith('.pdf')&&!available.has(file.name))
   available.set(file.name,file);
 }
 const found=new Map();
 for(const src of workDownloadAllSources(true)){
  if(!src.direct)continue;
  const file=available.get(workResourceFilename(src));
  if(!file)continue;
  try{if(await workIsValidLocalPdf(file))found.set(src.url,file);}catch(e){}
 }
 workLocalFileHandles=found;workLocalDirectory=null;
 return found.size;
}
function workLocalScanCompleted(count){
 if(tab==='library')render();
 document.dispatchEvent(new CustomEvent('nsp-work-local-scanned',{detail:{count}}));
 alert(count+' فایل PDF معتبر از پوشهٔ انتخاب‌شده به منابع تحقیق متصل شد. فایل‌ها کپی یا آپلود نشدند.');
}
async function workConnectLocalFolder(){
 const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='.pdf,application/pdf';
 input.hidden=true;document.body.appendChild(input);
 input.addEventListener('change',async()=>{try{if(input.files?.length)workLocalScanCompleted(await workScanLocalFileList(input.files));}catch(e){alert('بررسی PDFها موفق نبود: '+String(e.message||e));}finally{input.remove();}},{once:true});
 input.addEventListener('cancel',()=>input.remove(),{once:true});input.click();
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-work-local-download]');
 if(!btn)return;
 e.preventDefault();e.stopPropagation();
 const url=btn.dataset.workLocalDownload,handle=workLocalFileHandles.get(url);
 if(!handle){alert('فایل محلی پیدا نشد؛ پوشه منابع را دوباره انتخاب کنید.');return;}
 try{
  if(!await workIsValidLocalPdf(handle))throw Error('این فایل PDF معتبر نیست.');
  const file=typeof handle.getFile==='function'?await handle.getFile():handle,blobUrl=URL.createObjectURL(file);
  const a=document.createElement('a');a.href=blobUrl;a.download=file.name||'catalog.pdf';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(blobUrl),2000);
 }catch(error){
  workLocalFileHandles.delete(url);
  if(tab==='library')render();
  alert('دانلود داخلی ناموفق بود: '+String(error?.message||error));
 }
});

/* V250: Checked, resilient browser PDF downloader.
   Successful means the verified PDF blob was handed to the browser, not that disk persistence was confirmed. */
function workDownloadOpen(){
 if(workBatchDialog?.isConnected){if(!workBatchDialog.open)workBatchDialog.showModal();return;}
 let list=workResourceDownloadList();
 const dialog=document.createElement('dialog');
 dialog.className='work-download-modal no-print';
 dialog.setAttribute('aria-label','دریافت منابع PDF پژوهشی');
 const results=new Map(),errors=new Map();
 const safe=value=>esc(String(value==null?'':value));
 const renderRows=()=>list.map((x,i)=>{
  const url=safe(x.url);
  const original='<a href="'+url+'" target="_blank" rel="noopener noreferrer">منبع رسمی</a>';
  const actions=x.direct
    ?'<button type="button" class="btn" data-work-verify="'+i+'">بررسی و دانلود</button>'+
     '<button type="button" class="btn" data-work-retry="'+i+'" hidden>↻ تلاش مجدد</button>'+
     '<a class="btn" data-work-browser="'+i+'" href="'+url+'" target="_blank" rel="noopener noreferrer">بازکردن در مرورگر</a>'
    :'<a class="btn" href="'+url+'" target="_blank" rel="noopener noreferrer">صفحه ناشر</a>';
  const inFolder=workLocalFileHandles.has(x.url);
  return '<tr data-work-download-row="'+i+'" data-work-download-state="'+(inFolder?'local':x.direct?'pending':'page')+'"><td><strong>'+safe(x.company)+'</strong><small>'+safe(x.title)+'</small></td>'+
   '<td>'+original+'</td><td data-work-download-status>'+(inFolder?'PDF موجود در پوشه محلی تأیید شد':x.direct?'آمادهٔ بررسی و دریافت':'این نشانی صفحهٔ ناشر / لینک غیرمستقیم است، نه PDF تأییدشده')+'</td>'+
   '<td><progress data-work-download-progress max="100" value="0"></progress></td>'+
   '<td><div class="toolbar" style="gap:5px;flex-wrap:wrap;min-width:max-content">'+actions+'</div></td></tr>';
 }).join('');
 dialog.innerHTML='<div class="work-download-shell"><div class="work-download-head"><div><h3>دانلود منابع تحقیق Work</h3>'+
  '<p>بدون انتخاب پوشه: لینک‌ها بررسی می‌شوند، فایل‌های PDF واقعی دانلود و به سیستم دانلود مرورگر تحویل داده می‌شوند. مسیر ذخیره معمولاً Downloads است و از تنظیمات مرورگر پیروی می‌کند.</p></div>'+
  '<button type="button" class="btn" data-work-download-close>بستن</button></div>'+
  '<div class="toolbar"><label>منابع <select data-work-download-scope><option value="selected">کاتالوگ‌های منتخب</option><option value="all">همه منابع تحقیق Work</option></select></label>'+
  '<button type="button" class="btn primary" data-work-download-start>بررسی و دانلود گروهی</button>'+
  '<button type="button" class="btn" data-work-download-stop disabled>توقف</button>'+
  '<button type="button" class="btn" data-work-download-local-scan>بررسی پوشه PDFهای محلی</button>'+
  '<button type="button" class="btn" data-work-download-report>دریافت گزارش</button>'+
  '<button type="button" class="btn" data-work-download-manifest>خروجی فهرست برای دانلودر ویندوز</button>'+
  '<span data-work-download-summary role="status"></span></div>'+
  '<div class="work-download-tablebox"><table><thead><tr><th>شرکت / سند</th><th>منبع</th><th>وضعیت لینک و دانلود</th><th>پیشرفت</th><th>اقدام / Retry</th></tr></thead><tbody>'+renderRows()+'</tbody></table></div>'+
  '<p class="work-download-hint">آبی: PDF به مرورگر تحویل شد، ذخیره روی هارد تأیید نشده. سبز: فایل PDF را واقعاً از پوشه انتخاب‌شده بررسی کردیم. زرد: دسترسی مرورگر به‌دلیل CORS/شبکه مسدود است؛ این الزاماً خرابی لینک نیست. قرمز: خطای واقعی دریافت یا اعتبارسنجی. خاکستری: صفحه ناشر/لینک غیرمستقیم. باز کردن لینک در تب جدید فایل را خودکار در پوشه ذخیره نمی‌کند. برای دانلود مستقیم در ویندوز از ابزار محلی و برای تأیید از دکمه «بررسی پوشه PDFهای محلی» استفاده کنید.</p></div>';
 document.body.appendChild(dialog);workBatchDialog=dialog;
 const scope=dialog.querySelector('[data-work-download-scope]');
 const summary=dialog.querySelector('[data-work-download-summary]');
 const start=dialog.querySelector('[data-work-download-start]');
 const stop=dialog.querySelector('[data-work-download-stop]');
 const stateAt=i=>workLocalFileHandles.has(list[i]?.url)?'local':(results.get(i)||(list[i]?.direct?'pending':'page'));
 const updateSummary=()=>{
  const c={local:0,sent:0,handed:0,blocked:0,failed:0,stopped:0,pending:0,page:0,checking:0};
  list.forEach((x,i)=>{const k=stateAt(i);if(Object.prototype.hasOwnProperty.call(c,k))c[k]++;});
  summary.textContent='PDF تأییدشده در پوشه: '+c.local+' | تحویل مرورگر (تأییدنشده): '+c.sent+' | محدودیت CORS: '+c.blocked+
   ' | خطا: '+c.failed+' | بررسی‌نشده: '+c.pending+' | صفحات ناشر: '+c.page+
   (c.checking?' | در حال دریافت: '+c.checking:'')+(c.stopped?' | متوقف: '+c.stopped:'')+
   (c.handed?' | بازشده در مرورگر: '+c.handed:'');
 };
 const setStatus=(i,message,progress,kind)=>{
  if(kind)results.set(i,kind);
  const row=dialog.querySelector('[data-work-download-row="'+i+'"]');
  if(row){
   row.dataset.workDownloadState=stateAt(i);
   row.querySelector('[data-work-download-status]').textContent=message;
   const bar=row.querySelector('[data-work-download-progress]');
   if(progress==null)bar.removeAttribute('value');
   else bar.value=Math.max(0,Math.min(100,progress));
   const retry=row.querySelector('[data-work-retry]');
   if(retry)retry.hidden=!['blocked','failed','stopped'].includes(stateAt(i));
   const verify=row.querySelector('[data-work-verify]');
   if(verify)verify.disabled=stateAt(i)==='checking';
  }
  updateSummary();
 };
 const updateLocalRows=()=>{
  for(let i=0;i<list.length;i++){
   const x=list[i];
   if(workLocalFileHandles.has(x.url)){
    const source=workLocalFileHandles.get(x.url);
    errors.delete(i);
    setStatus(i,'PDF معتبر در پوشه انتخاب‌شده ('+(source?.name||workResourceFilename(x))+')',100,'local');
   }
  }
  updateSummary();
 };
 const resetRows=()=>{results.clear();errors.clear();dialog.querySelector('tbody').innerHTML=renderRows();updateLocalRows();};
 scope.addEventListener('change',()=>{if(workBatchBusy)return;list=workDownloadAllSources(scope.value==='all');resetRows();});
 stop.addEventListener('click',()=>{
  if(!workBatchBusy||!workBatchAbort)return;
  stop.disabled=true;stop.textContent='در حال توقف…';
  summary.textContent='توقف درخواست شد؛ دریافت جاری لغو می‌شود و منابع باقی‌مانده شروع نخواهند شد.';
  workBatchAbort.abort();
 });
 const onLocalScan=()=>updateLocalRows();
 document.addEventListener('nsp-work-local-scanned',onLocalScan);
 const isPdf=async blob=>{
  if(blob.size<8)throw Error('فایل خالی یا ناقص دریافت شد');
  const head=new Uint8Array(await blob.slice(0,5).arrayBuffer());
  if(String.fromCharCode(...head)!=='%PDF-')throw Error('پاسخ PDF نیست؛ احتمال صفحهٔ خطای ناشر یا ورود');
  if(!(await blob.slice(-4096).text()).includes('%%EOF'))throw Error('پایان PDF یافت نشد؛ فایل ناقص است');
 };
 const fetchPdf=async(x,i,signal,attemptNumber)=>{
  const parsed=new URL(x.url);
  if(parsed.protocol!=='https:')throw Error('لینک HTTPS نیست');
  const controller=new AbortController();
  const aborter=()=>controller.abort();
  if(signal){if(signal.aborted)controller.abort();else signal.addEventListener('abort',aborter,{once:true});}
  let didTimeout=false;
  const timer=setTimeout(()=>{didTimeout=true;controller.abort();},30000);
  try{
   const response=await fetch(parsed.href,{mode:'cors',credentials:'omit',redirect:'follow',signal:controller.signal,cache:'no-store'});
   if(!response.ok){
    const err=Error('HTTP '+response.status);
    err.httpStatus=response.status;throw err;
   }
   const mime=(response.headers.get('Content-Type')||'').toLowerCase();
   if(mime.includes('text/html'))throw Error('این لینک صفحه HTML برگرداند، نه PDF');
   const cap=70*1024*1024,total=Number(response.headers.get('Content-Length'))||0;
   if(total>cap)throw Error('PDF بزرگ‌تر از سقف ۷۰ مگابایت است');
   const chunks=[];let size=0;
   if(response.body&&response.body.getReader){
    const reader=response.body.getReader();
    while(true){
     const packet=await reader.read();
     if(packet.done)break;
     size+=packet.value.length;
     if(size>cap){await reader.cancel();throw Error('دریافت بیش از سقف ۷۰ مگابایت شد');}
     chunks.push(packet.value);
     setStatus(i,'تلاش '+attemptNumber+': '+(size/1048576).toFixed(2)+' MB'+(total?' / '+(total/1048576).toFixed(2)+' MB':''),total?Math.min(99,100*size/total):null,'checking');
    }
   }else{
    const buf=await response.arrayBuffer();size=buf.byteLength;
    if(size>cap)throw Error('دریافت بیش از سقف ۷۰ مگابایت شد');
    chunks.push(buf);
   }
   if(total&&!response.headers.get('Content-Encoding')&&size!==total)throw Error('حجم دریافت ناقص است');
   const blob=new Blob(chunks,{type:'application/pdf'});
   await isPdf(blob);
   return {blob,size};
  }catch(e){
   if(didTimeout&&e?.name==='AbortError'&&!signal?.aborted){
    const timeoutErr=Error('پاسخ ناشر بیش از ۳۰ ثانیه طول کشید');timeoutErr.timedOut=true;throw timeoutErr;
   }
   throw e;
  }finally{
   clearTimeout(timer);
   if(signal)signal.removeEventListener('abort',aborter);
  }
 };
 const pause=(ms,signal)=>new Promise(resolve=>{
  if(signal?.aborted){resolve();return;}
  let timer;
  const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve();};
  timer=setTimeout(done,ms);
  signal?.addEventListener('abort',done,{once:true});
 });
 const processOne=async(i,signal)=>{
  const x=list[i];if(!x||!x.direct)return;
  const attempts=3;
  for(let n=1;n<=attempts;n++){
   if(signal?.aborted){setStatus(i,'متوقف شد؛ فایلی تحویل داده نشد',0,'stopped');return;}
   setStatus(i,'در حال بررسی لینک و دریافت، تلاش '+n+' از '+attempts,null,'checking');
   try{
    const {blob,size}=await fetchPdf(x,i,signal,n);
    if(signal?.aborted){setStatus(i,'متوقف شد؛ فایل تحویل داده نشد',0,'stopped');return;}
    const objectUrl=URL.createObjectURL(blob);
    try{
     const link=document.createElement('a');link.href=objectUrl;link.download=workResourceFilename(x);
     document.body.appendChild(link);link.click();link.remove();
    }finally{setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);}
    errors.delete(i);
    setStatus(i,'PDF معتبر ('+(size/1048576).toFixed(2)+' MB) به دانلود مرورگر تحویل شد؛ ذخیره روی دیسک تأیید نشده است',100,'sent');
    return;
   }catch(e){
    if(signal?.aborted){setStatus(i,'توقف به درخواست کاربر؛ فایل ثبت نشد',0,'stopped');return;}
    const msg=String(e?.message||e);
    const blocked=e instanceof TypeError||/Failed to fetch|NetworkError|Load failed|CORS/i.test(msg);
    const retryable=e?.timedOut||e?.httpStatus===429||e?.httpStatus>=500;
    if(retryable&&n<attempts){
     setStatus(i,'خطای موقت: '+msg.slice(0,85)+'؛ تلاش خودکار بعدی ('+(n+1)+'/'+attempts+')',0,'checking');
     await pause(Math.min(n*1500,3500),signal);
     continue;
    }
    errors.set(i,msg);
    setStatus(i,(blocked?'دسترسی مرورگر با CORS/شبکه مسدود شد؛ برای دانلود از ابزار ویندوز استفاده کنید':('ناموفق: '+msg.slice(0,125)))+
     ' — «تلاش مجدد» فقط همان درخواست مرورگر را تکرار می‌کند.',0,blocked?'blocked':'failed');
    return;
   }
  }
 };
 const runIndices=async indices=>{
  if(workBatchBusy)return;
  workBatchBusy=true;workBatchAbort=new AbortController();
  start.disabled=true;stop.disabled=false;scope.disabled=true;
  try{
   for(const i of indices){
    if(workBatchAbort.signal.aborted)break;
    if(!list[i]?.direct||['sent','local'].includes(stateAt(i)))continue;
    await processOne(i,workBatchAbort.signal);
   }
  }finally{
   workBatchBusy=false;workBatchAbort=null;start.disabled=false;stop.disabled=true;stop.textContent='توقف';scope.disabled=false;
   updateSummary();
  }
 };
 dialog.addEventListener('click',e=>{
  const browser=e.target.closest('[data-work-browser]');
  if(browser){
   const i=Number(browser.getAttribute('data-work-browser'));
   if(Number.isInteger(i)&&list[i]){
    setStatus(i,'لینک رسمی در مرورگر باز شد؛ ذخیره‌شدن فایل هنوز مشخص نیست',null,'handed');
   }
   return;
  }
  const one=e.target.closest('[data-work-verify],[data-work-retry]');
  if(one){const i=Number(one.getAttribute('data-work-verify')??one.getAttribute('data-work-retry'));
   if(Number.isInteger(i)&&list[i])runIndices([i]);
  }
 });
 start.addEventListener('click',()=>runIndices(list.map((_,i)=>i)));
 dialog.querySelector('[data-work-download-local-scan]').addEventListener('click',()=>workConnectLocalFolder());
 const saveJson=(filename,payload)=>{
  const file=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 };
 dialog.querySelector('[data-work-download-report]').addEventListener('click',()=>{
  saveJson('NSP_Work_Download_Report.json',{
   app:'NSP Portfolio Builder',createdAt:new Date().toISOString(),
   note:'local means a PDF was verified by scanning files selected from the folder; sent is only a browser handoff, not a confirmed disk save.',
   resources:list.map((x,i)=>({company:x.company,title:x.title,url:x.url,filename:workResourceFilename(x),
    status:stateAt(i),error:errors.get(i)||null}))
  });
 });
 dialog.querySelector('[data-work-download-manifest]').addEventListener('click',()=>{
  saveJson('NSP_Research_Download_Manifest.json',{
   app:'NSP Portfolio Builder',schema:'nsp-research-download-manifest-v1',
   createdAt:new Date().toISOString(),resources:list.map(x=>({
    ordinal:x.ordinal,company:x.company,title:x.title,url:x.url,direct:x.direct,filename:workResourceFilename(x)
   }))
  });
 });
 dialog.querySelector('[data-work-download-close]').addEventListener('click',()=>{
  if(workBatchBusy){summary.textContent='برای بستن ابتدا «توقف» را بزنید.';return;}
  document.removeEventListener('nsp-work-local-scanned',onLocalScan);
  dialog.close();dialog.remove();workBatchDialog=null;
 });
 dialog.addEventListener('cancel',e=>{if(workBatchBusy)e.preventDefault();else{document.removeEventListener('nsp-work-local-scanned',onLocalScan);dialog.remove();workBatchDialog=null;}});
 updateSummary();updateLocalRows();dialog.showModal();
}

/* NSP Feature Library v259. Source: Portfolio Instruction/feature.json;
   feature.js is its lossless, local-file-compatible mirror. */
let workFeatureData = (window.NSP_FEATURE_LIBRARY && Array.isArray(window.NSP_FEATURE_LIBRARY.catalogs)) ? window.NSP_FEATURE_LIBRARY : null;
let workFeatureSelectedId = '';
let workFeatureFilterText = '';
let workFeatureOrigin = workFeatureData ? 'feature.js (آفلاین)' : 'بارگذاری نشده';
let workFeatureFetchAttempted = false;
const workFeatureReviewKey = 'nsp-portfolio-feature-review-v1';
let workFeatureReviews = {};
try { workFeatureReviews = JSON.parse(localStorage.getItem(workFeatureReviewKey) || '{}') || {}; } catch(e) { workFeatureReviews = {}; }
function workFeatureValid(data){
 return !!(data && data.schema === 'nsp-portfolio-feature-library-v1' && Array.isArray(data.categories) &&
  Array.isArray(data.catalogs) && data.catalogs.every(x => x && typeof x.company === 'string' &&
   Array.isArray(x.features) && Array.isArray(x.images)));
}
function workFeatureFind(id){
 for(const c of workFeatureData?.catalogs || []){
  const f=c.features.find(x=>x.id===id);
  if(f)return {catalog:c,feature:f};
 }
 return null;
}
async function workFeatureTryFetch(){
 if(workFeatureFetchAttempted || !/^https?:$/.test(location.protocol))return;
 workFeatureFetchAttempted=true;
 try{
  const res=await fetch('./Portfolio%20Instruction/feature.json',{cache:'no-store'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json();
  if(!workFeatureValid(data))throw Error('ساختار feature.json معتبر نیست');
  workFeatureData=data;workFeatureOrigin='feature.json (نسخهٔ اصلی)';
  if(!workFeatureFind(workFeatureSelectedId))workFeatureSelectedId='';
  const dest=document.getElementById('work-feature-content');
  if(dest)dest.innerHTML=workFeatureBrowser();
 }catch(e){
  const status=document.getElementById('work-feature-source-status');
  if(status)status.textContent=(workFeatureData?'نمایش نسخهٔ آفلاین؛ ':'داده بارگذاری نشد؛ ')+'دسترسی به JSON: '+String(e.message||e);
 }
}
function workFeatureKindLabel(f){
 const kinds={slogan:'شعار',feature:'قابلیت',design_idea:'ایدهٔ بصری',quantitative_evidence:'جدول / شاخص',evidence:'شواهد',architecture:'معماری',integration:'یکپارچگی'};
 return kinds[f.item_type] || f.item_type || 'نکته';
}
function workFeatureStatusLabel(f){
 const s=String(f.nsp_status||'');
 if(s.includes('source_only'))return 'فقط منبع Honeywell؛ قابل انتساب به NSP نیست';
 if(s.includes('approved') || s.includes('temporary_headline'))return 'جهت محتوایی بررسی شده؛ قابلیت فنی نیازمند تأیید';
 return 'ایدهٔ پیشنهادی؛ پشتیبانی NSP تأیید نشده';
}
function workFeatureTreeHTML(){
 if(!workFeatureValid(workFeatureData))return '<p class="work-feature-empty">فایل feature.js کنار index.html پیدا نشد. پوشهٔ «Portfolio Instruction» را همراه HTML نگه دارید یا با دکمهٔ «ورود JSON» فایل را انتخاب کنید.</p>';
 const term=workFeatureFilterText.trim().toLocaleLowerCase();
 let found=0;
 const parts=workFeatureData.catalogs.map(c=>{
  const cats=workFeatureData.categories.map(cat=>{
   const filtered=c.features.filter(f=>f.category_id===cat.category_id && (!term || [f.keyword_or_phrase_en,f.meaning_fa,f.source_heading_en,f.capability_or_claim_fa,cat.title_fa,c.company,c.title,c.filename].some(v=>String(v||'').toLocaleLowerCase().includes(term))));
   if(!filtered.length)return '';
   found+=filtered.length;
   const buttons=filtered.map(f=>{
    const active=f.id===workFeatureSelectedId?' active':'';
    return `<button type="button" class="work-feature-node${active}" data-feature-id="${esc(f.id)}" title="${esc(f.meaning_fa)}"><span class="work-feature-item-title">${esc(f.meaning_fa||f.keyword_or_phrase_en)}</span><small dir="ltr">${esc(f.keyword_or_phrase_en)} · P.${Number(f.page)||'?'}</small></button>`;
   }).join('');
   const selected=filtered.some(f=>f.id===workFeatureSelectedId);
   return `<details class="work-feature-category" ${term||selected?'open':''}><summary>${esc(cat.title_fa)} <span>${filtered.length.toLocaleString('fa-IR')}</span></summary><div class="work-feature-nodes">${buttons}</div></details>`;
  }).join('');
  if(!cats)return '';
  return `<details class="work-feature-catalog" open><summary><b dir="ltr">${esc(c.company)}</b><small>${esc(c.title)} · ${c.features.length.toLocaleString('fa-IR')} نکته</small></summary><div class="work-feature-catalog-inner"><div class="work-feature-file">${esc(c.filename)}</div>${cats}</div></details>`;
 }).join('');
 return parts || `<p class="work-feature-empty">هیچ موردی برای «${esc(workFeatureFilterText)}» پیدا نشد.</p>`;
}
function workFeatureTableHTML(c,f){
 const ids=new Set(f.quantitative_table_ids||[]);
 const tables=(c.tables||[]).filter(t=>ids.has(t.id));
 return tables.map(t=>`<section class="work-feature-quant"><h4>${esc(t.title_fa||t.title_en)}</h4><p>${esc(t.metric_fa||'')}</p><div class="work-feature-table-scroll"><table><thead><tr><th>نوع سیستم / Honeywell</th><th>ساختار</th><th>کاهش زمان کارکرد HVAC</th></tr></thead><tbody>${(t.rows||[]).map(r=>`<tr><td dir="ltr">${esc(r.system_en)}</td><td dir="ltr">${esc(r.configuration_en)}</td><td dir="ltr"><b>${esc(r.display_range)}</b></td></tr>`).join('')}</tbody></table></div><p class="work-feature-footnote" dir="ltr">${esc(t.footnote_en||'')}</p><p class="work-feature-warning">اعداد مربوط به Honeywell است؛ درصد صرفه‌جویی برق یا عملکرد اثبات‌شدهٔ NSP نیست.</p></section>`).join('');
}
function workFeatureImagesHTML(c,f){
 const images=(c.images||[]).filter(a=>(f.image_ids||[]).includes(a.id));
 if(!images.length)return '';
 return `<section class="work-feature-images"><h4>تصویر استخراج‌شده از PDF</h4>${images.map(a=>{
  const path=String(a.path||'');
  const safe=/^Portfolio Instruction\/assets\/[a-z0-9-]+\.webp$/.test(path)?'./'+encodeURI(path):'';
  return safe?`<figure><img src="${esc(safe)}" alt="${esc(a.caption_fa)}" loading="lazy"/><figcaption>${esc(a.caption_fa)} · صفحهٔ ${Number(a.page)}</figcaption></figure>`:'';
 }).join('')}</section>`;
}
function workFeatureDetailHTML(match){
 if(!match)return '<div class="work-feature-empty">یکی از نکته‌ها را از درخت سمت راست انتخاب کنید.</div>';
 const {catalog:c,feature:f}=match;
 const review=workFeatureReviews[f.id]||{};
 const levels={unreviewed:'بررسی نشده',selected:'برای طراحی NSP مناسب است',needs_validation:'نیازمند بررسی فنی',rejected:'فعلاً استفاده نشود'};
 const options=Object.entries(levels).map(([k,label])=>`<option value="${k}"${(review.decision||'unreviewed')===k?' selected':''}>${label}</option>`).join('');
 const pdfLink=/^https:\/\//.test(c.source_pdf_url||'')?`${c.source_pdf_url}#page=${Number(f.page)||1}`:'';
 return `<article class="work-feature-detail">
  <div class="work-feature-meta"><b>${esc(c.company)} / ${esc(c.title)}</b><span>صفحهٔ ${Number(f.page)||'?'} از ${Number(c.page_count)||'?'}</span><span>${esc(workFeatureKindLabel(f))}</span></div>
  <h3>${esc(f.meaning_fa || f.keyword_or_phrase_en)}</h3><div class="work-feature-heading" dir="ltr">${esc(f.keyword_or_phrase_en||'')}</div>
  <p class="work-feature-status">${esc(workFeatureStatusLabel(f))}</p>
  <div class="work-feature-parallel">
   <section><h4>متن انگلیسی کاتالوگ</h4><div class="work-feature-source-en" dir="ltr">${esc(f.source_text_en||'')}</div></section>
   <section><h4>ترجمه و توضیح فارسی</h4><div class="work-feature-source-fa">${esc(f.translation_fa||f.meaning_fa||'')}</div></section>
  </div>
  ${workFeatureTableHTML(c,f)}
  ${workFeatureImagesHTML(c,f)}
  <section class="work-feature-nsp"><h4>برداشت پیشنهادی برای NSP</h4><p>${esc(f.capability_or_claim_fa||'')}</p><p><b>جایگاه پیشنهادی:</b> ${esc(f.nsp_proposed_location||'نامشخص')}</p><p class="work-feature-warning">${esc(f.nsp_validation_warning||'')}</p></section>
  <div class="work-feature-sourcelink"><b>منبع:</b> ${esc(c.filename)}، صفحه ${Number(f.page)||'?'} ${pdfLink?`· <a href="${esc(pdfLink)}" target="_blank" rel="noopener noreferrer">مشاهدهٔ صفحه در PDF رسمی</a>`:''}</div>
  <section class="work-feature-review"><h4>تصمیم و یادداشت بررسی من</h4><label>وضعیت مرور
   <select id="work-feature-review-choice">${options}</select></label>
   <label>یادداشت / نتیجه‌گیری<textarea id="work-feature-review-note" rows="3" placeholder="برای مثال: مناسب برای صفحه انرژی؛ ارقام NSP نیاز به آزمون دارند">${esc(review.note||'')}</textarea></label>
   <div class="toolbar"><button type="button" class="btn primary" onclick="workFeatureSaveReview()">ثبت نظر این مورد</button><span id="work-feature-review-feedback" class="muted">${review.updatedAt?'آخرین ثبت: '+esc(review.updatedAt):'هنوز نظری ثبت نشده است'}</span></div>
  </section>
 </article>`;
}
function workFeatureBrowser(){
 if(!workFeatureSelectedId && workFeatureData?.catalogs?.[0]?.features?.length)workFeatureSelectedId=workFeatureData.catalogs[0].features[0].id;
 const count=(workFeatureData?.catalogs||[]).reduce((n,c)=>n+(c.features?.length||0),0);
 return `<div class="work-feature-top"><p>از شرکت، کاتالوگ و دسته‌بندی وارد هر قابلیت شوید. متن اصلی، ترجمه، جدول یا تصویر مستند و محل استفادهٔ احتمالی در NSP در پنل مقابل نمایش داده می‌شود.</p>
  <div class="toolbar"><label class="work-feature-json-upload btn">ورود فایل feature.json<input type="file" hidden accept=".json,application/json" onchange="workFeatureImportJSON(this)"></label><button type="button" class="btn" onclick="workFeatureExportSummary()">دریافت جمع‌بندی تصمیم‌ها</button><span id="work-feature-source-status" class="muted">منبع: ${esc(workFeatureOrigin)} · ${count.toLocaleString('fa-IR')} نکته</span></div></div>
  <div class="work-feature-layout"><aside class="work-feature-tree-panel"><label>جست‌وجو در عنوان و محتوای دسته‌ها<input type="search" value="${esc(workFeatureFilterText)}" placeholder="شعار، انرژی، PMS، نرم‌افزار..." oninput="workFeatureFilterChange(this.value)"></label><div id="work-feature-tree" onclick="workFeatureTreeClick(event)">${workFeatureTreeHTML()}</div></aside><div id="work-feature-detail-target" class="work-feature-detail-panel">${workFeatureDetailHTML(workFeatureFind(workFeatureSelectedId))}</div></div>`;
}
function workFeatureTreeClick(event){
 const btn=event.target.closest('button[data-feature-id]');
 if(!btn)return;
 const id=btn.getAttribute('data-feature-id');
 if(workFeatureFind(id))workFeatureSelect(id);
}
function workFeatureSelect(id){
 const match=workFeatureFind(id);if(!match)return;
 workFeatureSelectedId=id;
 document.querySelectorAll('#work-feature-tree button[data-feature-id]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-feature-id')===id));
 const panel=document.getElementById('work-feature-detail-target');
 if(panel){panel.innerHTML=workFeatureDetailHTML(match);panel.scrollTop=0;}
}
function workFeatureFilterChange(v){
 workFeatureFilterText=String(v||'');
 const tree=document.getElementById('work-feature-tree');if(tree)tree.innerHTML=workFeatureTreeHTML();
}
function workFeatureSaveReview(){
 const id=workFeatureSelectedId,match=workFeatureFind(id);if(!match)return;
 const choice=document.getElementById('work-feature-review-choice')?.value;
 const note=document.getElementById('work-feature-review-note')?.value||'';
 if(!['unreviewed','selected','needs_validation','rejected'].includes(choice))return;
 const timestamp=new Date().toISOString();
 const next={...workFeatureReviews,[id]:{decision:choice,note:note.slice(0,10000),updatedAt:timestamp}};
 try{localStorage.setItem(workFeatureReviewKey,JSON.stringify(next));workFeatureReviews=next;
  const feedback=document.getElementById('work-feature-review-feedback');if(feedback)feedback.textContent='در همین مرورگر ثبت شد';
 }catch(e){alert('امکان ذخیره در مرورگر وجود ندارد. برای حفظ یادداشت‌ها از تنظیمات مرورگر بررسی کنید.');}
}
function workFeatureExportSummary(){
 const selected=Object.entries(workFeatureReviews).map(([id,decision])=>{
  const match=workFeatureFind(id);if(!match)return null;
  return {source_id:id,company:match.catalog.company,catalog:match.catalog.title,source_file:match.catalog.filename,page:match.feature.page,category_id:match.feature.category_id,keyword_en:match.feature.keyword_or_phrase_en,meaning_fa:match.feature.meaning_fa,...decision};
 }).filter(Boolean);
 const data={schema:'nsp-portfolio-feature-review-v1',createdAt:new Date().toISOString(),source:'Portfolio Instruction/feature.json',decisions:selected,summary:{reviewed:selected.filter(x=>x.decision!=='unreviewed').length,selected:selected.filter(x=>x.decision==='selected').length,pendingValidation:selected.filter(x=>x.decision==='needs_validation').length}};
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='NSP_Feature_Review_Summary.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function workFeatureImportJSON(input){
 const file=input.files?.[0];if(!file)return;
 try{
  if(file.size>5*1024*1024)throw Error('حجم فایل بیش از پنج مگابایت است');
  const obj=JSON.parse(await file.text());if(!workFeatureValid(obj))throw Error('ساختار feature.json سازگار نیست');
  workFeatureData=obj;workFeatureOrigin='JSON انتخاب‌شده از دستگاه';workFeatureSelectedId='';workFeatureFilterText='';
  const root=document.getElementById('work-feature-content');if(root)root.innerHTML=workFeatureBrowser();
 }catch(e){alert('خواندن feature.json ممکن نشد: '+String(e.message||e));}finally{input.value='';}
}
function library(){
  const firms=workResearchIndex();
  const totalSources=firms.reduce((n,f)=>n+f.docs.size,0);
  const verified=workResearchCatalogAll.filter(x=>x.status==="reviewed"||x.status==="partial");
  const resourceLink=(url,label)=>/^https:\/\//i.test(url||"")?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:"";
  const companyCards=firms.map(f=>{
    const researchItems=workResearchCatalogAll.filter(x=>x.company_id===f.id);
    const sources=[...f.docs].map(([id,url])=>`<li>${resourceLink(url,id+" · "+(/\.pdf(?:[?#]|$)/i.test(url)?"PDF":"صفحه رسمی"))}</li>`).join("");
    const catalogExtra=researchItems.map(x=>'<tr><td><strong>'+esc(x.title)+'</strong></td><td>'+esc(x.date)+'</td><td>'+esc(x.kind)+'</td><td>'+resourceLink(x.url,'دریافت آنلاین')+(x.sourcePage&&x.sourcePage!==x.url?' · '+resourceLink(x.sourcePage,'صفحه ناشر'):'')+'</td><td>'+(workLocalFileHandles.has(x.url)?'<button type="button" class="btn" data-work-local-download="'+esc(x.url)+'">دریافت داخلی</button>':'<span class="muted">موجود نیست</span>')+'</td></tr>').join('');
    const catalogTable=catalogExtra?'<div class="work-catalog-scroll"><table class="work-catalog-grid"><thead><tr><th>نام کاتالوگ</th><th>سال</th><th>نوع</th><th>دانلود آنلاین</th><th>دانلود داخلی</th></tr></thead><tbody>'+catalogExtra+'</tbody></table></div>':'<p class="muted">منبع تکمیلی هنوز بررسی نشده؛ منابع تحقیق اصلی را باز کنید.</p>';
    return `<details class="work-firm" data-work-firm="${esc((f.name+" "+f.sections.map(s=>s.title).join(" ")).toLocaleLowerCase())}"><summary><b dir="ltr">${esc(f.name)}</b><span>${f.sections.length} سکشن · ${f.docs.size} منبع ثبت‌شده ${researchItems.length?"· "+researchItems.length+" منبع تکمیلی":""}</span></summary><div class="work-firm-inner"><p><strong>سکشن‌های مرتبط:</strong> ${f.sections.map(s=>esc(s.title)).join(" · ")}</p><details class="work-primary-sources"><summary>منابع اصلی تحقیق Work (${f.docs.size} لینک)</summary><ul class="work-links">${sources}</ul></details><h4>کاتالوگ‌ها و منابع تکمیلی</h4>${catalogTable}</div></details>`;
  }).join("");
  const sectionCards=research.sections.map(s=>`<details class="work-firm"><summary><b>${esc(s.title_fa)}</b><span>${esc(s.priority)} · ${(s.references||[]).length} شرکت</span></summary><div class="work-firm-inner"><p>${esc(s.goal_fa)}</p><p><strong>ایده چیدمان تحقیق:</strong> ${esc(s.page_template_fa)}</p><p class="muted">اطلاعات موردنیاز NSP: ${esc(s.required_nsp_information_fa)}</p>${(s.references||[]).map(r=>`<div class="work-section-source"><b dir="ltr">${esc(r.company)}</b> ${(r.documents||[]).map(d=>resourceLink(d.url,d.source_id)).join(" · ")}</div>`).join("")}</div></details>`).join("");
  const ideas=workResearchCatalogAll.map(x=>`<article class="work-idea"><div class="work-idea-header"><strong dir="ltr">${esc(firms.find(f=>f.id===x.company_id)?.name||x.company_id)}</strong><span>${x.status==="reviewed"?"بازبینی بصری انجام‌شده":x.status==="partial"?"بررسی مقدماتی":"نیازمند بازبینی تصویری"}</span></div><h3>${esc(x.title)}</h3><p class="muted">${esc(x.kind)} · ${esc(x.date)} · ${esc(x.page)}</p><p>${esc(x.idea)}</p><p><strong>الگوی اختصاصی پیشنهادی NSP:</strong> ${esc(x.suggested)}</p><p>${resourceLink(x.url,/\.pdf(?:[?#]|$)/i.test(x.url)?"بازکردن PDF رسمی":"صفحه دانلود ناشر")}${x.sourcePage?" · "+resourceLink(x.sourcePage,"صفحه مرجع"):""}</p></article>`).join("");
  const tab=(id,title)=>`<button type="button" class="btn ${workResearchMode===id?"primary":""}" onclick="workResearchSwitch('${id}')">${esc(title)}</button>`;
  return `<section class="work-research"><style>
  .work-research{max-width:1200px}.work-research .work-note{line-height:2;margin:8px 0 14px;color:#496172}
  .work-research .work-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 16px}
  .work-research .work-stats{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 14px}
  .work-research .work-stats span{border:1px solid #d6e2eb;background:#f5f9fc;border-radius:8px;padding:7px 12px;color:#23516a}
  .work-research .work-firm{border:1px solid #dde6ec;border-radius:9px;margin:8px 0;background:#fff;overflow:hidden}
  .work-research .work-firm[hidden]{display:none!important}.work-research .work-firm>summary{cursor:pointer;padding:14px;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
  .work-research .work-firm>summary span{color:#61798c;font-size:12px}.work-research .work-firm-inner{border-top:1px solid #e5edf3;padding:12px 16px;line-height:1.9}
  .work-research .work-two-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}
  .work-research .work-links{padding-right:22px;line-height:2}.work-research .work-links li{overflow-wrap:anywhere;margin-bottom:5px}
  .work-research .work-primary-sources{margin:8px 0 15px;padding:10px 14px;border:1px solid #dce8ea;border-radius:7px;background:#f7fafb}
  .work-research .work-primary-sources>summary{cursor:pointer;font-weight:600}
  .work-research .work-catalog-scroll{max-width:100%;overflow-x:auto;border:1px solid #dde7eb;border-radius:7px}
  .work-research .work-catalog-grid{width:100%;min-width:680px;border-collapse:collapse;text-align:right;font-size:12px}
  .work-research .work-catalog-grid th,.work-research .work-catalog-grid td{padding:9px 11px;text-align:right;border-bottom:1px solid #e1ebee;vertical-align:middle}
  .work-research .work-catalog-grid th{font-weight:700;background:#eef5f6;white-space:nowrap}
  .work-research .work-catalog-grid tr:nth-child(even){background:#fbfdfe}
  .work-research .work-catalog-grid .btn{font-size:11px;padding:5px 8px;white-space:nowrap}
  .work-research a{color:#087b80;text-decoration:underline;text-underline-offset:3px}
  .work-research .work-ideas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .work-research .work-idea{background:#fff;border:1px solid #dce6ed;border-radius:10px;padding:15px;line-height:1.9}
  .work-research .work-idea h3{font-size:16px;margin:10px 0 4px}
  .work-research .work-idea-header{display:flex;justify-content:space-between;gap:12px;align-items:center}
  .work-research .work-idea-header span{font-size:11px;color:#61798c}
  .work-research .work-section-source{padding:7px 0;border-top:1px solid #edf1f4;overflow-wrap:anywhere}
  .work-research input[type=search]{width:min(100%,500px);padding:10px 12px;border:1px solid #b8cbd6;border-radius:8px;margin-bottom:8px}
  @media(max-width:750px){.work-research .work-two-cols,.work-research .work-ideas{grid-template-columns:1fr}}
  </style><h2>کتابخانه تحقیق Work</h2><p class="work-note">همان دادهٔ پژوهشی داخل فایل HTML؛ تمام سکشن‌ها و شرکت‌های مرجع بدون حذف منابع اصلی. منابع زیر صرفاً برای تحلیل و طراحی تمپلیت اختصاصی NSP هستند؛ PDF شرکت‌ها در مخزن کپی نشده‌اند. <a href="https://github.com/comboci/NSP-Portfolio-Builder/blob/main/project%20evolution/research-catalogs/reference-index.pdf" target="_blank" rel="noopener noreferrer">بازکردن PDF فهرست منابع</a></p>
  <div class="work-stats"><span>${research.sections.length} سکشن</span><span>${firms.length} شرکت مرجع</span><span>${totalSources} لینک منحصربه‌فرد</span><span>${workResearchCatalogAll.length} مورد منتخب برای مطالعه</span></div>
  <nav class="work-tabs" aria-label="نمای کتابخانه تحقیق">${tab("companies","شرکت‌ها و کاتالوگ‌ها")}${tab("sections","سکشن‌ها و منابع تحقیق")}${tab("inspiration","ایده‌های طراحی صفحات")}</nav>
  <div class="toolbar"><button type="button" class="btn primary" onclick="workDownloadOpen()">بررسی لینک‌ها و دانلود گروهی PDF</button><span class="muted">بدون انتخاب پوشه؛ دریافت PDF با نوار پیشرفت، گزارش خطا و Retry واقعی. ذخیرهٔ نهایی تابع تنظیمات مرورگر است.</span></div>
  ${workResearchMode==="companies"?`<label>جست‌وجوی شرکت یا سکشن <input type="search" placeholder="نام شرکت یا موضوع" oninput="workResearchFilter(this.value)"></label><div>${companyCards}</div>`:workResearchMode==="sections"?`<div>${sectionCards}</div>`:`<div id="work-feature-content">${workFeatureBrowser()}</div>`}
  </section>`;
}
function preview(){return `<h2 class="no-print">پیش‌نمایش کل سند</h2><div class="toolbar no-print"><button class="btn primary" onclick="printAll()">چاپ A4 / ذخیره PDF</button></div><div class="panel print-zone">${state.pages.map((p,i)=>paper(p,i+1)).join('')}</div>`}function printAll(){alert('موتور بررسی چاپ هنوز آماده نیست.');return false;}function v59ChangeTitle(value){const previousTitle=state.title;state.title=value;if(!save()){state.title=previousTitle;render();alert('تغییر عنوان سند ذخیره نشد؛ عنوان قبلی بازگردانده شد.');}}function settingsView(){return `<h2>تنظیمات و پشتیبان‌گیری</h2><div class="panel"><label>عنوان سند</label><input style="width:100%" value="${esc(state.title)}" onchange="v59ChangeTitle(this.value)"><div class="toolbar"><button class="btn primary" onclick="download()">دریافت فایل پروژه JSON</button><button class="btn danger" onclick="reset()">بازنشانی نسخه آزمایشی</button></div><p class="note">${window.V13?.storageBackend==='sqlite'||window.V13?.storageBackend==='sqlserver'?'تغییرات پروژه در پایگاه داده روی سرور ذخیره می‌شوند. برای انتقال پروژه، خروجی ZIP یا JSON بگیرید.':'وضعیت ذخیره‌سازی را در نوار پایین بررسی کنید. برای انتقال پروژه، خروجی ZIP یا JSON بگیرید.'}</p></div>`}async function download(){
 v13SyncPages();
 try{
  return await v237SaveBackupJSON({app:'NSP Portfolio Builder',appVersion:window.V13.appVersion,
   schemaVersion:2,version:window.V13.appVersion,state:v13Copy(state)},
   'NSP_Portfolio_Project_V'+window.V13.appVersion+'.json');
 }catch(error){alert('ذخیره JSON انجام نشد: '+String(error?.message||error));return false;}
}
let importData;
function reset(){if(!confirm('تمام داده‌های فعلی برنامه بازنشانی شوند؟'))return;state=v13NormalizeProject(initialProjectData());v13ResetEditorContext(true);selected=state.pages[0]?.id;window.V13.saveBlocked=false;window.V13.startupNotice='';save();render()}render();

/* Version 4: independent A4 design layer, adapted from NSPOffice Designer Lab's
   object geometry, lock and command-history concepts; no NSPOffice runtime dependency. */
let visualSelected=null,visualHistory={past:[],future:[]},visualDrag=null;
const visualClone=x=>JSON.parse(JSON.stringify(x));
const visualObjects=p=>Array.isArray(p.visualObjects)?p.visualObjects:(p.visualObjects=[]);
const visualObj=()=>visualObjects(page()).find(x=>x.id===visualSelected);
const visualClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function visualCommit(before){const after=visualClone(visualObjects(page()));if(JSON.stringify(before)===JSON.stringify(after))return;visualHistory.past.push(before);if(visualHistory.past.length>50)visualHistory.past.shift();visualHistory.future=[];save()}
function visualAdd(type){const p=page();if(!p||p.contentLocked)return;const before=visualClone(visualObjects(p));const o={id:uid(),type,name:type==='text'?'متن جدید':type==='circle'?'دایره جدید':type==='line'?'خط جدید':'مستطیل جدید',x:80,y:110,w:type==='circle'?110:type==='line'?220:220,h:type==='circle'?110:type==='line'?3:75,text:type==='text'?'متن نمونه':'',fontSize:20,color:'#152638',background:type==='text'?'transparent':'#e4f3f3',locked:false,visible:true};visualObjects(p).push(o);visualSelected=o.id;visualCommit(before);render()}
function visualSelect(id){visualSelected=id;render()}
function visualChange(k,v){const p=page(),o=visualObj();if(!o||o.locked||p.contentLocked)return;const before=visualClone(visualObjects(p));if(['x','y','w','h','fontSize'].includes(k)){v=Number(v);if(!Number.isFinite(v))return;v=k==='w'?visualClamp(v,12,595-o.x):k==='h'?visualClamp(v,12,842-o.y):k==='x'?visualClamp(v,0,595-o.w):k==='y'?visualClamp(v,0,842-o.h):visualClamp(v,8,100)}o[k]=v;visualCommit(before);render()}
function visualLock(){const o=visualObj();if(!o||page().contentLocked)return;const before=visualClone(visualObjects(page()));o.locked=!o.locked;visualCommit(before);render()}
function visualDelete(){const p=page(),o=visualObj();if(!o||o.locked||p.contentLocked)return;const before=visualClone(visualObjects(p));p.visualObjects=visualObjects(p).filter(x=>x.id!==o.id);visualSelected=null;visualCommit(before);render()}
function visualUndo(){const p=page();if(!p||p.contentLocked||!visualHistory.past.length)return;visualHistory.future.push(visualClone(visualObjects(p)));p.visualObjects=visualHistory.past.pop();save();render()}
function visualRedo(){const p=page();if(!p||p.contentLocked||!visualHistory.future.length)return;visualHistory.past.push(visualClone(visualObjects(p)));p.visualObjects=visualHistory.future.pop();save();render()}
function visualOpenPage(id){v13SelectPage(id)}
function visual(){return '<p>طراح صفحه در حال آماده‌سازی است.</p>';}
function visualPointerDown(e){const target=e.target.closest('[data-visual-id]');if(!target)return;const id=target.dataset.visualId,o=visualObjects(page()).find(x=>x.id===id);if(!o)return;visualSelected=id;if(o.locked||page().contentLocked){render();return}const canvas=document.getElementById('visualCanvas'),r=canvas.getBoundingClientRect();visualDrag={id,startX:e.clientX,startY:e.clientY,scale:r.width/595,original:visualClone(o),before:visualClone(visualObjects(page())),resize:!!e.target.closest('[data-resize]')};canvas.setPointerCapture(e.pointerId);canvas.addEventListener('pointermove',visualPointerMove);canvas.addEventListener('pointerup',visualPointerEnd,{once:true});canvas.addEventListener('pointercancel',visualPointerEnd,{once:true});e.preventDefault()}
function visualPointerMove(e){if(!visualDrag)return;const d=visualDrag,o=visualObjects(page()).find(x=>x.id===d.id);if(!o)return;const dx=Math.round((e.clientX-d.startX)/d.scale),dy=Math.round((e.clientY-d.startY)/d.scale);if(d.resize){o.w=visualClamp(d.original.w+dx,12,595-o.x);o.h=visualClamp(d.original.h+dy,12,842-o.y)}else{o.x=visualClamp(d.original.x+dx,0,595-o.w);o.y=visualClamp(d.original.y+dy,0,842-o.h)}const el=document.querySelector('[data-visual-id="'+d.id+'"]');if(el){el.style.left=o.x+'px';el.style.top=o.y+'px';el.style.width=o.w+'px';el.style.height=o.h+'px'}}
function visualPointerEnd(e){const canvas=document.getElementById('visualCanvas');canvas?.removeEventListener('pointermove',visualPointerMove);if(visualDrag){visualCommit(visualDrag.before);visualDrag=null}render()}

/* Version 13: section taxonomy, one reusable design per section, independent portfolios. */
const v8Copy=x=>JSON.parse(JSON.stringify(x));
function v8Init(){
 if(!Array.isArray(state.portfolios)){
  state.portfolios=[{id:'portfolio-original',name:state.title||'پورتفولیوی اصلی',pages:state.pages}];
  state.activePortfolioId='portfolio-original';
 }
 if(!state.portfolios.some(x=>x.id===state.activePortfolioId))state.activePortfolioId=state.portfolios[0]?.id||null;
 state.pages=state.portfolios.find(x=>x.id===state.activePortfolioId)?.pages||[];
}
v8Init();
function v8Portfolio(){return state.portfolios.find(x=>x.id===state.activePortfolioId)}
async function v8SelectPortfolio(id){
 const portfolio=state.portfolios.find(p=>p.id===id);
 if(!portfolio||!v329CanMutate())return false;
 const owner=state,previousActive=owner.activePortfolioId,previousPages=owner.pages,previousSelected=selected;
 v13SyncPages();
 owner.activePortfolioId=id;owner.pages=portfolio.pages;selected=owner.pages[0]?.id;
 if(!await v329PersistChange(owner,()=>{owner.activePortfolioId=previousActive;owner.pages=previousPages;selected=previousSelected;v13SyncPages();},{contextChange:true}))return false;
 return v329AfterCommit(owner,()=>v13ResetEditorContext());
}
menuGroups[1][1].unshift(['v76projects','پروژه‌ها']);


/* V78: system-wide templates; only pages, portfolios and imageLibrary are project-specific. */
/* V93 TASK-014: one system-wide live-linked text Style Library. */
function v93Styles(){if(!Array.isArray(state.styleLibrary))state.styleLibrary=[];return state.styleLibrary;}
function v93FindStyle(id){return v93Styles().find(s=>s.id===id)||null;}
function v93StyleUses(id){
 const visited=new WeakSet();let count=0;
 function visit(value){
  if(!value||typeof value!=='object'||visited.has(value))return;
  visited.add(value);
  if(value.styleId===id&&(value.type==='text'||value.type==null))count++;
  for(const [field,child] of Object.entries(value)){
   if(['styleLibrary','globalTemplates','imageLibrary','globalImageLibrary'].includes(field))continue;
   visit(child);
  }
 }
 visit(state);
 // Include editor drafts, Undo/Redo transitions and the current project's clipboard.
 visit(window.V13.mediaContext?.references?.());
 return count;
}
function v93StyleLibraryView(){
 const cards=v93Styles().map(s=>{
  const uses=v93StyleUses(s.id),attr='data-v93-style="'+esc(s.id)+'"';
  const pf=(state.portfolios||[]).find(p=>p.id===state.activePortfolioId),pending=vGeStaleStyleFlows(pf,s.id).length;
  function field(label,key,value,type){
   return '<div><label>'+label+'</label><input '+attr+' data-v93-field="'+key+'" value="'+esc(value)+'" type="'+(type||'text')+'"'+(type==='number'?' min="6" max="200"':'')+'>'+
     (key==='fontFamily'?window.NspFontPicker.button(false):'')+'</div>';
  }
  return '<article class="panel v93-style-card"><div class="v93-style-grid">'+
   field('نام استایل','name',s.name)+field('فونت','fontFamily',s.fontFamily)+
   field('اندازه (px)','fontSize',s.fontSize,'number')+field('رنگ','color',s.color,'color')+
   '<div><label>ضخامت</label><select '+attr+' data-v93-field="fontWeight"><option value="normal" '+(s.fontWeight==='normal'?'selected':'')+'>معمولی</option><option value="bold" '+(s.fontWeight==='bold'?'selected':'')+'>ضخیم</option></select></div></div>'+
   '<div class="toolbar"><span class="muted">متن‌های متصل: '+uses+' · تغییرات در همه پروژه‌ها جاری می‌شود.</span>'+
   '<button class="btn" type="button" data-ge13-layout-style="'+esc(s.id)+'" '+(vGeStyleBatch?'disabled':'')+'>بازآرایی Auto Layout همهٔ پورتفولیوهای پروژهٔ باز</button>'+
   (pending?'<button class="btn" type="button" data-ge27-reflow-style="'+esc(s.id)+'" '+(vGeStyleBatch?'disabled':'')+'>بازآرایی پورتفولیوی فعال ('+pending+')</button>':'')+
   '<button class="btn danger" type="button" data-v93-delete="'+esc(s.id)+'" '+(uses?'disabled title="ابتدا اتصال متن‌ها را بردارید"':'')+'>حذف</button></div></article>';
 }).join('');
 return '<section class="v93-style-library"><h2>کتابخانه استایل مرکزی</h2>'+
  '<p class="muted">استایل‌های مشترک برای همه پروژه‌ها و قالب‌ها؛ متن‌های متصل رنگ، فونت، اندازه و ضخامت را مستقیماً از اینجا می‌خوانند. ابعاد و موقعیت عنصر مستقل باقی می‌مانند.</p>'+
  '<div class="panel"><h3>استایل جدید</h3><div class="v93-style-grid">'+
  '<div><label>نام</label><input id="v93-new-name" maxlength="80" placeholder="عنوان اصلی"></div>'+
  '<div><label>فونت</label><input id="v93-new-font" value="Tahoma">'+window.NspFontPicker.button(false)+'</div>'+
  '<div><label>اندازه</label><input id="v93-new-size" type="number" min="6" max="200" value="20"></div>'+
  '<div><label>رنگ</label><input id="v93-new-color" type="color" value="#152638"></div>'+
  '<div><label>ضخامت</label><select id="v93-new-weight"><option value="normal">معمولی</option><option value="bold">ضخیم</option></select></div></div>'+
  '<button type="button" class="btn primary" data-v93-create>+ ایجاد استایل</button></div>'+
  (cards||'<div class="panel"><p class="muted">هنوز استایلی وجود ندارد.</p></div>')+'</section>';
}
function v93ValidateStyle(st,except){
 st.name=String(st.name||'').trim();st.fontFamily=String(st.fontFamily||'').trim();st.fontSize=Number(st.fontSize);
 if(!st.name||st.name.length>80)throw Error('نام استایل باید بین ۱ تا ۸۰ نویسه باشد.');
 if(v93Styles().some(x=>x.id!==except&&x.name.toLowerCase()===st.name.toLowerCase()))throw Error('نام استایل تکراری است.');
 if(!st.fontFamily||st.fontFamily.length>120)throw Error('فونت نامعتبر است.');
 if(!Number.isFinite(st.fontSize)||st.fontSize<6||st.fontSize>200)throw Error('اندازه باید بین ۶ تا ۲۰۰ پیکسل باشد.');
 if(!/^#[0-9a-f]{6}$/i.test(st.color))throw Error('رنگ نامعتبر است.');
 if(!['normal','bold'].includes(st.fontWeight))throw Error('ضخامت نامعتبر است.');
}
function v93CanChangeStyles(){
 const {saveBlocked,saveError,persistencePending}=window.V13;
 if(!saveBlocked&&!saveError&&!persistencePending&&!vGeStyleBatch)return true;
 alert('ابتدا وضعیت ذخیره را تعیین تکلیف کنید.');
 return false;
}
async function v93SaveStyles(before){
 const owner=state;
 if(await v329PersistChange(owner,()=>{owner.styleLibrary=before;}))
  await v329AfterCommit(owner,()=>render());
}
function v93AddStyle(){
 if(!v93CanChangeStyles())return;
 const st={id:'style-'+uid(),name:document.getElementById('v93-new-name')?.value||'',
  fontFamily:document.getElementById('v93-new-font')?.value||'',fontSize:document.getElementById('v93-new-size')?.value,
  color:document.getElementById('v93-new-color')?.value||'',fontWeight:document.getElementById('v93-new-weight')?.value||'normal'};
 try{v93ValidateStyle(st);const before=v13Copy(v93Styles());v93Styles().push(st);v93SaveStyles(before);}
 catch(e){alert(e.message);}
}
function vGeStyleMetrics(id){
 const st=v93FindStyle(id);
 return st?JSON.stringify([st.fontFamily,st.fontSize,st.fontWeight]):'';
}
// V314: a detached link can invalidate the last pagination metrics as well.
function vGeFlowStyleStale(o){
 return o?.type==='text'&&o.flowFullText!=null&&
  (!!o.styleId||o.geFlowStyleMetrics!==undefined)&&o.geFlowStyleMetrics!==vGeStyleMetrics(o.styleId);
}
function vGeStaleStyleFlows(portfolio,id){
 return (portfolio?.pages||[]).filter(p=>!p.flowGenerated).flatMap(p=>(p.visualObjects||[])
  .filter(o=>o.styleId===id&&vGeFlowStyleStale(o)).map(o=>({pageId:p.id,objectId:o.id})));
}
var vGeStyleBatch=null;
async function vGeReflowStyleInPortfolio(id){
 const V=window.V13,owner=state,portfolio=(owner.portfolios||[]).find(p=>p.id===owner.activePortfolioId);
 if(vGeStyleBatch||tab!=='v93styles'||!portfolio||!v93FindStyle(id)||!v93CanChangeStyles()||!V.textFlow)return;
 const tasks=vGeStaleStyleFlows(portfolio,id);
 if(!tasks.length){alert('جریان متن نیازمند بازآرایی برای این استایل در پورتفولیوی فعال وجود ندارد.');return;}
 if(!confirm('بازآرایی '+tasks.length+' جریان متن فقط در پورتفولیوی «'+String(portfolio.name||portfolio.id)+'» انجام شود؟ در اولین تعارض یا قفل، عملیات متوقف می‌شود. هر جریان تاریخچهٔ مستقل خود را دارد.'))return;
 const run={owner,portfolio},metrics=vGeStyleMetrics(id),workspaceId=owner.activeWorkspaceId;
 vGeStyleBatch=run;
 const current=()=>vGeStyleBatch===run&&state===owner&&state.activeWorkspaceId===workspaceId&&
  state.activePortfolioId===portfolio.id&&(state.portfolios||[]).includes(portfolio)&&tab==='v93styles'&&
  !!v93FindStyle(id)&&vGeStyleMetrics(id)===metrics;
 let completed=0,skipped=0,stopped=false;
 try{
  for(const task of tasks){
   if(!current()||V.saveBlocked||V.saveError){stopped=true;break;}
   const p=portfolio.pages.find(x=>x.id===task.pageId),o=p?.visualObjects?.find(x=>x.id===task.objectId);
   if(!o||o.styleId!==id||!vGeFlowStyleStale(o)){skipped++;continue;}
   const ok=await V.textFlow.schedule({type:'page',portfolioId:portfolio.id,id:p.id},o.id,{guard:current});
   if(!ok){stopped=true;break;}
   completed++;
  }
 }catch(error){stopped=true;}
 finally{
  const remaining=vGeStyleBatch===run&&state===owner?vGeStaleStyleFlows(portfolio,id).length:null;
  if(vGeStyleBatch===run)vGeStyleBatch=null;
  if(state===owner&&tab==='v93styles')render();
  alert('بازآرایی تأییدشده: '+completed+'؛ تغییرکرده یا رفع‌شده از قبل: '+skipped+
   (remaining===null?'': '؛ موارد هنوز نیازمند بررسی: '+remaining)+(stopped?'؛ عملیات متوقف شد.':'؛ پایان عملیات.'));
 }
}
async function ge13ReflowLayoutStyle(id){
 const V=window.V13,owner=state,workspace=owner.activeWorkspaceId,metrics=vGeStyleMetrics(id);
 if(vGeStyleBatch||tab!=='v93styles'||!metrics||!v93CanChangeStyles()||!V.geLayout?.applyStylePage)return;
 const tasks=(owner.portfolios||[]).flatMap(p=>(p.pages||[]).filter(page=>{
   const list=page.visualObjects||[],roots=new Set(list.filter(o=>o.type==='block'&&o.geAutoLayout?.reactive&&o.geAutoLayout.fitTextHeight).map(o=>o.id));
   return list.some(o=>o.type==='text'&&o.styleId===id&&roots.has(o.blockId));
 }).map(page=>({portfolio:p,id:page.id})));
 if(!tasks.length)return alert('کادر Auto Layout واکنشی متصل به این استایل یافت نشد.');
 if(!confirm('بازآرایی '+tasks.length+' صفحه در همهٔ پورتفولیوهای پروژهٔ باز؟ صفحات قفل‌شده، نامطمئن یا دارای سرریز ثبت نمی‌شوند.'))return;
 const run={owner,workspace};vGeStyleBatch=run;
 let done=0,unchanged=0,blocked=0,unconfirmed=0;
 const current=()=>state===owner&&owner.activeWorkspaceId===workspace&&tab==='v93styles'&&vGeStyleBatch===run&&vGeStyleMetrics(id)===metrics;
 try{
   for(const task of tasks){
     if(!current()||V.saveBlocked||V.saveError||V.persistencePending)break;
     if(!owner.portfolios.includes(task.portfolio)||task.portfolio.pages.filter(p=>p.id===task.id).length!==1){blocked++;continue;}
     const status=await V.geLayout.applyStylePage({type:'page',portfolioId:task.portfolio.id,id:task.id},id);
     if(status==='blocked'){blocked++;continue;}
     if(status==='unchanged'){unchanged++;continue;}
     if(status!=='committed'){unconfirmed++;break;}
     done++;
     try{await V.flushStorage();}catch{break;}
   }
 }finally{
   if(vGeStyleBatch===run)vGeStyleBatch=null;
   if(state===owner&&tab==='v93styles')render();
   alert('تأیید ذخیره: '+done+'؛ بدون تغییر: '+unchanged+'؛ مسدود: '+blocked+'؛ ذخیره نامطمئن: '+unconfirmed+'؛ بررسی‌نشده: '+(tasks.length-done-unchanged-blocked-unconfirmed));
 }
}
function v93EditStyle(id,field,value){
 if(!v93CanChangeStyles())return;
 const st=v93FindStyle(id);if(!st||!['name','fontFamily','fontSize','color','fontWeight'].includes(field))return;
 const draft={...st,[field]:value};
 try{
  v93ValidateStyle(draft,id);
  if(st[field]===draft[field])return;
  const before=v13Copy(v93Styles());
  const metric=['fontFamily','fontSize','fontWeight'].includes(field);
  const dependent=metric?(state.portfolios||[]).flatMap(p=>p.pages||[])
   .filter(p=>p.visualObjects?.some(o=>o.type==='text'&&o.styleId===id&&o.flowFullText!=null)):[];
  if(dependent.length&&!confirm('این استایل در '+dependent.length+' صفحهٔ دارای جریان در پروژهٔ باز استفاده می‌شود. صفحات ادامه خودکار تغییر نمی‌کنند؛ پس از ذخیره فقط موارد قابل‌ویرایش را از طراح بازآرایی کنید. تغییر استایل ثبت شود؟')){
   render();return;
  }
  Object.assign(st,draft);v93SaveStyles(before);
 }
 catch(e){alert(e.message);render();}
}
function v93DeleteStyle(id){
 if(!v93CanChangeStyles())return;
 const st=v93FindStyle(id);if(!st)return;const uses=v93StyleUses(id);
 if(uses){alert('این استایل هنوز به '+uses+' متن متصل است.');return;}
 if(!confirm('استایل «'+st.name+'» حذف شود؟'))return;
 const before=v13Copy(v93Styles());state.styleLibrary=v93Styles().filter(x=>x.id!==id);v93SaveStyles(before);
}
menuGroups[0][1].push(['v93styles','کتابخانه استایل مرکزی']);
document.addEventListener('click',e=>{
 const layout=e.target.closest('[data-ge13-layout-style]');
 if(layout&&!layout.disabled){e.preventDefault();void ge13ReflowLayoutStyle(layout.dataset.ge13LayoutStyle);return;}
 const reflow=e.target.closest('[data-ge27-reflow-style]');
 if(reflow&&!reflow.disabled){e.preventDefault();void vGeReflowStyleInPortfolio(reflow.dataset.ge27ReflowStyle);return;}
 if(e.target.closest('[data-v93-create]'))v93AddStyle();
 const button=e.target.closest('[data-v93-delete]');
 if(button&&!button.disabled)v93DeleteStyle(button.dataset.v93Delete);
});
document.addEventListener('change',e=>{
 const input=e.target.closest('[data-v93-style][data-v93-field]');
 if(input)v93EditStyle(input.dataset.v93Style,input.dataset.v93Field,input.value);
});
const v78GlobalFields=['templates','styleLibrary','globalImageAlbums','templateCategories','globalQueries'];
function v78SyncGlobal(){
 state.globalTemplates=Object.fromEntries(v78GlobalFields.map(field=>[field,v13Copy(state[field]||[])]));
 return v13Copy(state.globalTemplates);
}
function v78ApplyGlobal(project,catalog){
 for(const field of v78GlobalFields)if(catalog[field]!=null)project[field]=v13Copy(catalog[field]);
 project.globalTemplates=v13Copy(catalog);
 return project;
}

/* V76: non-destructive multi-project workspace layered over the existing V8
   portfolio engine. The active project's canonical fields stay at root; only
   inactive projects are snapshots. This prevents recursive state duplication. */
function v76InitProjects(){
 v78SyncGlobal();
 if(!state.activeWorkspaceId)state.activeWorkspaceId=uid();
 if(!state.activeWorkspaceName)state.activeWorkspaceName=state.title||'پروژه اصلی';
 if(!Array.isArray(state.projectWorkspaces))state.projectWorkspaces=[];
 state.projectWorkspaces=state.projectWorkspaces.filter(p=>p&&p.id!==state.activeWorkspaceId&&p.data&&typeof p.data==='object');
}
function v76CoreSnapshot(){
 v13SyncPages();
 const core=v13Copy(state);
 delete core.activeWorkspaceId;
 delete core.activeWorkspaceName;
 delete core.activeWorkspaceCreator;delete core.activeWorkspaceCreatedAt;
 delete core.projectRegistryEmpty;
 delete core.projectWorkspaces;
 delete core.globalTemplates;
 delete core.globalImageLibrary;
 delete core.globalImageAlbums;
 delete core.styleLibrary; // Central, not part of an individual project.
 delete core.globalQueries; // Central catalog stays at workspace root, never copied into inactive projects.
 delete core.templateCategories; // Categories live in the system-wide template catalog.
 return core;
}
function v76ListProjects(){
 v76InitProjects();
 const active=state.projectRegistryEmpty===true?[]:[{id:state.activeWorkspaceId,name:state.activeWorkspaceName,active:true,data:state}];
 return [...active,...state.projectWorkspaces.map(p=>({...p,active:false}))];
}
function v76ValidateCanSwitch(){
 if(window.V13.editor?.hasDrafts?.()){
  alert('ابتدا تغییرات باز ویرایشگر را ذخیره کنید یا از ویرایشگر خارج شوید.');
  return false;
 }
 return true;
}
async function v76SwitchProject(id,navigate=true){
 if(!v329CanMutate())return false;
 v76InitProjects();
 if(id===state.activeWorkspaceId){if(navigate)await go('v76projects');return true;}
 const storage=window.V13;
 if(storage.persistencePending||storage.saveError||storage.saveBlocked){
  alert('ابتدا وضعیت ذخیرهٔ پروژه را تعیین تکلیف کنید.');return false;
 }
 if(!v76ValidateCanSwitch())return;
 const entry=state.projectWorkspaces.find(p=>p.id===id);
 if(!entry)return;
 let target;
 const catalog=v78SyncGlobal();
 try{const candidate=v78ApplyGlobal(v13Copy(entry.data),catalog);candidate.globalImageLibrary=v13Copy(state.globalImageLibrary||[]);target=v13NormalizeProject(candidate);}catch(e){alert('پروژه انتخاب‌شده معتبر نیست و پروژه جاری دست‌نخورده باقی ماند: '+e.message);return;}
 const original=state,oldSelected=selected;
 const registry=state.projectWorkspaces.filter(p=>p.id!==id);
 if(state.projectRegistryEmpty!==true)registry.push({id:state.activeWorkspaceId,name:state.activeWorkspaceName,createdBy:state.activeWorkspaceCreator||'',createdAt:state.activeWorkspaceCreatedAt||'',data:v76CoreSnapshot()});
 target.projectRegistryEmpty=false;
 target.activeWorkspaceId=entry.id;
 target.activeWorkspaceName=entry.name;
 target.activeWorkspaceCreator=entry.createdBy||entry.data?.activeWorkspaceCreator||'';
 target.activeWorkspaceCreatedAt=entry.createdAt||entry.data?.activeWorkspaceCreatedAt||'';
 target.globalImageLibrary=v13Copy(state.globalImageLibrary||[]);
 target.projectWorkspaces=registry;
 state=target;
 selected=state.pages[0]?.id||null;
 if(!await v329PersistChange(target,()=>{state=original;selected=oldSelected;},{contextChange:true}))return false;
 return v329AfterCommit(target,async()=>{v13ResetEditorContext(true);if(navigate&&await go('v76projects')===false)throw Error('نمایش فهرست پروژه‌ها کامل نشد.');});
}
function v230NextName(prefix,names){
 const used=new Set(names.map(name=>String(name||'').trim().toLocaleLowerCase()));
 let i=1;while(used.has((prefix+' '+i).toLocaleLowerCase()))i++;
 return prefix+' '+i;
}
async function v76AddProject(){
 if(!v76ValidateCanSwitch()||!v329CanMutate())return;
 const name=prompt('نام پروژه جدید:',v230NextName('پروژه',v76ListProjects().map(p=>p.name)));if(!name?.trim())return;
 const original=state,oldSelected=selected;
 let fresh=v78ApplyGlobal(v13NormalizeProject(initialProjectData()),v78SyncGlobal());
 fresh.title=name.trim();
 fresh.portfolios=[];
 fresh.activePortfolioId=null;
 fresh.pages=[];
 fresh.imageLibrary=[];
 fresh.globalImageLibrary=v13Copy(state.globalImageLibrary||[]);
 fresh.activeWorkspaceId=uid();
 fresh.activeWorkspaceName=name.trim();
 fresh.activeWorkspaceCreator=v225CurrentAuthor();fresh.activeWorkspaceCreatedAt=new Date().toISOString();
 fresh.projectWorkspaces=[...(state.projectWorkspaces||[]),
  ...(state.projectRegistryEmpty!==true?[{id:state.activeWorkspaceId||uid(),name:state.activeWorkspaceName||state.title||'پروژه اصلی',createdBy:state.activeWorkspaceCreator||'',createdAt:state.activeWorkspaceCreatedAt||'',data:v76CoreSnapshot()}]:[])];
 fresh.projectRegistryEmpty=false;
 state=fresh;selected=null;
 if(!await v329PersistChange(fresh,()=>{state=original;selected=oldSelected;},{contextChange:true}))return;
 await v329AfterCommit(fresh,async()=>{v13ResetEditorContext(true);return go('v76projects');});
}
async function v76RenameProject(id){
 if(!v329CanMutate())return;
 v76InitProjects();
 const active=id===state.activeWorkspaceId,entry=active?null:state.projectWorkspaces.find(p=>p.id===id);
 if(!active&&!entry)return;
 const name=prompt('نام جدید پروژه:',active?state.activeWorkspaceName:entry.name);
 if(!name?.trim())return;
 const owner=state,old=active?owner.activeWorkspaceName:entry.name;
 if(active)owner.activeWorkspaceName=name.trim();else entry.name=name.trim();
 if(await v329PersistChange(owner,()=>{if(active)owner.activeWorkspaceName=old;else entry.name=old;}))
  await v329AfterCommit(owner,()=>render());
}
async function v76DeleteProject(id){
 if(!v329CanMutate())return;
 v76InitProjects();
 if(id===state.activeWorkspaceId)return alert('پروژه فعال را نمی‌توان حذف کرد؛ ابتدا پروژه دیگری را باز کنید.');
 const entry=state.projectWorkspaces.find(p=>p.id===id);
 if(!entry)return;
 if(!confirm('پروژه «'+entry.name+'» و تمام پورتفولیوها، تصاویر و صفحات آن حذف شوند؟ این عمل قابل بازگشت نیست. ابتدا خروجی JSON بگیرید.'))return;
 const owner=state,before=owner.projectWorkspaces;
 owner.projectWorkspaces=before.filter(p=>p.id!==id);
 if(await v329PersistChange(owner,()=>{owner.projectWorkspaces=before;}))
  await v329AfterCommit(owner,()=>render());
}
const v77ExpandedProjects=new Set();
function v77ToggleProject(id){if(v77ExpandedProjects.has(id))v77ExpandedProjects.delete(id);else v77ExpandedProjects.add(id);render();}
// UI-only expansion state, scoped to the project and portfolio so duplicate ids cannot collide.
const v243ExpandedPortfolios=new Set();
function v243PortfolioKey(projectId,portfolioId){return JSON.stringify([String(projectId),String(portfolioId)]);}
function v285PortfolioPanelId(projectId,portfolioId){
 return 'v243-pf-pages-'+encodeURIComponent(projectId)+'-'+encodeURIComponent(portfolioId);
}
function v285PortfolioPageTable(projectId,portfolioId,pages){
 if(!pages.length)return '<p class="v225-no-pages muted">هنوز صفحه‌ای برای این پورتفولیو ساخته نشده است.</p>';
 const records=pages.map(pg=>{
  const template=pg.pageTemplateId?(state.templates||[]).find(t=>t.id===pg.pageTemplateId)?.name||'قالب ناموجود':'بدون قالب';
  return '<tr class="v232-page-row" tabindex="0" role="button" title="دوبار کلیک برای بازکردن همین صفحه" '+
   'data-v232-project="'+esc(projectId)+'" data-v232-portfolio="'+esc(portfolioId)+'" data-v232-page="'+esc(pg.id)+'"><td>'+
   '<span class="v225-page-link">'+v225Icon('page')+'<span>'+esc(pg.title||'صفحه')+'</span></span>'+
   '<button type="button" class="v232-open-page btn" data-v232-single-open title="بازکردن صفحه">بازکردن</button></td>'+
   '<td>'+esc(pg.createdBy||'ثبت نشده')+'</td><td><time>'+esc(v225Date(pg.createdAt))+'</time></td><td>'+esc(template)+'</td></tr>';
 }).join('');
 return '<div class="v225-page-grid-scroll"><table class="v225-page-grid"><thead><tr>'+
  '<th scope="col">نام صفحه</th><th scope="col">ایجادکننده</th><th scope="col">تاریخ ایجاد</th><th scope="col">قالب صفحه</th>'+
  '</tr></thead><tbody>'+records+'</tbody></table></div>';
}
function v285SetPortfolioExpanded(projectId,portfolioId,expanded){
 if(tab!=='v76projects')return false;
 const project=v76ListProjects().find(p=>p.id===projectId);
 const pf=project?.data?.portfolios?.find(p=>p.id===portfolioId);
 if(!pf)return false;
 const key=v243PortfolioKey(projectId,portfolioId),id=v285PortfolioPanelId(projectId,portfolioId);
 const panel=document.getElementById(id),header=document.getElementById(id+'-toggle');
 if(expanded)v243ExpandedPortfolios.add(key);else v243ExpandedPortfolios.delete(key);
 if(!panel||!header){render();return true;}
 // Update only the subtree. The row and header retain their DOM identity so
 // the browser can dispatch the native double-click even after the first click.
 if(expanded&&panel.hidden)panel.innerHTML=v285PortfolioPageTable(projectId,portfolioId,Array.isArray(pf.pages)?pf.pages:[]);
 panel.hidden=!expanded;
 header.setAttribute('aria-expanded',String(expanded));
 const arrow=header.querySelector('.v243-pf-toggle');if(arrow)arrow.textContent=expanded?'▾':'▸';
 return true;
}
function v243TogglePortfolio(projectId,portfolioId){
 return v285SetPortfolioExpanded(projectId,portfolioId,!v243ExpandedPortfolios.has(v243PortfolioKey(projectId,portfolioId)));
}
function v272TogglePortfolioRow(event,projectId,portfolioId){
 if(event.target.closest('button,details,summary,a,input,select,textarea,[contenteditable]'))return;
 // The first click toggles the inline page list; the second is handled by dblclick.
 if(event.detail>=2)return;
 v243TogglePortfolio(projectId,portfolioId);
}
function v272TogglePortfolioHeader(event,projectId,portfolioId){
 if(event.detail>=2)return;
 v243TogglePortfolio(projectId,portfolioId);
}
function v285DoubleClickPortfolio(event,projectId,portfolioId){
 if(event.target.closest('.v258-pf-actions,details,summary,a,input,select,textarea,[contenteditable]'))return;
 // Open exactly this portfolio through the existing guarded loading/save path.
 event.preventDefault();event.stopPropagation();
 return v77EditPortfolio(projectId,portfolioId);
}
function v77Data(id){
 v76InitProjects();if(id===state.activeWorkspaceId){v13SyncPages();return state;}
 return state.projectWorkspaces.find(x=>x.id===id)?.data||null;
}
let v290OptimisticBusy=false;
// V329: per-operation result, not the global flush, governs optimistic rollback.
function v329CanMutate(){
 const V=window.V13;
 if(v290OptimisticBusy||V.persistencePending||V.saveError||V.saveBlocked||typeof V.persistWorkspaceMutation!=='function'){
  alert('ابتدا وضعیت ذخیرهٔ پیشین را تعیین تکلیف کنید.');return false;
 }
 return true;
}
function v329Refresh(){try{render();}catch(error){console.warn('[NSP] Mutation UI refresh failed.',error);}}
async function v329PersistChange(owner,undo,{contextChange=false,diskOperation=null,pageScope=null}={}){
 const V=window.V13;
 let outcome;
 try{outcome=pageScope?await V.persistPageMutation(...pageScope):await V.persistWorkspaceMutation(diskOperation);}
 catch(error){outcome={state:'UNKNOWN',message:String(error?.message||error)};}
 if(outcome.state==='COMMITTED'){
  if(state===owner&&!V.saveBlocked)return true;
  V.blockMutationRecovery('ثبت انجام شد؛ مالکیت یا تأیید رابط نامطمئن است. داده را حفاظت و بازخوانی کنید.');
  alert('این عملیات در پایگاه ثبت شد؛ ادامهٔ رابط متوقف شد.');return false;
 }
 let rolled=false;
 if(state===owner&&outcome.canRollbackNow?.()){
  try{undo();v78SyncGlobal();rolled=true;}
  catch(error){V.blockMutationRecovery('بازگردانی کامل نشد؛ داده را حفاظت کنید.');}
 }
 if(!rolled||(outcome.state==='REJECTED'&&state!==owner)){
  // A rejected root replacement belongs to the candidate owner, not to the restored root.
  // Never retry that failed scope against a different active project.
  V.blockMutationRecovery('ثبت یا مالکیت نامطمئن است؛ پیش از بازخوانی داده را حفاظت کنید.');
  if(contextChange&&state===owner){try{v13ResetEditorContext(true);}catch(error){console.warn('[NSP] Context recovery failed.',error);}}
 }
 outcome.handleAuthRejection?.(rolled && state===owner);
 v329Refresh();
 alert((rolled?'عملیات ثبت نشد؛ فقط تغییر همان عملیات بازگردانده شد.':'نتیجهٔ ثبت قطعی نیست؛ بازگردانی حدسی انجام نشد.')+'\n'+String(outcome.message||''));
 return false;
}
async function v329AfterCommit(owner,action){
 const V=window.V13;
 try{
  if(state!==owner||V.saveBlocked)throw Error('مالکیت یا وضعیت ذخیره تغییر کرده است.');
  const result=await action();
  if(result===false||state!==owner||V.saveBlocked)throw Error('ادامه رابط یا مالکیت تأیید نشد.');
  return true;
 }catch(error){
  V.blockMutationRecovery('ثبت در پایگاه انجام شد، اما تکمیل رابط تأیید نشد؛ پیش از بازخوانی داده را حفاظت کنید.');
  alert('ثبت انجام شد، نمایش یا ادامهٔ رابط کامل نشد.\n'+String(error?.message||error));return false;
 }
}
async function v77Persist(undo){
 const V=window.V13,owner=state;
 const revert=()=>{if(state!==owner)return false;undo();v78SyncGlobal();return true;};
 const refresh=()=>{try{render();}catch(error){console.warn('[NSP] Mutation UI refresh failed.',error);}};
 if(v290OptimisticBusy||V.persistencePending||V.saveError||V.saveBlocked||typeof V.persistWorkspaceMutation!=='function'){
  revert();refresh();alert('ابتدا نتیجه ذخیره پیشین مشخص شود؛ تغییر جدید اعمال نشد.');return false;
 }
 v290OptimisticBusy=true;
 try{
  const outcome=await V.persistWorkspaceMutation();
  if(outcome.state==='COMMITTED'){
   if(state!==owner||V.saveBlocked){alert('ثبت این عملیات انجام شد؛ وضعیت فعلی رابط یا مالک نیازمند بررسی است.');return false;}
   return true;
  }
   const rolledBack=outcome.canRollbackNow?.()&&revert();
   if(!rolledBack||(outcome.state==='REJECTED'&&state!==owner))V.blockMutationRecovery?.('نتیجه یا مالکیت ثبت نامطمئن است؛ داده در حافظه حفظ شد. پیش از خروج JSON تهیه کنید.');
  refresh();
  alert((rolledBack?'این تغییر ثبت نشد و فقط تغییر همان عملیات بازگردانده شد.':'تأیید ثبت کامل نیست؛ از بازگردانی حدسی جلوگیری شد. پیش از خروج داده را حفاظت کنید.')+'\n'+String(outcome.message||''));
  return false;
 }catch(error){
  V.blockMutationRecovery?.('نتیجه ثبت قابل تعیین نیست؛ بازگردانی خودکار انجام نشد.');
  refresh();alert('نتیجه ثبت مشخص نیست؛ داده را حفاظت کنید.\n'+String(error));return false;
 }finally{v290OptimisticBusy=false;}
}
async function v77AddPortfolio(id){
 const owner=state,data=v77Data(id);if(!data)return;
 const name=prompt('نام پورتفولیوی جدید:',v230NextName('پورتفولیو',(data.portfolios||[]).map(p=>p.name)));if(!name?.trim())return;
 const p={id:uid(),name:name.trim(),createdBy:id===state.activeWorkspaceId?(state.activeWorkspaceCreator||v225CurrentAuthor()):(state.projectWorkspaces.find(p=>p.id===id)?.createdBy||v225CurrentAuthor()),createdAt:new Date().toISOString(),pages:[]};
 const empty=data.portfolios.length===0,oldId=data.activePortfolioId,oldPages=data.pages;
 data.portfolios.push(p);if(empty){data.activePortfolioId=p.id;data.pages=p.pages;}
 if(!await v77Persist(()=>{data.portfolios.pop();if(empty){data.activePortfolioId=oldId;data.pages=oldPages;}}))return;
 return v329AfterCommit(owner,()=>{v77ExpandedProjects.add(id);render();});
}
async function v77RenamePortfolio(id,pid){
 const owner=state,p=v77Data(id)?.portfolios.find(x=>x.id===pid);if(!p)return;
 const name=prompt('تغییر نام پورتفولیو:',p.name);if(!name?.trim())return;
 const old=p.name;p.name=name.trim();if(!await v77Persist(()=>{p.name=old;}))return false;
 return v329AfterCommit(owner,()=>render());
}
/* Clone local page identities while retaining references to shared assets. */
function v100CloneScene(source,preserveFlow=false,reuse=null){
 preserveFlow=preserveFlow===true;
 if(!source)throw Error('صفحهٔ منبع معتبر نیست.');
 const scope='page';
 const oldOwner=source.id,clone=v13Copy(source);
 if(typeof oldOwner!=='string'||!oldOwner)throw Error('شناسهٔ منبع کپی معتبر نیست.');
 const newOwner=reuse?.pageId?v13Id(reuse.pageId,'صفحهٔ ادامه'):uid();
 const objectIds=new Map(),layerIds=new Map(),groupIds=new Map(),usedObjectIds=new Set(),usedLayerIds=new Set();
 clone.id=newOwner;
 clone.createdAt=reuse?.createdAt||new Date().toISOString();
 clone.createdBy=reuse?.createdBy||v225CurrentAuthor();
 if(!preserveFlow){delete clone.flowGenerated;delete clone.flowFingerprint;delete clone.nspRepeat;}
 for(const item of Array.isArray(clone.visualObjects)?clone.visualObjects:[]){
  if(preserveFlow)continue;
  if(item?.flowFullText!=null){
   item.text=String(item.flowFullText);
   if(item.geFlowRuns!==undefined)item.geTextRuns=item.geFlowRuns;
  }
  delete item.geFlowRuns;delete item.geFlowStyleMetrics;delete item.flowFullText;delete item.flowId;delete item.flowContinuationId;
 }
 for(const item of Array.isArray(clone.visualObjects)?clone.visualObjects:[]){
  if(!item||typeof item.id!=='string'||!item.id||objectIds.has(item.id))
   throw Error('فهرست عناصر منبع کپی شناسهٔ معتبر و یکتا ندارد.');
  const identity=reuse?.objects?.[item.id]||uid();v13Id(identity,'عنصر ادامه');
  if(usedObjectIds.has(identity))throw Error('شناسهٔ عنصر ادامه تکراری است.');usedObjectIds.add(identity);objectIds.set(item.id,identity);
 }
 for(const layer of Array.isArray(clone.layers)?clone.layers:[]){
  if(!layer||typeof layer.id!=='string'||!layer.id||layerIds.has(layer.id))
   throw Error('لایه‌های منبع کپی شناسهٔ معتبر و یکتا ندارند.');
  const identity=layer.id==='default'?'default':reuse?.layers?.[layer.id]||uid();v13Id(identity,'لایهٔ ادامه');
  if(usedLayerIds.has(identity))throw Error('شناسهٔ لایهٔ ادامه تکراری است.');usedLayerIds.add(identity);layerIds.set(layer.id,identity);
 }
 const local=(origin,owner)=> (!origin||origin===scope)&&(!owner||owner===oldOwner);
 const token=(value,ids)=>{
  if(typeof value!=='string')return value;
  let key;try{key=JSON.parse(value);}catch{return value;}
  if(!Array.isArray(key)||key.length!==3||key[0]!==scope||key[1]!==oldOwner)return value;
  return JSON.stringify([scope,newOwner,ids.get(key[2])||key[2]]);
 };
 function pointers(o,defaultLocal){
  if(!o||typeof o!=='object')return;
  if(o.blockId&&objectIds.has(o.blockId))o.blockId=objectIds.get(o.blockId);
  if(o.layerId&&local(o.layerOrigin,defaultLocal?o.layerOwnerId:(o.layerOwnerId||'unknown'))){
   if(layerIds.has(o.layerId))o.layerId=layerIds.get(o.layerId);
   if(o.layerOwnerId===oldOwner)o.layerOwnerId=newOwner;
  }else if(o.layerOwnerId===oldOwner&&o.layerOrigin===scope)o.layerOwnerId=newOwner;
  if(o.groupId&&local(o.groupOrigin,defaultLocal?o.groupOwnerId:(o.groupOwnerId||'unknown'))){
   if(!groupIds.has(o.groupId))groupIds.set(o.groupId,v13Id(reuse?.groups?.[o.groupId]||'group-'+uid(),'گروه ادامه'));
   o.groupId=groupIds.get(o.groupId);
   if(o.groupOwnerId===oldOwner)o.groupOwnerId=newOwner;
  }else if(o.groupOwnerId===oldOwner&&o.groupOrigin===scope)o.groupOwnerId=newOwner;
 }
 for(const o of Array.isArray(clone.visualObjects)?clone.visualObjects:[]){
  const oldId=o.id;pointers(o,true);o.id=objectIds.get(oldId);
  if(o.ownerId===oldOwner&&o.origin===scope)o.ownerId=newOwner;
  if(typeof o.layerKey==='string')o.layerKey=token(o.layerKey,layerIds);
  if(typeof o.groupKey==='string')o.groupKey=token(o.groupKey,groupIds);
 }
 for(const layer of Array.isArray(clone.layers)?clone.layers:[]){
  const oldId=layer.id;
  layer.id=layerIds.get(oldId);
  if(layer.ownerId===oldOwner&&layer.origin===scope)layer.ownerId=newOwner;
  if(typeof layer.key==='string')layer.key=token(layer.key,layerIds);
 }
 for(const [field,ids] of [['layerOrder',layerIds],['objectOrder',objectIds]])
  if(Array.isArray(clone[field]))clone[field]=clone[field].map(t=>token(t,ids));
 if(clone.snapshot?.v13){
  for(const layer of Array.isArray(clone.snapshot.layers)?clone.snapshot.layers:[]){
   if(layer.origin===scope&&layer.ownerId===oldOwner){
    layer.id=layerIds.get(layer.id)||layer.id;layer.ownerId=newOwner;
    layer.key=JSON.stringify([scope,newOwner,layer.id]);
   }
  }
  if(Array.isArray(clone.snapshot.objectOrder))
   clone.snapshot.objectOrder=clone.snapshot.objectOrder.map(t=>token(t,objectIds));
 }
 if(Array.isArray(clone.designGuides))
  clone.designGuides.forEach(g=>{if(g&&typeof g.id==='string')g.id=uid();});
 return clone;
}
function v100ClonePortfolio(source){
 const clone=v13Copy(source);
 clone.id=uid();
 clone.name=String(source.name||'پورتفولیو')+' (کپی)';
 clone.createdAt=new Date().toISOString();
 const pages=Array.isArray(source.pages)?source.pages:[];
 clone.pages=pages.map(p=>v100CloneScene(p,true));
 const pageMap=new Map(),objectsByPage=new Map();
 for(let i=0;i<pages.length;i++){
  const old=pages[i],fresh=clone.pages[i];
  if(pageMap.has(old.id))throw Error('شناسهٔ صفحهٔ منبع تکراری است.');
  pageMap.set(old.id,fresh.id);
  objectsByPage.set(old.id,new Map((old.visualObjects||[]).map((o,j)=>[o.id,fresh.visualObjects[j].id])));
 }
 for(const p of clone.pages){
  if(p.nspRepeat&&pageMap.has(p.nspRepeat.sourcePageId)){
   const prior=p.nspRepeat.sourcePageId;p.nspRepeat.sourcePageId=pageMap.get(prior);
   p.nspRepeat.sourceObjectId=objectsByPage.get(prior)?.get(p.nspRepeat.sourceObjectId)||p.nspRepeat.sourceObjectId;
   // Cloning changes all identities. Do not invent clean evidence for copied content.
   delete p.nspRepeat.baseline;delete p.nspRepeat.identities;
  }
  const f=p.flowGenerated;
  if(f&&typeof f==='object'&&pageMap.has(f.sourcePageId)){
   const sourceId=f.sourcePageId;
   f.sourcePageId=pageMap.get(sourceId);
   f.sourceObjectId=objectsByPage.get(sourceId)?.get(f.sourceObjectId)||f.sourceObjectId;
  }
  // New scene identity invalidates the prior evidence; never synthesize a clean signature.
  delete p.flowFingerprint;
 }
 return clone;
}
async function v77CopyPortfolio(id,pid){
 const owner=state,data=v77Data(id),source=data?.portfolios.find(x=>x.id===pid);if(!source)return;
 let copy;
 try{copy=v100ClonePortfolio(source);}catch(e){alert('کپی پورتفولیو انجام نشد: '+e.message);return;}
 data.portfolios.push(copy);
 if(!await v77Persist(()=>data.portfolios.pop()))return false;
 return v329AfterCommit(owner,()=>{v77ExpandedProjects.add(id);render();});
}
async function v77DeletePortfolio(id,pid){
 if(!v329CanMutate()||!v76ValidateCanSwitch())return false;
 const owner=state,data=v77Data(id),list=data?.portfolios,src=list?.find(x=>x.id===pid);if(!src)return false;
 // A project may have zero portfolios.
 if(!confirm('پورتفولیو «'+src.name+'» و صفحات آن حذف شوند؟'))return;
 const old=list.slice(),oldActive=data.activePortfolioId,oldPages=data.pages,oldSelected=selected;
 data.portfolios=list.filter(x=>x.id!==pid);
 if(oldActive===pid){data.activePortfolioId=data.portfolios[0]?.id||null;data.pages=data.portfolios[0]?.pages||[];
  if(id===state.activeWorkspaceId)selected=data.pages[0]?.id||null;}
 if(!await v329PersistChange(owner,()=>{data.portfolios=old;data.activePortfolioId=oldActive;data.pages=oldPages;selected=oldSelected;}))return false;
 return v329AfterCommit(owner,()=>{
  if(id===owner.activeWorkspaceId)v13ResetEditorContext(true);
  render();
 });
}
let v285PortfolioOpening=false;
async function v77EditPortfolio(id,pid,pageId){
 if(v285PortfolioOpening)return false;
 v285PortfolioOpening=true;
 const overlay=document.createElement('div');overlay.className='v285-open-progress no-print';
 overlay.setAttribute('role','status');overlay.setAttribute('aria-live','polite');
 overlay.innerHTML='<div class="v285-open-progress-card"><span class="v285-spinner" aria-hidden="true"></span><strong>در حال باز کردن پورتفولیو…</strong><small>بارگذاری صفحات و آماده‌سازی محیط طراحی</small></div>';
 document.body.appendChild(overlay);
 const app=document.getElementById('app');app?.setAttribute('aria-busy','true');
 try{
  // Allow the indicator to paint BEFORE costly synchronous rendering/normalization.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return await v285EditPortfolioCore(id,pid,pageId);
 }catch(error){alert('باز کردن پورتفولیو انجام نشد: '+String(error?.message||error));return false;}
 finally{overlay.remove();app?.removeAttribute('aria-busy');v285PortfolioOpening=false;}
}
async function v285EditPortfolioCore(id,pid,pageId){
 // Resolve the exact requested page BEFORE changing workspace/portfolio.
 const project=v76ListProjects().find(p=>p.id===id);
 const portfolio=project?.data?.portfolios?.find(p=>p.id===pid);
 const exists=pageId?portfolio?.pages?.some(pg=>pg.id===pageId):true;
 if(!project||!portfolio||!exists){
  alert('پروژه، پورتفولیو یا صفحهٔ انتخاب‌شده پیدا نشد.');
  return false;
 }
 const V=window.V13;
 if(V.persistencePending||V.saveError||V.saveBlocked){
  alert('ابتدا وضعیت ذخیرهٔ پروژه را تعیین تکلیف کنید.');return false;
 }
 if(id!==state.activeWorkspaceId&&!(await v76SwitchProject(id,false)))return false;
 if(!await v8SelectPortfolio(pid))return false;
 // Portfolio selection has already been persisted. A later editor failure
 // must not report that the operation failed to save or leave writes enabled.
 return v329AfterCommit(state,async()=>{
  if(state.activeWorkspaceId!==id||state.activePortfolioId!==pid)return false;
  V.pageEditScope='project';
  const target=pageId?state.pages.find(p=>p.id===pageId):state.pages[0];
  if(pageId&&!target)return false;
  if(target){
   if(await visualOpenPage(target.id)===false)return false;
   // The editor, selected row and URL route must all refer to the same page.
   const active=tab==='visual'&&selected===target.id&&state.activePortfolioId===pid;
   if(!active)return false;
   document.querySelectorAll('.v85-page-item[data-v85-page]').forEach(row=>{
    if(row.dataset.v85Page===target.id)row.scrollIntoView({block:'nearest',inline:'nearest'});
   });
   return true;
  }
  return await go('visual')!==false&&tab==='visual';
 });
}
// Pages, layers, components and private assets are workspace-local. Keep those
// IDs so their cross-references survive, but retire the old portfolio identity.
function v291RemapProjectPortfolios(core){
 const ids=new Map();
 for(const p of core.portfolios||[]){
  if(typeof p.id!=='string'||!p.id||ids.has(p.id))throw Error('شناسه‌های پورتفولیو یکتا و معتبر نیستند.');
  const replacement=uid();ids.set(p.id,replacement);p.id=replacement;
 }
 core.activePortfolioId=ids.get(core.activePortfolioId)||core.portfolios?.[0]?.id||null;
 core.pages=core.portfolios?.find(p=>p.id===core.activePortfolioId)?.pages||[];
 return core;
}
async function v77CopyProject(id){
 const data=v77Data(id);if(!data)return;
 const src=v76ListProjects().find(x=>x.id===id);
 let core;
 try{core=v291RemapProjectPortfolios(src.active?v76CoreSnapshot():v13Copy(data));}
 catch(error){alert('کپی پروژه انجام نشد: '+String(error?.message||error));return;}
 delete core.projectWorkspaces;delete core.activeWorkspaceId;delete core.activeWorkspaceName;delete core.globalTemplates;delete core.globalImageLibrary;delete core.globalImageAlbums;delete core.styleLibrary;delete core.globalQueries;
 const copy={id:uid(),name:src.name+' (کپی)',createdBy:v225CurrentAuthor(),createdAt:new Date().toISOString(),data:core};
 state.projectWorkspaces.push(copy);
 if(await v77Persist(()=>state.projectWorkspaces.pop())){v77ExpandedProjects.add(copy.id);render();}
}
async function v77DeleteProject(id){
 if(typeof window.V13.deleteManagedProject!=='function'){alert('مدیریت حذف فایل پروژه آماده نیست.');return false;}
 return window.V13.deleteManagedProject(id);
}
async function v276DeleteProjectRegistry(id,diskOperation=null,progress=null){
 const persist=(undo,contextChange=false)=>v329PersistChange(state,undo,{contextChange,diskOperation});
 const all=v76ListProjects(),src=all.find(p=>p.id===id);
 if(!src)return false;
 if(!v76ValidateCanSwitch()||window.V13.persistencePending||window.V13.saveError||window.V13.saveBlocked){
  alert('ابتدا وضعیت ذخیره و ویرایشگر را مشخص کنید.');return false;
 }
 if(id===state.activeWorkspaceId){
  // Remove the active project in one persistence transaction, without
  // first saving it back into the inactive project registry.
  const before=state,oldSelected=selected;
  let target;
  try{
   const catalog=v78SyncGlobal();
   if(all.length===1){
    // The blank root is only an internal storage host.
    target=v78ApplyGlobal(v13NormalizeProject(initialProjectData()),catalog);
    target.portfolios=[];target.activePortfolioId=null;target.pages=[];
    target.imageLibrary=[];target.imageAlbums=[];
    target.projectWorkspaces=[];target.projectRegistryEmpty=true;
    target.activeWorkspaceId=uid();target.activeWorkspaceName='بدون پروژه';
   }else{
    const next=state.projectWorkspaces[0];
    if(!next)throw Error('پروژه جایگزین پیدا نشد.');
    const candidate=v78ApplyGlobal(v13Copy(next.data),catalog);
    candidate.globalImageLibrary=v13Copy(state.globalImageLibrary||[]);
    target=v13NormalizeProject(candidate);
    target.projectRegistryEmpty=false;
    target.activeWorkspaceId=next.id;target.activeWorkspaceName=next.name;
    target.activeWorkspaceCreator=next.createdBy||next.data?.activeWorkspaceCreator||'';
    target.activeWorkspaceCreatedAt=next.createdAt||next.data?.activeWorkspaceCreatedAt||'';
    target.projectWorkspaces=state.projectWorkspaces.filter(p=>p.id!==next.id&&p.id!==id);
   }
   target.globalImageLibrary=v13Copy(state.globalImageLibrary||[]);
  }catch(error){alert('آماده‌سازی حذف پروژه انجام نشد: '+error.message);return false;}
  state=target;selected=state.pages[0]?.id||null;
   if(!await persist(()=>{state=before;selected=oldSelected;},true))return false;
   await progress?.step(6,'به‌روزرسانی رابط','ثبت مرورگر انجام شد؛ پروژه جایگزین و ویرایشگر آماده می‌شوند.');
   if(!await v329AfterCommit(target,()=>v13ResetEditorContext(true)))return false;
 }else{
  const before=state.projectWorkspaces;
  state.projectWorkspaces=before.filter(p=>p.id!==id);
  if(!await persist(()=>{state.projectWorkspaces=before;}))return false;
  await progress?.step(6,'به‌روزرسانی رابط','ثبت مرورگر انجام شد؛ فهرست پروژه‌ها بازخوانی می‌شود.');
 }
 const committedOwner=state;
 return v329AfterCommit(committedOwner,async()=>{
  v77ExpandedProjects.delete(id);
  for(const pf of src.data.portfolios||[])v243ExpandedPortfolios.delete(v243PortfolioKey(id,pf.id));
  return go('v76projects');
 });
}

async function v77OpenImages(id){
 if(id!==state.activeWorkspaceId){if(!await v76SwitchProject(id))return;}
 v81ProjectImageTab='project';go('image-library');
}

/* V111 / TASK-026: Import/Export is explicitly scoped. Project imports add a
   new project; portfolio imports add a new document to the chosen project.
   Neither operation is allowed to overwrite the system-wide catalogs. */

const V290_BACKUP_JSON_BYTES=80*1024*1024;
function v290BackupJSONBlob(text,maxBytes=V290_BACKUP_JSON_BYTES){
 const blob=new Blob([text],{type:'application/json'});
 if(blob.size>maxBytes)throw Error('حجم JSON بیش از سقف خواندن برنامه (۸۰ MiB) است. ابتدا از مسیر پروژه خروجی ZIP بگیرید؛ برای پیش‌نویس حجم تصاویر را کاهش دهید.');
 return blob;
}
let v237BackupSaveBusy=false;
async function v237SaveBackupJSON(data,filename){
 if(v237BackupSaveBusy)return false;
 v237BackupSaveBusy=true;
 try{v111BackupJSON(data,filename);return true;}
 finally{v237BackupSaveBusy=false;}
}
function v111BackupJSON(data,filename,blob=v290BackupJSONBlob(JSON.stringify(data,null,2))){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=String(filename).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_');
 try{document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
function v111ReadBackup(file){
 if(!file)return Promise.resolve(null);
 if(file.size>V290_BACKUP_JSON_BYTES)return Promise.reject(Error('حجم فایل پشتیبان بیش از ۸۰ مگابایت است.'));
 return file.text().then(raw=>{
  const result=JSON.parse(raw);
  if(!result||typeof result!=='object'||Array.isArray(result))
   throw Error('ساختار فایل پشتیبان معتبر نیست.');
  if(result.app&&result.app!=='NSP Portfolio Builder')
   throw Error('فایل به نرم‌افزار دیگری تعلق دارد.');
  if(result.schemaVersion!=null&&(!Number.isInteger(result.schemaVersion)||result.schemaVersion<1||result.schemaVersion>2))
   throw Error('نسخهٔ ساختار فایل پشتیبانی نمی‌شود.');
  return result;
 });
}
function v111AssetIds(value,found=new Set(),seen=new WeakSet(),insideTiles=false){
 if(typeof value==='string'){
  if(insideTiles&&value)found.add(value);
  return found;
 }
 if(!value||typeof value!=='object'||seen.has(value))return found;
 seen.add(value);
 if(Array.isArray(value)){
  value.forEach(x=>v111AssetIds(x,found,seen,insideTiles));
  return found;
 }
 for(const [key,item] of Object.entries(value)){
  if(key==='assetId'&&typeof item==='string'&&item)found.add(item);
  else if(key==='tilesJson'&&item!=null&&item!==''){
   if(typeof item!=='string')throw Error('ساختار Tile تصاویر پورتفولیو باید متن باشد.');
   let decoded;try{decoded=JSON.parse(item);}catch{throw Error('ساختار Tile تصاویر پورتفولیو معتبر نیست.');}
   // Fail closed for invalid cell values, IDs, coordinates, dimensions and hidden stash.
   vGeValidateTileData(decoded,'وابستگی Tile تصاویر پورتفولیو');
   v111AssetIds(decoded.cells,found,seen,true);
   v111AssetIds(Object.values(decoded.stash||{}),found,seen,true);
  }else if(item&&typeof item==='object')v111AssetIds(item,found,seen,insideTiles);
 }
 return found;
}
function v111RebindImages(value,ids,insideTiles=false,seen=new WeakSet()){
 if(typeof value==='string')return insideTiles?(ids.get(value)||value):value;
 if(!value||typeof value!=='object'||seen.has(value))return value;
 seen.add(value);
 if(Array.isArray(value)){value.forEach((x,i)=>{value[i]=v111RebindImages(x,ids,insideTiles,seen)});return value;}
 for(const [key,item] of Object.entries(value)){
  if(key==='assetId'&&typeof item==='string')value[key]=ids.get(item)||item;
  else if(key==='tilesJson'&&typeof item==='string'&&item){
   const tile=JSON.parse(item);
   tile.cells=v111RebindImages(tile.cells||[],ids,true);
   if(tile.stash){
    for(const [position,cell] of Object.entries(tile.stash)){
     tile.stash[position]=v111RebindImages(cell,ids,true,seen);
    }
   }
   value[key]=JSON.stringify(tile);
  }else if(item&&typeof item==='object')value[key]=v111RebindImages(item,ids,insideTiles,seen);
 }
 return value;
}
function backupScenes(portfolios,components,templates=[],archivedOnly=false){
 const out=[],seen=new WeakSet(),seenArchived=new WeakSet();
 function visit(value,archived=false){
  if(!value||typeof value!=='object')return;
  const visited=archivedOnly&&archived?seenArchived:seen;
  if(visited.has(value))return;
  visited.add(value);
  if(Array.isArray(value)){value.forEach(item=>visit(item,archived));return;}
  if(typeof value.type==='string'&&(!archivedOnly||archived))out.push(value);
  // Archive/pin closure IDs are local; only shared style/image references are remapped.
  for(const key of ['visualObjects','objects','snapshot','definitions','geCommonPin','geCommonRevisions','pin','nspRevisions','nspSlots'])
   visit(value[key],archived||key==='geCommonPin'||key==='geCommonRevisions'||key==='nspRevisions');
 }
 for(const p of portfolios)for(const pg of p.pages||[])visit(pg);
 components.forEach(value=>visit(value));templates.forEach(value=>visit(value));
 return out;
}
// Check portable dependency identity in the SOURCE catalog, never in the destination.
function vGePortableDependencies(portfolios,components,templates,privateImages,publicImages,styles){
 const sourcePrivate=privateImages||[],sourcePublic=publicImages||[],sourceStyles=styles||[];
 for(const [items,label] of [[sourcePrivate,'تصاویر خصوصی'],[sourcePublic,'تصاویر عمومی'],[sourceStyles,'استایل‌ها']]){
  if(!Array.isArray(items))throw Error('فهرست منابع مبدأ معتبر نیست: '+label);
  v13Unique(items,label);
 }
 const privateIds=new Set(sourcePrivate.map(a=>a.id)),publicIds=new Set(sourcePublic.map(a=>a.id)),styleIds=new Set(sourceStyles.map(st=>st.id));
 if([...privateIds].some(id=>publicIds.has(id)))throw Error('شناسهٔ تصویر خصوصی و عمومی در بستهٔ مبدأ تکراری است.');
 for(const id of v111AssetIds({portfolios,components}))if(!privateIds.has(id)&&!publicIds.has(id))
  throw Error('تصویر وابسته در بستهٔ مبدأ موجود نیست: '+id);
 for(const id of v111AssetIds(templates))if(!publicIds.has(id))throw Error('تصویر عمومی قالب در بستهٔ مبدأ موجود نیست: '+id);
 for(const o of backupScenes(portfolios,components,templates))if(o.styleId&&!styleIds.has(o.styleId))
  throw Error('استایل وابسته در بستهٔ مبدأ موجود نیست: '+o.styleId+'؛ ابتدا منابع نسخهٔ قدیمی را تعیین تکلیف کنید.');
}
function backupDependencies(portfolios,components,privateImages,catalog=state){
 const templateIds=new Set(portfolios.flatMap(p=>p.pages||[]).map(p=>p.pageTemplateId).filter(Boolean));
 const templates=(catalog.templates||[]).filter(t=>templateIds.has(t.id));
 const categoryIds=new Set(templates.map(t=>t.categoryId));
 const allCategories=catalog.templateCategories||[],byCategoryId=new Map(allCategories.map(g=>[g.id,g]));
 for(const leafId of [...categoryIds]){
  let id=leafId,visited=new Set();
  while(id&&!visited.has(id)&&byCategoryId.has(id)){
   visited.add(id);categoryIds.add(id);
   id=byCategoryId.get(id).parentId||null;
  }
 }
 const templateCategories=allCategories.filter(c=>categoryIds.has(c.id));
 const styleIds=new Set(backupScenes(portfolios,components,templates).map(o=>o.styleId).filter(Boolean));
 const styleLibrary=(catalog.styleLibrary||[]).filter(st=>styleIds.has(st.id));
 const privateIds=new Set(privateImages.map(a=>a.id));
 const required=v111AssetIds({portfolios,components});
 const publicIds=v111AssetIds(templates);
 for(const id of required)if(!privateIds.has(id))publicIds.add(id);
 const publicFields=['id','name','src','thumbnail','width','height','type','size','hash','createdAt'];
 const publicImages=(catalog.globalImageLibrary||[]).filter(a=>publicIds.has(a.id))
  .map(a=>Object.fromEntries(publicFields.filter(key=>a[key]!=null).map(key=>[key,a[key]])));
 if(publicImages.length!==publicIds.size)throw Error('تصویر عمومی وابسته در کتابخانه موجود نیست.');
 vGePortableDependencies(portfolios,components,templates,privateImages,publicImages,styleLibrary);
 return {templates,templateCategories,styleLibrary,publicImages};
}
// Stable content, not ID or timestamps. Object-local templateSourceId records
// where a source page got the element; instantiate() replaces it for a new page.
function v291TemplateSignature(template){
 const sortJson=(value,level='',asObject=false)=>{
  if(Array.isArray(value))return value.map(item=>sortJson(item,'',level==='objects'));
  if(!value||typeof value!=='object')return value;
  const pairs=[];
  for(const key of Object.keys(value).sort()){
   if(level==='template'&&['id','createdAt','updatedAt','createdBy','updatedBy'].includes(key))continue;
   if(asObject&&key==='templateSourceId')continue;
   const item=value[key];
   if((key==='tilesJson'||key==='imageEdit')&&typeof item==='string'&&item){
    try{pairs.push([key,JSON.stringify(sortJson(JSON.parse(item)))]);continue;}catch(_){}
   }
   pairs.push([key,sortJson(item,level==='template'?key:'')]);
  }
  return Object.fromEntries(pairs);
 };
 return JSON.stringify(sortJson(template,'template'));
}
// V339: shared image IDs must not shadow an original in ANY workspace.
function v339PublicImageId(extra=[]){
 const used=new Set([...(state.globalImageLibrary||[]),...(state.imageLibrary||[]),
  ...(state.projectWorkspaces||[]).flatMap(p=>p.data?.imageLibrary||[]),...extra].map(a=>typeof a==='string'?a:a.id));
 let id;do{id='public-'+uid();}while(used.has(id));return id;
}
function importBackupDependencies(backup,portfolios,components,privateImages,privateRemap=new Map()){
 for(const key of ['publicImages','styleLibrary','templateCategories','templates']){
  if(backup[key]==null)continue;
  if(!Array.isArray(backup[key]))throw Error('فهرست منابع مشترک در فایل معتبر نیست.');
  v13Unique(backup[key],key);
 }
 vGePortableDependencies(portfolios,components,backup.templates||[],privateImages,backup.publicImages||[],backup.styleLibrary||[]);
 const styleLibrary=v13Copy(state.styleLibrary||[]),templates=v13Copy(state.templates||[]);
 const templateCategories=v13Copy(state.templateCategories||[]),globalImageLibrary=v13Copy(state.globalImageLibrary||[]);
 const styleIds=new Map(),templateIds=new Map(),categoryIds=new Map(),publicIds=new Map();
 for(const asset of backup.publicImages||[]){
  // Imported hash metadata is not evidence that an original exists or matches.
  if(typeof asset.src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(asset.src))
   throw Error('اصل تصویر عمومی موردنیاز در فایل وجود ندارد.');
  const existing=globalImageLibrary.find(a=>a.src===asset.src);
  if(existing){
   if(asset.repositorySource&&!existing.repositorySource)existing.repositorySource=v13Copy(asset.repositorySource);
   existing.catalogArchived=false;
   publicIds.set(asset.id,existing.id);continue;
  }
  const id=v339PublicImageId([...globalImageLibrary,...privateImages,...privateRemap.values()]);publicIds.set(asset.id,id);
  globalImageLibrary.push({...asset,id,name:asset.name||'تصویر واردشده'});
 }
 for(const item of backup.styleLibrary||[]){
  const fields=['name','fontFamily','fontSize','fontWeight','color'];
  const existing=styleLibrary.find(st=>fields.every(key=>st[key]===item[key]));
  if(existing){styleIds.set(item.id,existing.id);continue;}
  const id=uid(),base=String(item.name||'استایل').slice(0,65);let name=base,suffix=2;
  while(styleLibrary.some(st=>st.name.toLowerCase()===name.toLowerCase()))name=base+' ('+(suffix++)+')';
  styleIds.set(item.id,id);styleLibrary.push({...item,id,name});
 }
 const pendingCategories=[...(backup.templateCategories||[])];
 while(pendingCategories.length){
  let advanced=false;
  for(let i=0;i<pendingCategories.length;){
   const item=pendingCategories[i];
   const parent=item.parentId||null;
   if(parent&&!categoryIds.has(parent)){i++;continue;}
   const remappedParent=parent?categoryIds.get(parent):null;
   const existing=templateCategories.find(c=>c.name===item.name&&(c.parentId||null)===remappedParent);
   const id=existing?.id||uid();categoryIds.set(item.id,id);
   if(!existing)templateCategories.push({...item,id,parentId:remappedParent});
   pendingCategories.splice(i,1);advanced=true;
  }
  if(!advanced)throw Error('ساختار والد/فرزند گروه‌های قالب در فایل ورودی ناقص یا چرخه‌ای است.');
 }
 const preparedTemplates=v13Copy(backup.templates||[]),addedTemplates=[];
 const allCategoryIds=new Set(templateCategories.map(c=>c.id));
 const allPublicIds=new Set(globalImageLibrary.map(a=>a.id));
 const templateSignatures=new Map(),catalogIndex=new Map();
 const bucket=t=>JSON.stringify([t.name,t.categoryId]);
 for(const t of templates){
  const key=bucket(t);if(!catalogIndex.has(key))catalogIndex.set(key,[]);
  catalogIndex.get(key).push(t);
 }
 for(const item of preparedTemplates){
  const sourceId=item.id;
  if(!categoryIds.has(item.categoryId))throw Error('گروه قالب در بستهٔ مبدأ موجود نیست؛ اتصال حدسی به گروه مقصد مجاز نیست.');
  item.categoryId=categoryIds.get(item.categoryId);
  v111RebindImages(item.objects,publicIds);
  for(const o of item.objects||[])if(styleIds.has(o.styleId))o.styleId=styleIds.get(o.styleId);
  v291NormalizePageTemplate(item,allCategoryIds,allPublicIds);
  const signature=v291TemplateSignature(item),key=bucket(item);
  const peers=catalogIndex.get(key)||[];
  const same=t=>{
   if(!templateSignatures.has(t))templateSignatures.set(t,v291TemplateSignature(t));
   return templateSignatures.get(t)===signature;
  };
  const existing=peers.find(t=>t.id===sourceId&&same(t))||peers.find(same);
  if(existing){templateIds.set(sourceId,existing.id);continue;}
  // A differing design remains a distinct template; never overwrite catalog
  // data on name/ID collision. The importing pages bind to the imported design.
  item.id=uid();templateIds.set(sourceId,item.id);
  templateSignatures.set(item,signature);peers.push(item);catalogIndex.set(key,peers);
  templates.push(item);addedTemplates.push(item);
 }
 const pageImages=new Map(publicIds);
 for(const asset of privateImages){
  pageImages.delete(asset.id);
  if(privateRemap.has(asset.id))pageImages.set(asset.id,privateRemap.get(asset.id));
 }
 v111RebindImages({portfolios,components},pageImages);
 for(const o of backupScenes(portfolios,components)){
  if(styleIds.has(o.styleId))o.styleId=styleIds.get(o.styleId);
  if(templateIds.has(o.templateSourceId))o.templateSourceId=templateIds.get(o.templateSourceId);
 }
 for(const t of addedTemplates)for(const o of t.objects||[])
  if(templateIds.has(o.templateSourceId))o.templateSourceId=templateIds.get(o.templateSourceId);
 for(const pg of portfolios.flatMap(p=>p.pages||[])){
  if(templateIds.has(pg.pageTemplateId))pg.pageTemplateId=templateIds.get(pg.pageTemplateId);
   else if(pg.pageTemplateId&&templates.some(t=>t.id===pg.pageTemplateId))
    throw Error('شناسهٔ قالب تاریخی در مبدأ موجود نیست ولی با قالب مقصد مشترک است؛ اتصال حدسی انجام نشد.');
  for(const layer of [...(pg.layers||[]),...(pg.snapshot?.layers||[])])
   if(templateIds.has(layer.templateSourceId))layer.templateSourceId=templateIds.get(layer.templateSourceId);
 }
 return {styleLibrary,templates,templateCategories,globalImageLibrary};
}
async function v111ExportProject(projectId){
 // Legacy entry point must produce the same complete ZIP as the project card.
 if(typeof window.v345ExportProjectZip!=='function'){
  alert('خروجی کامل ZIP پروژه هنوز آماده نیست.');return false;
 }
 return window.v345ExportProjectZip(projectId);
}
/* V129 TASK-046: the only single-portfolio JSON serializer.
   Whitelist the selected document and its referenced image originals; never
   clone workspace state, other portfolios or unrelated image catalogs. */
function portfolioComponentInstances(portfolio){
 return (portfolio.pages||[]).flatMap(page=>[...(page.visualObjects||[]),...(page.snapshot?.objects||[])].filter(o=>o.type==='custom'));
}
// The built-in catalogue is not stored in project customComponents.
function v290ScopedComponentRefs(portfolio){
 const refs=[];
 for(const page of portfolio.pages||[])for(const o of [...(page.visualObjects||[]),...(page.snapshot?.objects||[])]){
  if(o.type==='custom')refs.push({object:o,key:'componentId',id:o.componentId,builtin:false});
  if(o.type==='nspComponent'){
   const builtin=(window.V13.nsp?.builtins||[]).find(d=>d.id===o.nspDefinitionId);
   if(builtin&&builtin.nspBase!==o.nspBase)throw Error('نوع تعریف داخلی کامپوننت هتل سازگار نیست.');
   refs.push({object:o,key:'nspDefinitionId',id:o.nspDefinitionId,builtin:!!builtin&&Number(o.nspVersion||1)===1});
  }
 }
 return refs;
}
function v290ResolveScopedDefinition(definitions,ref){
 const found=(Array.isArray(definitions)?definitions:[]).filter(d=>d?.id===ref.id);
 if(!ref.id||found.length!==1)throw Error('تعریف یکتای کامپوننت پورتفولیو پیدا نشد.');
 const d=found[0];
 if((ref.key==='nspDefinitionId'&&d.nspBase!==ref.object.nspBase)||(ref.key==='componentId'&&d.nspBase))
  throw Error('نوع تعریف کامپوننت در فایل پورتفولیو سازگار نیست.');
 return d;
}
function vGeScopedDefinitions(portfolio,definitions){
 const refs=v290ScopedComponentRefs(portfolio).filter(ref=>!ref.builtin);
 const roots=refs.map(ref=>v290ResolveScopedDefinition(definitions,ref).id);
 return window.V13.componentDependencies.collect(definitions,roots);
}
function v290ImportScopedComponentRefs(portfolio,definitions){
 const mapped=new Map(),families=new Map(),additions=[];
 function rebindPin(pin,oldOwner,newOwner){
  if(!pin||pin.ownerId===undefined)return;
  if(pin.ownerId!==oldOwner||!newOwner)throw Error('هویت نسخهٔ سنجاق‌شده در انتقال پورتفولیو معتبر نیست.');
  pin.ownerId=newOwner; // Preserve closure-local root and nested definition IDs.
 }
 for(const source of vGeScopedDefinitions(portfolio,definitions)){
  const definition=v13Copy(source);
  // Preserve the full archived closure of each selected definition.
  definition.id=uid();mapped.set(source.id,definition.id);
  if(Array.isArray(definition.nspRevisions))for(const revision of definition.nspRevisions)revision.id=definition.id;
  // Common archive and pin snapshots retain their own closure-local IDs.
  for(const item of definition.geCommonRevisions||[])rebindPin(item.pin,source.id,definition.id);
  additions.push(definition);
 }
 for(const ref of v290ScopedComponentRefs(portfolio))if(!ref.builtin){
  const target=mapped.get(ref.id);
  if(ref.key==='componentId')rebindPin(ref.object.geCommonPin,ref.id,target);
  ref.object[ref.key]=target;
 }
 // Remap project-local edges and Variant identity in the same transaction.
 for(const def of additions){
  for(const o of def.objects||[])if(o.type==='custom'){
   const target=mapped.get(o.componentId);
   rebindPin(o.geCommonPin,o.componentId,target);o.componentId=target;
  }
  if(def.nspVariantGroup){
   const old=def.nspVariantGroup;
   if(!families.has(old))families.set(old,mapped.get(old)||uid());
   def.nspVariantGroup=families.get(old);
  }
 }
 return additions;
}
function v129PortfolioEnvelope(project,source){
 if(!source||!Array.isArray(source.pages))throw Error('پورتفولیوی انتخاب‌شده معتبر نیست.');
 const portfolio={id:source.id,name:source.name,pages:v13Copy(source.pages)};
 if(Object.hasOwn(source,'pageNumberDefinition'))portfolio.pageNumberDefinition=v13Copy(source.pageNumberDefinition);
 if(typeof source.createdAt==='string')portfolio.createdAt=source.createdAt;
 // The selected portfolio owns its manual records and controls even when
 // no object on the current page references an entry yet.
 const queryDependencies=window.V13.nsp?.portableProfiles?.(source,state)||source.nspDataProfiles;
 if(Array.isArray(queryDependencies)&&queryDependencies.length)portfolio.nspDataProfiles=v13Copy(queryDependencies);
 if(Array.isArray(source.nspDataControls))
  portfolio.nspDataControls=source.nspDataControls.map(c=>({
   id:c.id,type:c.type,name:c.name,...(c.type==='hotelContext'?{snapshot:v13Copy(c.snapshot??null),sourceProfileId:c.sourceProfileId||'',sourceProfileName:c.sourceProfileName||'',...(c.sourceKind?{sourceKind:c.sourceKind}:{}),...(c.dataMode?{dataMode:c.dataMode}:{})}:{}),entries:c.entries.map(e=>Object.fromEntries(
    ['id','name','nameFa','nameEn','assetId'].filter(k=>Object.hasOwn(e,k)).map(k=>[k,e[k]])))
  }));
 if(Array.isArray(source.nspHotels))
  portfolio.nspHotels=source.nspHotels.map(h=>({
   id:h.id,hotelName:h.hotelName,projectName:h.projectName,city:h.city,stars:h.stars,year:h.year,
   systems:v13Copy(h.systems),
   images:Object.fromEntries(Object.entries(h.images||{}).filter(([role])=>['large','small','square','rectangle'].includes(role))
    .map(([role,image])=>[role,{assetId:image.assetId}]))
  }));
 const customComponents=v13Copy(vGeScopedDefinitions(portfolio,project.data.customComponents));
 // Include only selected definitions and their archived dependency closures.
 // Archive-only assets/styles are mandatory dependencies, not unrelated catalog data.
 const required=v111AssetIds({portfolio,customComponents});
 const permittedImageFields=['id','name','src','thumbnail','width','height','type','size','hash','createdAt'];
 const images=(Array.isArray(project.data.imageLibrary)?project.data.imageLibrary:[])
  .filter(a=>a&&required.has(a.id))
  .map(a=>Object.fromEntries(permittedImageFields.filter(k=>a[k]!=null)
   .map(k=>[k,v13Copy(a[k])])));
 const shared=backupDependencies([portfolio],customComponents,images);
 const known=new Set([...images,...shared.publicImages].map(a=>a.id));
 const missing=[...required].filter(id=>!known.has(id));
 if(missing.length)throw Error('خروجی متوقف شد؛ '+missing.length+' تصویر ارجاع‌شده موجود نیست.');
 const manifest={
  scope:'single-portfolio',
  projectName:String(project.name||''),
  portfolioName:String(source.name||''),
  pageCount:portfolio.pages.length,
  privateImageCount:images.length,
  publicImageCount:shared.publicImages.length,
  componentCount:customComponents.length,
  includedFields:['portfolio','imageLibrary','publicImages','customComponents','templates','templateCategories','styleLibrary'],
  excludedFields:['projectWorkspaces','otherPortfolios','otherProjectImages','globalTemplates','globalImageLibrary','backups']
 };
 return {app:'NSP Portfolio Builder',kind:'NSP-Portfolio-Backup',
  schemaVersion:2,appVersion:window.V13.appVersion,portfolio,imageLibrary:images,customComponents,...shared,manifest};
}
async function v111ExportPortfolio(projectId,portfolioId){
 const project=v76ListProjects().find(p=>p.id===projectId);
 if(!project)return alert('پروژهٔ موردنظر پیدا نشد.');
 if(project.active)v13SyncPages();
 const source=project.data.portfolios?.find(p=>p.id===portfolioId);
 if(!source)return alert('پورتفولیوی انتخاب‌شده پیدا نشد.');
 try{
  const envelope=v129PortfolioEnvelope(project,source),m=envelope.manifest;
  const preview='پیش‌نمایش محتوای خروجی پورتفولیو\n\n'+
   'پروژه: '+m.projectName+'\nپورتفولیو: '+m.portfolioName+
   '\nصفحات: '+m.pageCount+'\nتصاویر خصوصی موردنیاز: '+m.privateImageCount+
   '\nتصاویر عمومی موردنیاز: '+m.publicImageCount+'\nکامپوننت‌های موردنیاز: '+m.componentCount+'\n\n'+
   'فقط همین پورتفولیو و تصاویر ارجاع‌شده (با دادهٔ اصلی تصاویر) در فایل قرار می‌گیرند.\n'+
   'سایر پروژه‌ها، پورتفولیوها، کتابخانه‌های نامرتبط و بکاپ‌ها حذف شده‌اند.\n\n'+
   'فایل JSON با این محدوده ایجاد شود؟';
  if(!confirm(preview))return;
  await v237SaveBackupJSON(envelope,'NSP_Portfolio_'+m.portfolioName+
   '_V'+window.V13.appVersion+'.json');
 }catch(error){alert('خروجی پورتفولیو انجام نشد: '+String(error.message||error));}
}
function v129ConfirmFullBackup(){
 if(confirm('این گزینه یک پشتیبان کامل از تمام پروژه‌ها و تصاویر خصوصی می‌سازد.\n'+
  'برای اشتراک یک پورتفولیو از «خروجی پورتفولیو» استفاده کنید.\n'+
  'پشتیبان کامل ایجاد شود؟'))download();
}
function canApplyBackupImport(owner){
 if(state!==owner)throw Error('پروژه در زمان خواندن فایل تغییر کرده است.');
 const {persistencePending,saveError,saveBlocked}=window.V13;
 if(v290OptimisticBusy||persistencePending||saveError||saveBlocked)
  throw Error('ابتدا وضعیت ذخیرهٔ پروژه را تعیین تکلیف کنید و سپس دوباره فایل را وارد کنید.');
 return v76ValidateCanSwitch();
}
let v264GitHubBusy=false;
async function v264ImportGitHub(){
 if(v264GitHubBusy||!v76ValidateCanSwitch())return;
 v264GitHubBusy=true;
 const owner=state;
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),30000);
 try{
  const response=await fetch('https://api.github.com/repos/comboci/NSP-Portfolio-Builder/contents/project%20file?ref=main',{signal:controller.signal});
  if(!response.ok)throw Error('GitHub HTTP '+response.status);
  const listing=await response.json();
  if(!Array.isArray(listing))throw Error('فهرست GitHub معتبر نیست.');
  const files=listing.filter(f=>f.type==='file'&&typeof f.name==='string'&&/\.json$/i.test(f.name)&&!f.name.includes('/')&&f.size<=V290_BACKUP_JSON_BYTES);
  if(!files.length)throw Error('فایل پروژه یافت نشد.');
  const choice=prompt('شماره پروژه GitHub را انتخاب کنید:\n'+files.map((f,i)=>(i+1)+'. '+f.name).join('\n'),'1');
  if(choice===null)return;
  const n=Number(choice);
  if(!Number.isInteger(n)||n<1||n>files.length)throw Error('شماره پروژه معتبر نیست.');
  const download=await fetch('https://raw.githubusercontent.com/comboci/NSP-Portfolio-Builder/main/project%20file/'+encodeURIComponent(files[n-1].name),{signal:controller.signal});
  if(!download.ok)throw Error('GitHub HTTP '+download.status);
  const blob=await download.blob();
  if(!canApplyBackupImport(owner))return;
  await v111ImportProject({files:[blob],value:''},true);
 }catch(e){alert('دریافت پروژه از GitHub انجام نشد: '+String(e.message||e));}
 finally{clearTimeout(timer);v264GitHubBusy=false;}
}
async function v111ImportProject(input,fromGitHub=false){
 const file=input.files?.[0];input.value='';if(!file)return;
 const owner=state;
 try{
  if(!v76ValidateCanSwitch())return;
  const backup=await v111ReadBackup(file);
  if(backup?.manifest?.format==='NSP-Repository-Project'&&window.V265RepositoryTransport?.hasExternal(backup))throw Error('این فایل به تصاویر بیرونی وابسته است؛ از بسته ZIP کامل یا JSON مستقل استفاده کنید.');
  if(!canApplyBackupImport(owner))return;
  const raw=backup.kind==='NSP-Project-Backup'?backup.project?.data:backup.state;
  if(!raw||typeof raw!=='object'||!Array.isArray(raw.portfolios))
   throw Error('فایل شامل یک پروژهٔ کامل با فهرست پورتفولیوها نیست.');
  const core=v13Copy(raw);
  for(const p of core.portfolios){const definitions=window.V13.nsp?.portableProfiles?.(p,raw,{preferLocal:backup.kind==='NSP-Project-Backup'});if(definitions?.length)p.nspDataProfiles=definitions;}
  for(const k of ['projectWorkspaces','activeWorkspaceId','activeWorkspaceName','globalTemplates','globalImageLibrary','globalImageAlbums','styleLibrary','globalQueries'])delete core[k];
  const dependencies=backup.kind==='NSP-Project-Backup'?backup:backupDependencies(core.portfolios,core.customComponents||[],core.imageLibrary||[],raw);
  const privateRemap=new Map(),globalIds=new Set((state.globalImageLibrary||[]).map(a=>a.id));
  for(const asset of core.imageLibrary||[])if(globalIds.has(asset.id))privateRemap.set(asset.id,uid());
  const shared=importBackupDependencies(dependencies,core.portfolios,core.customComponents||[],core.imageLibrary||[],privateRemap);
  shared.globalQueries=window.V13.nsp.prepareImportedQueries(core.portfolios,state);
  for(const asset of core.imageLibrary||[])if(privateRemap.has(asset.id))asset.id=privateRemap.get(asset.id);
  for(const album of core.imageAlbums||[])album.imageIds=(album.imageIds||[]).map(id=>privateRemap.get(id)||id);
  const candidate=v13NormalizeProject(Object.assign(core,shared));
  for(const key of Object.keys(shared)){shared[key]=candidate[key];delete candidate[key];}
  const name=String(backup.project?.name||raw.title||'پروژه واردشده').trim().slice(0,100)||'پروژه واردشده';
  if(fromGitHub){
   const normalize=x=>String(x||'').trim().normalize('NFKC').toLowerCase();
   const ids=new Set(core.portfolios.map(p=>p.id).filter(Boolean));
   if(v76ListProjects().some(p=>normalize(p.name)===normalize(name)||(p.data.portfolios||[]).some(pf=>ids.has(pf.id)))){
    alert('این پروژه یا پورتفولیوی آن قبلاً ثبت شده است.');return;
   }
  }
  if(!confirm('پروژهٔ «'+name+'» به‌صورت مستقل افزوده شود؟ پروژه‌های موجود دست‌نخورده می‌مانند.'))return;
  if(!canApplyBackupImport(owner))return;
  const entry={id:uid(),name,data:v291RemapProjectPortfolios(candidate)};
  const rollback=Object.fromEntries(Object.keys(shared).map(key=>[key,state[key]]));
  Object.assign(state,shared);
  state.projectWorkspaces.push(entry);
  // The imported entry is inactive until opened. Preserve an explicitly empty host.
  if(!await v77Persist(()=>{
   Object.assign(state,rollback);
   state.projectWorkspaces=state.projectWorkspaces.filter(p=>p!==entry);
   v78SyncGlobal();
  }))return;
  if(!v76ListProjects().some(p=>p.id===entry.id))
   throw Error('پروژه وارد شد، اما در فهرست پروژه‌ها قابل مشاهده نیست.');
  v77ExpandedProjects.add(entry.id);go('v76projects');
 }catch(error){alert('ورود یا نمایش پروژه کامل نشد؛ وضعیت ذخیره و فهرست پروژه‌ها را بررسی کنید.\n'+String(error.message||error));}
}
async function v111ImportPortfolio(projectId){
 const project=v76ListProjects().find(p=>p.id===projectId);
 if(!project)return alert('پروژهٔ مقصد پیدا نشد.');
 if(!v76ValidateCanSwitch())return;
 const owner=state,destination=project.data;
 const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='.json,application/json';
 fileInput.onchange=async()=>{
  const file=fileInput.files?.[0];if(!file)return;
  try{
   const backup=await v111ReadBackup(file);
   if(!canApplyBackupImport(owner))return;
   const fromWorkspace=backup.state?.portfolios;
   if(backup.kind!=='NSP-Portfolio-Backup'&&fromWorkspace?.length!==1)
    throw Error('برای ورود یک پورتفولیو، فایل خروجی همان پورتفولیو را انتخاب کنید.');
   const source=backup.kind==='NSP-Portfolio-Backup'?backup.portfolio:fromWorkspace[0];
   const assets=backup.kind==='NSP-Portfolio-Backup'?backup.imageLibrary:backup.state?.imageLibrary;
   if(!source||!Array.isArray(source.pages)||!Array.isArray(assets))
    throw Error('فایل پورتفولیو یا تصاویر موردنیاز آن معتبر نیست.');
   const target=v77Data(projectId);
   if(!target||target!==destination)throw Error('مالکیت پروژهٔ مقصد از زمان انتخاب فایل تغییر کرده است؛ ورود لغو شد.');
   if(target.designModel==='page-first'&&source.pages.some(p=>!isIndependentPage(p)))
    throw Error('پورتفولیوی ارث‌بر باید پیش از ورود به پروژهٔ مستقل به صفحه‌های مستقل تبدیل شود.');
   const clone=v100ClonePortfolio(source);
   if(backup.state){const queries=window.V13.nsp.portableProfiles(clone,backup.state);if(queries.length)clone.nspDataProfiles=queries;}
   const definitions=backup.kind==='NSP-Portfolio-Backup'?backup.customComponents:backup.state?.customComponents;
   const componentAdditions=v290ImportScopedComponentRefs(clone,definitions);
   const dependencies=backup.kind==='NSP-Portfolio-Backup'?backup:backupDependencies([clone],componentAdditions,assets,backup.state);
   const required=v111AssetIds({clone,componentAdditions}),remap=new Map(),additions=[];
   const local=Array.isArray(target.imageLibrary)?target.imageLibrary:[];
   for(const id of required){
    const imported=assets.find(a=>a.id===id);
    if(imported){
     const match=local.find(a=>a.src===imported.src);
     if(match){remap.set(id,match.id);continue;}
     if(typeof imported.src!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(imported.src))
      throw Error('اصل تصویر خصوصی «'+String(imported.name||id)+'» در فایل نیست. واردکردن ناقص مجاز نیست.');
     const asset=v13Copy(imported);asset.id=uid();
     additions.push(asset);remap.set(id,asset.id);continue;
    }
    if((dependencies.publicImages||[]).some(a=>a.id===id))continue;
    throw Error('تصویر سراسری با شناسهٔ «'+id+'» موجود نیست.');
   }
   const shared=importBackupDependencies(dependencies,[clone],componentAdditions,assets,remap);
   shared.globalQueries=window.V13.nsp.prepareImportedQueries([clone],state);
   const next=v13Copy(target);
   next.portfolios.push(clone);
   next.imageLibrary=[...local,...additions];
   next.customComponents=[...(target.customComponents||[]),...componentAdditions];
   const candidate=Object.assign(next,shared);
   const normalized=v13NormalizeProject(candidate);
   for(const key of Object.keys(shared))shared[key]=normalized[key];
   if(!confirm('پورتفولیو «'+String(source.name||'بدون نام')+'» به پروژهٔ «'+project.name+'» افزوده شود؟'))return;
   if(!canApplyBackupImport(owner)||v77Data(projectId)!==target)throw Error('پروژهٔ مقصد تغییر کرده است؛ ورود انجام نشد.');
   const before={portfolios:target.portfolios,imageLibrary:target.imageLibrary,customComponents:target.customComponents};
   const rollback=Object.fromEntries(Object.keys(shared).map(key=>[key,state[key]]));
   Object.assign(state,shared);
   // Keep the active portfolio's page-array alias intact. Only the newly imported
   // portfolio and the validated dependency catalogs are published.
   target.portfolios=[...before.portfolios,normalized.portfolios.find(p=>p.id===clone.id)];
   const addedAssets=new Set(additions.map(a=>a.id)),addedDefs=new Set(componentAdditions.map(d=>d.id));
   target.imageLibrary=[...local,...normalized.imageLibrary.filter(a=>addedAssets.has(a.id))];
   target.customComponents=[...(before.customComponents||[]),...normalized.customComponents.filter(d=>addedDefs.has(d.id))];
   if(!await v77Persist(()=>{Object.assign(target,before);Object.assign(state,rollback);v78SyncGlobal();}))return;
   v77ExpandedProjects.add(projectId);go('v76projects');
  }catch(error){alert('ورود یا نمایش پورتفولیو کامل نشد؛ وضعیت ذخیره و مقصد را بررسی کنید.\n'+String(error.message||error));}
 };
 fileInput.click();
}
async function v111PrintPortfolio(projectId,portfolioId){
 if(!v76ValidateCanSwitch())return;
 if(projectId!==state.activeWorkspaceId&&!(await v76SwitchProject(projectId)))return;
 const target=state.portfolios.find(p=>p.id===portfolioId);
 if(!target)return alert('پورتفولیوی انتخاب‌شده پیدا نشد.');
 return window.v30PrintPortfolio(portfolioId);
}
function v111ChoosePrintPortfolio(projectId){
 const project=v76ListProjects().find(p=>p.id===projectId);
 if(!project)return;
 const items=project.data.portfolios||[];
 if(!items.length)return alert('این پروژه پورتفولیویی برای چاپ ندارد.');
 if(items.length===1){v111PrintPortfolio(projectId,items[0].id);return;}
 const choice=prompt('پورتفولیوی موردنظر برای چاپ را انتخاب کنید:\n'+items.map((p,i)=>(i+1)+' — '+p.name).join('\n'));
 if(choice===null)return;
 const n=Number(choice);
 if(!Number.isInteger(n)||n<1||n>items.length)return alert('شمارهٔ پورتفولیو معتبر نیست.');
 v111PrintPortfolio(projectId,items[n-1].id);
}

/* RR-056—061: project registry and page metadata utilities. */
function v225CurrentAuthor(){
 try{return String(localStorage.getItem('nsp-portfolio-page-author')||'').trim().slice(0,80)||'کاربر محلی';}
 catch(e){return 'کاربر محلی';}
}
function v225SetAuthor(){
 const current=v225CurrentAuthor();
 const next=prompt('نام سازندهٔ صفحه‌های جدید (در همین مرورگر، بدون احراز هویت):',current==='کاربر محلی'?'':current);
 if(next===null)return;
 const name=String(next).trim().slice(0,80);
 if(!name){alert('نام سازنده نمی‌تواند خالی باشد.');return;}
 try{localStorage.setItem('nsp-portfolio-page-author',name);render();}
 catch(e){alert('تنظیم نام سازنده ذخیره نشد: '+String(e));}
}
function v225Date(value){
 if(!value)return 'ثبت نشده';
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return 'ثبت نشده';
 return new Intl.DateTimeFormat('fa-IR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d);
}
function v225Icon(type){
 const shapes={
  project:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  portfolio:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  page:'<path d="M6 2h8l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z"/><path d="M14 2v6h5M8 12h8M8 16h8"/>'
 };
 return '<svg class="v225-icon v225-icon-'+type+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[type]||shapes.page)+'</svg>';
}
async function v230ChangeProjectCreator(id){
 const p=v76ListProjects().find(x=>x.id===id);if(!p)return false;
 const entry=p.active?null:state.projectWorkspaces.find(x=>x.id===id);
 const prior=p.active?(state.activeWorkspaceCreator||''):(entry?.createdBy||'');
 const input=prompt('نام ایجادکنندهٔ پروژه:',prior||v225CurrentAuthor());
 if(input===null)return false;
 const value=String(input).trim().slice(0,80);
 if(!value)return alert('نام ایجادکننده نمی‌تواند خالی باشد.');
 if(p.active)state.activeWorkspaceCreator=value;else entry.createdBy=value;
 if(!await v77Persist(()=>{if(p.active)state.activeWorkspaceCreator=prior;else entry.createdBy=prior;}))return false;
 render();return true;
}
function v76Projects(){
 const link=(fn,...args)=>esc(fn+'('+args.map(JSON.stringify).join(',')+')');
 const projects=v76ListProjects();
 const cards=projects.map(project=>{
  const portfolios=Array.isArray(project.data.portfolios)?project.data.portfolios:[];
  const expanded=v77ExpandedProjects.has(project.id);
  const creator=project.active?(state.activeWorkspaceCreator||''):(project.createdBy||project.data?.activeWorkspaceCreator||'');
  const created=project.active?state.activeWorkspaceCreatedAt:(project.createdAt||project.data?.activeWorkspaceCreatedAt);
  const subtree=expanded?'<div class="v223-pf-tree">'+
    (portfolios.length?portfolios.map(pf=>{
     const edit=link('v77EditPortfolio',project.id,pf.id);
     const toggle=esc('v272TogglePortfolioHeader(event,'+JSON.stringify(project.id)+','+JSON.stringify(pf.id)+')');
     const toggleRow=esc('v272TogglePortfolioRow(event,'+JSON.stringify(project.id)+','+JSON.stringify(pf.id)+')');
     const doubleRow=esc('v285DoubleClickPortfolio(event,'+JSON.stringify(project.id)+','+JSON.stringify(pf.id)+')');
     const pages=Array.isArray(pf.pages)?pf.pages:[];
     const pagesExpanded=v243ExpandedPortfolios.has(v243PortfolioKey(project.id,pf.id));
     const panelId=v285PortfolioPanelId(project.id,pf.id);
     return '<div class="v223-pf-item"><div class="v223-pf-top v272-pf-row" onclick="'+toggleRow+'" ondblclick="'+doubleRow+'">'+
      '<button type="button" id="'+esc(panelId+'-toggle')+'" class="v223-pf-open v272-pf-header" onclick="'+toggle+'" aria-expanded="'+pagesExpanded+'" aria-controls="'+esc(panelId)+'" title="یک کلیک: باز / بسته کردن فهرست صفحات؛ دوبار کلیک: ورود به طراح پورتفولیو">'+
      '<span class="v243-pf-toggle" aria-hidden="true">'+(pagesExpanded?'▾':'▸')+'</span>'+v225Icon('portfolio')+
      '<span class="v272-pf-name">'+esc(pf.name)+'</span><span class="v243-pf-count">'+pages.length+' صفحه</span></button>'+
      '<div class="v258-pf-actions">'+
      '<button type="button" class="btn" onclick="'+edit+'" title="باز کردن پورتفولیو در طراح صفحات">باز کردن</button>'+
      '<button type="button" class="btn danger" onclick="'+link('v77DeletePortfolio',project.id,pf.id)+'">حذف</button>'+
      '<details class="v223-pf-tools"><summary aria-label="سایر عملیات پورتفولیو '+esc(pf.name)+'">•••</summary><div class="v223-pf-menu">'+
      '<button type="button" onclick="'+link('v77RenamePortfolio',project.id,pf.id)+'">تغییر نام</button>'+
      '<button type="button" onclick="'+link('v77CopyPortfolio',project.id,pf.id)+'">کپی</button>'+
      '<button type="button" onclick="'+link('v111ExportPortfolio',project.id,pf.id)+'">خروجی پورتفولیو</button>'+
      '<button type="button" onclick="'+link('v111PrintPortfolio',project.id,pf.id)+'">چاپ / PDF</button>'+
      '</div></details></div></div>'+
      '<div id="'+esc(panelId)+'" class="v243-pf-pages"'+(pagesExpanded?'':' hidden')+'>'+
      (pagesExpanded?v285PortfolioPageTable(project.id,pf.id,pages):'')+
      '</div></div>';
    }).join(''):'<p class="muted">این پروژه هنوز پورتفولیو ندارد.</p>')+'</div>':'';
  return '<div class="v223-project-entry"><div class="v223-project-head">'+
   '<button class="v223-project-arrow" onclick="'+link('v77ToggleProject',project.id)+'" aria-expanded="'+expanded+'">'+(expanded?'▾':'▸')+'</button>'+
   '<button class="v223-project-name" onclick="'+link('v77ToggleProject',project.id)+'">'+v225Icon('project')+
    '<span>'+esc(project.name)+'</span></button>'+
   '<div class="v230-project-meta"><span>ایجادکننده: <b>'+esc(creator||'ثبت نشده')+'</b></span><span>تاریخ: '+esc(v225Date(created))+'</span><small>'+portfolios.length+' پورتفولیو</small></div>'+
   '<div class="v223-project-buttons"><button class="btn primary" onclick="'+link('v77AddPortfolio',project.id)+'">+ پورتفولیو</button>'+
   '<button class="btn" onclick="'+link('v76RenameProject',project.id)+'">نام</button>'+ 
   '<button class="btn" onclick="'+link('v230ChangeProjectCreator',project.id)+'">سازنده</button>'+
   '<button class="btn" onclick="'+link('v77CopyProject',project.id)+'">کپی</button>'+
   '<button class="btn" onclick="'+link('v265SaveRepository',project.id)+'">ذخیره پروژه</button>'+
    '<button class="btn" onclick="'+link('v223ExportProject',project.id)+'">Export ZIP</button>'+
   '<button class="btn" onclick="'+link('v111ImportPortfolio',project.id)+'">Import</button>'+
   '<button class="btn danger" onclick="'+link('v77DeleteProject',project.id)+'">حذف</button></div></div>'+subtree+'</div>';
 }).join('');
 return '<section class="v76-projects v223-projects"><div class="v223-projects-bar"><h2>لیست پروژه‌ها</h2>'+
  '<div class="toolbar"><button class="btn primary" onclick="v76AddProject()">+ افزودن پروژه</button><button type="button" class="btn" onclick="v265OpenRepository()" title="ورود فایل JSON مستقل به سرور">باز کردن پروژه</button>'+
  '</div></div>'+
  (projects.length?'<div class="v223-project-tree">'+cards+'</div>':
   '<div class="v225-empty-projects">هیچ پروژه‌ای وجود ندارد. با «افزودن پروژه» یک پروژهٔ جدید بسازید.</div>')+'</section>';
}

v76InitProjects();

const v8OldRender=render;
render=function(){
 v8Init();
 if(tab!=='v76projects')return v8OldRender();
 tab='dashboard';v8OldRender();tab='v76projects';
 document.getElementById('app').innerHTML=v76Projects();
 document.querySelectorAll('#nav .nav-subitem').forEach(button=>
  button.classList.toggle('active',button.getAttribute('onclick')==="go('v76projects')"));
};
const v13StateRender=render;render=function(){v13StateRender();v13UpdateSaveStatus()};render();

