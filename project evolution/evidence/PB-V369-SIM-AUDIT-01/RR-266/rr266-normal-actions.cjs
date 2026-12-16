const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const esbuild=require('esbuild');
const e=__dirname,abs=(p)=>path.resolve(e,'../repo',p);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const lock=JSON.parse(fs.readFileSync(abs('server/Frontend/package-lock.json'),'utf8'));
const versions={'esbuild':esbuild.version,'@babel/parser':require('@babel/parser/package.json').version};
assert.equal(versions['@babel/parser'],lock.packages['node_modules/@babel/parser'].version);
assert.equal(versions.esbuild,lock.packages['node_modules/esbuild'].version);
function compile(input,name,loader='ts'){
 const result=esbuild.transformSync(fs.readFileSync(input,'utf8'),{loader,format:'cjs',target:'node22'});
 const out=path.join(e,name+'.cjs');fs.writeFileSync(out,result.code);
 return {file:out,sha256:sha(result.code)};
}
const b=compile(path.join(e,'baseline-inline-actions.ts'),'compiled-prior');
const c=compile(abs('server/Frontend/src/inline-actions.ts'),'compiled-current');
const l=compile(abs('server/Frontend/src/legacy-surface.tsx'),'syntax-current-adapter','tsx');
const original=require(b.file).authoredHandler,current=require(c.file).authoredHandler;
const control=[];const record=(name,value)=>control.push({name,observed:value});
function run(parser,code,bindings,self={},event=new Event('click',{cancelable:true}),globals={}){
 return parser(code,bindings,globals).call(self,event);
}
for(const [op,historic,expected] of [['=',2,2],['+=',8,8],['-=',4,4],['*=',2,12]]){
 const a={quantity:6},c={quantity:6},one=run(original,'return quantity '+op+' 2;',a),two=run(current,'return quantity '+op+' 2;',c);
 assert.deepEqual([one,a.quantity,two,c.quantity],[historic,historic,expected,expected]);record(op,{pinnedReturn:one,currentReturn:two,currentState:c.quantity});
}
let product={quantity:6}; assert.equal(run(current,'return product.quantity *= 2;',{product}),12);assert.equal(product.quantity,12);record('nested quantity',product);
let productLabel={caption:'A'};assert.equal(run(current,'return caption += "B";',productLabel),'AB');record('ordinary text addition',productLabel);
let calls=0, b0={qty:6,increment(){calls++;return 2;}};
assert.equal(run(current,'return qty = increment();',b0),2);assert.equal(calls,1);record('one ordinary RHS invocation',calls);
let eventCount=0, seen, evt=new Event('click',{cancelable:true});
const bus=new EventTarget();
bus.addEventListener('click',current('if (event.type === "click") { record(event.type); event.preventDefault(); }',{record(type){eventCount++;seen=type;}},{}));
assert.equal(bus.dispatchEvent(evt),false);assert.equal(evt.defaultPrevented,true);assert.equal(eventCount,1);assert.equal(seen,'click');record('normal native click event and cancellation',{eventCount,seen,defaultPrevented:evt.defaultPrevented});
const own={count:0,increment(q){this.count+=q;return this.count;}};
assert.equal(run(current,'return controls.increment(2);',{controls:own}),2);assert.equal(own.count,2);record('method receiver retained',own.count);
const self={label:'Ordinary field'};assert.equal(run(current,'return this.label;',{},self),self.label);record('element-like this identity',self.label);
const callbacks={apply(ctor){return ctor(4);},factor:3};
assert.equal(run(current,'return apply(n => n * factor);',callbacks),12);record('ordinary callback lexical binding',12);
assert.equal(run(current,'let q = 2; if (q > 1) q += 3; return q;',{}),5);record('local declaration, branch and return',5);
assert.throws(()=>run(current,'return missingOrdinaryCommand();',{}),/فرمان شناخته نشد/);record('missing ordinary command reports error',true);
const item={quantity:6};assert.throws(()=>run(current,'return item.quantity /= 2;',{item}),/Unsupported authored assignment operator/);assert.equal(item.quantity,6);record('unsupported plain numeric operator leaves state intact',item.quantity);
fs.writeFileSync(path.join(e,'normal-observed-results.json'),JSON.stringify({scope:'Known harmless in-process authored commands and native EventTarget event; TSX transpiled for syntax only, no browser/GUI claims.',node:process.version,versions,compilerOutputs:{pinned:b.sha256,current:c.sha256,legacyAdapter:l.sha256},control},null,2)+'\n');
console.log(control.length+' normal/control observations; exact TS/TSX locally transpiled, parser lock verified');
