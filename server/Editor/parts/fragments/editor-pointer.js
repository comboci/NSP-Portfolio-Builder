  function beginMarquee(c,surface,event){
    if(!c||!surface?.isConnected||E.drag||event.button!==0||event.isPrimary===false)return false;
    const doc=documentFor(c),rect=surface.getBoundingClientRect();
    if(!(doc.width>0&&doc.height>0&&rect.width>0&&rect.height>0))return false;
    const bound=(value,max)=>Math.min(max,Math.max(0,value));
    const overlay=document.createElement('div');
    overlay.className='v13-marquee';overlay.setAttribute('aria-hidden','true');overlay.hidden=true;
    const d={mode:'marquee',context:copy(c),contextKey:key(c),epoch:E.epoch,owner:state,
      projectId:state.activeWorkspaceId,portfolioId:state.activePortfolioId,
      surface,overlay,pointerId:event.pointerId,startClientX:event.clientX,startClientY:event.clientY,
      x0:bound((event.clientX-rect.left)*doc.width/rect.width,doc.width),
      y0:bound((event.clientY-rect.top)*doc.height/rect.height,doc.height),width:doc.width,height:doc.height,
      modifier:event.shiftKey?'add':(event.ctrlKey||event.metaKey?'toggle':'replace'),
      dragged:false,crossing:false,box:null};
    try{surface.setPointerCapture(event.pointerId);}catch{return false;}
    E.drag=d;E.lastCanvasClick=null;surface.appendChild(overlay);
    event.preventDefault();
    return true;
  }
  function marqueeOwner(d){
    return d.owner===state&&d.projectId===state.activeWorkspaceId&&d.portfolioId===state.activePortfolioId&&
      d.epoch===E.epoch&&d.surface.isConnected&&!!E.current&&key(E.current)===d.contextKey;
  }
  function moveMarquee(event,d){
    if(event.pointerId!==d.pointerId)return;
    if(!marqueeOwner(d)){finishMarquee(event,d,true);return;}
    if(!d.dragged&&Math.hypot(event.clientX-d.startClientX,event.clientY-d.startClientY)<4)return;
    d.dragged=true;
    const rect=d.surface.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0)){d.box=null;d.overlay.hidden=true;return;}
    const bound=(value,max)=>Math.min(max,Math.max(0,value));
    const x=bound((event.clientX-rect.left)*d.width/rect.width,d.width);
    const y=bound((event.clientY-rect.top)*d.height/rect.height,d.height);
    d.box={x:Math.min(d.x0,x),y:Math.min(d.y0,y),w:Math.abs(x-d.x0),h:Math.abs(y-d.y0)};
    d.crossing=x<d.x0;
    d.overlay.dataset.crossing=String(d.crossing);
    const {box}=d;
    Object.assign(d.overlay.style,{left:box.x+'px',top:box.y+'px',width:box.w+'px',height:box.h+'px'});
    d.overlay.hidden=false;
    if(event.cancelable)event.preventDefault();
  }
  function finishMarquee(event,d,cancelled=false){
    if(!d||d.mode!=='marquee'||(event&&event.pointerId!==d.pointerId))return false;
    const valid=marqueeOwner(d);
    if(!cancelled&&valid&&event)moveMarquee(event,d);
    if(E.drag===d)E.drag=null;
    d.overlay.remove();
    try{if(d.surface.hasPointerCapture(d.pointerId))d.surface.releasePointerCapture(d.pointerId);}catch{}
    if(cancelled||!valid||!marqueeOwner(d))return true;
    const c=E.current;
    if(!d.dragged){
      if(d.modifier!=='replace')return true;
      clearSelection(c);E.anchors.delete(d.contextKey);
    }else{
      if(!d.box||locked(c))return true;
      v289ReadPage(c,()=>{
        const doc=documentFor(c),eligible=doc.objects.filter(o=>ownObject(c,o)&&
          o.visible!==false&&o.layerVisible!==false&&o.renderVisible!==false&&!objectLocked(c,o));
        const byToken=new Map(eligible.map(o=>[objectToken(o),o]));
        const hit=eligible.filter(o=>V.graphicsCore.selectionGeometry.marqueeHit(o,d.box,d.crossing)).map(objectToken);
        const next=new Set(d.modifier==='replace'?[]:selectedTokens(c));
        // Match click semantics: a linked group toggles as a unit, without
        // acquiring hidden, locked or foreign members via group expansion.
        const expanded=expandGroups(c,hit).filter(token=>byToken.has(token)),groups=new Map();
        for(const token of expanded){
          const unit=groupToken(byToken.get(token))||token;
          if(!groups.has(unit))groups.set(unit,[]);
          groups.get(unit).push(token);
        }
        for(const unit of groups.values()){
          const remove=d.modifier==='toggle'&&unit.every(token=>next.has(token));
          for(const token of unit)if(remove)next.delete(token);else next.add(token);
        }
        if(!hit.length&&d.modifier!=='replace')return;
        const primary=hit.filter(token=>next.has(token)).at(-1)||selectedId(c);
        setSelection(c,Array.from(next),primary);
        if(selectedId(c))E.anchors.set(d.contextKey,selectedId(c));else E.anchors.delete(d.contextKey);
      });
    }
    render();
    return true;
  }

  // G03: transform sessions draw an overlay and write the page only on commit.
  const geSelection=V.graphicsCore.selectionGeometry;
  const geCorners={nw:[0,0],ne:[1,0],se:[1,1],sw:[0,1]};
  function geTransformSelection(c,doc=documentFor(c)){
    if(!c||locked(c))return null;
    const chosen=new Set(expandGroups(c,selectedTokens(c)));
    const selected=doc.objects.filter(o=>chosen.has(objectToken(o)));
    const selectable=o=>ownObject(c,o)&&V.graphicsCore.scene.shouldPaint(o,{editor:true,showEditablePageNumber:true});
    if(!selected.length||selected.some(o=>!selectable(o)))return null;
    const group=selected.length>1;
    // Region children move once even if also selected. Do not absorb objects
    // merely lying inside the Region; that is an existing translate-only rule.
    const regions=new Set(group?selected.filter(o=>o.type==='block').map(o=>o.id):[]),local=doc.objects.filter(o=>ownObject(c,o));
    for(const region of [...regions]){
      const sub=ge13Subtree(local.find(o=>o.id===region),local);if(!sub)return null;
      sub.forEach(o=>chosen.add(objectToken(o)));
    }
    const list=doc.objects.filter(o=>chosen.has(objectToken(o)));
    if(selectionBlocked(c,list))return null;
    const canRotate=!list.some(o=>o.type==='block');
    if(!group&&!canRotate)return null;
    const bounds=geSelection.bounds(list);
    if(!bounds)return null;
    const f=geObjectFrame(list[0]);
    const pivot=group?[bounds.x+bounds.w/2,bounds.y+bounds.h/2]:geWorldPoint(list[0],f.px,f.py,f);
    return {group,list,canRotate,bounds,pivot};
  }
  function geOverlayPoint(view){
    if(view.group)return [view.bounds.x+view.bounds.w/2,view.bounds.y-28];
    // Keep the handle outside the physical upper edge, even for flipV.
    const o=view.list[0],f=geObjectFrame(o),p=geWorldPoint(o,.5,f.my<0?1:0,f),gap=28;
    const a=f.angle*Math.PI/180;
    return [p[0]+Math.sin(a)*gap,p[1]-Math.cos(a)*gap];
  }
  function geOverlay(c,doc){
    const view=geTransformSelection(c,doc);
    if(!view)return '';
    const pos=([x,y])=>'left:'+x+'px;top:'+y+'px;';
    const f=view.bounds;
    let output='<div class="ge03-tools no-print" data-ge03-tools>';
    if(view.group){
      output+='<div class="ge03-group-box" data-ge03-group-box style="'+pos([f.x,f.y])+'width:'+f.w+'px;height:'+f.h+'px">';
      for(const [corner,[u,v]] of Object.entries(geCorners))output+='<button type="button" class="ge03-handle ge03-group-handle" data-ge03-mode="group-resize" data-ge03-corner="'+corner+'" style="left:'+u*100+'%;top:'+v*100+'%;" aria-label="تغییر اندازهٔ گروه از '+corner+'" title="تغییر اندازهٔ متناسب گروه؛ Ctrl/Cmd از مرکز"></button>';
      output+='</div>';
    }
    if(view.canRotate)output+='<button type="button" class="ge03-handle ge03-rotate" data-ge03-mode="rotate" style="'+pos(geOverlayPoint(view))+'" aria-label="چرخش انتخاب؛ Shift گام ۱۵ درجه" title="چرخش؛ Shift گام ۱۵ درجه، کلید چپ/راست گام ۱ درجه">↻</button>';
    output+='<span class="ge03-pivot" data-ge03-pivot style="'+pos(view.pivot)+'" aria-hidden="true"></span></div>';
    return output;
  }
  function geStartTransform(c,control,event){
    if(event.isPrimary===false)return false;
    const surface=control.closest('[data-v13-canvas-host] [data-v13-surface]'),doc=documentFor(c);
    if(!surface||!doc.width||!doc.height)return false;
    const view=geTransformSelection(c,doc),mode=control.dataset.ge03Mode,corner=geCorners[control.dataset.ge03Corner];
    if(!view||mode==='rotate'&&!view.canRotate||mode==='group-resize'&&(!view.group||!corner))return false;
    const rect=surface.getBoundingClientRect(),scaleX=rect.width/doc.width,scaleY=rect.height/doc.height;
    if(!(scaleX>0&&scaleY>0))return false;
    const x=(event.clientX-rect.left)/scaleX,y=(event.clientY-rect.top)/scaleY;
    const angle=Math.atan2(y-view.pivot[1],x-view.pivot[0])*180/Math.PI;
    const elements=new Map(Array.from(surface.querySelectorAll('[data-v13-object-token]')).map(node=>[node.dataset.v13ObjectToken,node]));
    // Parent wrappers with nested instances can repeat tokens in descendants;
    // only update the top-level page element that owns the selected identity.
    for(const node of surface.children)if(node.dataset.v13ObjectToken)elements.set(node.dataset.v13ObjectToken,node);
    const d={mode,corner,context:copy(c),owner:state,projectId:state.activeWorkspaceId,portfolioId:state.activePortfolioId,epoch:E.epoch,pointerId:event.pointerId,surface,
      before:objectSnapshot(c),view,originals:view.list.map(copy),startX:event.clientX,startY:event.clientY,
      scaleX,scaleY,docWidth:doc.width,docHeight:doc.height,startDocX:x,startDocY:y,elements,angle,rotationDelta:0,pending:null,moved:false};
    if(!geCapture(d))return false;
    E.lastCanvasClick=null;event.preventDefault();return true;
  }
  function geCapture(d){
    try{d.surface.setPointerCapture(d.pointerId);}catch{return false;}
    d.captureLost=e=>{if(E.drag===d&&e.pointerId===d.pointerId)geEnd(d,e,true);};
    d.surface.addEventListener('lostpointercapture',d.captureLost);
    E.drag=d;return true;
  }
  function geRelease(d){
    if(!d)return;
    if(E.drag===d)E.drag=null;
    if(d.raf!=null){cancelAnimationFrame(d.raf);d.raf=null;}d.paint=null;
    if(d.captureLost)d.surface.removeEventListener('lostpointercapture',d.captureLost);
    try{if(d.surface.hasPointerCapture(d.pointerId))d.surface.releasePointerCapture(d.pointerId);}catch{}
  }
  function geEnd(d,event,cancelled){
    if(d.mode==='marquee')return finishMarquee(event,d,cancelled);
    if(d.mode==='object-drag')return finishObjectDrag(d,event,cancelled);
    if(!cancelled&&event)v289ReadPage(d.context,()=>geMoveTransform(event,d));
    if(E.drag===d)return geFinishTransform(d,cancelled);
  }
  function geViewport(d,doc){
    const rect=d.surface.getBoundingClientRect();
    const w=d.docWidth??d.width,h=d.docHeight??d.height;
    return doc.width===w&&doc.height===h&&Math.abs(rect.width/w-d.scaleX)<=.0005&&
      Math.abs(rect.height/h-d.scaleY)<=.0005?rect:null;
  }
  function geDragCurrent(d){
    return d.owner===state&&d.projectId===state.activeWorkspaceId&&d.portfolioId===state.activePortfolioId&&
      d.epoch===E.epoch&&E.current&&key(E.current)===key(d.context)&&d.surface.isConnected;
  }
  function geValidTransforms(c,doc,changes){
    if(changes.some(([,g])=>!g))return false;
    const blocks=new Map(changes.filter(([o])=>o.type==='block').map(([o,g])=>[o.id,{...o,...g}]));
    return changes.every(([o,g])=>{
      const next={...o,...g};
      // Keep both actual ink and the resolved raw frame stable after re-render.
      return ge13PaperValid(doc,next)&&ge13SizeValid(o,next)&&
        !(o.blockId&&ge13Protected(c,o)&&['x','y','w','h','rotation'].some(k=>next[k]!==o[k]))&&
        v98BoundsValid(c,doc,next,o.blockId?blocks.get(o.blockId):null);
    });
  }
  function gePaintFrame(d,paint){
    d.paint=paint;
    if(d.raf!=null)return;
    d.raf=requestAnimationFrame(()=>{
      d.raf=null;const current=d.paint;d.paint=null;
      if(E.drag===d&&geDragCurrent(d)&&current)current();
    });
  }
  function gePreview(d,changes){
    const shown=changes.map(([o,g])=>({...o,...g}));
    for(const o of shown){
      const node=d.elements.get(objectToken(o));
      if(!node)continue;
      const frame=geObjectFrame(o);
      Object.assign(node.style,{left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px'});
      if(d.mode==='group-resize'&&o.type==='custom'){
        const {def}=vGeCommonScene(o);
        if(def?.width>0&&def.height>0&&node.firstElementChild)
          node.firstElementChild.style.transform='scale('+(o.w/def.width)+','+(o.h/def.height)+')';
      }
      if(o.type!=='block'){
        node.style.transformOrigin=(frame.px*100)+'% '+(frame.py*100)+'%';
        node.style.transform='rotate('+frame.angle+'deg) scale('+frame.mx+','+frame.my+')';
      }
    }
    const tools=d.surface.querySelector('[data-ge03-tools]'),box=tools?.querySelector('[data-ge03-group-box]');
    const bounds=geSelection.bounds(shown);
    if(!tools||!bounds)return;
    const position=(node,[x,y])=>{if(node)Object.assign(node.style,{left:x+'px',top:y+'px'});};
    if(box){position(box,[bounds.x,bounds.y]);Object.assign(box.style,{width:bounds.w+'px',height:bounds.h+'px'});}
    position(tools.querySelector('[data-ge03-mode="rotate"]'),geOverlayPoint({...d.view,list:shown,bounds}));
    const pivot=d.mode==='rotate'?d.view.pivot:[bounds.x+bounds.w/2,bounds.y+bounds.h/2];
    position(tools.querySelector('[data-ge03-pivot]'),pivot);
  }
  function geMoveTransform(event,d){
    if(!geDragCurrent(d)||locked(d.context))return geFinishTransform(d,true);
    if(!d.moved&&Math.hypot(event.clientX-d.startX,event.clientY-d.startY)<2)return;
    d.moved=true;
    const c=d.context,doc=documentFor(c),rect=geViewport(d,doc);
    if(!rect){
      geFinishTransform(d,true);return;
    }
    const getScale=(q,anchor)=>d.originals.map(o=>[o,geSelection.scale(o,anchor,q)]);
    d.ge04Bypass=!!event.altKey;d.ge04Layout=null;d.ge04Hits=[];
    let changes;
    if(d.mode==='rotate'){
      const [px,py]=d.view.pivot,x=(event.clientX-rect.left)/d.scaleX-px,y=(event.clientY-rect.top)/d.scaleY-py;
      if(Math.hypot(x*d.scaleX,y*d.scaleY)<4)return;
      const angle=Math.atan2(y,x)*180/Math.PI;
      d.rotationDelta+=geSelection.angleDelta(d.angle,angle)??0;d.angle=angle;
      const delta=event.shiftKey?Math.round(d.rotationDelta/15)*15:d.rotationDelta;
      changes=d.originals.map(o=>[o,geSelection.rotate(o,d.view.pivot,delta)]);
      if(!geValidTransforms(c,doc,changes))return;
    }else{
      const f=d.view.bounds,[u,v]=d.corner,handle=[f.x+u*f.w,f.y+v*f.h];
      const anchor=event.ctrlKey||event.metaKey?d.view.pivot:[f.x+(1-u)*f.w,f.y+(1-v)*f.h];
      const vx=(handle[0]-anchor[0])*d.scaleX,vy=(handle[1]-anchor[1])*d.scaleY;
      if(vx*vx+vy*vy<1e-8)return;
      const dx=event.clientX-rect.left-d.startDocX*d.scaleX,dy=event.clientY-rect.top-d.startDocY*d.scaleY;
      const target=1+(vx*dx+vy*dy)/(vx*vx+vy*vy);
      const min=Math.max(...d.originals.map(o=>Math.max(1/o.w,1/o.h)));
      let q=Math.max(min,target);changes=getScale(q,anchor);
      if(!geValidTransforms(c,doc,changes)){
        if(!geValidTransforms(c,doc,getScale(1,anchor)))return;
        // Monotonic along scale: keep the nearest valid point to the cursor.
        let valid=1,invalid=q;
        for(let i=0;i<22;i++){
          const next=(valid+invalid)/2;
          if(geValidTransforms(c,doc,getScale(next,anchor)))valid=next;else invalid=next;
        }
        q=valid;changes=getScale(q,anchor);
      }
      changes=ge04GroupSnap(d,doc,q,anchor,handle,getScale)||changes;
    }
    d.pending=changes;gePaintFrame(d,()=>{gePreview(d,changes);ge04Overlay(d,changes);});event.preventDefault();
  }
  function ge04GroupSnap(d,doc,q,anchor,handle,children){
    const layout=ge04Layout(d,doc,d.originals);d.ge04Layout=layout;d.ge04Hits=[];
    if(!layout)return null;
    const vector=[handle[0]-anchor[0],handle[1]-anchor[1]];
    const current=vector.map((n,k)=>anchor[k]+n*q);
    let best=null;
    for(let k=0;k<2;k++){
      if(Math.abs(vector[k])<1e-8)continue;
      for(const {value,kind} of ge04Candidates(layout,k,[{value:current[k]}])){
        const grid=kind==='grid',next=(value-anchor[k])/vector[k];
        const distance=Math.abs(next-q)*Math.hypot(vector[0]*layout.screen[0],vector[1]*layout.screen[1]);
        if(distance>(grid?4:8)||next<=0)continue;
        const changes=children(next,anchor);
        if(!geValidTransforms(d.context,doc,changes))continue;
        if(!best||+grid<+best.grid||grid===best.grid&&distance<best.distance)best={changes,kind,axis:k,value,distance,grid};
      }
    }
    if(best)d.ge04Hits.push({axis:best.axis,value:best.value,kind:best.kind});
    return best?.changes||null;
  }
  function geFinishTransform(d,cancelled){
    const current=geDragCurrent(d),c=d.context;
    geRelease(d);
    if(!current)return;
    const changes=d.pending,doc=documentFor(c);
    const live=new Map(doc.objects.map(o=>[objectToken(o),o]));
    if(cancelled||!changes||locked(c)||!geViewport(d,doc)||
       changes.some(([o])=>{const now=live.get(objectToken(o));return !now||!ownObject(c,now)||objectLocked(c,now)||JSON.stringify(now)!==JSON.stringify(o);})||
       !geValidTransforms(c,doc,changes)||
       v91ContentSnapshot(objectSnapshot(c))!==v91ContentSnapshot(d.before)){
      render();return;
    }
    if(!changes.every(([o,g])=>writeObjectValues(c,o,g))){restoreObjects(c,d.before);render();return;}
    d.before.__v96Title=d.mode==='rotate'?'چرخش انتخاب':'تغییر اندازهٔ گروه';
    const saved=commit(c,d.before,true);
    if(saved&&d.mode==='group-resize'&&c.type==='page'&&!catalogContext(c))
      changes.filter(([o,g])=>o.type==='text'&&(g.w!==o.w||g.h!==o.h)).forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
  }
  function geKeyRotate(event){
    const control=event.target.closest?.('[data-ge03-mode]'),c=E.current;
    if(!control||!c||E.drag||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const doc=documentFor(c),view=geTransformSelection(c,doc);
    if(!view)return;
    const mode=control.dataset.ge03Mode,corner=control.dataset.ge03Corner,sign=event.key==='ArrowRight'?1:-1;
    let changes,selector,title;
    if(mode==='rotate'&&view.canRotate){
      changes=view.list.map(o=>[o,geSelection.rotate(o,view.pivot,sign*(event.shiftKey?15:1))]);
      selector='[data-ge03-mode="rotate"]';title='چرخش انتخاب';
    }else if(mode==='group-resize'&&view.group&&Object.hasOwn(geCorners,corner)){
      const f=view.bounds,[u,v]=geCorners[corner],anchor=[f.x+(1-u)*f.w,f.y+(1-v)*f.h];
      changes=view.list.map(o=>[o,geSelection.scale(o,anchor,1+sign*(event.shiftKey ? .05 : .01))]);
      selector='[data-ge03-corner="'+corner+'"]';title='تغییر اندازهٔ گروه';
    }else return;
    event.preventDefault();event.stopPropagation();
    if(!geValidTransforms(c,doc,changes))return;
    const owner=state,project=state.activeWorkspaceId,portfolio=state.activePortfolioId,epoch=E.epoch,context=key(c),selection=selectedTokens(c).slice().sort().join('|');
    const before=objectSnapshot(c);before.__v96Title=title;
    if(!changes.every(([o,g])=>writeObjectValues(c,o,g))){restoreObjects(c,before);return;}
    const saved=commit(c,before,true);
    if(saved&&mode==='group-resize'&&c.type==='page'&&!catalogContext(c))
      changes.filter(([o])=>o.type==='text').forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
    // The React host may reattach the canvas after the legacy render.
    // Retry only for the same project, page and selection; never redirect
    // focus if the user moved to a different control or context.
    const stillCurrent=()=>state===owner&&state.activeWorkspaceId===project&&state.activePortfolioId===portfolio&&E.epoch===epoch&&
      E.current&&key(E.current)===context&&selectedTokens(E.current).slice().sort().join('|')===selection;
    if(V.ui?.restoreEditorKeyboardFocus)V.ui.restoreEditorKeyboardFocus('[data-ge03-tools] '+selector,stillCurrent);
    else if(stillCurrent())document.querySelector('[data-v13-canvas-host] '+selector)?.focus({preventScroll:true});
  }
