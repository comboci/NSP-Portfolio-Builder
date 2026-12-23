
/* NSP Resume Map: shared offline SVG renderer. Geometry: geoBoundaries / OSM, ODbL 1.0. */
(function(root){
 'use strict';
 // The server assembly contains only small content-addressed descriptors.
 // The historical native/inline renderer remains compatible, but parses on use.
 const slots={iran:{value:null,descriptor:null,flight:null},world:{value:null,descriptor:null,flight:null}};
 let data=null,iran=null,world=null,measure=undefined,cityById=null,cityByName=null,backgroundCities=[];
 const jobs=new WeakMap();
 let observer=null;
 const sections=new Map();
 document.addEventListener('toggle',event=>{const el=event.target;if(el.matches?.('[data-nsp-map-section]'))sections.set(el.dataset.nspMapSection,el.open);},true);
 document.addEventListener('click',event=>{const b=event.target.closest?.('[data-nsp-map-refresh]');if(!b||b.matches(':disabled'))return;const N=root.V13?.nsp,p=N?.pfc?.();if(p)void N.refreshHotelContext?.(p,b.dataset.nspMapRefresh);});
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // [default, minimum, maximum] for numeric values; arrays for enums.
 const schema={
  mapBackground:'#ffffff',regionFill:'#e9eff0',provinceBorder:'#ffffff',provinceBorderWidth:[0.8,0,10],selectedRegionColor:'#f7931e',
  showProvinceBorders:true,showProvinceNames:true,showCityNames:false,showLegend:false,legendStyle:['compact','boxed'],legendPosition:['bottom-left','bottom-right'],legendFontSize:[10,6,30],legendBackground:'#ffffff',legendTextColor:'#30474b',fitMap:true,mapPadding:[16,0,100],
  labelLanguage:['fa','en'],labelFontFamily:'Calibri',labelFontSize:[12,4,80],labelColor:'#30474b',provinceLabelFontSize:[12,4,80],cityLabelFontSize:[10,4,80],labelOffsetX:[0,-100,100],labelOffsetY:[0,-100,100],avoidLabelOverlap:true,
  showMarkers:true,markerStyle:['pin','dot','circle'],markerColor:'#f7931e',markerBorderColor:'#ffffff',markerSize:[12,2,80],markerOpacity:[1,0,1],showHotelCount:true,countPosition:['inside','beside'],countFontSize:[10,4,80],countTextColor:'#ffffff',
  hotelContext:'',groupBy:['city','province','country'],countMode:['hotels','projects'],showEmptyRegions:true,clusterMarkers:true,clusterRadius:[24,4,100]
 };
 function clean(raw={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('تنظیمات نقشه معتبر نیست.');
  const out={};
  for(const [k,s] of Object.entries(schema)){
   let v=raw[k];
   if(Array.isArray(s)){
    if(typeof s[0]==='number'){v=v==null?s[0]:Number(v);if(!Number.isFinite(v))throw Error('مقدار نقشه معتبر نیست: '+k);out[k]=Math.max(s[1],Math.min(s[2],v));}
    else {v=v??s[0];if(!s.includes(v))throw Error('گزینهٔ نقشه معتبر نیست: '+k);out[k]=v;}
   }else if(typeof s==='boolean'){if(v!=null&&typeof v!=='boolean')throw Error('گزینهٔ نقشه باید درست/نادرست باشد.');out[k]=v??s;}
   else {
    v=v??s;if(typeof v!=='string'||v.length>160)throw Error('متن تنظیم نقشه معتبر نیست.');
    if(s.startsWith('#')&&!/^#[a-f0-9]{6}$/i.test(v))throw Error('رنگ نقشه معتبر نیست.');
    if(k==='labelFontFamily'&&!/^[\p{L}\p{N} ,_-]{1,120}$/u.test(v))throw Error('نام فونت نقشه معتبر نیست.');
    out[k]=v;
   }
  }
  return out;
 }
 const key=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c_-]+/g,'').toLowerCase();
 function install(kind,value){
  if(!value||!Number.isFinite(value.width)||value.width<=0||!Number.isFinite(value.height)||value.height<=0||
     !Array.isArray(value.provinces)||!value.provinces.length||!Array.isArray(value.cities))throw Error('Invalid map dataset.');
  if(kind==='iran'){
   const data=value;
  if(data.cityEncoding==='tuple-v1')data.cities=data.cities.map(c=>({id:c[0],fa:c[1],en:c[2],provinceId:c[3],latitude:c[4],longitude:c[5],population:c[6],capital:c[7],aliases:c[8],point:[Math.round((c[5]-data.origin.longitude)*data.origin.scale*100)/100,Math.round((-Math.log(Math.tan(Math.PI/4+c[4]*Math.PI/360))*180/Math.PI-data.origin.mercatorY)*data.origin.scale*100)/100]}));
   const byId=new Map(),byName=new Map(),background=[];
   for(const city of data.cities){
    byId.set(city.id,city);
    for(const name of new Set([city.fa,city.en,...city.aliases].map(key).filter(Boolean))){
     const bucket=byName.get(name)||[];bucket.push(city);byName.set(name,bucket);
    }
    if(background.length<200&&(city.capital||city.population>=15000))background.push(city);
   }
   iran=value;cityById=byId;cityByName=byName;backgroundCities=background;
  }else world=value;
  if(kind==='iran')data=iran;
  slots[kind].value=value;return value;
 }
 function ready(kind){
  const slot=slots[kind];
  if(slot.value||slot.descriptor)return slot.value;
  const source=document.getElementById('nsp-'+kind+'-map-data');
  if(!source)throw Error('Map descriptor missing.');
  const parsed=JSON.parse(source.textContent);
  if(parsed?.external===true){
   if(parsed.kind!==kind||!/^[a-f0-9]{64}$/.test(parsed.sha256||'')||
      !Number.isSafeInteger(parsed.bytes)||parsed.bytes<1||parsed.bytes>32*1024*1024)
    throw Error('Invalid map descriptor.');
   slot.descriptor=Object.freeze(parsed);return null;
  }
  return install(kind,parsed);
 }
 function load(kind){
  const existing=ready(kind);if(existing)return Promise.resolve(existing);
  const slot=slots[kind];if(slot.flight)return slot.flight;
  const descriptor=slot.descriptor;
  slot.flight=(async()=>{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
   try{
    const response=await fetch('./editor-static-'+descriptor.sha256+'.json',
     {credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'default',signal:controller.signal});
    if(!response.ok||!/^application\/json(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('Map request failed.');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length!==descriptor.bytes||!root.NspSha256?.hex||await root.NspSha256.hex(bytes)!==descriptor.sha256)
     throw Error('Map content identity mismatch.');
    const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    return install(kind,value);
   }finally{clearTimeout(timer);}
  })().finally(()=>{slot.flight=null;});
  return slot.flight;
 }
 const provinceFor=r=>data.provinces.find(p=>p.id===r.provinceId||[p.fa,p.en].some(n=>key(n)===key(r.provinceFa||r.provinceEn)));
 function cityFor(r){const province=provinceFor(r),hint=r.provinceId||r.provinceFa||r.provinceEn;if(hint&&!province)return null;if(r.cityGeonamesId){const c=cityById.get(r.cityGeonamesId);return c&&(!province||c.provinceId===province.id)?c:null;}const candidates=(cityByName.get(key(r.cityFa||r.cityEn))||[]).filter(c=>!province||c.provinceId===province.id);return candidates.length===1?candidates[0]:null;}
 const idOk=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_.:-]{0,127}$/i.test(v);
 function snapshot(value){
  if(value==null)return null;
  if(!value||value.schemaVersion!==1||value.source?.provider!=='NSPOffice'||!idOk(value.source.profileId)||
   value.source.kind!=null&&!['legacy','query'].includes(value.source.kind)||
   value.source.kind==='query'&&(!idOk(value.source.revision)||!(/^[a-f0-9]{64}$/).test(value.source.connectionId||''))||
   value.source.connectionId!=null&&(typeof value.source.connectionId!=='string'||!(/^[a-f0-9]{64}$/).test(value.source.connectionId))||typeof value.loadedAt!=='string'||!Number.isFinite(Date.parse(value.loadedAt))||!Array.isArray(value.records)||value.records.length>2000)throw Error('Hotel Context snapshot معتبر نیست.');
  const ids=new Set();
  for(const r of value.records){
   if(!r||!idOk(r.recordId)||ids.has(r.recordId)||![r.hotelId,r.projectId].some(idOk)||['hotelId','projectId'].some(k=>r[k]!=null&&!idOk(r[k])))throw Error('شناسهٔ رکورد Hotel Context معتبر نیست.');
   ids.add(r.recordId);
   for(const k of ['cityFa','cityEn','provinceFa','provinceEn','countryCode','country','countryFa','countryEn','hotelName','hotelNameFa','hotelNameEn','projectName','cityGeonamesId','provinceId','lastModified'])if(r[k]!=null&&(typeof r[k]!=='string'||r[k].length>300))throw Error('فیلد Hotel Context معتبر نیست.');
   if(r.hotelImages!=null){if(typeof r.hotelImages!=='object'||Array.isArray(r.hotelImages))throw Error('نقش‌های تصویر هتل معتبر نیستند.');for(const [role,image] of Object.entries(r.hotelImages))if(!['large','small','square','rectangle'].includes(role)||!image||!idOk(image.assetId))throw Error('ارجاع تصویر هتل معتبر نیست.');}
   for(const k of ['description','resumeText'])if(r[k]!=null&&(typeof r[k]!=='string'||r[k].length>60000))throw Error('متن رزومه معتبر نیست یا بیش از حد بزرگ است.');
   if(r.implementedSystems!=null&&(!Array.isArray(r.implementedSystems)||r.implementedSystems.length>100||r.implementedSystems.some(x=>typeof x!=='string'||x.length>300)))throw Error('سامانه‌های Hotel Context معتبر نیستند.');
   if(r.stars!=null&&(!Number.isInteger(r.stars)||r.stars<1||r.stars>5)||r.projectYear!=null&&(!Number.isInteger(r.projectYear)||r.projectYear<0||r.projectYear>3000))throw Error('ستاره یا سال پروژه معتبر نیست.');
   if((r.latitude!=null)!==(r.longitude!=null)||r.latitude!=null&&(!Number.isFinite(r.latitude)||!Number.isFinite(r.longitude)||Math.abs(r.latitude)>90||Math.abs(r.longitude)>180))throw Error('مختصات Hotel Context معتبر نیست.');
  }
  return value;
 }
 const contexts=scope=>(scope?.nspDataControls||[]).filter(c=>c.type==='hotelContext');
 function connection(s,scope){
  const control=contexts(scope).find(c=>c.id===s.hotelContext);
  if(!control)return {status:'Not Connected',records:[],loadedAt:''};
  try {const snap=snapshot(control.snapshot),liveState=root.V13?.nsp?.hotelContextState?.(scope,control.id);return {status:liveState==='Loading'?'Loading':liveState==='Failed'?(snap?'Cached':'Failed'):snap?((root.V13?.nsp?.currentSnapshot?.(scope,control)??(snap.source.profileId===control.sourceProfileId))?'Loaded':'Cached'):'Not Connected',records:snap?.records||[],loadedAt:snap?.loadedAt||''};}
  catch {return {status:'Failed',records:[],loadedAt:''};}
 }
 function groupedRecords(s,scope,geometry=ready('iran'),link=connection(s,scope)){
  if(!geometry)throw Error('Map geometry is not ready.');
  const groups=new Map();let skipped=0;
  for(const r of link.records.slice().sort((a,b)=>a.recordId.localeCompare(b.recordId,'en',{numeric:true}))){
   if(geometry===world){
    const country=world.provinces.find(p=>p.id===r.countryCode),identity=s.countMode==='hotels'?r.hotelId:r.projectId;
    if(!country||!identity){skipped++;continue;}
    let groupId,point,fa,en;
    if(s.groupBy==='country'||s.groupBy==='province'){groupId=country.id;point=country.label;fa=country.fa;en=country.en;}
    else {
     const city=country.id==='IR'?cityFor(r):null;
     if(city){groupId=country.id+':'+city.id;point=[(city.longitude+180)*1000/360,(90-city.latitude)*500/180];fa=city.fa||r.cityFa||city.en;en=city.en;}
     else if(r.latitude!=null&&r.longitude!=null&&(r.cityFa||r.cityEn)){
      // Supplied coordinates only. These points summarize records in the named city.
      groupId=country.id+':'+key(r.cityFa||r.cityEn);point=[(r.longitude+180)*1000/360,(90-r.latitude)*500/180];fa=r.cityFa||r.cityEn;en=r.cityEn||r.cityFa;
     }else {skipped++;continue;}
    }
    const g=groups.get(groupId)||{id:groupId,countryId:country.id,point,fa,en,identities:new Set()};g.identities.add(identity);groups.set(groupId,g);continue;
   }
   if(r.countryCode&&r.countryCode!=='IR'){skipped++;continue;}
   const city=cityFor(r);
   const province=data.provinces.find(p=>p.id===(r.provinceId||city?.provinceId)||[p.fa,p.en].some(n=>key(n)===key(r.provinceFa||r.provinceEn)));
   if(!r.countryCode&&!province){skipped++;continue;}
   const identity=s.countMode==='hotels'?r.hotelId:r.projectId;
   if(!identity){skipped++;continue;}
   let groupId,point,fa,en;
   // The country summary has one stable national display anchor, never the first hotel's location.
   if(s.groupBy==='country'){groupId='IR';point=[geometry.width/2,geometry.height/2];fa='ایران';en='Iran';}
   else if(s.groupBy==='province'&&province){groupId=province.id;point=province.label;fa=province.fa;en=province.en;}
   else if(s.groupBy==='city'&&city){groupId=city.id;point=city.point;fa=city.fa||r.cityFa||city.en;en=city.en;}
   else if(s.groupBy==='city'&&r.latitude!=null&&r.longitude!=null&&(r.cityFa||r.cityEn)){
    groupId='city:'+key(r.cityFa||r.cityEn)+':'+(province?.id||'IR');
    point=[(r.longitude-data.origin.longitude)*data.origin.scale,(-Math.log(Math.tan(Math.PI/4+r.latitude*Math.PI/360))*180/Math.PI-data.origin.mercatorY)*data.origin.scale];
    if(!point.every(Number.isFinite)||point[0]<0||point[1]<0||point[0]>data.width||point[1]>data.height){skipped++;continue;}
    fa=r.cityFa||r.cityEn;en=r.cityEn||r.cityFa;
   }
   else {skipped++;continue;}
   const region=s.groupBy==='country'?{countryId:'IR'}:{provinceId:province?.id||city?.provinceId};
   const g=groups.get(groupId)||{id:groupId,...region,point,fa,en,identities:new Set()};g.identities.add(identity);groups.set(groupId,g);
  }
  return {...link,skipped,groups:[...groups.values()].map(g=>({...g,count:g.identities.size})).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id))};
 }
 const pendingSelector='[data-nsp-map-pending]';
 const recordKeys=['recordId','hotelId','projectId','cityGeonamesId','provinceId','provinceFa','provinceEn','cityFa','cityEn','countryCode','latitude','longitude'];
 function captureLink(link){
  // Never retain the full workspace, source credentials, hotel images or descriptions.
  return {status:link.status,loadedAt:link.loadedAt,records:link.records.map(r=>
   Object.fromEntries(recordKeys.filter(k=>r[k]!==undefined).map(k=>[k,r[k]])))};
 }
 function required(o,s,link){
  if(o.type!=='worldResume')return ['iran'];
  // World country totals do not need the large Iranian city catalogue.
  return s.showCityNames||(s.groupBy==='city'&&link.records.some(r=>r.countryCode==='IR'))?['world','iran']:['world'];
 }
 function pendingNodes(root){
  return [...(root.matches?.(pendingSelector)?[root]:[]),...root.querySelectorAll(pendingSelector)];
 }
 function watch(){
  if(observer||typeof MutationObserver!=='function')return;
  observer=new MutationObserver(changes=>{
   for(const change of changes)for(const node of change.addedNodes){
    if(node.nodeType!==1)continue;
    for(const pending of pendingNodes(node))if(pending.dataset.nspMapState!=='error')
     void hydrateNode(pending).catch(()=>{});
   }
  });
  observer.observe(document.body,{childList:true,subtree:true});
 }
 function hydrateNode(node){
  if(!node.isConnected)return Promise.resolve();
  const running=jobs.get(node);if(running)return running;
  const token=node.getAttribute('data-nsp-map-pending');
  const job=(async()=>{
   try{
    const p=JSON.parse(token),o=p.object,s=clean(o.mapOptions),link=p.link;
    if(!['iranResume','worldResume'].includes(o.type)||!Number.isFinite(o.w)||!Number.isFinite(o.h)||
       !['Not Connected','Loading','Cached','Failed','Loaded'].includes(link.status)||
       !Array.isArray(link.records)||link.records.length>2000)throw Error('Invalid pending map.');
    await Promise.all(required(o,s,link).map(load));
    if(!node.isConnected||node.getAttribute('data-nsp-map-pending')!==token)return;
    const template=document.createElement('template');
    template.innerHTML=renderReady(o,{editor:p.editor===true},s,link);
    node.replaceWith(template.content);
   }catch(error){
    if(node.isConnected&&node.getAttribute('data-nsp-map-pending')===token){
     node.dataset.nspMapState='error';node.textContent='بارگذاری نقشه انجام نشد.';
     const retry=document.createElement('button');retry.type='button';retry.textContent='تلاش مجدد';
     retry.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();void hydrateNode(node).catch(()=>{});});
     node.append(retry);
    }
    throw error;
   }
  })().finally(()=>jobs.delete(node));
  jobs.set(node,job);return job;
 }
 async function hydrate(container){
  await Promise.all(pendingNodes(container).map(hydrateNode));
  if(container.isConnected&&pendingNodes(container).length)throw Error('داده نقشه برای خروجی آماده نیست.');
 }
 function render(o,opts={}){
  const s=clean(o.mapOptions),scope=Object.hasOwn(opts,'nspScope')?opts.nspScope:root.V13?.pageOwner?.(o),link=connection(s,scope);
  if(required(o,s,link).every(kind=>!!ready(kind)))return renderReady(o,opts,s,link);
  watch();
  const payload={object:{type:o.type,w:Math.max(1,Number(o.w)),h:Math.max(1,Number(o.h)),mapOptions:s},editor:!!opts.editor,link:captureLink(link)};
  return '<span role="status" data-nsp-map-pending="'+esc(JSON.stringify(payload))+'" style="display:grid;place-content:center;width:100%;height:100%;font:12px Tahoma,sans-serif;color:#536973;background:#f4f7f8">در حال بارگذاری نقشه…</span>';
 }
 function renderReady(o,opts,s,link){
  const data=o.type==='worldResume'?world:iran,mapTitle=o.type==='worldResume'?'World Resume':'Iran Resume';
  if(!data)throw Error('Map geometry is not ready.');
  const w=Math.max(1,o.w),h=Math.max(1,o.h),pad=Math.min(s.mapPadding,w/4,h/4);
  if(measure===undefined)measure=document.createElement('canvas').getContext('2d');
  const legendHeight=s.showLegend?s.legendFontSize*1.5+10:0,aw=Math.max(1,w-pad*2),ah=Math.max(1,h-pad*2-legendHeight);
  // Fit preserves the projection; fill mode crops centrally without stretching geography.
  const scale=(s.fitMap?Math.min:Math.max)(aw/data.width,ah/data.height);
  const tx=(w-data.width*scale)/2,ty=pad+(ah-data.height*scale)/2;
  const bound=groupedRecords(s,null,data,link);
  // A national aggregate occupies the national outline as a whole, not an arbitrary province.
  const iranCountry=o.type!=='worldResume'&&s.groupBy==='country'&&bound.groups.some(g=>g.countryId==='IR');
  const occupied=new Set(iranCountry?data.provinces.map(p=>p.id):bound.groups.map(g=>o.type==='worldResume'?g.countryId:g.provinceId));
  let svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+mapTitle+'" viewBox="0 0 '+w+' '+h+'" width="100%" height="100%" style="display:block;overflow:hidden;background:'+s.mapBackground+'"><title>'+mapTitle+' — '+(o.type==='worldResume'?'Natural Earth':'geoBoundaries / OpenStreetMap contributors')+'</title>';
  svg+='<g transform="translate('+tx+' '+ty+') scale('+scale+')">';
  for(const p of data.provinces){if(!s.showEmptyRegions&&bound.loadedAt&&!occupied.has(p.id))continue;svg+='<g data-province-id="'+p.id+'">'+p.paths.map(d=>'<path d="'+d+'" fill="'+(occupied.has(p.id)?s.selectedRegionColor:s.regionFill)+'" fill-rule="evenodd" stroke="'+(s.showProvinceBorders?s.provinceBorder:'none')+'" stroke-width="'+(s.provinceBorderWidth/scale)+'" stroke-linejoin="round"/>').join('')+'</g>';}
  svg+='</g>';
  const boxes=[];
  const addLabel=(text,x,y,fs)=>{
   if(measure)measure.font=fs+'px '+s.labelFontFamily;
   const bw=measure?measure.measureText(text).width:text.length*fs*.6,bh=fs*1.3,b=[x-bw/2,y-bh/2,x+bw/2,y+bh/2];
   if(b[0]<pad||b[1]<pad||b[2]>w-pad||b[3]>h-pad-legendHeight)return;
   if(s.avoidLabelOverlap&&boxes.some(a=>b[0]<a[2]+3&&b[2]>a[0]-3&&b[1]<a[3]+3&&b[3]>a[1]-3))return;
   boxes.push(b);svg+='<text x="'+x+'" y="'+y+'" text-anchor="middle" dominant-baseline="central" direction="'+(s.labelLanguage==='fa'?'rtl':'ltr')+'" style="font-family:'+esc(s.labelFontFamily)+';font-size:'+fs+'px;fill:'+s.labelColor+'">'+esc(text)+'</text>';
  };
  let markers=bound.groups.map(g=>({...g,x:tx+g.point[0]*scale,y:ty+g.point[1]*scale,ids:new Set(g.identities),members:[g]}));
  if(s.clusterMarkers){const clusters=[];for(const m of markers){const c=clusters.find(c=>Math.hypot(c.x-m.x,c.y-m.y)<=s.clusterRadius);if(c){c.members.push(m);for(const id of m.ids)c.ids.add(id);c.count=c.ids.size;}else clusters.push(m);}markers=clusters;}
  if(s.showMarkers)for(const m of markers){
   const r=s.markerSize/2;boxes.push([m.x-r-2,m.y-(s.markerStyle==='pin'?2*r:r)-2,m.x+r+2+(s.showHotelCount&&s.countPosition==='beside'?String(m.count).length*s.countFontSize*.65+4:0),m.y+r+2]);
   const title=m.members.map(g=>(s.labelLanguage==='fa'?g.fa:g.en)+': '+g.count).join(' · ');
   svg+='<g transform="translate('+m.x+' '+m.y+')" opacity="'+s.markerOpacity+'">'+(opts.editor?'<title>'+esc(title)+'</title>':'');
   if(s.markerStyle==='pin')svg+='<path d="M0 '+r+' C'+(-2*r)+' '+(-r)+' '+(-r)+' '+(-2*r)+' 0 '+(-2*r)+' C'+r+' '+(-2*r)+' '+(2*r)+' '+(-r)+' 0 '+r+'Z" fill="'+s.markerColor+'" stroke="'+s.markerBorderColor+'"/>';
   else svg+='<circle r="'+r+'" fill="'+(s.markerStyle==='circle'?s.mapBackground:s.markerColor)+'" stroke="'+(s.markerStyle==='circle'?s.markerColor:s.markerBorderColor)+'" stroke-width="'+(s.markerStyle==='circle'?2:1)+'"/>';
   if(s.showHotelCount)svg+='<text x="'+(s.countPosition==='beside'?r+4:0)+'" y="'+(s.markerStyle==='pin'&&s.countPosition==='inside'?-r/2:0)+'" dominant-baseline="central" text-anchor="'+(s.countPosition==='beside'?'start':'middle')+'" style="font:'+s.countFontSize+'px '+esc(s.labelFontFamily)+';fill:'+s.countTextColor+'">'+m.count+'</text>';
   svg+='</g>';
   if(s.showCityNames&&s.groupBy==='city')addLabel(m.members.length>1?(s.labelLanguage==='fa'?'چند شهر':'Cities'):s.labelLanguage==='fa'?m.fa:m.en,m.x+s.labelOffsetX,m.y+r+s.cityLabelFontSize+s.labelOffsetY,s.cityLabelFontSize*s.labelFontSize/12);
  }
  if(!s.showMarkers&&s.showCityNames&&s.groupBy==='city')for(const g of bound.groups)addLabel(s.labelLanguage==='fa'?g.fa:g.en,tx+g.point[0]*scale+s.labelOffsetX,ty+g.point[1]*scale+s.labelOffsetY,s.cityLabelFontSize*s.labelFontSize/12);
  // Cities with records take precedence; other capital labels follow by population.
  if(s.showCityNames)for(const c of backgroundCities){if(bound.groups.some(g=>g.id===c.id||g.id==='IR:'+c.id))continue;if(!s.showEmptyRegions&&bound.loadedAt&&!occupied.has(o.type==='worldResume'?'IR':c.provinceId))continue;const point=o.type==='worldResume'?[(c.longitude+180)*1000/360,(90-c.latitude)*500/180]:c.point;addLabel(s.labelLanguage==='fa'?(c.fa||c.en):c.en,tx+point[0]*scale+s.labelOffsetX,ty+point[1]*scale+s.labelOffsetY,s.cityLabelFontSize*s.labelFontSize/12);}
  if(s.showProvinceNames)for(const p of data.provinces){
   if(!s.showEmptyRegions&&bound.loadedAt&&!occupied.has(p.id))continue;
   const text=s.labelLanguage==='fa'?p.fa:p.en,fs=s.provinceLabelFontSize*s.labelFontSize/12;
   const x=tx+p.label[0]*scale+s.labelOffsetX,y=ty+p.label[1]*scale+s.labelOffsetY;
   addLabel(text,x,y,fs);
  }
  if(s.showLegend){const caption=s.labelLanguage==='fa'?(s.countMode==='hotels'?'هتل‌ها':'پروژه‌ها'):(s.countMode==='hotels'?'Hotels':'Projects'),lw=Math.min(w-pad*2,caption.length*s.legendFontSize*.8+36),lx=s.legendPosition==='bottom-right'?w-pad-lw:pad,ly=h-pad-legendHeight;
   svg+='<g>'+(s.legendStyle==='boxed'?'<rect x="'+lx+'" y="'+ly+'" width="'+Math.max(1,lw)+'" height="'+legendHeight+'" rx="3" fill="'+s.legendBackground+'" stroke="'+s.provinceBorder+'"/>':'')+'<circle cx="'+(lx+10)+'" cy="'+(ly+legendHeight/2)+'" r="4" fill="'+s.markerColor+'"/><text x="'+(lx+22)+'" y="'+(ly+legendHeight/2)+'" dominant-baseline="central" style="font-family:'+esc(s.labelFontFamily)+';font-size:'+s.legendFontSize+'px;fill:'+s.legendTextColor+'">'+caption+'</text></g>';
  }
  svg+='<a href="'+(o.type==='worldResume'?'https://www.naturalearthdata.com/':'https://www.openstreetmap.org/copyright')+'"><text x="4" y="'+(h-3)+'" style="font:7px Calibri,sans-serif;fill:#536973">'+(o.type==='worldResume'?'Natural Earth (public domain)':'© OpenStreetMap contributors · geoBoundaries (ODbL)')+' · GeoNames (CC BY 4.0)</text></a></svg>';
  // Connection status is editor chrome, never part of the printable SVG.
  if(opts.editor){
   const faTitle=o.type==='worldResume'?'رزومه جهانی':'رزومه ایران';
   const faStatus={'Not Connected':'بدون اتصال','Loading':'در حال بارگذاری','Cached':'نسخهٔ ذخیره‌شده','Loaded':'بارگذاری‌شده','Failed':'ناموفق'}[bound.status]??'نامشخص';
   const badgeEn=mapTitle+' · '+bound.status+(bound.skipped?' · Unmapped: '+bound.skipped:'');
   const badgeFa=faTitle+' · '+faStatus+(bound.skipped?' · بدون موقعیت: '+bound.skipped.toLocaleString('fa-IR'):'');
   svg+='<span class="no-print" data-pb-map-badge-en="'+esc(badgeEn)+'" data-pb-map-badge-fa="'+esc(badgeFa)+'" style="position:absolute;bottom:12px;right:4px;padding:2px 5px;background:#fff3dc;color:#77551a;font:11px Calibri,sans-serif;pointer-events:none">'+esc(badgeEn)+'</span>';
  }
  return svg;
 }
 const groups=[
  ['Map',[['mapBackground','Map Background Color'],['regionFill','Region Fill Color'],['provinceBorder','Province Border Color'],['provinceBorderWidth','Province Border Width'],['selectedRegionColor','Selected Region Color'],['showProvinceBorders','Show Province Borders'],['showProvinceNames','Show Province Names'],['showCityNames','Show City Names'],['showLegend','Show Legend'],['legendStyle','Legend Style'],['legendPosition','Legend Position'],['legendFontSize','Legend Font Size'],['legendBackground','Legend Background'],['legendTextColor','Legend Text Color'],['fitMap','Fit Map'],['mapPadding','Map Padding']]],
  ['Labels',[['labelLanguage','Label Language'],['labelFontFamily','Label Font Family'],['labelFontSize','Label Font Size'],['labelColor','Label Color'],['provinceLabelFontSize','Province Label Font Size'],['cityLabelFontSize','City Label Font Size'],['labelOffsetX','Label Offset X'],['labelOffsetY','Label Offset Y'],['avoidLabelOverlap','Avoid Label Overlap']]],
  ['Markers',[['showMarkers','Show Markers'],['markerStyle','Marker Style'],['markerColor','Marker Color'],['markerBorderColor','Marker Border Color'],['markerSize','Marker Size'],['markerOpacity','Marker Opacity'],['showHotelCount','Show Hotel Count'],['countPosition','Count Position'],['countFontSize','Count Font Size'],['countTextColor','Count Text Color']]],
  ['Data',[['hotelContext','Hotel Context'],['groupBy','Group By'],['countMode','Count Mode'],['showEmptyRegions','Show Empty Regions']]]
 ];
 function canRefresh(s,scope,bound){
  if(bound.status==='Loading')return false;
  const control=contexts(scope).find(c=>c.id===s.hotelContext);
  if(!control?.sourceProfileId)return false;
  const nsp=root.V13?.nsp;
  return nsp?.sourceKind?.(control)!=='query'||nsp.dataProfile?.(scope,control.sourceProfileId)?.entity==='projects';
 }
 function panel(o,off,scope){
  const s=clean(o.mapOptions),bound=connection(s,scope);let out='';
  for(const [title,fields] of groups){
   const sectionKey=o.id+':'+title;
   out+='<details class="nsp-map-section" data-nsp-map-section="'+esc(sectionKey)+'" '+(sections.get(sectionKey)!==false?'open':'')+'><summary>'+title+'</summary><fieldset class="nsp-property">';
   if(title==='Data')out+='<p class="muted" data-nsp-map-status aria-live="polite">'+bound.status+'</p>';
   for(const [k,label] of fields){
    const def=schema[k],v=s[k];
    const caption=o.type==='worldResume'?label.replace('Province','Country'):label;
    const attr=' data-v13-property="map.'+k+'" aria-label="'+esc(caption)+'" data-pb-map-label="'+esc(caption)+'" '+(off?'disabled':'');
    out+='<label>'+caption+'</label>';
    if(k==='hotelContext')out+='<select'+attr+'><option value="">— Not Connected —</option>'+contexts(scope).map(c=>'<option value="'+esc(c.id)+'" '+(root.V13?.nsp?.systemControlName?.(c)?'data-pb-system-map-control-name ':'')+(v===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select>';
    else if(Array.isArray(def)&&typeof def[0]==='string')out+='<select'+attr+'>'+def.map(x=>'<option value="'+x+'" '+(v===x?'selected':'')+'>'+({fa:'Persian',en:'English'}[x]||x)+'</option>').join('')+'</select>';
    else if(typeof def==='boolean')out+='<input type="checkbox"'+attr+' '+(v?'checked':'')+'>';
    else out+='<input type="'+(Array.isArray(def)?'number':def.startsWith('#')?'color':'text')+'"'+attr+' value="'+esc(v)+'"'+(Array.isArray(def)?' min="'+def[1]+'" max="'+def[2]+'" step="any"':'')+'>';
   }
   if(title==='Markers')out+='<label>Cluster Markers</label><input type="checkbox" data-v13-property="map.clusterMarkers" aria-label="Cluster Markers" '+(s.clusterMarkers?'checked ':'')+(off?'disabled':'')+'><label>Cluster Radius</label><input type="number" min="4" max="100" data-v13-property="map.clusterRadius" aria-label="Cluster Radius" value="'+s.clusterRadius+'" '+(off?'disabled':'')+'>';
   if(title==='Data')out+='<button type="button" class="btn" data-nsp-map-refresh="'+esc(s.hotelContext)+'" '+(off||!canRefresh(s,scope,bound)?'disabled':'')+'>Refresh</button><p class="muted" data-nsp-map-last-loaded>Last Loaded: '+esc(bound.loadedAt||'—')+'</p><p class="muted">City markers indicate city totals, not hotel coordinates.</p>'+'<p class="muted" data-nsp-map-project-count '+(bound.records.length&&!bound.records.some(r=>r.hotelId)?'':'hidden')+'>این منبع شناسهٔ هتل ندارد؛ برای شمارش از Count Mode: Projects استفاده کنید.</p>';
   out+='</fieldset></details>';
  }
  return out;
 }

 // Canvas-only edits and asynchronous fetches keep the current inspector mounted.
 // Update the existing controls so focus, section disclosure, and React mirrors survive.
 function syncPanel(o,off,scope){
  const el=document.querySelector('[data-nsp-map-section="'+CSS.escape(o.id+':Data')+'"]');
  if(!el)return;
  const s=clean(o.mapOptions),bound=connection(s,scope);
  const put=(selector,value)=>{const node=el.querySelector(selector);if(node&&node.textContent!==value)node.textContent=value;};
  put('[data-nsp-map-status]',bound.status);
  put('[data-nsp-map-last-loaded]','Last Loaded: '+(bound.loadedAt||'—'));
  const button=el.querySelector('[data-nsp-map-refresh]');
  if(button){
   if(button.dataset.nspMapRefresh!==s.hotelContext)button.dataset.nspMapRefresh=s.hotelContext;
   const disabled=!!off||!canRefresh(s,scope,bound);if(button.disabled!==disabled)button.disabled=disabled;
  }
  const notice=el.querySelector('[data-nsp-map-project-count]');
  const hidden=!bound.records.length||bound.records.some(r=>r.hotelId);
  if(notice&&notice.hidden!==hidden)notice.hidden=hidden;
 }
 root.NspResumeMap={clean,render,panel,syncPanel,snapshot,connection,contexts,groupedRecords,hydrate,
  stats:()=>Object.fromEntries(Object.entries(slots).map(([kind,slot])=>[kind,{loaded:!!slot.value,loading:!!slot.flight}]))};
})(window);
