'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const src=fs.readFileSync(require.resolve('./parts/scripts/nsp-hotels.js'),'utf8');
const block=src.slice(src.indexOf('const systemLabelKey='),src.indexOf('const systemCaption='));
const grms={id:'s1',name:'GRMS',nameFa:'مدیریت اتاق',nameEn:'Guest Room',assetId:'logo-1'};
const light={id:'s2',name:'Lighting',nameFa:'روشنایی',nameEn:'Lighting',assetId:'logo-2'};
function rows(h,entries,assetIds=['logo-1','logo-2']) {
 const fn=vm.runInNewContext(block+'\nsystemRows',{systems:p=>p.entries,N:{assetList:()=>assetIds.map(id=>({id}))}});
 return JSON.parse(JSON.stringify(fn(h,{entries})));
}
test('Office labels and configured translations select unique logo, in Office order',()=>{
 const r=rows({id:'h',contextSystems:['  GRMS  ','روشنایی']},[grms,light]);
 assert.deepEqual(r.map(e=>[e.id,e.assetId]),[['s1','logo-1'],['s2','logo-2']]);
 assert.equal(r[0].nameEn,'Guest Room');
});
test('ambiguous Office label and unavailable asset never borrow the wrong logo',()=>{
 const r=rows({id:'h',contextSystems:['GRMS','Lighting','GRM']},[grms,light,{...light,id:'duplicate',name:'grms'}],['logo-1']);
 assert.deepEqual(r.map(e=>e.assetId),['','','']);
 assert.deepEqual(r.map(e=>e.name),['GRMS','Lighting','GRM']);
});
test('legacy local hotels still use stored stable system IDs, not matching labels',()=>{
 const r=rows({id:'h',systems:['s2','s1']},[grms,light]);
 assert.deepEqual(r.map(e=>e.assetId),['logo-2','logo-1']);
});
