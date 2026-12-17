
(function(){
 'use strict';
 const V=window.V13;
 const namesKey='nsp-portfolio-builder-object-names-visible';
 let namesVisible=true;
 try{namesVisible=localStorage.getItem(namesKey)!=='false';}catch(e){}
 const icons={
  edit:'M8 4h12v16H8z M4 8h4 M4 12h4 M4 16h4 M11 9h6 M11 13h6',
  transform:'M3 10a9 9 0 1 1 4 9M3 3v7h7',
  order:'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  group:'M3 3h8v8H3z M13 13h8v8h-8z M13 3h8v8 M3 13v8h8',
  align:'M4 5h16 M8 9h8 M4 13h16 M8 17h8',
  ruler:'M3 7h18v10H3z M7 7v5 M11 7v3 M15 7v5 M19 7v3',
  more:'M5 12h.01 M12 12h.01 M19 12h.01',
  pdf:'M6 3h9l4 4v14H6z M15 3v5h4 M9 12h7 M9 16h7'
 };
 function glyph(name){
  const thick=name==='more'?'3':'1.7';
  return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="'+thick+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
 }
 function dropdown(label,icon,cls=''){
  const d=document.createElement('details');d.className='v284-dropdown '+cls;
  const trigger=document.createElement('summary');trigger.title=label;trigger.setAttribute('aria-label',label);
  trigger.innerHTML=glyph(icon)+((icon==='more')?'':'<span class="v284-summary-label">'+label+'</span>')+'<span class="v284-caret" aria-hidden="true">⌄</span>';
  const body=document.createElement('div');body.className='v284-menu-body';
  d.append(trigger,body);
  d.addEventListener('toggle',()=>{
   if(!d.open)return;
   body.style.removeProperty('--v284-shift');body.style.removeProperty('--v284-available-height');
   const rect=body.getBoundingClientRect();
   const dx=rect.left<8?8-rect.left:rect.right>innerWidth-8?innerWidth-8-rect.right:0;
   body.style.setProperty('--v284-shift',dx+'px');
   body.style.setProperty('--v284-available-height',Math.max(90,innerHeight-rect.top-8)+'px');
  });
  return {d,body};
 }
 function divider(parent){const line=document.createElement('div');line.className='v284-divider';parent.appendChild(line);}
 function decorate(node,label){
  if(!node)return;
  node.classList.add('v284-action');node.title=label;node.setAttribute('aria-label',label);
  if(node.querySelector('svg')){
   const svg=node.querySelector('svg');const span=document.createElement('span');span.className='v284-action-label';span.textContent=label;node.replaceChildren(svg,span);
  }else node.textContent=label;
 }
 function takeAction(bar,action,target,label){
  const matches=[...bar.querySelectorAll('[data-v13-action="'+action+'"]')];
  if(!matches.length)return;
  // Prefer the semantic selection-action node for lock/order/delete where present.
  const b=matches.find(x=>x.classList.contains('v18-icon-button'))||matches[0];
  matches.filter(x=>x!==b).forEach(x=>x.remove());
  if(action==='toggle-lock'&&b.getAttribute('aria-pressed')==='true')label='بازکردن قفل';
  if(action==='delete-object'&&b.title?.includes('پنهان'))label='پنهان‌کردن عنصر در این طرح';
  decorate(b,label);target.appendChild(b);
 }
 function syncNames(){
  document.body.classList.toggle('v284-hide-object-names',!namesVisible);
  document.querySelectorAll('[data-v284-object-names]').forEach(x=>{x.checked=namesVisible;});
 }
 const toolbarLayouts=new WeakMap();
 function applyDirection(bar){
  const layout=toolbarLayouts.get(bar);if(!layout)return;
  const english=(document.body.getAttribute('lang')||'').toLowerCase().startsWith('en');
  const order=english?layout.en:layout.fa,mode=english?'ltr':'rtl';
  if(bar.dataset.v284Layout===mode)return;
  const focused=bar.getRootNode().activeElement;
  bar.dataset.v284Layout=mode;
  // Move only existing command nodes. The sheet, selection and authoring state
  // remain mounted, and tab order follows the new visual order.
  bar.append(...order);
  if(focused&&bar.contains(focused)&&bar.getRootNode().activeElement!==focused)
   focused.focus({preventScroll:true});
 }
 const directionObserver=new MutationObserver(()=>{
  const bar=document.querySelector('[data-v13-editor] .v284-toolbar');
  if(bar)applyDirection(bar);
 });
 directionObserver.observe(document.body,{attributes:true,attributeFilter:['lang']});
 function mount(){
  syncNames();
  const editor=document.querySelector('[data-v13-editor]');if(!editor)return;
  const bar=editor.querySelector('.v13-tools');if(!bar)return;
  if(bar.dataset.v284Mounted)return;
  bar.dataset.v284Mounted='1';bar.classList.add('v284-toolbar');
  const textBar=editor.querySelector('.v227-text-toolbar');
  const main=dropdown('منوی اصلی','more','v284-main');
  const zoom=bar.querySelector('.v92-view-controls');
  const guides=dropdown('خط‌کش و راهنما','ruler','v284-guides');
  guides.body.classList.add('v284-guides-body');
  const align=dropdown('تراز','align');
  const group=dropdown('گروه و قفل','group');
  const order=dropdown('ترتیب','order');
  const transform=dropdown('تبدیل','transform');
  const edit=dropdown('ویرایش','edit');
  const originalView=bar.querySelector('.v219-view');
  if(originalView){
   const viewBody=originalView.querySelector('.v219-view-body');
   viewBody?.querySelectorAll(':scope > strong').forEach(h=>{if(h.textContent.includes('خط‌کش'))h.remove();});
   const guideToolbar=viewBody?.querySelector('.v83-guide-toolbar');
   const ruler=viewBody?.querySelector('[data-v222-toggle-ruler]');
   if(ruler)guides.body.appendChild(ruler);
   if(guideToolbar)guides.body.appendChild(guideToolbar);
   const guidePanel=editor.querySelector('.v83-guide-panel');
   if(guidePanel){divider(guides.body);guides.body.appendChild(guidePanel);}
   originalView.querySelector('summary').textContent='منوها';
   originalView.addEventListener('pointerenter',()=>{originalView.open=true;});
   // Keep click and keyboard access through the native details summary.
   main.body.appendChild(originalView);
  }
  if(textBar){
   textBar.querySelectorAll('.v241-word-group').forEach(g=>align.body.appendChild(g));
   const pageActions=textBar.querySelector('.v281-page-actions');
   if(pageActions){
    pageActions.querySelectorAll('button').forEach(b=>{decorate(b,b.textContent.trim());main.body.appendChild(b);});
   }
   // All live controls were moved, not cloned; the second toolbar is removed.
   textBar.remove();
  }
  // Existing current-page print-preview path also works for the project designer.
  const oldPreview=editor.closest('.v13-page-workspace')?.querySelector('[data-v222-print-preview]');
  const preview=oldPreview||document.createElement('button');
  preview.type='button';preview.classList.add('btn');preview.dataset.v222PrintPreview='true';
  preview.innerHTML=glyph('pdf');decorate(preview,V.pageEditScope==='project'?'پیش‌نمایش PDF همهٔ صفحات':'پیش‌نمایش PDF / چاپ');
  main.body.appendChild(preview);
  const oldPrint=editor.closest('.v13-page-workspace')?.querySelector('[data-v222-print-direct]');
  if(oldPrint){decorate(oldPrint,'چاپ / ذخیره PDF');main.body.appendChild(oldPrint);}
  divider(main.body);
  const label=document.createElement('label');label.className='v284-check';
  const check=document.createElement('input');check.type='checkbox';check.dataset.v284ObjectNames='1';check.checked=namesVisible;
  label.append(check,document.createTextNode('نمایش نام آبجکت‌ها'));main.body.appendChild(label);
  if(originalView)main.body.appendChild(originalView); // put panel toggles last
  if(zoom){
   zoom.querySelectorAll('.v92-tool-divider').forEach(x=>x.remove());
   const m=dropdown('تنظیمات بزرگ‌نمایی','more','v284-zoom-menu');
   for(const [action,label] of [['fit','Fit Page'],['fit-width','Fit Width'],['reset','Reset 100%']]){
    const b=zoom.querySelector('[data-v92-action="'+action+'"]');if(b){decorate(b,label);m.body.appendChild(b);}
   }
   zoom.appendChild(m.d);
  }
  for(const [action,label] of [['clipboard-copy','کپی (Ctrl+C)'],['clipboard-cut','برش (Ctrl+X)'],['clipboard-paste','چسباندن (Ctrl+V)'],['delete-object','حذف (Delete)'],['duplicate','تکثیر (Duplicate)']])takeAction(bar,action,edit.body,label);
  for(const [action,label] of [['rotate-left','چرخش ۹۰ درجه به چپ'],['rotate-right','چرخش ۹۰ درجه به راست'],['mirror-h','قرینه افقی (Mirror H)'],['mirror-v','قرینه عمودی (Mirror V)']])takeAction(bar,action,transform.body,label);
  for(const [action,label] of [['front','انتقال به بالاترین سطح'],['raise','یک پله جلو'],['lower','یک پله عقب'],['back','انتقال به پایین‌ترین سطح']])takeAction(bar,action,order.body,label);
  for(const [action,label] of [['group','گروه کردن (Ctrl+G)'],['ungroup','بازکردن گروه (Ctrl+Shift+G)'],['toggle-lock','قفل کردن']])takeAction(bar,action,group.body,label);
  // Keep existing object alignment/Smart Duplicate if the editor exposes them.
  const geometric=editor.querySelector('[data-v96-align-menu]');
  if(geometric){divider(align.body);align.body.appendChild(geometric);}
  const smart=editor.querySelector('[data-v97-copy-menu]');
  if(smart){divider(edit.body);edit.body.appendChild(smart);}
  const history=document.createElement('div');history.className='v284-history';
  for(const action of ['undo','redo']){
   const b=bar.querySelector('[data-v13-action="'+action+'"]');if(b)history.appendChild(b);
  }
  bar.querySelectorAll(':scope > .v18-object-tools,:scope > .v18-history-tools').forEach(g=>{if(!g.children.length)g.remove();});
  const separator=()=>{const line=document.createElement('span');line.className='v285-toolbar-separator';line.setAttribute('aria-hidden','true');return line;};
  const firstDivider=separator(),secondDivider=separator();
  const design=[guides.d,align.d,group.d,order.d,transform.d,edit.d];
  toolbarLayouts.set(bar,{
   fa:[main.d,firstDivider,zoom,secondDivider,...design,history].filter(Boolean),
   en:[...design,firstDivider,main.d,zoom,secondDivider,history].filter(Boolean),
  });
  applyDirection(bar);
  // Keep any retained auxiliary controls rather than deleting them.
 }
 document.addEventListener('change',e=>{
  if(!e.target.matches?.('[data-v284-object-names]'))return;
  namesVisible=e.target.checked;
  try{localStorage.setItem(namesKey,String(namesVisible));}catch(err){}
  syncNames(); // UI only; no project render or save.
 });
 document.addEventListener('click',e=>{
  const action=e.target.closest?.('.v284-menu-body .v284-action');
  if(action&&!action.disabled){
   const enclosing=action.closest('.v284-dropdown');
   if(enclosing)enclosing.open=false;
  }
 });
 const prior=render;
 render=function(){const result=prior.apply(this,arguments);mount();return result;};
 mount();
})();
