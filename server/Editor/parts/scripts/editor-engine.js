
/* Shared editor for independent pages and reusable templates. */
(function () {
  'use strict';
  const V = window.V13 = window.V13 || {};
  const E = {current:null, pageMode:'list', dataTarget:null, selected:new Map(), multi:new Map(), anchors:new Map(), activeLayers:new Map(), selectedLayers:new Map(), layerDrag:null, collapsedBlocks:new Set(), collapsedGroups:new Set(), histories:new Map(), drag:null, epoch:0, propertyEdit:null, imageRequest:null, inline:null, lastCanvasClick:null};
  const copy = value => JSON.parse(JSON.stringify(value));
  const html = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fonts = ['Tahoma','Arial','Segoe UI','Vazirmatn','IRANSans','IRANSansX','Yekan Bakh','Vazir','Shabnam','Sahel','Samim','Tanha','Estedad','B Nazanin','B Mitra','B Titr','B Yekan','IranNastaliq','Noto Sans Arabic','Noto Naskh Arabic','Amiri','Calibri','Times New Roman','Verdana','Source Sans Pro','Source Sans Pro Semibold'];
  let catalogDraft=null;
  const catalogContext=c=>c?.portfolioId==='@template';
  const catalogChanged=()=>!!catalogDraft&&JSON.stringify(catalogDraft.page)!==catalogDraft.original;
  const key = c => JSON.stringify([state.activeWorkspaceId,c.type,c.type==='page'?(c.portfolioId||state.activePortfolioId):null,c.id]);
  const label = type => ({template:'قالب صفحه', component:'کامپوننت', page:'صفحه'}[type] || type);
  const selectedId = c => E.selected.get(key(c)) || null;
  const objectToken=o=>JSON.stringify([String(o.origin||''),String(o.ownerId||''),String(o.id||'')]);
  const ownToken=(c,o)=>objectToken({origin:c.type,ownerId:c.id,id:o.id});
  const ownObject=(c,o)=>!!o&&o.origin===c.type&&o.ownerId===c.id;
  const localObjectOrder=(c,doc)=>doc.objects.filter(o=>ownObject(c,o)).map(objectToken);
  const layerToken=layer=>V.pageScene.layerKey(layer);
  const groupToken=o=>o.groupKey||(o.groupId?JSON.stringify([o.groupOrigin||o.origin,o.groupOwnerId||o.ownerId,o.groupId]):'');
  // Region Block membership is local; inherited geometry remains read-only.
  // A13 follow-up: ownership graph is local to the exact page.
  function ge13Graph(list){
    const byId=new Map(),children=new Map();
    let unique=true;
    for(const o of list){
      if(byId.has(o.id))unique=false;
      byId.set(o.id,o);
      if(o.blockId){if(!children.has(o.blockId))children.set(o.blockId,[]);children.get(o.blockId).push(o);}
    }
    return {byId,children,unique};
  }
  function ge13Ancestors(o,list,graph=ge13Graph(list)){
    const seen=new Set([o.id]),parents=[];
    if(!graph.unique)return null;
    for(let id=o.blockId;id;){
      const p=graph.byId.get(id);
      if(!p||p.type!=='block'||seen.has(id))return null;
      seen.add(id);parents.push(p);id=p.blockId;
    }
    return parents;
  }
  function ge13Subtree(block,list,graph=ge13Graph(list)){
    if(!block||!graph.unique)return null;
    const result=[],seen=new Set([block.id]),queue=[block.id];
    for(let i=0;i<queue.length;i++)for(const child of graph.children.get(queue[i])||[]){
      if(seen.has(child.id))return null;
      seen.add(child.id);result.push(child);
      if(child.type==='block')queue.push(child.id);
    }
    return result;
  }
  // Resolved documents are snapshots. Do not cache mutable raw or virtual lists.
  const ge13DocGraphs=new WeakMap();
  function ge13DocGraph(c,doc){
    let graph=ge13DocGraphs.get(doc);
    if(!graph){graph=ge13Graph(doc.objects.filter(x=>ownObject(c,x)));ge13DocGraphs.set(doc,graph);}
    return graph;
  }
  function ge13Protected(c,o){
    const page=record(c),scope=geOwner(c);
    return o.type==='text'&&(o.flowFullText!=null||o.flowContinuationId!=null||o.flowId!=null||
      (scope?.pages||[]).some(p=>p.flowGenerated?.sourcePageId===page?.id&&p.flowGenerated.sourceObjectId===o.id));
  }
  function blockChildren(c,block){
    if(!block||block.type!=='block'||!ownObject(c,block))return [];
    return documentFor(c).objects.filter(o=>ownObject(c,o)&&o.blockId===block.id);
  }
  function expandBlocks(c,tokens){
    const doc=documentFor(c),local=doc.objects.filter(o=>ownObject(c,o)),selected=new Set(tokens),queue=local.filter(o=>selected.has(objectToken(o)));
    const {children}=ge13DocGraph(c,doc);
    const loose=local.filter(item=>item.type!=='block'&&!item.blockId);
    for(let i=0;i<queue.length;i++){
      const region=queue[i];if(region.type!=='block')continue;
      const direct=children.get(region.id)||[];
      const include=item=>{
        const token=objectToken(item);if(item.id===region.id||selected.has(token))return;
        selected.add(token);queue.push(item);
      };
      direct.forEach(include);
      // Only an un-nested legacy Region may include unbound objects by geometry.
      if(!region.blockId&&!direct.some(item=>item.type==='block')){
        for(const item of loose){
          if(!selected.has(objectToken(item))&&v98BoundsValid(c,doc,{...item,blockId:region.id},region))include(item);
        }
      }
    }
    return doc.objects.filter(o=>selected.has(objectToken(o))).map(objectToken);
  }
  function ge13RegionGeometry(c,doc,root,next,scale){
    const graph=ge13DocGraph(c,doc),children=ge13Subtree(root,[],graph);
    const lockedIn=o=>{const parents=ge13Ancestors(o,[],graph);return o.locked||!parents||parents.some(p=>p.locked);};
    if(!children||lockedIn(root)||groupToken(root)||children.some(o=>lockedIn(o)||groupToken(o)||ge13Protected(c,o)))return null;
    const sx=scale?next.w/root.w:1,sy=scale?next.h/root.h:1;
    const changes=[[root,next],...children.map(o=>[o,{
      x:next.x+(o.x-root.x)*sx,y:next.y+(o.y-root.y)*sy,w:o.w*sx,h:o.h*sy
    }])];
    const proposed=new Map(changes.map(([o,g])=>[o.id,{...o,...g}]));
    for(const [o,g] of changes){
      const p=o.blockId?(proposed.get(o.blockId)||graph.byId.get(o.blockId)):null;
      const l=o.geLayoutLimits||{};
      if(g.w<(l.minW??1)||g.h<(l.minH??1)||g.w>(l.maxW??100000)||g.h>(l.maxH??100000)||
        o.aspectRatioLocked&&Math.abs(g.w/o.w-g.h/o.h)>1e-5||
        !v98BoundsValid(c,doc,{...o,...g},p))return null;
    }
    return changes;
  }
  function v89ChildGeometry(before,after,child,scale){
    const sx=scale?after.w/Math.max(1,before.w):1,sy=scale?after.h/Math.max(1,before.h):1;
    return {x:Math.round(after.x+(child.x-before.x)*sx),y:Math.round(after.y+(child.y-before.y)*sy),
      w:Math.max(1,Math.round(child.w*sx)),h:Math.max(1,Math.round(child.h*sy))};
  }
  function selectedTokens(c){const values=E.multi.get(key(c));return values?Array.from(values):selectedId(c)?[selectedId(c)]:[];}
  function selectedObjects(c){const tokens=new Set(selectedTokens(c));return documentFor(c).objects.filter(o=>tokens.has(objectToken(o)));}
  function dataTarget(c){
    const target=E.dataTarget;
    return c&&target?.epoch===E.epoch&&target.pageKey===key(c)?target:null;
  }
  function clearSelection(c){if(dataTarget(c))E.dataTarget=null;E.selected.delete(key(c));E.multi.delete(key(c));E.selectedLayers.delete(key(c));E.imageRequest=null;E.propertyEdit=null;}
  function setSelection(c,tokens,primary){
    if(dataTarget(c))E.dataTarget=null;
    const doc=documentFor(c),available=new Set(doc.objects.map(objectToken));
    const valid=Array.from(new Set(tokens)).filter(token=>available.has(token));
    const previous=JSON.stringify(selectedTokens(c));E.selectedLayers.delete(key(c));
    if(valid.length){E.multi.set(key(c),new Set(valid));E.selected.set(key(c),valid.includes(primary)?primary:valid[valid.length-1]);const object=doc.objects.find(o=>objectToken(o)===selectedId(c));if(object?.layerKey)E.activeLayers.set(key(c),object.layerKey);}
    else{E.multi.delete(key(c));E.selected.delete(key(c));}
    if(previous!==JSON.stringify(valid)||valid.length!==1)E.imageRequest=null;E.propertyEdit=null;
  }
  function expandGroups(c,tokens){
    const doc=documentFor(c),chosen=new Set(tokens),groups=new Set(doc.objects.filter(o=>chosen.has(objectToken(o))).map(groupToken).filter(Boolean));
    return doc.objects.filter(o=>chosen.has(objectToken(o))||(groupToken(o)&&groups.has(groupToken(o)))).map(objectToken);
  }
  function selectTarget(c,token,event,fromLayer){
    const doc=documentFor(c),target=doc.objects.find(o=>objectToken(o)===token);if(!target)return false;
    const modifier=event&&(event.ctrlKey||event.metaKey),shift=!!event?.shiftKey;
    let next=fromLayer?[token]:expandGroups(c,[token]);
    if(shift){
      const anchor=E.anchors.get(key(c)),order=doc.objects.map(objectToken),a=order.indexOf(anchor),b=order.indexOf(token);
      const range=fromLayer&&a>=0?order.slice(Math.min(a,b),Math.max(a,b)+1):[token];
      next=Array.from(new Set(selectedTokens(c).concat(fromLayer?range:expandGroups(c,range))));
    }else if(modifier){
      const current=new Set(selectedTokens(c)),remove=next.every(item=>current.has(item));next.forEach(item=>remove?current.delete(item):current.add(item));next=Array.from(current);
    }
    setSelection(c,next,token);if(!shift)E.anchors.set(key(c),token);return true;
  }
  function effectiveLayers(c){return documentFor(c).layers||[];}
  function resolveLayer(c,token){return effectiveLayers(c).find(layer=>layerToken(layer)===token)||null;}
  function activeLayer(c){
    const layers=effectiveLayers(c).filter(layer=>ownLayer(c,layer)),saved=E.activeLayers.get(key(c));
    return layers.find(layer=>layerToken(layer)===saved)||layers.find(layer=>layer.id==='default')||layers[layers.length-1]||null;
  }
  function selectedLayer(c){const token=E.selectedLayers.get(key(c));return token?resolveLayer(c,token):null;}
  function ownLayer(c,layer){return layer.origin===c.type&&layer.ownerId===c.id;}
  function layerValues(layer){return {layerId:layer.id,layerOrigin:layer.origin,layerOwnerId:layer.ownerId};}
  function writableOwnLayer(c,layer){
    const r=record(c,true);if(!Array.isArray(r.layers))r.layers=[];
    let entry=r.layers.find(item=>item.id===layer.id);if(!entry){entry={id:layer.id,name:layer.name,visible:layer.visible!==false};r.layers.push(entry);}return entry;
  }
  function selectionBlocked(c,list){return locked(c)||!list.length||list.some(o=>objectLocked(c,o));}
  function selectionActions(c){
    const list=selectedObjects(c),off=selectionBlocked(c,list),allLocked=list.length&&list.every(o=>o.locked);
    const disabled=off?'disabled':'',lockDisabled=locked(c)||!list.length?'disabled':'';
    return '<div class="toolbar" data-v18-object-actions><button type="button" class="btn" data-v13-action="toggle-lock" '+lockDisabled+'>'+(allLocked?'بازکردن قفل انتخاب':'قفل انتخاب')+'</button><button type="button" class="btn" data-v13-action="duplicate" '+(!v97CanDuplicate(c)?'disabled':'')+'>تکثیر</button><button type="button" class="btn" data-v13-action="raise" '+disabled+'>یک پله جلو</button><button type="button" class="btn" data-v13-action="lower" '+disabled+'>یک پله عقب</button><button type="button" class="btn danger" data-v13-action="delete-object" '+disabled+'>حذف انتخاب</button></div>';
  }
  // TASK-015: Group membership changes do not unlock objects or change Region Block parentage.
  function groupingMembers(c,list){
    const expanded=new Set(expandGroups(c,list.map(objectToken)));
    return documentFor(c).objects.filter(o=>expanded.has(objectToken(o)));
  }
  function ungroupingMembers(c,list){
    const groups=new Set(list.map(groupToken).filter(Boolean));
    return documentFor(c).objects.filter(o=>groups.has(groupToken(o)));
  }
  function canGroup(c,list){
    const members=groupingMembers(c,list);
    return !locked(c)&&members.length>=2&&members.every(o=>
      ownObject(c,o)&&o.type!=='block'&&!o.blockId&&o.layerKey===members[0].layerKey);
  }
  function canUngroup(c,list){
    const members=ungroupingMembers(c,list);
    return !locked(c)&&members.length>0&&members.every(o=>ownObject(c,o)&&o.type!=='block'&&!o.blockId);
  }
  function selectionTools(c){
    const list=selectedObjects(c);
    const off=selectionBlocked(c,list)||list.some(o=>!ownObject(c,o));
    return '<button type="button" class="btn" data-v13-action="group" title="گروه فقط برای عناصر محلی هم‌لایه، خارج از Region Block؛ عضو قفل‌شده مجاز است" '+(!canGroup(c,list)?'disabled':'')+'>گروه‌بندی</button><button type="button" class="btn" data-v13-action="ungroup" '+(!canUngroup(c,list)?'disabled':'')+'>بازکردن گروه</button>'+ 
      '<button type="button" class="btn" data-v13-action="front" '+(off?'disabled':'')+' title="Bring to Front — انتقال به بالاترین ترتیب">Bring to Front</button>'+ 
      '<button type="button" class="btn" data-v13-action="back" '+(off?'disabled':'')+' title="Send to Back — انتقال به پایین‌ترین ترتیب">Send to Back</button>';
  }


  /* TASK-017 / V97: Smart Duplicate uses document-space offsets, and copies
     linked Group members and Region Block descendants as one undoable change. */
  const v97DuplicateOptions=new Map();
  function v97Offset(c){
    const id=key(c);
    if(!v97DuplicateOptions.has(id))v97DuplicateOptions.set(id,{x:'5',y:'5'});
    return v97DuplicateOptions.get(id);
  }
  function v97DuplicateMenu(c){
    const p=v97Offset(c);
    return '<details class="v96-align-menu no-print" data-v97-copy-menu><summary>تکثیر هوشمند</summary>'+
      '<div class="v96-align-popup" role="group" aria-label="بردار تکثیر">'+
      '<label>جابه‌جایی افقی (mm؛ مقدار منفی به چپ)<input type="number" min="-500" max="500" step="0.1" data-v97-copy-x value="'+html(p.x)+'"></label>'+
      '<label>جابه‌جایی عمودی (mm؛ مقدار منفی به بالا)<input type="number" min="-500" max="500" step="0.1" data-v97-copy-y value="'+html(p.y)+'"></label>'+
      '<p class="muted">عنصر یا گروه را انتخاب کنید؛ «تکثیر» یا Ctrl+D را بزنید. کپی انتخاب می‌شود و Ctrl+D بعدی همان بردار را تکرار می‌کند. مقدار صفر هم مجاز است.</p>'+
      '</div></details>';
  }
  function v97Members(c){
    if(!c||locked(c)||E.drag)return null;
    const doc=documentFor(c),tokens=selectedTokens(c);
    if(!tokens.length)return null;
    const expanded=new Set(expandBlocks(c,expandGroups(c,tokens)));
    const list=doc.objects.filter(o=>expanded.has(objectToken(o)));
    return list.length&&list.every(o=>ownObject(c,o)&&!objectLocked(c,o))?{doc,list}:null;
  }
  function v97CanDuplicate(c){return !!v97Members(c);}
  function v97Duplicate(c){
    const data=v97Members(c);if(!data)return false;
    const {doc,list}=data,p=v97Offset(c);
    if(list.some(o=>ge13Protected(c,o)))return alert('پیش از تکثیر، جریان متن را مستقل کنید.');
    const x=Number(p.x),y=Number(p.y);
    if(p.x.trim()===''||p.y.trim()===''||!Number.isFinite(x)||!Number.isFinite(y)||
      Math.abs(x)>500||Math.abs(y)>500){
      alert('فاصلهٔ افقی و عمودی باید بین ۵۰۰- و ۵۰۰ میلی‌متر باشد.');return false;
    }
    if(!Number.isFinite(doc.widthMm)||!Number.isFinite(doc.heightMm)||doc.widthMm<=0||doc.heightMm<=0)return false;
    const round=n=>Math.round(n*100)/100,dx=round(x*doc.width/doc.widthMm),dy=round(y*doc.height/doc.heightMm);
    const blocks=new Map(list.filter(o=>o.type==='block').map(o=>[o.id,uid()]));
    // Preflight all bounds, including a child copied without its parent Block.
    for(const o of list){
      const nx=round(o.x+dx),ny=round(o.y+dy);
      if(nx<-.01||ny<-.01||nx+o.w>doc.width+.01||ny+o.h>doc.height+.01){
        alert('تکثیر متوقف شد: کپی از مرز صفحه خارج می‌شود.');return false;
      }
      if(o.blockId&&!blocks.has(o.blockId)){
        const parent=doc.objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===o.blockId);
        if(!parent||nx<parent.x-.01||ny<parent.y-.01||
          nx+o.w>parent.x+parent.w+.01||ny+o.h>parent.y+parent.h+.01){
          alert('کپی عضو باید داخل Region Block موجود باقی بماند.');return false;
        }
      }
    }
    const before=objectSnapshot(c);before.__v96Title='تکثیر هوشمند '+list.length+' عنصر';before.__ge06Explicit=true;
    const groupIds=new Map(),clones=[];
    list.forEach(o=>{
      const clone=copy(o);
      ['origin','ownerId','layerKey','layerVisible','renderVisible','groupKey','templateSourceId'].forEach(k=>delete clone[k]);
      clone.id=blocks.get(o.id)||uid();clone.x=round(o.x+dx);clone.y=round(o.y+dy);
      clone.name=o.type==='image'?nextImageName(c):o.type==='block'?nextBlockName(c):(String(o.name||'عنصر')+' — کپی');
      if(clone.blockId&&blocks.has(clone.blockId))clone.blockId=blocks.get(clone.blockId);
      const layer=doc.layers.find(item=>layerToken(item)===o.layerKey);
      if(layer)Object.assign(clone,layerValues(layer));
      const group=groupToken(o);
      if(group){
        if(!groupIds.has(group))groupIds.set(group,'group-'+uid());
        clone.groupId=groupIds.get(group);clone.groupOrigin=c.type;clone.groupOwnerId=c.id;
      }else{delete clone.groupId;delete clone.groupOrigin;delete clone.groupOwnerId;}
      objects(c,true).push(clone);clones.push(ownToken(c,clone));
    });
    record(c,true).objectOrder=localObjectOrder(c,doc).concat(clones);
    setSelection(c,clones,clones[clones.length-1]);const saved=commit(c,before,true);return saved;
  }
  document.addEventListener('input',event=>{
    if(!E.current)return;
    if(event.target.matches('[data-v97-copy-x]'))v97Offset(E.current).x=event.target.value;
    if(event.target.matches('[data-v97-copy-y]'))v97Offset(E.current).y=event.target.value;
  });
  document.addEventListener('change',event=>{
    if(!E.current)return;
    if(event.target.matches('[data-v97-copy-x]'))v97Offset(E.current).x=event.target.value;
    if(event.target.matches('[data-v97-copy-y]'))v97Offset(E.current).y=event.target.value;
  });
  document.addEventListener('keydown',event=>{
    if(!E.current||!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||
      String(event.key).toLowerCase()!=='d'||!document.querySelector('[data-v13-editor]'))return;
    const target=event.target;
    if(target.closest?.('input,textarea,select,[contenteditable="true"]')||target.isContentEditable)return;
    event.preventDefault();finishInline(true,false);v97Duplicate(E.current);
  });

  /* TASK-016 / V96: document-space Align & Distribute; all affected objects
     are changed by one editor history operation. Options are session-only. */
  const v96AlignState=new Map();
  function v96Prefs(c){
    const k=key(c);
    if(!v96AlignState.has(k))v96AlignState.set(k,{reference:'selection',gapMm:''});
    return v96AlignState.get(k);
  }
  function v96Box(o){
    const m=V.graphicsCore.affine.matrix(o,o.w,o.h);
    // Match the renderer's centred line stroke, even when thicker than its frame.
    const h=o.type==='line'?V.graphicsCore.affine.clamp(o.strokeWidth,1,50,o.h):o.h;
    const xy=V.graphicsCore.affine.quad(m,o.w,h,0,(o.h-h)/2);
    return {left:Math.min(...xy.map(p=>p[0])),right:Math.max(...xy.map(p=>p[0])),
      top:Math.min(...xy.map(p=>p[1])),bottom:Math.max(...xy.map(p=>p[1]))};
  }
  function v96Selection(c){
    if(!c||locked(c)||E.drag)return null;
    const document=documentFor(c),tokens=selectedTokens(c);
    if(!tokens.length)return null;
    // Preserve selection while closing over real Groups and selected Regions.
    // An implicit Region member and its Group must not be split by distribution.
    const parent=new Map(),byToken=new Map(),grouped=new Map(),ordered=document.objects||[];
    for(const o of ordered){
      const token=objectToken(o),g=groupToken(o);
      byToken.set(token,o);
      if(g){if(!grouped.has(g))grouped.set(g,[]);grouped.get(g).push(o);}
    }
    const queue=[],add=o=>{const token=objectToken(o);if(!parent.has(token)){parent.set(token,token);queue.push(o);}return token;};
    const root=id=>{let r=id;while(parent.get(r)!==r)r=parent.get(r);
      while(id!==r){const next=parent.get(id);parent.set(id,r);id=next;}return r;};
    const link=(a,b)=>{a=root(a);b=root(add(b));if(a!==b)parent.set(b,a);};
    for(const token of tokens){const o=byToken.get(token);if(o)add(o);}
    const visitedGroups=new Set();
    for(let i=0;i<queue.length;i++){
      const o=queue[i],id=objectToken(o),g=groupToken(o);
      if(!ownObject(c,o)||objectLocked(c,o))return null;
      if(g&&!visitedGroups.has(g)){visitedGroups.add(g);for(const peer of grouped.get(g))link(id,peer);}
      if(o.type==='block')for(const item of ordered){
        if(!ownObject(c,item)||item.id===o.id)continue;
        const legacy=!o.blockId&&!ordered.some(x=>x.type==='block'&&x.blockId===o.id)&&item.type!=='block'&&!item.blockId;
        if(item.blockId===o.id||legacy&&v98BoundsValid(c,document,{...item,blockId:o.id},o))link(id,item);
      }
    }
    const unitsById=new Map();
    ordered.forEach((o,index)=>{
      const token=objectToken(o);if(!parent.has(token))return;
      const id=root(token),box=v96Box(o);
      if(!unitsById.has(id))unitsById.set(id,{id,index,members:[],left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity});
      const u=unitsById.get(id);
      u.members.push(o);
      u.left=Math.min(u.left,box.left);u.top=Math.min(u.top,box.top);
      u.right=Math.max(u.right,box.right);u.bottom=Math.max(u.bottom,box.bottom);
    });
    const units=[...unitsById.values()];
    if(!units.length||units.some(u=>![u.left,u.top,u.right,u.bottom].every(Number.isFinite)))return null;
    units.forEach(u=>{u.width=u.right-u.left;u.height=u.bottom-u.top;});
    const primary=selectedId(c);
    const keyUnit=units.find(u=>u.members.some(o=>objectToken(o)===primary))||units[0];
    return {document,units,keyUnit};
  }
  function v96CanRun(c,operation,selection=v96Selection(c)){
    if(!selection)return false;
    const prefs=v96Prefs(c),count=selection.units.length;
    if(operation==='distributeX'||operation==='distributeY')
      return count>=3||(count>=2&&prefs.gapMm.trim()!=='');
    return prefs.reference==='page'?count>=1:count>=2;
  }
  function v96Tools(c){
    const p=v96Prefs(c),list=v96Selection(c),count=list?.units.length||0;
    const refs=[['selection','محدودهٔ عناصر انتخاب‌شده'],['key','آخرین عنصر انتخاب‌شده'],['page','تمام صفحهٔ طراحی']];
    const actions=[['left','چپ'],['centerX','وسط افقی'],['right','راست'],['top','بالا'],['middleY','وسط عمودی'],['bottom','پایین'],['distributeX','فاصله مساوی افقی'],['distributeY','فاصله مساوی عمودی']];
    const buttons=actions.map(([op,label])=>
      '<button type="button" class="btn" data-v96-align-run="'+op+'" '+(v96CanRun(c,op,list)?'':'disabled')+'>'+label+'</button>').join('');
    const hint=!list?'عناصر قفل‌شده یا ارثی جابه‌جا نمی‌شوند؛ عناصر قابل‌ویرایش انتخاب کنید.':
      count<2?'برای ترازبندی نسبت به صفحه یک عنصر، و برای سایر عملیات چند عنصر انتخاب کنید.':
      'تعداد واحدهای انتخاب‌شده: '+count+' — گروه و Region Block هرکدام یک واحد هستند.';
    return '<details class="v96-align-menu no-print" data-v96-align-menu><summary title="تراز و توزیع عناصر انتخاب‌شده">چینش و فاصله‌گذاری</summary>'+
      '<div class="v96-align-popup" role="group" aria-label="تراز و فاصله‌گذاری عناصر">'+
      '<p class="v208-align-help">تراز: چپ، راست یا وسطِ عناصر انتخاب‌شده را یکسان می‌کند. فاصله‌گذاری: فاصلهٔ چند عنصر را برابر می‌کند.</p>'+ 
      '<label>مبنای چینش <select data-v96-align-reference>'+refs.map(([value,label])=>
        '<option value="'+value+'" '+(p.reference===value?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+
      '<label>فاصلهٔ دلخواه (mm؛ خالی = توزیع خودکار) <input type="number" min="0" max="500" step="0.1" data-v96-align-gap value="'+html(p.gapMm)+'" placeholder="خودکار"></label>'+
      '<p class="muted" data-v96-align-hint>'+html(hint)+'</p>'+
      '<div class="v96-align-buttons">'+buttons+'</div>'+
      '<p class="muted">مرجع کلیدی، عنصر آخر انتخاب‌شده را ثابت نگه می‌دارد. توزیع خودکار در محدودهٔ انتخاب، دو عنصر انتهایی را ثابت نگه می‌دارد؛ در حالت صفحه، حاشیه‌های دو طرف نیز برابر می‌شوند.</p>'+
      '</div></details>';
  }
  function v96SyncControls(c){
    const menu=document.querySelector('[data-v96-align-menu]');
    if(!menu||!c)return;
    const selection=v96Selection(c),count=selection?.units.length||0;
    menu.querySelectorAll('[data-v96-align-run]').forEach(b=>b.disabled=!v96CanRun(c,b.dataset.v96AlignRun,selection));
    const hint=menu.querySelector('[data-v96-align-hint]');
    if(hint)hint.textContent=!selection?'فقط عناصر محلی و بدون قفل قابل حرکت‌اند.':count+' واحد انتخاب‌شده؛ گروه/Region Block یک واحد محسوب می‌شود.';
  }
  function v96Apply(c,operation){
    const data=v96Selection(c),p=c&&v96Prefs(c);
    if(!data||!v96CanRun(c,operation,data))return false;
    const {document,units,keyUnit}=data;
    const positions=new Map(units.map(u=>[u.id,{x:u.left,y:u.top}]));
    const bounds={left:Math.min(...units.map(u=>u.left)),right:Math.max(...units.map(u=>u.right)),
      top:Math.min(...units.map(u=>u.top)),bottom:Math.max(...units.map(u=>u.bottom))};
    bounds.width=bounds.right-bounds.left;bounds.height=bounds.bottom-bounds.top;
    if(operation==='distributeX'||operation==='distributeY'){
      const isX=operation==='distributeX',start=isX?'left':'top',end=isX?'right':'bottom',
        extent=isX?'width':'height',coord=isX?'x':'y',pageExtent=isX?document.width:document.height,
        physicalExtent=isX?document.widthMm:document.heightMm;
      const sorted=units.slice().sort((a,b)=>a[start]-b[start]||a[end]-b[end]||a.index-b.index);
      const total=sorted.reduce((sum,u)=>sum+u[extent],0),n=sorted.length;
      const rawGap=p.gapMm.trim(),numericGap=rawGap!==''?Number(rawGap):null;
      if(numericGap!==null&&(!Number.isFinite(numericGap)||numericGap<0||numericGap>500)){
        alert('فاصلهٔ میلی‌متری باید عددی بین صفر و ۵۰۰ باشد.');return false;
      }
      if(!(pageExtent>0)||!Number.isFinite(pageExtent)||(numericGap!==null&&(!Number.isFinite(physicalExtent)||physicalExtent<=0)))return false;
      // For selection, pin the actual first-leading and last-trailing edges.
      // Never produce a negative "equal gap" by placing frames on top of peers.
      const span=sorted[n-1][end]-sorted[0][start];
      const gap=numericGap===null?
        (p.reference==='page'?(pageExtent-total)/(n+1):(span-total)/(n-1)):
        numericGap*pageExtent/physicalExtent;
      if(!Number.isFinite(gap)||gap< -1e-7){
        alert('فضای کافی برای فاصله‌گذاری در محدودهٔ انتخاب‌شده وجود ندارد.');return false;
      }
      const spacing=Math.max(0,gap);
      if(p.reference==='key'){
        const fixed=sorted.indexOf(keyUnit);
        positions.get(keyUnit.id)[coord]=keyUnit[start];
        for(let i=fixed-1;i>=0;i--)
          positions.get(sorted[i].id)[coord]=positions.get(sorted[i+1].id)[coord]-spacing-sorted[i][extent];
        for(let i=fixed+1;i<n;i++)
          positions.get(sorted[i].id)[coord]=positions.get(sorted[i-1].id)[coord]+sorted[i-1][extent]+spacing;
      }else{
        let cursor=p.reference==='page'?
          (numericGap===null?spacing:(pageExtent-(total+spacing*(n-1)))/2):sorted[0][start];
        sorted.forEach(u=>{positions.get(u.id)[coord]=cursor;cursor+=u[extent]+spacing;});
      }
    }else{
      const reference=p.reference==='page'?{left:0,top:0,width:document.width,height:document.height}:
        p.reference==='key'?keyUnit:bounds;
      units.forEach(u=>{
        if(p.reference==='key'&&u===keyUnit)return;
        const to=positions.get(u.id);
        switch(operation){
          case 'left':to.x=reference.left;break;
          case 'centerX':to.x=reference.left+(reference.width-u.width)/2;break;
          case 'right':to.x=reference.left+reference.width-u.width;break;
          case 'top':to.y=reference.top;break;
          case 'middleY':to.y=reference.top+(reference.height-u.height)/2;break;
          case 'bottom':to.y=reference.top+reference.height-u.height;break;
          default:return;
        }
      });
    }
    // Validate the whole transaction before changing anything. In particular, a
    // child may not be aligned outside its Region Block, and a locked peer blocks
    // all members of its Group/Region Block rather than only its own geometry.
    const proposed=new Map();
    units.forEach(u=>{
      const to=positions.get(u.id),dx=to.x-u.left,dy=to.y-u.top;
      if(Math.abs(dx)<1e-7&&Math.abs(dy)<1e-7)return;
      u.members.forEach(o=>proposed.set(objectToken(o),{object:o,x:o.x+dx,y:o.y+dy}));
    });
    if(!proposed.size)return false;
    const outside=(box,rect)=>box.left<rect.left-.01||box.top<rect.top-.01||
      box.right>rect.right+.01||box.bottom>rect.bottom+.01;
    const pageRect={left:0,top:0,right:document.width,bottom:document.height};
    for(const value of proposed.values()){
      const o=value.object,x=value.x,y=value.y,next={...o,x,y},box=v96Box(next);
      // Also retain a valid raw border box: page resolution clamps raw x/y,
      // which would otherwise silently undo the equal transformed spacing.
      if(outside(box,pageRect)||x<-.01||y<-.01||x+o.w>document.width+.01||y+o.h>document.height+.01){
        alert('چینش انجام نشد: یکی از عناصر از محدودهٔ صفحه خارج می‌شود.');return false;
      }
      if(o.blockId){
        const block=document.objects.find(b=>b.type==='block'&&b.id===o.blockId&&ownObject(c,b));
        const parent=block&&(proposed.get(objectToken(block))||block);
        if(!parent||outside(box,{left:parent.x,top:parent.y,right:parent.x+block.w,bottom:parent.y+block.h})){
          alert('چینش انجام نشد: محتوای Region Block نمی‌تواند از کادر آن خارج شود.');return false;
        }
      }
    }
    const before=objectSnapshot(c);
    before.__v96Title=(operation==='distributeX'||operation==='distributeY'?'فاصله‌گذاری':'تراز')+' '+proposed.size+' عنصر';
    for(const value of proposed.values())if(!writeObjectValues(c,value.object,{x:value.x,y:value.y})){
      restoreObjects(c,before);return false;
    }
    return commit(c,before,false);
  }

  document.addEventListener('input',event=>{
    if(!event.target.matches('[data-v96-align-gap]')||!E.current)return;
    v96Prefs(E.current).gapMm=event.target.value;
    v96SyncControls(E.current);
  });
  document.addEventListener('change',event=>{
    if(!E.current)return;
    const el=event.target;
    if(el.matches('[data-v96-align-reference]')){
      if(!['key','selection','page'].includes(el.value))return;
      v96Prefs(E.current).reference=el.value;v96SyncControls(E.current);
    }else if(el.matches('[data-v96-align-gap]')){
      v96Prefs(E.current).gapMm=el.value;v96SyncControls(E.current);
    }
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-v96-align-run]');
    if(!button||button.disabled||!E.current)return;
    event.preventDefault();
    finishInline(true,false);
    v96Apply(E.current,button.dataset.v96AlignRun);
  });

  function syncSelectionTools(c){
    const list=selectedObjects(c);
    document.querySelectorAll('[data-v13-action="group"]').forEach(button=>button.disabled=!canGroup(c,list));
    document.querySelectorAll('[data-v13-action="ungroup"]').forEach(button=>button.disabled=!canUngroup(c,list));
    const disabled=selectionBlocked(c,list)||list.some(o=>!ownObject(c,o));
    document.querySelectorAll('[data-v13-action="front"],[data-v13-action="back"]').forEach(button=>button.disabled=disabled);
  }
  function layerDestinationField(c){
    const list=selectedObjects(c);if(!list.length)return '';
    if(list.some(o=>!ownObject(c,o)))return '';
    const keys=new Set(list.map(o=>o.layerKey)),value=keys.size===1?Array.from(keys)[0]:'';
    const local=effectiveLayers(c).filter(layer=>ownLayer(c,layer));
    return '<div class="v20-object-layer-control"><label>انتقال انتخاب به لایه<select data-v20-layer-destination '+(selectionBlocked(c,list)?'disabled':'')+'>'+(!value?'<option value="" selected disabled>چند لایه</option>':'')+local.map(layer=>'<option value="'+html(layerToken(layer))+'" '+(value===layerToken(layer)?'selected':'')+'>'+html(layer.name)+(layer.visible===false?' (پنهان)':'')+'</option>').join('')+'</select></label></div>';
  }
  // Offer a field only when the entire selection supports editing it.
  function commonPropertyFields(c,list){
    const fields=[],doc=documentFor(c),allTypes=(...types)=>list.every(o=>types.includes(o.type));
    const allText=allTypes('text'),textual=allTypes('text','pageNumber');
    const styleOf=o=>o.type==='text'?v93FindStyle(o.styleId):null;
    const linked=list.some(o=>styleOf(o));
    const yesNo=[['true','بله'],['false','خیر']];
    let tab='general';
    const add=(key,title,type,value,options={})=>fields.push({key,title,type,value,tab,...options});
    const number=(k,title,min,max,fallback=0)=>add(k,title,'number',o=>o[k]??fallback,{min,max});
    const pick=(k,title,choices,fallback)=>add(k,title,'select',o=>o[k]??fallback,{choices});
    const flag=(k,title)=>add(k,title,'boolean',o=>o[k]===true,{choices:yesNo});
    add('name','نام عنصر','text',o=>o.name||'');
    number('x','چپ (px)',0,doc.width);number('y','بالا (px)',0,doc.height);
    number('w','عرض (px)',1,doc.width);number('h','ارتفاع (px)',1,doc.height);
    flag('aspectRatioLocked','قفل تناسب');
    if(list.every(o=>o.type!=='block')){
      number('rotation','چرخش (درجه)',-360,360);flag('flipH','قرینهٔ افقی');flag('flipV','قرینهٔ عمودی');
      pick('transformPivot','مبدأ چرخش',[['center','مرکز'],['top-left','بالا چپ'],['top-center','بالا وسط'],['top-right','بالا راست'],['middle-left','میانه چپ'],['middle-right','میانه راست'],['bottom-left','پایین چپ'],['bottom-center','پایین وسط'],['bottom-right','پایین راست']],'center');
    }
    tab='specific';
    if(allText){
      add('styleId','استایل مرکزی','select',o=>o.styleId||'',{choices:[['','بدون استایل'],...v93Styles().map(s=>[s.id,s.name])]});
      const families=[...new Set([...list.map(o=>styleOf(o)?.fontFamily||o.fontFamily).filter(Boolean),...window.NspSystemFonts.families(),...fonts])];
      add('fontFamily','فونت','select',o=>styleOf(o)?.fontFamily||o.fontFamily||'',{disabled:linked,choices:[['','از صفحه ('+doc.style.font+')'],...families.map(f=>[f,f])]});
      add('fontWeight','ضخامت متن','select',o=>styleOf(o)?.fontWeight||o.fontWeight||'normal',{disabled:linked,choices:[['normal','معمولی'],['bold','ضخیم']]});
      pick('fontStyle','سبک متن',[['normal','معمولی'],['italic','مورب']],'normal');
      add('colorSource','منبع رنگ متن','select',o=>o.colorSource==='template'?'template':'custom',{disabled:linked,choices:[['template','رنگ متن صفحه'],['custom','رنگ همین متن']]});
      pick('direction','جهت نوشتار',[['rtl','راست به چپ'],['ltr','چپ به راست']],'rtl');
      pick('verticalAlign','چینش عمودی',[['top','بالا'],['middle','میانه'],['bottom','پایین']],'top');
      if(list.every(o=>!o.sourceTextLayout)&&!V.nsp?.definitionEditor?.isDraft?.()){
        for(const [key,title,min,max] of [['wordSpacing','فاصلهٔ واژه',-2,30],['latinTracking','فاصلهٔ حروف لاتین',-2,12],['baselineStep','گام خط پایه',0,100]])
          add(key,title,'number',o=>o.geTypography?.[key]??0,{min,max});
      }
    }
    if(textual){
      add('fontSize','اندازهٔ فونت (px)','number',o=>styleOf(o)?.fontSize||o.fontSize||(o.type==='text'?20:18),{min:6,max:200,disabled:linked});
      add('color','رنگ متن','color',o=>styleOf(o)?.color||(o.colorSource==='template'?doc.style.textColor:o.color)||'#152638',{disabled:linked});
      const align=[['right','راست'],['center','وسط'],['left','چپ']];
      if(allText)align.push(['justify','تراز دوطرفه']);
      add('textAlign','چینش افقی','select',o=>o.textAlign||(o.type==='text'?'right':'center'),{choices:align});
    }
    if(allTypes('text','image','shape','circle','vectorPath')){
      add('background','رنگ پس‌زمینه','color',o=>o.background||(o.type==='vectorPath'?'#f7931e':['shape','circle'].includes(o.type)?'#e4f3f3':'transparent'));
      if(allTypes('text','image'))add('transparentBackground','پس‌زمینهٔ شفاف','boolean',o=>!o.background||o.background==='transparent',{choices:yesNo});
    }
    if(allTypes('image','shape','circle')){
      add('opacity','شفافیت (%)','number',o=>Math.round((o.opacity??1)*100),{min:0,max:100});
      number('shadowX','سایهٔ افقی (px)',-100,100);number('shadowY','سایهٔ عمودی (px)',-100,100);
      number('shadowBlur','محو سایه (px)',0,100);number('shadowStrength','قدرت سایه (%)',0,100);
      number('borderWidth','ضخامت حاشیه (px)',0,30);
      add('borderColor','رنگ حاشیه','color',o=>o.borderColor||'#152638');
      if(list.every(o=>o.type!=='circle'))number('cornerRadius','گردی گوشه‌ها (px)',0,200);
    }
    if(allTypes('line','vectorPath')){
      add('strokeColor','رنگ خط','color',o=>o.strokeColor||(o.type==='line'&&o.background!=='transparent'&&o.background)||'#000000');
      add('strokeWidth','ضخامت خط (px)','number',o=>o.strokeWidth??(o.type==='line'?Math.min(50,o.h)||1:0),{min:allTypes('vectorPath') ? 0.01 : 1,max:50});
    }
    if(allTypes('line'))pick('strokeStyle','نوع خط',[['solid','پیوسته'],['dashed','خط‌چین'],['dotted','نقطه‌چین']],'solid');
    if(allTypes('image')&&list.every(o=>!o.nspBinding&&!V.media.isTiled(o)))
      pick('objectFit','نمایش تصویر',[['contain','نمایش کامل'],['cover','پرکردن کادر'],['fill','کشیده'],['none','مقیاس اصلی']],'contain');
    if(allTypes('pageNumber'))flag('showOnFirstPage','نمایش در صفحهٔ اول');
    if(allTypes('block'))pick('blockResizeMode','تغییر اندازهٔ بلوک',[['frame','فقط کادر'],['proportional','کادر و اعضا به‌تناسب']],'frame');
    if(allTypes('vectorPath')){flag('pathFill','سطح رنگی');flag('pathStroke','خط دور');}
    if(allTypes('vectorPath','image')&&list.every(o=>o.vectorClips?.length))
      add('vectorClipEnabled','حفظ برش برداری','boolean',o=>o.vectorClipEnabled!==false,{choices:yesNo});
    return fields;
  }
  function geometryPropertyPairs(input){
    const pair=(title,axes)=>'<div class="object-property-pair" role="group" aria-label="'+title+' (px)"><span>'+title+'</span><div>'+
      axes.map(([key,axis,name])=>'<label><span aria-hidden="true">'+axis+'</span>'+input(key,name)+'</label>').join('')+'</div></div>';
    return pair('مکان',[['x','X','چپ'],['y','Y','بالا']])+pair('اندازه',[['w','W','عرض'],['h','H','ارتفاع']]);
  }
  function multiPropertyPanel(c){
    const list=selectedObjects(c),fields=commonPropertyFields(c,list);
    const blocked=selectionBlocked(c,list)||list.some(o=>!ownObject(c,o));
    const mixedLabel='مقادیر متفاوت',hasSpecific=fields.some(f=>f.tab==='specific');
    const row=field=>{
      const {key,title,type}=field,first=field.value(list[0]);
      const mixed=list.some(o=>field.value(o)!==first),disabled=blocked||field.disabled;
      const attr=' id="multi-prop-'+key+'" data-v13-multi-property="'+key+'" '+(disabled?'disabled':'');
      const label='<label for="multi-prop-'+key+'">'+title+'</label>';
      if(field.choices){
        const options=field.choices.map(([v,text])=>'<option value="'+html(v)+'" '+(!mixed&&String(first)===v?'selected':'')+'>'+html(text)+'</option>').join('');
        return label+'<select'+attr+(key==='fontFamily'?' data-page-font="'+html(documentFor(c).style.font||'Tahoma')+'"':'')+'>'+
          (mixed?'<option selected disabled value="__mixed__">'+mixedLabel+'</option>':'')+options+'</select>'+
          (key==='fontFamily'?window.NspFontPicker.button(disabled):'');
      }
      if(type==='color'){
        const description=mixed?mixedLabel:first==='transparent'?'شفاف':'';
        return label+'<div class="multi-property-color">'+(description?'<small>'+description+'</small>':'')+
          '<input type="color"'+attr+' value="'+html(mixed||first==='transparent'?'#ffffff':first)+'"></div>';
      }
      return label+'<input type="'+type+'"'+attr+' value="'+html(mixed?'':first)+'"'+(mixed?' placeholder="'+mixedLabel+'"':'')+
        (type==='number'?' min="'+field.min+'" max="'+field.max+'" step="any"':'')+'>';
    };
    const geometry=geometryPropertyPairs((key,name)=>{
      const field=fields.find(f=>f.key===key),value=field.value(list[0]),mixed=list.some(o=>field.value(o)!==value);
      return '<input type="number" dir="ltr" data-v13-multi-property="'+key+'" aria-label="'+name+' (px)" min="'+field.min+'" max="'+field.max+
        '" step="any" value="'+(mixed?'':html(value))+'" '+(mixed?'placeholder="'+mixedLabel+'" ':'')+(blocked?'disabled':'')+'>';
    });
    const rows=tab=>fields.filter(f=>f.tab===tab&&!['y','w','h'].includes(f.key)).map(f=>f.key==='x'?geometry:row(f)).join('');
    return '<div class="object-inspector">'+(hasSpecific?objectPropertyTabs()+propertyTabPanel('general'):'<section class="object-property-grid">')+
      rows('general')+'</section>'+(hasSpecific?propertyTabPanel('specific')+rows('specific')+'</section>':'')+selectionActions(c)+'</div>';
  }
  const geOwner=c=>c?.type==='page'&&!catalogContext(c)?(state.portfolios||[]).find(p=>p.id===(c.portfolioId||state.activePortfolioId))||null:null;
  function allPages() { return (state.portfolios || []).flatMap(p => p.pages || []).concat(state.pages || []); }
  function record(c, writable) {
    if (!c) return null;
    if(catalogContext(c))return catalogDraft?.page.id===c.id?catalogDraft.page:null;
    if (c.type === 'page') return (state.portfolios || []).find(p => p.id === (c.portfolioId || state.activePortfolioId))?.pages.find(p => p.id === c.id) || null;
    return null;
  }
  function locked(c) { const r=record(c); return !r || (c.type==='page' && (r.locked || r.contentLocked)); }
  function objects(c, writable) {
    const r=record(c,writable); if(!r)return [];
    const field=c.type==='page'?'visualObjects':'objects';
    if(!Array.isArray(r[field])) { if(!writable)return []; r[field]=[]; }
    return r[field];
  }
  function setObjects(c,value) { const r=record(c,true); if(r)r[c.type==='page'?'visualObjects':'objects']=copy(value); }
  function resolvedObject(c,token) { return documentFor(c).objects.find(o=>objectToken(o)===token)||null; }
  function currentObject(c) { return c&&selectedId(c)?resolvedObject(c,selectedId(c)):null; }
  function objectLocked(c,o) {
    if(!o)return false;
    const doc=documentFor(c),parents=ge13Ancestors(o,[],ge13DocGraph(c,doc));
    return !!o.locked||!parents||parents.some(p=>p.locked);
  }
  const v274PageMetaFields=['title','designGuides','guidesVisible','pageNumberVisibility'];
  function objectSnapshot(c) {
    const r=record(c)||{},pageMeta={};
    for(const field of v274PageMetaFields)if(Object.prototype.hasOwnProperty.call(r,field)&&r[field]!==undefined)pageMeta[field]=copy(r[field]);
    return {objects:copy(objects(c)),styles:V.pageScene?V.pageScene.getStyles(r):null,pageMeta,layers:copy(r.layers||null),layerOrder:copy(r.layerOrder||[]),objectOrder:copy(r.objectOrder||[]),selection:selectedTokens(c),primary:selectedId(c),activeLayer:E.activeLayers.get(key(c))||null,selectedLayer:E.selectedLayers.get(key(c))||null,anchor:E.anchors.get(key(c))||null};
  }
  function restoreObjects(c,snapshot) {
    setObjects(c,Array.isArray(snapshot)?snapshot:snapshot.objects||[]);
    const r=record(c,true);
    if(Object.prototype.hasOwnProperty.call(snapshot,'layers')){
      if(snapshot.layers)r.layers=copy(snapshot.layers);else delete r.layers;
      ['layerOrder','objectOrder'].forEach(field=>{const value=snapshot[field];if(value&&Object.keys(value).length)r[field]=copy(value);else delete r[field];});
    }
    if(snapshot.styles&&V.pageScene){
      if(Object.keys(snapshot.styles).length)r.pageStyleOverrides=copy(snapshot.styles);
      else delete r.pageStyleOverrides;
    }
    if(snapshot.pageMeta){
      for(const field of v274PageMetaFields){
        if(Object.prototype.hasOwnProperty.call(snapshot.pageMeta,field))r[field]=copy(snapshot.pageMeta[field]);
        else delete r[field];
      }
    }
    if(Array.isArray(snapshot.selection)){
      setSelection(c,snapshot.selection,snapshot.primary);
      [['activeLayers','activeLayer'],['selectedLayers','selectedLayer'],['anchors','anchor']].forEach(([map,field])=>{if(snapshot[field])E[map].set(key(c),snapshot[field]);else E[map].delete(key(c));});
    }
  }
  function writeObjectValues(c,o,values) {
    if(ownObject(c,o)){
      const target=objects(c,true).find(item=>item.id===o.id);if(!target)return false;
      Object.assign(target,values);return true;
    }
    return false;
  }
  function chooseObjectImage(c) {
    const o=currentObject(c);
    if(selectedTokens(c).length!==1||!o||o.type!=='image'||locked(c)||objectLocked(c,o)||!ownObject(c,o))return;
    if(!o.nspBinding)V.media.openPicker({replaceOnly:true});
  }
  function imageRequestTarget(request) {
    if(!request||E.imageRequest!==request||request.epoch!==E.epoch||!E.current||key(request.context)!==key(E.current)||selectedId(E.current)!==request.objectId||selectedTokens(E.current).length!==1||locked(request.context))return null;
    const o=resolvedObject(request.context,request.objectId);
    return o&&o.type==='image'&&!objectLocked(request.context,o)&&ownObject(request.context,o)?o:null;
  }
  function history(c) { if(!E.histories.has(key(c)))E.histories.set(key(c),{past:[],future:[]}); return E.histories.get(key(c)); }
  // TASK-012: in-memory, page-local timeline. Each snapshot owns the label for its transition.
  // No history metadata is inserted into a page, template, SQLite payload or exported document.
  function v91ContentSnapshot(s) {
    return JSON.stringify([s.objects,s.styles,s.pageMeta,s.layers,s.layerOrder,s.objectOrder]);
  }
  // GE-010: share immutable history DTO payloads only; live state stays detached.
  const ge20ExpectedHistory=new WeakMap();
  function ge20Remember(entry,after){
    ge20ExpectedHistory.set(entry,ge11HistoryEntry(after,entry,entry.__v91Transition));
  }
  function ge20Matches(entry,snapshot){
    const expected=ge20ExpectedHistory.get(entry);
    return !!expected&&v91ContentSnapshot(expected)===v91ContentSnapshot(snapshot);
  }
  function ge20CanCoalesce(c,before){
    const h=history(c),entry=h.past[h.past.length-1];
    return !!entry&&!entry.gePageTransition&&ge20Matches(entry,before);
  }
  function ge20Coalesce(c,before){
    const h=history(c),entry=h.past[h.past.length-1];
    if(c.type==='page'&&(V.saveBlocked||V.saveError||!v122SaveByScope(c))){
      restoreObjects(c,before);E.propertyEdit=null;refresh(c);return false;
    }
    h.future=[];ge20Remember(entry,objectSnapshot(c));refresh(c);return true;
  }
  function ge11FreezeHistoryValue(data) {
    if(!data||typeof data!=='object'||Object.isFrozen(data))return data;
    for(const value of Object.values(data))ge11FreezeHistoryValue(value);
    return Object.freeze(data);
  }
  function ge11EqualHistoryValue(a,b) {
    return a===b||(a!=null&&b!=null&&typeof a==='object'&&typeof b==='object'&&JSON.stringify(a)===JSON.stringify(b));
  }
  function ge11HistoryEntry(s,near,transition) {
    const previous=near?.objects||[],byId=new Map();
    for(const item of previous)if(item?.id!=null)byId.set(item.id,byId.has(item.id)?null:item);
    const next=s.objects.map((item,i)=>{
      const prev=previous[i]?.id===item?.id?previous[i]:null;
      const candidate=prev||(item?.id!=null?byId.get(item.id):null);
      return candidate&&ge11EqualHistoryValue(item,candidate)?candidate:ge11FreezeHistoryValue(item);
    });
    const objects=near&&next.length===previous.length&&next.every((item,i)=>item===previous[i])
      ?previous:Object.freeze(next);
    const result={objects,__v91Transition:transition};
    for(const field of ['styles','pageMeta','layers','layerOrder','objectOrder','selection','primary','activeLayer','selectedLayer','anchor']){
      const value=s[field],existing=near?.[field];
      result[field]=near&&ge11EqualHistoryValue(value,existing)?existing:
        ge11FreezeHistoryValue(value);
    }
    return Object.freeze(result);
  }
  function v91HistoryTitle(before,after) {
    const a=before.objects||[],b=after.objects||[],oldIds=new Set(a.map(o=>o.id)),newIds=new Set(b.map(o=>o.id));
    const added=b.filter(o=>!oldIds.has(o.id)),removed=a.filter(o=>!newIds.has(o.id));
    if(added.length)return 'افزودن '+(added.length===1?(added[0].name||'عنصر'):added.length+' عنصر');
    if(removed.length)return 'حذف '+(removed.length===1?(removed[0].name||'عنصر'):removed.length+' عنصر');
    if(JSON.stringify(before.layers)!==JSON.stringify(after.layers)||JSON.stringify(before.layerOrder)!==JSON.stringify(after.layerOrder))return 'تغییر لایه‌ها';
    if(JSON.stringify(before.objectOrder)!==JSON.stringify(after.objectOrder))return 'تغییر ترتیب عناصر';
    if(before.styles?.orientation!==after.styles?.orientation)return 'تغییر جهت صفحه (Portrait / Landscape)';
    if(before.styles?.paperSize!==after.styles?.paperSize)return 'تغییر اندازه کاغذ';
    if(before.styles?.background!==after.styles?.background)return 'تغییر پس‌زمینه صفحه';
    if(JSON.stringify(before.styles)!==JSON.stringify(after.styles))return 'تغییر تنظیمات صفحه';
    if(before.pageMeta?.title!==after.pageMeta?.title)return 'تغییر عنوان صفحه';
    if(JSON.stringify(before.pageMeta)!==JSON.stringify(after.pageMeta))return 'تغییر خطوط راهنمای صفحه';
    const previous=new Map(a.map(o=>[o.id,o]));
    const changed=b.filter(o=>JSON.stringify(previous.get(o.id))!==JSON.stringify(o));
    if(changed.length>1)return 'ویرایش گروهی '+changed.length+' عنصر';
    if(changed.length===1)return 'ویرایش '+(changed[0].name||'عنصر');
    return 'ویرایش ویژگی‌ها یا ارث‌بری';
  }
  function historyPanel(c) {
    const h=history(c),current=h.past.length,labels=h.past.map((s,i)=>s.__v91Transition||'تغییر '+(i+1))
      .concat(h.future.slice().reverse().map((s,i)=>s.__v91Transition||'تغییر آینده '+(i+1)));
    const items=['آغاز تاریخچه'].concat(labels);
    return '<p class="v91-history-info">تاریخچهٔ همین '+html(label(c.type))+' فقط تا پایان جلسهٔ جاری نگهداری می‌شود. ۱۰۰ تغییر اخیر؛ Zoom و Pan ثبت نمی‌شوند.</p>'+
      '<p class="v91-history-count">'+current+' مرحله انجام‌شده · '+h.future.length+' مرحله قابل انجام دوباره</p>'+
      '<ol class="v91-history-list">'+items.map((name,index)=>'<li><button type="button" class="v91-history-step'+(index===current?' is-current':'')+(index>current?' is-future':'')+
      '" data-v91-history-step="'+index+'" '+(locked(c)||index===current?'disabled':'')+' aria-current="'+(index===current?'step':'false')+
      '"><span class="v91-history-index">'+index+'</span><span>'+html(name)+'</span></button></li>').join('')+'</ol>';
  }
  // V289: scope a single resolved page to a synchronous read-only UI pass.
  // Never retain a resolved scene across edits, events or asynchronous work.
  let v289Resolved=null;
  function documentFor(c) {
    if(v289Resolved&&v289Resolved.key===key(c))return v289Resolved.doc;
    return V.resolvePage(record(c),{nspScope:geOwner(c)});
  }
  function v289ReadPage(c,work){
    const previous=v289Resolved,contextKey=key(c);
    if(previous&&previous.key===contextKey)return work();
    v289Resolved={key:contextKey,doc:V.resolvePage(record(c),{nspScope:geOwner(c)})};
    try{return work();}finally{v289Resolved=previous;}
  }

  /* TASK-009: guide geometry belongs exclusively to the owning page. */
  function v83Guides(c) {
    if(!c||c.type!=='page')return [];
    const r=record(c);
    return Array.isArray(r?.designGuides)?r.designGuides.filter(g=>g&&typeof g.id==='string'&&['x','y'].includes(g.axis)&&Number.isFinite(Number(g.mm))):[];
  }
  function v83GuideBounds(c){
    const doc=documentFor(c),size=V.pageSize(doc.style||{});
    return {w:doc.width,h:doc.height,mmX:size.widthMm,mmY:size.heightMm};
  }
  function v83Px(c,g){
    const bounds=v83GuideBounds(c);
    return Number(g.mm)*(g.axis==='x'?bounds.w/bounds.mmX:bounds.h/bounds.mmY);
  }
  function v83GuideLayer(c) {
    if(!c||c.type!=='page'||record(c)?.guidesVisible===false)return '';
    return '<div class="v83-guides no-print">'+v83Guides(c).map(g=>{
      const px=v83Px(c,g);
      return '<button class="v83-guide v83-guide-'+g.axis+'" type="button" data-v83-guide="'+html(g.id)+'" title="'+
        (g.axis==='x'?'راهنمای عمودی':'راهنمای افقی')+' — '+Number(g.mm).toFixed(1)+' mm" '+
        'style="'+(g.axis==='x'?'left:'+px+'px;':'top:'+px+'px;')+'"></button>';
    }).join('')+'</div>';
  }
  function v83GuideToolbar(c){
    if(c?.type!=='page')return '';
    const disabled=locked(c)?'disabled':'';
    return '<span class="v83-guide-toolbar no-print">'+
      '<button type="button" class="btn" data-v83-add="x" '+disabled+'>+ راهنمای عمودی</button>'+
      '<button type="button" class="btn" data-v83-add="y" '+disabled+'>+ راهنمای افقی</button>'+
      '<button type="button" class="btn" data-v83-toggle aria-pressed="'+(record(c)?.guidesVisible===false?'false':'true')+'" title="نمایش/پنهان‌سازی خطوط راهنما روی بوم" '+disabled+'>'+(record(c)?.guidesVisible===false?'نمایش راهنماها':'پنهان‌کردن راهنماها')+' ('+v83Guides(c).length+')</button></span>';
  }
  function v83GuidePanel(c){
    if(c?.type!=='page'||dataTarget(c))return '';
    const disabled=locked(c)?'disabled':'',bounds=v83GuideBounds(c);
    return '<details class="v83-guide-panel no-print"><summary>راهنماهای این صفحه ('+v83Guides(c).length+')</summary>'+
      ge04Panel(c)+'<p class="muted">موقعیت میلی‌متری و قابل جابه‌جایی؛ این خطوط چاپ نمی‌شوند و مستقل از قالب صفحه هستند.</p>'+
      v83Guides(c).map(g=>'<div class="v83-guide-row"><span>'+(g.axis==='x'?'عمودی':'افقی')+'</span>'+
        '<input type="number" min="0" max="'+(g.axis==='x'?bounds.mmX:bounds.mmY)+'" step="0.1" value="'+Number(g.mm).toFixed(1)+'" '+
        'data-v83-guide-mm="'+html(g.id)+'" aria-label="موقعیت میلی‌متری" '+disabled+'><span>mm</span>'+
        '<button type="button" class="btn danger" data-v83-remove-guide="'+html(g.id)+'" '+disabled+'>حذف</button></div>').join('')+
      '</details>';
  }
  function v83MutateGuide(c,action,id,value){
    if(c?.type!=='page'||locked(c))return false;
    const r=record(c,true),before=objectSnapshot(c),guides=copy(v83Guides(c)),bounds=v83GuideBounds(c);
    if(action==='toggle'){
      r.guidesVisible=(r.guidesVisible===false);
      return commit(c,before,true);
    }
    if(action==='add'){
      if(!['x','y'].includes(id))return false;
      const limit=id==='x'?bounds.mmX:bounds.mmY;
      const input=document.querySelector('[data-v219-mm="'+id+'"]');
      const raw=input?.value;
      const suggested=Math.min(limit,15+guides.filter(g=>g.axis===id).length*10);
      const mm=raw==null||raw===''?suggested:Number(raw);
      if(!Number.isFinite(mm)||mm<0||mm>limit)return false;
      guides.push({id:uid(),axis:id,mm:Math.round(mm*10)/10});
    }else if(action==='remove'){
      const i=guides.findIndex(g=>g.id===id);if(i<0)return false;guides.splice(i,1);
    }else if(action==='set'){
      const g=guides.find(g=>g.id===id);
      const n=Number(value);if(!g||!Number.isFinite(n))return false;
      const limit=g.axis==='x'?bounds.mmX:bounds.mmY;
      g.mm=Math.round(Math.min(limit,Math.max(0,n))*10)/10;
    }else return false;
    r.designGuides=guides;
    return commit(c,before,true);
  }
  let v83DraggingGuide=null;
  document.addEventListener('pointerdown',event=>{
    const control=event.target.closest('[data-v83-guide]');
    if(!control||!E.current||E.current.type!=='page'||locked(E.current)||event.button!==0)return;
    const surface=control.closest('[data-v13-surface]')||control.closest('.v13-document')?.querySelector('[data-v13-surface]');
    if(!surface)return;
    const guide=v83Guides(E.current).find(g=>g.id===control.dataset.v83Guide);
    if(!guide)return;
    event.preventDefault();event.stopPropagation();
    v83DraggingGuide={context:key(E.current),pageId:E.current.id,guideId:guide.id,axis:guide.axis,pointerId:event.pointerId,surface,element:control,original:guide.mm,mm:guide.mm};
    control.setPointerCapture(event.pointerId);
  },true);
  document.addEventListener('pointermove',event=>{
    const drag=v83DraggingGuide;if(!drag||drag.pointerId!==event.pointerId)return;
    if(!E.current||key(E.current)!==drag.context){v83DraggingGuide=null;return;}
    const rect=drag.surface.getBoundingClientRect(),bounds=v83GuideBounds(E.current);
    const px=drag.axis==='x'?(event.clientX-rect.left)*(bounds.w/rect.width):(event.clientY-rect.top)*(bounds.h/rect.height);
    const maxPx=drag.axis==='x'?bounds.w:bounds.h, maxMm=drag.axis==='x'?bounds.mmX:bounds.mmY;
    drag.mm=Math.round(Math.max(0,Math.min(maxPx,px))*maxMm/maxPx*10)/10;
    const shown=drag.mm*maxPx/maxMm;
    drag.surface.closest('.v13-document')?.querySelectorAll('[data-v83-guide]').forEach(node=>{
      if(node.dataset.v83Guide!==drag.guideId)return;
      if(drag.axis==='x')node.style.left=shown+'px';else node.style.top=shown+'px';
    });
    event.preventDefault();event.stopPropagation();
  },true);
  function v83EndGuideDrag(event){
    const drag=v83DraggingGuide;if(!drag||drag.pointerId!==event.pointerId)return;
    v83DraggingGuide=null;
    if(drag.element.hasPointerCapture(event.pointerId))drag.element.releasePointerCapture(event.pointerId);
    if(E.current&&key(E.current)===drag.context&&event.type==='pointerup'&&drag.mm!==drag.original)
      v83MutateGuide(E.current,'set',drag.guideId,drag.mm);
    else if(E.current&&key(E.current)===drag.context&&event.type!=='pointerup')render();
    event.preventDefault();event.stopPropagation();
  }
  document.addEventListener('pointerup',v83EndGuideDrag,true);
  document.addEventListener('pointercancel',v83EndGuideDrag,true);
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-v83-add],[data-v83-toggle],[data-v83-remove-guide]');
    if(!b||E.current?.type!=='page')return;
    event.preventDefault();event.stopPropagation();
    if(b.dataset.v83Add)v83MutateGuide(E.current,'add',b.dataset.v83Add);
    else if(b.hasAttribute('data-v83-toggle'))v83MutateGuide(E.current,'toggle');
    else v83MutateGuide(E.current,'remove',b.dataset.v83RemoveGuide);
  },true);
  document.addEventListener('change',event=>{
    const el=event.target;
    if(el.matches('[data-v83-guide-mm]')&&E.current?.type==='page')v83MutateGuide(E.current,'set',el.dataset.v83GuideMm,el.value);
  },true);
  const ge04Math=V.graphicsCore.smartGuides;
  const ge04Prefs=new Map();
  function ge04Preference(c){
    const id=(state.activeWorkspaceId||'')+'|'+key(c);
    if(!ge04Prefs.has(id)){
      if(ge04Prefs.size>=256)ge04Prefs.delete(ge04Prefs.keys().next().value);
      ge04Prefs.set(id,{smart:true,snapGrid:true,showGrid:false,spacing:5});
    }
    return ge04Prefs.get(id);
  }
  function ge04Grid(c,doc){
    if(c.type!=='page')return '';
    const p=ge04Preference(c),dim=v83GuideBounds(c);
    const x=dim.w*p.spacing/dim.mmX,y=dim.h*p.spacing/dim.mmY;
    const grid=p.showGrid&&x>0&&y>0?'<div class="ge04-grid no-print" style="--ge04-x:'+x+'px;--ge04-y:'+y+'px"></div>':'';
    return grid+'<svg class="ge04-overlay no-print" data-ge04-overlay aria-hidden="true" width="'+doc.width+
      '" height="'+doc.height+'" viewBox="0 0 '+doc.width+' '+doc.height+'"></svg>';
  }
  function ge04Panel(c){
    const p=ge04Preference(c),checked=k=>p[k]?'checked':'';
    return '<fieldset class="ge04-options"><legend>Smart Guides و Grid</legend>'+
      '<label><input type="checkbox" data-ge04-pref="smart" '+checked('smart')+'> تراز هوشمند و فاصله</label>'+
      '<label><input type="checkbox" data-ge04-pref="snapGrid" '+checked('snapGrid')+'> چسبیدن به شبکه</label>'+
      '<label><input type="checkbox" data-ge04-pref="showGrid" '+checked('showGrid')+'> نمایش شبکه در بوم</label>'+
      '<label>گام شبکه (mm) <input type="number" min="1" max="50" step="1" value="'+p.spacing+
      '" data-ge04-pref="spacing" aria-label="گام شبکه به میلی‌متر"></label>'+
      '<p class="muted">گزینه‌ها برای نمای این جلسه‌اند و چاپ یا پروژه را تغییر نمی‌دهند. Alt هنگام حرکت، چسبیدن را موقتاً خاموش می‌کند.</p></fieldset>';
  }
  document.addEventListener('change',event=>{
    const el=event.target,pref=el?.dataset?.ge04Pref,c=E.current;
    if(!pref||c?.type!=='page'||E.drag)return;
    const p=ge04Preference(c);
    if(pref==='spacing'){
      const n=Number(el.value);
      if(!Number.isFinite(n)||el.value===''){el.value=String(p.spacing);return;}
      p.spacing=Math.max(1,Math.min(50,Math.round(n)));
    }else if(['smart','snapGrid','showGrid'].includes(pref))p[pref]=el.checked;
    else return;
    event.stopPropagation();render();
    document.querySelector('[data-ge04-pref="'+pref+'"]')?.focus({preventScroll:true});
  },true);
  function ge04Layout(d,doc,moved){
    const c=d.context;
    if(c?.type!=='page'||d.ge04Bypass)return null;
    const prefs=ge04Preference(c);
    if(!prefs.smart&&!prefs.snapGrid)return null;
    const dim=v83GuideBounds(c),moving=new Set(moved.map(objectToken));
    const pageBounds={x:0,y:0,w:doc.width,h:doc.height};
    const peers=(doc.objects||[]).filter(o=>!moving.has(objectToken(o))&&o.type!=='block'&&
      V.graphicsCore.scene.shouldPaint(o,{editor:true,showEditablePageNumber:true})&&o.origin!=='portfolioNumber')
      .map(o=>({token:objectToken(o),bounds:V.graphicsCore.selectionGeometry.bounds([o])})).filter(o=>o.bounds);
    const targets=[[],[]];
    if(prefs.smart){
      ['x','y'].forEach((axis,k)=>{
        targets[k].push(...ge04Math.axisStops(pageBounds,axis).map(stop=>({value:stop.value,kind:'page'})));
        for(const other of peers)targets[k].push(...ge04Math.axisStops(other.bounds,axis).map(stop=>({value:stop.value,kind:'object'})));
      });
      if(record(c)?.guidesVisible!==false)
        for(const g of v83Guides(c))targets[g.axis==='x'?0:1].push({value:v83Px(c,g),kind:'guide'});
    }
    return {prefs,peers,targets,step:[dim.w*prefs.spacing/dim.mmX,dim.h*prefs.spacing/dim.mmY],
      mmPerUnit:[dim.mmX/dim.w,dim.mmY/dim.h],screen:[d.scaleX||1,d.scaleY||1]};
  }
  function ge04Candidates(layout,k,stops){
    const set=layout.targets[k].slice(),step=layout.step[k];
    if(layout.prefs.snapGrid&&step>0)
      for(const stop of stops)set.push({value:Math.round(stop.value/step)*step,kind:'grid'});
    return set;
  }
  function ge04Overlay(d,changes){
    const svg=d.surface?.querySelector('[data-ge04-overlay]');
    if(!svg)return;
    svg.replaceChildren();
    const layout=d.ge04Layout,view=V.graphicsCore.selectionGeometry.bounds(changes.map(([o,g])=>({...o,...g})));
    if(!layout||!view)return;
    const dom=(tag,attrs,txt)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(txt)n.textContent=txt;svg.append(n);};
    const line=(x1,y1,x2,y2,cls)=>dom('line',{x1,y1,x2,y2,class:cls,'vector-effect':'non-scaling-stroke'});
    for(const hit of d.ge04Hits||[]){
      const cls='ge04-align'+(hit.kind==='grid'?' grid':'');
      if(hit.axis===0)line(hit.value,0,hit.value,Number(svg.getAttribute('height')),cls);
      else line(0,hit.value,Number(svg.getAttribute('width')),hit.value,cls);
    }
    if(!layout.prefs.smart)return;
    const distances=ge04Math.gaps(view,layout.peers);
    const candidates=[distances.x.before,distances.x.after,distances.y.before,distances.y.after].filter(Boolean);
    for(const gap of candidates){
      const k=gap.axis==='x'?0:1,length=gap.to-gap.from;
      if(length*layout.screen[k]<14)continue;
      const distance=length*layout.mmPerUnit[k],label=distance.toFixed(distance<10?1:0)+' mm';
      const cross=gap.cross,fontSize=Math.max(5,Math.min(34,12/Math.min(...layout.screen)));
      if(k===0){
        line(gap.from,cross,gap.to,cross,'ge04-gap');
        line(gap.from,cross-3,gap.from,cross+3,'ge04-gap');line(gap.to,cross-3,gap.to,cross+3,'ge04-gap');
        dom('text',{x:(gap.from+gap.to)/2,y:cross-4,class:'ge04-distance','font-size':fontSize},label);
      }else{
        line(cross,gap.from,cross,gap.to,'ge04-gap');
        line(cross-3,gap.from,cross+3,gap.from,'ge04-gap');line(cross-3,gap.to,cross+3,gap.to,'ge04-gap');
        dom('text',{x:cross+fontSize*2,y:(gap.from+gap.to)/2,class:'ge04-distance','font-size':fontSize},label);
      }
    }
  }
  function v83SnapMoves(d,changes,doc=documentFor(d.context)){
    if(d.resize||!changes.length)return;
    const box=V.graphicsCore.selectionGeometry.bounds(changes.map(([o,g])=>({...o,...g})));
    d.ge04Layout=ge04Layout(d,doc,changes.map(([o])=>o));d.ge04Hits=[];
    if(!box||!d.ge04Layout)return;
    // Translate the entire selection, or none; never clamp members separately.
    for(const [k,axis] of ['x','y'].entries()){
      const stops=ge04Math.axisStops(box,axis);
      const set=ge04Candidates(d.ge04Layout,k,stops),screen=d.ge04Layout.screen[k];
      const equal=d.ge04Layout.prefs.smart?ge04Math.gaps(box,d.ge04Layout.peers)[axis].equal:null;
      const matched=ge04Math.snapAxis(stops,set.filter(t=>t.kind!=='grid'),screen,8);
      const even=equal&&ge04Math.snapAxis(stops.filter(n=>n.edge==='center'),[equal],screen,8);
      const hit=even&&(!matched||Math.abs(even.delta)<Math.abs(matched.delta))?even:
        matched||ge04Math.snapAxis(stops,set.filter(t=>t.kind==='grid'),screen,4);
      if(!hit)continue;
      const pending=changes.map(([o,g])=>[o,{...g,[axis]:g[axis]+hit.delta}]);
      const blocks=new Map(pending.filter(([o])=>o.type==='block').map(([o,g])=>[o.id,{...o,...g}]));
      if(pending.some(([o,g])=>g.x< -1e-7||g.y< -1e-7||g.x+o.w>doc.width+1e-7||g.y+o.h>doc.height+1e-7||
         !v226DragBoundsValid(d,doc,o,g,blocks)))continue;
      pending.forEach((pair,index)=>Object.assign(changes[index][1],pair[1]));
      d.ge04Hits.push({axis:k,value:hit.target.value,kind:hit.target.kind});
    }
  }

  function v208RulerLayer(c){
    if(!c||c.type!=='page')return ''; // V284: visibility is a viewport-only CSS toggle.
    const bounds=v83GuideBounds(c),shown=record(c)?.guidesVisible!==false;
    const guides=shown?v83Guides(c):[];
    const topStep=bounds.w*10/bounds.mmX,sideStep=bounds.h*10/bounds.mmY;
    const marks=guides.filter(g=>g.axis==='x').map(g=>
      '<button type="button" class="v208-ruler-handle v208-ruler-x" data-v83-guide="'+html(g.id)+'" '+
      'style="left:'+v83Px(c,g)+'px" title="جابجایی راهنمای عمودی — '+Number(g.mm).toFixed(1)+' mm" '+
      'aria-label="جابجایی راهنمای عمودی: '+Number(g.mm).toFixed(1)+' میلی‌متر"></button>').join('');
    const ymarks=guides.filter(g=>g.axis==='y').map(g=>
      '<button type="button" class="v208-ruler-handle v208-ruler-y" data-v83-guide="'+html(g.id)+'" '+
      'style="top:'+v83Px(c,g)+'px" title="جابجایی راهنمای افقی — '+Number(g.mm).toFixed(1)+' mm" '+
      'aria-label="جابجایی راهنمای افقی: '+Number(g.mm).toFixed(1)+' میلی‌متر"></button>').join('');
    return '<div class="v208-ruler v208-ruler-top no-print" style="--v208-ruler-step:'+topStep+'px" '+
      'title="خط‌کش افقی؛ نشانگرهای راهنما را برای جابه‌جایی بگیرید" aria-label="خط‌کش افقی">'+
      '<span class="v208-ruler-unit">mm</span>'+marks+'</div>'+
      '<div class="v208-ruler v208-ruler-side no-print" style="--v208-ruler-step:'+sideStep+'px" '+
      'title="خط‌کش عمودی؛ نشانگرهای راهنما را برای جابه‌جایی بگیرید" aria-label="خط‌کش عمودی">'+ymarks+'</div>';
  }
  V.editorCanvas = function(c) {return v289ReadPage(c,()=>{
    const r=record(c),doc=documentFor(c);
    if(!r)return '';
    const owner=geOwner(c);
    const canvas=V.renderDocument(r,Math.max(1,(owner?.pages||[]).indexOf(r)+1),
      {nspScope:owner,editor:true,editableOrigin:'page',selectedId:selectedId(c),selectedIds:selectedTokens(c),showHandles:!locked(c)&&selectedTokens(c).length<=1,document:doc});
    const end=canvas.lastIndexOf('</div></article>');
    return end<0?canvas:canvas.slice(0,end)+ge04Grid(c,doc)+geOverlay(c,doc)+v83GuideLayer(c)+'</div>'+v208RulerLayer(c)+canvas.slice(end+6);
  });};
  function uiIcon(name,fallback){return V.icons?.[name]||fallback||'';}
  /* TASK-011: local object locks/renames and collapsible group folders. */
  function v89LayerItem(c,o,chosen,visible,depth,seen=new Set()){
    if(seen.has(o.id))return '';seen.add(o.id);
    const token=objectToken(o),shown=o.visible!==false,isLocked=locked(c)||objectLocked(c,o),isBlock=o.type==='block',owned=ownObject(c,o);
    const parentBlock=o.blockId&&documentFor(c).objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===o.blockId);
    const members=isBlock?blockChildren(c,o).filter(child=>child.layerKey===o.layerKey):[],collapseKey=key(c)+'|'+o.id,closed=E.collapsedBlocks.has(collapseKey);
    const toggle=isBlock?'<button type="button" class="v89-block-caret" data-v13-action="toggle-block" data-v13-id="'+html(o.id)+'" aria-expanded="'+(!closed)+'" aria-label="'+(closed?'بازکردن بلوک':'جمع‌کردن بلوک')+'">'+(closed?'▸':'▾')+'</button>':'';
    const controls=owned?'<button type="button" class="v90-row-tool" data-v13-action="rename-object" data-v13-id="'+html(token)+'" aria-label="تغییر نام '+html(o.name||o.type)+'" title="تغییر نام" '+(isLocked?'disabled':'')+'>✎</button>'+
      '<button type="button" class="v90-row-tool" data-v13-action="toggle-object-lock" data-v13-id="'+html(token)+'" aria-pressed="'+!!o.locked+'" title="'+(o.locked?'بازکردن قفل':'قفل عنصر')+'" aria-label="'+(o.locked?'بازکردن قفل ':'قفل‌کردن ')+html(o.name||o.type)+'" '+(locked(c)||parentBlock?.locked?'disabled':'')+'>'+(o.locked?'🔒':'🔓')+'</button>':'';
    const row='<div class="v20-object-row '+(depth?'v89-child-row ':'')+(chosen.has(token)?'is-selected ':'')+(!shown||!visible?'is-hidden':'')+'" data-v20-object-row="'+html(token)+'" draggable="'+!isLocked+'">'+toggle+
      '<button type="button" class="v20-eye" data-v13-action="toggle-object-visible" data-v13-id="'+html(token)+'" aria-pressed="'+shown+'" title="'+(shown?'پنهان‌کردن':'نمایش')+'" '+(locked(c)?'disabled':'')+'>'+(shown?'◉':'○')+'</button>'+
      '<button type="button" class="v20-object-select" data-v13-action="select-object" data-v13-id="'+html(token)+'"><span>'+html(o.name||o.type)+(o.once?' · Once':'')+'</span></button>'+
      controls+'<small class="v20-object-meta">'+(isBlock?members.length+' جزء':'')+'</small></div>';
    return row+(isBlock&&!closed?members.slice().reverse().map(child=>v89LayerItem(c,child,chosen,visible,depth+1,seen)).join(''):'');
  }
  function v90LayerRows(c,children,chosen,visible){
    const blockIds=new Set(children.filter(o=>o.type==='block').map(o=>o.id));
    const roots=children.slice().reverse().filter(o=>!o.blockId||!blockIds.has(o.blockId)||!ge13Ancestors(o,children)),seen=new Set(),rows=[],shown=new Set();
    for(const o of roots){
      const group=groupToken(o);
      if(!group){rows.push(v89LayerItem(c,o,chosen,visible,0,shown));continue;}
      if(seen.has(group))continue;
      seen.add(group);
      const members=roots.filter(item=>groupToken(item)===group),closed=E.collapsedGroups.has(key(c)+'|'+group);
      rows.push('<div class="v90-group"><div class="v90-group-header">'+
        '<button type="button" class="v89-block-caret" data-v13-action="toggle-group" data-v13-id="'+html(group)+'" aria-expanded="'+(!closed)+'" aria-label="'+(closed?'بازکردن گروه':'جمع‌کردن گروه')+'">'+(closed?'▸':'▾')+'</button>'+
        '<button type="button" class="v20-object-select" data-v13-action="select-group" data-v13-id="'+html(group)+'" title="انتخاب تمام اعضای گروه"><span>⛓ گروه '+seen.size+'</span></button>'+
        '<button type="button" class="v90-row-tool" data-v13-action="ungroup-by-id" data-v13-id="'+html(group)+'" title="بازکردن گروه بدون تغییر قفل اعضا" aria-label="بازکردن گروه" '+(!canUngroup(c,members)?'disabled':'')+'>⛓✕</button>'+
        '<small class="v20-object-meta">'+members.length+' عنصر'+(members.some(item=>item.locked)?' · 🔒 عضو قفل‌شده':'')+'</small></div>'+
        (closed?'':'<div class="v90-group-members">'+members.map(item=>v89LayerItem(c,item,chosen,visible,1,shown)).join('')+'</div>')+
        '</div>');
    }
    return rows.join('');
  }
  function layerList(c) {return v289ReadPage(c,()=>v289BuildLayerList(c));}
  function v289BuildLayerList(c) {
    const doc=documentFor(c),layers=(doc.layers||[]).filter(l=>ownLayer(c,l)),chosen=new Set(selectedTokens(c)),active=activeLayer(c),r=record(c);
    const rootName=label(c.type)+' · '+(r.name||r.title||'بدون نام');
    const root='<div class="v13-layer v18-root-layer"><button type="button" class="btn '+(!chosen.size&&!selectedLayer(c)?'primary':'')+'" data-v13-action="select-root">'+html(rootName)+'</button></div>';
    const add='<div class="v20-layer-tools"><button type="button" class="btn" data-v13-action="new-layer" '+(locked(c)?'disabled':'')+'>'+uiIcon('add','+')+'<span>لایهٔ جدید</span></button><span class="muted">'+layers.length+' لایه'+(chosen.size?' · '+chosen.size+' انتخاب':'')+'</span></div>';
    const rows=layers.slice().reverse().map(layer=>{
      const token=layerToken(layer),children=doc.objects.filter(o=>o.layerKey===token&&ownObject(c,o)),visible=layer.visible!==false;
      const heading='<div class="v20-layer-heading" data-v20-layer-header="'+html(token)+'"><button type="button" class="v20-eye" data-v13-action="toggle-layer-visible" data-v13-id="'+html(token)+'" title="'+(visible?'پنهان‌کردن لایه':'نمایش لایه')+'" aria-label="'+(visible?'پنهان‌کردن ':'نمایش ')+html(layer.name)+'" aria-pressed="'+visible+'" '+(locked(c)?'disabled':'')+'>'+uiIcon(visible?'eye':'eye-closed',visible?'◉':'○')+'</button><button type="button" class="v20-layer-select" data-v13-action="select-layer" data-v13-id="'+html(token)+'">'+uiIcon('layers','▤')+'<span>'+html(layer.name)+'</span></button><small>'+children.length+'</small><button type="button" class="btn danger" data-v13-action="delete-layer" data-v13-id="'+html(token)+'" '+(locked(c)?'disabled':'')+'>حذف</button></div>';
      const objectsHtml=v90LayerRows(c,children,chosen,visible);
      return '<section class="v20-layer-block '+(active&&layerToken(active)===token?'is-active ':'')+(!visible?'is-hidden':'')+'" data-v20-layer-row="'+html(token)+'" draggable="'+!locked(c)+'">'+heading+'<div class="v20-layer-objects">'+(objectsHtml||'<p class="muted v20-empty-layer">لایه خالی است؛ عنصر را اینجا رها کنید.</p>')+'</div></section>';
    }).join('');
    return root+add+layerDestinationField(c)+rows+'<p class="muted v20-layer-hint">جابجایی عناصر و لایه‌های محلی مجاز است. Ctrl / Shift: انتخاب چندتایی.</p>';
  }
  function layerPropertyPanel(c){
    const layer=selectedLayer(c);if(!layer)return '';
    const off=locked(c),token=layerToken(layer);
    return '<div class="v20-layer-properties"><div class="v18-property-label"><label>نام لایه</label></div><input type="text" data-v20-layer-name="'+html(token)+'" value="'+html(layer.name)+'" '+(off?'disabled':'')+'><div class="v18-property-label"><label class="v13-check"><input type="checkbox" data-v20-layer-visible="'+html(token)+'" '+(layer.visible!==false?'checked':'')+' '+(off?'disabled':'')+'> نمایش لایه</label></div><p class="muted">عناصر جدید به این لایه افزوده می‌شوند. پنهان‌کردن لایه، وضعیت نمایش مستقل عناصرش را تغییر نمی‌دهد.</p></div>';
  }
  function selectLayer(c,token){const layer=resolveLayer(c,token);if(!layer)return;clearSelection(c);E.activeLayers.set(key(c),token);E.selectedLayers.set(key(c),token);render();V.dock?.open?.('layers');}
  function deleteLocalLayer(c,token){
    const layer=resolveLayer(c,token);if(!layer||!ownLayer(c,layer)||locked(c))return;
    const selected=new Set(expandBlocks(c,documentFor(c).objects.filter(o=>ownObject(c,o)&&o.layerKey===token).map(objectToken)));
    const members=documentFor(c).objects.filter(o=>selected.has(objectToken(o)));
     const memberIds=new Set(members.map(o=>String(o.id)));
    if(members.some(o=>objectLocked(c,o)))return alert('لایه دارای عضو یا والد قفل‌شده است.');
    if(!confirm('لایه «'+layer.name+'» و '+members.length+' آبجکت آن حذف شوند؟'))return;
    const before=objectSnapshot(c),r=record(c,true);
    setObjects(c,objects(c).filter(o=>!memberIds.has(String(o.id))));
    r.objectOrder=(r.objectOrder||[]).filter(t=>{
      try{const parts=JSON.parse(t);return !memberIds.has(String(parts[2]));}catch{return true;}
    });
    r.layers=(r.layers||[]).filter(l=>l.id!==layer.id);
    r.layerOrder=(r.layerOrder||[]).filter(t=>t!==token);
    clearSelection(c);E.activeLayers.delete(key(c));E.selectedLayers.delete(key(c));
    commit(c,before,true);V.dock?.open?.('layers');
  }
  function addLayer(c){
    if(!c||locked(c))return;const before=objectSnapshot(c),doc=documentFor(c),r=record(c,true),id='layer-'+uid();
    if(!Array.isArray(r.layers))r.layers=[];
    const layer={id,name:'لایهٔ '+(V.pageScene.ownLayers(r,c.type).length+1),visible:true};r.layers.push(layer);
    const token=layerToken({origin:c.type,ownerId:c.id,id});r.layerOrder=(doc.layers||[]).map(layerToken).concat(token);
    clearSelection(c);E.activeLayers.set(key(c),token);E.selectedLayers.set(key(c),token);commit(c,before,true);
    // Stay in the Layers panel; renaming remains optional through its properties.
    V.dock?.open?.('layers');
  }
  function layerProperty(c,token,property,value,liveElement,reset){
    const layer=resolveLayer(c,token);if(!layer||locked(c)||!['name','visible'].includes(property))return false;
    if(property==='name'){value=String(value).trim();if(!value&&!reset)return false;}else value=!!value;
    if(!ownLayer(c,layer))return false;
    const before=objectSnapshot(c);
    writableOwnLayer(c,layer)[property]=value;
    const prior=E.propertyEdit,same=!!liveElement&&prior&&prior.element===liveElement&&prior.context===key(c)&&prior.objectId==='@layer:'+token&&prior.property===property;
    E.propertyEdit=liveElement?{element:liveElement,context:key(c),objectId:'@layer:'+token,property,epoch:E.epoch}:null;
    if(JSON.stringify(before)===JSON.stringify(objectSnapshot(c)))return true;
    const saved=same&&ge20CanCoalesce(c,before)?ge20Coalesce(c,before):commit(c,before,reset?true:false);
    // A rejected name must not stay in the focused input and be replayed by its later change event.
    if(!saved&&liveElement?.isConnected){
      const restored=resolveLayer(c,token);if(restored)liveElement.value=restored.name;
    }
    return saved;
  }
  function toggleObjectVisible(c,token){
    const o=resolvedObject(c,token);if(!o||locked(c))return;
    const before=objectSnapshot(c);writeObjectValues(c,o,{visible:o.visible===false});commit(c,before,true);V.dock?.open?.('layers');
  }
  function v90RenameObject(c,token){
    const o=resolvedObject(c,token);if(!o||!ownObject(c,o)||locked(c)||objectLocked(c,o))return;
    const response=prompt('نام عنصر را وارد کنید:',o.name||o.type);
    if(response===null)return;
    const name=String(response).trim();if(!name||name===o.name)return;
    const before=objectSnapshot(c);if(writeObjectValues(c,o,{name}))commit(c,before,true);
    V.dock?.open?.('layers');
  }
  function v90ToggleObjectLock(c,token){
    const o=resolvedObject(c,token);if(!o||!ownObject(c,o)||locked(c))return;
    const parent=o.blockId&&documentFor(c).objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===o.blockId);
    if(parent&&objectLocked(c,parent))return;
    const before=objectSnapshot(c);if(writeObjectValues(c,o,{locked:!o.locked}))commit(c,before,true);
    V.dock?.open?.('layers');
  }
  function moveObjectsToLayer(c,tokens,destination,targetToken,above){
    const doc=documentFor(c),layer=(doc.layers||[]).find(item=>layerToken(item)===destination),expanded=expandBlocks(c,expandGroups(c,tokens)),set=new Set(expanded),list=doc.objects.filter(o=>set.has(objectToken(o)));
    if(!layer||!ownLayer(c,layer)||selectionBlocked(c,list)||list.some(o=>!ownObject(c,o)))return false;
    if(targetToken&&set.has(targetToken)&&list.every(o=>o.layerKey===destination))return false;
    const before=objectSnapshot(c),order=localObjectOrder(c,doc).filter(token=>!set.has(token)),moving=doc.objects.filter(o=>set.has(objectToken(o))).map(objectToken);
    let refused=false;
    list.forEach(o=>{
      const values=o.layerKey===destination?{}:layerValues(layer);
      if(o.blockId){
        const parent=doc.objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===o.blockId);
        if(!parent||(!set.has(objectToken(parent))&&parent.layerKey!==destination)){
          if(o.type==='block'||parent?.blockId)values.__ge13Refuse=true;else values.blockId='';
        }
      }
      if(values.__ge13Refuse){refused=true;return;}
      if(Object.keys(values).length)writeObjectValues(c,o,values);
    });
    if(refused){restoreObjects(c,before);return false;}
    let index=targetToken&&!set.has(targetToken)?order.indexOf(targetToken):-1;
    if(index>=0)index+=above?1:0;
    else{const sameLayer=doc.objects.filter(o=>ownObject(c,o)&&o.layerKey===destination&&!set.has(objectToken(o))).map(objectToken);index=sameLayer.length?order.indexOf(sameLayer[sameLayer.length-1])+1:order.length;}
    order.splice(index,0,...moving);record(c,true).objectOrder=order;
    setSelection(c,moving,moving[moving.length-1]);E.activeLayers.set(key(c),destination);
    const saved=commit(c,before,true);
    V.dock?.open?.('layers');return saved;
  }
  function reorderLayer(c,source,target,above){
    const layers=effectiveLayers(c),order=layers.map(layerToken);if(locked(c)||source===target||!order.includes(source)||!order.includes(target)||!ownLayer(c,resolveLayer(c,source))||!ownLayer(c,resolveLayer(c,target)))return;
    const before=objectSnapshot(c),next=order.filter(token=>token!==source),index=next.indexOf(target)+(above?1:0);next.splice(index,0,source);record(c,true).layerOrder=next;
    E.activeLayers.set(key(c),source);commit(c,before,true);
  }
  document.addEventListener('dragstart',function(event){
    const c=E.current;if(!c||locked(c))return;
    const objectRow=event.target.closest('[data-v20-object-row]'),layerRow=event.target.closest('[data-v20-layer-row]');
    if(!objectRow&&!layerRow)return;finishInline(true,false);
    if(objectRow){
      const token=objectRow.dataset.v20ObjectRow,targets=selectedTokens(c).includes(token)?expandGroups(c,selectedTokens(c)):expandGroups(c,[token]);
      const expanded=expandBlocks(c,targets),list=documentFor(c).objects.filter(o=>expanded.includes(objectToken(o)));if(selectionBlocked(c,list)||list.some(o=>!ownObject(c,o))){event.preventDefault();return;}
      setSelection(c,targets,token);E.layerDrag={kind:'object',context:copy(c),epoch:E.epoch,token,tokens:expanded};
    }else E.layerDrag={kind:'layer',context:copy(c),epoch:E.epoch,token:layerRow.dataset.v20LayerRow};
    if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',E.layerDrag.token);}
  });
  document.addEventListener('dragover',function(event){
    const drag=E.layerDrag,c=E.current;if(!drag||!c||drag.epoch!==E.epoch||key(drag.context)!==key(c))return;
    const row=event.target.closest('[data-v20-layer-row]');if(!row)return;event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='move';
  });
  document.addEventListener('drop',function(event){
    const drag=E.layerDrag,c=E.current;E.layerDrag=null;
    if(!drag||!c||drag.epoch!==E.epoch||key(drag.context)!==key(c)||locked(c))return;
    const layerRow=event.target.closest('[data-v20-layer-row]');if(!layerRow)return;event.preventDefault();
    const objectRow=event.target.closest('[data-v20-object-row]'),rect=(drag.kind==='layer'?layerRow.querySelector('[data-v20-layer-header]')||layerRow:objectRow||layerRow).getBoundingClientRect(),above=event.clientY<rect.top+rect.height/2;
    if(drag.kind==='layer')reorderLayer(c,drag.token,layerRow.dataset.v20LayerRow,above);
    else moveObjectsToLayer(c,drag.tokens,layerRow.dataset.v20LayerRow,objectRow?.dataset.v20ObjectRow,above);
  });
  document.addEventListener('dragend',()=>{E.layerDrag=null;});
  document.addEventListener('input',function(event){const el=event.target;if(E.current&&el.matches('[data-v20-layer-name]'))layerProperty(E.current,el.dataset.v20LayerName,'name',el.value,el,false);});
  document.addEventListener('change',function(event){
    const el=event.target,c=E.current;if(!c)return;
    if(el.matches('[data-v20-layer-name]')){layerProperty(c,el.dataset.v20LayerName,'name',el.value,null,false);const layer=resolveLayer(c,el.dataset.v20LayerName);if(layer)el.value=layer.name;}
    if(el.matches('[data-v20-layer-visible]'))layerProperty(c,el.dataset.v20LayerVisible,'visible',el.checked,null,false);
    if(el.matches('[data-v20-layer-destination]')&&el.value)moveObjectsToLayer(c,selectedTokens(c),el.value);
  });
  function syncLayerControls(c){
    const layer=selectedLayer(c);if(!layer)return;const token=layerToken(layer);
    document.querySelectorAll('[data-v20-layer-name]').forEach(input=>{if(input.dataset.v20LayerName===token&&document.activeElement!==input)input.value=layer.name;});
    document.querySelectorAll('[data-v20-layer-visible]').forEach(input=>{if(input.dataset.v20LayerVisible===token)input.checked=layer.visible!==false;});
  }
  // TASK-023 / V107: persisted means backend acknowledged, not just queued.
  function v107StorageText(c) {
    if(V.saveError||V.persistenceState==='error')return 'خطا در ثبت پایگاه داده؛ تغییرات تأیید نشده‌اند';
    if(V.persistenceState==='recovery')return 'ذخیره مسدود است؛ بازیابی لازم است';
    if(V.persistenceState==='loading')return 'در حال بازیابی پایگاه داده…';
    if(V.persistencePending||V.persistenceState==='saving')return 'در حال ذخیره در پایگاه داده…';
    if(V.persistenceState==='saved')return 'ثبت در پایگاه داده تأیید شد';
    return 'وضعیت ذخیره هنوز مشخص نیست';
  }
  function v107RefreshStorageStatus() {
    if(!E.current)return;
    document.querySelectorAll('[data-v107-storage]').forEach(node=>{node.textContent=v107StorageText(E.current);});
    if(E.current.type==='page')document.querySelectorAll('[data-v13-dirty]').forEach(node=>{node.textContent=v107StorageText(E.current);});
    document.querySelectorAll('[data-v107-retry]').forEach(node=>{node.disabled=!(V.saveError||V.persistenceState==='error');});
    const numberVisibility=V.editor?.pageNumberVisibility?.();
    document.querySelectorAll('[data-nsp-page-number-visibility]').forEach(node=>{node.disabled=!numberVisibility||numberVisibility.disabled;});
  }
  function refresh(c,nspOnly=null) {
    if(!E.current || key(c)!==key(E.current))return;
    const host=document.querySelector('[data-v13-canvas-host]');if(host){host.innerHTML=V.editorCanvas(c);V.v284AddRulerTicks?.();V.v287CanvasRefreshed?.(c,nspOnly);}
    const layers=document.querySelector('[data-v13-layer-list]');if(layers)layers.innerHTML=layerList(c);
    document.querySelectorAll('[data-v13-dirty]').forEach(n=>{n.textContent=v107StorageText(c);});
    const h=history(c);
    const historyHost=document.querySelector('[data-v91-history]');if(historyHost)historyHost.innerHTML=historyPanel(c);
    document.querySelectorAll('[data-v13-action="undo"]').forEach(b=>b.disabled=locked(c)||!h.past.length);
    document.querySelectorAll('[data-v13-action="redo"]').forEach(b=>b.disabled=locked(c)||!h.future.length);
    const active=currentObject(c);
    const targetTitle=document.querySelector('[data-v18-inspector-target]');
    if(targetTitle)targetTitle.textContent=inspectorTargetName(c);
    syncSelectionTools(c);v96SyncControls(c);syncLayerControls(c);v284SyncToolbar(c);
    if(active&&active.type==='text'){
      const source=document.querySelector('[data-v13-property="colorSource"]');
      if(source)source.value=active.colorSource==='template'?'template':'custom';
      const color=document.querySelector('[data-v13-property="color"]');
      if(color&&document.activeElement!==color)color.value=active.colorSource==='template'?(documentFor(c).style.textColor||'#152638'):(active.color||'#152638');
    }
    if(active){
      const transparent=document.querySelector('[data-v13-object-transparent]');
      if(transparent)transparent.checked=!active.background||active.background==='transparent';
      const background=document.querySelector('[data-v13-property="background"]');
      if(background&&document.activeElement!==background&&active.background&&active.background!=='transparent')background.value=active.background;
    }
    const pageBackground=document.querySelector('[data-v13-page-style="background"]');
    if(pageBackground&&document.activeElement!==pageBackground)pageBackground.value=documentFor(c).style.background;
    const backgroundStatus=document.querySelector('[data-v13-background-status]');
    if(backgroundStatus&&c.type==='page')backgroundStatus.textContent=Object.prototype.hasOwnProperty.call(record(c).pageStyleOverrides||{},'background')?'این صفحه پس‌زمینهٔ اختصاصی دارد.':isIndependentPage(record(c))?'پس‌زمینهٔ پیش‌فرض صفحه استفاده می‌شود.':'پس‌زمینه از قالب انتخاب‌شده می‌آید.';
    const inheritPageBackground=document.querySelector('[data-v13-action="inherit-page-background"]');
    if(inheritPageBackground)inheritPageBackground.disabled=locked(c)||!Object.prototype.hasOwnProperty.call(record(c).pageStyleOverrides||{},'background');
    syncRootStyles(c);
    if(V.colors)V.colors.sync();
    if(V.refreshStatus)V.refreshStatus();
    v107RefreshStorageStatus();
    V.media?.refreshPanel?.();
    V.thumbnails?.pageChanged?.(c);
  }
  function v122SaveByScope(c){
    if(catalogContext(c))return true;
    if(c?.type==='page'&&typeof V.queuePageSave==='function'){
      return V.queuePageSave(state.activeWorkspaceId,c.portfolioId||state.activePortfolioId,record(c));
    }
    return save();
  }
  function ge13CheckMutation(c,before,rawOverride=null){
    if(c?.type!=='page')return;
    const old=before.objects||[],now=rawOverride||objects(c),oldGraph=ge13Graph(old),newGraph=ge13Graph(now),a=oldGraph.byId,b=newGraph.byId;
    if(!oldGraph.unique||!newGraph.unique)throw Error('شناسهٔ عنصر تکراری است.');
    const doc=V.resolvePage(record(c),{nspScope:geOwner(c)}),geom=o=>[o.x,o.y,o.w,o.h,o.rotation,o.flipH,o.flipV,o.transformPivot,o.blockId||'',o.layerId||'default',o.layerOrigin||'',o.layerOwnerId||''];
    const changed=o=>!a.has(o.id)||JSON.stringify(geom(o))!==JSON.stringify(geom(a.get(o.id)));
    const priorPage={...record(c),pageStyleOverrides:before.styles||{}},priorSize=V.v287MeasurePage(priorPage);
    if(priorSize.width!==doc.width||priorSize.height!==doc.height){
      if(V.textFlow?.hasRecovery?.(record(c))||(geOwner(c)?.pages||[]).some(p=>p.flowGenerated?.sourcePageId===c.id))
        throw Error('پیش از تغییر قطع صفحه، رابطهٔ Text Flow را مستقل کنید.');
      for(const o of now){
        const parents=ge13Ancestors(o,[],newGraph),p=parents?.[0]||null;
        if(!parents||!v98BoundsValid(c,doc,o,p))
          throw Error('تغییر فرمت صفحه باعث خروج عنصر یا Region از محدوده می‌شود؛ ابتدا هندسه را اصلاح کنید.');
      }
    }
    for(const prior of old){
      if(b.has(prior.id))continue;
      const parents=ge13Ancestors(prior,[],oldGraph);
      if(prior.locked||parents?.some(p=>p.locked))throw Error('حذف عضو قفل‌شده مجاز نیست.');
    }
    for(const o of now){
      const previous=a.get(o.id),parents=ge13Ancestors(o,[],newGraph),oldParents=previous?ge13Ancestors(previous,[],oldGraph):[];
      const ownChanged=changed(o),ancestorChanged=parents?.some(changed)||oldParents?.some(p=>!b.has(p.id)||changed(b.get(p.id)));
      if(!ownChanged&&!ancestorChanged)continue;
      if(!parents)throw Error('والد Region نامعتبر، حذف‌شده یا چرخه‌ای است.');
      const related=!!o.blockId||!!previous?.blockId||o.type==='block'||previous?.type==='block';
      if(!related)continue;
      const nested=parents.length>1||oldParents?.length>1||
        o.type==='block'&&!!(o.blockId||previous?.blockId)||parents.some(p=>p.blockId)||oldParents?.some(p=>p.blockId);
      if(previous&&ownChanged&&(previous.locked||oldParents?.some(p=>p.locked)||
         nested&&ge13Protected(c,previous)))throw Error('هندسه یا والد عضو محافظت‌شده قابل تغییر نیست.');
      if(previous&&ownChanged&&previous.blockId!==o.blockId&&ge13Protected(c,previous))
        throw Error('تغییر والد متن مرتبط مجاز نیست.');
      if(!ge13PaperValid(doc,o)||previous&&!ge13SizeValid(previous,o))throw Error('هندسه یا قید اندازهٔ عضو نامعتبر است.');
      if(o.blockId){
        const p=parents[0];
        if(parents.some(x=>x.locked)&&ownChanged)throw Error('والد قفل است.');
        // Preserve unrelated legacy cross-layer membership; reject new divergence.
        if((o.layerId||'default')!==(p.layerId||'default')&&
          (nested||!previous||previous.blockId!==o.blockId||previous.layerId!==o.layerId))
          throw Error('Region و عضو باید در یک لایه باشند.');
        if(!v98BoundsValid(c,doc,o,p))throw Error('عضو از محدودهٔ معتبر خارج است.');
        if((o.groupId||o.groupKey)&&(!previous||previous.blockId!==o.blockId))throw Error('گروه را پیش از اتصال به Region مستقل کنید.');
      }
      if(o.type==='block'&&!v98BoundsValid(c,doc,o,parents[0]||null))throw Error('Region از محدوده خارج است.');
    }
  }
  function commit(c,before,full,nspPageIds=null) {
    const portfolio=geOwner(c),p=record(c);
    if(portfolio&&p){
      const remaining=new Set((p.visualObjects||[]).map(o=>o.id));
      const removed=(before.objects||[]).filter(o=>!remaining.has(o.id));
      if(removed.length&&(portfolio.pages.some(pg=>pg.nspRepeat?.sourcePageId===p.id&&removed.some(o=>o.id===pg.nspRepeat.sourceObjectId))||removed.some(o=>Object.hasOwn(o,'flowContinuationId'))||
        portfolio.pages.some(pg=>pg.flowGenerated?.sourcePageId===p.id&&removed.some(o=>o.id===pg.flowGenerated.sourceObjectId)))){
        restoreObjects(c,before);render();alert('این عملیات کادر مبدأ یا ادامه را حذف می‌کند؛ ابتدا صفحات ادامه را مستقل کنید.');return false;
      }
    }
    let relayout;
    try{
      ge13CheckMutation(c,before);
      relayout=before.__ge06Explicit?[]:ge06Reactive(c,before);
      ge13CheckMutation(c,before);
    }catch(error){restoreObjects(c,before);E.propertyEdit=null;render();alert(String(error.message||error));return false;}
    const after=objectSnapshot(c);let saved=true;
    if(v91ContentSnapshot(before)!==v91ContentSnapshot(after)){
      const h=history(c),oldPast=h.past.slice(),oldFuture=h.future;
      const entry=ge11HistoryEntry(before,h.past[h.past.length-1],before.__v96Title||v91HistoryTitle(before,after));
      ge20Remember(entry,after);
      h.past.push(entry);if(h.past.length>100)h.past.shift();h.future=[];
      if(c.type==='page'&&!v122SaveByScope(c)){restoreObjects(c,before);h.past=oldPast;h.future=oldFuture;E.propertyEdit=null;saved=false;}
    }
    if(full!==null){if(full)render();else refresh(c,nspPageIds);}
    if(full===null&&E.current&&key(E.current)===key(c)){
      const h=history(c),host=document.querySelector('[data-v91-history]');
      if(host)host.innerHTML=historyPanel(c);
      document.querySelectorAll('[data-v13-action="undo"]').forEach(b=>{b.disabled=locked(c)||!h.past.length;});
      document.querySelectorAll('[data-v13-action="redo"]').forEach(b=>{b.disabled=locked(c)||!h.future.length;});
    }
    if(saved&&relayout.length)relayout.forEach(id=>V.textFlow?.schedule?.(c,id));
    return saved;
  }
  function field(title,property,value,type,disabled) {
    return '<label>'+title+'</label><input data-v13-property="'+property+'" type="'+(type||'text')+'" value="'+html(value)+'" '+(disabled?'disabled':'')+'>';
  }
  const ge06Math=V.graphicsCore.autoLayout;
  const ge06Busy=new WeakSet();
  function ge06Panel(c,o,off){
    if(c?.type!=='page'||catalogContext(c)||!ownObject(c,o)||o.type!=='block'&&!o.blockId)return '';
    const disabled=off?'disabled':'',input=(name,label,value,min=0,max=100000)=>
      '<label>'+label+' <input type="number" min="'+min+'" max="'+max+'" step="any" data-ge06-field="'+name+'" value="'+html(value??'')+'" '+disabled+'></label>';
    const select=(name,label,value,options)=>'<label>'+label+' <select data-ge06-field="'+name+'" '+disabled+'>'+
      options.map(([k,n])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+n+'</option>').join('')+'</select></label>';
    const cmd=(key,text)=>'<button type="button" class="btn" data-ge06-action="'+key+'" '+disabled+'>'+text+'</button>';
    if(o.type!=='block'){
      const limits=o.geLayoutLimits||{};
      return '<details class="ge06-panel no-print" data-ge06-panel data-ge06-id="'+html(o.id)+'"><summary>قیود Auto Layout عضو</summary>'+
       input('minW','حداقل عرض',limits.minW,1)+input('maxW','حداکثر عرض',limits.maxW,1)+
       input('minH','حداقل ارتفاع',limits.minH,1)+input('maxH','حداکثر ارتفاع',limits.maxH,1)+
       '<p class="muted">مقدار خالی یعنی حد پیش‌فرض. هنگام ثبت این گزینه، هندسه تغییر نمی‌کند.</p>'+cmd('limits','ثبت قیود')+' <span data-ge06-result role="status"></span></details>';
    }
    const p=ge06Math.normalize(o.geAutoLayout),align=[['start','آغاز'],['center','وسط'],['end','پایان'],['stretch','کشش']];
    return '<details class="ge06-panel no-print" data-ge06-panel data-ge06-id="'+html(o.id)+'"><summary>Auto Layout · Region</summary>'+
      '<p class="muted">پیش‌فرض دستی است. چیدمان واکنشی فقط پس از اعمال گزینهٔ زیر فعال می‌شود.</p>'+
      '<label><input type="checkbox" data-ge06-field="reactive" '+(o.geAutoLayout?.reactive?'checked ':'')+disabled+'> چیدمان واکنشی همین Region</label>'+
      '<label><input type="checkbox" data-ge06-field="includeRegions" '+(o.geAutoLayout?.includeRegions?'checked ':'')+disabled+'> Region فرزند موجود، با ابعاد ثابت و تمام اعضای آن</label>'+
      '<label><input type="checkbox" data-ge06-field="fitTextHeight" '+(o.geAutoLayout?.fitTextHeight?'checked ':'')+disabled+'> تنظیم ارتفاع متن عادی پس از تعیین عرض (حداکثر ۱۰۰ کادر)</label>'+
      '<p class="muted">گزینه‌های تازه اختیاری‌اند. کپی سرریز Region تودرتو و تغییر نامطمئن جریان متن مجاز نیست.</p>'+
      select('mode','حالت',p.mode,[['row','ردیف'],['column','ستون'],['grid','شبکه']])+
      ['top','right','bottom','left'].map((a,i)=>input(a,'حاشیهٔ '+['بالا','راست','پایین','چپ'][i],p.padding[a])).join('')+
      input('gap','فاصلهٔ ردیف/ستون',p.gap)+input('rowGap','فاصلهٔ ردیف شبکه',p.rowGap)+input('columnGap','فاصلهٔ ستون شبکه',p.columnGap)+
      input('columns','تعداد ستون شبکه',p.columns,1,40)+select('align','چینش عرضی',p.align,align)+select('justify','چینش اصلی',p.justify,align.slice(0,3))+
      cmd('preview','پیش‌نمایش')+' '+cmd('apply','اعمال یکجا')+' '+cmd('continue','کپی سرریز به صفحهٔ ادامه')+
      '<p class="muted">واحد px سند است. اعمالِ ناقص انجام نمی‌شود. کپی سرریز اصل را نگه می‌دارد و خروجی صفحهٔ تازه را به شما واگذار می‌کند.</p>'+
      '<p data-ge06-result role="status"></p></details>';
  }
  function ge06Read(panel){
    const values=Object.fromEntries([...panel.querySelectorAll('[data-ge06-field]')].map(field=>
     [field.dataset.ge06Field,field.type==='checkbox'?field.checked:field.type==='number'?(field.value===''?undefined:field.valueAsNumber):field.value]));
    return values;
  }
  function ge06Children(c,block,doc,config){
    return doc.objects.filter(o=>o.blockId===block.id&&(config?.includeRegions||o.type!=='block')&&ownObject(c,o));
  }
  function ge06Propose(c,block,children,config){
    return V.geLayout.validate(documentFor(c),block,children,config,{page:record(c),scope:geOwner(c)});
  }
  // A13: nested Region is a rigid member; descendants translate by the same delta.
  V.geLayout={validate(doc,block,children,config,context={}){
    const a=V.graphicsCore.affine,objects=doc.objects||[],page=context.page,scope=context.scope;
    const local=objects.filter(o=>o.origin===block.origin&&o.ownerId===block.ownerId);
    const byLocal=new Map(local.map(o=>[o.id,o])),regions=new Map(local.filter(o=>o.type==='block').map(o=>[o.id,o]));
    if(byLocal.size!==local.length||!regions.has(block.id)||
       children.some(o=>!byLocal.has(o.id)||o.origin!==block.origin||o.ownerId!==block.ownerId||o.blockId!==block.id))
      throw Error('مالکیت یا شناسهٔ اعضای Region معتبر نیست.');
    const locked=o=>{
      const seen=new Set();
      for(let curr=o;curr;curr=curr.blockId?regions.get(curr.blockId):null){
        if(curr.locked||seen.has(curr.id)||curr.blockId&&!regions.has(curr.blockId))return true;
        seen.add(curr.id);
      }
      return false;
    };
    const group=o=>!!(o.groupId||o.groupKey);
    const protectedText=o=>o.type==='text'&&(o.flowFullText!=null||o.flowContinuationId!=null||o.flowId!=null||
      (scope?.pages||[]).some(p=>p.flowGenerated?.sourcePageId===page?.id&&p.flowGenerated.sourceObjectId===o.id));
    // Layout must not plan against the display-clamped Region when the stored
    // frame would be rejected by the editor's commit-time geometry guard.
    const rawBlock=page?.visualObjects?.find(o=>o.id===block.id&&o.type==='block');
    if(rawBlock&&!ge13PaperValid(doc,rawBlock))
      throw Error('هندسهٔ خام Region از محدودهٔ صفحه خارج است؛ ابتدا موقعیت یا اندازهٔ Region را اصلاح کنید.');
    const advanced=config?.includeRegions===true||config?.fitTextHeight===true;
    if(locked(block)||group(block)||advanced&&(!page||!scope||page.locked||page.contentLocked||V.textFlow?.hasRecovery?.(page)))
      throw Error('Region، مالک صفحه یا رابطهٔ Text Flow برای این چیدمان مجاز نیست.');
    const entries=children.map(o=>({...o,locked:locked(o)||group(o),
      constraints:o.type==='block'?{minW:o.w,maxW:o.w,minH:o.h,maxH:o.h}:o.geLayoutLimits}));
    let result=ge06Math.plan(block,entries,config);
    const byId=new Map(children.map(o=>[o.id,o])),entryById=new Map(entries.map(o=>[o.id,o]));
    if(config?.fitTextHeight===true){
      const textRects=result.rects.filter(r=>byId.get(r.id)?.type==='text');
      if(textRects.length>100)throw Error('حداکثر ۱۰۰ کادر متن در یک طرح اندازه‌گیری می‌شود؛ Region را تقسیم کنید.');
      for(const rect of textRects){
        const o=byId.get(rect.id),entry=entryById.get(rect.id),limits=o.geLayoutLimits||{};
        if(o.sourceTextLayout||protectedText(o)||o.aspectRatioLocked)
          throw Error('تنظیم ارتفاع متن برداری، جریان مستقل یا نسبت ثابت مجاز نیست: '+(o.name||o.id));
        const probe=V.textTypography.measureFrame({...o,w:rect.w},doc.style,o.geTextRuns||[]);
        let needed;
        try{needed=probe.requiredHeight(String(o.text??''));}finally{probe.dispose();}
        if(needed>(limits.maxH??100000))throw Error('ارتفاع لازم از حداکثر مجاز بیشتر است: '+(o.name||o.id));
        entry.constraints={...limits,minH:Math.max(limits.minH??1,needed)};
        entry.desiredH=Math.max(limits.minH??1,needed);
      }
      result=ge06Math.plan(block,entries,config);
    }
    const overflow=new Set(result.overflow),blocked=result.blocked.slice(),changes=[];
    const valid=(o,g,parent)=>ge13SizeValid(o,{...o,...g})&&
      v98BoundsValid({type:o.origin,id:o.ownerId},doc,{...o,...g},parent);
    const descendants=new Map();
    for(const o of local)if(o.blockId){
      if(!descendants.has(o.blockId))descendants.set(o.blockId,[]);
      descendants.get(o.blockId).push(o);
    }
    const planned=new Set();
    function add(o,g){
      if(planned.has(o.id))throw Error('عضو تکراری در طرح Region.');
      planned.add(o.id);changes.push([o,g]);
    }
    function rigidDescendants(parent,geometry,dx,dy,rootId,seen){
      if(seen.has(parent.id))throw Error('چرخهٔ Region.');
      seen.add(parent.id);
      for(const child of descendants.get(parent.id)||[]){
        if(seen.has(child.id))throw Error('چرخهٔ Region.');
        const g={x:child.x+dx,y:child.y+dy,w:child.w,h:child.h};
        if(locked(child)||group(child)||protectedText(child)){
          blocked.push({id:child.id,reason:'nested-protected'});overflow.add(rootId);continue;
        }
        if(!valid(child,g,geometry)){overflow.add(rootId);continue;}
        add(child,g);
        if(child.type==='block')rigidDescendants(child,g,dx,dy,rootId,seen);
      }
      seen.delete(parent.id);
    }
    for(const rect of result.rects){
      const o=byId.get(rect.id),g={x:block.x+rect.x,y:block.y+rect.y,w:rect.w,h:rect.h};
      if(!valid(o,g,block)||o.aspectRatioLocked&&Math.abs(g.w/o.w-g.h/o.h)>1e-5)overflow.add(o.id);
      if(protectedText(o)&&Object.keys(g).some(k=>g[k]!==o[k]))
        blocked.push({id:o.id,reason:'text-flow-protected'});
      add(o,g);
      if(o.type==='block'&&!overflow.has(o.id)&&(g.x!==o.x||g.y!==o.y))
        rigidDescendants(o,g,g.x-o.x,g.y-o.y,o.id,new Set([block.id]));
    }
    return {...result,config:{...result.config,...(config?.reactive?{reactive:true}:{}),
      ...(config?.includeRegions?{includeRegions:true}:{}),...(config?.fitTextHeight?{fitTextHeight:true}:{})},
      overflow,blocked,changes,byId};
  }};
  function ge06Reactive(c,before,styleId=null){
    const page=record(c),list=page?.visualObjects;
    if(!list||page.flowGenerated||V.textFlow?.hasRecovery?.(page)||locked(c)||catalogContext(c)||V.saveBlocked||V.saveError||
       !list.some(o=>o.type==='block'&&o.geAutoLayout?.reactive))return [];
    const old=before?.objects||[],previous=ge13Graph(old),current=ge13Graph(list);
    if(!previous.unique||!current.unique)throw Error('شناسهٔ تکراری در Auto Layout.');
    const watched=o=>[o.x,o.y,o.w,o.h,o.text,o.flowFullText,o.blockId,o.groupId,o.rotation,o.flipH,o.flipV,o.transformPivot,
      o.aspectRatioLocked,o.styleId,o.fontFamily,o.fontSize,o.fontWeight,o.fontStyle,o.lineHeight,o.direction,o.textAlign,
      o.geTextRuns,o.geTypography,o.borderWidth,o.geLayoutLimits,o.geAutoLayout];
    const dirty=new Set();
    function mark(o,graph){
      if(!o)return;
      if(o.type==='block')dirty.add(o.id);
      const parents=ge13Ancestors(o,[],graph);
      if(parents)parents.forEach(p=>dirty.add(p.id));
    }
    if(styleId){
      for(const o of list)if(o.type==='text'&&o.styleId===styleId&&current.byId.get(o.blockId)?.geAutoLayout?.fitTextHeight)dirty.add(o.blockId);
    }else{
      for(const o of list){
        const prior=previous.byId.get(o.id);
        if(!prior||JSON.stringify(watched(o))!==JSON.stringify(watched(prior))){mark(o,current);mark(prior,previous);}
      }
      for(const o of old)if(!current.byId.has(o.id))mark(o,previous);
      const styles=V.pageScene?.getStyles(page)||{};
      if(JSON.stringify(styles)!==JSON.stringify(before?.styles||{})){
        for(const o of list)if(o.type==='block'&&o.geAutoLayout?.reactive&&o.geAutoLayout.fitTextHeight)dirty.add(o.id);
      }
    }
    if(!dirty.size)return [];
    const doc=V.resolvePage(page,{nspScope:geOwner(c)}),virtual={...doc,objects:doc.objects.map(o=>({...o}))},pending=new Map();
    const graph=ge13Graph(virtual.objects),rootList=virtual.objects.filter(o=>o.type==='block'&&o.geAutoLayout?.reactive);
    try{
      const depth=o=>{const parents=ge13Ancestors(o,[],graph);if(!parents)throw Error('چرخه یا والد نامعتبر Region');return parents.length;};
      // Sort only valid trees; unrelated malformed legacy regions must not block a valid edit.
      const validRoots=rootList.filter(o=>{const p=ge13Ancestors(o,[],graph);if(!p&&dirty.has(o.id))throw Error('والد نامعتبر Region');return !!p;});
      validRoots.sort((a,b)=>depth(a)-depth(b));
      for(const block of validRoots){
        if(!dirty.has(block.id))continue;
        if(block.locked)throw Error('Region قفل است.');
        const children=ge06Children(c,block,virtual,block.geAutoLayout);
        const plan=V.geLayout.validate(virtual,block,children,block.geAutoLayout,{page,scope:geOwner(c)});
        if(plan.blocked.length||plan.overflow.size)throw Error('طرح سرریز یا عضو محافظت‌شده دارد.');
        for(const [o,g] of plan.changes){
          if(Object.keys(g).some(k=>Math.abs(o[k]-g[k])>.001)){
            // Geometry of a moved child Region can affect its own opted-in layout.
            if(o.type==='block')dirty.add(o.id);
            pending.set(o.id,g);Object.assign(o,g);
          }
        }
      }
    }catch(error){
      if(styleId)throw error;
      // A deliberate edit remains possible, e.g. to fix a previously overfull layout.
      // No partial automatic geometry from the failed detached plan is committed.
      V.geLayout.lastIssue={pageId:c.id,portfolioId:c.portfolioId||state.activePortfolioId,message:String(error.message||error)};
      return [];
    }
    V.geLayout.lastIssue=null;
    const result=[];
    for(const o of list){const g=pending.get(o.id);if(!g)continue;
      const reflow=o.type==='text'&&(o.w!==g.w||o.h!==g.h);Object.assign(o,g);if(reflow)result.push(o.id);
    }
    return result;
  }
  V.geLayout.applyStylePage=async function(c,id){
    const p=record(c),owner=state;
    if(!p||locked(c)||catalogContext(c)||V.textFlow?.hasRecovery?.(p)||!v329CanMutate())return 'blocked';
    const before=objectSnapshot(c);
    try{
      ge06Reactive(c,before,id);
      ge13CheckMutation(c,before);
    }catch(error){restoreObjects(c,before);return 'blocked';}
    const after=objectSnapshot(c);
    if(v91ContentSnapshot(before)===v91ContentSnapshot(after))return 'unchanged';
    const pageScope=[owner.activeWorkspaceId,c.portfolioId||owner.activePortfolioId,p];
    if(!await v329PersistChange(owner,()=>restoreObjects(c,before),{pageScope}))return 'unconfirmed';
    await v329AfterCommit(owner,()=>{
      const h=history(c);
      const entry=ge11HistoryEntry(before,h.past[h.past.length-1],'بازآرایی ارتفاع متن با استایل مرکزی');
      ge20Remember(entry,after);
      h.past.push(entry);if(h.past.length>100)h.past.shift();h.future=[];
    });
    return 'committed';
  };
  function ge06Preview(c,block,result){
    const surface=document.querySelector('[data-v13-canvas-host] [data-v13-surface]');
    if(!surface)return;
    surface.querySelector('[data-ge06-preview]')?.remove();
    if(result.blocked.length||result.overflow.size)return;
    const node=document.createElement('div');node.className='ge06-preview no-print';node.dataset.ge06Preview='';node.setAttribute('aria-hidden','true');
    for(const [o,g] of result.changes){
      if(result.overflow.has(o.id))continue;
      const box=document.createElement('div');box.title=o.name||o.id;
      Object.assign(box.style,{left:g.x+'px',top:g.y+'px',width:g.w+'px',height:g.h+'px'});node.append(box);
    }
    surface.append(node);
  }
  async function ge06Continue(c,block,children,first){
    if(first.config.includeRegions||block.blockId||children.some(o=>o.type==='block')||documentFor(c).objects.some(o=>o.type==='block'&&o.blockId===block.id&&ownObject(c,o)))
      throw Error('کپی سرریز Region تودرتو مجاز نیست؛ ابتدا چیدمان را در صفحهٔ اصلی تعیین تکلیف کنید.');
    if(first.blocked.length||!first.overflow.size||ge06Busy.has(state)||V.saveBlocked||V.saveError||V.persistencePending)return false;
    const owner=state,page=record(c),portfolio=geOwner(c),portfolioId=state.activePortfolioId,saved=JSON.stringify(page),
      styles=JSON.stringify(owner.styleLibrary||[]),ids=new Set(first.overflow),created=[];
    const belongs=()=>owner===state&&E.current&&key(E.current)===key(c)&&
      owner.activePortfolioId===portfolioId&&geOwner(c)===portfolio&&record(c)===page&&JSON.stringify(page)===saved&&JSON.stringify(owner.styleLibrary||[])===styles;
    if(!page||page.flowGenerated||V.textFlow?.hasRecovery?.(page)||!belongs())return false;
    let pending=children.filter(o=>ids.has(o.id));
    if(pending.some(o=>o.flowFullText!=null||o.flowContinuationId||o.flowId||(geOwner(c)?.pages||[]).some(p=>p.flowGenerated?.sourcePageId===page.id&&p.flowGenerated.sourceObjectId===o.id)))
      throw Error('عضوِ یک جریان متن مستقل باید پیش از کپی سرریز تعیین تکلیف شود.');
    for(let i=0;pending.length;i++){
      if(i>=24)throw Error('این سرریز به بیش از ۲۴ صفحه نیاز دارد؛ کادر یا قیود را اصلاح کنید.');
      const plan=ge06Propose(c,block,pending,first.config);
      if(plan.blocked.length)throw Error('طرح صفحهٔ ادامه دارای عضو محافظت‌شده است.');
      const accepted=plan.changes.filter(([o])=>!plan.overflow.has(o.id));
      if(!accepted.length)throw Error('حداقل یک عضو حتی در صفحهٔ ادامه جا نمی‌شود؛ هیچ صفحه‌ای ایجاد نشد.');
      const data=new Map(accepted.map(([o,g])=>[o.id,g])),needed=new Set([block.id,...data.keys()]);
      const seed={...page,title:String(page.title||'صفحه')+' — کپی ادامه '+(i+1),body:'',image:'',chartLabels:'',chartValues:'',
       visualObjects:(page.visualObjects||[]).filter(o=>needed.has(o.id)).map(o=>({...o,...data.get(o.id),...(o.id===block.id?{geAutoLayout:first.config}:{})})),
       objectOrder:(page.objectOrder||[]).filter(token=>{try{return needed.has(JSON.parse(token)[2]);}catch{return false;}})};
      delete seed.snapshot;delete seed.designGuides;
      created.push(v100CloneScene(seed));
      pending=pending.filter(o=>!data.has(o.id));
    }
    if(!confirm(created.length+' صفحهٔ مستقل برای کپی سرریز ایجاد شود؟ اصل صفحه بدون تغییر می‌ماند؛ محتوا ممکن است در هر دو صفحه چاپ شود.'))return false;
    ge06Busy.add(owner);
    try{
      if(!await v117EnsurePagePersisted(c)||!belongs())return false;
      const before=owner.pages,at=before.indexOf(page);
      if(at<0)return false;
      const added=new Set(created.map(p=>p.id));
      const next=[...before.slice(0,at+1),...created,...before.slice(at+1)];
       if(!await V.gePageTxn(c,before,next,'کپی صریح سرریز Auto Layout'))return false;
      // V342: gePageTxn consumed its own durable receipt; later global flush is not that result.
      return v329AfterCommit(owner,()=>{
        if(owner.activePortfolioId!==portfolioId||geOwner(c)!==portfolio||portfolio.pages!==next||owner.pages!==next)throw Error('دامنهٔ صفحات ثبت‌شده تغییر کرده است.');
        if(owner.pages.some(p=>added.has(p.id)))v275TrackSession(c,true);
        render();
      });
    }finally{ge06Busy.delete(owner);}
  }
  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-ge06-action]'),panel=button?.closest('[data-ge06-panel]'),c=E.current;
    if(!button||button.disabled||!panel||!c||E.drag||E.inline||locked(c)||ge06Busy.has(state))return;
    const selected=currentObject(c),result=panel.querySelector('[data-ge06-result]');
    if(!selected||selected.id!==panel.dataset.ge06Id||objectLocked(c,selected)||!ownObject(c,selected)||catalogContext(c))return;
    event.preventDefault();event.stopPropagation();
    try{
      const fields=ge06Read(panel),action=button.dataset.ge06Action;
      document.querySelector('[data-v13-canvas-host] [data-ge06-preview]')?.remove();
      if(action==='limits'){
        const limits=vGe06LayoutLimits(Object.fromEntries(Object.entries(fields).filter(([,v])=>v!==undefined)));
        const before=objectSnapshot(c),raw=objects(c,true).find(o=>o.id===selected.id);
        if(!raw)return;
        if(Object.keys(limits).length)raw.geLayoutLimits=limits;else delete raw.geLayoutLimits;
        before.__v96Title='قیود عضو Auto Layout';commit(c,before,false);return;
      }
      if(selected.type!=='block')return;
      const {top,right,bottom,left,...options}=fields;
      const config=vGe06LayoutConfig({...options,padding:{top:top??0,right:right??0,bottom:bottom??0,left:left??0}});
      const children=ge06Children(c,selected,documentFor(c),config);
      const plan=ge06Propose(c,selected,children,config);
      if(result)result.textContent=children.length+' عضو · '+plan.overflow.size+' سرریز · '+plan.blocked.length+' عضو قفل، چرخیده یا گروهی';
      if(action==='preview'){ge06Preview(c,selected,plan);return;}
      if(action==='continue'){await ge06Continue(c,selected,children,plan);return;}
      if(action!=='apply'||plan.blocked.length||plan.overflow.size||V.saveBlocked||V.saveError||V.persistencePending)return;
      const before=objectSnapshot(c);
      if(!writeObjectValues(c,selected,{geAutoLayout:plan.config})||
         !plan.changes.every(([o,g])=>writeObjectValues(c,o,g))){restoreObjects(c,before);render();return;}
      before.__v96Title='اعمال Auto Layout';before.__ge06Explicit=true;
      if(commit(c,before,true))plan.changes.filter(([o,g])=>o.type==='text'&&(g.w!==o.w||g.h!==o.h))
        .forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
    }catch(error){if(result?.isConnected)result.textContent=String(error.message||error);else alert(String(error.message||error));}
  },true);

  function gePaintPanel(c,o,off){
    if(!ownObject(c,o)||o.sourceTextLayout||!['shape','circle','line','text','vectorPath'].includes(o.type))return '';
    const g=o.gePaint||{kind:'linear',a:'#087b80',b:'#f7931e',angle:90,channel:o.type==='line'?'stroke':'fill'};
    const d=off?'disabled':'',selected=(a,b)=>a===b?'selected':'';
    return '<details class="no-print" data-ge-paint="'+html(o.id)+'"><summary>Gradient عنصر</summary>'+
      '<label>نوع <select data-ge-paint-field="kind" '+d+'><option '+selected(g.kind,'linear')+'>linear</option><option '+selected(g.kind,'radial')+'>radial</option></select></label>'+
      (o.type==='vectorPath'?'<label>مسیر <select data-ge-paint-field="channel" '+d+'><option '+selected(g.channel,'fill')+'>fill</option><option '+selected(g.channel,'stroke')+'>stroke</option></select></label>':'')+
      '<label>رنگ اول <input type="color" data-ge-paint-field="a" value="'+html(g.a)+'" '+d+'></label>'+
      '<label>رنگ دوم <input type="color" data-ge-paint-field="b" value="'+html(g.b)+'" '+d+'></label>'+
      '<label>زاویه <input type="number" min="-360" max="360" data-ge-paint-field="angle" value="'+g.angle+'" '+d+'></label>'+
      '<button type="button" class="btn" data-ge-paint-action="apply" '+d+'>اعمال</button> '+
      '<button type="button" class="btn" data-ge-paint-action="clear" '+d+'>حذف Gradient</button></details>';
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-ge-paint-action]'),c=E.current,o=currentObject(c);
    if(!button||button.disabled||!o||!ownObject(c,o)||locked(c)||objectLocked(c,o)||E.drag||E.inline)return;
    const panel=button.closest('[data-ge-paint]');
    if(panel?.dataset.gePaint!==o.id)return;
    const before=objectSnapshot(c),raw=objects(c,true).find(x=>x.id===o.id),read=k=>panel.querySelector('[data-ge-paint-field="'+k+'"]');
    if(!raw)return;
    try{
      if(button.dataset.gePaintAction==='clear')delete raw.gePaint;
      else raw.gePaint=window.NSPIllustrator.graphicGradient({kind:read('kind').value,a:read('a').value,b:read('b').value,
       angle:read('angle').valueAsNumber,channel:read('channel')?.value||(o.type==='line'?'stroke':'fill')});
      commit(c,before,true);
    }catch(error){alert(String(error.message||error));}
  });
  function ge12RecoveryPanel(c){
    const p=record(c);
    if(c?.type!=='page'||catalogContext(c)||!V.textFlow?.hasRecovery?.(p))return '';
    return '<fieldset class="no-print"><legend>حفاظت صفحات ادامه</legend><p class="muted">این صفحه رابطه یا نشانگر ادامه دارد. بازیابی فقط رابطه را جدا می‌کند؛ هیچ متن یا تصویری حذف نمی‌شود.</p>'+
      '<button type="button" class="btn" data-v13-action="recover-text-flow" '+(locked(c)?'disabled':'')+'>حفظ مستقل صفحات مرتبط / بازیابی صفحه یتیم</button></fieldset>';
  }
  let activePropertyTab='general';
  function objectPropertyTabs(){
    return '<div class="object-property-tabs" role="tablist" aria-label="ویژگی‌های عنصر">'+
      [['general','عمومی'],['specific','اختصاصی']].map(([key,title])=>
        '<button type="button" id="object-tab-'+key+'" role="tab" data-property-tab="'+key+'" aria-controls="object-panel-'+key+
        '" aria-selected="'+(activePropertyTab===key)+'" tabindex="'+(activePropertyTab===key?0:-1)+'">'+title+'</button>').join('')+'</div>';
  }
  function propertyTabPanel(key){
    return '<section class="object-property-grid" id="object-panel-'+key+'" role="tabpanel" aria-labelledby="object-tab-'+key+'"'+
      (activePropertyTab===key?'':' hidden')+'>';
  }
  function activatePropertyTab(button){
    const inspector=button.closest('.object-inspector');
    activePropertyTab=button.dataset.propertyTab;
    for(const tab of inspector.querySelectorAll('[data-property-tab]')){
      const active=tab===button;
      tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
      inspector.querySelector('#'+tab.getAttribute('aria-controls')).hidden=!active;
    }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('.object-property-tabs [data-property-tab]');
    if(button)activatePropertyTab(button);
  });
  document.addEventListener('keydown',event=>{
    const button=event.target.closest?.('.object-property-tabs [data-property-tab]');
    if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    const tabs=button.parentElement.querySelectorAll('[data-property-tab]');
    const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs[1]:button===tabs[0]?tabs[1]:tabs[0];
    event.preventDefault();activatePropertyTab(next);next.focus();
  });
  function propertyPanel(c) {
    const o=currentObject(c);if(!o)return '<p class="muted">صفحه یا یک عنصر را انتخاب کنید.</p>';
    const off=locked(c)||objectLocked(c,o),disabled=off?'disabled':'';
    const labelFor=(title,property)=>'<div class="v18-property-label">'+(property?
      '<label for="object-prop-'+property+'">'+title+'</label>':'<span>'+title+'</span>')+'</div>';
    const input=(title,property,value,type)=>labelFor(title,property)+'<input id="object-prop-'+property+'" data-v13-property="'+property+'" type="'+(type||'text')+'" value="'+html(value)+'" '+disabled+'>';
    const geometry=geometryPropertyPairs((key,name)=>'<input type="number" dir="ltr" data-v13-property="'+key+
      '" aria-label="'+name+' (px)" value="'+html(o[key])+'" '+disabled+'>');
    let out='<div class="object-inspector">'+objectPropertyTabs()+propertyTabPanel('general')+ge12RecoveryPanel(c);
    out+=input('نام عنصر','name',o.name,'text')+
      '<h4>مکان و اندازه <small>(px)</small></h4>'+
      geometry;
    const v98Pivots=[['center','مرکز'],['top-left','بالا چپ'],['top-center','بالا وسط'],['top-right','بالا راست'],['middle-left','میانه چپ'],['middle-right','میانه راست'],['bottom-left','پایین چپ'],['bottom-center','پایین وسط'],['bottom-right','پایین راست']];
    out+='<fieldset class="v98-transform-panel"><legend>تبدیل (Transform)</legend>'+
      '<label class="v13-check"><input type="checkbox" data-v13-property="aspectRatioLocked" '+(o.aspectRatioLocked===true?'checked':'')+' '+disabled+'> قفل تناسب عرض/ارتفاع</label>';
    if(o.type!=='block'){
      out+='<label>چرخش (درجه؛ ۳۶۰- تا ۳۶۰)</label><input type="number" data-v13-property="rotation" min="-360" max="360" step="1" value="'+html(Number(o.rotation)||0)+'" '+disabled+'>'+
        '<label class="v13-check"><input type="checkbox" data-v13-property="flipH" '+(o.flipH===true?'checked':'')+' '+disabled+'> قرینهٔ افقی</label>'+
        '<label class="v13-check"><input type="checkbox" data-v13-property="flipV" '+(o.flipV===true?'checked':'')+' '+disabled+'> قرینهٔ عمودی</label>'+
        '<label>مبدأ چرخش و قرینه‌سازی</label><select data-v13-property="transformPivot" '+disabled+'>'+v98Pivots.map(([id,name])=>'<option value="'+id+'" '+((o.transformPivot||'center')===id?'selected':'')+'>'+name+'</option>').join('')+'</select>'+
        '<p class="muted">دستگیره‌ها در محور محلی عنصر عمل می‌کنند؛ ضلع مقابل ثابت است. Ctrl/Cmd تغییر اندازه را نسبت به مرکز انجام می‌دهد.</p>';
    }
    out+='</fieldset>'+ge06Panel(c,o,off);
    if(o.vectorClips?.length)out+='<label><input type="checkbox" data-v13-property="vectorClipEnabled" '+(o.vectorClipEnabled!==false?'checked':'')+' '+disabled+'> حفظ برش برداری اصل طراحی</label>';
    if(o.once)out+='<p class="muted">Once: این عنصر فقط متعلق به صفحهٔ فعلی است؛ فقط در همین صفحه ذخیره می‌شود و با حذف صفحه حذف می‌شود.</p>';
    if(!off){
      const local=documentFor(c).objects.filter(x=>ownObject(c,x));
      const descendants=o.type==='block'?ge13Subtree(o,local):[];
      const excluded=new Set([o.id,...(descendants||[]).map(x=>x.id)]);
      const blocks=descendants===null?[]:local.filter(b=>b.type==='block'&&!excluded.has(b.id)&&!objectLocked(c,b));
      if(blocks.length)out+='<label>بلوک والد</label><select data-v89-parent><option value="">بدون بلوک</option>'+blocks.map(b=>'<option value="'+html(b.id)+'" '+(o.blockId===b.id?'selected':'')+'>'+html(b.name||'Block')+'</option>').join('')+'</select>';
      if(o.blockId)out+='<p class="muted">والد Region تودرتو فقط با فرمان صریح تغییر می‌کند؛ عضو عادی هنگام خروج از کادر ممکن است مستقل شود.</p><button type="button" class="btn" data-v13-action="detach-block">خروج از Region Block</button>';
    }
    out+='</section>'+propertyTabPanel('specific')+ge07ParagraphPanel(c,o,off)+gePaintPanel(c,o,off);
    if(o.type==='text'){
      out+='<button type="button" class="btn v228-flow-button" data-v13-action="reflow-text" '+disabled+'>تقسیم / بازآرایی متن بین صفحات</button>'+
        '<p class="muted">پس از ثبت ویرایش، متن بلند به صفحات ادامه تقسیم می‌شود. متن کامل در مبدأ محفوظ است.</p>';
      if(V.textFlow?.needsResume?.(c,o.id))out+='<p class="muted">متن کامل بدون ادامهٔ متصل است. برای جلوگیری از تکرار ناخواسته، تقسیم تازه فقط با فرمان صریح بالا انجام می‌شود.</p>';
      if(V.textFlow?.hasContinuations?.(c,o.id)){
        out+='<button type="button" class="btn" data-v13-action="detach-text-flow" '+disabled+'>حفظ صفحات ادامه به‌صورت مستقل</button>';
      }
      const linked=v93FindStyle(o.styleId),available=v93Styles();
      out+='<label>استایل مرکزی متن</label><select data-v93-link '+disabled+'>'+
       '<option value="" '+(!linked?'selected':'')+'>بدون استایل (ویژگی‌های مستقل)</option>'+
       available.map(st=>'<option value="'+html(st.id)+'" '+(linked?.id===st.id?'selected':'')+'>'+html(st.name)+'</option>').join('')+'</select>';
      if(o.styleId&&!linked)out+='<p class="muted">استایل پیدا نشد؛ ظاهر مستقل عنصر محفوظ است.</p>';
      if(linked)out+='<p class="muted">فونت، اندازه، ضخامت و رنگ از استایل مشترک «'+html(linked.name)+'» می‌آیند. برای تغییر دستی ابتدا استایل را جدا کنید.</p>';
      const styleDisabled=linked?'disabled':disabled;
      const doc=documentFor(c);
      const effectiveFont=linked?.fontFamily||o.fontFamily||doc.style.font||'Tahoma';
      const fontOptions=[...new Set([effectiveFont,...window.NspSystemFonts.families(),...fonts])];
      const sizes=[8,9,10,11,12,14,16,18,20,22,24,26,28,30,32,36,40,48,56,64,72,96,120,144,200];
      out+=labelFor('متن روی بوم')+'<p class="muted">برای ویرایش متن، روی نوشتهٔ بوم دوبار کلیک کنید.</p>';
      out+='<div class="object-font-fields"><div>'+labelFor('فونت','fontFamily')+'<select id="object-prop-fontFamily" data-v13-property="fontFamily" aria-label="فونت متن" '+styleDisabled+'>'+
        ('<option value="" '+(!linked&&!o.fontFamily?'selected':'')+'>از صفحه ('+html(doc.style.font||'Tahoma')+')</option>')+
        fontOptions.map(f=>'<option value="'+html(f)+'" '+((linked?effectiveFont:o.fontFamily)===f?'selected':'')+'>'+html(f)+'</option>').join('')+'</select>'+window.NspFontPicker.button(!!styleDisabled)+'</div>'+
        '<div>'+labelFor('اندازه (px)','fontSize')+'<input type="number" min="6" max="200" step="1" list="v20-font-sizes" id="object-prop-fontSize" data-v13-property="fontSize" aria-label="اندازهٔ فونت؛ انتخاب از فهرست یا ورود عدد" value="'+Number(linked?.fontSize||o.fontSize||20)+'" '+styleDisabled+'><datalist id="v20-font-sizes">'+sizes.map(n=>'<option value="'+n+'"></option>').join('')+'</datalist></div></div>';
      out+=labelFor('منبع رنگ متن','colorSource')+'<select id="object-prop-colorSource" data-v13-property="colorSource" '+styleDisabled+'><option value="template" '+(o.colorSource==='template'?'selected':'')+'>رنگ متنِ صفحه</option><option value="custom" '+(o.colorSource!=='template'?'selected':'')+'>رنگ همین متن</option></select>';
      out+=labelFor('رنگ متن','color')+'<input type="color" id="object-prop-color" data-v13-property="color" value="'+html(linked?.color||(o.colorSource==='template'?(doc.style.textColor||'#152638'):(o.color||'#152638')))+'" '+styleDisabled+'>';
      const alignment=(property,title,items,current)=>labelFor(title)+'<div class="v20-segmented" role="group" aria-label="'+title+'">'+items.map(a=>'<label class="v20-segment"><input type="radio" name="v20-'+property+'" data-v13-property="'+property+'" value="'+a[0]+'" '+(current===a[0]?'checked':'')+' '+disabled+'><span>'+a[1]+'</span></label>').join('')+'</div>';
      out+=alignment('textAlign','چینش افقی',[['right','راست'],['center','وسط'],['left','چپ'],['justify','تراز دوطرفه']],o.textAlign||'right');
      out+=alignment('direction','جهت نوشتار',[['rtl','راست به چپ'],['ltr','چپ به راست']],o.direction||'rtl');
      out+=alignment('verticalAlign','چینش عمودی',[['top','بالا'],['middle','میانه'],['bottom','پایین']],o.verticalAlign||'top');
    }else if(o.type==='pageNumber'){
      out+='<p class="muted">شمارهٔ صفحه از ترتیب واقعی صفحات همین پورتفولیو محاسبه می‌شود و در پیش‌نمایش و PDF یکسان است.</p>';
      out+='<label class="v13-check"><input type="checkbox" data-v13-property="showOnFirstPage" '+(o.showOnFirstPage===true?'checked':'')+' '+disabled+'> Show on First Page — نمایش در صفحه اول</label>';
      out+=input('اندازه فونت (px)','fontSize',o.fontSize||18,'number');
      out+=input('رنگ شماره صفحه','color',o.color||'#152638','color');
      const numberPick=(label,k,choices,value)=>'<label>'+label+'</label><select data-v13-property="'+k+'" '+disabled+'>'+choices.map(([v,t])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+t+'</option>').join('')+'</select>';
      out+=numberPick('Number Format','pageNumberDigits',[['en','English — 123'],['fa','Persian — ۱۲۳']],o.pageNumberDigits||'en');
      out+=numberPick('Position','pageNumberPosition',[['free','Free / existing'],['top-left','Top Left'],['top-center','Top Center'],['top-right','Top Right'],['bottom-left','Bottom Left'],['bottom-center','Bottom Center'],['bottom-right','Bottom Right']],o.pageNumberPosition||'free');
      out+=numberPick('Shape','pageNumberShape',Object.entries(v20PageNumberShapes),o.pageNumberShape||'plain');
      out+=input('Shape Color','pageNumberShapeColor',o.pageNumberShapeColor||'#202020','color');
      out+=input('Edge Margin (px)','pageNumberMargin',o.pageNumberMargin??12,'number');
      out+='<label>چینش افقی</label><select data-v13-property="textAlign" '+disabled+'>'+[['right','راست'],['center','وسط'],['left','چپ']].map(([value,title])=>'<option value="'+value+'" '+((o.textAlign||'center')===value?'selected':'')+'>'+title+'</option>').join('')+'</select>';
    }else if(o.type==='image'){
      out+=V.nsp?.imagePanel(o,off)||'';out+=V.media.properties(o,off);
      const part=V.media.selectedPart(o),tiled=V.media.isTiled(o);
      const hasImage=!!(part?.assetId||part?.src||part?.image||part?.dataUrl);
      if(!o.nspBinding)out+=labelFor('فایل تصویر')+'<p class="muted" data-v18-image-status style="overflow-wrap:anywhere">'+html(hasImage?(part.imageFileName||o.imageFileName||'تصویر انتخاب شده است.'):'هنوز تصویری انتخاب نشده است.')+'</p><button type="button" class="btn primary" data-v13-action="choose-object-image" '+disabled+'>'+(hasImage?'تعویض تصویر':'انتخاب تصویر')+'</button><p class="muted">تعویض از کتابخانه فقط مرجع فایل تصویر را تغییر می‌دهد؛ کادر، Crop، ماسک، سایه، حاشیه و افکت‌ها حفظ می‌شوند. نسبت متفاوت به‌صورت پیش‌فرض کادر را با Fill پر می‌کند.</p>'+labelFor('نمایش تصویر در کادر','objectFit')+'<select id="object-prop-objectFit" '+(tiled?'onchange="V13.media.fit(this.value)"':'data-v13-property="objectFit"')+' '+disabled+'>'+[['contain','نمایش کامل — Fit'],['fill','کشیده — Stretch'],['none','مقیاس اصلی — Center'],['cover','پرکردن کادر — Fill']].map(a=>'<option value="'+a[0]+'" '+((part.objectFit||'contain')===a[0]?'selected':'')+'>'+a[1]+'</option>').join('')+'</select>';
    }else if(o.type==='block'){
      out+='<label>تغییر اندازهٔ بلوک</label><select data-v13-property="blockResizeMode" '+disabled+'><option value="frame" '+(o.blockResizeMode!=='proportional'?'selected':'')+'>فقط کادر</option><option value="proportional" '+(o.blockResizeMode==='proportional'?'selected':'')+'>کادر و اعضا به‌تناسب</option></select>';
      out+='<div class="v89-block-tools"><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="text" '+disabled+'>+ متن</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="image" '+disabled+'>+ تصویر</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="shape" '+disabled+'>+ مستطیل</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="block" '+disabled+'>+ Region فرزند</button></div>';
    }else if(o.type==='line'){
      out+=input('رنگ خط','strokeColor',o.strokeColor||(o.background&&o.background!=='transparent'?o.background:'#000000'),'color');
      out+='<div class="v13-number-grid"><div>'+labelFor('نوع خط','strokeStyle')+'<select id="object-prop-strokeStyle" data-v13-property="strokeStyle" '+disabled+'>'+[['solid','پیوسته'],['dashed','خط‌چین'],['dotted','نقطه‌چین']].map(a=>'<option value="'+a[0]+'" '+((o.strokeStyle||'solid')===a[0]?'selected':'')+'>'+a[1]+'</option>').join('')+'</select></div><div>'+labelFor('ضخامت (px)','strokeWidth')+'<input type="number" min="1" max="50" step="1" id="object-prop-strokeWidth" data-v13-property="strokeWidth" value="'+Number(o.strokeWidth||Math.min(50,o.h)||1)+'" '+disabled+'></div></div>';
    }else if(o.type==='ourWebsite'){
      out+=window.NspWebsite.panel(o,off);
    }else if(o.type==='iranResume'||o.type==='worldResume'){
      out+=window.NspResumeMap.panel(o,off,V.nsp?.pfc?.());
    }else if(o.type==='vectorPath'){
      out+='<button type="button" class="btn" data-nsp-import-svg '+disabled+'>Import SVG</button>';
      if(o.svgData)out+='<p class="muted">SVG برداری · ViewBox: '+html(o.svgData.viewBox.join(' '))+' · رنگ و گروه‌های فایل حفظ شده‌اند.</p>';
      else {
      out+=input('رنگ سطح','background',o.background||'#f7931e','color')+input('رنگ خط','strokeColor',o.strokeColor||'#000000','color')+input('ضخامت خط','strokeWidth',o.strokeWidth||0,'number');
      out+='<label><input type="checkbox" data-v13-property="pathFill" '+(o.pathFill?'checked':'')+' '+disabled+'> سطح رنگی</label><label><input type="checkbox" data-v13-property="pathStroke" '+(o.pathStroke?'checked':'')+' '+disabled+'> خط دور</label>';
      out+='<label>مسیر برداری (SVG path)</label><textarea dir="ltr" rows="5" data-v13-property="pathData" '+disabled+'>'+html(o.pathData||'')+'</textarea><p class="muted">مسیر واردشده از Illustrator مستقل است؛ رنگ، اندازه و جایگاه را می‌توانید تغییر دهید.</p>';
      }
    }else if(o.type==='nspComponent'){out+=V.nsp?.propPanel?.(o,off)||'';}else if(o.type==='custom'){
      const active=(state.customComponents||[]).find(d=>d.id===o.componentId&&!d.nspBase),effective=vGeCommonScene(o).def;
      const revisions=active?[{revision:active.geRevision||1},...(active.geCommonRevisions||[])]:[];
      out+='<p class="muted">'+(o.geCommonPin?'Pinned · v':'Live · v')+html(effective?.geRevision||1)+' — '+html(effective?.name||'تعریف ناموجود')+'</p>';
      if(active&&(!catalogContext(c)||V.editor.catalogDefinitionId?.()&&!V.nsp?.definitionEditor?.isDraft?.())){
       out+='<label>نسخهٔ کامپوننت</label><select data-ge04-component-version '+disabled+'>'+
        revisions.map(v=>'<option value="'+v.revision+'">'+ 'v'+v.revision+(v.capturedAt?' · آرشیو':' · جاری')+'</option>').join('')+'</select>'+
        '<button type="button" class="btn" data-ge04-component-link="pinned" '+disabled+'>سنجاق نسخهٔ انتخابی و وابستگی‌ها</button>'+
        (o.geCommonPin?'<button type="button" class="btn" data-ge04-component-link="live" '+disabled+'>اتصال به نسخه جاری</button>':'');
      }
    }else out+=input('رنگ شکل','background',o.background||'#e4f3f3','color');
    if(o.type==='text'||o.type==='image')out+=input('رنگ پس‌زمینهٔ عنصر','background',o.background&&o.background!=='transparent'?o.background:'#ffffff','color')+'<label class="v13-check"><input type="checkbox" data-v13-object-transparent '+(!o.background||o.background==='transparent'?'checked':'')+' '+disabled+'> پس‌زمینهٔ شفاف</label>'+(o.type==='image'?'<p class="muted">رنگ پس‌زمینه در قسمت‌های شفاف تصویر و فضای خالی کادر دیده می‌شود.</p>':'');
    if(['image','shape','circle'].includes(o.type)){
      const field=(title,k,val,min,max)=>labelFor(title,k)+'<input type="number" id="object-prop-'+k+'" data-v13-property="'+k+'" data-v103-effect-number min="'+min+'" max="'+max+'" step="1" value="'+html(val)+'" '+disabled+'>';
      const pct=Number.isFinite(Number(o.opacity))?Math.round(Math.min(1,Math.max(0,Number(o.opacity)))*100):100;
      out+='<fieldset class="v103-object-effects"><legend>ظاهر و افکت‌ها</legend>';
      out+=field('شفافیت (%)','opacity',pct,0,100);
      out+='<div class="v13-number-grid"><div>'+field('سایه افقی (px)','shadowX',o.shadowX??0,-100,100)+'</div><div>'+field('سایه عمودی (px)','shadowY',o.shadowY??0,-100,100)+'</div><div>'+field('محو سایه (px)','shadowBlur',o.shadowBlur??0,0,100)+'</div><div>'+field('قدرت سایه (%)','shadowStrength',o.shadowStrength??0,0,100)+'</div></div>';
      out+='<div class="v13-number-grid"><div>'+field('ضخامت حاشیه (px)','borderWidth',o.borderWidth??0,0,30)+'</div><div>'+labelFor('رنگ حاشیه','borderColor')+'<input type="color" id="object-prop-borderColor" data-v13-property="borderColor" value="'+html(o.borderColor||'#152638')+'" '+disabled+'></div></div>';
      if(o.type!=='circle')out+=field('گردی گوشه‌ها (px)','cornerRadius',o.cornerRadius??0,0,200);
      else out+='<p class="muted">شکل دایره همیشه گرد است.</p>';
      out+='<p class="muted">افکت‌ها در پیش‌نمایش و مسیر چاپ نیز اعمال می‌شوند؛ PDF باید در ران‌تایم بررسی شود.</p></fieldset>';
    }
    out+='</section>';
    const noOrder=off?'disabled':'';
    out+='<div class="toolbar" data-v18-object-actions><button type="button" class="btn" data-v13-action="toggle-lock" '+(locked(c)?'disabled':'')+'>'+(o.locked?'بازکردن قفل عنصر':'قفل عنصر')+'</button><button type="button" class="btn" data-v13-action="duplicate" '+(!v97CanDuplicate(c)?'disabled':'')+'>تکثیر</button><button type="button" class="btn" data-v13-action="raise" '+noOrder+'>یک لایه جلو</button><button type="button" class="btn" data-v13-action="lower" '+noOrder+'>یک لایه عقب</button><button type="button" class="btn danger" data-v13-action="delete-object" '+disabled+'>'+'حذف'+'</button></div>';
    return out+'</div>';
  }
  function stylePanel(c) {
    const r=record(c),doc=documentFor(c),off=locked(c),disabled=off?'disabled':'';
    const parentName='پیش‌فرض';
    const own=k=>V.pageScene.hasStyle(r,k);
    const row=(k,title,control)=>{
      const changed=own(k);
      return '<div class="v18-root-field" data-v18-style-row="'+k+'"><div class="v18-field-caption"><label for="v18-style-'+k+(k==='orientation'?'-portrait':'')+'">'+title+'</label>'+
        ('<span class="v18-source-badge" data-v18-style-source="'+k+'" data-own="'+changed+'">'+(changed?'اختصاصی':'از '+parentName)+'</span><button type="button" class="v18-inherit-reset" data-v18-reset-style="'+k+'" title="بازگشت '+title+' به '+parentName+'" aria-label="بازگشت '+title+' به '+parentName+'" '+(off||!changed?'disabled':'')+'>↶</button>')+
        '</div>'+control+'</div>';
    };
    const attr=k=>' id="v18-style-'+k+'" data-v18-style-property="'+k+'" '+disabled;
    let out=ge12RecoveryPanel(c);
    out+='<p class="muted v18-inheritance-note">'+(c.type==='page'&&r.locked?'این صفحه قفل است و مقادیر ذخیره‌شدهٔ آن ثابت می‌مانند.':'مقادیر «از '+parentName+'» با منبع به‌روز می‌شوند. تغییر هر گزینه فقط همان ویژگی را اختصاصی می‌کند.')+'</p>';
    const rootFonts=[...new Set([doc.style.font,...window.NspSystemFonts.families(),...fonts])];
    out+=row('font','فونت صفحه','<select'+attr('font')+'>'+rootFonts.map(f=>'<option value="'+html(f)+'" '+(doc.style.font===f?'selected':'')+'>'+html(f)+'</option>').join('')+'</select>'+window.NspFontPicker.button(off));
    const colors=[['background','پس‌زمینه'],['textColor','رنگ متن']];
    colors.forEach(a=>{
      out+=row(a[0],a[1],'<input type="color"'+attr(a[0])+' value="'+html(doc.style[a[0]])+'">');
      if(a[0]==='textColor')out+='<p class="muted v18-field-note">رنگ پایهٔ متن‌های این صفحه.</p>';
      if(a[0]==='accent')out+='<p class="muted v18-field-note">در نشان و سربرگِ چیدمان آمادهٔ صفحه دیده می‌شود.</p>';
    });
    out+='<div class="v13-number-grid">'+[['margin','حاشیهٔ افقی'],['verticalMargin','حاشیهٔ عمودی']].map(a=>row(a[0],a[1],'<input type="number" min="0" max="200"'+attr(a[0])+' value="'+Number(doc.style[a[0]])+'" title="پیکسل">')).join('')+'</div>';
    out+=row('orientation','جهت صفحه','<div class="v20-segmented v20-orientation" role="group" aria-label="جهت صفحه">'+[['portrait','عمودی'],['landscape','افقی']].map(a=>'<label class="v20-segment"><input type="radio" id="v18-style-orientation-'+a[0]+'" name="v20-orientation" data-v18-style-property="orientation" value="'+a[0]+'" '+((doc.style.orientation||'portrait')===a[0]?'checked':'')+' '+disabled+'><span><i class="v20-page-shape '+a[0]+'" aria-hidden="true"></i>'+a[1]+'</span></label>').join('')+'</div>');
    if(c.type==='page'){
      const chosenPaper=V.pageSize(doc.style).paper;
      out+=row('paperSize','اندازه کاغذ','<select'+attr('paperSize')+'>'+['A4','A5','A3'].map(p=>'<option value="'+p+'" '+(chosenPaper===p?'selected':'')+'>'+p+'</option>').join('')+'</select>');
      out+='<p class="muted">'+(off?'طراحی این صفحه قفل است. قفل را از نوار بالای صفحه باز کنید.':'تغییرات این صفحه خودکار ذخیره می‌شوند.')+'</p>';
    }else out+='<p class="muted v18-field-note">تغییرات '+label(c.type)+' را با دکمهٔ ذخیره ثبت کنید.</p>';
    return out;
  }

  function syncRootStyles(c) {
    const controls=document.querySelectorAll('[data-v18-style-property]');
    if(!controls.length)return;
    const r=record(c),doc=documentFor(c);
    const parentName='پیش‌فرض';
    controls.forEach(el=>{
      const k=el.dataset.v18StyleProperty;
      if(el.type==='radio')el.checked=el.value===doc.style[k];else if(document.activeElement!==el)el.value=k==='paperSize'?V.pageSize(doc.style).paper:doc.style[k];
      const own=V.pageScene.hasStyle(r,k);
      const badge=document.querySelector('[data-v18-style-source="'+k+'"]');
      if(badge){badge.textContent=own?'اختصاصی':'از '+parentName;badge.dataset.own=String(own);}
      const reset=document.querySelector('[data-v18-reset-style="'+k+'"]');
      if(reset)reset.disabled=locked(c)||!own;
    });
  }
  function rootStyle(c,k,value,liveElement,reset) {
    if(!c||locked(c)||!V.pageScene.styleKeys.includes(k))return;
    if(['margin','verticalMargin'].includes(k)){
      value=Number(value);if(!Number.isFinite(value))return;value=Math.max(0,Math.min(200,value));
    }
    const before=objectSnapshot(c),r=record(c,true);
    if(reset){if(!V.pageScene.resetStyle(r,k))return;}
    else if(!V.pageScene.setStyle(r,k,value))return;
    const changed=JSON.stringify(before)!==JSON.stringify(objectSnapshot(c));
    if(!changed){if(!liveElement)E.propertyEdit=null;return;}
    const prior=E.propertyEdit;
    const sameEdit=!!liveElement&&prior&&prior.element===liveElement&&prior.context===key(c)&&prior.objectId==='@root'&&prior.property===k&&prior.epoch===E.epoch;
    E.propertyEdit=liveElement?{element:liveElement,context:key(c),objectId:'@root',property:k,epoch:E.epoch}:null;
    if(sameEdit&&ge20CanCoalesce(c,before))return ge20Coalesce(c,before);
    return commit(c,before,false);
  }
  document.addEventListener('input',function(event){
    const el=event.target;
    if(el.matches('input[type="color"][data-v18-style-property]'))rootStyle(E.current,el.dataset.v18StyleProperty,el.value,el,false);
  });
  document.addEventListener('change',function(event){
    const el=event.target;
    if(el.matches('[data-v18-style-property]'))rootStyle(E.current,el.dataset.v18StyleProperty,el.value,null,false);
  });
  document.addEventListener('click',function(event){
    const button=event.target.closest('[data-v18-reset-style]');
    if(button&&!button.disabled)rootStyle(E.current,button.dataset.v18ResetStyle,null,null,true);
  });

  function inspectorTargetName(c) {
    const count=selectedTokens(c).length;if(count>1)return count+' عنصر انتخاب‌شده';
    const layer=selectedLayer(c);if(layer)return 'لایه · '+layer.name;
    const o=currentObject(c),r=record(c);
    if(o)return ({text:'متن',image:'تصویر',pageNumber:'شماره صفحه',line:'خط',shape:'مستطیل',circle:'دایره',block:'بلوک',vectorPath:'مسیر برداری'}[o.type]||'عنصر')+' · '+(o.name||'بدون نام')+(o.once?' (Once)':'');
    return label(c.type)+' · '+(r.name||r.title||'بدون نام');
  }
  function contextPropertyPanel(c) {
    if(dataTarget(c))return '<div class="nsp-data-inspector" data-nsp-inspector></div>';
    return v289ReadPage(c,()=>v289BuildPropertyPanel(c));
  }
  function v289BuildPropertyPanel(c) {
    const body=selectedTokens(c).length>1?multiPropertyPanel(c):currentObject(c)?propertyPanel(c):selectedLayer(c)?layerPropertyPanel(c):stylePanel(c);
    return '<div class="v18-inspector-target"><strong data-v18-inspector-target style="display:block;overflow-wrap:anywhere;margin-bottom:12px">'+html(inspectorTargetName(c))+'</strong></div>'+body;
  }

  function v284SyncToolbar(c){
    if(!c)return;
    const o=currentObject(c),active=!!o&&['text','pageNumber'].includes(o.type),editable=active&&!locked(c)&&!objectLocked(c,o)&&ownObject(c,o);
    document.querySelectorAll('.v13-tools [data-v227-text-format]').forEach(b=>{
      const k=b.dataset.v227TextFormat,current=k==='textAlign'?(o?.textAlign||'right'):k==='verticalAlign'?(o?.verticalAlign||'top'):(o?.direction||'rtl');
      b.disabled=!editable;b.setAttribute('aria-pressed',String(active&&current===b.dataset.v227FormatValue));
    });
    const list=selectedObjects(c),transformDisabled=locked(c)||list.length!==1||list[0].type==='block'||objectLocked(c,list[0])||!ownObject(c,list[0]);
    document.querySelectorAll('.v13-tools [data-v13-action="rotate-left"],.v13-tools [data-v13-action="rotate-right"],.v13-tools [data-v13-action="mirror-h"],.v13-tools [data-v13-action="mirror-v"]').forEach(b=>{
      b.disabled=transformDisabled;
      if(b.dataset.v13Action.startsWith('mirror-'))b.setAttribute('aria-pressed',String(!transformDisabled&&list[0][b.dataset.v13Action==='mirror-h'?'flipH':'flipV']===true));
    });
    document.querySelectorAll('.v13-tools [data-v13-action="clipboard-paste"]').forEach(b=>b.disabled=locked(c)||!v231Clipboard||v231Clipboard.workspaceId!==state.activeWorkspaceId);
  }
  function v227TextToolbar(c){
    const o=currentObject(c),active=!!o&&['text','pageNumber'].includes(o.type);
    const editable=active&&!locked(c)&&!objectLocked(c,o)&&ownObject(c,o);
    const path={
     right:'M4 5h16 M9 9h11 M4 13h16 M9 17h11',
     center:'M4 5h16 M8 9h8 M4 13h16 M8 17h8',
     left:'M4 5h16 M4 9h11 M4 13h16 M4 17h11',
     justify:'M4 5h16 M4 9h16 M4 13h16 M4 17h16',
     rtl:'M20 6H5 M20 10H9 M20 14H5 M8 14l-3 3 3 3',
     ltr:'M4 6h15 M4 10h11 M4 14h15 M16 14l3 3-3 3',
     top:'M4 3h16v18H4z M7 7h10 M9 11h6',
     middle:'M4 3h16v18H4z M7 11h10 M9 15h6',
     bottom:'M4 3h16v18H4z M9 13h6 M7 17h10'
    };
    const ctl=(k,v,label)=>{
      const current=k==='textAlign'?(o?.textAlign||'right'):k==='verticalAlign'?(o?.verticalAlign||'top'):(o?.direction||'rtl');
      return '<button type="button" class="v241-word-button" data-v227-text-format="'+k+'" data-v227-format-value="'+v+
       '" title="'+label+'" aria-label="'+label+'" aria-pressed="'+(active&&current===v)+'" '+(editable?'':'disabled')+
       '><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="'+path[v]+'"/></svg></button>';
    };
    const group=(title,buttons)=>'<div class="v241-word-group"><small>'+title+'</small><div>'+buttons+'</div></div>';
    return '<div class="v227-text-toolbar v241-word-toolbar no-print" role="toolbar" aria-label="تراز و جهت متن مانند Word">'+
      group('تراز افقی',ctl('textAlign','right','راست‌چین')+ctl('textAlign','center','وسط‌چین')+
        ctl('textAlign','left','چپ‌چین')+ctl('textAlign','justify','تراز دوطرفه (Justify)'))+
      group('تراز عمودی',ctl('verticalAlign','top','تراز بالا')+ctl('verticalAlign','middle','تراز وسط عمودی')+
        ctl('verticalAlign','bottom','تراز پایین'))+
      group('جهت متن',ctl('direction','rtl','راست به چپ RTL')+ctl('direction','ltr','چپ به راست LTR'))+
      v281PageActions(c)+'</div>';
  }
  const v244ActionIcons={
    copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    cut:'<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><path d="M8 8l12 12M8 16L20 4"/>',
    paste:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
    delete:'<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v7m4-7v7"/>',
    'rotate-left':'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/>',
    'rotate-right':'<path d="M21 11a9 9 0 1 0-3 7M21 4v7h-7"/>',
    'mirror-h':'<path d="M12 3v18M3 6l7 6-7 6zM21 6l-7 6 7 6z"/>',
    'mirror-v':'<path d="M3 12h18M6 3l6 7 6-7zM6 21l6-7 6 7z"/>'
  };
  function v231ClipboardButtons(c){
    const selected=selectedObjects(c),disabled=locked(c)||!selected.length;
    const available=!!v231Clipboard&&v231Clipboard.workspaceId===state.activeWorkspaceId;
    const rotateDisabled=disabled||selected.length!==1||selected[0].type==='block'||objectLocked(c,selected[0])||!ownObject(c,selected[0]);
    const button=(action,label,off,icon)=>'<button type="button" class="btn v231-key-button v244-symbol-button" data-v13-action="'+action+'" title="'+label+'" aria-label="'+label+'" '+(off?'disabled':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+v244ActionIcons[icon]+'</svg></button>';
    return button('clipboard-copy','کپی · Ctrl+C',disabled,'copy')+
     button('clipboard-cut','برش · Ctrl+X',disabled||selected.some(o=>objectLocked(c,o)),'cut')+
     button('clipboard-paste','چسباندن · Ctrl+V',locked(c)||!available,'paste')+
     button('rotate-left','چرخش ۹۰ درجه به چپ',rotateDisabled,'rotate-left')+
     button('rotate-right','چرخش ۹۰ درجه به راست',rotateDisabled,'rotate-right')+
     button('mirror-h','قرینهٔ افقی (Mirror H)',rotateDisabled,'mirror-h').replace(' data-v13-action=', ' aria-pressed="'+(!rotateDisabled&&selected[0].flipH===true)+'" data-v13-action=')+
     button('mirror-v','قرینهٔ عمودی (Mirror V)',rotateDisabled,'mirror-v').replace(' data-v13-action=', ' aria-pressed="'+(!rotateDisabled&&selected[0].flipV===true)+'" data-v13-action=')+
     button('delete-object','حذف · Delete',disabled,'delete');
  }
  // V282: page navigation and fullscreen share the second (text) toolbar.
  // Fullscreen API is used instead of synthesizing the browser's native F11.
  function v282FullscreenLabel(active){
    return active?'خروج از تمام‌صفحه':'تمام‌صفحه';
  }
  function v282FullscreenIcon(active){
    const path=active?'M3 9h6V3 M15 3v6h6 M3 15h6v6 M21 15h-6v6':'M9 3H3v6 M15 3h6v6 M3 15v6h6 M21 15v6h-6';
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  }
  function v282FullscreenContents(active){
    return v282FullscreenIcon(active)+'<span>'+v282FullscreenLabel(active)+'</span>';
  }
  function v282SyncFullscreen(){
    const active=!!document.fullscreenElement;
    document.querySelectorAll('[data-v282-fullscreen]').forEach(button=>{
      const label=v282FullscreenLabel(active);
      button.setAttribute('aria-pressed',String(active));
      button.setAttribute('aria-label',label);
      button.title=label+' (حالت نمایش مشابه F11؛ Esc برای خروج)';
      button.innerHTML=v282FullscreenContents(active);
    });
  }
  async function v282ToggleFullscreen(){
    try{
      if(document.fullscreenElement){
        if(typeof document.exitFullscreen!=='function')throw Error('Fullscreen API unavailable');
        await document.exitFullscreen();
      }else{
        if(document.fullscreenEnabled===false||typeof document.documentElement.requestFullscreen!=='function')
          throw Error('Fullscreen API unavailable');
        // The call stays in the click's user-activation context; do not
        // rebuild the editor or touch page/project history.
        await document.documentElement.requestFullscreen();
      }
      return true;
    }catch(error){
      alert('مرورگر امکان تغییر حالت تمام‌صفحه از داخل برنامه را نداد. از کلید F11 یا Esc استفاده کنید.');
      return false;
    }finally{v282SyncFullscreen();}
  }
  document.addEventListener('fullscreenchange',v282SyncFullscreen);
  function v281PageActions(c){
    if(c?.type!=='page'||catalogContext(c))return '';
    const active=!!document.fullscreenElement,label=v282FullscreenLabel(active);
    return '<div class="v281-page-actions no-print" role="group" aria-label="عملیات صفحه">'+
      '<button type="button" class="btn primary" data-v223-save-back onclick="V13.editor.saveAndBack()" title="ذخیره صفحه و بازگشت به پروژه‌ها">ذخیره و بازگشت</button>'+
      '<button type="button" class="btn v227-back-button" data-v13-action="project-pages-back" title="بازگشت به لیست پروژه‌ها">بازگشت</button>'+
      '<button type="button" class="btn v282-fullscreen" data-v282-fullscreen onclick="V13.editor.toggleFullscreen()" aria-pressed="'+active+'" aria-label="'+label+'" title="'+label+' (حالت نمایش مشابه F11؛ Esc برای خروج)">'+v282FullscreenContents(active)+'</button></div>';
  }
  function editor(c) {
    E.current=c;v275TrackSession(c);const r=record(c),h=history(c),off=locked(c),disabled=off?'disabled':'';
    return '<section class="v13-editor" data-v13-editor><div class="toolbar v13-tools">'+[['text','متن'],['line','خط'],['image','تصویر'],['pageNumber','شماره صفحه'],['vectorPath','مسیر برداری']].map(a=>'<button type="button" class="btn" data-v13-action="add" data-v13-type="'+a[0]+'" '+disabled+'>+ '+a[1]+'</button>').join('')+(c.type==='page'?'<button type="button" class="btn v80-once-tool" data-v13-action="add-once" data-v13-type="text" '+disabled+ ' title="افزودن متن یک‌بار مصرف" aria-label="افزودن متن یک‌بار مصرف"><span class="v209-once-icon" data-v209-icon="text-size" aria-hidden="true"></span><span class="v209-once-count" aria-hidden="true">1</span></button><button type="button" class="btn v80-once-tool" data-v13-action="add-once" data-v13-type="image" '+disabled+' title="افزودن تصویر یک‌بار مصرف" aria-label="افزودن تصویر یک‌بار مصرف"><span class="v209-once-icon" data-v209-icon="file-media" aria-hidden="true"></span><span class="v209-once-count" aria-hidden="true">1</span></button>':'')+'<button type="button" class="btn" data-v13-action="add" data-v13-type="block" '+disabled+'>+ Region Block</button>'+v83GuideToolbar(c)+selectionTools(c)+v231ClipboardButtons(c)+'<button class="btn" type="button" data-v13-action="undo" title="Ctrl+Z" '+(off||!h.past.length?'disabled':'')+'>واگرد تغییر صفحه</button><button class="btn" type="button" data-v13-action="redo" title="Ctrl+Y / Ctrl+Shift+Z" '+(off||!h.future.length?'disabled':'')+'>انجام مجدد</button><span class="v107-storage-feedback muted no-print" data-v107-storage role="status" aria-live="polite">'+html(v107StorageText(c))+'</span><button type="button" class="btn no-print" data-v107-retry onclick="window.V13.retryStorage?.()" '+(V.saveError?'':'disabled')+'>تلاش مجدد ثبت پایگاه داده</button></div>'+v227TextToolbar(c)+'<div class="v13-editor-grid"><aside class="panel v13-inspector"><details open data-v16-pane="properties"><summary>ویژگی‌ها</summary>'+contextPropertyPanel(c)+v83GuidePanel(c)+'</details><details open data-v16-pane="layers"><summary>لایه‌ها</summary><div data-v13-layer-list>'+layerList(c)+'</div></details><details open data-v16-pane="history"><summary>تاریخچه</summary><div data-v91-history>'+historyPanel(c)+'</div></details><details open data-v16-pane="toolbox"><summary>جعبه‌ابزار</summary><div class="v220-toolbox-slot" data-v220-toolbox-slot></div></details></aside><div class="v13-canvas-scroll"><div data-v13-canvas-host>'+V.editorCanvas(c)+'</div></div></div>'+'</section>';
  }
  visualOpenPage=function(id){
    if(!(state.pages||[]).some(p=>p.id===id))return false;
    E.pageMode='edit';E.current=null;E.propertyEdit=null;E.epoch++;geRelease(E.drag);
    selected=id;tab='visual';render();return true;
  };
  /* V85: portfolio-specific PowerPoint-style right-side page navigator. */
  let v85DragPageScope=null;
  // N-06 / DEC-009: Page Save is an isolated page operation. Project Save
  // remains the explicitly separate full-workspace snapshot operation.
  // V275: preserve crash-recovery autosave, but track the user-confirmed
  // checkpoint separately. Back can keep or durably restore that checkpoint.
  let v275Session=null;
  function v275Fingerprint(value){
    return JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  }
  function v275Capture(c){
    const r=record(c);if(!r)return null;
    const pages=(state.portfolios||[]).find(p=>p.id===(c.portfolioId||state.activePortfolioId))?.pages||[];
    return {page:copy(r),continuations:copy(pages.filter(p=>p.flowGenerated?.sourcePageId===r.id))};
  }
  function v275TrackSession(c,force=false){
    if(!c||c.type!=='page'||catalogContext(c)){v275Session=null;return;}
    if(force||!v275Session||v275Session.owner!==state||v275Session.scope!==key(c)){
      const baseline=v275Capture(c);
      v275Session=baseline?{owner:state,portfolioId:c.portfolioId||state.activePortfolioId,scope:key(c),baseline,fingerprint:v275Fingerprint(baseline)}:null;
    }
  }
  function v275Changed(c){
    if(!v275Session||v275Session.owner!==state||v275Session.scope!==key(c))return false;
    return v275Fingerprint(v275Capture(c))!==v275Session.fingerprint;
  }
  function v275Choice(name){
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');
      dialog.className='v275-leave-dialog';dialog.dir='rtl';
      dialog.setAttribute('aria-labelledby','v275-leave-title');
      dialog.innerHTML='<form method="dialog"><h3 id="v275-leave-title">ذخیره تغییرات صفحه</h3><p data-v275-leave-message></p><p class="muted">بازگشت بدون ذخیره، این صفحه و صفحات ادامه خودکار آن را به آخرین وضعیت تأییدشده بازمی‌گرداند.</p><div class="toolbar"><button type="submit" class="btn primary" value="save">ذخیره و بازگشت</button><button type="submit" class="btn danger" value="discard">بازگشت بدون ذخیره</button><button type="submit" class="btn" value="cancel" autofocus>ادامه ویرایش</button></div></form>';
      dialog.querySelector('[data-v275-leave-message]').textContent='در «'+String(name||'صفحه')+'» تغییر ایجاد کرده‌اید. آیا می‌خواهید تغییرات را ذخیره کنید؟';
      dialog.returnValue='cancel';
      dialog.addEventListener('keydown',event=>event.stopPropagation());
      dialog.addEventListener('close',()=>{const value=dialog.returnValue;dialog.remove();resolve(['save','discard'].includes(value)?value:'cancel');},{once:true});
      document.body.appendChild(dialog);
      try{dialog.showModal();}catch(e){dialog.remove();resolve('cancel');alert('پنجره تأیید باز نشد؛ تغییرات حفظ شدند.');}
    });
  }
  async function v275Discard(c){
    const session=v275Session;
    const scopedPortfolio=()=>state.portfolios?.find(p=>p.id===(c.portfolioId||state.activePortfolioId));
    const portfolio=scopedPortfolio(),pages=portfolio?.pages,source=record(c);
    const samePageOwner=()=>!!source&&!!portfolio&&scopedPortfolio()===portfolio&&portfolio.id===state.activePortfolioId&&
      portfolio.pages===pages&&state.pages===pages&&record(c)===source;
    if(!session||session.owner!==state||session.scope!==key(c)||!samePageOwner()||V.saveBlocked||V.saveError||V.persistencePending)return false;
    const current=v275Capture(c),baseline=session.baseline;
    if(!current)return false;
    if(v275Fingerprint(current.page.flowGenerated??null)!==v275Fingerprint(baseline.page.flowGenerated??null)){
      alert('رابطهٔ ساختاری صفحهٔ ادامه تغییر کرده است. برای حفظ یکپارچگی گروه از Undo همان عملیات یا ذخیره استفاده کنید؛ بازگشت تک‌صفحه‌ای مجاز نیست.');return false;
    }
    const linkedChanged=v275Fingerprint(current.continuations)!==v275Fingerprint(baseline.continuations);
    if(linkedChanged){
      if(baseline.continuations.some(p=>state.pages.some(now=>now.id===p.id&&now.flowGenerated?.sourcePageId!==c.id))){
        alert('یکی از صفحات ادامه اکنون مستقل است. بازگشت بدون ذخیره نباید نسخهٔ مستقلی را تغییر دهد.');return false;
      }
      const oldById=new Map(baseline.continuations.map(p=>[p.id,p]));
      // Never overwrite a manually edited continuation while reverting its source.
      const changed=current.continuations.filter(p=>v275Fingerprint(p)!==v275Fingerprint(oldById.get(p.id)));
      for(const p of changed){
        if(!V.textFlow?.canRewriteContinuation?.(p)||!await V.textFlow?.isClean?.(p)){
          alert('صفحهٔ ادامه تغییر کرده یا اصالت خودکار آن قابل تأیید نیست. بازگشت بدون ذخیره متوقف شد؛ ذخیره یا ادامهٔ ویرایش را انتخاب کنید.');return false;
        }
      }
      if(v275Session!==session||state!==session.owner||!samePageOwner()||V.persistencePending||V.saveBlocked||V.saveError||
         v275Fingerprint(v275Capture(c))!==v275Fingerprint(current))return false;
    }
    const previous=state.pages,oldSelected=selected;
    const restored=copy(baseline.page);
    let next=previous.map(p=>p.id===c.id?restored:p);
    if(linkedChanged){
      next=next.filter(p=>p.flowGenerated?.sourcePageId!==c.id);
      const i=next.findIndex(p=>p.id===c.id);
      next.splice(i+1,0,...copy(baseline.continuations));
    }
    const undoNumber=v363TryNumberBeforePageChange(session.owner);
    if(!undoNumber)return false;
    state.pages=next;v13SyncPages();
     const pageScope=linkedChanged||undoNumber.changed?null:[state.activeWorkspaceId,state.activePortfolioId,restored];
     if(!await v329PersistChange(session.owner,()=>{state.pages=previous;selected=oldSelected;undoNumber();v13SyncPages();},{pageScope}))return false;
    return v329AfterCommit(session.owner,()=>{
      if(v275Session!==session||scopedPortfolio()!==portfolio||state.activePortfolioId!==portfolio.id||
         state.pages!==next||portfolio.pages!==next||record(c)!==restored)return false;
      const h=history(c);h.past=[];h.future=[];clearSelection(c);
      v275TrackSession(c,true);return true;
    });
  }
  async function v275LeavePage(c,onDiscardCommit){
    if(!c||c.type!=='page'||catalogContext(c))return true;
    if(V.textFlow?.idle)await V.textFlow.idle();
    if(!await v117EnsurePagePersisted(c))return false;
    if(!v275Changed(c))return true;
    const session=v275Session,shown=v275Fingerprint(v275Capture(c));
    const portfolio=geOwner(c),pages=portfolio?.pages,source=record(c),epoch=E.epoch;
    if(!portfolio||state.pages!==pages||!source)return false;
    const choice=await v275Choice(source.title);
    if(choice==='cancel')return false;
    if(v275Session!==session||state!==session.owner||E.current!==c||E.epoch!==epoch||
       geOwner(c)!==portfolio||state.activePortfolioId!==portfolio.id||portfolio.pages!==pages||
       state.pages!==pages||record(c)!==source||v275Fingerprint(v275Capture(c))!==shown){
      alert('وضعیت صفحه تغییر کرد؛ دوباره بازگشت را بزنید.');return false;
    }
    if(choice==='save')return v117EnsurePagePersisted(c,true);
    const discarded=await v275Discard(c);
    if(discarded)onDiscardCommit?.(session.owner);
    return discarded;
  }
  let v117PageSavePending=false;
  async function v117EnsurePagePersisted(c,explicitSave=false){
    if(catalogContext(c))return explicitSave?V.saveCatalogDraft():true;
    if(v117PageSavePending)return false;
    if(!c||c.type!=='page')return true;
    const sourceState=state,sourcePortfolio=state.activePortfolioId,sourcePage=record(c);
    if(!sourcePage)return false;
    const snapshot=JSON.stringify(sourcePage);
    v117PageSavePending=true;
    try{
      if(typeof V.savePage==='function'){
        if(explicitSave||V.dirty||V.persistencePending||V.saveError){
          await V.savePage(sourceState.activeWorkspaceId,sourcePortfolio,sourcePage);
        }else if(typeof V.flushStorage==='function')await V.flushStorage();
      }else{
        if(explicitSave||V.dirty||V.persistencePending||V.saveError){
          if(save()!==true)throw Error(V.saveError||'صفحه برای ذخیره پذیرفته نشد');
        }
        if(typeof V.flushStorage==='function')await V.flushStorage();
      }
      if(state!==sourceState||state.activePortfolioId!==sourcePortfolio||
        record(c)!==sourcePage||JSON.stringify(sourcePage)!==snapshot)
        throw Error('صفحه هنگام ثبت تغییر کرد؛ دوباره ذخیره کنید');
      if(V.saveBlocked||V.persistencePending||V.saveError||V.persistenceState==='error')
        throw Error(V.saveError||'پایگاه داده ثبت صفحه را تأیید نکرد');
      if(explicitSave)v275TrackSession(c,true);
      return true;
    }catch(error){
      alert('ثبت قطعی صفحه تأیید نشد؛ صفحه فعلی و تغییرات آن حفظ شدند.\n'+String(error?.message||error));
      return false;
    }finally{
      v117PageSavePending=false;
      V.refreshStatus?.();
    }
  }
  function v85PageSidebar(){
    const pages=state.pages||[],portfolio=(state.portfolios||[]).find(p=>p.id===state.activePortfolioId);
    return '<aside class="v85-sidebar no-print" aria-label="فهرست صفحات پورتفولیو">'+
     '<div class="v85-sidebar-head"><div class="v85-pages-bar"><span>صفحات</span>'+
       '<button class="btn primary" type="button" data-v137-action="new-page" aria-label="افزودن صفحه" title="افزودن صفحه">+</button></div>'+
       '<strong>صفحات «'+html(portfolio?.name||'پورتفولیو')+'»</strong>'+
       '<small>'+pages.length+' صفحه · جابه‌جایی با کشیدن یا فلش‌ها</small></div>'+
     '<div class="v85-page-stack">'+pages.map((p,i)=>{
       const style=p.locked&&p.snapshot?.v13?(p.snapshot.style||{}):(p.pageStyleOverrides||{});
       const physical=V.pageSize(style),landscape=style.orientation==='landscape';
       const frameHeight=landscape?110:190,formatLabel=physical.paper+' · '+(landscape?'Landscape / افقی':'Portrait / عمودی');
       // Build only the lightweight row; intersection loading supplies nearby previews.
       return '<div class="v85-page-item '+(selected===p.id?'is-active':'')+'" role="button" tabindex="0" draggable="true" data-v85-page="'+html(p.id)+'" data-v85-index="'+i+'" aria-label="ویرایش صفحه '+(i+1)+'، '+html(p.title||'صفحه')+'">'+
        '<div class="v85-thumb-meta"><b>'+(i+1)+'. '+html(p.title||'صفحه')+'</b>'+
          '<div class="v85-page-actions"><button class="btn" type="button" data-v85-move="-1" data-v85-id="'+html(p.id)+'" '+(!i?'disabled':'')+' aria-label="جابه‌جایی صفحه به بالا" title="جابه‌جایی صفحه به بالا">↑</button>'+
          '<button class="btn" type="button" data-v85-move="1" data-v85-id="'+html(p.id)+'" '+(i===pages.length-1?'disabled':'')+' aria-label="جابه‌جایی صفحه به پایین" title="جابه‌جایی صفحه به پایین">↓</button></div>'+
          '<small class="v244-page-format" data-v244-format>'+html(formatLabel)+'</small></div>'+
        '<div class="v85-thumb-frame" data-v134-thumb-frame data-v134-thumb-state="idle" style="width:145px;max-width:100%;height:'+frameHeight+'px">'+
          '<div class="v85-thumb-inner" data-v134-thumb-inner aria-hidden="true"></div></div>'+
       '</div>';
     }).join('')+'</div></aside>';
  }
  // Capture before structural edits, not after a new page order has selected
  // a different legacy master. The caller rolls back both fields atomically.
  function v363NumberBeforePageChange(owner){
    const portfolio=owner.portfolios?.find(p=>p.id===owner.activePortfolioId);
    if(!portfolio||portfolio.pages!==owner.pages)throw Error('Portfolio ownership changed.');
    const value=V.graphicsCore.scene.capturePortfolioNumber(portfolio,p=>V.resolvePage(p,{nspScope:null}));
    if(value===undefined)return Object.assign(()=>{},{changed:false});
    portfolio.pageNumberDefinition=v363ValidatePageNumberDefinition(value);
    return Object.assign(()=>{delete portfolio.pageNumberDefinition;},{changed:true});
  }
  function v363TryNumberBeforePageChange(owner){
    try{return v363NumberBeforePageChange(owner);}catch(error){alert('Page Number: '+String(error.message||error));return null;}
  }
  // Template application also needs a full-workspace receipt when it
  // promotes the legacy master. A page-only delta cannot persist this field.
  V.preparePortfolioNumberMutation=v363TryNumberBeforePageChange;
  async function v85MovePage(pageId,nextIndex){
    if(!v329CanMutate())return false;
    const previous=state.pages||[],i=previous.findIndex(p=>p.id===pageId);
    if(i<0||nextIndex<0||nextIndex>=previous.length||nextIndex===i)return false;
    const updated=previous.slice(),moved=updated.splice(i,1)[0];
    updated.splice(nextIndex,0,moved);
     const owner=state,undoNumber=v363TryNumberBeforePageChange(owner);
     if(!undoNumber)return false;
     state.pages=updated;v13SyncPages();
     if(!await v329PersistChange(owner,()=>{owner.pages=previous;undoNumber();v13SyncPages();}))return false;
     return v329AfterCommit(owner,()=>render());
  }
  V.movePortfolioPage=v85MovePage;
  let v235PendingPageClick=null;
  // V342: delayed actions are bound to exact workspace, portfolio, page and editor epoch.
  function v342ThumbnailScope(id){
    const owner=state,pages=owner.pages,page=pages?.find(p=>p.id===id);
    if(tab!=='visual'||V.pageEditScope!=='project'||!page||
       owner.portfolios?.find(p=>p.id===owner.activePortfolioId)?.pages!==pages)return null;
    return {owner,portfolioId:owner.activePortfolioId,pages,page,epoch:E.epoch};
  }
  function v342ThumbnailCurrent(scope){
    return !!scope&&tab==='visual'&&V.pageEditScope==='project'&&state===scope.owner&&
      state.activePortfolioId===scope.portfolioId&&state.pages===scope.pages&&
      state.portfolios?.find(p=>p.id===scope.portfolioId)?.pages===scope.pages&&
      scope.pages.includes(scope.page)&&E.epoch===scope.epoch;
  }
  let v344PageCopyBusy=false;
  V.duplicatePageAfter=async function(id,clipboardPage=null){
    if(v344PageCopyBusy)return false;
    const scope=v342ThumbnailScope(id);
    if(!scope||!v329CanMutate())return false;
    if(E.current?.type==='page'&&!V.v287CanActivate?.()){
      alert('ابتدا ویرایش جاری صفحه را کامل کنید.');return false;
    }
    if(v235PendingPageClick){clearTimeout(v235PendingPageClick.timer);v235PendingPageClick=null;}
    v344PageCopyBusy=true;
    let dialog;
    try{
      dialog=document.createElement('dialog');dialog.className='v285-open-progress no-print';
      dialog.setAttribute('aria-label','در حال کپی صفحه');
      dialog.style.cssText='margin:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;box-sizing:border-box';
      dialog.innerHTML='<div class="v285-open-progress-card" role="status"><span class="v285-spinner" aria-hidden="true"></span><strong>در حال کپی صفحه…</strong><small>آماده‌سازی، ذخیره و نمایش صفحهٔ جدید</small></div>';
      dialog.addEventListener('cancel',event=>event.preventDefault());
      dialog.addEventListener('keydown',event=>event.stopPropagation());
      document.body.appendChild(dialog);dialog.showModal();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(!v342ThumbnailCurrent(scope))return false;
      if(V.textFlow?.idle)await V.textFlow.idle();
      if(!v342ThumbnailCurrent(scope))return false;
      if(E.current?.type==='page'&&!await v117EnsurePagePersisted(E.current))return false;
      if(!v342ThumbnailCurrent(scope)||!v329CanMutate())return false;
      const owner=scope.owner,previous=scope.pages,origin=clipboardPage||scope.page;
      if(!clipboardPage&&(V.textFlow?.hasRecovery?.(origin)||previous.some(p=>p.flowGenerated?.sourcePageId===id))){
        alert('پیش از کپی صفحه، رابطهٔ ادامه را از کادر مبدأ مستقل کنید.');return false;
      }
      let clone;
      try{clone=v100CloneScene(origin);}catch(error){alert('کپی صفحه انجام نشد: '+String(error?.message||error));return false;}
      clone.title=(origin.title||'صفحه')+' — کپی';
      const position=previous.indexOf(scope.page),oldSelected=selected;
      const next=previous.slice();next.splice(position+1,0,clone);
      const undoNumber=v363TryNumberBeforePageChange(owner);
      if(!undoNumber)return false;
      owner.pages=next;v13SyncPages();
      if(!await v329PersistChange(owner,()=>{owner.pages=previous;selected=oldSelected;undoNumber();v13SyncPages();}))return false;
      return await v329AfterCommit(owner,()=>{
        if(tab!=='visual'||V.pageEditScope!=='project'||owner.activePortfolioId!==scope.portfolioId||owner.pages!==next)return false;
        if(visualOpenPage(clone.id)===false||selected!==clone.id)return false;
        V.v288ScrollToPage?.(clone.id);
        const row=[...document.querySelectorAll('.v85-page-item[data-v85-page]')].find(el=>el.dataset.v85Page===clone.id);
        row?.scrollIntoView({block:'nearest',inline:'nearest'});
        return true;
      });
    }catch(error){alert('کپی صفحه انجام نشد: '+String(error?.message||error));return false;}
    finally{if(dialog?.open)dialog.close();dialog?.remove();v344PageCopyBusy=false;}
  };
  V.deletePortfolioPage=async function(id,confirmed=false){
    finishInline(true,false);
    if(!v329CanMutate())return;
    const owner=state,before=owner.pages,previousSelected=selected;
    const target=before.find(p=>p.id===id);
    if(!target||target.locked||target.contentLocked)return;
    if(V.textFlow?.hasRecovery?.(target)||target.flowGenerated||before.some(p=>p.flowGenerated?.sourcePageId===id)){
      alert('ابتدا رابطهٔ صفحات ادامه را از کادر مبدأ مستقل کنید.');return;
    }
    if(!confirmed&&!confirm('این صفحه حذف شود؟'))return;
    const undoNumber=v363TryNumberBeforePageChange(owner);
    if(!undoNumber)return false;
    owner.pages=before.filter(p=>p.id!==id);
    if(selected===id)selected=owner.pages[0]?.id;
    v13SyncPages();
    if(!await v329PersistChange(owner,()=>{owner.pages=before;selected=previousSelected;undoNumber();v13SyncPages();}))return;
    await v329AfterCommit(owner,()=>{
      if(previousSelected===id)v13ResetEditorContext(true);
      render();
    });
  };
  async function v235SelectThumbnailPage(scope){
    if(!v342ThumbnailCurrent(scope))return false;
    const id=scope.page.id;
    if(E.current?.type==='page'&&E.current.id!==id&&!await v117EnsurePagePersisted(E.current))return false;
    if(!v342ThumbnailCurrent(scope))return false;
    if(E.current?.type==='page'&&E.current.id===id){V.v287ScrollToActive?.();return true;}
    return visualOpenPage(id);
  }
  document.addEventListener('click',async event=>{
    if(V.pageEditScope!=='project')return;
    const moved=event.target.closest('[data-v85-move]');
    if(moved){event.preventDefault();event.stopPropagation();const id=moved.dataset.v85Id;
      const index=(state.pages||[]).findIndex(p=>p.id===id);
      if(index>=0)v85MovePage(id,index+Number(moved.dataset.v85Move));return;
    }
    if(event.target.closest('[data-v13-action],button,[data-v235-context]'))return;
    const row=event.target.closest('[data-v85-page]');
    if(!row)return;
    event.preventDefault();event.stopPropagation();
    const id=row.dataset.v85Page,now=Date.now(),prior=v235PendingPageClick,scope=v342ThumbnailScope(id);
    if(!scope)return;
    if(prior&&prior.scope.page===scope.page&&v342ThumbnailCurrent(prior.scope)&&now-prior.at<450){
      clearTimeout(prior.timer);v235PendingPageClick=null;
      V.templateChooser?.open(id);return;
    }
    if(prior)clearTimeout(prior.timer);
    const pending={scope,at:now,timer:null};
    pending.timer=setTimeout(()=>{
      if(v235PendingPageClick!==pending)return;
      v235PendingPageClick=null;
      void v235SelectThumbnailPage(scope);
    },285);
    v235PendingPageClick=pending;
  },true);
  document.addEventListener('keydown',async event=>{
    const el=event.target.closest('[data-v85-page]');
    if(!el||V.pageEditScope!=='project'||event.target.closest('button'))return;
    if(event.key==='Enter'||event.key===' '){event.preventDefault();await v235SelectThumbnailPage(v342ThumbnailScope(el.dataset.v85Page));}
  },true);
  document.addEventListener('dragstart',event=>{
    const item=event.target.closest('[data-v85-page]');
    if(!item||V.pageEditScope!=='project'||event.target.closest('button'))return;
    v85DragPageScope=v342ThumbnailScope(item.dataset.v85Page);
    if(!v85DragPageScope){event.preventDefault();return;}
    if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',v85DragPageScope.page.id);}
  },true);
  document.addEventListener('dragover',event=>{
    const item=event.target.closest('[data-v85-page]');
    if(!item||!v342ThumbnailCurrent(v85DragPageScope)||!v342ThumbnailScope(item.dataset.v85Page))return;
    event.preventDefault();
    if(event.dataTransfer)event.dataTransfer.dropEffect='move';
  },true);
  document.addEventListener('drop',event=>{
    const item=event.target.closest('[data-v85-page]');
    const source=v85DragPageScope;v85DragPageScope=null;
    if(!item||!v342ThumbnailCurrent(source))return;
    const target=v342ThumbnailScope(item.dataset.v85Page);
    if(!target)return;
    event.preventDefault();
    const targetIndex=source.pages.indexOf(target.page);
    if(targetIndex>=0)void v85MovePage(source.page.id,targetIndex);
  },true);
  document.addEventListener('dragend',()=>{v85DragPageScope=null;},true);

  // V287: native scrolling traverses the document; only one page owns
  // editable DOM, selection, undo, guide handlers and save transactions.
  V.v287CanActivate=function(){
    return tab==='visual'&&V.pageEditScope==='project'&&E.current?.type==='page'&&
      !catalogContext(E.current)&&!E.drag&&!E.inline&&!E.imageRequest&&!v83DraggingGuide&&
      !V.saveBlocked&&!V.saveError&&!v117PageSavePending;
  };
  V.v287ActivatePage=async function(id,stillWanted,prepare){
    const old=E.current,owner=state,portfolio=state.activePortfolioId,epoch=E.epoch;
    if(!old||old.id===id||!V.v287CanActivate()||!state.pages?.some(p=>p.id===id))return false;
    if(V.textFlow?.idle)await V.textFlow.idle();
    if(!stillWanted()||!V.v287CanActivate()||E.current!==old||E.epoch!==epoch||state!==owner||state.activePortfolioId!==portfolio)return false;
    if(!await v117EnsurePagePersisted(old))return false;
    if(!stillWanted()||!V.v287CanActivate()||E.current!==old||E.epoch!==epoch||state!==owner||state.activePortfolioId!==portfolio||
       !state.pages?.some(p=>p.id===id))return false;
    prepare();
    return visualOpenPage(id);
  };
  function v88PortfolioWorkspace(content){
    return '<div class="v85-portfolio-layout">'+v85PageSidebar()+
      '<div class="v13-page-workspace v17-page-workspace">'+content+'</div></div>';
  }
  visual=function(){
    if(catalogDraft){
      const editingComponent=!!catalogDraft.definitionId;
      V.pageEditScope=editingComponent?'component':'template';
      const p=catalogDraft.page;
      return '<div class="v13-page-workspace"><div class="v13-page-editbar">'+
        '<label>'+ (editingComponent?'نام کامپوننت':'نام قالب') +' <input data-catalog-title value="'+html(p.title)+'"></label>'+
        '<button type="button" class="btn primary" data-v137-action="save-catalog-draft">ذخیره و بازگشت</button>'+ 
        '<button type="button" class="btn" data-v222-catalog-save onclick="V13.saveCatalogDraft(true)">ذخیره</button>'+
        '<button type="button" class="btn" data-v137-action="close-catalog-draft">'+ 'بازگشت' +'</button>'+
        '</div>'+editor({type:'page',id:p.id,portfolioId:'@template'})+'</div>';
    }
    V.pageEditScope='project';
    let p=page();
    if(!p&&state.pages.length){selected=state.pages[0].id;p=page();}
    if(!p){
      E.pageMode='list';E.current=null;
      return v88PortfolioWorkspace('<section class="panel v88-empty-pages"><p>این پورتفولیو هنوز صفحه‌ای ندارد.</p><button class="btn" type="button" data-v13-action="project-pages-back">بازگشت به پروژه‌ها</button></section>');
    }
    E.pageMode='edit';
    const context={type:'page',id:p.id,portfolioId:state.activePortfolioId};
    return v88PortfolioWorkspace(editor(context));
  };
  document.addEventListener('change',event=>{
    if(event.target.matches('[data-catalog-title]')&&catalogDraft){
      const c=E.current;if(!c||locked(c))return;
      const before=objectSnapshot(c);
      record(c,true).title=event.target.value.trim();
      commit(c,before,true);
    }
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-page-lock]');
    if(button&&tab==='visual')toggleLock(button.dataset.pageLock);
  });
  function nextImageName(c){
    let highest=0;
    for(const obj of objects(c)){
      if(obj.type!=='image')continue;
      const match=/^Image\s+(\d+)(?:\b|\s|$)/i.exec(String(obj.name||''));
      if(match)highest=Math.max(highest,Number(match[1]));
    }
    return 'Image '+(highest+1);
  }
  function nextBlockName(c){
    let highest=0;objects(c).forEach(o=>{if(o.type!=='block')return;const m=/^Block\s+(\d+)$/i.exec(String(o.name||''));if(m)highest=Math.max(highest,Number(m[1]));});
    return 'Block '+(highest+1);
  }
  function assignBlock(c,id){
    const o=currentObject(c);if(!o||!ownObject(c,o)||locked(c)||objectLocked(c,o)||groupToken(o))return;
    const doc=documentFor(c),local=doc.objects.filter(x=>ownObject(c,x)),subtree=o.type==='block'?ge13Subtree(o,local):[];
    const parent=id?local.find(b=>b.type==='block'&&b.id===id):null;
    if(!subtree||id&&!parent||parent&&(objectLocked(c,parent)||parent.id===o.id||subtree.some(x=>x.id===parent.id))||
       [o,...subtree].some(x=>objectLocked(c,x)||groupToken(x)||ge13Protected(c,x)))return alert('تغییر والد به‌دلیل قفل، چرخه، گروه یا جریان متن مجاز نیست.');
    if((o.blockId||'')===(parent?.id||''))return;
    const before=objectSnapshot(c),values={blockId:parent?.id||''};
    // Membership edits preserve exact geometry; no implicit shrink or crop.
    if(parent&&!v98BoundsValid(c,doc,{...o,...values},parent))return alert('ابتدا عنصر را بدون تغییر محتوا داخل محدودهٔ والد قرار دهید.');
    const layer=parent&&(doc.layers||[]).find(l=>layerToken(l)===parent.layerKey);
    if(layer)Object.assign(values,layerValues(layer));
    if(!writeObjectValues(c,o,values))return;
    if(layer)for(const child of subtree)writeObjectValues(c,child,layerValues(layer));
    if(parent){
      const order=localObjectOrder(c,doc),parentToken=objectToken(parent),childToken=objectToken(o),next=order.filter(t=>t!==parentToken);
      const position=next.indexOf(childToken);if(position>=0){next.splice(position,0,parentToken);record(c,true).objectOrder=next;}
    }
    before.__v96Title='تغییر والد Region';before.__ge06Explicit=true;
    commit(c,before,true);
  }
  function add(c,type,extra,drop){
    if(!c||locked(c))return false;
    if(type==='pageNumber'&&c.type==='page'&&!catalogContext(c)&&geOwner(c)){
      void V.editor.openPageNumber();return false;
    }
    if(type==='pageNumber'&&c.type==='page'){
      const existing=documentFor(c).objects.find(o=>o.type==='pageNumber');
      if(existing){if(ownObject(c,existing)){setSelection(c,[objectToken(existing)],objectToken(existing));render();return true;}return false;}
    }
    const durableCustom=type==='custom'&&c.type==='page'&&!catalogContext(c);
    if(durableCustom&&!v329CanMutate())return false;
    if(extra?.once===true&&(c.type!=='page'||!['text','image'].includes(type)))return false;
    const current=currentObject(c);let parent=type!=='pageNumber'&&!drop&&current?.type==='block'&&ownObject(c,current)?current:null;
    if(parent&&objectLocked(c,parent))return false;
    const before=objectSnapshot(c),doc=documentFor(c),size={w:type==='block'?280:type==='pageNumber'?62:type==='circle'?110:220,h:type==='block'?210:type==='pageNumber'?32:type==='line'?1:type==='circle'?110:type==='image'?150:75};
    const o=Object.assign({id:uid(),type,name:({text:'متن جدید',shape:'مستطیل جدید',circle:'دایره جدید',line:'خط جدید',image:nextImageName(c),pageNumber:'شماره صفحه',block:nextBlockName(c)})[type]||'عنصر',x:type==='pageNumber'?Math.max(0,doc.width-102):Math.min(60,doc.width-120),y:type==='pageNumber'?Math.max(0,doc.height-66):80,w:size.w,h:size.h,text:type==='text'?'متن نمونه':'',fontSize:type==='pageNumber'?18:20,fontFamily:'',textAlign:'right',direction:'rtl',color:doc.style.textColor||'#152638',colorSource:type==='text'?'template':'custom',background:type==='text'||type==='image'?'transparent':'#e4f3f3',locked:false,visible:true},extra||{});
    if(type==='ourWebsite')Object.assign(o,{name:'Our Website',w:Math.min(300,Math.max(1,doc.width-o.x)),h:56,background:'transparent',websiteOptions:window.NspWebsite.clean({})});
    if(type==='iranResume')Object.assign(o,{name:'Iran Resume',w:Math.min(440,Math.max(1,doc.width-o.x)),h:Math.min(410,Math.max(1,doc.height-o.y)),background:'transparent',mapOptions:window.NspResumeMap.clean({})});
    if(type==='worldResume')Object.assign(o,{name:'World Resume',w:Math.min(500,Math.max(1,doc.width-o.x)),h:Math.min(280,Math.max(1,doc.height-o.y)),background:'transparent',mapOptions:window.NspResumeMap.clean({groupBy:'country'})});
    if(drop){
      const rect=drop.surface.getBoundingClientRect();if(!rect.width||!rect.height)return false;
      o.w=Math.min(o.w,doc.width);o.h=Math.min(o.h,doc.height);
      o.x=Math.max(0,Math.min(doc.width-o.w,(drop.x-rect.left)*doc.width/rect.width));
      o.y=Math.max(0,Math.min(doc.height-o.h,(drop.y-rect.top)*doc.height/rect.height));
    }
    if(!parent&&c.type==='page')v83SnapMoves({context:c,resize:false,width:doc.width,height:doc.height},[[o,o]]);
    if(type==='vectorPath')Object.assign(o,{name:'مسیر برداری جدید',pathData:'M0 75 L110 0 L220 75 Z',pathWidth:220,pathHeight:75,pathRule:'nonzero',pathFill:true,pathStroke:false,strokeColor:'#152638',strokeWidth:1,background:'#f7931e'});
    if(type==='block'){o.blockResizeMode='frame';o.background='transparent';}
    if(drop&&!['block','pageNumber'].includes(type)&&c.type==='page'){
      parent=doc.objects.filter(b=>b.type==='block'&&ownObject(c,b)&&!objectLocked(c,b)&&b.visible!==false&&
        v98BoundsValid(c,doc,{...o,blockId:b.id},b))
        .sort((a,b)=>a.w*a.h-b.w*b.h)[0]||null;
    }
    if(parent){
      o.blockId=parent.id;
      if(!drop){
       o.x=parent.x+Math.min(16,Math.max(0,parent.w-1));o.y=parent.y+Math.min(16,Math.max(0,parent.h-1));
       o.w=Math.max(1,Math.min(o.w,parent.x+parent.w-o.x));o.h=Math.max(1,Math.min(o.h,parent.y+parent.h-o.y));
      }
    }
    if(type==='image'){
      if(!extra?.name||extra.name==='Image Tiles'||extra.name==='تصویر جدید')o.name=nextImageName(c);
      o.src=o.src||'';o.imageFileName=o.imageFileName||'';o.objectFit=o.objectFit||'contain';
    }
    if(type==='pageNumber'){
      o.showOnFirstPage=false;o.colorSource='template';o.textAlign='center';o.background='transparent';
      o.text='';o.once=false;
      if(extra?.pageNumberPosition){o.verticalAlign='middle';Object.assign(o,V.graphicsCore.scene.pageNumberGeometry(o,doc.width,doc.height));}
    }
    if(type==='line'){o.strokeColor='#000000';o.strokeWidth=1;o.strokeStyle='solid';o.background='transparent';}
    if(type==='text')o.verticalAlign='top';
    const layer=parent?(documentFor(c).layers||[]).find(l=>layerToken(l)===parent.layerKey):activeLayer(c);if(layer)Object.assign(o,layerValues(layer));
    o.w=Math.min(o.w,doc.width-o.x);o.h=Math.min(o.h,doc.height-o.y);objects(c,true).push(o);
    if(type==='block'&&!o.blockId&&c.type==='page'){
      for(const item of objects(c,true)){
        if(item.id===o.id||item.blockId||item.type==='block'||item.locked||item.groupId||ge13Protected(c,item)||(item.layerId||'default')!==(o.layerId||'default'))continue;
        if(v98BoundsValid(c,doc,{...item,blockId:o.id},o))item.blockId=o.id;
      }
    }
    const target=record(c,true),token=ownToken(c,o);
    target.objectOrder=localObjectOrder(c,doc).concat(token);
    if(durableCustom)return commitCustomInsert(c,target,token,before);
    setSelection(c,[token],token);return commit(c,before,true);
  }
  // A Common Component insertion is successful only on its own durable page receipt.
  // Draft-only and ordinary toolbox objects retain their existing edit contract.
  async function commitCustomInsert(c,target,token,before){
    const owner=state;
    let relayout;
    try{
      ge13CheckMutation(c,before);relayout=ge06Reactive(c,before);ge13CheckMutation(c,before);
    }catch(error){
      restoreObjects(c,before);E.propertyEdit=null;render();alert(String(error.message||error));return false;
    }
    const after=objectSnapshot(c),pageScope=[owner.activeWorkspaceId,c.portfolioId||owner.activePortfolioId,target];
    if(!await v329PersistChange(owner,()=>restoreObjects(c,before),{pageScope}))return false;
    return v329AfterCommit(owner,()=>{
      const h=history(c),entry=ge11HistoryEntry(before,h.past[h.past.length-1],v91HistoryTitle(before,after));
      ge20Remember(entry,after);
      h.past.push(entry);if(h.past.length>100)h.past.shift();h.future=[];
      const active=E.current&&key(E.current)===key(c);
      if(active)setSelection(c,[token],token);
      render();
      relayout.forEach(id=>V.textFlow?.schedule?.(c,id));
      return true;
    });
  }
  const toolboxDragType='application/x-nsp-editor-tool';
  const draggableTools=new Set(['text','line','image','pageNumber','shape','circle','block','vectorPath','iranResume','worldResume','ourWebsite']);
  document.addEventListener('dragstart',event=>{
    const b=event.target.closest('[data-v13-editor] [data-v13-action="add"]');
    if(!b||b.disabled||!event.dataTransfer||!draggableTools.has(b.dataset.v13Type))return;
    event.dataTransfer.setData(toolboxDragType,b.dataset.v13Type);
    event.dataTransfer.effectAllowed='copy';
  });
  document.addEventListener('dragover',event=>{
    if(!event.target.closest('[data-v13-editor] [data-v13-surface]')||
       !event.dataTransfer?.types.includes(toolboxDragType)||locked(E.current))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';
  });
  document.addEventListener('drop',event=>{
    const surface=event.target.closest('[data-v13-editor] [data-v13-surface]');
    if(!surface||!event.dataTransfer?.types.includes(toolboxDragType))return;
    event.preventDefault();event.stopImmediatePropagation();
    const type=event.dataTransfer.getData(toolboxDragType);
    if(draggableTools.has(type))add(E.current,type,undefined,{surface,x:event.clientX,y:event.clientY});
  },true);
  function v93BindStyle(c,id){
    if(!c||locked(c)||selectedTokens(c).length!==1)return;
    const o=currentObject(c);
    if(!o||o.type!=='text'||!ownObject(c,o)||objectLocked(c,o))return;
    if(id&&!v93FindStyle(id))return;
    if((o.styleId||'')===id)return;
    const before=objectSnapshot(c);
    if(writeObjectValues(c,o,{styleId:id})){
      const saved=commit(c,before,true);
      if(saved&&c.type==='page'&&!catalogContext(c)&&!o.sourceTextLayout&&!o.flowContinuationId)
        V.textFlow?.schedule?.(c,o.id);
    }
   }
   function pageBackground(c,value,liveElement=null){
    if(!c||c.type!=='page')return;
    rootStyle(c,'background',value,liveElement,value==null);
  }
  const {frame:geObjectFrame,offset:geFrameOffset,point:geWorldPoint}=V.graphicsCore.affine;
  function ge13SizeValid(o,next){
    if(![next.x,next.y,next.w,next.h].every(Number.isFinite)||next.w<1||next.h<1)return false;
    if(Math.abs(next.w-o.w)<1e-7&&Math.abs(next.h-o.h)<1e-7)return true;
    const l=o.geLayoutLimits||{};
    return next.w>=(l.minW??1)-1e-7&&next.h>=(l.minH??1)-1e-7&&
      next.w<=(l.maxW??100000)+1e-7&&next.h<=(l.maxH??100000)+1e-7&&
      (!o.aspectRatioLocked||Math.abs(next.w/o.w-next.h/o.h)<=1e-5);
  }
  function ge13PaperValid(doc,o){
    return [o.x,o.y,o.w,o.h].every(Number.isFinite)&&o.w>=1&&o.h>=1&&o.x>=-1e-7&&o.y>=-1e-7&&
      o.x+o.w<=doc.width+1e-7&&o.y+o.h<=doc.height+1e-7;
  }
  function v98BoundsValid(c,doc,o,parentOverride){
    if(!ge13PaperValid(doc,o))return false;
    const parent=o.blockId?(parentOverride||doc.objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===o.blockId)):null;
    if(o.blockId&&!parent)return false;
    const bounds=parent||{x:0,y:0,w:doc.width,h:doc.height},frame=geObjectFrame(o);
    if(!ge13PaperValid(doc,bounds))return false;
    // Use actual line-stroke extent, not only the thinner selection frame.
    const h=o.type==='line'?V.graphicsCore.affine.clamp(o.strokeWidth,1,50,o.h):o.h;
    const quad=V.graphicsCore.affine.quad(V.graphicsCore.affine.matrix(o,o.w,o.h),o.w,h,0,(o.h-h)/2);
    if(!quad.every(([x,y])=>x>=bounds.x-.01&&y>=bounds.y-.01&&x<=bounds.x+bounds.w+.01&&y<=bounds.y+bounds.h+.01))return false;
    return [[0,0],[1,0],[0,1],[1,1]].every(([u,v])=>{
      const [x,y]=geWorldPoint(o,u,v,frame);
      return x>=bounds.x-.01&&y>=bounds.y-.01&&x<=bounds.x+bounds.w+.01&&y<=bounds.y+bounds.h+.01;
    });
  }

  // Build the resize geometry from immutable pointer-down state. Project the
  // document delta onto the two local axes (transpose is the inverse of R*D).
  // Set the new position from the world anchor again, because CSS pivots are
  // percentages of the NEW size, including non-centred rotation origins.
  function geResizeFrame(d,dx,dy,center,doc){
    const o=d.original,f=geObjectFrame(o),hx=d.resize.includes('w')?-1:d.resize.includes('e')?1:0,
      hy=d.resize.includes('n')?-1:d.resize.includes('s')?1:0;
    const u=hx<0?0:hx>0?1:.5,v=hy<0?0:hy>0?1:.5;
    const au=center ? .5 : 1-u,av=center ? .5 : 1-v;
    const anchor=geWorldPoint(o,au,av,f),m=center?2:1;
    let dw=(f.xx*dx+f.yx*dy)*hx*m,dh=(f.xy*dx+f.yy*dy)*hy*m;
    let axes=[];
    if(o.aspectRatioLocked===true){
      // Project onto the one permitted size degree of freedom in screen pixels.
      const wx=(hx?hx:0)*o.w/m,wy=(hy?hy:0)*o.h/m;
      const sx=(f.xx*wx+f.xy*wy)*d.scaleX,sy=(f.yx*wx+f.yy*wy)*d.scaleY;
      const divisor=sx*sx+sy*sy;
      const delta=divisor>0?(sx*dx*d.scaleX+sy*dy*d.scaleY)/divisor:0;
      dw=delta*o.w;dh=delta*o.h;axes=[[o.w,o.h]];
    }else{
      if(hx)axes.push([1,0]);if(hy)axes.push([0,1]);
    }
    const build=(w,h)=>{
      const [ox,oy]=geFrameOffset(f,w,h,au,av);
      return {x:anchor[0]-ox,y:anchor[1]-oy,w,h};
    };
    const ratioMin=Math.max(1/o.w,1/o.h);
    if(o.aspectRatioLocked===true){const q=Math.max(ratioMin,1+dw/o.w);dw=(q-1)*o.w;dh=(q-1)*o.h;}
    let raw=build(Math.max(1,o.w+dw),Math.max(1,o.h+dh));
    const entries=next=>{
      return o.type==='block'?ge13RegionGeometry(d.context,doc,o,next,o.blockResizeMode==='proportional'):[[o,next]];
    };
    const valid=next=>{
      const changes=entries(next);if(!changes)return false;
      const blocks=new Map(changes.filter(([r])=>r.type==='block').map(([r,g])=>[r.id,{...r,...g}]));
      // The legacy renderer clamps the raw rectangle to the paper before
      // applying transforms. Do not accept a preview it would later move.
      return changes.every(([r,g])=>g.x>=-1e-7&&g.y>=-1e-7&&
        g.x+g.w<=doc.width+1e-7&&g.y+g.h<=doc.height+1e-7&&v226DragBoundsValid(d,doc,r,g,blocks));
    };
    if(!valid(raw)){
      if(!valid(build(o.w,o.h)))return null; // Do not reparent an already-invalid frame during resize.
      let low=0,high=1;
      for(let n=0;n<22;n++){
        const t=(low+high)/2,next=build(o.w+(raw.w-o.w)*t,o.h+(raw.h-o.h)*t);
        if(valid(next))low=t;else high=t;
      }
      raw=build(o.w+(raw.w-o.w)*low,o.h+(raw.h-o.h)*low);
    }
    const moved=Math.hypot(dx*d.scaleX,dy*d.scaleY);
    if(d.context.type!=='page'||moved<2||!axes.length)return entries(raw);
    const snap=geSnapResize(d,doc,o,raw,u,v,build,axes,valid,f);
    return entries(snap||raw);
  }
  function geSnapResize(d,doc,o,raw,u,v,build,axes,valid,frame){
    const point=geWorldPoint(raw,u,v,frame),layout=ge04Layout(d,doc,d.originals);
    d.ge04Layout=layout;d.ge04Hits=[];
    if(!layout)return null;
    const screen=layout.screen;
    let best=null;
    for(let k=0;k<2;k++){
      const gradients=axes.map(([dw,dh])=>geWorldPoint(build(raw.w+dw,raw.h+dh),u,v,frame).map((n,i)=>(n-point[i])*screen[i]));
      const other=1-k;
      // Minimal physical motion among the permitted degrees of freedom. The
      // corner case solves a 2x2 system so the unsnapped axis does not drift.
      let coefficients;
      if(gradients.length===2){
        const [a,b]=gradients,det=a[k]*b[other]-b[k]*a[other];
        if(Math.abs(det)<1e-8)continue;
        coefficients=[b[other]/det,-a[other]/det];
      }else{
        if(Math.abs(gradients[0][k])<1e-8)continue;
        coefficients=[1/gradients[0][k]];
      }
      const candidates=ge04Candidates(layout,k,[{value:point[k]}]);
      for(const {value,kind} of candidates){
        const grid=kind==='grid',delta=(value-point[k])*screen[k],limit=grid?4:8;
        if(Math.abs(delta)>limit)continue;
        const w=raw.w+axes.reduce((total,axis,i)=>total+axis[0]*coefficients[i]*delta,0),
          h=raw.h+axes.reduce((total,axis,i)=>total+axis[1]*coefficients[i]*delta,0);
        const candidate=build(w,h),adjusted=geWorldPoint(candidate,u,v,frame);
        const distance=Math.hypot((adjusted[0]-point[0])*screen[0],(adjusted[1]-point[1])*screen[1]);
        if(distance>limit||!valid(candidate))continue;
        if(!best||Number(grid)<Number(best.grid)||(grid===best.grid&&distance<best.distance))best={candidate,distance,grid,k,value,kind};
      }
    }
    if(best)d.ge04Hits.push({axis:best.k,value:best.value,kind:best.kind});
    return best?.candidate||null;
  }
  function applyCommonProperty(c,control){
    const list=selectedObjects(c),k=control.dataset.v13MultiProperty;
    if(list.length<2||selectionBlocked(c,list)||list.some(o=>!ownObject(c,o)))return;
    const field=commonPropertyFields(c,list).find(f=>f.key===k);
    if(!field||field.disabled||!control.checkValidity())return;
    let value=control.value;
    if(field.choices&&!field.choices.some(([v])=>v===value))return;
    if(field.type==='number'){
      if(value===''||!Number.isFinite(control.valueAsNumber))return;
      value=control.valueAsNumber;
    }else if(field.type==='boolean')value=value==='true';
    if(field.type==='color'&&!/^#[0-9a-f]{6}$/i.test(value))return;
    const before=objectSnapshot(c),doc=documentFor(c);
    // Parent transforms can move or scale descendants. Process parents first, then
    // resolve selected descendants against their new bounds before changing them.
    const geometry=['x','y','w','h'].includes(k);
    const targets=geometry?list.slice().sort((a,b)=>ge13Ancestors(a,doc.objects).length-ge13Ancestors(b,doc.objects).length):list;
    try{
      for(const target of targets){
        const currentDoc=geometry&&target.blockId?documentFor(c):doc;
        const o=geometry&&target.blockId?currentDoc.objects.find(item=>objectToken(item)===objectToken(target)):target;
        if(!o)throw Error('یکی از عناصر انتخاب‌شده در دسترس نیست.');
        if(field.value(o)===value)continue;
        let values=null;
        if(['wordSpacing','latinTracking','baselineStep'].includes(k))
          values={geTypography:vGe07TextSettings({...o.geTypography,[k]:value})};
        else if(k==='fontWeight'||k==='fontStyle'||k==='styleId')values={[k]:value};
        else if(k==='transparentBackground')values={background:value?'transparent':'#ffffff'};
        const ok=values?writeObjectValues(c,o,values):writeObjectProperty(c,o,k,value,currentDoc);
        if(!ok){restoreObjects(c,before);render();return;}
      }
      if(geometry&&selectedObjects(c).some(o=>Math.abs(o[k]-value)>1e-7))
        throw Error('این مقدار برای همهٔ عناصر انتخاب‌شده در محدودهٔ صفحه و بلوک قابل اعمال نیست.');
    }catch(error){restoreObjects(c,before);render();alert(String(error.message||error));return;}
    E.propertyEdit=null;
    before.__v96Title='ویرایش گروهی · '+field.title;
    const saved=commit(c,before,false);
    const panel=control.closest('.object-inspector');
    if(panel?.isConnected)panel.outerHTML=multiPropertyPanel(c);
    if(saved&&c.type==='page'&&!catalogContext(c)&&
      ['w','h','fontFamily','fontSize','fontWeight','fontStyle','styleId','textAlign','verticalAlign','direction','wordSpacing','latinTracking','baselineStep'].includes(k))
      list.filter(o=>o.type==='text').forEach(o=>V.textFlow?.schedule?.(c,o.id));
  }

  function writeObjectProperty(c,o,k,value,doc){
    if(['pageNumberDigits','pageNumberShape','pageNumberPosition','pageNumberMargin','pageNumberShapeColor'].includes(k)){
      if(o.type!=='pageNumber'||!ownObject(c,o))return false;
      const choices={pageNumberDigits:['en','fa'],pageNumberShape:Object.keys(v20PageNumberShapes),pageNumberPosition:['free','top-left','top-center','top-right','bottom-left','bottom-center','bottom-right']};
      if(choices[k]&&!choices[k].includes(value))return false;
      if(k==='pageNumberMargin'){value=Number(value);if(!Number.isFinite(value)||value<0||value>300)return false;}
      if(k==='pageNumberShapeColor'&&!/^#[0-9a-f]{6}$/i.test(value))return false;
      const patch={[k]:value};
      if(k==='pageNumberShape'&&v20PageNumberFillShape(value)&&!v20PageNumberFillShape(o.pageNumberShape)){
        Object.assign(patch,{color:'#ffffff',colorSource:'custom',verticalAlign:'middle',textAlign:'center'});
      }else if(k==='pageNumberShape'&&!v20PageNumberFillShape(value)&&v20PageNumberFillShape(o.pageNumberShape)){
        Object.assign(patch,{color:doc.style.textColor||'#152638',colorSource:'template'});
      }
      if(k==='pageNumberPosition'||k==='pageNumberMargin')Object.assign(patch,V.graphicsCore.scene.pageNumberGeometry({...o,...patch},doc.width,doc.height));
      return writeObjectValues(c,o,patch);
    }
    if(o.type==='ourWebsite'&&k.startsWith('website.')){
      try{return writeObjectValues(c,o,{websiteOptions:window.NspWebsite.clean({...o.websiteOptions,[k.slice(8)]:value})});}
      catch(error){alert(error.message);return false;}
    }
    if(['iranResume','worldResume'].includes(o.type)&&k.startsWith('map.')){
      try{return writeObjectValues(c,o,{mapOptions:window.NspResumeMap.clean({...o.mapOptions,[k.slice(4)]:value})});}
      catch(error){alert(error.message);return false;}
    }
    if(o.type==='text'&&v93FindStyle(o.styleId)&&['fontFamily','fontSize','color','colorSource'].includes(k))return;
    const allowed=['name','x','y','w','h','rotation','flipH','flipV','aspectRatioLocked','transformPivot','text','fontSize','fontFamily','textAlign','direction','verticalAlign','color','colorSource','background','objectFit','strokeColor','strokeWidth','strokeStyle','showOnFirstPage','blockResizeMode','opacity','shadowX','shadowY','shadowBlur','shadowStrength','borderWidth','borderColor','cornerRadius','pathData','pathFill','pathStroke','vectorClipEnabled'];if(!allowed.includes(k))return;
    if(k==='vectorClipEnabled'&&(!['image','vectorPath'].includes(o.type)||typeof value!=='boolean'))return;
    if(['pathData','pathFill','pathStroke'].includes(k)){if(o.type!=='vectorPath')return;try{window.NSPIllustrator.validate({...o,[k]:value});}catch(error){alert(error.message);return;}}
    const effects=['opacity','shadowX','shadowY','shadowBlur','shadowStrength','borderWidth','borderColor','cornerRadius'];
    if(effects.includes(k)&&(!ownObject(c,o)||!['image','shape','circle'].includes(o.type)||(k==='cornerRadius'&&o.type==='circle')))return;
    if(['flipH','flipV','aspectRatioLocked'].includes(k)&&typeof value!=='boolean')return;
    if(['rotation','flipH','flipV','transformPivot'].includes(k)&&o.type==='block')return;
    if(k==='transformPivot'&&!['center','top-left','top-center','top-right','middle-left','middle-right','bottom-left','bottom-center','bottom-right'].includes(value))return;
    if(k==='showOnFirstPage'&&(o.type!=='pageNumber'||typeof value!=='boolean'))return;
    if(k==='blockResizeMode'&&(o.type!=='block'||!['frame','proportional'].includes(value)))return;
    if(k==='colorSource'&&!['template','custom'].includes(value))return;
    if(k==='verticalAlign'&&!['top','middle','bottom'].includes(value))return;
    if(k==='textAlign'&&!['left','right','center','justify'].includes(value))return;
    if(k==='direction'&&!['rtl','ltr'].includes(value))return;
    if(k==='strokeStyle'&&!['solid','dashed','dotted'].includes(value))return;
    if(k==='objectFit'&&!['contain','cover','fill','none'].includes(value))return;
    if(k==='borderColor'&&!/^#[0-9a-f]{6}$/i.test(String(value)))return;
    const values={};
    if(k==='pathData'&&o.svgData)values.svgData=undefined;
    if(['x','y','w','h','rotation','fontSize','strokeWidth','opacity','shadowX','shadowY','shadowBlur','shadowStrength','borderWidth','cornerRadius'].includes(k)){
      value=Number(value);if(!Number.isFinite(value))return;
      const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
      if(k==='rotation'&&(value< -360||value>360)){alert('زاویه باید بین ۳۶۰- و ۳۶۰ درجه باشد.');return;}
      if(k==='x')value=cap(value,0,Math.max(0,doc.width-o.w));
      if(k==='y')value=cap(value,0,Math.max(0,doc.height-o.h));
      if(k==='w')value=cap(value,1,doc.width-o.x);
      if(k==='h')value=cap(value,1,doc.height-o.y);
      if(k==='fontSize')value=cap(value,6,200);
      if(k==='strokeWidth')value=cap(value,o.type==='vectorPath' ? 0.01 : 1,50);
      if(k==='opacity')value=cap(value,0,100)/100;
      if(k==='shadowX'||k==='shadowY')value=cap(value,-100,100);
      if(k==='shadowBlur'||k==='shadowStrength')value=cap(value,0,100);
      if(k==='borderWidth')value=cap(value,0,30);
      if(k==='cornerRadius')value=cap(value,0,200);
    }
    if(k==='colorSource'&&value==='custom'&&o.colorSource==='template')values.color=doc.style.textColor||'#152638';
    values[k]=value;if(k==='color')values.colorSource='custom';
    if(k==='transformPivot'){
      // Moving the origin must not move the painted corners of the object.
      const [x,y]=geWorldPoint(o,0,0),f=geObjectFrame({...o,transformPivot:value});
      const [ox,oy]=geFrameOffset(f,o.w,o.h,0,0);
      values.x=x-ox;values.y=y-oy;
      if(values.x< -1e-7||values.y< -1e-7||values.x+o.w>doc.width+1e-7||values.y+o.h>doc.height+1e-7){
        alert('تغییر مبدأ بدون جابه‌جایی عنصر در این موقعیت ممکن نیست.');return;
      }
    }
    if((k==='w'||k==='h')&&o.aspectRatioLocked===true){
      // Paired dimensions may be fractional, as in pointer and keyboard scaling.
      // Rounding before the shared size guard rejects valid proportional edits.
      if(k==='w')values.h=o.h*(value/o.w);
      else values.w=o.w*(value/o.h);
    }
    const next=Object.assign({},o,values),geometry=['x','y','w','h','rotation','flipH','flipV','transformPivot'];
    if(geometry.includes(k)&&(!ge13SizeValid(o,next)||!v98BoundsValid(c,doc,next))){
      alert('تبدیل انجام نشد: گوشه‌ها باید داخل صفحه و Region Block باقی بمانند.');return;
    }
    if(o.type==='block'&&['x','y','w','h'].includes(k)){
      const moved=ge13RegionGeometry(c,doc,o,next,o.blockResizeMode==='proportional');
      if(!moved){alert('تغییر Region متوقف شد: قفل، جریان متن، نسبت یا محدودهٔ عضو معتبر نیست.');return;}
      return writeObjectValues(c,o,values)&&moved.slice(1).every(([child,v])=>writeObjectValues(c,child,v));
    }
    return writeObjectValues(c,o,values);
  }
  function property(c,k,value,liveElement){
    if(!c||locked(c)||selectedTokens(c).length!==1)return;const o=currentObject(c);if(!o||objectLocked(c,o))return;
    const before=objectSnapshot(c);
    if(!writeObjectProperty(c,o,k,value,documentFor(c))){restoreObjects(c,before);return;}
    const changed=JSON.stringify(before)!==JSON.stringify(objectSnapshot(c));
    if(!changed){if(!liveElement)E.propertyEdit=null;return;}
    const prior=E.propertyEdit,token=objectToken(o);
    const sameEdit=!!liveElement&&prior&&prior.element===liveElement&&prior.context===key(c)&&prior.objectId===token&&prior.property===k&&prior.epoch===E.epoch;
    E.propertyEdit=liveElement?{element:liveElement,context:key(c),objectId:token,property:k,epoch:E.epoch}:null;
    let saved;
    if(sameEdit&&ge20CanCoalesce(c,before)&&!o.blockId&&o.type!=='block'&&!record(c)?.visualObjects?.some(x=>x.geAutoLayout?.reactive)){
      saved=ge20Coalesce(c,before);
    }else saved=commit(c,before,false);
    if(!saved&&k==='name'&&liveElement?.isConnected){
      const restored=resolvedObject(c,token);if(restored)liveElement.value=restored.name||'';
    }
    if(saved&&!liveElement&&o.type==='text'&&c.type==='page'&&!catalogContext(c)&&
       ['w','h','fontSize','fontFamily','textAlign','direction','verticalAlign'].includes(k))
      V.textFlow?.schedule?.(c,o.id);
  }

  // RR-076: derive Region membership from persistent page objects, not only rendered selection.
  function v231CascadeIds(c,list){
    const source=objects(c,true),ids=new Set(list.map(o=>o.id)),doc=documentFor(c);
    let more=true;
    while(more){
      more=false;
      for(const o of source){
        if(ids.has(o.id))continue;
        if(o.blockId&&ids.has(o.blockId)){ids.add(o.id);more=true;continue;}
        // Legacy V230 files contain fully enclosed lines on another layer
        // with blockId="". Treat such items as visually owned by the Region.
        if(o.blockId||o.type==='block')continue;
        const parent=source.find(p=>p.type==='block'&&ids.has(p.id)&&!p.blockId&&!source.some(x=>x.type==='block'&&x.blockId===p.id)&&
          v98BoundsValid(c,doc,{...o,blockId:p.id},p));
        if(parent){ids.add(o.id);more=true;}
      }
    }
    return ids;
  }
  let v231Clipboard=null,v231PasteSerial=0;
  function v231CopyObjects(c,cut=false){
    if(!c||locked(c))return false;
    const keys=new Set(expandBlocks(c,expandGroups(c,selectedTokens(c))));
    const list=documentFor(c).objects.filter(o=>keys.has(objectToken(o)));
    if(!list.length||list.some(o=>!ownObject(c,o))||cut&&list.some(o=>objectLocked(c,o)))return false;
    const ids=v231CascadeIds(c,list);
    const originals=objects(c,true).filter(o=>ids.has(o.id));
    if(!originals.length)return false;
    if(originals.some(o=>ge13Protected(c,o))){
      alert('پیش از کپی یا برش جریان متن، رابطهٔ صفحات و متن کامل را صریحاً تعیین تکلیف کنید.');return false;
    }
    const clip={workspaceId:state.activeWorkspaceId,portfolioId:c.portfolioId||state.activePortfolioId,objects:copy(originals)};
     const owner=state,epoch=E.epoch,priorClipboard=v231Clipboard,priorSerial=v231PasteSerial;
     const publish=()=>{
       if(state!==owner||E.epoch!==epoch||v231Clipboard!==priorClipboard||v231PasteSerial!==priorSerial){
         if(cut)alert('محیط ویرایش تغییر کرده است؛ کلیپ‌بورد قبلی بازنویسی نشد.');
         return false;
       }
       v231Clipboard=clip;
       v231PasteSerial=0;
       v284SyncToolbar(c);
       return true;
     };
     if(cut){
       const removed=mutate(c,'delete-object',ids);
       if(removed&&typeof removed.then==='function')return removed.then(ok=>ok?publish():false);
       if(!removed)return false;
     }
     return publish();
  }
  function v231PasteObjects(c){
    if(!c||locked(c)||!v231Clipboard||v231Clipboard.workspaceId!==state.activeWorkspaceId)return false;
    const source=copy(v231Clipboard.objects);
    if(!source.length)return false;
    if((c.portfolioId||state.activePortfolioId)!==v231Clipboard.portfolioId&&source.some(o=>o.nspBinding||o.type==='nspComponent')){
      alert('این عنصر به دادهٔ پورتفولیو مبدأ وابسته است؛ در پورتفولیو مقصد عنصر تازه ایجاد کنید.');return false;
    }
    if(source.some(o=>o.type==='custom')){
      try{
        const defs=state.customComponents||[],ids=new Set(defs.filter(d=>!d.nspBase).map(d=>d.id));
        if(source.some(o=>o.type==='custom'&&!ids.has(o.componentId)))throw Error('تعریف کامپوننت چسبانده‌شده دیگر در این پروژه وجود ندارد.');
        if(catalogContext(c)){
          const draft=catalogDraft?.page,id=catalogDraft?.definitionId;
          if(!ids.has(id)||draft?.nspEditorDraft)throw Error('کامپوننت عمومی فقط در صفحه یا تعریف عمومی مجاز است.');
          vGeComponentGraph(defs.map(d=>d.id===id?{...d,objects:[...(draft.visualObjects||[]),...source]}:d));
        }
      }catch(e){alert(String(e.message||e));return false;}
    }
    const doc=documentFor(c);
    const bounds=source.map(o=>{const q=v96Box(o);return {left:Math.min(o.x,q.left),top:Math.min(o.y,q.top),right:Math.max(o.x+o.w,q.right),bottom:Math.max(o.y+o.h,q.bottom)};});
    if(bounds.some(q=>!Object.values(q).every(Number.isFinite)))return false;
    const minX=Math.min(...bounds.map(q=>q.left)),minY=Math.min(...bounds.map(q=>q.top)),maxX=Math.max(...bounds.map(q=>q.right)),maxY=Math.max(...bounds.map(q=>q.bottom));
    if(maxX-minX>doc.width||maxY-minY>doc.height)return alert('انتخاب کامل بدون تغییر هندسه در صفحهٔ مقصد جا نمی‌شود.');
    const offset=18+(v231PasteSerial%5)*10;
    const dx=Math.max(-minX,Math.min(offset,doc.width-maxX)),dy=Math.max(-minY,Math.min(offset,doc.height-maxY));
    const ids=new Map(source.map(o=>[o.id,uid()])),groups=new Map(),layer=activeLayer(c);
    const next=source.map(o=>{
      const n={...o,id:ids.get(o.id)};
      n.x=o.x+dx;
      n.y=o.y+dy;
      if(o.blockId&&ids.has(o.blockId))n.blockId=ids.get(o.blockId);
      else delete n.blockId;
      if(o.groupId){
        if(!groups.has(o.groupId))groups.set(o.groupId,'group-'+uid());
        n.groupId=groups.get(o.groupId);n.groupOrigin=c.type;n.groupOwnerId=c.id;
      }
      if(o.flowFullText!=null){
       n.text=String(o.flowFullText);
       if(o.geFlowRuns!==undefined)n.geTextRuns=copy(o.geFlowRuns);
      }
      for(const k of ['origin','ownerId','groupKey','layerKey','renderVisible','layerVisible','flowFullText','flowId','flowContinuationId','geFlowRuns','geFlowStyleMetrics'])delete n[k];
      if(layer)Object.assign(n,layerValues(layer));
      return n;
    });
    const pastedGraph=ge13Graph(next);
    if(!pastedGraph.unique||next.some(o=>!ge13Ancestors(o,[],pastedGraph)||
       !v98BoundsValid(c,doc,o,o.blockId?pastedGraph.byId.get(o.blockId):null))){
      alert('هندسه یا رابطهٔ Region در انتخاب چسبانده‌شده معتبر نیست.');return false;
    }
    const before=objectSnapshot(c),order=localObjectOrder(c,doc);
    before.__ge06Explicit=true;before.__v96Title='چسباندن با حفظ هندسه';
    objects(c,true).push(...next);
    record(c,true).objectOrder=order.concat(next.map(o=>ownToken(c,o)));
    const tokens=next.map(o=>ownToken(c,o));
    setSelection(c,tokens,tokens[tokens.length-1]);
    const saved=commit(c,before,true);
    if(saved)v231PasteSerial++;
    
    // Pasted artwork stays independent; pagination is an explicit command.
    return saved;
  }
  function mutate(c,action,cutIds=null){
    if(action==='duplicate'){v97Duplicate(c);return;}
    if(!c||locked(c))return;
    const doc=documentFor(c);let list=selectedObjects(c);if(!list.length)return;
    if(['delete-object','raise','lower','front','back'].includes(action)){
      const chosenTokens=['front','back'].includes(action)?expandGroups(c,list.map(objectToken)):list.map(objectToken);
      const expanded=new Set(expandBlocks(c,chosenTokens));list=doc.objects.filter(o=>expanded.has(objectToken(o)));
    }
    if(action==='group')list=groupingMembers(c,list);
    if(action==='ungroup')list=ungroupingMembers(c,list);
    if(action==='group'&&!canGroup(c,list))return;
    if(action==='ungroup'&&!canUngroup(c,list))return;
    // Lock guards still apply to movement and deletion; membership-only edits preserve child locks.
    const membershipOnly=action==='group'||action==='ungroup';
    if(action==='delete-object'){
      const regions=list.filter(o=>o.type==='block'&&ownObject(c,o));
      if(list.some(o=>objectLocked(c,o)))return alert('ابتدا قفل تمام اعضا و والدهای Region را باز کنید.');
      if(regions.length&&!confirm('Region Block و همهٔ فرزندان آن حذف شوند؟'))return;
    }else if(!membershipOnly&&action!=='toggle-lock'&&list.some(o=>objectLocked(c,o)))return;
    if(!['toggle-lock','delete-object','raise','lower','front','back','group','ungroup'].includes(action))return;
    if(list.some(o=>!ownObject(c,o)))return;
    const before=objectSnapshot(c);E.imageRequest=null;E.propertyEdit=null;const chosen=new Set(list.map(objectToken));
    if(action==='toggle-lock'){
      const graph=ge13DocGraph(c,doc);
      if(list.some(o=>{const p=ge13Ancestors(o,[],graph);return !p||p.some(x=>x.locked);}))return false;
      const value=!list.every(o=>o.locked);list.forEach(o=>writeObjectValues(c,o,{locked:value}));
    }
    if(action==='group'){
      const groupId='group-'+uid();list.forEach(o=>writeObjectValues(c,o,{groupId,groupOrigin:c.type,groupOwnerId:c.id}));
    }
    if(action==='ungroup')for(const o of list){
      const raw=objects(c,true).find(item=>item.id===o.id);
      raw.groupId='';delete raw.groupOrigin;delete raw.groupOwnerId;
    }
    if(action==='delete-object'){
      const deleted=cutIds||v231CascadeIds(c,list.filter(o=>ownObject(c,o)));
      if(doc.objects.some(o=>deleted.has(o.id)&&objectLocked(c,o)))return false;
      const page=record(c),portfolio=geOwner(c),pages=portfolio?.pages;
      if(page?.flowGenerated&&(page.visualObjects||[]).some(o=>deleted.has(o.id)&&o.flowContinuationId)){
        alert('برای حذف کادر ادامه، ابتدا صفحات ادامه را از مبدأ مستقل کنید.');return false;
      }
      const linked=pages?.filter(p=>p.flowGenerated?.sourcePageId===c.id&&deleted.has(p.flowGenerated.sourceObjectId))||[];
      if(linked.length){
        if(V.persistencePending||!confirm('کادر مبدأ حذف می‌شود؛ '+linked.length+' صفحهٔ ادامه با همهٔ محتوا مستقل و بدون حذف باقی می‌ماند. ادامه می‌دهید؟'))return false;
        const detached=V.textFlow.detachedPages(pages,c.id,deleted);
        if(!detached){alert('ابتدا قفل صفحه یا کادر ادامه را باز کنید.');return false;}
        const changed=copy(page);
        changed.visualObjects=changed.visualObjects.filter(o=>!deleted.has(o.id));
        if(Array.isArray(changed.objectOrder))changed.objectOrder=changed.objectOrder.filter(token=>{
          try{const t=JSON.parse(token);return !Array.isArray(t)||!deleted.has(t[2]);}catch{return true;}
        });
        try{ge13CheckMutation(c,before,changed.visualObjects);}catch(error){alert(String(error.message||error));return false;}
         const owner=state,next=detached.map(p=>p===page?changed:p);
         return (async()=>{
           if(!await V.gePageTxn(c,pages,next,'حذف کادر و حفظ ادامه‌ها'))return false;
           return v329AfterCommit(owner,()=>{
             if(owner.activePortfolioId!==portfolio.id||geOwner(c)!==portfolio||owner.pages!==next||portfolio.pages!==next)
               throw Error('دامنهٔ صفحات ثبت‌شده تغییر کرده است.');
             clearSelection(c);render();return true;
           });
         })();
      }
      if(deleted.size){
        setObjects(c,objects(c).filter(o=>!deleted.has(o.id)));
        const recordData=record(c,true);
        if(Array.isArray(recordData.objectOrder))
          recordData.objectOrder=recordData.objectOrder.filter(token=>{
            try{const v=JSON.parse(token);return !Array.isArray(v)||!deleted.has(v[2]);}
            catch{return true;}
          });
      }
      clearSelection(c);
    }
    if(['raise','lower','front','back'].includes(action)){
      const layers=doc.layers||[],order=[],extreme=action==='front'||action==='back';
      const boundary=extreme?layers[action==='front'?layers.length-1:0]:null;
      const canChangeLayer=extreme&&boundary&&ownLayer(c,boundary)&&list.every(o=>
        !o.blockId||chosen.has(objectToken(doc.objects.find(b=>b.type==='block'&&b.id===o.blockId&&ownObject(c,b))||{})));
      const selectedTokens=list.map(objectToken);
      if(canChangeLayer){
        // A block and its descendants move together; a lone block child stays inside its parent layer.
        list.forEach(o=>writeObjectValues(c,o,layerValues(boundary)));
      }
      layers.forEach(layer=>{
        const layerKey=layerToken(layer),stack=doc.objects.filter(o=>ownObject(c,o)&&o.layerKey===layerKey).map(objectToken);
        if(extreme){
          if(canChangeLayer){
            const rest=stack.filter(token=>!chosen.has(token));
            if(layerKey===layerToken(boundary)){
              if(action==='front')order.push(...rest,...selectedTokens);
              else order.push(...selectedTokens,...rest);
            }else order.push(...rest);
          }else{
            // Region Block membership prevents moving an individual child to another layer.
            const affected=stack.filter(token=>chosen.has(token)),rest=stack.filter(token=>!chosen.has(token));
            if(action==='front')order.push(...rest,...affected);
            else order.push(...affected,...rest);
          }
        }else{
          if(action==='raise'){for(let i=stack.length-2;i>=0;i--)if(chosen.has(stack[i])&&!chosen.has(stack[i+1]))[stack[i],stack[i+1]]=[stack[i+1],stack[i]];}
          else{for(let i=1;i<stack.length;i++)if(chosen.has(stack[i])&&!chosen.has(stack[i-1]))[stack[i],stack[i-1]]=[stack[i-1],stack[i]];}
          order.push(...stack);
        }
      });
      record(c,true).objectOrder=order;
    }
    const saved=commit(c,before,true);return saved;
  }
  const gePageStamp=p=>p? v275Fingerprint(p):null;
  const geOrder=pages=>pages.map(p=>p.id);
   // V335-PAGE-01: structural history is updated only after the operation's own receipt.
   async function gePageTxn(c,before,next,title,unchangedBefore=null,guardedPageIds=[]){
     const owner=state,portfolio=geOwner(c);
     if(!portfolio||portfolio.id!==owner.activePortfolioId||portfolio.pages!==before||owner.pages!==before||
        !v329CanMutate()||!next.some(p=>p.id===c.id))return false;
     const prior=unchangedBefore||before;
     const a=new Map(prior.map(p=>[p.id,p])),b=new Map(next.map(p=>[p.id,p]));
     if(a.size!==prior.length||b.size!==next.length)return false;
     const touched=new Set([...a.keys(),...b.keys()].filter(id=>a.get(id)!==b.get(id)&&gePageStamp(a.get(id))!==gePageStamp(b.get(id))));
     if(!touched.size)return true;
     for(const id of guardedPageIds)if(a.has(id)&&b.has(id))touched.add(id);
     const side=(pages,map)=>({order:geOrder(pages),items:[...touched].map(id=>[id,map.has(id)?ge11FreezeHistoryValue(copy(map.get(id))):null])});
     const transition={from:side(prior,a),to:side(next,b)};
     const historyEntry={...objectSnapshot(c),gePageTransition:transition,__v91Transition:title};
     const h=history(c),oldPast=h.past,oldFuture=h.future,priorPast=h.past.slice(),priorFuture=h.future.slice();
     const undoNumber=v363TryNumberBeforePageChange(owner);
     if(!undoNumber)return false;
     owner.pages=next;v13SyncPages();
     if(!await v329PersistChange(owner,()=>{owner.pages=before;undoNumber();v13SyncPages();}))return false;
     return v329AfterCommit(owner,()=>{
       if(geOwner(c)!==portfolio||owner.pages!==next||portfolio.pages!==next||history(c)!==h||
          h.past!==oldPast||h.future!==oldFuture||h.past.length!==priorPast.length||h.future.length!==priorFuture.length||
          h.past.some((e,i)=>e!==priorPast[i])||h.future.some((e,i)=>e!==priorFuture[i]))throw Error('دامنه یا تاریخچهٔ عملیات چندصفحه‌ای تغییر کرد.');
       h.past.push(historyEntry);if(h.past.length>100)h.past.shift();h.future=[];
       return true;
     });
   }
   V.gePageTxn=gePageTxn;
   async function geApplyPageTxn(c,h,entry,redo){
     const owner=state,portfolio=geOwner(c),pages=portfolio?.pages;
     if(!pages||pages!==owner.pages||portfolio.id!==owner.activePortfolioId||!v329CanMutate())return false;
     const {from,to}=entry.gePageTransition,expected=redo?from:to,desired=redo?to:from;
     const live=new Map(pages.map(p=>[p.id,p]));
     // Preserve unrelated page edits and reject structural divergence.
     if(JSON.stringify(geOrder(pages))!==JSON.stringify(expected.order)||
        expected.items.some(([id,p])=>gePageStamp(live.get(id))!==gePageStamp(p)||live.get(id)?.locked||live.get(id)?.contentLocked)){
       alert('صفحات این عملیات تغییر کرده یا قفل شده‌اند. بازگردانی گروهی انجام نشد؛ هیچ صفحه‌ای تغییر نکرد.');return false;
     }
     const source=redo?h.future:h.past,destination=redo?h.past:h.future;
     if(source[source.length-1]!==entry)return false;
     const priorSource=source.slice(),priorDestination=destination.slice();
     for(const [id,p] of desired.items)if(p)live.set(id,copy(p));else live.delete(id);
     const next=desired.order.map(id=>live.get(id));
     const undoNumber=v363TryNumberBeforePageChange(owner);
     if(!undoNumber)return false;
     owner.pages=next;v13SyncPages();
     if(!await v329PersistChange(owner,()=>{owner.pages=pages;undoNumber();v13SyncPages();}))return false;
     return v329AfterCommit(owner,()=>{
       if(geOwner(c)!==portfolio||owner.pages!==next||portfolio.pages!==next||history(c)!==h||
          (redo?h.future:h.past)!==source||(redo?h.past:h.future)!==destination||
          source.length!==priorSource.length||destination.length!==priorDestination.length||
          source.some((e,i)=>e!==priorSource[i])||destination.some((e,i)=>e!==priorDestination[i]))throw Error('دامنه یا گام تاریخچه تغییر کرد.');
       source.pop();destination.push(entry);
       clearSelection(c);render();return true;
     });
   }
  function v91GoToHistoryStep(c,target) {
    if(!c||locked(c)||!Number.isInteger(target)||V.saveBlocked||V.saveError||V.persistencePending||E.drag)return false;
    const h=history(c),total=h.past.length+h.future.length;
    if(target<0||target>total||target===h.past.length)return false;
    if(E.inline)return false;
    const distance=target-h.past.length,redo=distance>0;
    const entries=redo?h.future.slice(-distance):h.past.slice(distance);
    if(entries.some(e=>e.gePageTransition)){
      if(Math.abs(distance)!==1){alert('برای عبور از عملیات چندصفحه‌ای، یک گام در هر بار بازگردانید.');return false;}
      return geApplyPageTxn(c,h,entries[0],redo);
    }
    E.imageRequest=null;E.propertyEdit=null;
    const original=objectSnapshot(c),oldPast=h.past.slice(),oldFuture=h.future.slice();
    const conflict=()=>{restoreObjects(c,original);h.past=oldPast;h.future=oldFuture;render();alert('محتوای فعلی با تاریخچهٔ ثبت‌شده تطابق ندارد؛ بازگردانی انجام نشد.');return false;};
    while(h.past.length>target){
      const next=h.past[h.past.length-1],previous=objectSnapshot(c);
      if(!ge20Matches(next,previous))return conflict();
      h.past.pop();
      const entry=ge11HistoryEntry(previous,next,next.__v91Transition);
      restoreObjects(c,next);ge20Remember(entry,objectSnapshot(c));h.future.push(entry);
    }
    while(h.past.length<target){
      const next=h.future[h.future.length-1],previous=objectSnapshot(c);
      if(!ge20Matches(next,previous))return conflict();
      h.future.pop();
      const entry=ge11HistoryEntry(previous,next,next.__v91Transition);
      restoreObjects(c,next);ge20Remember(entry,objectSnapshot(c));h.past.push(entry);
    }
    if(c.type==='page'&&!v122SaveByScope(c)){
      restoreObjects(c,original);h.past=oldPast;h.future=oldFuture;render();return false;
    }
    if(!currentObject(c)&&!selectedTokens(c).length)E.selected.delete(key(c));
    render();
    return true;
  }
  function undo(c,redo) {
    if(!c)return false;const h=history(c);
    return v91GoToHistoryStep(c,h.past.length+(redo?1:-1));
  }
  function v274NativeTextUndo(target){
    if(target?.isContentEditable||target?.closest?.('textarea,[contenteditable="true"]'))return true;
    return !!target?.matches?.('input')&&['text','search','email','url','tel','password','number'].includes(target.type);
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-v91-history-step]');
    if(!button||button.disabled||!E.current)return;
    event.preventDefault();v91GoToHistoryStep(E.current,Number(button.dataset.v91HistoryStep));
    V.dock?.open?.('history');
  });
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||document.querySelector('.v275-leave-dialog[open]')||!E.current||!(event.ctrlKey||event.metaKey)||event.altKey||!document.querySelector('[data-v13-editor]'))return;
    if(v274NativeTextUndo(event.target))return;
    const k=event.code==='KeyZ'?'z':event.code==='KeyY'?'y':String(event.key).toLowerCase(),redo=k==='y'||(k==='z'&&event.shiftKey);
    if(k!=='z'&&k!=='y')return;
    event.preventDefault();undo(E.current,redo);
  });
  const ge07Rich=V.graphicsCore.richText;
  const ge07Live=(edit)=>E.inline===edit&&edit.input.isConnected&&edit.epoch===E.epoch;
  function ge07ParagraphPanel(c,o,off){
    if(!ownObject(c,o)||o.type!=='text'||o.sourceTextLayout||V.nsp?.definitionEditor?.isDraft?.())return '';
    const d=off?'disabled':'',p=vGe07TextSettings(o.geTypography||{}),number=(key,text,min,max)=>
      '<label>'+text+' <input type="number" step="0.1" min="'+min+'" max="'+max+'" data-ge07-paragraph="'+key+'" value="'+(p[key]??0)+'" '+d+'></label>';
    return '<details class="ge07-paragraph no-print" data-ge07-id="'+html(o.id)+'"><summary>استایل پاراگراف · Typography</summary>'+
      '<label>الگو <select data-ge07-paragraph="preset" '+d+'><option value="">بدون تغییر الگو</option><option value="body">متن</option>'+
      '<option value="caption">زیرنویس</option><option value="heading">تیتر</option></select></label>'+
      number('wordSpacing','فاصلهٔ واژه (px)',-2,30)+number('latinTracking','فاصلهٔ حروف لاتین (px)',-2,12)+
      number('baselineStep','گام Baseline در همین کادر (۰ خاموش)',0,100)+
      '<p class="muted">Tracking فقط روی دنباله‌های لاتین است و اتصال حروف فارسی تغییر نمی‌کند.</p>'+
      '<button type="button" class="btn" data-ge07-paragraph-apply '+d+'>اعمال پاراگراف</button></details>';
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest?.('[data-ge07-paragraph-apply]'),c=E.current,o=currentObject(c);
    if(!b||b.disabled||!c||!o||o.id!==b.closest('[data-ge07-id]')?.dataset.ge07Id||o.type!=='text'||o.sourceTextLayout||
       !ownObject(c,o)||locked(c)||objectLocked(c,o)||E.inline)return;
    event.preventDefault();event.stopPropagation();
    try{
      const view=b.closest('[data-ge07-id]'),read=k=>view.querySelector('[data-ge07-paragraph="'+k+'"]');
      const preset=read('preset').value,computed={wordSpacing:read('wordSpacing').valueAsNumber,latinTracking:read('latinTracking').valueAsNumber,baselineStep:read('baselineStep').valueAsNumber};
      const next={geTypography:vGe07TextSettings(computed)},before=objectSnapshot(c);
      if(preset==='body')Object.assign(next,{lineHeight:1.5,textAlign:'justify',verticalAlign:'top'});
      else if(preset==='caption')Object.assign(next,{lineHeight:1.25,verticalAlign:'top'});
      else if(preset==='heading')Object.assign(next,{lineHeight:1.18,verticalAlign:'top'});
      if(!writeObjectValues(c,o,next))return;
      before.__v96Title='استایل پاراگراف';
      if(commit(c,before,true)&&c.type==='page'&&!catalogContext(c))V.textFlow?.schedule?.(c,o.id);
    }catch(error){alert(String(error.message||error));}
  },true);
  function ge07Synchronize(edit){
    if(!edit.rich)return;
    const next=edit.input.value;
    if(next!==edit.lastValue){
      edit.runs=ge07Rich.rebase(edit.lastValue,next,edit.runs);
      edit.lastValue=next;
    }
  }
  function ge07Format(edit,kind){
    if(!ge07Live(edit)||!edit.rich||edit.composing)return false;
    ge07Synchronize(edit);
    const input=edit.input,a=input.selectionStart,b=input.selectionEnd;
    if(a===b){if(edit.status)edit.status.textContent='ابتدا بخشی از متن را انتخاب کنید.';return false;}
    try{
      const covering=edit.runs.find(r=>r.start<=a&&r.end>=b);
      const patch=kind==='bold'||kind==='italic'?{[kind]:!covering?.style?.[kind]}:
       kind==='rtl'||kind==='ltr'?{dir:kind}:kind==='color'?{color:edit.ink}:
       kind==='emphasis'?{bold:true,italic:true}:kind==='normal'?{bold:false,italic:false}:null;
      if(!patch)return false;
      edit.runs=ge07Rich.applyFormat(input.value,edit.runs,a,b,patch);
      edit.styled=true;
      const direction=input.selectionDirection;input.focus({preventScroll:true});input.setSelectionRange(a,b,direction);
      if(edit.status)edit.status.textContent='استایل ثبت موقت شد؛ Ctrl+Enter برای اعمال.';
      v233CheckInlineOverflow(edit);return true;
    }catch(error){if(edit.status)edit.status.textContent=String(error.message||error);return false;}
  }
  function ge07InlineToolbar(edit){
    const host=edit.element.closest('[data-v13-editor]')?.querySelector('.v13-tools');
    if(!host||!edit.rich)return;
    const tools=document.createElement('span');tools.className='ge07-inline-tools no-print';tools.dataset.ge07InlineTools='';
    const ink=document.createElement('input');ink.type='color';ink.value=edit.ink;
    ink.setAttribute('aria-label','رنگ آزاد نویسه');ink.addEventListener('input',()=>{edit.ink=ink.value;});
    tools.append(ink);
    const buttons=[['bold','Bold'],['italic','Italic'],['rtl','RTL'],['ltr','LTR'],['color','اعمال رنگ'],
      ['emphasis','استایل تأکید'],['normal','استایل عادی']];
    for(const [kind,label] of buttons){
      const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;b.setAttribute('aria-label','استایل انتخاب: '+label);
      b.addEventListener('pointerdown',e=>e.preventDefault());
      b.addEventListener('click',()=>ge07Format(edit,kind));tools.append(b);
    }
    const status=document.createElement('span');status.setAttribute('role','status');status.className='muted';tools.append(status);
    edit.tools=tools;edit.status=status;host.append(tools);
  }

  function finishInline(accept,redraw){
    const edit=E.inline;if(!edit)return;
    if(edit.composing&&accept){edit.deferredFinish=true;return;}
    if(accept){
      try{ge07Synchronize(edit);}catch(error){
        if(edit.status)edit.status.textContent='متن هنوز در ویرایشگر محفوظ است: '+String(error.message||error);
        edit.input.focus({preventScroll:true});return;
      }
    }
    if(edit.flowTimer)clearTimeout(edit.flowTimer);
    E.inline=null;
    const changedText=edit.input.value!==edit.initialInput;
    const value=changedText||edit.styled?edit.input.value:edit.original,target=resolvedObject(edit.context,edit.token);
    const valid=accept&&edit.epoch===E.epoch&&E.current&&key(E.current)===key(edit.context)&&target&&
      ownObject(edit.context,target)&&!locked(edit.context)&&!objectLocked(edit.context,target);
    edit.tools?.remove();edit.input.remove();edit.text.style.visibility='';
    // Rendering or copying a range must never interpret pasted markup.
    edit.text.innerHTML=valid&&(changedText||edit.styled)?vGe07RenderedText(target,value,edit.runs||[]):edit.originalMarkup;
    if(target?.sourceTextLayout&&valid&&changedText){
      const typography=window.NSPIllustrator.textMarkup({...target,text:value}),holder=document.createElement('div');
      holder.innerHTML=typography.content||'<div class="v13-object-text"></div>';
      const restored=holder.querySelector('.v13-object-text');
      if(restored)edit.text.innerHTML=restored.innerHTML;
    }
    edit.element.classList.remove('v18-inline-editing');
    if(valid&&(changedText||edit.styled)){
      const before=objectSnapshot(edit.context),values={text:value};
      if(target.flowFullText!=null)values.flowFullText=value;
      if(edit.rich&&(edit.styled||edit.runs.length||target.geTextRuns!==undefined||target.geFlowRuns!==undefined)){
        values.geTextRuns=edit.runs;
        if(target.flowFullText!=null)values.geFlowRuns=edit.runs;
      }
      writeObjectValues(edit.context,target,values);
      const saved=commit(edit.context,before,redraw===true?false:null);
      if(!saved){render();return;}
      if(edit.context.type==='page'&&!catalogContext(edit.context))V.textFlow?.schedule?.(edit.context,target.id);
    }
    if(E.current&&key(E.current)===key(edit.context)){
      const c=edit.context,h=history(c);
      document.querySelectorAll('[data-v13-dirty]').forEach(node=>{node.textContent=v107StorageText(c);});
      document.querySelectorAll('[data-v13-action="undo"]').forEach(button=>{button.disabled=locked(c)||!h.past.length;});
      document.querySelectorAll('[data-v13-action="redo"]').forEach(button=>{button.disabled=locked(c)||!h.future.length;});
      const historyHost=document.querySelector('[data-v91-history]');if(historyHost)historyHost.innerHTML=historyPanel(c);
    }
    if(V.refreshStatus)V.refreshStatus();
  }

  // Overflow is advisory while the native textarea owns caret and IME.
  // Existing Text Flow still commits the full manuscript and paginates on save.
  function v233CheckInlineOverflow(edit,delay=180){
    if(!edit||edit.context?.type!=='page'||edit.composing||!V.textFlow?.split)return;
    if(edit.flowTimer)clearTimeout(edit.flowTimer);
    edit.flowTimer=setTimeout(()=>{
      edit.flowTimer=null;
      if(!ge07Live(edit)||edit.composing)return;
      const current=resolvedObject(edit.context,edit.token);
      if(!current||current.type!=='text'||current.sourceTextLayout||locked(edit.context)||objectLocked(edit.context,current))return;
      try{
        ge07Synchronize(edit);
        const doc=documentFor(edit.context),frame=doc.objects.find(o=>objectToken(o)===edit.token)||current;
        const parts=V.textFlow.split(edit.input.value,{...frame,geTextRuns:edit.runs||[],geFlowRuns:undefined},doc.style);
        if(parts.length>1&&edit.status)edit.status.textContent='متن در کادر جا نمی‌شود؛ پس از ثبت، به صفحهٔ ادامه تقسیم می‌شود.';
      }catch(error){
        if(edit.status)edit.status.textContent='متن هنوز در ویرایشگر محفوظ است: '+String(error.message||error);
      }
    },delay);
  }
  function beginInline(c,token){
    if(E.inline?.token===token&&key(E.inline.context)===key(c))return;
    finishInline(true,false);
    const o=resolvedObject(c,token);if(!o||o.type!=='text'||locked(c)||objectLocked(c,o)||!ownObject(c,o))return;
    setSelection(c,[token],token);E.imageRequest=null;E.propertyEdit=null;E.lastCanvasClick=null;
    render();
    const element=Array.from(document.querySelectorAll('[data-v13-canvas-host] [data-v13-object-token]')).find(el=>el.dataset.v13ObjectToken===token);
    const text=element?.querySelector('.v13-object-text');if(!element||!text)return;
    const input=document.createElement('textarea');input.dataset.v18InlineEditor='';input.value=String(o.flowFullText??o.text??'');input.setAttribute('aria-label','ویرایش متن روی بوم');input.spellcheck=false;
    Object.assign(input.style,{position:'absolute',inset:'0',width:'100%',height:'100%',minHeight:'0',maxWidth:'none',margin:'0',padding:'0',resize:'none',border:'0',borderRadius:'0',outline:'2px solid #087b80',background:'rgba(255,255,255,.94)',color:'inherit',font:'inherit',lineHeight:'inherit',textAlign:'inherit',direction:'inherit',whiteSpace:'pre-wrap',overflowWrap:'anywhere',overflow:'hidden',pointerEvents:'auto',zIndex:'15'});
    input.style.paddingTop=Math.max(0,Number(text.offsetTop)||0)+'px';
    text.style.visibility='hidden';element.appendChild(input);element.classList.add('v18-inline-editing');
    const original=String(o.flowFullText??o.text??''),prior=o.geFlowRuns||o.geTextRuns||[];
    const rich=!o.sourceTextLayout&&!V.nsp?.definitionEditor?.isDraft?.()&&original.length<=ge07Rich.MAX_TEXT;
    const edit={context:copy(c),token,input,text,element,original,originalMarkup:text.innerHTML,
      initialInput:input.value,lastValue:input.value,rich,runs:rich?ge07Rich.rebase(original,input.value,prior):[],
      ink:'#0874a2',epoch:E.epoch};E.inline=edit;
    ge07InlineToolbar(edit);
    input.addEventListener('compositionstart',()=>{edit.composing=true;if(edit.flowTimer)clearTimeout(edit.flowTimer);});
    input.addEventListener('compositionend',()=>{
      edit.composing=false;
      if(E.inline!==edit)return;
      try{ge07Synchronize(edit);}catch(error){if(edit.status)edit.status.textContent=String(error.message||error);}
      if(edit.deferredFinish&&document.activeElement!==input)finishInline(true,false);
      else v233CheckInlineOverflow(edit);
    });
    input.addEventListener('input',event=>{
      if(E.inline!==edit||event.isComposing||edit.composing)return;
      try{ge07Synchronize(edit);}catch(error){if(edit.status)edit.status.textContent=String(error.message||error);return;}
      text.innerHTML=vGe07RenderedText(o,input.value||' ',edit.runs);
      input.style.paddingTop=Math.max(0,Number(text.offsetTop)||0)+'px';
      v233CheckInlineOverflow(edit,event.inputType==='insertFromPaste'?0:180);
    });
    const mime='application/x-nsp-rich-text-v1';
    input.addEventListener('copy',event=>{
      if(!edit.rich||edit.composing||!event.clipboardData||input.selectionStart===input.selectionEnd)return;
      try{
       ge07Synchronize(edit);
       const {selectionStart:a,selectionEnd:b}=input,plain=input.value.slice(a,b);
       const runs=ge07Rich.normalizeRuns(plain,ge07Rich.sliceRuns(edit.runs,a,b));
       const data=JSON.stringify({text:plain,runs});
       if(data.length>350000)return;
       event.clipboardData.setData('text/plain',plain);
       event.clipboardData.setData(mime,data);
       event.preventDefault();
      }catch{/* Native plain text stays available. */}
    });
    input.addEventListener('paste',event=>{
      if(edit.composing||event.isComposing)return;
      const data=event.clipboardData?.getData(mime);
      if(edit.rich&&data&&data.length<=350000){
       try{
        ge07Synchronize(edit);
        const item=JSON.parse(data),plain=event.clipboardData.getData('text/plain');
        if(typeof item.text!=='string'||item.text!==plain||item.text.includes('\r')||!Array.isArray(item.runs))throw Error('clipboard');
        const old=input.value,{selectionStart:a,selectionEnd:b}=input,next=old.slice(0,a)+plain+old.slice(b);
        if(!ge07Rich.isSafeBoundary(old,a)||!ge07Rich.isSafeBoundary(old,b))throw Error('grapheme');
        const shift=(rows,d)=>rows.map(t=>({...t,start:t.start+d,end:t.end+d}));
        const normalized=ge07Rich.normalizeRuns(next,[
         ...ge07Rich.sliceRuns(edit.runs,0,a),
         ...shift(ge07Rich.normalizeRuns(plain,item.runs),a),
         ...shift(ge07Rich.sliceRuns(edit.runs,b,old.length),a+plain.length)]);
        event.preventDefault();input.setRangeText(plain,a,b,'end');edit.lastValue=next;
        edit.runs=normalized;edit.styled=true;
        text.innerHTML=vGe07RenderedText(o,next||' ',normalized);
        v233CheckInlineOverflow(edit,0);return;
       }catch{/* No HTML parsing: fall back to the browser's plain textarea paste. */}
      }
      setTimeout(()=>{if(E.inline===edit)v233CheckInlineOverflow(edit,0);},0);
    });
    input.addEventListener('keydown',event=>{
      if(event.isComposing||edit.composing||event.keyCode===229)return;
      const mod=event.ctrlKey||event.metaKey,key=event.key.toLowerCase();
      if(edit.rich&&mod&&['b','i'].includes(key)){event.preventDefault();event.stopPropagation();ge07Format(edit,key==='b'?'bold':'italic');return;}
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finishInline(false,false);element.focus?.();}
      else if(event.key==='Enter'&&mod){event.preventDefault();event.stopPropagation();finishInline(true,false);}
    });
    input.addEventListener('blur',event=>{if(E.inline===edit&&!edit.tools?.contains(event.relatedTarget))finishInline(true,false);});
    input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length);
  }
  document.addEventListener('pointerdown',event=>{
    const edit=E.inline;
    if(!edit||edit.input.contains(event.target)||edit.tools?.contains(event.target))return;
    if(edit.composing){event.preventDefault();event.stopImmediatePropagation();return;}
    finishInline(true,false);
    if(E.inline===edit){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  document.addEventListener('dblclick',event=>{
    if(event.target.closest('[data-v18-inline-editor]'))return;
    const node=event.target.closest('[data-v13-canvas-host] [data-v13-object-token]');
    if(!node||!E.current)return;
    const c=E.current,token=node.dataset.v13ObjectToken,o=resolvedObject(c,token);
    if(!o)return;
    if(o.type==='text'){beginInline(c,token);event.preventDefault();return;}
    if(o.type==='image'&&!locked(c)&&!objectLocked(c,o)&&ownObject(c,o)){
      setSelection(c,[token],token);
      render();
      chooseObjectImage(c);
      event.preventDefault();
    }
    // Lines have no default double-click operation.
  });
  // Selection gestures are editor-only: no object writes, history or persistence.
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
    const before=objectSnapshot(c);before.__v96Title=title;
    if(!changes.every(([o,g])=>writeObjectValues(c,o,g))){restoreObjects(c,before);return;}
    const saved=commit(c,before,true);
    if(saved&&mode==='group-resize'&&c.type==='page'&&!catalogContext(c))
      changes.filter(([o])=>o.type==='text').forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
    document.querySelector('[data-v13-canvas-host] '+selector)?.focus({preventScroll:true});
  }
  function pointerDown(event){
    if(E.drag?.mode&&E.drag.mode!=='marquee'&&(!geDragCurrent(E.drag)||E.drag.record&&record(E.drag.context)!==E.drag.record))
      geEnd(E.drag,null,true);
    if(event.button!==0||event.isPrimary===false||E.drag||event.target.closest('[data-v18-inline-editor]'))return;
    const c=E.current,control=event.target.closest('[data-ge03-mode]');
    if(c&&control){geStartTransform(c,control,event);return;}
    const el=event.target.closest('[data-v13-object-token]');
    const blank=event.target.closest('[data-v13-canvas-host] [data-v13-surface]');
    const altMarquee=event.altKey&&!event.target.closest('button,input,select,textarea,[data-v13-resize],[data-v83-guide]');
    if(c&&blank&&(!el||altMarquee)){
      if(event.pointerType!=='touch'&&beginMarquee(c,blank,event))return;
      if(el)return;
      clearSelection(c);E.lastCanvasClick=null;render();event.preventDefault();return;
    }
    if(!el||!c||!el.closest('[data-v13-canvas-host]'))return;
    const token=el.dataset.v13ObjectToken,found=resolvedObject(c,token);if(!found)return;
    if((event.ctrlKey||event.metaKey||event.shiftKey)&&!event.target.closest('[data-v13-resize]')){selectTarget(c,token,event,false);E.lastCanvasClick=null;render();event.preventDefault();return;}
    const existingSelection=selectedTokens(c),memberHandle=!!event.target.closest('[data-v13-resize]')&&existingSelection.length===1&&existingSelection[0]===token;
    if(!memberHandle&&(!existingSelection.includes(token)||existingSelection.length<=1))selectTarget(c,token,event,false);
    else E.selected.set(key(c),token);
    const last=E.lastCanvasClick;
    const quickSecondClick=!event.target.closest('[data-v13-resize]')&&last&&last.context===key(c)&&last.token===token&&Date.now()-last.time<650&&Math.hypot(event.clientX-last.x,event.clientY-last.y)<12;
    if(found.type==='text'&&quickSecondClick){beginInline(c,token);event.preventDefault();return;}
    if(found.type==='image'&&quickSecondClick&&!locked(c)&&!objectLocked(c,found)&&ownObject(c,found)){
      // Re-rendering on the first click can suppress the browser's native dblclick event.
      // Detect the second pointer press directly, while the file picker still has user activation.
      setSelection(c,[token],token);E.lastCanvasClick=null;
      render();chooseObjectImage(c);
      event.preventDefault();return;
    }
    // Resolve every linked peer, even if the initial selection came from a single Layers row.
    // A locked group member blocks movement/resize of the entire linked selection.
    const list=selectedObjects(c),grouped=expandGroups(c,list.map(objectToken)),
      expanded=new Set(expandBlocks(c,grouped)),dragList=documentFor(c).objects.filter(o=>expanded.has(objectToken(o)));
    if(selectionBlocked(c,dragList)||dragList.some(o=>!ownObject(c,o))){render();return;}
    const surface=el.closest('[data-v13-surface]');if(!surface)return;
    const doc=documentFor(c),handle=event.target.closest('[data-v13-resize]'),direction=handle?handle.dataset.v13Resize:'',rect=surface.getBoundingClientRect();
    const elements=new Map(Array.from(surface.children)
      .filter(node=>node.dataset.v13ObjectToken).map(node=>[node.dataset.v13ObjectToken,node]));
    const scaleX=rect.width/doc.width,scaleY=rect.height/doc.height;
    if(![scaleX,scaleY].every(n=>Number.isFinite(n)&&n>0))return;
    const before=objectSnapshot(c);
    const d={mode:'object-drag',context:copy(c),owner:state,record:record(c),projectId:state.activeWorkspaceId,
      portfolioId:state.activePortfolioId,epoch:E.epoch,token,pointerId:event.pointerId,before,
      contentKey:v91ContentSnapshot(before),original:copy(found),originals:dragList.map(copy),
      startX:event.clientX,startY:event.clientY,startDocX:(event.clientX-rect.left)/scaleX,startDocY:(event.clientY-rect.top)/scaleY,scaleX,scaleY,
      resize:list.length===1?(['nw','n','ne','e','se','s','sw','w'].includes(direction)?direction:handle?'se':''):'',
      elements,surface,width:doc.width,height:doc.height,pending:null,hadMovement:false};
    if(!geCapture(d)){render();return;}
    list.forEach(o=>elements.get(objectToken(o))?.classList.add('v13-is-selected','is-selected'));event.preventDefault();
  }
  // RR-062: moving a child independently may break Region membership at drop.
  // Keep the page/rotated-corner guard; only relax the *old parent* bound for translation.
  function v226DragBoundsValid(d,doc,object,values,movingBlocks){
    const next=Object.assign({},object,values);
    const movedParent=object.blockId?movingBlocks.get(object.blockId):null;
    if(!ge13SizeValid(object,next))return false;
    if(object.blockId&&object.type==='block'&&!movedParent)return v98BoundsValid(d.context,doc,next);
    if(!d.resize&&object.blockId&&!movedParent&&object.type!=='block'&&ownObject(d.context,object)&&
       !groupToken(object)&&!ge13Protected(d.context,object)){
      next.blockId='';
    }
    return v98BoundsValid(d.context,doc,next,movedParent||null);
  }
  function pointerMove(event){
    const d=E.drag;if(!d||event.pointerId!==d.pointerId)return;
    if(d.mode==='marquee')return moveMarquee(event,d);
    if(d.mode==='rotate'||d.mode==='group-resize')return v289ReadPage(d.context,()=>geMoveTransform(event,d));
    if(!geDragCurrent(d)||record(d.context)!==d.record||locked(d.context))return finishObjectDrag(d,null,true);
    v289ReadPage(d.context,()=>v289PointerMove(event,d));
    if(d.viewportStale)geEnd(d,null,true);
  }
  function v289PointerMove(event,d){
    const doc=documentFor(d.context),rect=geViewport(d,doc);
    if(!rect){d.viewportStale=true;return;}
    const byToken=new Map(doc.objects.map(o=>[objectToken(o),o]));
    const latest=d.originals.map(o=>byToken.get(objectToken(o)));if(latest.some(o=>!o||objectLocked(d.context,o)))return;
    const rawDx=(event.clientX-rect.left)/d.scaleX-d.startDocX,rawDy=(event.clientY-rect.top)/d.scaleY-d.startDocY;
    let dx=rawDx,dy=rawDy;
    d.ge04Bypass=!!event.altKey;d.ge04Layout=null;d.ge04Hits=[];
    const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
    if(d.resize?Math.hypot(event.clientX-d.startX,event.clientY-d.startY)>3:Math.abs(dx)>3||Math.abs(dy)>3)d.hadMovement=true;
    const changes=[];
    if(d.resize){
      const result=geResizeFrame(d,rawDx,rawDy,event.ctrlKey||event.metaKey,documentFor(d.context));
      if(!result)return;
      changes.push(...result);
    }else{
      dx=clamp(dx,-Math.min(...d.originals.map(o=>o.x)),d.width-Math.max(...d.originals.map(o=>o.x+o.w)));
      dy=clamp(dy,-Math.min(...d.originals.map(o=>o.y)),d.height-Math.max(...d.originals.map(o=>o.y+o.h)));
      d.originals.forEach(o=>changes.push([o,{x:o.x+dx,y:o.y+dy}]));
    }
    if(!d.resize&&d.hadMovement)v83SnapMoves(d,changes);
    // Validate transformed corners after snapping, using the moved Block as parent.
    const v98NextBlocks=new Map(changes.filter(([o])=>o.type==='block').map(([o,v])=>[o.id,Object.assign({},o,v)]));
    const v98Doc=documentFor(d.context);
    if(changes.some(([o,v])=>!v226DragBoundsValid(d,v98Doc,o,v,v98NextBlocks)))return;
    const patches=changes.map(([o,values])=>[o,Object.fromEntries(Object.entries(values).filter(([k,v])=>v!==o[k]))]);
    const anyChange=patches.some(([,values])=>Object.keys(values).length);
    // Retain only the last valid candidate; no model or timeline mutation on pointermove.
    d.pending=anyChange?patches:[];
    gePaintFrame(d,()=>{ge04Overlay(d,changes);changes.forEach(([o,values])=>{const node=d.elements.get(objectToken(o));if(!node)return;const shown={...o,...values};Object.assign(node.style,{left:shown.x+'px',top:shown.y+'px',width:shown.w+'px',height:shown.h+'px'});});});event.preventDefault();
  }
  function v222AdoptIntoBlock(d){
    if(!d.hadMovement||d.resize||d.context?.type!=='page')return;
    const c=d.context,doc=documentFor(c),r=record(c,true);
    if(!r||!Array.isArray(r.visualObjects))return;
    const moving=new Set(d.originals.map(o=>o.id));
    const blocks=doc.objects.filter(b=>b.type==='block'&&ownObject(c,b)&&b.visible!==false&&!objectLocked(c,b))
      .sort((a,b)=>a.w*a.h-b.w*b.h);
    let detached=0,adopted=0;
    for(const old of d.originals){
      if(old.type==='block'||!ownObject(c,old)||old.blockId&&moving.has(old.blockId)||groupToken(old)||ge13Protected(c,old))continue;
      const current=doc.objects.find(o=>o.id===old.id&&ownObject(c,o));
      const raw=r.visualObjects.find(o=>o.id===old.id);
      if(!current||!raw)continue;
      // A child that still fits its original Region must not be moved to an
      // overlapping/smaller Region just because another Region also contains it.
      const previous=old.blockId?doc.objects.find(b=>b.type==='block'&&ownObject(c,b)&&b.id===old.blockId):null;
      if(previous&&v98BoundsValid(c,doc,{...current,blockId:previous.id},previous))continue;
      // A child dragged outside its old Region becomes free, or is adopted by
      // another visible Region if the entire transformed frame fits there.
      const parent=blocks.find(b=>!moving.has(b.id)&&v98BoundsValid(c,doc,{...current,blockId:b.id},b));
      if(parent){
        if(raw.blockId!==parent.id){
          raw.blockId=parent.id;
          const layer=effectiveLayers(c).find(x=>layerToken(x)===parent.layerKey);
          if(layer)Object.assign(raw,layerValues(layer));
          adopted++;
        }
      }else if(old.blockId){
        // Keep existing page geometry, layer, grouping and object identity.
        delete raw.blockId;
        detached++;
      }
    }
    for(const original of d.originals){
      if(original.type==='block'||original.blockId||groupToken(original)||ge13Protected(c,original))continue;
      const live=doc.objects.find(o=>o.id===original.id&&ownObject(c,o));
      const raw=r.visualObjects.find(o=>o.id===original.id);
      if(!live||!raw||raw.blockId)continue;
      const region=blocks.find(b=>moving.has(b.id)&&v98BoundsValid(c,doc,{...live,blockId:b.id},b));
      if(region&&(raw.layerId||'default')===(region.layerId||'default')&&!region.blockId&&!blocks.some(b=>b.blockId===region.id)){raw.blockId=region.id;adopted++;}
    }
    if(detached&&d.before)d.before.__v96Title=detached===1?
      'خروج عنصر از Region Block':'خروج '+detached+' عنصر از Region Block';
    else if(adopted&&d.before)d.before.__v96Title=adopted===1?
      'ورود عنصر به Region Block':'ورود '+adopted+' عنصر به Region Block';
  }
  function pointerEnd(event){
    const d=E.drag;if(!d||event.pointerId!==d.pointerId)return;
    const cancel=event.type==='pointercancel'||event.type==='lostpointercapture';
    return geEnd(d,event,cancel);
  }
  function finishObjectDrag(d,event,cancelled){
    const c=d.context,current=geDragCurrent(d)&&record(c)===d.record;
    if(current&&!cancelled&&!locked(c)&&event&&
      (d.pending!==null||event.clientX!==d.startX||event.clientY!==d.startY))
      v289ReadPage(c,()=>v289PointerMove(event,d));
    geRelease(d);
    if(!current)return;
    const refreshUI=()=>render();
    E.lastCanvasClick=null;
    if(cancelled||locked(c)||d.viewportStale||!geViewport(d,documentFor(c)))return refreshUI();
    const changes=d.pending;
    if(!changes?.length){
      if(event&&!d.hadMovement)E.lastCanvasClick={context:key(c),token:d.token,time:Date.now(),x:event.clientX,y:event.clientY};
      return refreshUI();
    }
    const rollback=objectSnapshot(c),doc=documentFor(c);
    if(v91ContentSnapshot(rollback)!==d.contentKey||doc.width!==d.width||doc.height!==d.height)
      return refreshUI();
    const byToken=new Map(doc.objects.map(o=>[objectToken(o),o]));
    const live=changes.map(([o,values])=>[byToken.get(objectToken(o)),values,o]);
    if(live.some(([o,,original])=>!o||!ownObject(c,o)||objectLocked(c,o)||
       JSON.stringify(o)!==JSON.stringify(original)))return refreshUI();
    const moving=new Map(live.filter(([o])=>o.type==='block').map(([o,v])=>[o.id,{...o,...v}]));
    if(live.some(([o,v])=>!v226DragBoundsValid(d,doc,o,v,moving)))return refreshUI();
    try{
      d.before=rollback;
      for(const [o,values] of live)if(Object.keys(values).length&&!writeObjectValues(c,o,values))throw Error('drag target changed');
      v222AdoptIntoBlock(d);
    }catch{restoreObjects(c,rollback);return refreshUI();}
    const saved=commit(c,rollback,true);
    if(saved&&d.resize&&c.type==='page')
      live.filter(([o,g])=>o.type==='text'&&(g.w!==undefined||g.h!==undefined)).forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
  }
  document.addEventListener('pointerdown',pointerDown);
  document.addEventListener('pointermove',pointerMove);
  document.addEventListener('pointerup',pointerEnd);
  document.addEventListener('pointercancel',pointerEnd);
  document.addEventListener('lostpointercapture',pointerEnd);
  document.addEventListener('keydown',event=>{
    const d=E.drag;if(event.key==='Escape'&&d?.mode){
      event.preventDefault();event.stopImmediatePropagation();
      geEnd(d,null,true);
      return;
    }
    geKeyRotate(event);
  },true);
  document.addEventListener('click',event=>{
    const b=event.target.closest?.('[data-v227-text-format]');
    if(!b||b.disabled||!E.current)return;
    const o=currentObject(E.current);
    if(!o||!['text','pageNumber'].includes(o.type))return;
    event.preventDefault();
    property(E.current,b.dataset.v227TextFormat,b.dataset.v227FormatValue);
    v284SyncToolbar(E.current);
  });
  document.addEventListener('click',async function(event){
    const b=event.target.closest('[data-v13-action]');if(!b||b.disabled)return;
    if(b.dataset.v13Action==='delete-page-design'){
      event.preventDefault();await V.deletePortfolioPage(b.dataset.v13Id);return;
    }
    finishInline(true,false);
    const action=b.dataset.v13Action,id=b.dataset.v13Id,c=E.current;
    if(action==='clipboard-copy'){v231CopyObjects(c,false);return;}
    if(action==='clipboard-cut'){v231CopyObjects(c,true);return;}
    if(action==='clipboard-paste'){v231PasteObjects(c);return;}
     if(['rotate-left','rotate-right','mirror-h','mirror-v'].includes(action)){
       const obj=c&&selectedTokens(c).length===1?currentObject(c):null;
       if(obj&&!locked(c)&&!objectLocked(c,obj)&&ownObject(c,obj)&&obj.type!=='block'){
         if(action==='mirror-h'||action==='mirror-v'){
           const field=action==='mirror-h'?'flipH':'flipV';
           property(c,field,obj[field]!==true,null);return;
         }
         const step=action==='rotate-left'?-90:90;
         const angle=((Number(obj.rotation||0)+step+180)%360+360)%360-180;
         property(c,'rotation',angle,null);
       }
       return;
     }
    if(action==='edit-page-design'){if(c?.type==='page'&&c.id!==id&&!await v117EnsurePagePersisted(c))return;visualOpenPage(id);return;}
    if(action==='duplicate-page-design'){
      event.preventDefault();await V.duplicatePageAfter(id);return;
    }
    if(action==='project-pages-back'&&V.pageEditScope==='project'){
      if(c?.type!=='page'&&(V.dirty||V.saveError)&&save()!==true)return;
      await go('v76projects');return;
    }
    if(!c)return;
    if(action==='toggle-block'){
      const token=key(c)+'|'+id;if(E.collapsedBlocks.has(token))E.collapsedBlocks.delete(token);else E.collapsedBlocks.add(token);
      render();V.dock?.open?.('layers');return;
    }
    if(action==='toggle-group'){
      const token=key(c)+'|'+id;if(E.collapsedGroups.has(token))E.collapsedGroups.delete(token);else E.collapsedGroups.add(token);
      render();V.dock?.open?.('layers');return;
    }
    if(action==='select-group'){
      const members=documentFor(c).objects.filter(o=>groupToken(o)===id).map(objectToken);
      if(members.length){setSelection(c,members,members[members.length-1]);render();V.dock?.open?.('layers');}return;
    }
    if(action==='ungroup-by-id'){
      const members=documentFor(c).objects.filter(o=>groupToken(o)===id);
      if(!canUngroup(c,members))return;
      const tokens=members.map(objectToken);setSelection(c,tokens,tokens[tokens.length-1]);
      mutate(c,'ungroup');V.dock?.open?.('layers');return;
    }
    if(action==='rename-object'){v90RenameObject(c,id);return;}
    if(action==='toggle-object-lock'){v90ToggleObjectLock(c,id);return;}
    if(action==='detach-block'){assignBlock(c,'');return;}
    if(action==='block-add-child'){if(currentObject(c)?.type==='block'&&['text','image','shape','block'].includes(b.dataset.v13Type))add(c,b.dataset.v13Type);return;}
    if(action==='select-root'){clearSelection(c);render();return;}
    if(action==='select-object'){if(!selectTarget(c,id,event,true))return;render();V.dock?.open?.('layers');return;}
    if(action==='new-layer'){addLayer(c);return;}
    if(action==='delete-layer'){deleteLocalLayer(c,id);return;}
    if(action==='select-layer'){selectLayer(c,id);return;}
    if(action==='toggle-layer-visible'){const layer=resolveLayer(c,id);if(layer)layerProperty(c,id,'visible',layer.visible===false,null,false);return;}
    if(action==='toggle-object-visible'){toggleObjectVisible(c,id);return;}
    if(action==='add'){add(c,b.dataset.v13Type);return;}
    if(action==='add-once'){if(c.type==='page'&&['text','image'].includes(b.dataset.v13Type))add(c,b.dataset.v13Type,{once:true});return;}
    if(action==='choose-object-image'){chooseObjectImage(c);return;}
    if(action==='undo'||action==='redo'){undo(c,action==='redo');return;}
    if(action==='recover-text-flow'){if(c&&!E.inline&&!E.drag&&!locked(c))await V.textFlow?.recoverPage?.(c);return;}
    if(action==='reflow-text'){const o=currentObject(c);if(o?.type==='text'&&!objectLocked(c,o)&&!locked(c))V.textFlow?.schedule?.(c,o.id,{resume:true});return;}
    if(action==='detach-text-flow'){const o=currentObject(c);if(!E.inline&&!E.drag&&o?.type==='text'&&!objectLocked(c,o)&&!locked(c))await V.textFlow?.detach?.(c,o.id);return;}
    if(action==='save'){if(c.type==='page')await v117EnsurePagePersisted(c,true);return;}
    if(action==='page-content'){if(c.type==='page'&&!await v117EnsurePagePersisted(c))return;go('pages');return;}
    if(action==='inherit-page-background'){pageBackground(c,null);return;}
    mutate(c,action);
  });
  // A plain-text Ctrl+V onto canvas creates an actual text object.
  // Native Paste inside textarea/input is intentionally left untouched.
  document.addEventListener('paste',e=>{
    if(!E.current||E.current.type!=='page'||V.pageEditScope!=='project'||!document.querySelector('[data-v13-editor]'))return;
    const t=e.target;
    if(t?.closest?.('input,textarea,select,[contenteditable="true"]')||t?.isContentEditable||E.inline)return;
    if(V.editor.canPasteObjects?.())return;
    const plain=e.clipboardData?.getData('text/plain');
    if(plain&&V.editor.insertClipboardText?.(plain)){e.preventDefault();e.stopPropagation();}
  },true);
  // Keep native text input shortcuts intact while enabling object-only editing shortcuts.
  document.addEventListener('keydown',event=>{
    if(!E.current||!document.querySelector('[data-v13-editor]')||E.inline||event.altKey)return;
    const target=event.target;
    if(target?.closest?.('input,textarea,select,[contenteditable="true"]')||target?.isContentEditable)return;
    const key=String(event.key||'').toLowerCase(),ctrl=event.ctrlKey||event.metaKey;
    if(ctrl&&!event.shiftKey&&['c','x','v'].includes(key)){
      const c=E.current,done=key==='c'?v231CopyObjects(c,false):
        key==='x'?v231CopyObjects(c,true):v231PasteObjects(c);
      if(done){event.preventDefault();event.stopPropagation();}
      return;
    }
    if(!ctrl&&!event.shiftKey&&(key==='delete'||key==='backspace')&&selectedTokens(E.current).length){
      event.preventDefault();event.stopPropagation();mutate(E.current,'delete-object');
    }
  },true);
  document.addEventListener('keydown',function(event){
    if((event.key==='Enter'||event.key===' ')&&event.target.matches('tr[data-v13-action="edit-page-design"]')){event.preventDefault();event.target.click();}
  });
  document.addEventListener('keydown',function(event){
    if(!E.current||!(event.ctrlKey||event.metaKey)||event.altKey||String(event.key).toLowerCase()!=='g'||!document.querySelector('[data-v13-editor]'))return;
    const target=event.target;if(target.matches?.('input,textarea,select')||target.isContentEditable)return;
    event.preventDefault();mutate(E.current,event.shiftKey?'ungroup':'group');
  });
  // TASK-023 / V121: Ctrl+S (or Command+S) must acknowledge durable storage.
  // Route through the existing page guard; do not mistake queued autosave for success.
  document.addEventListener('keydown',async function(event){
    if(!(event.ctrlKey||event.metaKey)||event.altKey||event.shiftKey||
       String(event.key).toLowerCase()!=='s'||!document.querySelector('[data-v13-editor]'))return;
    if(!E.current)return;
    event.preventDefault();
    if(event.repeat)return;
    finishInline(true,false);
    const context=E.current;
    if(context.type==='page')await v117EnsurePagePersisted(context,true);
  });
  // Keep typing and color previews live without rebuilding the active inspector.
  document.addEventListener('input',function(event){
    const el=event.target,c=E.current;
    if(!c)return;
    if(el.matches('textarea[data-v13-property],input[type="text"][data-v13-property],input[type="color"][data-v13-property],input[type="number"][data-v103-effect-number]')){
      property(c,el.dataset.v13Property,el.value,el);return;
    }
    if(el.matches('input[type="color"][data-v13-page-style="background"]')){pageBackground(c,el.value,el);return;}
  });
  document.addEventListener('focusout',function(event){
    if(E.propertyEdit&&E.propertyEdit.element===event.target)E.propertyEdit=null;
  });
  document.addEventListener('change',async function(event){
    const el=event.target,c=E.current;
    if(el.matches('[data-v13-page-select]')){
      if(c?.type==='page'&&c.id!==el.value&&!await v117EnsurePagePersisted(c)){el.value=c.id;return;}
      visualOpenPage(el.value);return;
    }
    if(!c)return;
    if(el.matches('[data-v13-multi-property]')){applyCommonProperty(c,el);return;}
    if(el.matches('[data-v93-link]')){v93BindStyle(c,el.value);return;}
    if(el.matches('[data-v89-parent]')){assignBlock(c,el.value);return;}
    if(el.matches('[data-v13-page-style="background"]')){pageBackground(c,el.value);return;}
    if(el.matches('[data-v13-object-transparent]')){property(c,'background',el.checked?'transparent':document.querySelector('[data-v13-property="background"]')?.value||'#ffffff');return;}
    if(el.matches('[data-v13-property]')){property(c,el.dataset.v13Property,el.type==='checkbox'?el.checked:el.value);const current=currentObject(c);if(current && el.dataset.v13Property in current){if(el.type==='checkbox')el.checked=!!current[el.dataset.v13Property];else if(el.dataset.v13Property==='opacity')el.value=Math.round(Number(current.opacity)*100);else el.value=current[el.dataset.v13Property];}return;}
    if(el.matches('[data-v13-image-input]')){
      const request=E.imageRequest,file=el.files&&el.files[0];el.value='';
      if(!request||request.input!==el)return;
      const clearRequest=()=>{if(E.imageRequest===request)E.imageRequest=null;};
      if(!file||!imageRequestTarget(request)){clearRequest();return;}
      if(!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)){clearRequest();alert('تصویر PNG، JPEG، WebP یا GIF انتخاب کنید.');return;}
      const reader=new FileReader();
      reader.onerror=()=>{const relevant=!!imageRequestTarget(request);clearRequest();if(relevant)alert('خواندن تصویر انجام نشد.');};
      reader.onload=function(){
        if(!imageRequestTarget(request)){clearRequest();return;}
        const source=String(reader.result),img=new Image();
         img.onload=async function(){
           if(!imageRequestTarget(request)){clearRequest();return;}
           const owner=state,context=request.context,before=objectSnapshot(context),stamp=JSON.stringify(before);
           let assetId;try{assetId=await V.media.registerDecoded(file,source,img);}catch(e){clearRequest();alert(e.message);return;}
           const target=state===owner?imageRequestTarget(request):null;
           if(!target||JSON.stringify(objectSnapshot(context))!==stamp||V.saveBlocked||V.saveError||V.persistencePending){
             clearRequest();alert('تصویر مستقل ثبت شد، اما وضعیت عنصر تغییر کرده است؛ ارجاع عنصر تغییر نکرد.');return;
           }
           writeObjectValues(context,target,{src:'',imageFileName:file.name,assetId,tilesJson:''});
           if(ownObject(context,target)){const raw=objects(context,true).find(o=>o.id===target.id);delete raw.image;delete raw.dataUrl;}
           clearRequest();commit(context,before,true);
        };
        img.onerror=()=>{const relevant=!!imageRequestTarget(request);clearRequest();if(relevant)alert('این فایل تصویر قابل نمایش نیست.');};
        img.src=source;
      };
      reader.readAsDataURL(file);
    }
  });
  document.addEventListener('cancel',function(event){
    if(event.target.matches('[data-v13-image-input]')&&E.imageRequest?.input===event.target)E.imageRequest=null;
  },true);
  V.mediaContext={
    current:()=>E.current,
    bounds:()=>E.current?documentFor(E.current):null,
    editable:()=>{const c=E.current,o=currentObject(c);return !!o&&!locked(c)&&!objectLocked(c,o)&&ownObject(c,o);},
    capture:()=>({owner:state,page:record(E.current),context:E.current?key(E.current):'',token:E.current?selectedId(E.current):'',epoch:E.epoch}),
    matches:t=>!!E.current&&!!t&&state===t.owner&&record(E.current)===t.page&&key(E.current)===t.context&&selectedId(E.current)===t.token&&E.epoch===t.epoch,
    references:()=>{
      const histories=Array.from(E.histories.values());
      const expected=histories.flatMap(h=>[...h.past,...h.future].map(entry=>ge20ExpectedHistory.get(entry)).filter(Boolean));
      return [catalogDraft?.page,v275Session?.baseline,...histories,...expected,
        v231Clipboard?.workspaceId===state.activeWorkspaceId?v231Clipboard.objects:null,V.pageClipboardReferences?.()||null];
    },
    selected:()=>E.current?currentObject(E.current):null,
    add:extra=>add(E.current,'image',extra),
    update:values=>{const c=E.current,o=c&&currentObject(c);if(!o||locked(c)||objectLocked(c,o)||!ownObject(c,o))return false;const before=objectSnapshot(c);return writeObjectValues(c,o,values)&&commit(c,before,true);}
  };
  visualAdd=function(type){add(E.current,type);};
  /* V101 TASK-008: focus the exact resolved page or inherited object. */
  function focusPreflightObject(pageId,token,id){
    const context=E.current;
    if(!context||context.type!=='page'||String(context.id)!==String(pageId))return false;
    const resolved=documentFor(context).objects;
    const item=(token?resolved.find(o=>objectToken(o)===token):null)||
      (id?resolved.find(o=>ownObject(context,o)&&String(o.id)===String(id))||
          resolved.find(o=>String(o.id)===String(id)):null);
    if(!item)return false;
    finishInline(true,false);
    const target=objectToken(item);
    setSelection(context,[target],target);
    render();
    const canvas=Array.from(document.querySelectorAll('[data-v13-canvas-host] [data-v13-object-token]'))
      .find(node=>node.dataset.v13ObjectToken===target);
    if(canvas){
      V.dock?.open?.('properties');
      canvas.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
    }else{
      // Hidden objects have no canvas element; locate their row in Layers.
      V.dock?.open?.('layers');
      const row=Array.from(document.querySelectorAll('[data-v20-object-row]'))
        .find(node=>node.dataset.v20ObjectRow===target);
      row?.scrollIntoView({block:'nearest',behavior:'auto'});
    }
    return true;
  }
  visualSelect=function(id){if(E.current){const c=E.current,o=resolvedObject(c,id)||documentFor(c).objects.find(item=>ownObject(c,item)&&item.id===id);if(!o)return;finishInline(true,false);setSelection(c,[objectToken(o)],objectToken(o));render();}};
  visualChange=function(k,v){property(E.current,k,v);};
  visualLock=function(){mutate(E.current,'toggle-lock');};
  visualDelete=function(){mutate(E.current,'delete-object');};
  visualUndo=function(){undo(E.current,false);};
  visualRedo=function(){undo(E.current,true);};
  visualPointerDown=pointerDown;visualPointerMove=pointerMove;visualPointerEnd=pointerEnd;
  V.clearEditorHistory=function(){E.dataTarget=null;E.propertyEdit=null;E.imageRequest=null;E.inline=null;E.lastCanvasClick=null;E.selected.clear();E.multi.clear();E.anchors.clear();E.activeLayers.clear();E.selectedLayers.clear();E.layerDrag=null;geRelease(E.drag);};
  V.editor=Object.assign(V.editor||{},{hasDrafts:function(){return !!(catalogChanged());},currentPage:function(){return tab==='visual'&&E.pageMode==='edit'&&E.current?.type==='page'&&!catalogContext(E.current)?{projectId:state.activeWorkspaceId,portfolioId:E.current.portfolioId||state.activePortfolioId,pageId:E.current.id}:null;},resetSelection:function(){E.propertyEdit=null;E.imageRequest=null;E.inline=null;E.lastCanvasClick=null;E.epoch++;E.current=null;E.selected.clear();E.multi.clear();E.anchors.clear();E.activeLayers.clear();E.selectedLayers.clear();E.layerDrag=null;geRelease(E.drag);},resetAll:function(){E.propertyEdit=null;E.imageRequest=null;E.inline=null;E.lastCanvasClick=null;E.epoch++;E.current=null;E.pageMode='list';E.selected.clear();E.multi.clear();E.anchors.clear();E.activeLayers.clear();E.selectedLayers.clear();E.layerDrag=null;E.histories.clear();catalogDraft=null;v275Session=null;v231Clipboard=null;v231PasteSerial=0;V.clearPageClipboard?.();geRelease(E.drag);},refreshStorageStatus:v107RefreshStorageStatus});
  V.editor.nspSelected=()=>currentObject(E.current);
  V.editor.pageNumberVisibility=()=>{
    const c=E.current;
    return c?.type==='page'&&!catalogContext(c)?{value:record(c)?.pageNumberVisibility||'inherit',disabled:locked(c)||!!E.drag||!!V.saveBlocked||!!V.saveError||!!V.persistencePending}:null;
  };
  V.editor.setPageNumberVisibility=function(value){
    const c=E.current,r=record(c),info=V.editor.pageNumberVisibility();
    if(!info||info.disabled||!r||!['inherit','hidden','shown'].includes(value))return false;
    if(value===info.value)return true;
    finishInline(true,false);
    if(E.inline||E.current!==c||record(c)!==r)return false;
    const before=objectSnapshot(c);
    before.__v96Title='Page Number — visibility';
    before.__ge06Explicit=true;
    if(value==='inherit')delete r.pageNumberVisibility;else r.pageNumberVisibility=value;
    return commit(c,before,true);
  };
  // A portfolio number is configured directly, with no page switch and no
  // page-local Undo entry. Cancel is non-mutating; Save/Remove use the full
  // workspace receipt because a page delta cannot store portfolio metadata.
  let v363NumberDialog=null;
  V.editor.openPageNumber=async function(){
    const c=E.current,p=geOwner(c),owner=state;
    if(!c||!p||catalogContext(c)||E.drag||v363NumberDialog)return false;
    finishInline(true,false);
    if(E.inline||E.current!==c||geOwner(c)!==p||!v329CanMutate())return false;
    const had=Object.hasOwn(p,'pageNumberDefinition'),old=p.pageNumberDefinition;
    let original;
    try{original=had?old:V.graphicsCore.scene.capturePortfolioNumber(p,pg=>V.resolvePage(pg,{nspScope:null}));}
    catch(error){alert(String(error.message||error));return false;}
    const doc=documentFor(c);
    const draft=original?copy(original):{id:uid(),type:'pageNumber',name:'Page Number',x:Math.max(0,doc.width-74),y:Math.max(0,doc.height-44),w:62,h:32,
      text:'',fontSize:18,fontFamily:'',color:doc.style.textColor||'#152638',colorSource:'template',textAlign:'center',verticalAlign:'middle',direction:'rtl',
      background:'transparent',visible:true,locked:false,showOnFirstPage:false,pageNumberPosition:'bottom-right',pageNumberDigits:'en',pageNumberShape:'plain',pageNumberMargin:12,pageNumberShapeColor:'#202020'};
    const fingerprint=()=>JSON.stringify([Object.hasOwn(p,'pageNumberDefinition'),p.pageNumberDefinition,p.pages.map(pg=>[pg.id,pg.visualObjects?.filter(o=>o.type==='pageNumber'),pg.layers,pg.locked,pg.snapshot?.layers])]);
    const baseline=fingerprint(),dialog=document.createElement('dialog'),form=document.createElement('form'),grid=document.createElement('div'),actions=document.createElement('div'),fields=new Map(),initial=new Map();
    dialog.className='no-print';dialog.setAttribute('aria-label','Portfolio Page Number');
    dialog.style.cssText='max-width:min(620px,95vw);max-height:90vh;overflow:auto';
    const title=document.createElement('h3');title.textContent='Portfolio Page Number';
    const hint=document.createElement('p');hint.textContent='Shared by this portfolio. Page-specific visibility remains in the bottom tray. Save applies to all pages.';
    grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px';
    const addField=(key,label,type,fallback,opts={})=>{
      const wrap=document.createElement('label'),name=document.createElement('span');
      name.textContent=label;wrap.style.cssText='display:flex;flex-direction:column;gap:4px';
      const input=document.createElement(type==='select'?'select':'input');input.name=key;
      if(type==='select'){for(const [value,text] of opts.choices){const option=document.createElement('option');option.value=value;option.textContent=text;input.append(option);}}
      else {input.type=type;if(type==='number'){input.min=String(opts.min);input.max=String(opts.max);input.step='any';input.required=true;}if(type==='text')input.maxLength=100;}
      const value=draft[key]??fallback;
      if(type==='checkbox')input.checked=!!value;else if(type==='color')input.value=/^#[0-9a-f]{6}$/i.test(value)?value:fallback;else input.value=String(value);
      fields.set(key,input);initial.set(key,type==='checkbox'?input.checked:input.value);wrap.append(name,input);grid.append(wrap);return input;
    };
    addField('name','Name','text','Page Number');
    addField('pageNumberDigits','Number Format','select','en',{choices:[['en','English — 123'],['fa','Persian — ۱۲۳']]});
    addField('pageNumberShape','Shape','select','plain',{choices:Object.entries(v20PageNumberShapes)});
    addField('pageNumberPosition','Position','select','free',{choices:[['free','Free'],...['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right'].map(v=>[v,v])]});
    addField('pageNumberMargin','Edge margin (px)','number',12,{min:0,max:300});
    for(const [key,label,value] of [['x','X (px)',0],['y','Y (px)',0],['w','Width (px)',62],['h','Height (px)',32]])
      addField(key,label,'number',value,{min:key==='x'||key==='y'?0:1,max:100000});
    addField('fontSize','Font size (px)','number',18,{min:6,max:300});
    addField('fontFamily','Font family (empty = page font)','text','');
    addField('colorSource','Text color source','select','template',{choices:[['template','Page text color'],['custom','Custom']]});
    addField('color','Number color','color','#152638');
    addField('pageNumberShapeColor','Shape color','color','#202020');
    addField('textAlign','Horizontal alignment','select','center',{choices:['left','center','right','justify'].map(v=>[v,v])});
    addField('verticalAlign','Vertical alignment','select','middle',{choices:['top','middle','bottom'].map(v=>[v,v])});
    addField('rotation','Rotation (deg)','number',0,{min:-360,max:360});
    addField('flipH','Flip horizontally','checkbox',false);
    addField('flipV','Flip vertically','checkbox',false);
    addField('visible','Visible in portfolio','checkbox',true);
    addField('showOnFirstPage','Show on First Page','checkbox',false);
    addField('locked','Lock shared number','checkbox',false);
    const button=(label,type='button')=>{const b=document.createElement('button');b.type=type;b.className='btn';b.textContent=label;return b;};
    const saveButton=button('Save','submit'),removeButton=button('Remove Number'),cancelButton=button('Cancel');
    saveButton.className='btn primary';removeButton.className='btn danger';
    actions.className='toolbar';actions.append(saveButton,removeButton,cancelButton);
    const status=document.createElement('p');status.setAttribute('role','status');
    let busy=false;
    function sync(){
      const locked=fields.get('locked').checked,free=fields.get('pageNumberPosition').value==='free';
      for(const [key,input] of fields)input.disabled=busy||(key!=='locked'&&locked)||(key==='x'||key==='y')&&!free;
      saveButton.disabled=busy;removeButton.disabled=busy||locked||!original;cancelButton.disabled=busy;
    }
    fields.get('locked').onchange=sync;fields.get('pageNumberPosition').onchange=sync;
    fields.get('pageNumberShape').onchange=()=>{
      const next=fields.get('pageNumberShape').value,prior=draft.pageNumberShape||'plain';
      if(v20PageNumberFillShape(next)&&!v20PageNumberFillShape(prior)){
        fields.get('color').value='#ffffff';fields.get('colorSource').value='custom';
        fields.get('textAlign').value='center';fields.get('verticalAlign').value='middle';
      }else if(!v20PageNumberFillShape(next)&&v20PageNumberFillShape(prior)){
        fields.get('colorSource').value='template';
      }
    };
    async function apply(remove){
      if(busy||state!==owner||E.current!==c||geOwner(c)!==p||fingerprint()!==baseline||!v329CanMutate()){status.textContent='Workspace changed or storage is busy. Close and reopen.';return;}
      if(remove&&!confirm('Remove Page Number from this entire portfolio?'))return;
      let next=null;
      try{
        if(!remove){
          next=copy(draft);
          for(const [key,input] of fields){
            const value=input.type==='checkbox'?input.checked:input.value;
            if(value===initial.get(key))continue;
            next[key]=input.type==='number'?input.valueAsNumber:value;
          }
          next=v363ValidatePageNumberDefinition(next);
        }
      }catch(error){status.textContent=String(error.message||error);return;}
      busy=true;sync();status.textContent='Saving portfolio number…';
      p.pageNumberDefinition=next;
      try{
        if(!await v329PersistChange(owner,()=>{if(had)p.pageNumberDefinition=old;else delete p.pageNumberDefinition;})){
          status.textContent='Save not confirmed. Close and check storage status.';return;
        }
        dialog.close();await v329AfterCommit(owner,()=>render());
      }finally{busy=false;sync();}
    }
    form.addEventListener('submit',event=>{event.preventDefault();if(form.reportValidity())void apply(false);});
    removeButton.onclick=()=>void apply(true);cancelButton.onclick=()=>dialog.close();
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
    dialog.addEventListener('close',()=>{dialog.remove();if(v363NumberDialog===dialog)v363NumberDialog=null;});
    form.append(title,hint,grid,actions,status);dialog.append(form);document.body.append(dialog);
    v363NumberDialog=dialog;sync();
    try{dialog.showModal();return true;}catch(error){v363NumberDialog=null;dialog.remove();alert(String(error.message||error));return false;}
  };
  document.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-nsp-import-svg]'),c=E.current,o=currentObject(c);
    if(!button||button.disabled||!o||o.type!=='vectorPath'||locked(c)||objectLocked(c,o)||!ownObject(c,o)||selectedTokens(c).length!==1)return;
    const owner=state,token=objectToken(o),stamp=JSON.stringify(objectSnapshot(c)),picker=document.createElement('input');picker.type='file';picker.accept='.svg,image/svg+xml';
    picker.onchange=async()=>{
      const file=picker.files?.[0];if(!file)return;if(file.size>1000000){alert('حجم SVG باید کمتر از یک مگابایت باشد.');return;}
      try{
        const svgData=window.NspSvgImport.parse(await file.text());
        const live=currentObject(c);if(state!==owner||E.current!==c||!live||objectToken(live)!==token||JSON.stringify(objectSnapshot(c))!==stamp||locked(c)||objectLocked(c,live))return;
        const before=objectSnapshot(c);
        if(!writeObjectValues(c,live,{svgData,pathData:'M0 0',pathWidth:svgData.viewBox[2],pathHeight:svgData.viewBox[3],pathRule:'nonzero',pathFill:true,pathStroke:false,vectorClips:undefined,sourceTextLayout:undefined}))return;
        commit(c,before,false);
      }catch(error){alert('Import SVG انجام نشد: '+error.message);}
    };picker.click();
  });
  V.editor.nspDataTarget=()=>dataTarget(E.current);
  V.editor.nspSelectDataTarget=function(p,target){
    const c=E.current;
    if(!c||p!==V.nsp.pfc()||E.drag)return;
    finishInline(true,false);
    if(E.inline)return;
    clearSelection(c);E.lastCanvasClick=null;
    if(target)E.dataTarget={...target,pageKey:key(c),epoch:E.epoch};
    render();
  };
  V.editor.beginFontPreview=function(){
    const c=E.current;
    if(!c||locked(c))return null;
    const doc=documentFor(c);
    const selected=new Map(selectedObjects(c).filter(o=>o.type==='text'&&!objectLocked(c,o)&&!v93FindStyle(o.styleId))
      .map(o=>[objectToken(o),o]));
    let originals=[];
    function clear(){
      for(const {frame,text,original,family} of originals){
        frame.style.fontFamily=family;
        text.replaceWith(original);
      }
      originals=[];
    }
    function show(family){
      clear();
      if(E.current!==c)return;
      const frames=document.querySelectorAll('[data-v13-canvas-host] .v13-is-selected[data-v13-object-token]');
      const sample=document.createElement('template');
      for(const frame of frames){
        const object=selected.get(frame.dataset.v13ObjectToken);
        const original=frame.querySelector(':scope > .v13-object-text');
        if(!object||!original)continue;
        // Use the same renderer as a committed font edit, including rich text
        // and Illustrator imports whose original glyphs can be vector paths.
        sample.innerHTML=V.renderObjects([{...object,fontFamily:family}],{fontFamily:doc.style.font,textColor:doc.style.textColor});
        const rendered=sample.content.firstElementChild;
        const text=rendered?.querySelector(':scope > .v13-object-text');
        if(!text)continue;
        originals.push({frame,text,original,family:frame.style.fontFamily});
        frame.style.fontFamily=rendered.style.fontFamily;
        original.replaceWith(text);
      }
    }
    return {show,clear};
  };
  V.editor.nspHistoryUses=function(p,test){
    if(!p||typeof test!=='function')return false;
    const snapshots=p.pages.flatMap(pg=>{const t=E.histories.get(key({type:'page',portfolioId:p.id,id:pg.id}));return t?[...t.past,...t.future]:[];});
    const baseline=v275Session?.owner===state&&v275Session.portfolioId===p.id?v275Session.baseline:null;
    const savedPages=[V.pageClipboardReferences?.(p.id),baseline?.page,...(baseline?.continuations||[])];
    if(savedPages.some(page=>page?.visualObjects?.some(test)))return true;
    return snapshots.some(v=>(v.objects||[]).some(test)||ge20ExpectedHistory.get(v)?.objects?.some(test)||
      [v.gePageTransition?.from,v.gePageTransition?.to].some(side=>
        side?.items.some(([,page])=>page?.visualObjects?.some(test))))||
      (v231Clipboard?.workspaceId===state.activeWorkspaceId&&v231Clipboard?.portfolioId===p.id&&v231Clipboard.objects.some(test));
  };
  V.editor.nspInsert=(values,drop)=>{const c=E.current;if(!c||locked(c)||!V.nsp.pfc())return false;add(c,'nspComponent',values,drop||undefined);return V.editor.nspSelected()?.id||false;};
  V.editor.nspPatch=function(patch){
    const c=E.current,o=currentObject(c),p=V.nsp.pfc();
    if(!p||!o||o.type!=='nspComponent'||locked(c)||objectLocked(c,o)||!ownObject(c,o))return false;
    const next={};if(patch.nspOptions)next.nspOptions=V.nsp.cleanOptions(patch.nspOptions);
    if(Object.hasOwn(patch,'hotelContextId')){
      if(patch.hotelContextId&&!V.nsp.collections(p).some(x=>x.type==='hotelContext'&&x.id===patch.hotelContextId))return false;
      next.hotelContextId=patch.hotelContextId;
      next.nspOptions=V.nsp.cleanOptions({...o.nspOptions,...next.nspOptions,contextRecordIds:[]});
    }
    if(next.nspOptions?.paginate&&['hotelText','hotelView'].includes(o.nspBase)&&objects(c,true).some(x=>x.id!==o.id&&['hotelText','hotelView'].includes(x.nspBase)&&x.nspOptions?.paginate)){
      alert('در هر صفحه فقط یکی از Hotel Names و Hotel View می‌تواند مالک تولید صفحات باشد.');return false;
    }
    if(patch.hotelIds){if(!Array.isArray(patch.hotelIds)||patch.hotelIds.some(id=>!(p.nspHotels||[]).some(h=>h.id===id)))return false;next.hotelIds=[...new Set(patch.hotelIds)].slice(0,o.nspBase==='hotelView'?1:100);}
    const before=objectSnapshot(c);
    writeObjectValues(c,o,next);const ok=commit(c,before,false,[c.id]);
    const host=document.querySelector('[data-nsp-hotel-props]'),updated=currentObject(c);
    if(host&&updated){const t=document.createElement('template');t.innerHTML=V.nsp.propPanel(updated,locked(c)||objectLocked(c,updated));if(t.content.firstElementChild)host.replaceWith(t.content.firstElementChild);}
    if(ok&&next.nspOptions?.paginate)queueMicrotask(()=>{void V.nsp.generateHotelPages?.(p,c.id,o.id);});
    return ok;
  };
  document.addEventListener('click',event=>{
    const btn=event.target.closest?.('[data-ge04-component-link]'),c=E.current,o=currentObject(c);
    if(!btn||btn.disabled||!o||o.type!=='custom'||selectedTokens(c).length!==1||
       E.drag||E.inline||locked(c)||objectLocked(c,o)||!ownObject(c,o)||V.saveBlocked||V.saveError||V.persistencePending)return;
    if(catalogContext(c)&&(!V.editor.catalogDefinitionId?.()||V.nsp?.definitionEditor?.isDraft?.()))return;
    const live=objects(c,true).find(x=>x.id===o.id),before=objectSnapshot(c);
    if(!live)return;
    try{
     if(btn.dataset.ge04ComponentLink==='live'){
      if(!(state.customComponents||[]).some(d=>d.id===o.componentId&&!d.nspBase))throw Error('تعریف جاری برای اتصال زنده در دسترس نیست.');
      if(!confirm('این نمونه از این پس تعریف جاری را دنبال کند؟'))return;
      delete live.geCommonPin;
     }else{
      const active=(state.customComponents||[]).find(d=>d.id===o.componentId&&!d.nspBase);
      if(!active)throw Error('تعریف جاری پیدا نشد.');
      const rev=Number(document.querySelector('[data-ge04-component-version]')?.value||active.geRevision||1);
      const archived=(active.geCommonRevisions||[]).find(r=>r.revision===rev);
      const pin=rev===(active.geRevision||1)?vGeCaptureCommon(state.customComponents,active.id):
       archived?vGeCommonPin(copy(archived.pin),active.id):null;
      if(!pin)throw Error('نسخهٔ انتخابی در آرشیو موجود نیست.');
      if(o.geCommonPin&&!confirm('نسخهٔ سنجاق‌شدهٔ همین نمونه با نسخهٔ انتخابی جایگزین شود؟ ابعاد نمونه حفظ می‌شود.'))return;
      live.geCommonPin=pin;
     }
     before.__v96Title='تغییر سیاست نسخه کامپوننت';before.__ge06Explicit=true;
     if(catalogContext(c)){
      const id=V.editor.catalogDefinitionId();
      vGeComponentGraph((state.customComponents||[]).map(d=>d.id===id?{...d,objects:objects(c)}:d));
     }
     commit(c,before,true,[c.id]);
    }catch(e){restoreObjects(c,before);render();alert(String(e.message||e));}
  });
  V.editor.nspUpgradeSelected=function(request){
    const c=E.current,o=currentObject(c),n=V.nsp.definitionEditor;
    if(!c||!o||o.type!=='nspComponent'||!n||selectedTokens(c).length!==1||E.drag||E.inline||
       locked(c)||objectLocked(c,o)||!ownObject(c,o)||!V.nsp.pfc()||V.saveBlocked||V.saveError||V.persistencePending||
       JSON.stringify(request?.stamp)!==JSON.stringify(n.instanceStamp(o)))return false;
    const next=request.mode==='upgrade'?n.planUpgrade(o,request.id,request.version):
      request.mode==='override'?n.planOverride(o,request.slot,request.key,request.value):
      request.mode==='link'?n.planLink(o,request.value):null;
    if(!next)return false;
    const before=objectSnapshot(c);
    if(!writeObjectValues(c,o,next))return false;
    before.__v96Title=request.mode==='upgrade'?'ارتقای همین کامپوننت':'Override همین کامپوننت';
    return commit(c,before,true,[c.id]);
  };
  V.editor.nspRefresh=function(ids){const c=E.current;if(!c)return;if(ids.includes(c.id))refresh(c,ids);else V.v287CanvasRefreshed?.(c,ids);for(const id of ids)if(id!==c.id)V.thumbnails?.pageChanged?.({...c,id});};
  V.editor.nspBindImage=function(b){
    const c=E.current,o=currentObject(c),p=V.nsp.pfc();
    if(!p||!o||o.type!=='image'||o.tilesJson||locked(c)||objectLocked(c,o)||!ownObject(c,o)||b&&!V.nsp.lookup(p,b))return false;
    const src=objects(c,true).find(x=>x.id===o.id),before=objectSnapshot(c);
    if(b){src.nspBinding=V.nsp.copy(b);for(const k of ['assetId','src','image','dataUrl','imageFileName'])delete src[k];}
    else{const id=V.nsp.lookup(p,src.nspBinding)?.assetId;delete src.nspBinding;if(id)src.assetId=id;}
    return commit(c,before,true);
  };
  V.editor.openCatalogDraft=function(p,definitionId=null,restored=false){
    const context={type:'page',id:p.id,portfolioId:'@template'};
    E.histories.delete(key(context));E.selected.delete(key(context));E.multi.delete(key(context));
    catalogDraft={page:p,definitionId,original:restored?null:JSON.stringify(p)};
    E.epoch++;E.current=null;E.imageRequest=null;E.propertyEdit=null;E.pageMode='edit';tab='visual';render();
  };
  V.editor.catalogDefinitionId=()=>catalogDraft?.definitionId;
  V.editor.exportCatalogDraft=function(){
   finishInline(true,false);
   return catalogChanged()?{definitionId:catalogDraft.definitionId,page:copy(catalogDraft.page)}:null;
  };
  V.editor.catalogDraft=function(){finishInline(true,false);return catalogDraft?.page||null;};
  V.editor.ackSavedCatalogDraft=function(){if(catalogDraft)catalogDraft.original=JSON.stringify(catalogDraft.page);};
  V.editor.printRecord=function(){return E.current?.type==='page'?record(E.current):null;};
  V.editor.selectAllTextForToken=function(token){
    const c=E.current;
    if(!c||c.type!=='page')return false;
    const obj=resolvedObject(c,token);
    if(!obj||obj.type!=='text'||!ownObject(c,obj)||locked(c)||objectLocked(c,obj))return false;
    beginInline(c,token);
    if(!E.inline?.input)return false;
    E.inline.input.focus({preventScroll:true});E.inline.input.select();return true;
  };
  V.editor.canPasteObjects=function(){return !!v231Clipboard&&v231Clipboard.workspaceId===state.activeWorkspaceId;};
  V.editor.insertClipboardText=function(content,position){
    const c=E.current,text=String(content||'');
    if(!c||c.type!=='page'||locked(c)||!text)return false;
    if(text.length>300000){alert('متن چسبانده‌شده بیش از حد بزرگ است.');return false;}
    const before=new Set(objects(c).map(o=>o.id));
    const surface=document.querySelector('[data-v13-canvas-host] [data-v13-surface]');
    add(c,'text',{name:'متن کلیپ‌بورد',text},position&&surface?{surface,x:position.x,y:position.y}:undefined);
    const created=objects(c).find(o=>o.type==='text'&&!before.has(o.id));
    if(created)V.textFlow?.schedule?.(c,created.id);
    return !!created;
  };
  V.editor.saveAndBack=async function(){
    const c=E.current;
    finishInline(true,false);
    if(c?.type==='page'){
      if(V.textFlow?.idle)await V.textFlow.idle();
      if(!await v117EnsurePagePersisted(c,true))return false;
    }
    return await go('v76projects')!==false;
  };
  V.editor.historyState=()=>{if(!E.current)return null;const h=history(E.current);return {past:h.past.length,future:h.future.length,scope:key(E.current)};};
  V.editor.toggleFullscreen=v282ToggleFullscreen;
  V.editor.renamePage=function(id){
    if(tab!=='visual'||V.pageEditScope!=='project'||V.saveBlocked||V.saveError||V.persistencePending)return false;
    const c={type:'page',id,portfolioId:state.activePortfolioId},r=record(c);
    if(!r)return false;
    if(locked(c)){alert('ابتدا قفل این صفحه را باز کنید.');return false;}
    const answer=prompt('نام جدید صفحه:',r.title||'صفحه');
    if(answer===null)return false;
    const name=answer.trim();
    if(!name){alert('نام صفحه نمی‌تواند خالی باشد.');return false;}
    if(name===r.title)return true;
    // A right-click rename targets the indicated page, not the open canvas.
    // Preserve existing inline edits and record the rename in that page's history.
    finishInline(true,false);
    const target=record(c,true);
    if(!target||locked(c))return false;
    const before=objectSnapshot(c);
    target.title=name;E.propertyEdit=null;
    return commit(c,before,true);
  };
  V.editor.changePageFormat=async function(id,field,value){
    if(tab!=='visual'||V.pageEditScope!=='project'||V.saveBlocked||V.saveError||V.persistencePending)return false;
    const target=v342ThumbnailScope(id);
    if(!['orientation','paperSize'].includes(field)||!target||target.page.locked||target.page.contentLocked)return false;
    if(E.current?.id!==id||catalogContext(E.current)){
      finishInline(true,false);
      if(E.current?.type==='page'&&!await v117EnsurePagePersisted(E.current))return false;
      if(!v342ThumbnailCurrent(target)||!visualOpenPage(id))return false;
    }
    const c=E.current;if(!c||record(c)!==target.page||locked(c))return false;
    finishInline(true,false);
    const before=objectSnapshot(c);
    if(!V.pageScene.setStyle(record(c,true),field,value))return false;
    E.propertyEdit=null;
    return commit(c,before,true);
  };
  V.editor.closeCatalogDraft=function(){
    catalogDraft=null;E.current=null;E.imageRequest=null;E.epoch++;
  };
  V.editor.focusPreflightObject=focusPreflightObject;
  // Reuse the shared editor's local selection, Properties and History.
  V.editor.customSelection=function(){
   const c=E.current;if(!c||c.type!=='page'||catalogContext(c)||locked(c))return null;
   const expanded=new Set(expandBlocks(c,expandGroups(c,selectedTokens(c))));
   const list=documentFor(c).objects.filter(o=>expanded.has(objectToken(o)));
   if(!list.length||list.some(o=>!ownObject(c,o)||objectLocked(c,o)||o.type==='nspComponent'||o.nspBinding||ge13Protected(c,o)))return null;
   const doc=documentFor(c),ids=new Set(list.map(o=>o.id)),roots=list.filter(o=>!ids.has(o.blockId));
   if(!roots.length||new Set(roots.map(o=>o.blockId||'')).size!==1||new Set(list.map(o=>o.layerKey)).size!==1)return null;
   if(doc.objects.some(o=>ownObject(c,o)&&ids.has(o.blockId)&&!ids.has(o.id)))return null;
   return copy(list);
  };
  V.editor.replaceWithComponent=function(def){
   const c=E.current,list=V.editor.customSelection();
   if(!list||!def)return false;
   const doc=documentFor(c);
   const firstChild=def.objects?.find(member=>member.id===list[0].id);
   const x=firstChild?list[0].x-firstChild.x:Math.min(...list.map(o=>o.x)),
    y=firstChild?list[0].y-firstChild.y:Math.min(...list.map(o=>o.y));
   // Converting must not silently clamp the containing box or break a Region.
   if(x<0||y<0||x+def.width>doc.width+.001||y+def.height>doc.height+.001)return false;
   const before=objectSnapshot(c),r=record(c,true),ids=new Set(list.map(o=>o.id));
   const order=localObjectOrder(c,doc);
   const roots=list.filter(member=>!ids.has(member.blockId)),ownerId=roots[0]?.blockId;
   if(!roots.length||new Set(roots.map(member=>member.blockId||'')).size!==1)return false;
   if(ownerId){
    const region=doc.objects.find(item=>item.type==='block'&&item.id===ownerId&&ownObject(c,item));
    if(!region||x<region.x-.001||y<region.y-.001||x+def.width>region.x+region.w+.001||y+def.height>region.y+region.h+.001)return false;
   }
   before.__ge06Explicit=true;before.__v96Title='تبدیل انتخاب به کامپوننت';
   r.visualObjects=(r.visualObjects||[]).filter(o=>!ids.has(o.id));
   const o={id:uid(),type:'custom',componentId:def.id,name:def.name,x,y,w:def.width,h:def.height,background:'transparent',visible:true,locked:false};
   const layer=doc.layers.find(item=>layerToken(item)===list[0].layerKey);if(layer)Object.assign(o,layerValues(layer));
   if(ownerId)o.blockId=ownerId;
   r.visualObjects.push(o);
   const gone=new Set(list.map(objectToken));
   order.splice(order.findIndex(t=>gone.has(t)),0,ownToken(c,o));
   r.objectOrder=order.filter(t=>!gone.has(t));
   setSelection(c,[ownToken(c,o)],ownToken(c,o));return commit(c,before,true);
  };
  V.editor.insertCustom=function(def,drop){
   const c=E.current;if(!c||c.type!=='page'||locked(c)||!def||def.nspBase)return false;
   if(catalogContext(c)){
    const draft=catalogDraft?.page,id=catalogDraft?.definitionId;
    if(!id||draft?.nspEditorDraft||!(state.customComponents||[]).some(d=>d.id===id&&!d.nspBase))return false;
    const proposed=(state.customComponents||[]).map(d=>d.id===id?{...d,objects:[...(draft.visualObjects||[]),{type:'custom',componentId:def.id}]}:d);
    try{vGeComponentGraph(proposed);}catch(e){alert(String(e.message||e));return false;}
   }
   const d=documentFor(c),w=Math.max(1,Math.min(def.width,d.width)),h=Math.max(1,Math.min(def.height,d.height));
   const extra={componentId:def.id,name:def.name,w,h,background:'transparent'};
   if(drop){
    const bounds=drop.surface.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return false;
    extra.x=Math.max(0,Math.min(d.width-w,(drop.x-bounds.left)*d.width/bounds.width));
    extra.y=Math.max(0,Math.min(d.height-h,(drop.y-bounds.top)*d.height/bounds.height));
   }
   return add(c,'custom',extra);
  };
  V.editor.detachCustom=async function(){
   const c=E.current,o=c&&currentObject(c),owner=state;
   if(!c||c.type!=='page'||locked(c)||!o||o.type!=='custom'||!ownObject(c,o)||objectLocked(c,o))return false;
   if(!v329CanMutate())return false;
   const {def,definitions}=vGeCommonScene(o);if(!def)return false;
   // A transported closure can retain old child IDs that now mean unrelated live definitions.
   // Do not infer a live relink from those IDs. Keep the closed parent intact.
   if(o.geCommonPin&&o.geCommonPin.root!==o.componentId&&def.objects.some(child=>child.type==='custom')){
    alert('مالکیت وابستگی‌های تودرتوی نسخهٔ منتقل‌شده قابل اثبات نیست؛ قطع ارتباط انجام نشد.');return false;
   }
   const before=objectSnapshot(c),r=record(c,true),sx=o.w/def.width,sy=o.h/def.height;
   // Detachment only translates/scales child boxes. A frame transform or composited paint would disappear.
   if(Math.abs(Number(o.rotation||0)%360)>1e-7||o.flipH||o.flipV||Number(o.borderWidth||0)>0||
      (o.background&&o.background!=='transparent')||Number(o.opacity??1)!==1){
    alert('ابتدا تبدیل، حاشیه، رنگ یا شفافیت کادر را تعیین تکلیف کنید؛ قطع ارتباط ظاهر را تغییر می‌دهد.');return false;
   }
   const scaled=Math.abs(sx-1)>1e-7||Math.abs(sy-1)>1e-7;
   if(!o.geCommonPin&&scaled&&def.objects.some(child=>['text','pageNumber','line'].includes(child.type)||
      Number(child.borderWidth||0)>0||Number(child.cornerRadius||0)>0||Number(child.shadowStrength||0)>0)){
    alert('قطع ارتباط در این اندازه، مقیاس متن، خط یا جلوهٔ فرزند را حفظ نمی‌کند.');return false;
   }
   const nested=def.objects.filter(child=>child.type==='custom');
   if(o.geCommonPin&&(scaled||def.objects.some(child=>['image','shape','circle'].includes(child.type)&&Number(child.shadowStrength||0)>0)||
      nested.some(child=>!(state.customComponents||[]).some(d=>d.id===child.componentId&&!d.nspBase)))){
    alert('قطع ارتباط نسخهٔ سنجاق‌شده بدون حفظ کامل هندسه یا وابستگی جاری ممکن نیست. نسخه حفظ شد.');return false;
   }
   if((nested.length&&catalogContext(c))||def.objects.some(child=>{
    const b=v96Box(child);
    return !Object.values(b).every(Number.isFinite)||b.left<0||b.top<0||b.right>def.width||b.bottom>def.height||
     Math.abs(sx-sy)>1e-7&&Math.abs(Number(child.rotation||0)%360)>1e-7;
   })){
    alert('قطع ارتباط بدون حفظ محدودهٔ برش یا هندسهٔ فرزندان ممکن نیست.');return false;
   }
   const ids=new Map(def.objects.map(child=>[child.id,uid()])),groups=new Map();
   let children;
   try{children=def.objects.map(member=>{
    const child={...copy(member),id:ids.get(member.id),x:o.x+member.x*sx,y:o.y+member.y*sy,w:Math.max(1,member.w*sx),h:Math.max(1,member.h*sy)};
    if(o.geCommonPin&&child.type==='custom'&&!child.geCommonPin)
      child.geCommonPin=vGeCaptureCommon(definitions,member.componentId);
    if(member.blockId)child.blockId=ids.get(member.blockId)||'';
    if(member.groupId){
     if(!groups.has(member.groupId))groups.set(member.groupId,uid());
     child.groupId=groups.get(member.groupId);child.groupOrigin='page';child.groupOwnerId=c.id;
    }
    return child;
   });}catch(error){alert(String(error.message||error));return false;}
   const layer=effectiveLayers(c).find(l=>layerToken(l)===o.layerKey);
   for(const child of children){
    if(layer)Object.assign(child,layerValues(layer));
    if(o.blockId&&!child.blockId)child.blockId=o.blockId;
    if(o.visible===false)child.visible=false;
   }
   const doc=documentFor(c),local=new Map(children.map(child=>[child.id,child]));
   if(!children.length||children.some(child=>!v98BoundsValid(c,doc,child,child.blockId?local.get(child.blockId)||doc.objects.find(b=>b.type==='block'&&b.id===child.blockId&&ownObject(c,b)):null))){
     alert('هندسهٔ عناصر مستقل در صفحه یا Region مقصد معتبر نیست.');return false;
   }
   r.visualObjects=(r.visualObjects||[]).filter(x=>x.id!==o.id).concat(children);
   const instanceToken=ownToken(c,o),tokens=children.map(x=>ownToken(c,x));
   const order=(r.objectOrder||[]).slice(),index=order.indexOf(instanceToken);
   if(index<0)order.push(...tokens);else order.splice(index,1,...tokens);
   r.objectOrder=order;
   try{ge13CheckMutation(c,before);}catch(error){
     restoreObjects(c,before);render();alert(String(error.message||error));return false;
   }
   const after=objectSnapshot(c),pageScope=[owner.activeWorkspaceId,c.portfolioId||owner.activePortfolioId,r];
   if(!await v329PersistChange(owner,()=>restoreObjects(c,before),{pageScope}))return false;
   return v329AfterCommit(owner,()=>{
     const h=history(c),entry=ge11HistoryEntry(before,h.past[h.past.length-1],'قطع ارتباط نسخهٔ کامپوننت');
     const selection=children.map(x=>ownToken(c,x));
     if(E.current&&key(E.current)===key(c))setSelection(c,selection,selection[selection.length-1]);
     ge20Remember(entry,after);
     h.past.push(entry);if(h.past.length>100)h.past.shift();h.future=[];
     render();
   });
  };
  V.editor.componentContextActions=function(){
   const c=E.current,o=c&&currentObject(c);
   if(!o||o.type!=='custom')return null;
   return {duplicate:v97CanDuplicate(c),remove:!locked(c)&&ownObject(c,o)&&!objectLocked(c,o)};
  };
  V.editor.runComponentAction=function(action){
   if(V.editor.componentContextActions()?.[action==='duplicate'?'duplicate':'remove'])mutate(E.current,action);
  };
  V.editor.selectContextObject=function(token,keepViewport=false){
   const c=E.current;if(!c||c.type!=='page'||!documentFor(c).objects.some(o=>objectToken(o)===token))return false;
   if(!selectedTokens(c).includes(token))setSelection(c,[token],token);
   // A click on the context menu must not rebuild and re-scroll the continuous page stack.
   if(keepViewport)refresh(c);else render();
   return documentFor(c).objects.find(o=>objectToken(o)===token);
  };
  const renderBeforePageWorkspace=render;
  render=function(){if(E.inline)finishInline(false,false);E.propertyEdit=null;if(tab!=='visual')v275Session=null;const result=renderBeforePageWorkspace.apply(this,arguments);document.body.classList.toggle('v13-page-screen',tab==='templates'||tab==='visual');return result;};
  const goBeforePageWorkspace=go;
  // TASK-023 / V125: global navigation must honor pending page saves and drafts.
  let v125NavigationPending=false;
  go=async function(destination){
    if(v125NavigationPending)return false;
    v125NavigationPending=true;
    try{
      finishInline(true,false);
      const originTab=tab,origin=E.current,originPortfolio=state.activePortfolioId,originPage=selected;
      let discardOwner=null;
      if(originTab==='visual'&&catalogDraft){
        if(V.persistencePending)return false;
        if(catalogChanged()){
          const choice=await v275Choice(catalogDraft.page.title);
          if(choice==='cancel')return false;
          if(choice==='save'&&!await V.saveCatalogDraft(true))return false;
        }
        V.editor.closeCatalogDraft();
      }else if(originTab==='visual'&&origin?.type==='page'){
        if(!await v275LeavePage(origin,owner=>{discardOwner=owner;}))return false;
      }
      const navigate=()=>{
        // A concurrent page/project switch invalidates this pending navigation.
        if(tab!==originTab||state.activePortfolioId!==originPortfolio||
           (origin?.type==='page'&&!catalogContext(origin)&&(selected!==originPage||E.current?.id!==origin.id)))return false;
        if(destination==='visual'){
          E.pageMode='list';E.current=null;E.propertyEdit=null;E.epoch++;geRelease(E.drag);
        }
        return goBeforePageWorkspace(destination);
      };
      return discardOwner?await v329AfterCommit(discardOwner,navigate):navigate();
    }finally{v125NavigationPending=false;}
  };
})();

