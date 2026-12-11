'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const N={slot(){},builtin(){}};vm.runInNewContext(fs.readFileSync(require.resolve('./parts/scripts/nsp-view.js'),'utf8'),{window:{V13:{nsp:N}}});
const tools={records:()=>[{hotelName:'Hotel',systems:[]}],text:(id,text,x,y,w,h)=>({id,text,x,y,w,h}),primitive:(id,type,x,y,w,h)=>({id,type,x,y,w,h}),systems:()=>['GRMS','Lighting','HVAC'].map(name=>({name})),systemCaption:s=>s.name};
test('535px card retains both systems when allocated horizontal columns fit exactly',()=>{
 const env={...tools,systems:()=>tools.systems().slice(0,2)};
 for(const direction of ['ltr','rtl']){
  const out=N.layoutView({id:'qa',w:535,h:470,nspOptions:{fields:['name','systems'],showImage:true,systemMode:'text',iconLayout:'row',layoutDirection:direction}},null,env);
  assert.deepEqual(Array.from(out.filter(o=>o.id.includes('system-name')),o=>o.text),['GRMS','Lighting']);
  assert.equal(out.nspIssue,undefined);
 }
});
test('a constrained row still reports genuine capacity loss',()=>{
 const out=N.layoutView({id:'qa',w:40,h:470,nspOptions:{fields:['name','systems'],showImage:true,systemMode:'text',iconLayout:'row'}},null,tools);
 assert.ok(out.nspIssue);
 assert.equal(out.filter(o=>o.id.includes('system-name')).length,1);
});
