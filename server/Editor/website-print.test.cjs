'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const src=fs.readFileSync(require.resolve('./parts/scripts/nsp-website.js'),'utf8');
const win={};vm.runInNewContext(src,{window:win,URL});
const n=win.NspWebsite,object={websiteOptions:{url:'https://www.nspelectronics.com/'}};
test('WWW is for an automatic address label, never a custom caption',()=>{
 function show(s){return n.render({websiteOptions:{...object.websiteOptions,...s}},{editor:false})}
 assert.match(show({showWWW:false}),/>nspelectronics\.com<\/span>/);
 assert.match(show({showWWW:true}),/>www\.nspelectronics\.com<\/span>/);
 assert.match(show({displayText:'NSP Electronics',showWWW:true}),/>NSP Electronics<\/span>/);
 assert.match(show({displayText:'وب‌سایت رسمی NSP',showWWW:true}),/>وب‌سایت رسمی NSP<\/span>/);
 assert.match(show({displayText:'www.Custom Label',showWWW:false}),/>www\.Custom Label<\/span>/);
 assert.match(show({displayText:'<NSP>',showWWW:true}),/>&lt;NSP&gt;<\/span>/);
 assert.match(show({}),/href="https:\/\/www\.nspelectronics\.com\/"/);
});
test('website print checks local positive and negative clipping on both axes',()=>{
 const make=(globe,caption,opacity='1')=>({clientWidth:260,clientHeight:88,style:{opacity},querySelector:k=>k.includes('globe')?globe:caption});
 const bounds=(x,y,w,h,sw=w,sh=h)=>({offsetLeft:x,offsetTop:y,offsetWidth:w,offsetHeight:h,clientWidth:w,clientHeight:h,scrollWidth:sw,scrollHeight:sh});
 const g=bounds(110,5,40,40),c=bounds(33,53,194,30);
 assert.deepEqual([...n.overflow(make(g,c))],[]);
 assert.deepEqual([...n.overflow(make(bounds(110,-10,40,40),bounds(33,72,194,30)))],['globe','caption']);
 assert.deepEqual([...n.overflow(make(null,bounds(2,0,256,30,270,30)))],['caption']);
 assert.deepEqual([...n.overflow(make(bounds(-7,0,40,40),c,'0'))],[]);
});
