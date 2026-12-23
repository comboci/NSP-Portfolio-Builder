
(function(root){
 'use strict';
 const defaults={url:'',displayText:'',showGlobe:true,showWWW:true,iconPosition:'left',fontFamily:'Calibri',fontSize:20,fontColor:'#152638',iconColor:'#087b80',iconSize:26,spacing:8,alignment:'center',opacity:1};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function clean(raw={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Our Website properties معتبر نیست.');
  const out={...defaults};for(const k of Object.keys(defaults))if(raw[k]!=null)out[k]=raw[k];
  for(const k of ['showGlobe','showWWW'])if(typeof out[k]!=='boolean')throw Error('Website toggle نامعتبر است.');
  for(const k of ['url','displayText','fontFamily'])if(typeof out[k]!=='string'||out[k].length>1000)throw Error('Website text نامعتبر است.');
  if(out.url){const url=new URL(out.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('نشانی باید HTTP یا HTTPS معتبر باشد.');out.url=url.href;}
  if(!/^[\p{L}\p{N} ,_-]{1,120}$/u.test(out.fontFamily))throw Error('نام فونت معتبر نیست.');
  for(const k of ['fontColor','iconColor'])if(!/^#[a-f0-9]{6}$/i.test(out[k]))throw Error('رنگ معتبر نیست.');
  for(const [k,min,max] of [['fontSize',4,200],['iconSize',4,300],['spacing',0,100],['opacity',0,1]]){out[k]=Number(out[k]);if(!Number.isFinite(out[k]))throw Error('اندازه معتبر نیست.');out[k]=Math.max(min,Math.min(max,out[k]));}
  if(!['left','right','top','bottom'].includes(out.iconPosition)||!['left','center','right'].includes(out.alignment))throw Error('چیدمان معتبر نیست.');return out;
 }
 function render(o,opts){
  const s=clean(o.websiteOptions),url=s.url?new URL(s.url):null;
  let text=s.displayText||(url?url.host+url.pathname.replace(/\/$/,''):'Our Website');
  if(url&&!s.displayText)text=s.showWWW?(text.startsWith('www.')?text:'www.'+text):text.replace(/^www\./,'');
  const globe=s.showGlobe?'<span data-nsp-website-globe style="display:block;flex:none;width:'+s.iconSize+'px;height:'+s.iconSize+'px"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" aria-hidden="true" style="display:block;width:'+s.iconSize+'px;height:'+s.iconSize+'px;flex:none;fill:none;stroke:'+s.iconColor+';stroke-width:1.6"><circle cx="16" cy="16" r="13"/><ellipse cx="16" cy="16" rx="6" ry="13"/><path d="M3 16H29M6 8H26M6 24H26"/></svg></span>':'';
  const direction={left:'row',right:'row-reverse',top:'column',bottom:'column-reverse'}[s.iconPosition];
  const style='position:relative;display:flex;flex-direction:'+direction+';align-items:center;justify-content:'+({left:'flex-start',center:'center',right:'flex-end'}[s.alignment])+';gap:'+s.spacing+'px;width:100%;height:100%;box-sizing:border-box;overflow:hidden;text-decoration:none;direction:ltr;opacity:'+s.opacity+';font-family:'+esc(s.fontFamily)+';font-size:'+s.fontSize+'px;color:'+s.fontColor;
  const body=globe+'<span data-nsp-website-caption style="min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;text-align:'+s.alignment+'">'+esc(text)+'</span>';
  return !opts.editor&&url?'<a data-nsp-website href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer" style="'+style+'">'+body+'</a>':'<div data-nsp-website style="'+style+'">'+body+'</div>';
 }
 // Read the local layout coordinates: transformed page/Region bounds cannot
 // hide a clipped caption or icon. Check both edges because centered flex
 // content can start at a negative offset when the frame is too small.
 function overflow(box){
  if(!box||box.style.opacity==='0'||box.clientWidth<1||box.clientHeight<1)return [];
  const clipped=new Set();
  for(const [selector,part] of [['[data-nsp-website-globe]','globe'],['[data-nsp-website-caption]','caption']]){
   const item=box.querySelector(':scope > '+selector);if(!item)continue;
   if(item.offsetLeft< -1||item.offsetTop< -1||item.offsetLeft+item.offsetWidth>box.clientWidth+1||
      item.offsetTop+item.offsetHeight>box.clientHeight+1||item.scrollWidth>item.clientWidth+1||
      item.scrollHeight>item.clientHeight+1)clipped.add(part);
  }
  return [...clipped];
 }
 function panel(o,off){const s=clean(o.websiteOptions);let out='<fieldset class="nsp-property"><legend>Our Website</legend><p class="muted" role="note" data-nsp-website-capture-policy>این شیء فقط عنوان و پیوند را در PDF قرار می‌دهد. بازکردن خودکار، عکس‌برداری و به‌روزرسانی محتوای وب پشتیبانی نمی‌شود.</p>';
  for(const [k,label] of [['url','Website URL'],['displayText','Display Text'],['showGlobe','Show Globe Icon'],['showWWW','Show WWW'],['iconPosition','Globe Icon Position'],['fontFamily','Font Family'],['fontSize','Font Size'],['fontColor','Font Color'],['iconColor','Icon Color'],['iconSize','Icon Size'],['spacing','Icon/Text Spacing'],['alignment','Text Alignment'],['opacity','Opacity']]){
   const attr=' data-v13-property="website.'+k+'" aria-label="'+esc(label)+'" '+(off?'disabled':'');out+='<label>'+label+'</label>';
   const choices=k==='iconPosition'?['left','right','top','bottom']:k==='alignment'?['left','center','right']:null;
   if(choices)out+='<select'+attr+'>'+choices.map(v=>'<option '+(s[k]===v?'selected ':'')+'value="'+v+'">'+v+'</option>').join('')+'</select>';
   else if(typeof s[k]==='boolean')out+='<input type="checkbox"'+attr+' '+(s[k]?'checked':'')+'>';
   else out+='<input type="'+(typeof s[k]==='number'?'number':k.endsWith('Color')?'color':k==='url'?'url':'text')+'"'+attr+' value="'+esc(s[k])+'" '+(typeof s[k]==='number'?'step="any"':'')+'>';
  }return out+'</fieldset>';}
 root.NspWebsite={clean,render,panel,overflow};
})(window);
