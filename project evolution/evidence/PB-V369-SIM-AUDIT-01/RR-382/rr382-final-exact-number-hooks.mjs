import fs from 'node:fs';import path from 'node:path';import test from 'node:test';import assert from 'node:assert/strict';
const [oldRoot,newRoot]=process.argv.slice(2);
const r='server/Editor/parts/scripts/page-renderer.js', p='server/Editor/parts/scripts/v82-print-preflight.js', q='server/Editor/parts/styles/page-geometry.css';
const read=(d,f)=>fs.readFileSync(path.join(d,f),'utf8');
const o=read(oldRoot,r),n=read(newRoot,r),beforePrint=read(oldRoot,p),afterPrint=read(newRoot,p),core='.v13-object-text',newHook='[data-nsp-page-number-text]';
function branch(s){
 const a=s.indexOf("        content = '<div class=\"v13-object-text\"");
 const b=s.indexOf("\n      }\n      if(type==='ourWebsite')",a);
 assert(a>0&&b>a);
 return new Function('o','value','type','safeColor','html','renderFitText','paint',"let content='',styles='';"+s.slice(a,b)+";return content;");
}
const former=branch(o),fixed=branch(n),draw=(f,shape,digits,pos='bottom-right')=>f({pageNumberShape:shape,pageNumberPosition:pos,pageNumberShapeColor:'#315897'},digits,'pageNumber',v=>v??'#315897',x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;'),(_,x)=>x,false);
for(const shape of ['plain','circle','rounded','corner','capsule','outline','underline','resume-tab']){
 test(shape+' identical numeric text, art and geometry; only missing hooks added',()=>{
  for(const digits of ['138','۱۳۸'])for(const pos of ['bottom-right','top-left']){
   const a=draw(former,shape,digits,pos),b=draw(fixed,shape,digits,pos);
   assert(b.includes('>'+digits+'</div>'));
   assert.equal(b.replace(' data-nsp-page-number-text',''),a);
   const needs=['circle','rounded','corner'].includes(shape);
   assert.equal(a.includes(core.slice(1)),!needs);
   assert.equal(b.includes('data-nsp-page-number-text'),needs);
   assert.equal(b.includes(core.slice(1))||b.includes('data-nsp-page-number-text'),true);
  }
 });
}
test('font and layout overflow diagnostics consume the exact same direct-child semantic selector',()=>{
 const sel="querySelector(':scope > .v13-object-text, :scope > "+newHook+"')";
 assert(n.includes('element.'+sel));assert(afterPrint.includes('el.'+sel));
 assert(!o.includes(newHook));assert(!beforePrint.includes(newHook));
 assert(n.includes("frame?.querySelector(':scope > .v13-object-text')"));
 assert.equal(read(oldRoot,q),read(newRoot,q));
 assert(!read(newRoot,q).includes(newHook));
});

test('the host admits only inert, aria-hidden layout probes and explicitly hides those from print',()=>{
 const css=read(newRoot,'server/Frontend/src/portfolio.css');
 const pre=read(newRoot,p);
 assert(css.includes(':not([data-ge09-measure].ge09-measure.no-print.pb-imperative[aria-hidden=true][inert])'));
 assert(css.includes(':not(#v37-print-snapshot.pb-imperative[aria-hidden=true][inert][data-print-measure=true])'));
 assert(css.includes('visibility:hidden!important;pointer-events:none!important'));
 assert.match(css,/@media print\{\[data-ge09-measure\].*#v37-print-snapshot\{display:none!important\}\}/);
 assert.match(pre,/root\.className='ge09-measure no-print pb-imperative';root\.dataset\.ge09Measure='';root\.setAttribute\('aria-hidden','true'\);root\.inert=true/);
 assert.match(pre,/if\(!documentBox\?\.clientWidth\|\|!documentBox\.clientHeight\)return \{incomplete:true/);
 assert.match(pre,/if\(zone\.dataset\.printMeasure==='true'&&\(!article\.clientWidth\|\|!article\.clientHeight\)\)\{/);
});
