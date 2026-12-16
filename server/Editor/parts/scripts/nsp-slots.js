
(function(){
'use strict';const V=V13,N=V.nsp;
function validateSlots(items,base){
 if(items.length>128)throw Error('تعداد عناصر تعریف بیشتر از حد مجاز است.');
 // Apply only sanitized object primitives; no script, raw URL, or arbitrary nested component survives.
 return N.definitionEditor.cleanSlots(items,base);
}
function validateDefinitions(s){
 const builtin=new Map(N.builtins.map(x=>[x.id,x]));
 for(const d of s.customComponents||[]){
  const original=builtin.get(d.id);
  if(d.nspBase==null){if(original)throw Error('شناسهٔ تعریف پیش‌فرض رزرو شده است.');continue;}
  if((original&&(original.nspBase!==d.nspBase||d.nspVersion<2||d.nspStatus!=='published'))||!N.kinds.includes(d.nspBase)||!N.idOk(d.id)||!N.named(d.name)||!Number.isInteger(d.nspVersion)||d.nspVersion<1||
     !['draft','published'].includes(d.nspStatus)||d.width<40||d.height<40||d.width>1191||d.height>842)throw Error('تعریف تخصصی معتبر نیست.');
  d.objects=validateSlots(d.objects,d.nspBase);
  const revision=V13.graphicsCore.componentRevisions;
  const variant=revision.variant(d.nspVariantGroup,d.nspVariantLabel);
  if(variant.nspVariantGroup&&!N.idOk(variant.nspVariantGroup))throw Error('شناسهٔ خانوادهٔ Variant معتبر نیست.');
  delete d.nspVariantGroup;delete d.nspVariantLabel;Object.assign(d,variant);
  const history=revision.normalizeHistory(d.nspRevisions,d);
  if(history.length){
   d.nspRevisions=history.map(r=>{
    if(r.width<40||r.width>1191||r.height<40||r.height>842)throw Error('کادر نسخهٔ بایگانی نامعتبر است.');
    return {...r,objects:validateSlots(r.objects,r.nspBase)};
   });
  }else delete d.nspRevisions;
 }
}
// Dynamic slot style is explicit; data text, image identity, and component versions
// stay with the bound record. Visual effects belong to the saved definition.
function slotStyle(slot,keys){
 return Object.fromEntries(keys.filter(key=>slot[key]!==undefined).map(key=>[key,slot[key]]));
}
const boxStyleKeys=['opacity','rotation','flipH','flipV','transformPivot','cornerRadius','borderColor','borderWidth','shadowX','shadowY','shadowBlur','shadowStrength'];
const typeStyleKeys=['fontFamily','fontWeight','fontStyle','color','colorSource','direction','textAlign','verticalAlign','lineHeight','background'];
function scaledFont(slot,fallback,sx,sy){
 const size=Number(slot.fontSize??fallback);
 return Math.max(6,Math.min(300,(Number.isFinite(size)?size:20)*Math.min(sx,sy)));
}
function applySlots(o,primitives,_p,tools){
 if(o.nspUseLayout!==false)return primitives;
 const slots=N.definitionEditor.effectiveSlots(o),size=o.nspDesignSize;
 const boxes=new Map(),groups=new Map(),base=[];
 for(const p of primitives){
  if(o.nspBase==='hotelText')continue; // Hotel Names is reflowed directly in its saved slot.
  const key=p.nspLayoutKey,kind=p.nspLayoutPart;
  if(key==null||!kind)continue;
  if(kind==='frame'){boxes.set(key,p);if(p.visible!==false)base.push(p);continue;}
  if(!groups.has(key))groups.set(key,{});
  const g=groups.get(key);(g[kind]||=[]).push(p);
 }
 if(o.nspBase==='hotelGrid'&&!boxes.size)return base;
 const bounds=o.nspBase==='hotelGrid'?[...boxes]:[[o.nspBase==='hotelText'?'single':'view',{x:0,y:0,w:o.w,h:o.h}]];
 for(const [key,box] of bounds){
  const dyn=groups.get(key)||{},sx=box.w/size.w,sy=box.h/size.h;
  for(const s of slots){
   if(s.visible===false)continue;
   const x=box.x+s.x*sx,y=box.y+s.y*sy,w=s.w*sx,h=s.h*sy;
   if(!s.nspField){
    // Legacy Resume3 stores these captions as authored static companions to the Year
    // slot. Hide only the known companions when that record's year projection is absent.
    const companion=(o.nspBase==='hotelView'&&s.id==='year-prefix'||o.nspBase==='hotelGrid'&&s.id==='grid-year-prefix')&&
     s.type==='text'&&/^(?:year|سال)\s*[:：]\s*$/iu.test(String(s.text||'').trim());
    if(companion&&!dyn.year?.length)continue;
    const {id,type,locked,nspField,...styles}=s;
    base.push(tools.primitive(o.id+'-'+key+'-static-'+id,type,x,y,w,h,{...styles,x,y,w,h,locked:false}));continue;
   }
   if(s.nspField==='hotelText'){
    // Reflow data inside the saved slot; rows discarded by the full-size default
    // layout must not determine capacity for a differently styled custom slot.
    if(!V.graphicsCore.scene.shouldPaint(s))continue;
    const fontSize=scaledFont(s,o.nspOptions.fontSize,sx,sy),lineHeight=s.lineHeight??o.nspOptions.lineHeight;
    const effects={...slotStyle(s,boxStyleKeys.concat(typeStyleKeys)),fontSize,lineHeight};
    const laidOut=N.layoutText({...o,w:w+16,h:h+8,nspOptions:{...o.nspOptions,fontSize,lineHeight,
     recordGap:o.nspOptions.recordGap*sy,indent:Math.min(Math.max(0,w-1),o.nspOptions.indent*sx),
     align:s.textAlign??o.nspOptions.align,direction:s.direction??o.nspOptions.direction}},_p,effects);
    if(laidOut.nspIssue)base.nspIssue=[...new Set([base.nspIssue,laidOut.nspIssue].filter(Boolean))].join(' ');
    base.push(...laidOut.map(p=>({...p,x:x+p.x-8,y:y+p.y-8})));
    continue;
   }
   const ps=dyn[s.nspField]||[];if(!ps.length)continue;
   if(s.nspField==='image'){
    base.push({...ps[0],...slotStyle(s,boxStyleKeys.concat('background')),x,y,w,h,
     objectFit:s.objectFit||ps[0].objectFit,imageEdit:s.imageEdit||ps[0].imageEdit});
    continue;
   }
   const left=Math.min(...ps.map(p=>p.x)),top=Math.min(...ps.map(p=>p.y)),right=Math.max(...ps.map(p=>p.x+p.w)),bottom=Math.max(...ps.map(p=>p.y+p.h));
   const gx=w/Math.max(1,right-left),gy=h/Math.max(1,bottom-top);
   for(const p of ps){
    const local={x:x+(p.x-left)*gx,y:y+(p.y-top)*gy,w:Math.max(1,p.w*gx),h:Math.max(1,p.h*gy)};
    Object.assign(local,slotStyle(s,boxStyleKeys));
    if(p.type==='text')Object.assign(local,slotStyle(s,typeStyleKeys),{
     fontSize:Math.max(6,Math.min(local.h,scaledFont(s,p.fontSize,sx,sy)))});
    base.push({...p,...local});
   }
  }
 }
 return base;
}
Object.assign(N,{validateDefinitions,validateSlots,applySlots});
})();
