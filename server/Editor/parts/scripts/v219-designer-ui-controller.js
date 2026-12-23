
(function(){
 'use strict';
 const V=window.V13||{};
 const paneLabels={properties:'ویژگی‌ها',layers:'لایه‌ها',history:'تاریخچه',toolbox:'جعبه‌ابزار',pages:'صفحات'};
 function button(text,attrs={}){
  const node=document.createElement('button');node.type='button';node.textContent=text;
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  return node;
 }
 function menu(name,cssClass){
  const d=document.createElement('details');d.className='v219-menu '+cssClass;
  const summary=document.createElement('summary');summary.textContent=name;
  const list=document.createElement('div');list.className='v219-menu-list';
  d.append(summary,list);
  return [d,list];
 }
 function addTicks(root=document){
  const ns='http://www.w3.org/2000/svg';
  root.querySelectorAll('.v208-ruler:not([data-v219-ticks])').forEach(ruler=>{
   const step=parseFloat(ruler.style.getPropertyValue('--v208-ruler-step'));
   const horizontal=ruler.classList.contains('v208-ruler-top');
   const length=horizontal?ruler.clientWidth:ruler.clientHeight;
   const cross=horizontal?ruler.clientHeight:ruler.clientWidth;
   if(!Number.isFinite(step)||step<=0||!length||!cross)return;
   ruler.dataset.v219Ticks='yes';
   const scale=step/10,total=Math.min(1400,Math.floor(length/scale));
   const svg=document.createElementNS(ns,'svg');
   svg.setAttribute('class','v288-ruler-graphic');
   svg.setAttribute('viewBox',horizontal?'0 0 '+length+' '+cross:'0 0 '+cross+' '+length);
   svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
   const path=document.createElementNS(ns,'path'),segments=[];
   for(let mm=0;mm<=total;mm++){
    const p=Number((mm*scale).toFixed(3)),h=mm%10===0?15:mm%5===0?10:5;
    segments.push(horizontal?'M'+p+' '+cross+'v-'+h:'M'+cross+' '+p+'h-'+h);
    if(mm%10===0){
     const label=document.createElementNS(ns,'text');label.textContent=String(mm);
     label.setAttribute('fill','#1f6550');label.setAttribute('font-size','9');label.setAttribute('font-family','Arial,sans-serif');
     if(horizontal){label.setAttribute('x',String(p+2));label.setAttribute('y','9');}
     else label.setAttribute('transform','translate('+Math.max(8,cross-11)+' '+(p+2)+') rotate(90)');
     svg.appendChild(label);
    }
   }
   path.setAttribute('d',segments.join(''));path.setAttribute('fill','none');path.setAttribute('stroke','#5a8272');
   path.setAttribute('stroke-width','.8');svg.prepend(path);ruler.insertBefore(svg,ruler.firstChild);
   ruler.querySelectorAll('[data-v83-guide]').forEach((guide,i)=>{
    const label=document.createElement('span');label.className='v219-guide-number';
    const match=guide.title.match(/([\d.]+)\s*mm/);
    if(match)label.textContent=match[1];
    label.style.setProperty('--v219-offset',(i%2)*15+'px');guide.appendChild(label);
   });
  });
 }
 V.v284AddRulerTicks=addTicks;
 function install(){
  const editor=document.querySelector('[data-v13-editor]');
  if(!editor)return;
  const bar=editor.querySelector('.v13-tools');
  if(!bar)return;
  if(!bar.dataset.v219Installed){
   bar.dataset.v219Installed='1';
   const [view,viewBody]=menu('منوها','v219-view');
   viewBody.classList.add('v219-view-body');
   const insert=bar.querySelector('.v18-insert-tools');
   if(insert)editor.querySelector('[data-v220-toolbox-slot]')?.appendChild(insert);
   const block=bar.querySelector('[data-v13-action="add"][data-v13-type="block"]');
   if(block){
    block.classList.add('v18-icon-button');block.title='افزودن Region Block';
    block.setAttribute('aria-label',block.title);
    if(V.icons?.layout)block.innerHTML=V.icons.layout;
    editor.querySelector('[data-v220-toolbox-slot]')?.appendChild(block);
   }
   const toolSlot=editor.querySelector('[data-v220-toolbox-slot]');
   if(toolSlot){
    const labels={text:'Text',line:'Line',image:'Image',pageNumber:'Page Number',block:'Region Block',vectorPath:'Vector Path',shape:'Shape',circle:'Circle'};
    toolSlot.querySelectorAll('[data-v13-action="add"],[data-v13-action="add-once"]').forEach(control=>{
     const once=control.dataset.v13Action==='add-once',type=control.dataset.v13Type;
     const label=once?(type==='text'?'Text (Once)':'Image (Once)'):(labels[type]||'Object');
     const visual=control.innerHTML;
     control.innerHTML='<span class="v221-tool-graphic" aria-hidden="true">'+visual+'</span><span class="v221-tool-text">'+label+'</span>';
     control.title=label;control.setAttribute('aria-label',label);
     if(!once)control.draggable=true;
    });
   }
   const title=document.createElement('strong');title.textContent='پنل‌ها';
   viewBody.appendChild(title);
   for(const [id,label] of Object.entries(paneLabels)){
    if(id==='pages'&&!editor.querySelector('[data-v16-panel="pages"]'))continue;
    const toggle=button(label,{'data-v219-toggle-pane':id,'class':'v219-pane-item'});
    viewBody.appendChild(toggle);
   }
   const guide=bar.querySelector('.v83-guide-toolbar');
   const guideToggle=bar.querySelector('[data-v83-toggle]');
   if(guideToggle&&guide)guide.appendChild(guideToggle);
   if(guide){
    const heading=document.createElement('strong');heading.textContent='راهنما و خط‌کش';
    viewBody.appendChild(heading);
    guide.querySelectorAll('[data-v83-add]').forEach(b=>{
     const mm=document.createElement('input');mm.type='number';mm.min='0';mm.step='0.1';
     mm.value='15';mm.className='v219-mm-entry';mm.dataset.v219Mm=b.dataset.v83Add;
     mm.setAttribute('aria-label','محل راهنمای '+(b.dataset.v83Add==='x'?'عمودی':'افقی')+' بر حسب میلی‌متر');
     const holder=document.createElement('label');holder.className='v219-guide-entry';
     const name=document.createElement('span');name.textContent=b.dataset.v83Add==='x'?'عمودی (mm)':'افقی (mm)';
     b.before(holder);holder.append(name,mm,b);
    });
    viewBody.appendChild(guide);
   }
   const pan=bar.querySelector('[data-v92-action="pan"]');
   if(pan)pan.remove();  // Middle mouse dragging remains supported by v92.
   bar.prepend(view);
   bar.querySelectorAll('.v208-shortcut-tip,[data-v92-guide-slot],.v107-storage-feedback').forEach(node=>node.remove());
  }
  const grid=editor.querySelector('.v218-two-sided');
  if(grid){
   grid.querySelectorAll('.v218-side-button').forEach(b=>b.remove());
   grid.querySelectorAll('[data-v16-panel]').forEach(frame=>{
    const id=frame.dataset.v16Panel;
    const group=grid.querySelector('.v17-dock-tab-group[data-v16-tone="'+id+'"]');
    const title=frame.querySelector('.v16-tool-title');
    if(group&&!group.querySelector('[data-v219-close]'))
     group.appendChild(button('×',{'data-v219-close':id,'data-pb-dock-header-action':'close','class':'v219-close','aria-label':'بستن پنل '+paneLabels[id]}));
    if(title&&!title.querySelector('[data-v219-close]'))
     title.appendChild(button('×',{'data-v219-close':id,'data-pb-dock-header-action':'close','class':'v219-close','aria-label':'بستن پنل '+paneLabels[id]}));
   });
  }
  bar.querySelectorAll('[data-v219-toggle-pane]').forEach(b=>{
   const shown=V.dock?.visible?.(b.dataset.v219TogglePane)!==false;
   b.dataset.v219Visible=String(shown);
   b.setAttribute('aria-pressed',String(shown));
  });
  addTicks();
 }
 document.addEventListener('click',event=>{
  const close=event.target.closest?.('[data-v219-close]');
  if(close){event.preventDefault();V.dock?.hide?.(close.dataset.v219Close);install();return;}
  const toggle=event.target.closest?.('[data-v219-toggle-pane]');
  if(toggle){
   event.preventDefault();
   const id=toggle.dataset.v219TogglePane;
   if(V.dock?.visible?.(id)===false)V.dock.show(id);
   else V.dock?.hide?.(id);
   install();
  }
 });
 const earlier=render;
 render=function(){const result=earlier.apply(this,arguments);install();return result;};
 install();
})();
