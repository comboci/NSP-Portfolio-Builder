import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const [canonicalPath, shippedPath, proposedPath]=process.argv.slice(2);
const original=fs.readFileSync(canonicalPath), shipped=fs.readFileSync(shippedPath);
assert.equal(shipped[0],10);
const next=shipped.subarray(1);
fs.writeFileSync(proposedPath,next);
const h=x=>crypto.createHash('sha256').update(x).digest('hex');
const load=(body)=>{
 const ctx=vm.createContext({URL,console,window:{}});vm.runInContext(body.toString('utf8'),ctx);return ctx.window.NspWebsite;
};
const base=load(original), left=load(next), right=load(shipped);
const options={url:'https://example.invalid/about',displayText:'About us',showGlobe:true,showWWW:true};
const parts=x=>Array.from(x);
test('only the declared generator leading newline distinguishes exact source bytes',()=>{
 assert.deepEqual(Buffer.concat([Buffer.from('\n'),next]),shipped);
 assert.notEqual(h(original),h(next));
 console.log(JSON.stringify({oldCanonical:h(original),updatedCanonical:h(next),deployed:h(shipped),transform:'one leading LF'}));
});
test('known previous caption drift present; exact match preserves explicit caption',()=>{
 assert.match(base.render({websiteOptions:options},{editor:true}),/>www\.About us</);
 const x=left.render({websiteOptions:options},{editor:true});assert.equal(x,right.render({websiteOptions:options},{editor:true}));
 assert.match(x,/>About us</);assert.doesNotMatch(x,/>www\.About us</);assert.match(x,/^<div data-nsp-website /);
});
test('explicit caption remains exact with www both on and off',()=>{
 const b={...options,showWWW:false};
 assert.equal(left.render({websiteOptions:b},{editor:true}),left.render({websiteOptions:options},{editor:true}));
});
test('automatic label respects www without changing actual link attribute',()=>{
 for(const state of [true,false]){
  const b={...options,displayText:'',showWWW:state};
  const x=left.render({websiteOptions:b},{editor:false});
  assert.equal(x,right.render({websiteOptions:b},{editor:false}));
  assert.match(x,/href="https:\/\/example\.invalid\/about"/);assert.match(x,new RegExp('>'+(state?'www\\.':'')+'example\\.invalid/about<'));assert.match(x,/rel="noopener noreferrer"/);
 }
});
test('decorative and non-navigating Editor output matches',()=>{
 const b={...options,showGlobe:false};
 const x=left.render({websiteOptions:b},{editor:true});assert.equal(x,right.render({websiteOptions:b},{editor:true}));assert.doesNotMatch(x,/<a |data-nsp-website-globe/);
});
test('escape normal punctuation in actual displayed captions consistently',()=>{
 const b={...options,displayText:'R&D < About'};
 const x=left.render({websiteOptions:b},{editor:true});assert.equal(x,right.render({websiteOptions:b},{editor:true}));assert.match(x,/R&amp;D &lt; About/);
});
const element=(left,top,w,h,scrollW=w,scrollH=h)=>({offsetLeft:left,offsetTop:top,offsetWidth:w,offsetHeight:h,clientWidth:w,clientHeight:h,scrollWidth:scrollW,scrollHeight:scrollH});
const mock=(globe,caption,opacity='1')=>({clientWidth:80,clientHeight:20,style:{opacity},querySelector(s){return s.includes('globe')?globe:caption;}});
test('fit, negative globe clip, caption content clip and hidden frame yield same result',()=>{
 const cases=[
  [mock(element(0,0,10,12),element(10,1,55,18)),[]],
  [mock(element(-8,0,16,16),element(8,1,64,18)),['globe']],
  [mock(element(0,0,10,10),element(10,1,70,18,101,18)),['caption']],
  [mock(element(0,-6,18,20),element(18,2,58,16,58,41)),['globe','caption']],
  [mock(element(-8,0,16,16),element(8,1,64,18),'0'),[]]
 ];
 assert.equal(typeof base.overflow,'undefined');
 for(const [x,y] of cases){assert.deepEqual(parts(left.overflow(x)),y);assert.deepEqual(parts(right.overflow(x)),y);}
});
test('capture policy and field behavior match, no feature expansion',()=>{
 const a=left.panel({websiteOptions:options},false);assert.equal(a,right.panel({websiteOptions:options},false));
 assert.match(a,/data-nsp-website-capture-policy/);assert.match(a,/فقط عنوان و پیوند/);
});
