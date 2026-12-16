import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const before=(await import(pathToFileURL(process.env.PB_RR374_BASELINE).href)).authoredHandler;
const after=(await import(pathToFileURL(process.env.PB_RR374_CANDIDATE).href)).authoredHandler;
const run=(handler,source,bindings)=>handler(source,bindings,{})(new Event('click'));
for(const [op,wantInitial,wantCorrected] of [['+=',8,8],['-=',4,4],['*=',2,12],['=',2,2]]){
 test('exact baseline and candidate preserve explicit ordinary '+op+' contract',()=>{
  const a={v:6},b={v:6};const x=run(before,'return v '+op+' 2;',a),y=run(after,'return v '+op+' 2;',b);
  assert.deepEqual([x,a.v],[wantInitial,wantInitial]);assert.deepEqual([y,b.v],[wantCorrected,wantCorrected]);
 });
}
test('simple assignment still runs the ordinary provided handler exactly once',()=>{
 let n=0;const b={v:6,qty:()=>{n++;return 2;}};
 assert.equal(run(after,'return v = qty();',b),2);assert.equal(n,1);
});
test('existing plus on a normal authored text value keeps concatenation',()=>{
 const b={v:'A'};assert.equal(run(after,'return v += "B";',b),'AB');assert.equal(b.v,'AB');
});
test('multiply updates an ordinary nested quantity',()=>{
 const b={stock:{quantity:6}};assert.equal(run(after,'return stock.quantity *= 2;',b),12);assert.equal(b.stock.quantity,12);
});
for(const op of ['/=', '%=', '**=', '&&=', '||=', '??=', '<<=', '>>=', '>>>=', '&=', '^=', '|=']){
 test('unsupported ordinary operator '+op+' rejected before reading or changing quantities',()=>{
  let left=0,right=0,write=0;
  const b={stock:{get quantity(){left++;return 6;},set quantity(x){write++;}},qty:()=>{right++;return 2;}};
  assert.throws(()=>run(after,'return stock.quantity '+op+' qty();',b),/Unsupported authored assignment operator/);
  assert.deepEqual([left,right,write],[0,0,0]);
 });
}
