
window.V13=window.V13||{};
const research=JSON.parse(document.getElementById('seed').textContent);
const KEY='workspace';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||('id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
// Provider identity is explicit metadata, not a global rewrite of source text.
(function bindServerIdentity(){
const nspPersistenceMode=document.querySelector('meta[name="nsp-persistence-mode"]')?.content;
const nspBackend=({ 'sqlserver-mig003':'sqlserver', 'sqlite-mig006':'sqlite' })[nspPersistenceMode];
if(!nspBackend)throw Error('Missing or unsupported server persistence contract.');
// Release policy: preserve storage key and schema unless a migration is intentional.
Object.assign(window.V13,{appVersion:Number(document.querySelector('meta[name="application-version"]').content),schemaVersion:2,storageKey:KEY,storageBackend:nspBackend,storageLabel:nspBackend==='sqlite'?'SQLite':'SQL Server',dirty:false,saveError:'',startupNotice:'',saveBlocked:false,lastSavedAt:null});
})();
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
   throw Error('مقدار قید چیدمان خودکار معتبر نیست.');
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
  throw Error('تنظیم چیدمان خودکار معتبر نیست.');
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
 // Mark only newly generated seed data; an identically named older/imported
 // portfolio may have been named by a person and must remain literal.
 const portfolio={id:'portfolio-original',name:'پورتفولیوی اصلی',pages:[]};
 portfolio.pbDefaultName={id:portfolio.id,kind:'portfolio',v:3,seed:'initial-workspace'};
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
// An already checked parent chain is rooted; reuse it within this definition only.
function vGeValidateRegionParents(objects,missingMessage,circularMessage){
 const blocks=new Map(objects.filter(item=>item.type==='block').map(item=>[item.id,item]));
 const rooted=new Set();
 for(const item of objects){
  const path=new Set([item.id]);
  for(let parent=item.blockId;parent&&!rooted.has(parent);){
   const block=blocks.get(parent);
   if(!block)throw Error(missingMessage);
   if(path.has(parent))throw Error(circularMessage);
   path.add(parent);
   parent=block.blockId;
  }
  for(const id of path)if(blocks.has(id))rooted.add(id);
 }
}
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
   vGeValidateRegionParents(d.objects,"رابطهٔ Region نسخهٔ سنجاق‌شده نامعتبر است.","رابطهٔ Region نسخهٔ سنجاق‌شده نامعتبر است.");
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
 if(s.pageNumberControls!==undefined){
  if(!Array.isArray(s.pageNumberControls))throw Error('Invalid Page Number catalog');
  v13Unique(s.pageNumberControls,'Page Number');
  s.pageNumberControls=s.pageNumberControls.map(x=>v363ValidatePageNumberDefinition(x));
 }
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
 if(s.templateCategories==null)s.templateCategories=[
  {id:'cover',name:'جلد',pbSystemTemplateGroup:'cover'},
  {id:'contents',name:'فهرست',pbSystemTemplateGroup:'contents'},
  {id:'about',name:'معرفی',pbSystemTemplateGroup:'about'},
  {id:'projects',name:'پروژه‌ها',pbSystemTemplateGroup:'projects'},
  {id:'gallery',name:'گالری',pbSystemTemplateGroup:'gallery'},
  {id:'final',name:'صفحه پایانی',pbSystemTemplateGroup:'final'},
  {id:'other',name:'سایر',pbSystemTemplateGroup:'other'}];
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
  vGeValidateRegionParents(c.objects,"والد Region Block در تعریف کامپوننت پیدا نشد.","چرخه در والدهای Region Block کامپوننت مجاز نیست.");
 }
 const componentGraph=vGeComponentGraph(s.customComponents);
 if(!Array.isArray(s.portfolios))throw Error('فهرست پورتفولیوها معتبر نیست.');v13Unique(s.portfolios,'پورتفولیو');
 if(!s.portfolios.length&&Array.isArray(s.pages)&&s.pages.length)
  throw Error('صفحه‌های ذخیره‌شده بدون پورتفولیوی مالک هستند؛ پیش از بازیابی، نسخهٔ خام را حفظ کنید.');
 for(const pfo of s.portfolios){pfo.name=v13Text(pfo.name,'پورتفولیو','نام پورتفولیو');if(!Array.isArray(pfo.pages))throw Error('صفحات پورتفولیو نامعتبر است.');v13Unique(pfo.pages,'صفحه');if(Object.hasOwn(pfo,'pageNumberDefinition'))pfo.pageNumberDefinition=v363ValidatePageNumberDefinition(pfo.pageNumberDefinition);for(const p of pfo.pages){
  p.title=v13Text(p.title,'صفحه','عنوان');p.body=v13Text(p.body,'','متن صفحه');p.image=v13Text(p.image,'','تصویر');p.chartLabels=v13Text(p.chartLabels,'','برچسب نمودار');p.chartValues=v13Text(p.chartValues,'','داده نمودار');
  if(p.pageNumberControlId!=null)v13Id(p.pageNumberControlId,'Page Number');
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
