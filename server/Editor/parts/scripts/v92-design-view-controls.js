
/* TASK-013, V92: session-only canvas view controls; do not touch saved page geometry or History. */
(function(){
  'use strict';
  const V=window.V13,views=new Map(),levels=[.35,.5,.67,.75,1,1.25,1.5,2,2.5];
  let panDrag=null;
  const clamp=value=>Math.min(2.5,Math.max(.35,Math.round(value*100)/100));
  function context(){
    const c=V?.mediaContext?.current?.(),editor=document.querySelector('[data-v13-editor]');
    if(!c||!editor)return null;
    const id=V.pageEditScope==='project'&&c.type==='page'&&c.portfolioId!=='@template'?JSON.stringify(['portfolio',state.activeWorkspaceId,c.portfolioId||state.activePortfolioId]):JSON.stringify([c.type,c.portfolioId||'',c.id]);
    if(!views.has(id))views.set(id,{zoom:1,pan:false,left:0,top:0});
    return {id,editor,c,view:views.get(id)};
  }
  // Window capture sees the Shadow host as target. The live scroll pane is
  // still in the trusted event path; keep it scoped to this editor instance.
  function gestureScroll(event,ctx=context()){
    if(!ctx)return null;
    const path=typeof event.composedPath==='function'?event.composedPath():[event.target];
    return path.find(node=>node?.classList?.contains('v13-canvas-scroll')&&ctx.editor.contains(node))||null;
  }
  function mount(){
    const ctx=context();if(!ctx)return;
    const bar=ctx.editor.querySelector('.v13-tools'),
      scroll=ctx.editor.querySelector('.v13-canvas-scroll'),
      host=ctx.editor.querySelector('[data-v287-stack]')||ctx.editor.querySelector('[data-v13-canvas-host]');
    if(!bar||!scroll||!host)return;
    let controls=bar.querySelector('.v92-view-controls');
    if(!controls){
      controls=document.createElement('div');controls.className='v92-view-controls no-print';
      controls.setAttribute('role','group');controls.setAttribute('aria-label','نمایش و جابه‌جایی بوم');
      controls.innerHTML=
        '<button type="button" class="btn" data-v92-action="zoom-out" title="کوچک‌نمایی بوم" aria-label="کوچک‌نمایی">−</button>'+
        '<output class="v92-zoom-output" data-v92-zoom aria-label="مقیاس بوم">100%</output>'+
        '<button type="button" class="btn" data-v92-action="zoom-in" title="بزرگ‌نمایی بوم" aria-label="بزرگ‌نمایی">+</button>'+
        '<button type="button" class="btn" data-v92-action="fit" title="نمایش تمام صفحه در فضای موجود">Fit Page</button>'+'<button type="button" class="btn" data-v92-action="fit-width" title="جا دادن عرض صفحه در فضای موجود">Fit Width</button>'+'<button type="button" class="btn" data-v92-action="reset" title="بازگرداندن مقیاس به ۱۰۰٪">Reset 100%</button>'+
        '<button type="button" class="btn" data-v92-action="pan" aria-pressed="false" title="جابجایی با کشیدن چپ؛ دکمهٔ وسط ماوس هم همیشه بوم را جابجا می‌کند">Pan</button>'+
        '<span class="v92-tool-divider" aria-hidden="true"></span>'+
        '<span data-v92-guide-slot></span>'+
        '<span class="v208-shortcut-tip" title="Ctrl یا Shift + چرخ ماوس روی بوم، زوم دور نشانگر">Ctrl/Shift + چرخ</span>';
      bar.prepend(controls);
    }
    const editbar=ctx.editor.closest('.v13-page-workspace')?.querySelector('.v13-page-editbar');
    if(editbar&&V.pageEditScope!=='project'&&!ctx.editor.closest('.v13-page-workspace')?.querySelector('[data-v222-print-preview]')){
      const preview=document.createElement('button'),direct=document.createElement('button');
      preview.type='button';preview.className='btn v208-print-action no-print';
      preview.dataset.v222PrintPreview='true';preview.textContent='پیش‌نمایش چاپ';
      direct.type='button';direct.className='btn v208-print-action no-print';
      direct.dataset.v222PrintDirect='true';direct.textContent='چاپ / PDF';
      editbar.append(preview,direct);
    }
    // Guide visibility is a View menu command, not a zoom toolbar command.
    host.style.zoom=String(ctx.view.zoom);
    const output=controls.querySelector('[data-v92-zoom]');
    if(output)output.textContent=Math.round(ctx.view.zoom*100)+'%';
    const pan=controls.querySelector('[data-v92-action="pan"]');
    if(pan)pan.setAttribute('aria-pressed',String(ctx.view.pan));
    scroll.classList.toggle('v92-pan-mode',ctx.view.pan);
    if(scroll.dataset.v92Restored!==ctx.id){
      scroll.dataset.v92Restored=ctx.id;
      scroll.scrollLeft=ctx.view.left;
      scroll.scrollTop=ctx.view.top;
    }
  }
  function changeZoom(next,clientX,clientY){
    const ctx=context();if(!ctx)return;
    const scroll=ctx.editor.querySelector('.v13-canvas-scroll');
    if(!scroll)return;
    const old=ctx.view.zoom,zoom=clamp(next);
    if(old===zoom)return;
    const rect=scroll.getBoundingClientRect();
    const offsetX=Number.isFinite(clientX)?Math.max(0,Math.min(scroll.clientWidth,clientX-rect.left)):scroll.clientWidth/2;
    const offsetY=Number.isFinite(clientY)?Math.max(0,Math.min(scroll.clientHeight,clientY-rect.top)):scroll.clientHeight/2;
    const docX=(scroll.scrollLeft+offsetX)/old,docY=(scroll.scrollTop+offsetY)/old;
    ctx.view.zoom=zoom;mount();
    scroll.scrollLeft=docX*zoom-offsetX;
    scroll.scrollTop=docY*zoom-offsetY;
    ctx.view.left=scroll.scrollLeft;ctx.view.top=scroll.scrollTop;
  }
  function fit(){
    const ctx=context();if(!ctx)return;
    const scroll=ctx.editor.querySelector('.v13-canvas-scroll'),
      page=V.v288VisiblePaper?.()||ctx.editor.querySelector('[data-v13-canvas-host] [data-v13-surface]');
    const visibleId=V.v288VisiblePageId?.();
    if(!scroll||!page)return;
    const rect=page.getBoundingClientRect(),old=ctx.view.zoom;
    if(!rect.width||!rect.height)return;
    const zoom=clamp(Math.min((scroll.clientWidth-28)/(rect.width/old),(scroll.clientHeight-28)/(rect.height/old)));
    ctx.view.zoom=zoom;mount();
    scroll.scrollLeft=0;if(!V.v288ScrollToPage?.(visibleId)&&!V.v287ScrollToActive?.())scroll.scrollTop=0;
    ctx.view.left=scroll.scrollLeft;ctx.view.top=scroll.scrollTop;
  }
  function fitWidth(){
    const ctx=context();if(!ctx)return;
    const scroll=ctx.editor.querySelector('.v13-canvas-scroll'),
      page=V.v288VisiblePaper?.()||ctx.editor.querySelector('[data-v13-canvas-host] [data-v13-surface]');
    const visibleId=V.v288VisiblePageId?.();
    if(!scroll||!page)return;
    const rect=page.getBoundingClientRect(),old=ctx.view.zoom;
    if(!rect.width||!old)return;
    ctx.view.zoom=clamp((scroll.clientWidth-28)/(rect.width/old));
    mount();scroll.scrollLeft=0;if(!V.v288ScrollToPage?.(visibleId)&&!V.v287ScrollToActive?.())scroll.scrollTop=0;
    ctx.view.left=scroll.scrollLeft;ctx.view.top=scroll.scrollTop;
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-v92-action]');if(!button)return;
    const ctx=context();if(!ctx||!ctx.editor.contains(button))return;
    event.preventDefault();
    const action=button.dataset.v92Action,zoom=ctx.view.zoom;
    if(action==='zoom-out')changeZoom(levels.slice().reverse().find(x=>x<zoom-.005)||levels[0]);
    else if(action==='zoom-in')changeZoom(levels.find(x=>x>zoom+.005)||levels[levels.length-1]);
    else if(action==='fit')fit();
    else if(action==='fit-width')fitWidth();
    else if(action==='reset'){const visibleId=V.v288VisiblePageId?.();changeZoom(1);const sc=ctx.editor.querySelector('.v13-canvas-scroll');if(sc){sc.scrollLeft=0;if(!V.v288ScrollToPage?.(visibleId)&&!V.v287ScrollToActive?.())sc.scrollTop=0;ctx.view.left=sc.scrollLeft;ctx.view.top=sc.scrollTop;}}
    else if(action==='pan'){ctx.view.pan=!ctx.view.pan;mount();}
    else if(action==='print'&&typeof printAll==='function')printAll();
  });
  window.addEventListener('wheel',event=>{
    if(!(event.ctrlKey||event.shiftKey)||event.altKey)return;
    const ctx=context(),scroll=gestureScroll(event,ctx);
    if(!scroll)return;
    event.preventDefault();event.stopImmediatePropagation();
    const delta=event.deltaMode===1?event.deltaY*16:event.deltaMode===2?event.deltaY*scroll.clientHeight:event.deltaY;
    if(!delta)return;
    const magnitude=Math.min(4,Math.max(0.25,Math.abs(delta)/100));
    changeZoom(ctx.view.zoom*Math.pow(1.12,Math.sign(-delta)*magnitude),event.clientX,event.clientY);
  },{capture:true,passive:false});
  document.addEventListener('scroll',event=>{
    const scroll=event.target;if(!scroll?.classList?.contains('v13-canvas-scroll'))return;
    const ctx=context();if(!ctx||!ctx.editor.contains(scroll))return;
    ctx.view.left=scroll.scrollLeft;ctx.view.top=scroll.scrollTop;
  },true);
  // Capture at window level, before the existing object/guide drag listeners on document.
  window.addEventListener('pointerdown',event=>{
    if(event.button!==0&&event.button!==1)return;
    const ctx=context();if(!ctx||(event.button===0&&!ctx.view.pan))return;
    const scroll=gestureScroll(event,ctx);
    if(!scroll)return;
    event.preventDefault();event.stopImmediatePropagation();
    panDrag={scroll,id:ctx.id,pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:scroll.scrollLeft,top:scroll.scrollTop};
    scroll.classList.add('v92-pan-dragging');
    try{scroll.setPointerCapture(event.pointerId);}catch(e){}
  },true);
  window.addEventListener('pointermove',event=>{
    const d=panDrag;if(!d||d.pointerId!==event.pointerId)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!d.scroll.isConnected||context()?.id!==d.id){panDrag=null;return;}
    d.scroll.scrollLeft=d.left-(event.clientX-d.x);
    d.scroll.scrollTop=d.top-(event.clientY-d.y);
  },true);
  function stopPan(event){
    const d=panDrag;if(!d||d.pointerId!==event.pointerId)return;
    event.preventDefault();event.stopImmediatePropagation();
    d.scroll.classList.remove('v92-pan-dragging');
    try{if(d.scroll.hasPointerCapture(event.pointerId))d.scroll.releasePointerCapture(event.pointerId);}catch(e){}
    panDrag=null;
  }
  window.addEventListener('pointerup',stopPan,true);
  window.addEventListener('pointercancel',stopPan,true);
  window.addEventListener('auxclick',event=>{
    if(event.button!==1||!gestureScroll(event))return;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  window.addEventListener('click',event=>{
    const ctx=context();if(!ctx?.view.pan||!gestureScroll(event,ctx))return;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const ctx=context();if(ctx?.view.pan){ctx.view.pan=false;mount();}
  },true);
  const previousRender=render;
  render=function(){const result=previousRender.apply(this,arguments);mount();return result;};
  mount();
})();
