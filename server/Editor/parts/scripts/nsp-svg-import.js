
/* Structured SVG import. Unrecognized features are rejected, never silently rasterized. */
(function(root){
 'use strict';
 const allowed=new Set(['g','path','rect','circle','ellipse','line','polyline','polygon']);
 const common=new Set(['fill','stroke','stroke-width','fill-opacity','stroke-opacity','opacity','fill-rule','stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-dashoffset','transform']);
 const geometry={g:[],path:['d'],rect:['x','y','width','height','rx','ry'],circle:['cx','cy','r'],ellipse:['cx','cy','rx','ry'],line:['x1','y1','x2','y2'],polyline:['points'],polygon:['points']};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=s=>{if(typeof s!=='string'||!/^[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?$/i.test(s.trim())||!Number.isFinite(Number(s))||Math.abs(Number(s))>1000000)throw Error('عدد SVG پشتیبانی نمی‌شود: '+s);return String(Number(s));};
 function attr(k,value){
  const v=String(value).trim();
  if(k==='d'){root.NSPIllustrator.path(v);return v;}
  if(k==='fill'||k==='stroke'){
   if(!/^(?:none|transparent|black|white|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|navy|teal|silver|maroon|lime|olive|aqua|fuchsia|#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([\d.,%\s]+\))$/i.test(v))throw Error('رنگ یا paint SVG پشتیبانی نمی‌شود: '+v);return v;
  }
  if(k==='transform'){
   let rest=v;const re=/^\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)\s*,?\s*/;
   while(rest){const m=rest.match(re);if(!m)throw Error('Transform SVG پشتیبانی نمی‌شود.');const n=m[2].trim().split(/[\s,]+/).map(number),counts={matrix:[6],translate:[1,2],scale:[1,2],rotate:[1,3],skewX:[1],skewY:[1]};if(!counts[m[1]].includes(n.length))throw Error('Transform SVG معتبر نیست.');rest=rest.slice(m[0].length);}return v;
  }
  if(k==='points'||k==='stroke-dasharray'){if(k==='stroke-dasharray'&&v==='none')return v;const n=v.split(/[\s,]+/).map(number);if(n.length>20000||k==='points'&&n.length%2)throw Error('تعداد مختصات SVG معتبر نیست.');return n.join(' ');}
  if(k==='fill-rule'){if(!['evenodd','nonzero'].includes(v))throw Error('Fill rule پشتیبانی نمی‌شود.');return v;}
  if(k==='stroke-linecap'){if(!['butt','round','square'].includes(v))throw Error('Line cap پشتیبانی نمی‌شود.');return v;}
  if(k==='stroke-linejoin'){if(!['miter','round','bevel'].includes(v))throw Error('Line join پشتیبانی نمی‌شود.');return v;}
  const n=number(v);if(['opacity','fill-opacity','stroke-opacity'].includes(k)&&(Number(n)<0||Number(n)>1))throw Error('Opacity SVG معتبر نیست.');
  if(['width','height','r','rx','ry','stroke-width'].includes(k)&&Number(n)<0)throw Error('ابعاد SVG منفی است.');return n;
 }
 function clean(value){
  if(!value||value.version!==1||!Array.isArray(value.viewBox)||value.viewBox.length!==4||!value.viewBox.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1000000)||value.viewBox[2]<=0||value.viewBox[3]<=0||!Array.isArray(value.nodes))throw Error('ساختار SVG واردشده معتبر نیست.');
  let count=0;
  function node(n,depth){if(++count>2000||depth>32||!n||!allowed.has(n.tag)||!n.attrs||typeof n.attrs!=='object'||Array.isArray(n.attrs)||!Array.isArray(n.children))throw Error('ساختار یا پیچیدگی SVG پشتیبانی نمی‌شود.');
   const attrs={};for(const [k,v] of Object.entries(n.attrs)){if(!common.has(k)&&!geometry[n.tag].includes(k))throw Error('ویژگی SVG پشتیبانی نمی‌شود: '+k);attrs[k]=attr(k,v);}
   if(n.tag!=='g'&&n.children.length)throw Error('ساختار فرزند SVG معتبر نیست.');return {tag:n.tag,attrs,children:n.children.map(c=>node(c,depth+1))};}
  return {version:1,viewBox:value.viewBox.slice(),nodes:value.nodes.map(n=>node(n,0))};
 }
 function parse(text){
  if(typeof text!=='string'||text.length>1000000||/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('فایل SVG بیش از حد بزرگ یا دارای declaration ناامن است.');
  const doc=new DOMParser().parseFromString(text,'image/svg+xml'),svg=doc.documentElement;
  if(doc.querySelector('parsererror')||svg.localName!=='svg'||svg.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('ساختار فایل SVG معتبر نیست.');
  const unsupported=new Set();let count=0;
  function read(el,depth=0){if(++count>2000||depth>32)throw Error('پیچیدگی SVG از سقف پشتیبانی عبور کرده است.');const tag=el.localName;if(!allowed.has(tag)||el.namespaceURI!==svg.namespaceURI){unsupported.add(tag);return null;}
   const attrs={},inlineStyle={};for(const a of el.attributes){
    if(['id','xmlns'].includes(a.name))continue;
    if(a.name==='style'){for(const rule of a.value.split(';').filter(x=>x.trim())){const colon=rule.indexOf(':'),k=rule.slice(0,colon).trim(),v=rule.slice(colon+1).trim();if(colon<0||!common.has(k)||k==='transform')unsupported.add('style:'+k);else inlineStyle[k]=v;}continue;}
    if(common.has(a.name)||geometry[tag].includes(a.name))attrs[a.name]=a.value;else unsupported.add(a.name);
   }
   // Inline styles override presentation attributes regardless of XML order.
   Object.assign(attrs,inlineStyle);
   if([...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))unsupported.add('text');
   return {tag,attrs,children:[...el.children].map(child=>read(child,depth+1)).filter(Boolean)};
  }
  const rootAttrs={};for(const a of svg.attributes){if(['xmlns','version','viewBox','width','height','id'].includes(a.name))continue;if(common.has(a.name))rootAttrs[a.name]=a.value;else unsupported.add('svg:'+a.name);}
  if([...svg.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))unsupported.add('text');
  const nodes=[...svg.children].filter(e=>!['title','desc','metadata'].includes(e.localName)).map(child=>read(child,0)).filter(Boolean);
  if(unsupported.size)throw Error('SVG شامل قابلیت‌های پشتیبانی‌نشده است: '+[...unsupported].join(', '));
  let viewBox;
  if(svg.hasAttribute('viewBox'))viewBox=svg.getAttribute('viewBox').trim().split(/[\s,]+/).map(v=>Number(number(v)));
  else {const size=k=>Number(number((svg.getAttribute(k)||'').replace(/px$/,'')));viewBox=[0,0,size('width'),size('height')];}
  if(!nodes.length)throw Error('هیچ شکل برداری پشتیبانی‌شده در فایل وجود ندارد.');
  return clean({version:1,viewBox,nodes:[{tag:'g',attrs:rootAttrs,children:nodes}]});
 }
 function render(o){const data=clean(o.svgData);const paint=n=>'<'+n.tag+Object.entries(n.attrs).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+n.children.map(paint).join('')+'</'+n.tag+'>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="'+data.viewBox.join(' ')+'" preserveAspectRatio="xMidYMid meet" style="display:block">'+data.nodes.map(paint).join('')+'</svg>';}
 root.NspSvgImport={parse,clean,render};
})(window);
