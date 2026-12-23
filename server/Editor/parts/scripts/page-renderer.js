
/* Version 13: shared page resolution and rendering. No external dependencies. */
(function () {
  'use strict';
  var V = window.V13 = window.V13 || {};
  var own = Object.prototype.hasOwnProperty;
  var copy = function (value) { return JSON.parse(JSON.stringify(value)); };
  var html = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  };
  var number = function (value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  var clamp = function (value, min, max) { return Math.max(min, Math.min(max, value)); };
  var safeColor = function (value, fallback) {
    var s = String(value == null ? '' : value).trim();
    return /^(#[0-9a-f]{3,8}|transparent|currentColor|[a-z]+|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/i.test(s) ? s : fallback;
  };
  var font = function (value) { return String(value || 'Tahoma').replace(/[;{}<>]/g, ''); };
  function fontCss(value) {
    const family=String(value||'Tahoma');
    return genericFamilies.has(family.toLowerCase()) ? family : window.NspSystemFonts.cssFamily(family)||font(family);
  }
  var imageSource = function (value) {
    var s = String(value || '');
    return /^(https:\/\/|data:image\/(png|jpeg|jpg|webp|gif);base64,)/i.test(s) ? s : '';
  };
  var styleKeys = ['font','accent','background','textColor','margin','verticalMargin','orientation','paperSize','writingDirection','header','footer','coordinateSpace'];
  function pickStyle(source) {
    var result = {};
    styleKeys.forEach(function (key) { if (source && own.call(source, key)) result[key] = source[key]; });
    return result;
  }
  function defaultStyle() {
    return {font:'Tahoma',accent:'#087b80',background:'#ffffff',textColor:'#152638',
      margin:48,verticalMargin:48,orientation:'portrait',paperSize:'',writingDirection:'rtl',header:'',footer:''};
  }
  function cleanStyle(source) {
    var s = Object.assign(defaultStyle(), pickStyle(source));
    s.font = font(s.font);
    s.accent = safeColor(s.accent, '#087b80');
    s.background = safeColor(s.background, '#ffffff');
    s.textColor = safeColor(s.textColor, '#152638');
    s.margin = clamp(number(s.margin, 48), 0, 200);
    s.verticalMargin = clamp(number(s.verticalMargin, 48), 0, 200);
    s.orientation = s.orientation === 'landscape' ? 'landscape' : 'portrait';
    s.paperSize = ['A3','A4','A5'].includes(s.paperSize) ? s.paperSize : '';
    s.writingDirection=s.writingDirection==='ltr'?'ltr':'rtl';
    return s;
  }
  V.pageSize = function (style) {
    var landscape = style && style.orientation === 'landscape';
    var paper = ['A3','A4','A5'].includes(style?.paperSize) ? style.paperSize : 'A4';
    var d = paper==='A3' ? [842,1191,297,420] : paper==='A5' ? [420,595,148,210] : [595,842,210,297];
    return window.NSPIllustrator.canvasSize(style,{paper:paper,width:landscape?d[1]:d[0],height:landscape?d[0]:d[1],
      widthMm:landscape?d[3]:d[2],heightMm:landscape?d[2]:d[3]});
  };
  function objectList(objects, origin, ownerId, size) {
    return (Array.isArray(objects) ? objects : []).filter(function (o) {
      return o && typeof o === 'object';
    }).map(function (object, index) {
      var o = copy(object);
      o.id = String(o.id || (ownerId + '-object-' + index));
      o.origin = origin;
      o.ownerId = ownerId;
      o.type = o.type || 'shape';
      o.w = clamp(number(o.w, 120), 1, size.width);
      o.h = clamp(number(o.h, o.type === 'line' ? 3 : 60), 1, size.height);
      o.x = clamp(number(o.x, 0), 0, Math.max(0, size.width - o.w));
      o.y = clamp(number(o.y, 0), 0, Math.max(0, size.height - o.h));
      return o;
    });
  }
  // Geometry-only measurement shares the renderer's exact paper/Illustrator rules.
  V.v287MeasurePage=function(p){
    const frozen=p?.locked&&p.snapshot?.v13;
    const style=window.NSPIllustrator.pageStyle(p,cleanStyle(frozen?p.snapshot.style:p?.pageStyleOverrides));
    return V.pageSize(style);
  };
  // Owner is carried by the caller for copies; only exact reference may infer one.
  V.pageOwner = page => {
    const owners=(state.portfolios||[]).filter(p=>p.pages?.includes(page));
    return owners.length===1?owners[0]:null;
  };
  V.resolvePage = function (pageRecord, options) {
    var p = pageRecord || {}, opts = options || {};
    var frozen = p.locked && p.snapshot?.v13 && !opts.ignoreSnapshot;
    var style = window.NSPIllustrator.pageStyle(p,cleanStyle(frozen ? p.snapshot.style : p.pageStyleOverrides));
    var dimensions = V.pageSize(style);
    return {style:style,width:dimensions.width,height:dimensions.height,
      widthMm:dimensions.widthMm,heightMm:dimensions.heightMm,
      objects:objectList(p.visualObjects,'page',p.id||'page',dimensions)};
  };
  function snapshotFor(p) {
    // Lock snapshots store local scene identities, never a derived shared portfolio number.
    var resolved = V.resolvePage(p, {ignoreSnapshot:true,nspScope:null});
    return {v13:true,style:copy(resolved.style),width:resolved.width,height:resolved.height,
      layers:copy(resolved.layers||[]),objectOrder:resolved.objects.map(function(o){return JSON.stringify([String(o.origin||''),String(o.ownerId||''),String(o.id||'')]);})};
  }
  // GE-007/008: one typography contract for the renderer, pagination and preflight.
  function linkedTextStyle(o){
    return o.type==='text'&&o.styleId&&Array.isArray(state.styleLibrary)
      ?state.styleLibrary.find(st=>st.id===o.styleId):null;
  }
  function effectiveTypography(o, opts={}, linked=linkedTextStyle(o)) {
    return {
      fontFamily:font(linked?.fontFamily||(linked?opts.fontFamily:o.fontFamily)||opts.fontFamily||'Tahoma'),
      fontSize:clamp(number(linked?linked.fontSize:o.fontSize,20),6,300),
      fontWeight:oWeight(linked?linked.fontWeight:o.fontWeight),
      fontStyle:o.fontStyle==='italic'?'italic':'normal',
      textAlign:['left','right','center','justify'].includes(o.textAlign)?o.textAlign:'right',
      direction:o.direction==='ltr'?'ltr':'rtl',
      lineHeight:clamp(number(o.lineHeight,1.5),.8,4),
      color:linked?safeColor(linked.color,'#152638'):o.colorSource==='template'?safeColor(opts.textColor,'#152638'):safeColor(o.color,'#152638')
    };
  }
  function oWeight(weight){return weight==='bold'||number(weight,400)>=600?'700':'400';}
  function renderFitText(o,value,runs){
    if(o.nspKeepWords!==true)return runs===undefined?vGe07RenderedText(o,value):vGe07RenderedText(o,value,runs);
    // Keep hyphenated, transliterated and unbroken hotel-name tokens intact.
    // Text remains selectable and escaped; Preserve the original characters.
    return String(value).split(/(\s+)/u).map(part=>/\S/u.test(part)
      ?'<span style="white-space:nowrap">'+html(part)+'</span>':html(part)).join('');
  }
  function measureTextFrame(o, pageStyle={}, fullRuns=o.geTextRuns||[], fullText=String(o.flowFullText??o.text??'')) {
    const host=document.createElement('div'),surface=document.createElement('div');
    host.className='pb-imperative';
    host.setAttribute('data-v13-text-measure','');
    host.setAttribute('aria-hidden','true');
    host.inert=true;
    Object.assign(host.style,{position:'fixed',left:'-100000px',top:'0',visibility:'hidden',pointerEvents:'none'});
    surface.className='v13-page-surface';
    host.appendChild(surface);
    surface.innerHTML=V.renderObjects([{...o,type:'text'}],{fontFamily:pageStyle.font,textColor:pageStyle.textColor});
    const frame=surface.firstElementChild,inner=frame?.querySelector(':scope > .v13-object-text');
    if(!inner)throw Error('کادر متن قابل اندازه‌گیری نیست.');
    if(inner.querySelector('svg'))throw Error('متن برداریِ ثابت قابل تقسیم نیست. ابتدا یک کادر متن عادی بسازید.');
    frame.style.transform='none';
    // Let the same wrapping box use its natural height while keeping the render width and border.
    Object.assign(inner.style,{flex:'none',height:'auto',maxHeight:'none'});
    document.body.appendChild(host);
    try{
      const style=getComputedStyle(frame),px=k=>parseFloat(style[k])||0;
      const available=frame.getBoundingClientRect().height-px('borderTopWidth')-px('borderBottomWidth')-px('paddingTop')-px('paddingBottom');
      // A hidden/unmounted zero-size frame cannot prove that text fits.
      if(!Number.isFinite(available)||available<=0||inner.clientWidth<1)
        throw Error('چیدمان کادر برای اندازه‌گیری متن در دسترس نیست.');
      return {
        ready:(text,timeout=1500)=>checkTypography(inner,text,timeout),
        fits(text,offset=0,strictScroll=false){
          const runs=fullRuns.length?V.graphicsCore.richText.sliceRuns(fullRuns,offset,offset+text.length,fullText):[];
          inner.innerHTML=renderFitText(o,text,runs);
          return inner.getBoundingClientRect().height<=available+.02 && inner.scrollWidth<=inner.clientWidth+1&&
            (!strictScroll||inner.scrollHeight<=Math.min(inner.clientHeight,available)+1);
        },
        // Card-name fitting can reject an intra-word line break using the
        // actual CSS wrap box, independently of total card height.
        fitsSingleLine(text){
          inner.innerHTML=renderFitText(o,text,[]);
          const line=parseFloat(getComputedStyle(inner).lineHeight);
          return Number.isFinite(line)&&line>0&&inner.clientWidth>0&&
            inner.getBoundingClientRect().height<=line+.08&&inner.scrollWidth<=inner.clientWidth+1;
        },
        // V332: current-renderer height for read-only bound Hotel Names projection.
        // Unlike requiredHeight(), this can use the currently rendered fallback font;
        // the original strict font-evidence gate and print preflight remain unchanged.
        measuredHeight(text,offset=0){
          const runs=fullRuns.length?V.graphicsCore.richText.sliceRuns(fullRuns,offset,offset+text.length,fullText):[];
          inner.innerHTML=renderFitText(o,text,runs);
          const height=inner.getBoundingClientRect().height;
          if(!Number.isFinite(height)||inner.clientWidth<1||inner.scrollWidth>inner.clientWidth+1)
            throw Error('عرض یا ارتفاع متن قابل اندازه‌گیری نیست.');
          return Math.max(1,Math.ceil(height+px('borderTopWidth')+px('borderBottomWidth')+px('paddingTop')+px('paddingBottom')));
        },
        // A13: same rich-text renderer at proposed width, with no provisional font metrics.
         requiredHeight(text,offset=0){
           const runs=fullRuns.length?V.graphicsCore.richText.sliceRuns(fullRuns,offset,offset+text.length,fullText):[];
           inner.innerHTML=renderFitText(o,text,runs);
           const height=inner.getBoundingClientRect().height;
           const fonts=document.fonts,nodes=[inner,...inner.querySelectorAll('.ge07-rich-run')];
           if(!fonts||fonts.status!=='loaded'||nodes.some(node=>{
             const st=getComputedStyle(node);
             try{return !fonts.check(st.fontStyle+' '+st.fontWeight+' '+st.fontSize+' '+st.fontFamily,node.textContent||'Aa')||!ge13FontEvidence(st,node.textContent);}
             catch{return true;}
           }))throw Error('اندازه‌گیری متن در انتظار آماده‌شدن فونت است؛ دوباره پیش‌نمایش بگیرید.');
           if(!Number.isFinite(height)||inner.clientWidth<1||inner.scrollWidth>inner.clientWidth+1)
             throw Error('عرض متن قابل اندازه‌گیری نیست یا سرریز افقی دارد.');
           return Math.max(1,Math.ceil(height+px('borderTopWidth')+px('borderBottomWidth')+px('paddingTop')+px('paddingBottom')+.02));
         },
         dispose(){host.remove();}
      };
    }catch(error){host.remove();throw error;}
  }
  const genericFamilies=new Set(['serif','sans-serif','monospace','cursive','fantasy','system-ui','ui-serif','ui-sans-serif','ui-monospace','ui-rounded','math','emoji','fangsong']);
  function primaryFont(value){
    const token=String(value||'').trim().match(/^("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^,]+)/)?.[0]?.trim()||'';
    return token.replace(/^(['"])(.*)\1$/,'$2');
  }
  function matchesFontDescriptors(face,style){
    const fontWeight=value=>Number(value==='bold'?700:value==='normal'?400:value);
    const requested=fontWeight(style.fontWeight),weights=String(face.weight||'normal').trim().split(/\s+/).map(fontWeight);
    return String(face.style||'normal')===String(style.fontStyle||'normal')&&Number.isFinite(requested)&&
      weights.every(Number.isFinite)&&requested>=weights[0]&&requested<=(weights[1]??weights[0]);
  }
  function ge13FontEvidence(style,text){
    const family=primaryFont(style.fontFamily),lower=family.toLowerCase(),fonts=document.fonts;
    if(!family||!fonts)return false;
    if(genericFamilies.has(lower))return true;
    const faces=Array.from(fonts).filter(f=>primaryFont(f.family).toLowerCase()===lower);
    if(faces.length){
      return faces.some(face=>face.status==='loaded'&&matchesFontDescriptors(face,style));
    }
    const ctx=document.createElement('canvas').getContext('2d');if(!ctx)return false;
    const quoted='"'+family.replace(/["\\\r\n\x00-\x1f]/g,ch=>'\\'+ch.charCodeAt(0).toString(16)+' ')+'"';
    const prefix=style.fontStyle+' '+style.fontWeight+' 48px ',samples=['mmmmWWWWiiii','متن فارسی پچژگ ۱۲۳',fontSample(text)];
    const fp=spec=>{ctx.font=spec;return samples.map(x=>{const m=ctx.measureText(x);return [m.width,m.actualBoundingBoxAscent,m.actualBoundingBoxDescent].join(',');}).join(';');};
    return ['serif','sans-serif','monospace'].some(g=>fp(prefix+quoted+','+g)!==fp(prefix+g));
  }
  function fontSample(text){
    const value=String(text||'').slice(0,512);
    // Include actual code points (including Persian diacritics, joiners and
    // other scripts), not only a Latin/Arabic flag. Font unicode-range can
    // differ within one script. This is still a bounded availability probe.
    return value.trim()||'متن Aa';
  }
  function withFontDeadline(promise,timeout,timeoutValue){
    let timer;
    return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(timeoutValue),timeout);})]).finally(()=>clearTimeout(timer));
  }
  async function verifyFont(style,text) {
    const requested=primaryFont(style.fontFamily),lower=requested.toLowerCase();
    const result=(status,reason)=>({requested,status,reason});
    if(!requested)return result('unverified','invalid');
    if(genericFamilies.has(lower))return result('generic','generic-family');
    const quoted='"'+requested.replace(/["\\\r\n\x00-\x1f]/g,ch=>'\\'+ch.charCodeAt(0).toString(16)+' ')+'"';
    const sample=fontSample(text),faceSpec=style.fontStyle+' '+style.fontWeight+' 48px '+quoted;
    const faces=document.fonts;
    if(!faces?.load)return result('unverified','api-unavailable');
    const declared=Array.from(faces).filter(face=>primaryFont(face.family).toLowerCase()===lower);
    if(declared.length){
      // FontFaceSet.load may return the closest face, including a synthetic bold or italic fallback.
      if(!declared.some(face=>matchesFontDescriptors(face,style)))return result('unverified','no-matching-face');
      try{
        const loaded=await faces.load(faceSpec,sample);
        if(loaded.some(face=>face.status==='loaded'&&declared.includes(face)&&matchesFontDescriptors(face,style)))
          return result('available','registered-face'); // Availability does not prove coverage of every glyph.
        return result('unverified','no-matching-face');
      }catch{return result('fallback','face-load-failed');}
    }
    // FontFaceSet.check/load alone accepts missing local families. Compare layout against independent generics.
    const ctx=document.createElement('canvas').getContext('2d');
    if(!ctx)return result('unverified','metrics-unavailable');
    const probe=['mmmmWWWWiiii','متن فارسی پچژگ ۱۲۳',sample];
    function fingerprint(spec){
      ctx.font=spec;
      return probe.map(part=>{
        const m=ctx.measureText(part);
        return [m.width,m.actualBoundingBoxAscent,m.actualBoundingBoxDescent,m.actualBoundingBoxLeft,m.actualBoundingBoxRight].join(',');
      }).join(';');
    }
    const alt=['serif','sans-serif','monospace'];
    if(alt.some(g=>fingerprint(faceSpec+','+g)!==fingerprint(style.fontStyle+' '+style.fontWeight+' 48px '+g)))
      return result('available','local-metrics-evidence');
    return result('fallback','local-metrics-indistinguishable');
  }
  function checkTypography(node,text,timeout=1500){
    if(!node?.isConnected)return Promise.resolve({requested:'',status:'unverified',reason:'not-mounted'});
    const style=getComputedStyle(node),saved={fontFamily:style.fontFamily,fontStyle:style.fontStyle,fontWeight:style.fontWeight};
    const timeoutValue={requested:primaryFont(saved.fontFamily),status:'unverified',reason:'deadline'};
    return withFontDeadline(verifyFont(saved,text).catch(()=>({...timeoutValue,reason:'probe-failed'})),timeout,timeoutValue);
  }
  async function documentFontIssues(root){
    if(!root?.isConnected)return [];
    const seen=new Map(),items=[];
    for(const element of root.querySelectorAll('.v13-object[data-v13-object-id]')){
      const inner=element.querySelector(':scope > .v13-object-text, :scope > [data-nsp-page-number-text]');
      if(!inner?.textContent.trim())continue; // Outlined Illustrator glyphs do not require a font.
      const glyphs=[...inner.querySelectorAll('svg text')],perElement=new Set();
      const samples=glyphs.length?glyphs:[inner,...inner.querySelectorAll('.ge07-rich-run')];
      for(const node of samples){
       const style=getComputedStyle(node),text=node.textContent;
       const sample=fontSample(text),key=JSON.stringify([style.fontFamily,style.fontStyle,style.fontWeight,sample]);
       if(perElement.has(key))continue;perElement.add(key);
       if(!seen.has(key))seen.set(key,seen.size<128?checkTypography(node,text):
         Promise.resolve({requested:primaryFont(style.fontFamily),status:'unverified',reason:'scope-limit'}));
       items.push({element,check:seen.get(key)});
      }
    }
    const reports=await Promise.all(items.map(async ({element,check})=>({element,...await check})));
    return reports.filter(r=>r.status==='fallback'||r.status==='unverified');
  }
  V.textTypography={effective:effectiveTypography,measureFrame:measureTextFrame,documentIssues:documentFontIssues};

  V.renderObjects = function (objects, options) {
    var opts = options || {};
    var selectedTokens=opts.selectedIds instanceof Set?opts.selectedIds:new Set(Array.isArray(opts.selectedIds)?opts.selectedIds:[]);
    return (Array.isArray(objects) ? objects : []).filter(o=>V.graphicsCore.scene.shouldPaint(o,opts)).map(function (o) {
      var editable = !!opts.editableOrigin && (o.origin === opts.editableOrigin);
      var objectToken=V.graphicsCore.scene.key(o);
      var selected = editable && (selectedTokens.has(objectToken)||objectToken === opts.selectedId);
      var type = o.type || 'shape';
      var linked=linkedTextStyle(o),typography=effectiveTypography(o,opts,linked);
      var textObject = type === 'text' || type === 'pageNumber';
      var geometry = 'left:'+number(o.x,0)+'px;top:'+number(o.y,0)+'px;width:'+Math.max(1,number(o.w,120))+'px;height:'+Math.max(1,number(o.h,60))+'px;';
      var styles = geometry + 'color:'+(textObject?typography.color:safeColor(o.color,'#152638'))+';background:'+(type==='line'?'transparent':safeColor(o.background,textObject || type==='image' || type==='custom' ? 'transparent' : '#e4f3f3'))+';';
      styles += 'font-family:'+fontCss(typography.fontFamily)+';font-size:'+typography.fontSize+'px;';
      styles += 'font-weight:'+typography.fontWeight+';font-style:'+typography.fontStyle+';';
      styles += 'text-align:'+typography.textAlign+';direction:'+typography.direction+';';
      let effectiveLine=typography.lineHeight;
      const para=type==='text'&&!o.sourceTextLayout?o.geTypography:null,step=Number(para?.baselineStep)||0;
      if(step>0)effectiveLine=Math.ceil(effectiveLine*typography.fontSize/step)*step/typography.fontSize;
      styles += 'line-height:'+effectiveLine+';opacity:'+clamp(number(o.opacity,1),0,1)+';';
      if(para?.wordSpacing)styles+='word-spacing:'+para.wordSpacing+'px;';
      if(step>0&&opts.editor)styles+='background-image:repeating-linear-gradient(to bottom,transparent 0 '+Math.max(0,step-1)+'px,#346eb640 '+Math.max(0,step-1)+'px '+step+'px);';
      // Same transform contract as editor handles and frozen print.
      styles+=V.graphicsCore.affine.css(o);
      // TASK-019: editor, thumbnails and print share one object-effects renderer.
      if(type==='circle')styles+='border-radius:50%;';
      else if(type==='image'||type==='shape')styles+='border-radius:'+clamp(number(o.cornerRadius,0),0,200)+'px;';
      if(type==='image'&&number(o.nspCardPhotoRadius,0)>0){
        const r=clamp(number(o.nspCardPhotoRadius,0),0,Math.min(number(o.w,1),number(o.h,1))/2);
        styles+='border-radius:'+r+'px 0 0 '+r+'px;';
      }
      if(number(o.borderWidth,0)>0)styles+='border:'+clamp(number(o.borderWidth,0),0,30)+'px solid '+safeColor(o.borderColor,'#152638')+';';
      if(['image','shape','circle'].includes(type)&&clamp(number(o.shadowStrength,0),0,100)>0)
        styles+='box-shadow:'+clamp(number(o.shadowX,0),-100,100)+'px '+clamp(number(o.shadowY,0),-100,100)+'px '+clamp(number(o.shadowBlur,0),0,100)+'px rgba(0,0,0,'+(clamp(number(o.shadowStrength,0),0,100)/100)+');';
      const paint=o.gePaint?window.NSPIllustrator.gradientCss(o.gePaint):'';
      if(paint&&['shape','circle'].includes(type))styles+='background-image:'+paint+';';
      var content = '';
      if (textObject) {
        styles+='display:flex;flex-direction:column;justify-content:'+(o.verticalAlign==='middle'?'center':o.verticalAlign==='bottom'?'flex-end':'flex-start')+';';
        let value=type==='pageNumber'?String(Math.max(1,Math.floor(number(opts.pageIndex,1)))):String(o.text||'');
        if(type==='pageNumber'&&o.pageNumberDigits==='fa')value=value.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
        content = '<div class="v13-object-text" style="height:auto;max-height:100%;flex:0 1 auto'+(paint?';background-image:'+paint+';background-clip:text;-webkit-background-clip:text;color:transparent':'')+'">'+renderFitText(o,value)+'</div>';
        if(type==='pageNumber'&&['capsule','outline','underline','resume-tab'].includes(o.pageNumberShape)){
          const shape=o.pageNumberShape,ink=safeColor(o.pageNumberShapeColor,'#202020');
          const tab=shape==='resume-tab',left=tab&&o.pageNumberPosition?.endsWith('left'),top=tab&&o.pageNumberPosition?.startsWith('top');
          const paths={
            capsule:'<rect x="0" y="0" width="100" height="40" rx="20" fill="'+ink+'"/>',
            outline:'<rect x="1.5" y="1.5" width="97" height="37" rx="7" fill="none" stroke="'+ink+'" stroke-width="2.5"/>',
            underline:'<path d="M24 37H76" fill="none" stroke="'+ink+'" stroke-width="3" stroke-linecap="round"/>',
            'resume-tab':'<path d="M0 40H100V0H46.2C35.5 0 25.6 4.7 20.1 12.3Z" fill="'+ink+'"/>'
          };
          const flip=(left?'translate(100 0) scale(-1 1) ':'')+(top?'translate(0 40) scale(1 -1)':'');
          const inset=tab?(left?'padding-right:22%;':'padding-left:22%;'):'';
          const art='<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40" preserveAspectRatio="none" data-nsp-page-number-art="'+shape+'" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"><g'+(flip?' transform="'+flip.trim()+'"':'')+'>'+paths[shape]+'</g></svg>';
          // The shaped number stays searchable text and participates in the same print preflight.
          styles+='justify-content:center;';
          content=art+'<div class="v13-object-text" style="position:relative;box-sizing:border-box;height:auto;max-height:100%;line-height:1;text-align:center;direction:ltr;'+inset+'">'+html(value)+'</div>';
        }else if(type==='pageNumber'&&['circle','rounded','corner'].includes(o.pageNumberShape)){
          const shape=o.pageNumberShape,base=safeColor(o.pageNumberShapeColor,'#202020');
          const silhouette=shape==='circle'?'border-radius:50%;':shape==='rounded'?'border-radius:8px;':o.pageNumberPosition?.endsWith('left')?'clip-path:polygon(0 0,75% 0,100% 100%,0 100%);':'clip-path:polygon(25% 0,100% 0,100% 100%,0 100%);';
          // The diagnostic hook does not inherit the text box wrap or clipping CSS.
          content='<span aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;background:'+base+';'+silhouette+'"></span><div data-nsp-page-number-text style="position:relative;z-index:1;text-align:center;direction:ltr">'+html(value)+'</div>';
        }
      }
      if(type==='ourWebsite'){styles+='background:transparent;border:0;';content=window.NspWebsite.render(o,opts);}
      if(type==='iranResume'||type==='worldResume'){styles+='background:transparent;border:0;';content=window.NspResumeMap.render(o,opts);}
      if(type==='vectorPath'){styles+='background:transparent;border:0;';content=o.svgData?window.NspSvgImport.render(o):window.NSPIllustrator.vectorMarkup(o);}
      if(textObject&&o.sourceTextLayout){var importedText=window.NSPIllustrator.textMarkup(linked?{...o,fontFamily:linked.fontFamily,fontSize:linked.fontSize,fontWeight:linked.fontWeight}:o);content=importedText.face+(importedText.content||content);styles+='border:0;';}
      if(type==='text'&&opts.editor)content+='<span data-nsp-text-overflow hidden title="متن از کادر بیرون می‌زند؛ کادر را بزرگ کنید یا Text Flow را صریحاً اجرا کنید." style="position:absolute;bottom:1px;right:2px;color:#b84625;font:12px sans-serif;pointer-events:none">▾</span>';
      if(type==='line'){
        var strokeWidth=clamp(number(o.strokeWidth,number(o.h,1)),1,50),strokeColor=safeColor(o.strokeColor,safeColor(o.background&&o.background!=='transparent'?o.background:'#000000','#000000')),strokeStyle=['solid','dashed','dotted'].indexOf(o.strokeStyle)>=0?o.strokeStyle:'solid';
        styles+='overflow:visible;';
        content='<span class="v20-line-stroke" aria-hidden="true" style="position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);pointer-events:none;'+(paint&&strokeStyle==='solid'?'height:'+strokeWidth+'px;background-image:'+paint:
          'border-top:'+strokeWidth+'px '+strokeStyle+' '+html(strokeColor))+'"></span>';
        if(editable)content+='<span class="v20-line-hit" aria-hidden="true" style="position:absolute;left:0;right:0;top:-5px;bottom:-5px;background:transparent;pointer-events:auto"></span>';
      }
      if(type==='block'){
        styles+='background:transparent;border:1px dashed #087b80;';
        content='<span class="v89-block-title">'+html(o.name||'Region Block')+'</span>';
      }
      // V137: linked component renders its definition inside a selectable frame.
      if(type==='custom'){
        var {def,definitions:customDefinitions}=vGeCommonScene(o,opts.customDefinitions);
        var chain=opts.customChain||[],budget=opts.customBudget||{remaining:vGeComponentExpansion};
        var guarded=chain.length>0||(def?.objects||[]).some(child=>child.type==='custom');
        if(def&&!def.nspBase&&def.width>0&&def.height>0&&!chain.includes(def)&&
           chain.length<vGeComponentDepth&&(!guarded||(def.objects||[]).length<=budget.remaining)){
          if(guarded)budget.remaining-=(def.objects||[]).length;
          var innerOpts=Object.assign({},opts,{editor:false,editableOrigin:null,selectedId:null,selectedIds:new Set(),showHandles:false,customChain:chain.concat([def]),customBudget:budget,customDefinitions});
          var children=(def.objects||[]).map(function(x){return Object.assign({},x,{origin:'component',ownerId:def.id});});
          content='<div aria-label="'+html(def.name)+'" style="position:absolute;left:0;top:0;width:'+def.width+'px;height:'+def.height+'px;transform-origin:top left;transform:scale('+(o.w/def.width)+','+(o.h/def.height)+');pointer-events:none">'+V.renderObjects(children,innerOpts)+'</div>';
          styles+='overflow:hidden;';
        }else content='<span data-nsp-layout-issue="تعریف کامپوننت نامعتبر، گمشده یا بیش از حد گسترش است">تعریف کامپوننت در دسترس نیست</span>';
      }
      if(type==='nspComponent'){content=V.nsp?.renderContent?.(o,opts)||'';styles+='overflow:hidden;';}
      // Image editing gestures keep their own axis restrictions; frame handles use local axes.
      var v98AxisHandles=Math.abs(number(o.rotation,0)%360)<0.00001&&o.flipH!==true&&o.flipV!==true;
      if (type === 'image') {
        styles+='overflow:hidden;';
        content=V.media?V.media.markup(V.nsp?.resolveImage(o,opts.nspScope)||o,opts.editor===true):'';if(selected&&editable&&!o.locked&&opts.showHandles&&selectedTokens.size<=1&&v98AxisHandles)content+=V.media?.controls?.(o)||'';
      }
      if (selected && !o.locked && opts.showHandles && selectedTokens.size<=1) {
        [['nw','بالا چپ'],['n','بالا'],['ne','بالا راست'],['e','راست'],['se','پایین راست'],['s','پایین'],['sw','پایین چپ'],['w','چپ']].forEach(function (handle) {
          var localX=handle[0].includes('e')?1:handle[0].includes('w')?-1:0;
          var localY=handle[0].includes('s')?1:handle[0].includes('n')?-1:0;
          if(type!=='block'&&o.flipH===true)localX=-localX;
          if(type!=='block'&&o.flipV===true)localY=-localY;
          var octant=((Math.round(Math.atan2(localY,localX)*4/Math.PI+(type==='block'?0:number(o.rotation,0))/45)%4)+4)%4;
          var cursor=['ew-resize','nwse-resize','ns-resize','nesw-resize'][octant];
          content += '<span class="v13-resize-handle" data-resize="1" data-v13-resize="'+handle[0]+'" style="cursor:'+cursor+'" title="تغییر اندازه از '+handle[1]+'"></span>';
        });
      }
      return '<div class="v13-object visual-object'+(editable ? ' v13-editable' : ' v13-readonly')+(selected ? ' v13-is-selected is-selected' : '')+(type==='block'?' v89-block':'')+(o.locked ? ' v13-is-locked is-locked' : '')+'" data-v13-object-token="'+html(objectToken)+'" data-v13-object-id="'+html(o.id)+'" data-v13-origin="'+html(o.origin)+'" data-v13-owner-id="'+html(o.ownerId)+'"'+(editable ? ' data-visual-id="'+html(o.id)+'"' : '')+' style="'+html(styles)+'">'+content+'</div>';
    }).join('');
  };
  V.renderDocument = function (p, index, options) {
    var opts = {...(options||{})};
    if(!own.call(opts,'nspScope'))opts.nspScope=V.pageOwner(p);
    opts.pageIndex=opts.pageIndex??index;
    var resolved = opts.document || V.resolvePage(p, opts);
    var s = cleanStyle(resolved.style || {});
    var size = V.pageSize(s);
    var width = number(resolved.width,size.width), height = number(resolved.height,size.height);
    var printScale = V.graphicsCore.printSampling.paperScale(size,width,height);
    var objectOptions = {editableOrigin:opts.editor ? opts.editableOrigin : null,selectedId:opts.selectedId,selectedIds:opts.selectedIds,
      showHandles:!!opts.editor && !!opts.showHandles,fontFamily:s.font,textColor:s.textColor,editor:!!opts.editor,showEditablePageNumber:!!opts.editor,pageIndex:index||1,nspScope:own.call(opts,'nspScope')?opts.nspScope:V.nsp?.pageScope(p)};
    var style = '--v13-width:'+width+'px;--v13-height:'+height+'px;--v13-paper-width:'+size.widthMm+'mm;--v13-paper-height:'+size.heightMm+'mm;--v13-print-scale:'+printScale+';';
    var surfaceStyle = 'width:'+width+'px;height:'+height+'px;background:'+s.background+';color:'+s.textColor+';font-family:'+fontCss(s.font)+';';
    var guide=opts.editor?V.printBinderGuide?.(size,width,height)||'':'';
    return '<article class="v13-document v13-'+s.orientation+' v244-paper-'+size.paper.toLowerCase()+(opts.editor ? ' v13-editor-document' : '')+'" data-v13-page-id="'+html(p && p.id || '')+'" dir="'+s.writingDirection+'" data-pb-page-writing-direction="'+s.writingDirection+'" style="'+html(style)+'"><div class="v13-page-surface" data-v13-surface="1" style="'+html(surfaceStyle)+'">'+guide+V.renderObjects(resolved.objects,objectOptions)+'</div></article>';
  };
  paper = function (p, index) { return V.renderDocument(p,index); };
  preview = function () {
    const context=V.captureRoutePrintContext?.(),pages=context?.sourcePages||[];
    const scopeName=context?.scope?.name;
    return '<h2 class="no-print" data-pb-print-document-version="'+V.appVersion+'">پیش‌نمایش کل سند — نسخه '+V.appVersion+'</h2>'+
      (scopeName?'<p class="no-print" data-pb-print-target-name>'+html(scopeName)+'</p>':'')+
      '<div class="toolbar no-print"><button class="btn primary" onclick="printAll()" '+(context?'':'disabled')+'>چاپ / ذخیره PDF</button></div><p class="muted no-print" data-pb-print-document-guide>چیدمان، اندازه و عناصر صفحه از همان موتور طراح نمایش داده می‌شوند. برای خروجی PDF، مقیاس چاپ را روی ۱۰۰٪ بگذارید و سربرگ و پابرگ مرورگر را خاموش کنید.</p><div class="v13-preview-list print-zone" data-pb-print-document-preview>'+pages.map(function (p,i) { return V.renderScopedPrintPage(p,i+1,context); }).join('')+'</div>';
  };
  printAll = function (printSnapshot,pages=state.pages) {
    if (V.printPending) return false;
    if (!pages?.length) { alert('ابتدا یک صفحه به پورتفولیو اضافه کنید.'); return false; }
    if (!printSnapshot?.isConnected) return false;
    V.printPending = true;
    var recoveryTimer, active = true, printInvoked = false, recoveryButton = null;
    var cleanup = function () {
      if (!active) return;
      active = false;
      clearTimeout(recoveryTimer);
      recoveryButton?.remove();
      window.removeEventListener('afterprint',onAfterPrint);
      if (printSnapshot) {
        printSnapshot.remove();
        document.body.classList.remove('v37-print-active');
      }
      V.printPending = false;
    };
    var onAfterPrint = function () { if (printInvoked) cleanup(); };
    window.addEventListener('afterprint',onAfterPrint);
    // An unknown print outcome must not silently discard the snapshot.
    // Offer recovery only after the user explicitly confirms the native dialog is closed.
    var offerRecovery = function () {
      if (!active || !printInvoked) return;
      recoveryButton = document.createElement('button');
      recoveryButton.type = 'button';
      recoveryButton.textContent = 'بازیابی چاپ بلاتکلیف';
      recoveryButton.dataset.checkedPrintRecovery = 'true';
      recoveryButton.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:2147483647;padding:12px;background:#243c53;color:white;border:0;border-radius:8px;cursor:pointer';
      var recoveryConfirmPending = false;
      recoveryButton.onclick = async function () {
        if (!active || recoveryConfirmPending) return;
        var printing = () => window.matchMedia && window.matchMedia('print').matches;
        if (printing()) {
          alert('تا پایان پنجره چاپ، بازیابی مجاز نیست.');
          return;
        }
        var fa = 'فقط اگر پنجره چاپ یا ذخیره PDF را کاملاً بسته‌اید، بازیابی را تأیید کنید. آیا پنجره چاپ بسته شده است؟';
        var en = 'Confirm recovery only after closing the print or Save PDF dialog completely. Is it closed?';
        recoveryConfirmPending = true;
        try {
          var accepted = V.ui?.confirmAsync
            ? await V.ui.confirmAsync(fa,{intent:'normal',localizedMessage:{en,fa}})
            : confirm(fa);
          // afterprint may already have cleaned up, or printing may have resumed.
          if (!accepted || !active) return;
          if (printing()) {
            alert('تا پایان پنجره چاپ، بازیابی مجاز نیست.');
            return;
          }
          cleanup();
        } finally { recoveryConfirmPending = false; }
      };
      document.body.appendChild(recoveryButton);
    };
    printInvoked = true;
    recoveryTimer = setTimeout(offerRecovery,120000);
    try { window.print(); } catch (error) { cleanup(); throw error; }
    return true;
  };
  toggleLock = function (kind) {
    var p = page();
    if (!p) return;
    if (kind === 'locked') {
      if (p.locked) { p.locked = false; p.snapshot = null; }
      else { p.snapshot = snapshotFor(p); p.locked = true; }
    } else p.contentLocked = !p.contentLocked;
    if (typeof V.clearEditorHistory === 'function') V.clearEditorHistory();
    save();
    render();
  };
}());

