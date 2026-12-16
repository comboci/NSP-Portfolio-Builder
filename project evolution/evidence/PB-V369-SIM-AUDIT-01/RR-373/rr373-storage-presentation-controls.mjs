import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {storagePresentation}=await import(pathToFileURL(process.env.PB_RR373_STORAGE_PRESENTATION).href);
const verified={startupReady:true,workspaceRevision:1187};
const pairs=[
 ['startup no receipt',{},'checking','processing'],
 ['prior revision present while startup incomplete',{workspaceRevision:1187},'checking','processing'],
 ['started without durable receipt',{startupReady:true},'unconfirmed','warning'],
 ['revision numeric string is not a receipt',{startupReady:true,workspaceRevision:'1187'},'unconfirmed','warning'],
 ['invalid revision fails safe',{startupReady:true,workspaceRevision:NaN},'unconfirmed','warning'],
 ['negative revision fails safe',{startupReady:true,workspaceRevision:-1},'unconfirmed','warning'],
 ['verified SQLite state',verified,'saved','success'],
 ['verified initial zero revision',{...verified,workspaceRevision:0},'saved','success'],
 ['actual write pending',{...verified,persistencePending:true,dirty:true},'saving','processing'],
 ['dirty without a pending receipt',{...verified,dirty:true},'unconfirmed','warning'],
 ['known write failure',{...verified,saveError:'ordinary storage failure'},'failed','error'],
 ['recovery overrides same pending state',{...verified,saveBlocked:true,saveError:'old',persistencePending:true},'recovery','error']
];
for(const [name,input,state,color] of pairs)test(name,()=>{
 const ui=storagePresentation(input);assert.equal(ui.state,state);assert.equal(ui.color,color);
 if(state==='saved'){assert.equal(ui.label,'ذخیره‌شده');assert.match(ui.surfaceMessage,/آخرین نسخهٔ ذخیره‌شده تأیید شده است/);}
 else {assert.notEqual(ui.label,'ذخیره‌شده');assert.match(ui.surfaceMessage,/ذخیرهٔ تغییرات فعلی تأیید نشده است/);}
});
