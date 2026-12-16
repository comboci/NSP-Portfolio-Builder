const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('repo/server/Editor/parts/scripts/nsp-slots.js','utf8');
let slots=[];
const nsp={definitionEditor:{effectiveSlots:()=>slots}};
vm.runInNewContext(s,{V13:{nsp}});
const tool={primitive:(id,type,x,y,w,h,extra)=>({id,type,x,y,w,h,...extra})};
const box={x:0,y:0,w:100,h:80};
let total=0;
for(const [kind,prefix,key]of [['hotelView','year-prefix','view'],['hotelGrid','grid-year-prefix','grid']])for(const y of [null,0,2026]){
 slots=[{...box,id:prefix,type:'text',text:'سال:'},{...box,id:'other-prefix',type:'text',text:'سال:'},{...box,id:'year-value',type:'text',nspField:'year'}];
 const list=kind==='hotelGrid'?[{...box,nspLayoutKey:key,nspLayoutPart:'frame'}]:[];
 if(y!==null)list.push({...box,id:'project-year',type:'text',text:String(y),nspLayoutPart:'year',nspLayoutKey:key,fontSize:15});
 const out=nsp.applySlots({id:'record',nspUseLayout:false,nspBase:kind,nspDesignSize:box,...box},list,null,tool);
 assert.equal(out.some(x=>x.id?.endsWith('-static-'+prefix)),y!==null);
 assert.equal(out.some(x=>x.id?.endsWith('-static-other-prefix')),true);
 assert.equal(out.find(x=>x.id==='project-year')?.text,y===null?undefined:String(y));total++;
}
console.log(total+' ordinary missing, zero, year controls across exact View/Grid slots PASS');
