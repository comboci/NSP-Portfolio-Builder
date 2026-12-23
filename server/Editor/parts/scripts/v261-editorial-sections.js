(function installEditorialSectionViewer(){
 "use strict";
 const fallback=[
  ["BINDER_COVER","جلد بیرونی زونکن",null,"physical_cover"],
  ["COVER","صفحه اول کاتالوگ",null,"catalog_section"],
  ["IDENTITY_PAGES","صفحات تنفس",null,"catalog_section"],
  ["COMPANY_INTRO","معرفی شرکت NSP","COMPANY","catalog_section"],
  ["CHALLENGES_VALUE","نیازها، چالش‌ها و ارزش پیشنهادی","SOLUTION","catalog_section"],
  ["HOTEL_OVERVIEW","نقشهٔ جامع راهکارهای هتلی","SOLUTION","catalog_section"],
  ["GRMS","سیستم مدیریت هوشمند اتاق مهمان (GRMS)","SYSTEM","system_chapter"],
  ["IPTV","تلویزیون و خدمات تعاملی هتل (IPTV)","SYSTEM","system_chapter"],
  ["PUBLIC_AREAS","کنترل هوشمند مشاعات هتل","SYSTEM","system_chapter"],
  ["CASE_STUDIES","رزومه و پروژه‌های اجراشده",null,"catalog_section"]
 ].map((r,i)=>({section_id:r[0],title_fa:r[1],content_level:r[2],kind:r[3],row:i+1,order:i+1}));
 fallback[2].purpose_fa="صفحاتی برای تنفس بصری بین بخش‌ها؛ می‌توانند کاملاً خالی باشند یا محتوای اختیاری داشته باشند";
 fallback[2].content_examples_fa=["صفحهٔ کاملاً خالی","تصویر ساده","پرچم ایران","بسم‌الله","شعار کوتاه","جملهٔ الهام‌بخش"];
 const htmlEsc=x=>String(x==null?"":x).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const asText=x=>typeof x==="string"?x:(x&&typeof x==="object"?(x.text||x.description_fa||x.title_fa||x.key||""):"");
 let doc=null, docSourceHash="", expanded="BINDER_COVER", dragId="", loadAttempted=false, loadBusy=false, message="";
 const viewerId="nsp-editorial-sections";
 const canonicalIds=new Set(fallback.map(s=>s.section_id));
 const legacySectionIds={"BISMILLAH":"IDENTITY_PAGES"};
 function validate(input){
  if(!input||!Array.isArray(input.sections)||input.sections.length!==fallback.length)throw Error("تعداد سکشن‌های فایل با استاندارد فعلی تطابق ندارد.");
  const ids=input.sections.map(s=>s&&s.section_id);
  if(new Set(ids).size!==ids.length||ids.some(id=>!canonicalIds.has(id)))throw Error("شناسه‌های سکشن تکراری یا ناشناخته‌اند.");
  for(const section of input.sections){
   if(Object.prototype.hasOwnProperty.call(section,"page_ids")&&
      (!Array.isArray(section.page_ids)||section.page_ids.some(id=>typeof id!=="string"||!id.trim())))
    throw Error("شناسه‌های صفحه در سکشن "+section.section_id+" باید فهرست متن‌های غیرخالی باشند.");
  }
  return input;
 }
 function installDocument(next,notice){
  const before=doc, beforeMessage=message,beforeHash=docSourceHash;
  doc=next;docSourceHash="";message=notice;
  try{if(tab==="editorial-sections")render();}
  catch(error){doc=before;message=beforeMessage;docSourceHash=beforeHash;throw error;}
 }
 function rows(){
  const defs=doc&&Array.isArray(doc.sections)?doc.sections:fallback;
  const stored=(Array.isArray(state.editorialSectionOrder)?state.editorialSectionOrder:[]).map(id=>legacySectionIds[id]||id);
  const rank=new Map(stored.map((id,index)=>[id,index]));
  return defs.slice().sort((a,b)=>{
   const ai=rank.has(a.section_id)?rank.get(a.section_id):100+Number(a.row||a.order||100);
   const bi=rank.has(b.section_id)?rank.get(b.section_id):100+Number(b.row||b.order||100);
   return ai-bi;
  });
 }
 function commitOrder(ids){
  const present=rows().map(x=>x.section_id);
  if(ids.length!==present.length||new Set(ids).size!==ids.length||ids.some(id=>!present.includes(id)))return;
  const before=state.editorialSectionOrder;
  state.editorialSectionOrder=ids.slice();
  if(!save(true)){
   state.editorialSectionOrder=before;
   alert("ذخیره ترتیب سکشن‌ها انجام نشد؛ ترتیب قبلی بازگردانده شد.");
   render();return;
  }
  message="ترتیب جدید در پروژهٔ محلی ثبت و در صف ذخیره قرار گرفت.";
  render();
 }
 function move(id,offset){
  const list=rows().map(x=>x.section_id),from=list.indexOf(id),to=from+offset;
  if(from<0||to<0||to>=list.length)return;
  list.splice(from,1);list.splice(to,0,id);commitOrder(list);
 }
 function dropOn(id,after){
  const source=dragId;
  dragId="";
  if(!source||source===id)return;
  const previous=rows().map(x=>x.section_id),list=previous.slice();
  const from=list.indexOf(source);
  if(from<0)return;
  list.splice(from,1);
  const target=list.indexOf(id);
  if(target<0)return;
  list.splice(target+(after?1:0),0,source);
  if(list.some((value,index)=>value!==previous[index]))commitOrder(list);
 }
 function bundleText(item,field,value,index){
  const body=htmlEsc(value);
  if(!item)return body;
  if(!doc&&fallback.includes(item)){
   if(field==="title_fa")return '<span data-pb-catalog-fallback-title="'+htmlEsc(item.section_id)+'">'+body+'</span>';
   if(field==="content_examples_fa"&&Number.isSafeInteger(index))return '<span data-pb-catalog-fallback-example="'+index+'">'+body+'</span>';
  }
  if(!docSourceHash)return body;
  const idx=Number.isSafeInteger(index)?' data-pb-catalog-bundle-index="'+index+'"':"";
  return '<span data-pb-catalog-bundle-section="'+htmlEsc(item.section_id)+'" data-pb-catalog-bundle-field="'+htmlEsc(field)+'"'+idx+'>'+body+'</span>';
 }
 function bullets(items,empty,section,field){
  if(!Array.isArray(items)||!items.length)return '<p class="nsp-es-muted">'+htmlEsc(empty||"هنوز ثبت نشده است.")+'</p>';
  return '<ul class="nsp-es-bullets">'+items.map((item,i)=>'<li>'+bundleText(section,field,asText(item),i)+
   (item&&item.status?'<small data-pb-catalog-item-status> · '+htmlEsc(item.status)+'</small>':"")+'</li>').join("")+'</ul>';
 }
 function detail(item){
  const label=item.kind==="physical_cover"?"جلد فیزیکی مستقل — فاقد شمارهٔ صفحه":item.kind==="system_chapter"?"فصل سیستم":"سکشن کاتالوگ";
  if(!doc)return '<div class="nsp-es-detail">' + (item.purpose_fa?'<p><b data-pb-catalog-detail-caption="objective">هدف:</b> '+'<span data-pb-catalog-fallback-copy="purpose">'+htmlEsc(item.purpose_fa)+'</span></p>':"")+(Array.isArray(item.content_examples_fa)?'<section><h4 data-pb-catalog-fallback-copy="examples">نمونه‌های محتوا</h4>'+bullets(item.content_examples_fa,null,item,"content_examples_fa")+'</section>':"")+'<p><span data-pb-catalog-fallback-copy="load">برای نمایش تصمیم‌ها و داده‌های کامل فایل اصلی </span><code>SECTIONS_STRUCTURE.json</code><span data-pb-catalog-fallback-copy="order"> را بارگذاری کنید. فهرست و جابه‌جایی ترتیب هم‌اکنون فعال است.</span></p></div>';
  return '<div class="nsp-es-detail">'+
   '<p><b data-pb-catalog-detail-caption="role">نقش:</b> <span data-pb-catalog-kind="'+htmlEsc(item.kind)+'">'+htmlEsc(label)+'</span>'+(item.content_level?' · '+htmlEsc(item.content_level):"")+'</p>'+
   '<p><b data-pb-catalog-detail-caption="objective">هدف:</b> '+bundleText(item,'purpose_fa',item.purpose_fa||"—")+'</p>'+
   '<div class="nsp-es-detail-grid">'+
    '<section><h4>داده‌های مورد نیاز</h4>'+bullets(item.required_data,"داده‌ای تعریف نشده است.",item,"required_data")+'</section>'+
    '<section><h4>تصمیم‌های شما</h4>'+bullets(item.user_decisions_fa,null,item,"user_decisions_fa")+'</section>'+
    '<section><h4>پیشنهادهای تحلیلی</h4>'+bullets(item.analyst_proposals_fa,null,item,"analyst_proposals_fa")+'</section>'+
    '<section><h4>موارد باز</h4>'+bullets(item.unresolved_fa,null,item,"unresolved_fa")+'</section>'+
    (Array.isArray(item.content_examples_fa)?'<section><h4>نمونه‌های احتمالی محتوا</h4>'+bullets(item.content_examples_fa,null,item,'content_examples_fa')+'</section>':"")+
   '</div>'+
   '<p class="nsp-es-muted"><span data-pb-catalog-meta="stable-key">شناسهٔ ثابت:</span> <code>'+htmlEsc(item.section_id)+'</code> · <span data-pb-catalog-meta="current-pages">صفحات فعلی:</span> '+
   ((item.page_ids||[]).length?item.page_ids.map(x=>htmlEsc(x)).join('<span data-pb-catalog-meta="page-separator">، </span>'):'<span data-pb-catalog-meta="unassigned">مستقل از صفحات</span>')+'</p></div>';
 }
 window.editorialSectionsView=function(){
  if(!loadAttempted&&!loadBusy&&/^https?:$/.test(location.protocol)){
   loadAttempted=true;
   setTimeout(tryFetch,0);
  }
  const all=rows();
  return '<div id="'+viewerId+'" class="nsp-es-panel" data-pb-catalog-source-sha256="'+htmlEsc(docSourceHash)+'">'+
   '<div class="nsp-es-top"><div><h2 data-pb-catalog-intro="title">سکشن‌های کاتالوگ NSP</h2><p data-pb-catalog-intro="guide">ردیف، ترتیب مفهومی سکشن است؛ شمارهٔ صفحه نیست. جلد زونکن از صفحه اول کاتالوگ مستقل است.</p>'+
   '<p class="muted" data-pb-catalog-intro="manual-session">جزئیاتی که دستی بارگذاری می‌کنید فقط تا زمان بارگذاری مجدد این صفحه باقی می‌مانند. فایل اصلی را نگه دارید یا پیش از بارگذاری مجدد خروجی بگیرید. ترتیب سکشن‌ها جداگانه ذخیره می‌شود.</p></div>'+
   '<div class="nsp-es-actions"><button class="btn" data-nsp-es-action="import">بارگذاری SECTIONS_STRUCTURE.json</button>'+
   '<button class="btn primary" data-nsp-es-action="export" '+(!doc?'disabled title="پس از بارگذاری فایل اصلی فعال می‌شود"':"")+'>خروجی SECTIONS_STRUCTURE.json</button></div></div>'+
   '<input id="nsp-es-file" type="file" accept=".json,application/json" hidden>'+
   '<p class="nsp-es-status" role="status">'+htmlEsc(message|| (doc?"اطلاعات کامل از SECTIONS_STRUCTURE.json بارگذاری شده است.": /^https?:$/.test(location.protocol)?"فهرست پایه آماده است؛ جزئیات از SECTIONS_STRUCTURE.json دریافت می‌شوند.":"فهرست پایه آماده است. برای دیدن تمام جزئیات، SECTIONS_STRUCTURE.json را وارد کنید."))+'</p>'+
   '<div class="nsp-es-list" role="list" aria-label="فهرست سکشن‌ها با ترتیب قابل تغییر">'+
    all.map((item,i)=>{
     const id=htmlEsc(item.section_id), open=expanded===item.section_id;
     return '<div class="nsp-es-row" role="listitem" draggable="true" data-nsp-es-row="'+id+'">'+
       '<div class="nsp-es-row-head"><span class="nsp-es-handle" aria-label="دستگیره جابه‌جایی" title="برای تغییر ترتیب بکشید">⠿</span>'+
       '<span class="nsp-es-number" title="ردیف">'+(i+1)+'</span><span class="nsp-es-name"><b>'+bundleText(item,'title_fa',item.title_fa)+'</b>'+
       '<small>'+id+(item.content_level?' · '+htmlEsc(item.content_level):"")+'</small></span>'+
       '<div class="nsp-es-controls"><button class="btn" data-nsp-es-action="up" data-nsp-es-id="'+id+'" '+(i===0?"disabled":"")+' aria-label="انتقال به بالا">↑</button>'+
       '<button class="btn" data-nsp-es-action="down" data-nsp-es-id="'+id+'" '+(i===all.length-1?"disabled":"")+' aria-label="انتقال به پایین">↓</button>'+
       '<button class="btn" data-nsp-es-action="expand" data-nsp-es-id="'+id+'" aria-expanded="'+open+'">'+(open?"بستن":"جزئیات")+'</button></div></div>'+
       (open?detail(item):"")+
      '</div>';
    }).join("")+'</div>'+
   '<p class="nsp-es-footer">جابه‌جایی با کشیدن و رها کردن یا دکمه‌های ↑ و ↓ انجام می‌شود و ترتیب در پروژهٔ مرورگر ذخیره می‌گردد. تا وقتی فایل خروجی در GitHub جایگزین نشود، ترتیب مخزن تغییر نمی‌کند. صفحه‌های واقعی کاتالوگ به‌صورت خودکار جابه‌جا نمی‌شوند.</p>'+
  '</div>';
 };
 async function tryFetch(){
  if(loadBusy)return;
  loadBusy=true;
  try{
   const res=await fetch("./Portfolio%20Instruction/SECTIONS_STRUCTURE.json",{cache:"no-store"});
   if(!res.ok)throw Error("HTTP "+res.status);
   const bytes=new Uint8Array(await res.arrayBuffer());
   const next=validate(JSON.parse(new TextDecoder().decode(bytes)));
   let hash="";
   try{if(window.NspSha256?.hex)hash=await window.NspSha256.hex(bytes);}
   catch{ /* Missing fingerprint disables only optional presentation. */ }
   doc=next;docSourceHash=/^[a-f0-9]{64}$/.test(hash)?hash:"";
   message="SECTIONS_STRUCTURE.json از پوشهٔ پروژه بارگذاری شد؛ نمایش جزئیات و خروجی فعال است.";
  }catch(e){message="بارگذاری خودکار انجام نشد؛ از «بارگذاری SECTIONS_STRUCTURE.json» استفاده کنید.";}
  loadBusy=false;
  if(tab==="editorial-sections")render();
 }
 async function importFile(file){
  if(!file)return;
  try{
   const input=validate(JSON.parse(await file.text()));
   installDocument(input,"SECTIONS_STRUCTURE.json از فایل انتخابی بارگذاری شد؛ شناسه‌ها و داده‌ها حفظ شدند.");
  }catch(e){
   message="خطا: فایل قابل بارگذاری نیست: "+(e instanceof SyntaxError?"محتوای JSON معتبر نیست.":String(e.message||e));
   if(tab==="editorial-sections")render();
   else alert(message);
  }
 }
 async function exportFile(){
  if(!doc){alert("ابتدا فایل کامل SECTIONS_STRUCTURE.json را بارگذاری کنید تا همهٔ اطلاعات بدون حذف شدن حفظ شوند.");return;}
  const output=JSON.parse(JSON.stringify(doc));
  const current=rows();
  output.sections=current.map((section,index)=>({...section,row:index+1,order:index+1}));
  output.updated_on=new Date().toISOString().slice(0,10);
  try{
   if(typeof v237SaveBackupJSON==="function"){
    const ok=await v237SaveBackupJSON(output,"SECTIONS_STRUCTURE.json");
    if(ok===false)throw Error("ذخیره توسط مرورگر انجام نشد.");
   }else{
    const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)+"\n"],{type:"application/json;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="SECTIONS_STRUCTURE.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
   }
   message="خروجی SECTIONS_STRUCTURE.json با ترتیب جدید آماده شد؛ برای تغییر مخزن، فایل را در GitHub جایگزین کنید.";
   if(tab==="editorial-sections")render();
  }catch(e){alert("دریافت فایل انجام نشد: "+String(e.message||e));}
 }
 document.addEventListener("click",function(event){
  const b=event.target.closest&&event.target.closest("[data-nsp-es-action]");
  if(!b||!b.closest("#"+viewerId))return;
  event.preventDefault();
  const action=b.dataset.nspEsAction,id=b.dataset.nspEsId;
  if(action==="expand"){expanded=expanded===id?"":id;render();}
  else if(action==="up")move(id,-1);
  else if(action==="down")move(id,1);
  else if(action==="import")document.getElementById("nsp-es-file")?.click();
  else if(action==="export")exportFile();
 });
 document.addEventListener("change",function(event){
  if(event.target?.id!=="nsp-es-file")return;
  const file=event.target.files?.[0];
  event.target.value="";
  importFile(file);
 });
 document.addEventListener("dragstart",function(event){
  const row=event.target.closest?.("[data-nsp-es-row]");
  if(!row||!row.closest("#"+viewerId))return;
  dragId=row.dataset.nspEsRow;
  if(event.dataTransfer){event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",dragId);}
  row.classList.add("nsp-es-dragging");
 });
 document.addEventListener("dragover",function(event){
  const row=event.target.closest?.("[data-nsp-es-row]");
  if(!dragId||!row||!row.closest("#"+viewerId))return;
  event.preventDefault();
  if(event.dataTransfer)event.dataTransfer.dropEffect="move";
  document.querySelectorAll("#"+viewerId+" .nsp-es-row").forEach(x=>x.classList.toggle("nsp-es-over",x===row));
 });
 document.addEventListener("drop",function(event){
  const row=event.target.closest?.("[data-nsp-es-row]");
  if(!dragId||!row||!row.closest("#"+viewerId))return;
  event.preventDefault();
  // React carries only the midpoint of the receiving mirror in its event
  // path. Native authored events can still measure their own target row.
  const rect=event.pbEditorialDropMidpoint===undefined?row.getBoundingClientRect():null;
  const midpoint=rect&&rect.height>0?rect.top+rect.height/2:event.pbEditorialDropMidpoint;
  document.querySelectorAll("#"+viewerId+" .nsp-es-row").forEach(x=>x.classList.remove("nsp-es-over","nsp-es-dragging"));
  if(!Number.isFinite(midpoint)){dragId="";return;}
  dropOn(row.dataset.nspEsRow,event.clientY>midpoint);
 });
 document.addEventListener("dragend",function(){
  dragId="";
  document.querySelectorAll("#"+viewerId+" .nsp-es-row").forEach(x=>x.classList.remove("nsp-es-over","nsp-es-dragging"));
 });
 if(!menuGroups.some(x=>x[0]==="ساختار کاتالوگ"))menuGroups.push(["ساختار کاتالوگ",[["editorial-sections","سکشن‌ها"]]]);
 if(typeof render==="function")render();
})();