
(function nspComponentEditor(){
 'use strict';
 const V=window.V13,N=V.nsp, pane='nsp-component-editor';
 if(!N)throw Error('NSP component registry missing');
 const baseNames={hotelText:'Hotel Names',hotelView:'Hotel View',hotelGrid:'Hotel Grid'};
 const baseNamesFa={hotelText:'نام هتل‌ها',hotelView:'نمای هتل',hotelGrid:'جدول هتل‌ها'};
 // Only original system definitions receive a display alias; custom and overridden names are authored.
 const reportName=(d,english)=>!english&&defaults().includes(d)&&Object.hasOwn(baseNamesFa,d.nspBase)?baseNamesFa[d.nspBase]:d.name;
 const slotTypes={hotelText:'text',image:'image',name:'text',city:'text',stars:'text',year:'text',systems:'text',province:'text',country:'text',description:'text',resumeText:'text'};
 const primitive=new Set(['text','image','line','shape','circle','vectorPath']);
 const keys='id type name x y w h visible locked color background gePaint colorSource fontFamily fontSize fontStyle fontWeight direction textAlign verticalAlign lineHeight opacity borderColor borderWidth cornerRadius shadowX shadowY shadowBlur shadowStrength rotation flipH flipV transformPivot objectFit imageEdit assetId text strokeColor strokeWidth strokeStyle pathData pathWidth pathHeight pathRule pathFill pathStroke fillRule nspField'.split(' ');
 const cp=v=>JSON.parse(JSON.stringify(v));
 const existing=()=>state.customComponents||[], defaults=()=>N.builtins||[];
 const isBuiltin=id=>defaults().some(d=>d.id===id);
 const custom=()=>existing().filter(d=>Object.hasOwn(baseNames,d.nspBase));
 const list=()=>N.effectiveDefinitions(existing());
 const lookup=id=>list().find(d=>d.id===id);
 const current=()=>V.editor.catalogDraft?.();
 const active=()=>current()?.nspEditorDraft;
 const published=()=>list().filter(d=>isBuiltin(d.id)||d.nspStatus==='published');
 const refers=(o,id)=>o.nspDefinitionId===id||o.componentId===id||o.nspDefinition?.id===id;
 const used=id=>state.portfolios.some(p=>N.pageObjects(p).some(o=>refers(o,id))||
  V.editor.nspHistoryUses?.(p,o=>refers(o,id)));
 let busy=false;
 const allowed=()=>!busy&&!V.saveBlocked&&!V.saveError&&!V.persistencePending&&!state.projectRegistryEmpty;
 const option=(id,label,on)=>'<option value="'+esc(id)+'"'+(on?' selected':'')+'>'+esc(label)+'</option>';
 const button=(act,label,id='',off=false)=>'<button class="btn" type="button" data-nsp-def-action="'+act+'" data-nsp-def-id="'+esc(id)+'" '+(off?'disabled':'')+'>'+label+'</button>';
 const revisions=V.graphicsCore.componentRevisions;
 const overrideKeys=['visible','color','fontSize','fontWeight','background'];
 function cleanOverrides(items,slots,useLayout){
  if(items==null)return [];
  if(!Array.isArray(items)||items.length>128||useLayout!==false&&items.length)throw Error('تنظیم اختصاصی نمونه فقط برای جایگاه‌های ثابت معتبر است.');
  const available=new Map(slots.map(s=>[s.id,s])),seen=new Set(),out=[];
  for(const item of items){
   const slot=available.get(item?.slotId),values=item?.values;
   if(!slot||seen.has(item.slotId)||!values||typeof values!=='object'||Array.isArray(values))throw Error('جایگاهِ تنظیم اختصاصی نمونه معتبر نیست.');
   seen.add(item.slotId);const valid={};
   for(const [key,value] of Object.entries(values)){
    if(!overrideKeys.includes(key))throw Error('این ویژگی برای تنظیم اختصاصی نمونه پشتیبانی نمی‌شود.');
    if(key==='visible'){
     if(typeof value!=='boolean')throw Error('نمایش جایگاه باید درست/نادرست باشد.');
    }else if(key==='fontSize'){
     if(slot.type!=='text'||!Number.isFinite(value)||value<6||value>300)throw Error('اندازهٔ متنِ تنظیم اختصاصی نمونه معتبر نیست.');
    }else if(key==='fontWeight'){
     if(slot.type!=='text'||!['normal','bold'].includes(value))throw Error('ضخامت متنِ تنظیم اختصاصی نمونه معتبر نیست.');
    }else if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value)||key==='color'&&slot.type!=='text'){
     throw Error('رنگِ تنظیم اختصاصی نمونه معتبر نیست.');
    }
    valid[key]=value;
   }
   if(Object.keys(valid).length)out.push({slotId:item.slotId,values:valid});
  }
  return out;
 }
 function effectiveSlots(o){
  const source=o.nspSlots||[];
  if(!o.nspSlotOverrides?.length)return source;
  const overlay=new Map(cleanOverrides(o.nspSlotOverrides,source,o.nspUseLayout).map(x=>[x.slotId,x.values]));
  return source.map(slot=>{
   const v=overlay.get(slot.id);if(!v)return slot;
   return {...slot,...v,...(v.color?{colorSource:'custom'}:{})};
  });
 }
 function instanceStamp(o){
  return [o.id,o.nspDefinitionId,o.nspVersion,o.geHotelLink,o.nspUseLayout,JSON.stringify(o.nspSlots),JSON.stringify(o.nspSlotOverrides||[])];
 }
 function planOverride(o,slotId,key,value){
  if(o.nspUseLayout!==false||!o.nspSlots.some(x=>x.id===slotId))return null;
  const prior=cleanOverrides(o.nspSlotOverrides,o.nspSlots,o.nspUseLayout);
  const current=prior.find(x=>x.slotId===slotId),values={...(current?.values||{})};
  if(key==='reset')for(const field of Object.keys(values))delete values[field];
  else values[key]=value;
  return {nspSlotOverrides:cleanOverrides([...prior.filter(x=>x.slotId!==slotId),{slotId,values}],o.nspSlots,false)};
 }
 function upgradeChoices(o){
  const reference=lookup(o.nspDefinitionId);
  if(!reference||reference.nspBase!==o.nspBase)return [];
  const variants=revisions.siblings(list(),reference);
  return [reference,...variants].filter(d=>d.nspStatus==='published'&&
    (d.id!==o.nspDefinitionId||d.nspVersion>o.nspVersion));
 }
 function planUpgrade(o,id,version){
  const target=upgradeChoices(o).find(d=>d.id===id&&d.nspVersion===version);
  if(!target)return null;
  const instance=N.createInstance(target);
  const slots=cleanSlots(instance.nspSlots,instance.nspBase);
  const old=cleanOverrides(o.nspSlotOverrides,o.nspSlots,o.nspUseLayout);
  const remap=new Set();
  const next=old.map(entry=>{
   const former=o.nspSlots.find(slot=>slot.id===entry.slotId);
   // Same role/type only as a unique fallback; never move an override to an unrelated static item.
   const candidates=slots.filter(slot=>slot.type===former.type&&
    (slot.id===former.id&&slot.nspField===former.nspField||former.nspField&&slot.nspField===former.nspField));
   const exact=candidates.find(slot=>slot.id===entry.slotId),slot=exact||(candidates.length===1?candidates[0]:null);
   if(!slot||remap.has(slot.id)||instance.nspUseLayout!==false)throw Error('یکی از Overrideها جایگاه معادل ندارد. برای ارتقا، ابتدا Override آن جایگاه را پاک کنید.');
   remap.add(slot.id);return {slotId:slot.id,values:entry.values};
  });
  return {nspDefinitionId:target.id,nspVersion:target.nspVersion,nspDesignSize:instance.nspDesignSize,
   nspSlots:slots,nspUseLayout:instance.nspUseLayout,nspSlotOverrides:cleanOverrides(next,slots,instance.nspUseLayout)};
 }
 function liveInstance(o){
  if(o.geHotelLink!=='live')return {instance:o,issue:''};
  const target=lookup(o.nspDefinitionId);
  if(!target||target.nspStatus!=='published'||target.nspBase!==o.nspBase)
   return {instance:o,issue:'تعریف منتشرشده در دسترس نیست؛ نسخهٔ سنجاق‌شده نمایش داده شد.'};
  if(target.nspVersion<=o.nspVersion)return {instance:o,issue:''};
  try{
   const next=planUpgrade(o,target.id,target.nspVersion);
   if(next)return {instance:{...o,...next},issue:''};
  }catch{}
  return {instance:o,issue:'Override با نسخهٔ جاری سازگار نیست؛ نسخهٔ سنجاق‌شده نمایش داده شد.'};
 }
 function planLink(o,value){
  if(value==='live')return {geHotelLink:'live'};
  if(value==='pinned'){
   const {instance}=liveInstance(o);
   return {geHotelLink:'pinned',nspDefinitionId:instance.nspDefinitionId,nspVersion:instance.nspVersion,
    nspDesignSize:instance.nspDesignSize,nspSlots:instance.nspSlots,nspUseLayout:instance.nspUseLayout,
    nspSlotOverrides:instance.nspSlotOverrides||[]};
  }
  return null;
 }
 function describeDiff(diff,english=false){
  const describe=x=>x.role||x.id||'—',comma=english?', ':'، ';
  const frameLabelsFa={width:'عرض',height:'ارتفاع',name:'نام'};
  const frame=diff.frame.map(x=>!english&&Object.hasOwn(frameLabelsFa,x)?frameLabelsFa[x]:x);
  const lines=['v'+diff.beforeVersion+' → v'+diff.afterVersion,
   (english?'Frame changes: ':'تغییر کادر: ')+(frame.join(comma)||'—'),
   (english?'Added: ':'افزوده: ')+(diff.added.map(describe).join(comma)||'—'),
   (english?'Removed: ':'حذف‌شده: ')+(diff.removed.map(describe).join(comma)||'—')];
  for(const row of diff.changed)lines.push(describe(row.after)+': '+[...row.geometry,...row.fields,row.orderChanged?(english?'Order':'ترتیب'):''].filter(Boolean).join(comma));
  return lines.join('\n');
 }
 function showDetails(title,body,english=false,revisionCompareId){
  const dialog=document.createElement('dialog');dialog.className='nsp-g05-dialog no-print';dialog.dir=english?'ltr':'rtl';
  if(revisionCompareId)dialog.dataset.pbRevisionCompareId=revisionCompareId;
  const h=document.createElement('h3');h.textContent=title;
  const report=document.createElement('pre');report.textContent=body;
  const close=document.createElement('button');close.className='btn';close.textContent=english?'Close':'بستن';close.onclick=()=>dialog.close();
  dialog.append(h,report,close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);
  try{dialog.showModal();}catch{dialog.remove();alert(body);}
 }
 function comparison(id){
  const d=lookup(id),prior=d?.nspRevisions||[];
  if(!d||!prior.length)return false;
  const b=document.querySelector('[data-nsp-def-row="'+CSS.escape(id)+'"] [data-nsp-compare-version]');
  const older=prior.find(v=>String(v.nspVersion)===b?.value)||prior[0];
  const english=document.body.lang==='en';
  showDetails((english?'Compare revisions: ':'مقایسهٔ نسخه‌های ')+reportName(d,english),describeDiff(revisions.compare(older,d),english),english,d.id);return true;
 }
 function instanceTools(o){
  const tools=document.createElement('details');tools.className='nsp-g05-tools';
  const title=document.createElement('summary');title.textContent='Variant / نسخه و Override نمونه';tools.append(title);
  const link=document.createElement('button');link.type='button';link.className='btn';
  link.dataset.nspUpgradeAction='link';link.value=o.geHotelLink==='live'?'pinned':'live';
  link.textContent=o.geHotelLink==='live'?'سنجاق نسخهٔ در حال نمایش':'اتصال زندهٔ همین نمونه';
  tools.append(link);
  const targets=upgradeChoices(o);
  if(targets.length){
   const s=document.createElement('select');s.dataset.nspUpgradeTarget='';s.setAttribute('aria-label','نسخهٔ منتشرشده برای ارتقای انتخاب');
   for(const d of targets)s.add(new Option(d.name+' · v'+d.nspVersion,d.id));
   const compare=document.createElement('button');compare.className='btn';compare.type='button';compare.dataset.nspUpgradeAction='compare';compare.textContent='مقایسه با انتخاب';
   const apply=document.createElement('button');apply.className='btn primary';apply.type='button';apply.dataset.nspUpgradeAction='apply';apply.textContent='ارتقای همین نمونه';
   tools.append(s,compare,apply);
  }
  if(o.nspUseLayout===false){
   const s=document.createElement('select');s.dataset.nspOverrideSlot='';s.setAttribute('aria-label','جایگاه تنظیم اختصاصی نمونه');
   for(const slot of o.nspSlots||[])s.add(new Option(slot.nspField||slot.name||slot.id,slot.id));
   const k=document.createElement('select');k.dataset.nspOverrideKey='';k.setAttribute('aria-label','ویژگی تنظیم اختصاصی نمونه');
   for(const [id,label] of Object.entries({visible:'نمایش (true/false)',color:'رنگ متن (#RRGGBB)',fontSize:'اندازهٔ متن (۶–۳۰۰)',fontWeight:'ضخامت (normal/bold)',background:'رنگ پس‌زمینه (#RRGGBB)'}))k.add(new Option(label,id));
   const val=document.createElement('input');val.dataset.nspOverrideValue='';val.setAttribute('aria-label','مقدار تنظیم اختصاصی نمونه');val.placeholder='مقدار، مثال: #087b80';
   const apply=document.createElement('button');apply.className='btn';apply.type='button';apply.textContent='ثبت تنظیم اختصاصی جایگاه';apply.dataset.nspUpgradeAction='override';
   const reset=document.createElement('button');reset.className='btn';reset.type='button';reset.textContent='پاک‌کردن تنظیم اختصاصی جایگاه';reset.dataset.nspUpgradeAction='reset';
   const count=document.createElement('small');count.textContent=(o.nspSlotOverrides||[]).length+' جایگاه دارای تنظیم اختصاصی است.';
   tools.append(s,k,val,apply,reset,count);
  }
  return tools;
 }
 let instanceConfirmationPending=false;
 async function instanceAction(event){
  const b=event.target.closest('[data-nsp-upgrade-action]');
  if(!b||b.disabled||b.closest('fieldset')?.disabled||instanceConfirmationPending)return;
  const tools=b.closest('.nsp-g05-tools'),o=V.editor.nspSelected?.();
  if(!tools||o?.type!=='nspComponent')return;
  event.preventDefault();
  try{
   const mode=b.dataset.nspUpgradeAction,stamp=instanceStamp(o),context=V.mediaContext.capture();
   const confirmInstance=async(fa,en)=>{
    if(instanceConfirmationPending)return false;instanceConfirmationPending=true;
    try{
     const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(fa,{localizedMessage:{fa,en}}):V.ui?.reactQuery?false:confirm(fa);
     return accepted===true&&V.mediaContext.matches(context);
    }finally{instanceConfirmationPending=false;}
   };
   if(mode==='link'){
    const value=b.value;
    if(await confirmInstance('سیاست نسخه فقط برای همین نمونه تغییر کند؟','Change the revision policy for this instance only?'))V.editor.nspUpgradeSelected({mode,stamp,value});
    return;
   }
   if(mode==='override'||mode==='reset'){
    const slot=tools.querySelector('[data-nsp-override-slot]')?.value,key=tools.querySelector('[data-nsp-override-key]')?.value;
    const value=tools.querySelector('[data-nsp-override-value]')?.value.trim()||'';
    const typed=key==='visible'?(value==='true'?true:value==='false'?false:value):key==='fontSize'?(value?Number(value):NaN):value;
    V.editor.nspUpgradeSelected({mode:'override',stamp,slot,key:mode==='reset'?'reset':key,value:typed});return;
   }
   const id=tools.querySelector('[data-nsp-upgrade-target]')?.value,target=upgradeChoices(o).find(d=>d.id===id);
   if(!target)return;
   const current={id:o.nspDefinitionId,nspBase:o.nspBase,nspVersion:o.nspVersion,name:o.name,
    width:o.nspDesignSize.w,height:o.nspDesignSize.h,objects:o.nspSlots};
   if(mode==='compare'){showDetails('مقایسهٔ همین نمونه با تعریف منتشرشده',describeDiff(revisions.compare(current,target)));return;}
   if(mode==='apply'){
    const id=target.id,version=target.nspVersion,name=target.name;
    if(await confirmInstance('فقط همین نمونه به '+name+' v'+version+' تغییر می‌کند. شناسه، کادر، هتل‌ها و تنظیمات محلی حفظ می‌شوند. ادامه؟','Update only this instance to '+name+' v'+version+'? Its identity, frame, hotels and local settings will be preserved.'))
     V.editor.nspUpgradeSelected({mode:'upgrade',stamp,id,version});
   }
  }catch(e){alert(String(e.message||e));}
 }
 function view(){
  return '<section class="panel" data-nsp-component-editor><h2 data-pb-nsp-editor-label="title">ویرایشگر کامپوننت</h2><p data-pb-nsp-editor-label="intro">ظاهر را با طراح صفحه ویرایش کنید؛ دادهٔ هتل و منطق اتصال تغییر نمی‌کنند. در نسخهٔ مستقل احراز هویت مدیریتی سمت سرور وجود ندارد.</p>'+
  (state.projectRegistryEmpty?'<p class="note">ابتدا یک پروژه باز یا ایجاد کنید.</p>':'')+
  '<div class="toolbar nsp-def-toolbar"><label><span data-pb-nsp-editor-label="base">نوع پایه</span> <select data-nsp-def-base>'+Object.entries(baseNames).map(([id,name])=>option(id,name,id==='hotelView')).join('')+'</select></label>'+button('new','＋ جدید','',!allowed())+'</div>'+
  '<div class="nsp-def-table-scroll"><table class="nsp-def-grid"><thead><tr><th scope="col" data-pb-nsp-editor-label="name">نام</th><th scope="col" data-pb-nsp-editor-label="base">نوع پایه</th><th scope="col" data-pb-component-status="version-label">نسخه</th><th scope="col" data-pb-component-status="status-label">وضعیت</th><th scope="col" data-pb-nsp-editor-label="actions">عملیات</th></tr></thead><tbody>'+
  list().map(d=>'<tr data-nsp-def-row="'+esc(d.id)+'"><td><bdi'+(defaults().includes(d)?' data-pb-builtin-component="'+esc(d.nspBase)+'"':'')+'>'+esc(d.name)+'</bdi>'+(d.nspVariantLabel?' <small><span data-pb-nsp-editor-label="variant">گونه:</span> <bdi>'+esc(d.nspVariantLabel)+'</bdi></small>':'')+'</td><td data-pb-nsp-base-type="'+esc(d.nspBase)+'">'+esc(baseNames[d.nspBase]||'')+'</td><td>'+Number(d.nspVersion||1)+'</td><td data-pb-component-status="'+(isBuiltin(d.id)?(defaults().includes(d)?'default':'modified-default'):d.nspStatus==='published'?'published':'draft')+'">'+(isBuiltin(d.id)?(defaults().includes(d)?'پیش‌فرض':'پیش‌فرض ویرایش‌شده'):d.nspStatus==='published'?'منتشرشده':'پیش‌نویس')+'</td><td>'+
  button('edit','ویرایش',d.id,!allowed())+button('duplicate','تکثیر',d.id,!allowed())+button('saveas','ذخیره با نام جدید',d.id,!allowed())+
  button('variant','ساخت گونه',d.id,!allowed())+button('dependencies','وابستگی‌ها',d.id)+
  (d.nspRevisions?.length?'<select data-nsp-compare-version aria-label="نسخهٔ قدیمی برای مقایسه">'+
    d.nspRevisions.map(r=>option(r.nspVersion,'v'+r.nspVersion,false)).join('')+'</select>'+button('compare','مقایسهٔ نسخه',d.id):'')+
  button('toggle',d.nspStatus==='published'?'غیرفعال‌کردن':'انتشار',d.id,!allowed()||isBuiltin(d.id))+button('delete','حذف',d.id,!allowed()||isBuiltin(d.id))+'</td></tr>').join('')+'</tbody></table></div>'+
  '<p class="muted" data-pb-nsp-editor-label="tip">روی ردیف دو بار کلیک کنید. تغییر ظاهر تعریف، نمونه‌های قدیمی را به‌طور خودکار تغییر نمی‌دهد. تعریفِ در حال استفاده را می‌توان غیرفعال کرد، نه حذف.</p></section>';
 }
 function cleanSlots(input,base){
  if(!Array.isArray(input)||input.some(x=>!x||typeof x!=='object'||Array.isArray(x)))throw Error('فهرست عناصر معتبر نیست.');
  const ids=new Set(),slots=new Set(),items=[];
  for(const o of input){
   if(o.type==='block')continue;
   if(!primitive.has(o.type))throw Error('فقط عناصر پایه در تعریف مجازند.');
   const obj=Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)&&o[k]!==undefined).map(k=>[k,cp(o[k])]));
   // Component snapshots contain primitives, not the editor's temporary layers.
   // Flatten resolved layer and object visibility without discarding hidden data.
   if(o.layerVisible===false||o.renderVisible===false)obj.visible=false;
   if(!obj.id||ids.has(obj.id))throw Error('شناسهٔ عنصر خالی یا تکراری است.');
   ids.add(obj.id);
   if(obj.nspField){
    if(!Object.hasOwn(slotTypes,obj.nspField)||obj.type!==slotTypes[obj.nspField]||slots.has(obj.nspField)||(obj.nspField==='hotelText')!==(base==='hotelText'))throw Error('جایگاه داده نامعتبر یا تکراری است.');
    slots.add(obj.nspField);delete obj.assetId;
   }
   if(o.type==='image'&&!obj.assetId&&!obj.nspField&&(o.src||o.image||o.dataUrl))throw Error('تصویر ثابت باید از کتابخانه انتخاب شود.');
   items.push(obj);
  }
  if(!items.length||items.length>128)throw Error('یک تا ۱۲۸ عنصر پایه لازم است.');
  return v13Objects(items,'عناصر تعریف NSP');
 }
 function shape(def,w,h,items,name){
  w=Number(w);h=Number(h);name=String(name||'').trim();
  if(!name||name.length>100)throw Error('نام یک تا ۱۰۰ نویسه وارد کنید.');
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<40||h<40||w>1191||h>842)throw Error('اندازهٔ کادر باید در محدودهٔ A4 افقی (حداقل ۴۰ پیکسل) باشد.');
  const objects=cleanSlots(items,def.nspBase);
  if(objects.some(o=>o.x<-.1||o.y<-.1||o.x+o.w>w+.2||o.y+o.h>h+.2))throw Error('عنصری بیرون کادر تعریف است؛ آن را جابه‌جا کنید یا کادر را بزرگ‌تر کنید.');
  return {...def,name,width:w,height:h,objects,updatedAt:new Date().toISOString()};
 }
 async function write(next){
   if(!allowed()||!v329CanMutate())return false;
   const owner=state,old=owner.customComponents;owner.customComponents=next;
   busy=true;
   try{return await v329PersistChange(owner,()=>{owner.customComponents=old;});}
   finally{busy=false;}
 }
 async function open(id,mode='edit',base=null){
  if(!allowed())return false;
  const d=mode==='new'?defaults().find(o=>o.nspBase===base):lookup(id);if(!d)return false;
  if(tab!==pane&&(await go(pane)===false||tab!==pane))return false;
  const creating=mode==='new'||mode==='saveas';
   const baseGrid=defaults().includes(d)&&d.nspBase==='hotelGrid';
  V.editor.openCatalogDraft({id:uid(),designMode:'independent',title:creating?d.name+' ـ نسخهٔ جدید':d.name,
   pageStyleOverrides:{paperSize:'A4',orientation:'landscape',background:'#ffffff'},
   visualObjects:cp(d.objects||[]).map(o=>({...o,layerId:'default',layerOrigin:'page',locked:false})),
   nspEditorDraft:{creating,sourceId:d.id,targetId:creating?uid():d.id,version:Number(d.nspVersion||1),status:creating?'published':d.nspStatus,base:d.nspBase,width:baseGrid?440:d.width,height:baseGrid?220:d.height}},d.id);
  return true;
 }
 async function duplicate(id){
  const d=lookup(id);if(!allowed()||!d)return false;
  // The suggestion is system-owned presentation, not a rewrite of the source.
  // Translate only original built-ins and the generated suffix; keep custom names literal.
  const english=V.ui?.recoveryText?.('fa','en')==='en';
  const suggestedName=reportName(d,english)+(english?' — Copy':' ـ کپی');
  const name=prompt('نام نسخهٔ تکثیرشده:',suggestedName);if(name===null)return false;
  try{
   const fresh={id:uid(),nspBase:d.nspBase,nspVersion:1,nspStatus:'draft'};
   const next=revisions.withRevision(shape(fresh,d.width,d.height,d.objects,name),null);
   if(!await write([...existing(),next]))return false;render();return next.id;
  }catch(e){alert(e.message);return false;}
 }
 async function newVariant(id){
  const d=lookup(id);if(!d||!allowed())return false;
  const label=prompt('نام گونهٔ جدید:','ظاهر دوم');if(label===null||!label.trim())return false;
  try{
   const meta=revisions.variant(d.nspVariantGroup||d.id,label);
   if(revisions.siblings(list(),d).some(x=>x.nspVariantLabel===meta.nspVariantLabel)){
    alert('این نام گونه در همین خانواده موجود است.');return false;
   }
   const def={id:uid(),nspBase:d.nspBase,nspVersion:1,nspStatus:'draft',...meta};
   const name=(d.name+' — '+meta.nspVariantLabel).slice(0,100);
   const next=revisions.withRevision(shape(def,d.width,d.height,d.objects,name),null);
   if(!await write([...existing(),next]))return false;render();return true;
  }catch(e){alert(String(e.message||e));return false;}
 }
 function dependencyReport(id){
  const d=lookup(id);if(!d)return;
  const english=document.body.lang==='en',comma=english?', ':'، ';
  const lines=[];
  for(const p of state.portfolios||[]){
   const pages=(p.pages||[]).filter(pg=>[...(pg.visualObjects||[]),...(pg.snapshot?.objects||[])].some(o=>refers(o,id)));
   if(pages.length||V.editor.nspHistoryUses?.(p,o=>refers(o,id)))
    lines.push(p.name+': '+(pages.map(pg=>pg.title||pg.id).join(comma)||(english?'In history or clipboard':'در تاریخچه یا کلیپ‌بورد')));
  }
  lines.push((english?'Variants: ':'گونه‌ها: ')+(revisions.siblings(list(),d).map(x=>x.name+' v'+x.nspVersion).join(comma)||'—'));
  lines.push((english?'Definition assets (current and archived): ':'دارایی‌های تعریف (جاری و آرشیوی): ')+v111AssetIds({definition:d}).size);
  lines.push(english?'This definition uses hotel data from the same portfolio. Nested shared components are not allowed in hotel definitions.':'این تعریف از دادهٔ هتل همان پورتفولیو استفاده می‌کند؛ در تعریف هتل، کامپوننت مشترک تو در تو مجاز نیست.');
  showDetails((english?'Dependencies: ':'وابستگی‌های ')+reportName(d,english),lines.join('\n'),english);
 }
 async function toggle(id){
  const d=custom().find(o=>o.id===id);if(isBuiltin(id)||!d||!allowed()||!await write(existing().map(o=>o===d?{...o,nspStatus:d.nspStatus==='published'?'draft':'published'}:o)))return false;
  render();return true;
 }
 async function remove(id){
  const d=custom().find(o=>o.id===id);if(isBuiltin(id)||!d||!allowed())return false;
  if(used(id)){alert('حذف تعریف مورد استفاده مجاز نیست؛ می‌توانید آن را غیرفعال کنید.');return false;}
  const scopedDraft=tab===pane&&d.nspStatus==='draft'&&V.ui?.confirmAsync;
  if(scopedDraft){
   const owner=state;
   const fa='پیش‌نویس «'+d.name+'» حذف شود؟ این عملیات قابل بازگشت نیست.';
   const en='Delete the draft “'+d.name+'”? This cannot be undone.';
   if(!await V.ui.confirmAsync(fa,{presentation:'delete-component-draft',localizedMessage:{en,fa}})||
      state!==owner||tab!==pane||!allowed()||custom().find(o=>o.id===id)!==d||d.nspStatus!=='draft'||used(id))return false;
  }else if(!confirm('این تعریف حذف شود؟'))return false;
  if(!await write(existing().filter(o=>o!==d)))return false;
  render();return true;
 }
 async function saveDraft(stay=false,asCopy=false){
  const owner=state,pg=current(),c=pg?.nspEditorDraft;if(!c||!allowed())return false;
  if(!c.creating&&!asCopy&&Number(lookup(c.sourceId)?.nspVersion)!==c.version){alert('نسخه عوض شده است؛ طرح را دوباره باز کنید.');return false;}
  let name=pg.title;
  if(asCopy){name=prompt('نام کامپوننت تازه:',name+' ـ کپی');if(name===null)return false;}
  const def={id:asCopy?uid():c.targetId,nspBase:c.base,nspStatus:(c.creating||asCopy)?'published':c.status,nspVersion:(c.creating||asCopy)?1:c.version+1};
  try{
   const previous=(c.creating||asCopy)?null:lookup(c.sourceId);
   const resolved=V.resolvePage(pg).objects;
   // Refuse a recovered/foreign draft with page-only Once objects instead of silently stripping the flag.
   if(resolved.some(o=>o.once===true))throw Error(document.body.lang==='en'?'Once objects belong to pages. Remove them from this NSP component definition before saving.':'عنصر یک‌بار مصرف متعلق به صفحه است؛ پیش از ذخیره آن را از تعریف کامپوننت NSP حذف کنید.');
   const next=revisions.withRevision(shape(def,c.width,c.height,resolved,name),previous);
   if(!await write(existing().filter(o=>o.id!==def.id).concat(next)))return false;
   return await v329AfterCommit(owner,async()=>{
    if(current()!==pg||pg.nspEditorDraft!==c)return false;
    if(stay){pg.title=next.name;Object.assign(c,{creating:false,sourceId:next.id,targetId:next.id,status:next.nspStatus,version:next.nspVersion});V.editor.ackSavedCatalogDraft?.();render();return true;}
    V.editor.closeCatalogDraft();
    return await go(pane)!==false&&tab===pane;
   });
  }catch(e){alert(String(e.message||e));return false;}
 }
 const saveLegacy=V.saveCatalogDraft;
 V.saveCatalogDraft=function(stay,...args){return active()?saveDraft(Boolean(stay)):saveLegacy.call(this,stay,...args);};
 function drawFrame(c){
  const s=document.querySelector('[data-v13-canvas-host] [data-v13-surface]');if(!s)return;
  s.classList.add('nsp-def-frame');
  s.style.setProperty('--nsp-def-w',Number(c.width)+'px');s.style.setProperty('--nsp-def-h',Number(c.height)+'px');
 }
 function toolbar(c){
  const bar=document.querySelector('.v13-page-editbar');if(!bar||bar.querySelector('[data-nsp-def-toolbar]'))return;
  const node=document.createElement('fieldset');node.className='nsp-def-toolbar no-print';node.dataset.nspDefToolbar='';
  node.innerHTML='<legend data-pb-component-frame-base="'+esc(c.base)+'">'+esc(baseNames[c.base])+' · کادر طرح</legend><label>عرض <input data-nsp-def-size="width" type="number" min="40" max="1191" step=".1" value="'+Number(c.width)+'"></label>'+
   '<label>ارتفاع <input data-nsp-def-size="height" type="number" min="40" max="842" step=".1" value="'+Number(c.height)+'"></label>'+button('draft-copy','ذخیره با نام جدید')+
   '<small data-pb-component-frame-help>جایگاه‌ها را می‌توانید پنهان کنید. هنگام ذخیره، نتیجهٔ پنهان‌سازی لایه روی عناصر آن ثبت می‌شود. ابزارهای General برای افزودن اجزای ثابت‌اند.</small>';
  bar.append(node);drawFrame(c);
 }
 const css=document.createElement('style');css.textContent='.nsp-g05-tools{border-top:1px solid #cad5da;padding:6px;margin-top:8px}.nsp-g05-tools .btn,.nsp-g05-tools select{margin:2px}.nsp-g05-dialog{width:min(740px,95vw);max-height:84vh}.nsp-g05-dialog pre{white-space:pre-wrap;overflow:auto;max-height:62vh;font:14px Tahoma,sans-serif}.nsp-def-grid{border-collapse:collapse;width:100%}.nsp-def-grid td,.nsp-def-grid th{border-bottom:1px solid #c4d6e1;padding:8px;text-align:start;overflow-wrap:anywhere}.nsp-def-table-scroll{min-inline-size:0;max-inline-size:100%;overflow:auto}.nsp-def-grid .btn{margin:2px}.nsp-def-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:7px}.nsp-def-toolbar input{max-width:7rem}.nsp-def-frame::after{content:"";position:absolute;inset:0 auto auto 0;width:var(--nsp-def-w);height:var(--nsp-def-h);border:1px dashed #137ea5;pointer-events:none;z-index:999;box-sizing:border-box}@media print{.nsp-def-frame::after{display:none}}';document.head.append(css);
 const group=menuGroups.find(g=>g[0]==='عملیات');if(group)group[1].push([pane,'ویرایشگر کامپوننت']);else menuGroups.push(['NSP',[[pane,'ویرایشگر کامپوننت']]]);
 const priorRender=render;render=function(){const result=priorRender.apply(this,arguments);if(tab===pane)document.getElementById('app').innerHTML=view();else if(tab==='visual'){const c=active();if(c)toolbar(c);}return result;};
 function handleField(e){
  const el=e.target;
  if(!el?.matches?.('[data-catalog-title],[data-nsp-def-size]'))return;
  const pg=current(),c=pg?.nspEditorDraft;
  if(!c)return;
  if(el.matches('[data-catalog-title]')){pg.title=el.value;e.stopImmediatePropagation();return;}
  const k=el.dataset.nspDefSize,v=el.valueAsNumber;
  if((k==='width'||k==='height')&&Number.isFinite(v)){c[k]=v;drawFrame(c);}
 }
 document.addEventListener('input',handleField,true);
 document.addEventListener('change',handleField,true);
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-nsp-def-action],[data-v137-action="close-catalog-draft"]');
  if(!b||b.disabled)return;
  if(b.matches('[data-v137-action="close-catalog-draft"]')){if(active()){e.preventDefault();e.stopImmediatePropagation();await go(pane);}return;}
  e.preventDefault();const id=b.dataset.nspDefId;
  switch(b.dataset.nspDefAction){
   case 'new':await open(null,'new',document.querySelector('[data-nsp-def-base]')?.value);break;
   case 'edit':await open(id);break;
   case 'saveas':await open(id,'saveas');break;
   case 'duplicate':await duplicate(id);break;
   case 'variant':await newVariant(id);break;
   case 'dependencies':dependencyReport(id);break;
   case 'compare':try{comparison(id);}catch(error){alert(String(error.message||error));}break;
   case 'toggle':await toggle(id);break;
   case 'delete':await remove(id);break;
   case 'draft-copy':await saveDraft(true,true);break;
  }
 },true);
 document.addEventListener('click',instanceAction,true);
 document.addEventListener('dblclick',e=>{const row=e.target.closest('[data-nsp-def-row]');if(row&&!e.target.closest('button,input,select'))void open(row.dataset.nspDefRow);});
 N.definitionEditor={list,lookup,published,open,duplicate,toggle,remove,saveDraft,cleanSlots,cleanOverrides,effectiveSlots,instanceStamp,planOverride,planUpgrade,planLink,liveInstance,instanceTools,isDraft:()=>!!active(),navigate:()=>go(pane),mountTools(host){const msg=document.createElement('small');msg.textContent='ظاهر را در همین طراح تغییر دهید؛ جایگاه‌ها قابلیت جابه‌جایی و پنهان‌سازی دارند.';host.append(msg);}};
})();
