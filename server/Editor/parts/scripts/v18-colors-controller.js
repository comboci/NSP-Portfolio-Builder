
/* Shared color controls for the page editor. */
(function () {
  'use strict';
  const V=window.V13=window.V13||{};
  const presets=[
    ['#ffffff','سفید'],['#152638','سرمه‌ای'],['#000000','مشکی'],['#647683','خاکستری'],
    ['#087b80','فیروزه‌ای تیره'],['#0ea5e9','آبی روشن'],['#2563eb','آبی'],['#7c3aed','بنفش'],
    ['#db2777','صورتی'],['#dc2626','قرمز'],['#ea580c','نارنجی'],['#f59e0b','طلایی'],
    ['#65a30d','سبز زیتونی'],['#16a34a','سبز'],['#99f6e4','نعنایی'],['#b8cce2','آبی خاکستری'],
    ['#dbeafe','آبی ملایم'],['#ede9fe','بنفش ملایم'],['#fce7f3','صورتی ملایم'],['#ffedd5','نارنجی ملایم'],
    ['#fef3c7','زرد ملایم'],['#dcfce7','سبز ملایم'],['#f1f5f9','خاکستری روشن'],['#cbd5e1','نقره‌ای']
  ];
  let serial=0;
  const widgets=new Set();
  function normalize(value) {
    let hex=String(value||'').trim().replace(/^#/,'');
    if(/^[0-9a-f]{3}$/i.test(hex))hex=hex.split('').map(c=>c+c).join('');
    return /^[0-9a-f]{6}$/i.test(hex)?'#'+hex.toLowerCase():null;
  }
  function toHsv(hex) {
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const max=Math.max(...rgb),min=Math.min(...rgb),delta=max-min;
    let h=0;
    if(delta){
      if(max===rgb[0])h=((rgb[1]-rgb[2])/delta)%6;
      else if(max===rgb[1])h=(rgb[2]-rgb[0])/delta+2;
      else h=(rgb[0]-rgb[1])/delta+4;
      h=(h*60+360)%360;
    }
    return {h,s:max?delta/max:0,v:max};
  }
  function toHex(hsv) {
    const h=((hsv.h%360)+360)%360/60,c=hsv.v*hsv.s,x=c*(1-Math.abs(h%2-1)),m=hsv.v-c;
    const rgb=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];
    return '#'+rgb.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');
  }
  function transparent(w) {
    return w.input.dataset.v13Property==='background'&&
      !!w.root.closest('.v13-inspector')?.querySelector('[data-v13-object-transparent]')?.checked;
  }
  function paint(w,value,preserveHsv) {
    const color=normalize(value)||'#ffffff';
    if(!preserveHsv&&w.value!==color){
      const next=toHsv(color);
      if(next.s===0&&w.hsv)next.h=w.hsv.h;
      w.hsv=next;
    }
    if(!w.hsv)w.hsv=toHsv(color);
    w.value=color;
    const isTransparent=transparent(w);
    w.chip.style.setProperty('--v18-color',color);
    w.chip.dataset.transparent=String(isTransparent);
    w.current.textContent=isTransparent?'شفاف':color.toUpperCase();
    w.toggle.setAttribute('aria-label','انتخاب '+w.title+'؛ '+(isTransparent?'شفاف':color));
    w.pad.style.setProperty('--v18-hue',String(w.hsv.h));
    w.pointer.style.left=(w.hsv.s*100)+'%';
    w.pointer.style.top=((1-w.hsv.v)*100)+'%';
    w.pad.setAttribute('aria-valuenow',String(Math.round(w.hsv.s*100)));
    w.pad.setAttribute('aria-valuetext','اشباع '+Math.round(w.hsv.s*100)+' درصد، روشنایی '+Math.round(w.hsv.v*100)+' درصد');
    if(document.activeElement!==w.hex)w.hex.value=color.toUpperCase();
    w.hue.value=String(Math.round(w.hsv.h));
    for(const button of w.swatches)button.setAttribute('aria-pressed',String(!isTransparent&&button.dataset.v18Color===color));
  }
  function validTarget(w) {
    return w.root.isConnected&&!w.input.disabled&&!w.root.closest('[inert]');
  }
  function commit(w,value,continuous,preserveHsv) {
    const color=normalize(value);
    if(!color||!validTarget(w))return false;
    w.error.hidden=true;w.hex.removeAttribute('aria-invalid');
    w.input.value=color;
    paint(w,color,preserveHsv);
    // Dispatch even for the displayed white value: transparent and white are different states.
    w.input.dispatchEvent(new Event('input',{bubbles:true}));
    if(!continuous)w.input.dispatchEvent(new Event('change',{bubbles:true}));
    sync();
    return true;
  }
  function finish(w) {
    if(validTarget(w))w.input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function setOpen(w,open) {
    if(open&&w.input.disabled)return;
    w.panel.hidden=!open;
    w.toggle.setAttribute('aria-expanded',String(open));
  }
  function applyHex(w) {
    const color=normalize(w.hex.value);
    if(!color){
      w.hex.setAttribute('aria-invalid','true');w.error.hidden=false;w.hex.focus();return;
    }
    w.hex.value=color.toUpperCase();
    if(commit(w,color,false,false))setOpen(w,false);
  }
  function mountOne(input) {
    // Ant mirrors are React-owned children of portal mounts. Moving one into
    // a legacy widget makes React's subsequent unmount remove the wrong child.
    if(input.closest('.pb-ant-island,[data-pb-visible-control]'))return;
    const previous=input.previousElementSibling,label=previous?.tagName==='LABEL'?previous:previous?.querySelector('label')||input.parentElement?.querySelector('label');
    const title=label?.textContent.trim()||'رنگ';
    const id='v18-color-'+(++serial),root=document.createElement('div');
    root.className='v18-color-field';
    root.dataset.v18For=input.hasAttribute('data-v18-style-property')?'style:'+input.dataset.v18StyleProperty:
      input.hasAttribute('data-v13-style')?'style:'+input.dataset.v13Style:
      input.hasAttribute('data-v13-page-style')?'page:'+input.dataset.v13PageStyle:'property:'+input.dataset.v13Property;
    root.innerHTML='<button type="button" class="v18-color-toggle" aria-expanded="false" aria-controls="'+id+'"><span class="v18-color-chip" aria-hidden="true"></span><span class="v18-color-caption">انتخاب رنگ</span><span class="v18-color-current"></span><span aria-hidden="true">⌄</span></button>'+
      '<div class="v18-color-panel" id="'+id+'" hidden><div class="v18-color-presets" role="group" aria-label="رنگ‌های آماده"></div>'+
      '<div class="v18-color-sv" tabindex="0" role="slider" aria-label="اشباع و روشنایی رنگ؛ با کلیدهای جهت تغییر دهید" aria-valuemin="0" aria-valuemax="100"><span class="v18-color-pointer"></span></div>'+
      '<label for="'+id+'-hue">طیف رنگ</label><input id="'+id+'-hue" class="v18-color-hue" type="range" min="0" max="359" step="1" aria-label="طیف رنگ">'+
      '<label for="'+id+'-hex">کد رنگ</label><div class="v18-color-hex-row"><input id="'+id+'-hex" class="v18-color-hex" type="text" maxlength="7" autocomplete="off" spellcheck="false" placeholder="#RRGGBB" aria-describedby="'+id+'-error"><button type="button" class="btn v18-color-apply">اعمال</button></div>'+
      '<p id="'+id+'-error" class="v18-color-error" role="alert" hidden>کد رنگ معتبر وارد کنید؛ مانند ‎#087B80 یا ‎#FFF.</p></div>';
    input.replaceWith(root);root.prepend(input);
    input.hidden=true;input.tabIndex=-1;input.dataset.v18Mounted='true';
    const w={root,input,title,value:null,hsv:null,swatches:[],
      toggle:root.querySelector('.v18-color-toggle'),chip:root.querySelector('.v18-color-chip'),
      current:root.querySelector('.v18-color-current'),panel:root.querySelector('.v18-color-panel'),
      pad:root.querySelector('.v18-color-sv'),pointer:root.querySelector('.v18-color-pointer'),
      hue:root.querySelector('.v18-color-hue'),hex:root.querySelector('.v18-color-hex'),
      error:root.querySelector('.v18-color-error')};
    w.toggle.disabled=input.disabled;
    if(input.disabled)root.querySelectorAll('input,button').forEach(el=>el.disabled=true);
    const palette=root.querySelector('.v18-color-presets');
    for(const [color,name] of presets){
      const button=document.createElement('button');button.type='button';button.className='v18-color-swatch';
      button.style.setProperty('--v18-color',color);button.dataset.v18Color=color;
      button.title=name+' · '+color.toUpperCase();button.setAttribute('aria-label',name+' '+color);
      button.disabled=input.disabled;button.addEventListener('click',()=>{if(commit(w,color,false,false)){setOpen(w,false);w.toggle.focus({preventScroll:true});}});
      palette.appendChild(button);w.swatches.push(button);
    }
    w.toggle.addEventListener('click',()=>{
      const open=w.panel.hidden;
      if(open)for(const other of widgets)if(other!==w&&other.root.closest('.v13-inspector')===root.closest('.v13-inspector'))setOpen(other,false);
      setOpen(w,open);
    });
    root.querySelector('.v18-color-apply').addEventListener('click',()=>applyHex(w));
    w.hex.addEventListener('input',()=>{
      const color=normalize(w.hex.value);
      if(color)commit(w,color,true,false);
      else{w.error.hidden=true;w.hex.removeAttribute('aria-invalid');}
    });
    w.hex.addEventListener('change',()=>{
      if(normalize(w.hex.value))applyHex(w);
      else{w.hex.setAttribute('aria-invalid','true');w.error.hidden=false;}
    });
    w.hex.addEventListener('keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();applyHex(w);}
    });
    w.hue.addEventListener('input',()=>{w.hsv.h=Number(w.hue.value);commit(w,toHex(w.hsv),true,true);});
    w.hue.addEventListener('change',()=>{finish(w);setOpen(w,false);});
    const point=event=>{
      const rect=w.pad.getBoundingClientRect();if(!rect.width||!rect.height)return;
      w.hsv.s=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));
      w.hsv.v=1-Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
      commit(w,toHex(w.hsv),true,true);
    };
    w.pad.addEventListener('pointerdown',event=>{
      if(event.button!==0||!validTarget(w))return;
      event.preventDefault();w.pad.focus();w.pad.setPointerCapture(event.pointerId);w.drag=event.pointerId;point(event);
    });
    w.pad.addEventListener('pointermove',event=>{if(w.drag===event.pointerId){event.preventDefault();point(event);}});
    const end=event=>{
      if(w.drag!==event.pointerId)return;w.drag=null;
      if(w.pad.hasPointerCapture(event.pointerId))w.pad.releasePointerCapture(event.pointerId);
      finish(w);setOpen(w,false);
    };
    w.pad.addEventListener('pointerup',end);w.pad.addEventListener('pointercancel',end);w.pad.addEventListener('lostpointercapture',end);
    w.pad.addEventListener('keydown',event=>{
      if(event.key==='Enter'){event.preventDefault();event.stopPropagation();finish(w);setOpen(w,false);w.toggle.focus({preventScroll:true});return;}
      const step=event.shiftKey ? 0.1 : 0.01;
      if(event.key==='ArrowRight')w.hsv.s=Math.min(1,w.hsv.s+step);
      else if(event.key==='ArrowLeft')w.hsv.s=Math.max(0,w.hsv.s-step);
      else if(event.key==='ArrowUp')w.hsv.v=Math.min(1,w.hsv.v+step);
      else if(event.key==='ArrowDown')w.hsv.v=Math.max(0,w.hsv.v-step);
      else return;
      event.preventDefault();event.stopPropagation();commit(w,toHex(w.hsv),false,true);
    });
    root.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!w.panel.hidden){
        event.preventDefault();event.stopPropagation();setOpen(w,false);w.toggle.focus();
      }
    });
    widgets.add(w);
    const initial=normalize(input.getAttribute('value'))||normalize(input.value)||'#ffffff';
    input.value=initial;paint(w,initial,false);
  }
  function sync() {
    for(const w of widgets){
      if(!w.root.isConnected){widgets.delete(w);continue;}
      paint(w,w.input.value,false);
    }
  }
  function mount() {
    for(const w of widgets)if(!w.root.isConnected)widgets.delete(w);
    document.querySelectorAll('[data-v13-editor] input[type="color"]:not([data-v18-mounted])').forEach(mountOne);
    sync();
  }
  document.addEventListener('pointerdown',event=>{
    for(const w of widgets)if(!w.panel.hidden&&w.drag==null&&!w.root.contains(event.target))setOpen(w,false);
  });
  const previousRender=render;
  render=function(){const result=previousRender.apply(this,arguments);mount();return result;};
  V.colors={mount,sync};
})();

