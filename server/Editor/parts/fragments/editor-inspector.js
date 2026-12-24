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
    if(!previous.unique||!current.unique)throw Error('شناسهٔ تکراری در چیدمان خودکار.');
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
    const count=created.length,fa=count+' صفحهٔ مستقل برای کپی سرریز ایجاد شود؟ اصل صفحه بدون تغییر می‌ماند؛ محتوا ممکن است در هر دو صفحه چاپ شود.',
      en='Create '+count+' separate overflow continuation '+(count===1?'page':'pages')+'? The original page remains unchanged; content may print on both the original and continuation pages.';
    ge06Busy.add(owner);
    try{
      const accepted=V.ui?.confirmAsync?await V.ui.confirmAsync(fa,{localizedMessage:{fa,en}}):V.ui?.reactQuery?false:confirm(fa);
      if(!accepted||!belongs()||V.saveBlocked||V.saveError||V.persistencePending)return false;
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
      const action=button.dataset.ge06Action;
      if(result)delete result.dataset.pbGe06Counts;
      document.querySelector('[data-v13-canvas-host] [data-ge06-preview]')?.remove();
      // A rejected Ant numeric draft has restored its prior visible value.
      // Abort this whole command (including Preview/Continue/member limits);
      // never plan or persist other staged settings after that rejection.
      const rejected=[...panel.querySelectorAll('[data-pb-layout-invalid]')];
      if(rejected.length){
        // Do not consume the rejection on the first click: a double-click
        // would otherwise commit other staged fields using the restored value.
        // The numeric editor clears this marker only after a valid edit.
        if(result)result.textContent=V.ui?.recoveryText?.('تنظیم چیدمان خودکار معتبر نیست.','Invalid Auto Layout setting.')||'تنظیم چیدمان خودکار معتبر نیست.';
        return;
      }
      const fields=ge06Read(panel);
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
      if(result){
        // Presentation-only counts, never persisted with the document or
        // inferred from a translated label after a locale switch.
        const counts=[children.length,plan.overflow.size,plan.blocked.length];
        result.dataset.pbGe06Counts=counts.join(',');
        result.textContent=counts[0]+' عضو · '+counts[1]+' سرریز · '+counts[2]+' عضو قفل، چرخیده یا گروهی';
      }
      if(action==='preview'){ge06Preview(c,selected,plan);return;}
      if(action==='continue'){await ge06Continue(c,selected,children,plan);return;}
      if(action!=='apply'||plan.blocked.length||plan.overflow.size||V.saveBlocked||V.saveError||V.persistencePending)return;
      const before=objectSnapshot(c);
      if(!writeObjectValues(c,selected,{geAutoLayout:plan.config})||
         !plan.changes.every(([o,g])=>writeObjectValues(c,o,g))){restoreObjects(c,before);render();return;}
      before.__v96Title='اعمال Auto Layout';before.__ge06Explicit=true;
      if(commit(c,before,true))plan.changes.filter(([o,g])=>o.type==='text'&&(g.w!==o.w||g.h!==o.h))
        .forEach(([o])=>V.textFlow?.schedule?.(c,o.id));
    }catch(error){
      const message=String(error.message||error),english={
        'تنظیم چیدمان خودکار معتبر نیست.':'Invalid Auto Layout setting.',
        'مقدار قید چیدمان خودکار معتبر نیست.':'Invalid Auto Layout constraint.',
        'حداقل نمی‌تواند از حداکثر بزرگ‌تر باشد.':'Minimum exceeds maximum.'
      }[message];
      if(result?.isConnected){
        delete result.dataset.pbGe06Counts;
        result.textContent=english?(V.ui?.recoveryText?.(message,english)||message):message;
      }
      else alert(message);
    }
  },true);

  function gePaintPanel(c,o,off){
    if(!ownObject(c,o)||o.sourceTextLayout||!['shape','circle','line','text','vectorPath'].includes(o.type))return '';
    const g=o.gePaint||{kind:'linear',a:'#087b80',b:'#f7931e',angle:90,channel:o.type==='line'?'stroke':'fill'};
    const d=off?'disabled':'',selected=(a,b)=>a===b?'selected':'';
    return '<details class="no-print" data-ge-paint="'+html(o.id)+'"><summary>Gradient عنصر</summary>'+
      '<label>نوع <select data-ge-paint-field="kind" '+d+'><option value="linear" '+selected(g.kind,'linear')+'>linear</option><option value="radial" '+selected(g.kind,'radial')+'>radial</option></select></label>'+
      (o.type==='vectorPath'?'<label>مسیر <select data-ge-paint-field="channel" '+d+'><option value="fill" '+selected(g.channel,'fill')+'>fill</option><option value="stroke" '+selected(g.channel,'stroke')+'>stroke</option></select></label>':'')+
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
      if(button.dataset.gePaintAction==='apply'&&read('angle')?.hasAttribute('data-pb-gradient-invalid')){
        // The visible numeric editor already rejected the draft and restored
        // the prior angle. Do not apply any other staged gradient values.
        delete read('angle').dataset.pbGradientInvalid;
        return;
      }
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
    const input=(title,property,value,type,attributes='')=>labelFor(title,property)+'<input id="object-prop-'+property+'" data-v13-property="'+property+'" type="'+(type||'text')+'" value="'+html(value)+'" '+attributes+' '+disabled+'>';
    const geometry=geometryPropertyPairs((key,name)=>'<input type="number" dir="ltr" data-v13-property="'+key+
      '" aria-label="'+name+' (px)" value="'+html(o[key])+'" '+disabled+'>');
    let out='<div class="object-inspector">'+objectPropertyTabs()+propertyTabPanel('general')+ge12RecoveryPanel(c);
    const generatedName=pbGeneratedTextNameEn(o)||pbGeneratedBuiltinNameEn(o);
    const generatedNameAttrs=generatedName?'data-pb-generated-object-name="'+html(o.name)+'" data-pb-generated-object-name-en="'+html(generatedName)+'"':'';
    out+=input('نام عنصر','name',o.name,'text',generatedNameAttrs)+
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
    if(o.once)out+='<p class="muted" data-pb-once-page-hint>فقط همین صفحه: این عنصر در همین صفحه ذخیره می‌شود و با حذف صفحه حذف می‌شود.</p>';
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
        '<p class="muted">متن کامل پس از ثبت در مبدأ محفوظ است. برای ساخت صفحات ادامه، فرمان تقسیم / بازآرایی متن بین صفحات را اجرا کنید.</p>';
      if(V.textFlow?.needsResume?.(c,o.id))out+='<p class="muted">متن کامل بدون ادامهٔ متصل است. برای جلوگیری از تکرار ناخواسته، تقسیم تازه فقط با فرمان صریح بالا انجام می‌شود.</p>';
      if(V.textFlow?.hasContinuations?.(c,o.id)){
        out+='<button type="button" class="btn" data-v13-action="detach-text-flow" '+disabled+'>حفظ صفحات ادامه به‌صورت مستقل</button>';
      }
      const linked=v93FindStyle(o.styleId),available=v93Styles();
      out+='<label>استایل مرکزی متن</label><select data-v93-link '+disabled+'>'+
       '<option value="" '+(!linked?'selected':'')+'>بدون استایل (ویژگی‌های مستقل)</option>'+
       available.map(st=>'<option value="'+html(st.id)+'" '+(linked?.id===st.id?'selected':'')+'>'+html(st.name)+'</option>').join('')+'</select>';
      if(o.styleId&&!linked)out+='<p class="muted">استایل پیدا نشد؛ ظاهر مستقل عنصر محفوظ است.</p>';
      if(linked)out+='<p class="muted" data-pb-linked-style-name="'+html(linked.name)+'">فونت، اندازه، ضخامت و رنگ از استایل مشترک «'+html(linked.name)+'» می‌آیند. برای تغییر دستی ابتدا استایل را جدا کنید.</p>';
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
      out+=input('اندازه فونت (px)','fontSize',o.fontSize||18,'number','min="6" max="200" step="1"');
      out+=input('رنگ شماره صفحه','color',o.color||'#152638','color');
      const numberPick=(label,k,choices,value)=>'<label>'+label+'</label><select data-v13-property="'+k+'" '+disabled+'>'+choices.map(([v,t])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+t+'</option>').join('')+'</select>';
      out+=numberPick('Number Format','pageNumberDigits',[['en','English — 123'],['fa','Persian — ۱۲۳']],o.pageNumberDigits||'en');
      out+=numberPick('Position','pageNumberPosition',[['free','Free / existing'],['top-left','Top Left'],['top-center','Top Center'],['top-right','Top Right'],['bottom-left','Bottom Left'],['bottom-center','Bottom Center'],['bottom-right','Bottom Right']],o.pageNumberPosition||'free');
      out+=numberPick('Shape','pageNumberShape',Object.entries(v20PageNumberShapes),o.pageNumberShape||'plain');
      out+=input('Shape Color','pageNumberShapeColor',o.pageNumberShapeColor||'#202020','color');
      out+=input('Edge Margin (px)','pageNumberMargin',o.pageNumberMargin??12,'number','min="0" max="300" step="1"');
      out+='<label>چینش افقی</label><select data-v13-property="textAlign" '+disabled+'>'+[['right','راست'],['center','وسط'],['left','چپ']].map(([value,title])=>'<option value="'+value+'" '+((o.textAlign||'center')===value?'selected':'')+'>'+title+'</option>').join('')+'</select>';
    }else if(o.type==='image'){
      out+=V.nsp?.imagePanel(o,off)||'';out+=V.media.properties(o,off);
      const part=V.media.selectedPart(o),tiled=V.media.isTiled(o);
      const hasImage=!!(part?.assetId||part?.src||part?.image||part?.dataUrl);
      if(!o.nspBinding)out+=labelFor('فایل تصویر')+'<p class="muted" data-v18-image-status style="overflow-wrap:anywhere">'+html(hasImage?(part.imageFileName||o.imageFileName||'تصویر انتخاب شده است.'):'هنوز تصویری انتخاب نشده است.')+'</p><button type="button" class="btn primary" data-v13-action="choose-object-image" '+disabled+'>'+(hasImage?'تعویض تصویر':'انتخاب تصویر')+'</button>'+
        (hasImage?'<button type="button" class="btn" data-v13-action="clear-object-image" '+disabled+'>پاک‌کردن تصویر</button>':'')+
        '<p class="muted">تعویض از کتابخانه فقط مرجع فایل تصویر را تغییر می‌دهد؛ کادر، Crop، ماسک، سایه، حاشیه و افکت‌ها حفظ می‌شوند. نسبت متفاوت به‌صورت پیش‌فرض کادر را با Fill پر می‌کند.</p>'+labelFor('نمایش تصویر در کادر','objectFit')+'<select id="object-prop-objectFit" '+(tiled?'onchange="V13.media.fit(this.value)"':'data-v13-property="objectFit"')+' '+disabled+'>'+[['contain','نمایش کامل — Fit'],['fill','کشیده — Stretch'],['none','مقیاس اصلی — Center'],['cover','پرکردن کادر — Fill']].map(a=>'<option value="'+a[0]+'" '+((part.objectFit||'contain')===a[0]?'selected':'')+'>'+a[1]+'</option>').join('')+'</select>';
    }else if(o.type==='block'){
      out+='<label>تغییر اندازهٔ بلوک</label><select data-v13-property="blockResizeMode" '+disabled+'><option value="frame" '+(o.blockResizeMode!=='proportional'?'selected':'')+'>فقط کادر</option><option value="proportional" '+(o.blockResizeMode==='proportional'?'selected':'')+'>کادر و اعضا به‌تناسب</option></select>';
      out+='<div class="v89-block-tools"><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="text" '+disabled+'>+ متن</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="image" '+disabled+'>+ تصویر</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="shape" '+disabled+'>+ مستطیل</button><button type="button" class="btn" data-v13-action="block-add-child" data-v13-type="block" '+disabled+'>+ Region فرزند</button></div>';
    }else if(o.type==='line'){
      out+=input('رنگ خط','strokeColor',o.strokeColor||(o.background&&o.background!=='transparent'?o.background:'#000000'),'color');
      out+='<div class="v13-number-grid"><div>'+labelFor('نوع خط','strokeStyle')+'<select id="object-prop-strokeStyle" data-v13-property="strokeStyle" aria-label="نوع خط" '+disabled+'>'+[['solid','پیوسته'],['dashed','خط‌چین'],['dotted','نقطه‌چین']].map(a=>'<option value="'+a[0]+'" '+((o.strokeStyle||'solid')===a[0]?'selected':'')+'>'+a[1]+'</option>').join('')+'</select></div><div>'+labelFor('ضخامت (px)','strokeWidth')+'<input type="number" min="1" max="50" step="1" id="object-prop-strokeWidth" data-v13-property="strokeWidth" aria-label="ضخامت (px)" value="'+Number(o.strokeWidth||Math.min(50,o.h)||1)+'" '+disabled+'></div></div>';
    }else if(o.type==='ourWebsite'){
      out+=window.NspWebsite.panel(o,off);
    }else if(o.type==='iranResume'||o.type==='worldResume'){
      out+=window.NspResumeMap.panel(o,off,V.nsp?.pfc?.());
    }else if(o.type==='vectorPath'){
      out+='<button type="button" class="btn" data-nsp-import-svg '+disabled+'>Import SVG</button>';
      if(o.svgData)out+='<p class="muted" data-pb-svg-import-status><span>SVG برداری · ViewBox:</span> '+html(o.svgData.viewBox.join(' '))+' · <span>رنگ و گروه‌های فایل حفظ شده‌اند.</span></p>';
      else {
      out+=input('رنگ سطح','background',o.background||'#f7931e','color')+input('رنگ خط','strokeColor',o.strokeColor||'#000000','color')+input('ضخامت خط','strokeWidth',o.strokeWidth||0,'number','min="0.01" max="50" step="1"');
      out+='<label><input type="checkbox" data-v13-property="pathFill" '+(o.pathFill?'checked':'')+' '+disabled+'> سطح رنگی</label><label><input type="checkbox" data-v13-property="pathStroke" '+(o.pathStroke?'checked':'')+' '+disabled+'> خط دور</label>';
      out+='<label for="object-prop-pathData">مسیر برداری (SVG path)</label><textarea id="object-prop-pathData" aria-label="مسیر برداری (SVG path)" dir="ltr" rows="5" data-v13-property="pathData" '+disabled+'>'+html(o.pathData||'')+'</textarea><p class="muted">مسیر واردشده از Illustrator مستقل است؛ رنگ، اندازه و جایگاه را می‌توانید تغییر دهید.</p>';
      }
    }else if(o.type==='nspComponent'){out+=V.nsp?.propPanel?.(o,off)||'';}else if(o.type==='custom'){
      const active=(state.customComponents||[]).find(d=>d.id===o.componentId&&!d.nspBase),effective=vGeCommonScene(o).def;
      const revisions=active?[{revision:active.geRevision||1},...(active.geCommonRevisions||[])]:[];
      out+='<p class="muted">'+(o.geCommonPin?'Pinned · v':'Live · v')+html(effective?.geRevision||1)+' — '+html(effective?.name||'تعریف ناموجود')+'</p>';
      if(active&&(!catalogContext(c)||V.editor.catalogDefinitionId?.()&&!V.nsp?.definitionEditor?.isDraft?.())){
       out+='<label>نسخهٔ کامپوننت</label><select data-ge04-component-version '+disabled+'>'+
        revisions.map(v=>'<option value="'+v.revision+'" data-pb-revision-state="'+(v.capturedAt?'archived':'current')+'">'+ 'v'+v.revision+(v.capturedAt?' · آرشیو':' · جاری')+'</option>').join('')+'</select>'+
        '<button type="button" class="btn" data-ge04-component-link="pinned" '+disabled+'>سنجاق نسخهٔ انتخابی و وابستگی‌ها</button>'+
        (o.geCommonPin?'<button type="button" class="btn" data-ge04-component-link="live" '+disabled+'>اتصال به نسخه جاری</button>':'');
      }
    }else out+=input('رنگ شکل','background',o.background||'#e4f3f3','color');
    if(o.type==='text'||o.type==='image')out+=input('رنگ پس‌زمینهٔ عنصر','background',o.background&&o.background!=='transparent'?o.background:'#ffffff','color')+'<label class="v13-check"><input type="checkbox" data-v13-object-transparent '+(!o.background||o.background==='transparent'?'checked':'')+' '+disabled+'> پس‌زمینهٔ شفاف</label>'+(o.type==='image'?'<p class="muted">رنگ پس‌زمینه در قسمت‌های شفاف تصویر و فضای خالی کادر دیده می‌شود.</p>':'');
    if(['image','shape','circle'].includes(o.type)){
      const field=(title,k,val,min,max)=>labelFor(title,k)+'<input type="number" id="object-prop-'+k+'" data-v13-property="'+k+'" data-v103-effect-number aria-label="'+html(title)+'" min="'+min+'" max="'+max+'" step="1" value="'+html(val)+'" '+disabled+'>';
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
    if(c.type==='page'&&!catalogContext(c)&&geOwner(c)){
      const controls=state.pageNumberControls||[],chosen=r.pageNumberControlId;
      const options=[['','پیش‌فرض پورتفولیو'],['-','بدون شماره'],...controls.map(n=>['id:'+n.id,n.name])];
      if(chosen&&!controls.some(n=>n.id===chosen))options.push(['id:'+chosen,'شماره در دسترس نیست']);
      const current=chosen===undefined?'':chosen===null?'-':'id:'+chosen;
      out+='<div class="v18-root-field"><label for="number-source">Page Number</label>'+
        '<select id="number-source" style="width:100%" data-number-source data-page-owner="'+html(String(r.id))+'" '+disabled+'>'+
        options.map(([value,label])=>'<option value="'+html(value)+'"'+(value===current?' selected':'')+'>'+html(label)+'</option>').join('')+'</select></div>';
      const mode=r.pageNumberVisibility||'inherit';
      out+='<div class="v18-root-field"><label for="page-number-visibility">نمایش شماره در این صفحه</label>'+
        '<select id="page-number-visibility" data-nsp-page-number-visibility data-page-owner="'+html(String(r.id))+'" '+disabled+'>'+
        [['inherit','طبق تنظیمات شماره صفحه'],['shown','نمایش'],['hidden','مخفی']].map(([value,label])=>
          '<option value="'+value+'"'+(mode===value?' selected':'')+'>'+label+'</option>').join('')+'</select></div>';
    }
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
      if(!catalogContext(c)){
       out+=row('writingDirection','جهت نوشتار صفحه','<select'+attr('writingDirection')+'>'+[['ltr','چپ به راست'],['rtl','راست به چپ']].map(([value,title])=>'<option value="'+value+'" '+(doc.style.writingDirection===value?'selected':'')+'>'+title+'</option>').join('')+'</select>');
       out+='<p class="muted v18-field-note">جهت پیش‌فرض متن جدید؛ مختصات و جهت متن‌های موجود تغییر نمی‌کند.</p>';
      }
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
    if(!reset&&['margin','verticalMargin'].includes(k)){
      if(value==null||String(value).trim()==='')return;
      value=Number(value);if(!Number.isFinite(value)||value<0||value>200)return;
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
  function inspectorTargetHeading(c) {
    const title=inspectorTargetName(c),delimiter=title.indexOf(' · ');
    // Localize a name only when the stored object carries valid system provenance.
    // The independently escaped name of an authored object remains untouched.
    const selectedCount=selectedTokens(c).length;
    if(selectedCount>1)return '<span data-pb-multi-group-count="'+selectedCount+'">'+selectedCount+' عنصر انتخاب‌شده</span>';
    const layer=selectedLayer(c);
    if(layer){
      // Keep the authored name separate from the localized inspector kind.
      const r=record(c),source=Array.isArray(r.layers)?r.layers.find(item=>item?.id===layer.id):null;
      const hint=source?.pbGeneratedLayerName;
      const generated=hint?.v===1&&hint.id===layer.id&&Number.isSafeInteger(hint.ordinal)&&hint.ordinal>0&&layer.name==='لایهٔ '+hint.ordinal?'Layer '+hint.ordinal:
        ownLayer(c,layer)&&layer.id==='default'&&!source?'Default layer':'';
      return '<span data-pb-inspector-kind>لایه</span> · '+(generated?'<span data-pb-inspector-name-en="'+html(generated)+'">'+html(layer.name)+'</span>':html(layer.name));
    }
    const o=currentObject(c),generated=o&&(pbGeneratedTextNameEn(o)||pbGeneratedBuiltinNameEn(o));
    if(o&&!selectedLayer(c)&&selectedTokens(c).length<=1&&delimiter>=0){
      const suffix=title.slice(delimiter+3);
      return '<span data-pb-inspector-kind>'+html(title.slice(0,delimiter))+'</span> · '+
        (generated?'<span data-pb-inspector-name-en="'+html(generated+(o.once?' (Once)':''))+'">'+html(suffix)+'</span>':html(suffix));
    }
    return html(title);
  }
  function v289BuildPropertyPanel(c) {
    const body=selectedTokens(c).length>1?multiPropertyPanel(c):currentObject(c)?propertyPanel(c):selectedLayer(c)?layerPropertyPanel(c):stylePanel(c);
    return '<div class="v18-inspector-target"><strong data-v18-inspector-target style="display:block;overflow-wrap:anywhere;margin-bottom:12px">'+inspectorTargetHeading(c)+'</strong></div>'+body;
  }

