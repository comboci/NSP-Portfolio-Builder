import assert from 'node:assert/strict';
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {storagePresentation} from './modules/storage-presentation.ts';
import {acquirePortfolioBundledFonts} from './modules/portfolio-bundled-fonts.ts';
const cases=[];const run=(name,f)=>{f();cases.push(name)};
const ready={startupReady:true,workspaceRevision:0};
for(const [name,input,want] of [
 ['ready durable rev 0',ready,'saved'],['recovery beats simultaneous pending and error',{...ready,saveBlocked:true,saveError:true,persistencePending:true},'recovery'],
 ['save error beats pending',{...ready,saveError:true,persistencePending:true},'failed'],['startup unknown',{workspaceRevision:2},'checking'],
 ['composition beats pending',{...ready,inlineTextState:'composing',persistencePending:true},'composition'],['normal outstanding save',{...ready,persistencePending:true},'saving'],
 ['pending draft',{...ready,inlineTextState:'draft'},'unconfirmed'],['dirty',{...ready,dirty:true},'unconfirmed'],
 ['negative revision',{...ready,workspaceRevision:-1},'unconfirmed'],['nonintegral revision',{...ready,workspaceRevision:1.2},'unconfirmed'],
 ['normal committed revision',{...ready,workspaceRevision:7},'saved']]){
 run(name,()=>{const s=storagePresentation(input);assert.equal(s.state,want);
 assert.equal(s.surfaceMessage.includes('آخرین نسخهٔ ذخیره‌شده تأیید شده است'),want==='saved');});
}
class Face {constructor(family,source,attributes){this.family=family;this.source=source;Object.assign(this,attributes);} load(){return Promise.resolve(this);}}
const base=new URL('http://127.0.0.1/private-ordinary-fixture/');
run('two mounts share one owned pair; releases idempotently',()=>{const faceSet=new Set();let stop=acquirePortfolioBundledFonts(faceSet,base,Face);
 assert.equal(faceSet.size,2);const original=[...faceSet];assert(original.every(f=>f.source.includes('/private-ordinary-fixture/fonts/')));
 const stop2=acquirePortfolioBundledFonts(faceSet,base,Face);assert.deepEqual([...faceSet],original);stop();stop();assert.equal(faceSet.size,2);stop2();assert.equal(faceSet.size,0);});
run('predeclared matching external font not removed; italic unrelated',()=>{const own={family:'"Source Sans Pro"',weight:'100 800',style:'normal'},other={family:'Source Sans Pro Semibold',weight:'400',style:'italic'},s=new Set([own,other]);const stop=acquirePortfolioBundledFonts(s,base,Face);assert.equal(s.size,3);stop();assert.deepEqual([...s],[own,other]);});
run('no constructor makes no changes',()=>{const s=new Set(),close=acquirePortfolioBundledFonts(s,base,undefined);close();assert.equal(s.size,0);});
run('ordinary font construction refusal leaves no face owned',()=>{class Unavailable{constructor(){throw new Error('synthetic unavailable')}}const s=new Set(),close=acquirePortfolioBundledFonts(s,base,Unavailable);close();assert.equal(s.size,0);});
const sources=Object.fromEntries(['portfolio-bundled-fonts','storage-presentation'].map(name=>[name,createHash('sha256').update(fs.readFileSync('./modules/'+name+'.ts')).digest('hex')]));
console.log(JSON.stringify({node:process.version,level:'exact TS detached source only; no browser/fonts, network, SQLite, or report rendered',cases,sources},null,2));
