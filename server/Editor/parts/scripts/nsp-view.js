
/* Editable component layouts from P4/P5; only existing renderer primitives. */
(function installNspHotelCardLayouts(N){
 'use strict';
 const order=['name','stars','city','year','systems','province','country','description','resumeText'],roles=['large','small','square','rectangle'];
 const clamp=(v,d,min,max)=>v==null||v===''||!Number.isFinite(Number(v))?d:Math.min(max,Math.max(min,Number(v)));
 const str=x=>x==null?'':String(x).trim();
 function location(hotel,opt){
  const city=str(hotel.city),country=str(hotel.country);
  if(opt.cardLocation!=='city-country')return city;
  if(!city||!country||city.toLowerCase()===country.toLowerCase())return city||country;
  return city+(opt.direction==='rtl'?'، ':', ')+country;
 }
 const paint=(x,d)=>/^(?:#[0-9a-f]{3,8}|transparent)$/i.test(str(x))?str(x):d;
 function bind(o,scope,tools,hotel,base,r,grid,layoutKey){
  let {x,y,w,h}=r;if(w<8||h<8)return [];
  const opt=o.nspOptions||{},out=[];
  // The instance and primitive IDs are opaque. Carry slot/layout roles independently.
  const withPart=(primitive,part)=>({...primitive,nspLayoutKey:layoutKey,nspLayoutPart:part});
  const fields=new Set(Array.isArray(opt.fields)?opt.fields:order);
  const custom=Array.isArray(opt.elementOrder)?opt.elementOrder:str(opt.elementOrder).split(/[,،\s]+/);
  const selectedOrder=[...new Set([...custom,...order])].filter(q=>order.includes(q));
  const dir=(opt.layoutDirection==='rtl'||opt.layoutDirection==='ltr')?opt.layoutDirection:(o.direction==='ltr'?'ltr':'rtl');
  const rtl=dir==='rtl',showPhoto=opt.showImage!==false,role=roles.includes(opt.imageRole)?opt.imageRole:(grid?'rectangle':'large');
  const photo=showPhoto?hotel.images?.[role]:null,share=showPhoto?(grid?.55:.527):0;
  const crop=typeof opt.imageEdit==='string'?opt.imageEdit:(opt.imageEdit&&typeof opt.imageEdit==='object'?JSON.stringify(opt.imageEdit):'');
  const bg=paint(opt.background,'#ffffff'),ink=paint(opt.color,'#0a223e'),orange='#ef9221';
  const border=paint(opt.borderColor,grid?'#808285':'transparent'),edge=clamp(opt.borderWidth,grid?1:0,0,12);
  const pad=grid?.034:.047,tx=x+(share+pad)*w,tw=Math.max(2,w*(1-share-2*pad));
  function emit(slot,value,top,height,size,color,boxX=tx,boxW=tw,extra={}){
   if(value===''||value==null)return;
   if(boxW<2||height<2){
    out.nspIssue='فضای نمایش یک فیلد هتل کافی نیست؛ داده حذف نشده است.';
    return;
   }
   const part=slot==='systems-heading'||slot.startsWith('system-name-')?'systems':slot;
   out.push(withPart(tools.text(base+'-'+slot,String(value),boxX,top,boxW,height,o,{fontFamily:opt.fontFamily||o.fontFamily||'Tahoma',fontSize:Math.max(2,size),color,direction:opt.direction==='ltr'?'ltr':'rtl',textAlign:opt.align|| (rtl?'right':'left'),...extra}),part));
  }
  const radius=grid?clamp(opt.cardRadius,0,0,Math.min(w,h)/2):0;
  const paintsFrame=bg!=='transparent'||edge>0;
  if(paintsFrame||grid)out.push(withPart(tools.primitive(base+'-frame','shape',x,y,w,h,{background:bg,borderColor:border,borderWidth:edge,cornerRadius:radius,visible:paintsFrame}),'frame'));
  if(photo?.assetId)out.push(withPart(tools.primitive(base+'-photo','image',x,y,w*share,h,{assetId:photo.assetId,objectFit:'cover',...(radius?{nspCardPhotoRadius:radius}:{}),...(crop?{imageEdit:crop}:{})}),'image'));
  // Keep each row inside the card. Grid needs more vertical capacity for
  // its narrow label boxes; space is limited by the remaining bottom margin.
  const rows=grid?[[.08,.27],[.37,.11],[.50,.11],[.63,.11],[.76,.21]]:[[.177,.138],[.328,.04],[.405,.044],[.472,.044],[.55,.153]];
  const body=clamp(opt.fontSize,grid?h*.055:h*.0258,2,100);
  const space=Math.min(clamp(opt.spacing,0,0,60),Math.max(0,(1-rows[4][0]-rows[4][1])*h/4));
  const mode=['none','text','icon','both'].includes(opt.systemMode)?opt.systemMode:'both';
  const stars=Number(hotel.stars),vals={name:str(hotel.hotelName||hotel.projectName),stars:Number.isInteger(stars)&&stars>0&&stars<=5?Array(stars).fill('★').join(opt.cardSpacedStars?'\u2009':''):'',city:location(hotel,opt),year:str(hotel.year),province:str(hotel.province),country:str(hotel.country),description:str(hotel.description),resumeText:str(hotel.resumeText)};
  const shown=selectedOrder.filter(k=>fields.has(k)&&(k==='systems'||vals[k])),variableRows=shown.some(k=>!['name','stars','city','year','systems'].includes(k));
  for(let i=0;i<selectedOrder.length;i++){
   const key=selectedOrder[i];if(!fields.has(key)||key!=='systems'&&!vals[key])continue;
   const ordinal=shown.indexOf(key),row=variableRows?[.08+.84*ordinal/shown.length,.84/shown.length]:rows[i];
   const top=y+row[0]*h+(variableRows?0:i*space),rh=Math.max(0,Math.min(row[1]*h,y+h-top));
   if(key==='systems'){
    if(mode==='none')continue;
    if(!rh){if(hotel.systems?.length)out.nspIssue='فضای نمایش سیستم‌های هتل کافی نیست.';continue;}
    const systems=tools.systems(hotel,scope)||[],gap=Math.max(1,Math.min(8,tw*.02)),vertical=['vertical','column'].includes(opt.iconLayout);
    const heading=!grid&&opt.cardSystemsHeading!==false&&rh>20?Math.min(rh*.28,body*1.35):0;
    if(heading&&systems.length)emit('systems-heading',rtl?'سیستم‌های اجراشده':'IMPLEMENTED SYSTEMS',top,heading,Math.min(body*1.04,heading*.82),orange,tx,tw,{fontWeight:'bold'});
    const av=Math.max(0,rh-heading-(heading?gap:0)),first=top+rh-av;
    const icon=clamp(opt.iconSize,Math.min(grid?16:36,av*.65),4,100),boxH=vertical?Math.min(av,Math.max(icon,body*1.35)):av;
    const numCols=Math.max(1,Math.min(systems.length,mode==='icon'?12:3,Math.floor((tw+gap)/(Math.min(tw,icon+gap)+gap))));
    const colW=vertical?tw:Math.max(2,(tw-(numCols-1)*gap)/numCols);
    // Horizontal columns are already allocated above. Dividing the same width back can round 2 down to 1.
    const total=vertical?Math.floor((av+gap)/(boxH+gap)):numCols;
    const limit=Math.max(0,vertical?total:Math.min(numCols,total));
    if(systems.length>limit)out.nspIssue='همهٔ سیستم‌های اجراشده در کارت جا نمی‌شوند؛ اندازه یا چیدمان را تغییر دهید.';
    systems.slice(0,limit).forEach((sys,j)=>{
     const sy=first+(vertical?j*(boxH+gap):0),sx=tx+(!vertical?(rtl?tw-colW-j*(colW+gap):j*(colW+gap)):0);
     const iconSide=Math.min(icon,boxH,colW),useIcon=(mode==='icon'||mode==='both')&&!!sys?.assetId&&iconSide>=2;
     if((mode==='icon'||mode==='both')&&!useIcon&&!sys.missing)out.nspIssue='آیکون یک سیستم موجود نیست یا در کادر جا نمی‌شود.';
     if(useIcon)out.push(withPart(tools.primitive(base+'-system-icon-'+j,'image',sx+(rtl?colW-iconSide:0),sy,iconSide,iconSide,{assetId:sys.assetId,objectFit:'contain'}),'systems'));
     if(mode==='text'||mode==='both'){
      const label=tools.systemCaption(sys,opt),inset=useIcon?iconSide+gap:0;
      emit('system-name-'+j,label,sy,boxH,Math.min(body*.84,boxH*.72),ink,sx+(rtl?0:inset),colW-inset,{fontWeight:'bold',nspSystemCaption:true});
     }
    });
   }else{
    const scale=key==='name'?(grid?1.9:2.37):key==='stars'?1.1:1;
    emit(key,vals[key],top,rh,Math.min(body*scale,rh*(key==='name'?.48:.86)),key==='stars'?orange:ink,tx,tw,{fontWeight:key==='name'?'bold':'normal'});
   }
  }
  return out;
 }
 N.layoutView=function(o,scope,tools){
  const rs=tools.records(o,scope)||[];if(!rs.length)return [];
  return bind(o,scope,tools,rs[0],o.id+'-view',{x:0,y:0,w:clamp(o.w,0,0,10000),h:clamp(o.h,0,0,10000)},false,'view');
 };
 N.layoutGrid=function(o,scope,tools){
  const rs=tools.records(o,scope)||[],opts=o.nspOptions||{};if(!rs.length)return [];
  const w=clamp(o.w,0,0,10000),h=clamp(o.h,0,0,10000),cols=Math.floor(clamp(opts.cols,4,1,12)),count=Math.floor(clamp(opts.count,4,1,100));
  const gap=clamp(opts.gap,Math.min(24,w*.022),0,200),maxW=(w-(cols-1)*gap)/cols;
  if(maxW<8||h<8){const out=[];out.nspIssue='کادر Hotel Grid برای کارت‌ها کافی نیست.';return out;}
  const cardW=clamp(opts.cardW||null,maxW,8,maxW),n=Math.max(1,Math.ceil(count/cols));
  const defaultH=Math.min(cardW*(274/525.5),Math.max(8,(h-(n-1)*gap)/n)),cardH=clamp(opts.cardH||null,defaultH,8,h);
  const cropRows=Math.max(0,Math.floor((h+gap+.0001)/(cardH+gap))),rtl=opts.layoutDirection==='rtl'||(opts.layoutDirection!=='ltr'&&o.direction!=='ltr');
  const limit=Math.min(rs.length,count,cols*cropRows),out=[];
  if(limit<rs.length)out.nspIssue='همهٔ هتل‌های انتخاب‌شده در Grid جا نمی‌شوند یا سقف رکورد کم است.';
  // Defer complete overflow rows instead of partially painting truncated cards.
  for(let i=0;i<limit;i++){
   const row=Math.floor(i/cols),col=i%cols,x=rtl?w-cardW-col*(cardW+gap):col*(cardW+gap);
   const card=bind(o,scope,tools,rs[i],o.id+'-card-'+i,{x,y:row*(cardH+gap),w:cardW,h:cardH},true,i);
   out.push(...card);if(card.nspIssue)out.nspIssue=[...new Set([out.nspIssue,card.nspIssue].filter(Boolean))].join(' ');
  }
  return out;
 };
const s=N.slot;
N.builtin('nsp-hotel-view','Hotel View','hotelView',720,470,[
s('hv-img','image','image',0,0,376,470),s('hv-name','name','text',412,66,280,63,'نام هتل'),
s('hv-stars','stars','text',412,143,280,34,'★★★★★'),s('hv-city','city','text',412,190,280,38,'شهر'),
s('hv-year','year','text',412,238,280,38,'سال اجرا'),s('hv-systems','systems','text',412,300,280,110,'سیستم‌ها')]);

N.builtin('nsp-hotel-grid','Hotel Grid','hotelGrid',900,480,[
s('hg-img','image','image',0,0,240,215),s('hg-name','name','text',260,23,160,45,'نام هتل'),
s('hg-stars','stars','text',260,70,160,25,'★★★★★'),s('hg-city','city','text',260,102,160,22,'شهر'),
s('hg-year','year','text',260,132,160,22,'سال اجرا'),s('hg-systems','systems','text',260,163,160,42,'سیستم‌ها')]);
})(window.V13.nsp);
