import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
const [parent,candidate]=process.argv.slice(2);
const f='graphics-core/rich-text.js';
function load(file,noIntl=false){
 const ctx=vm.createContext({window:{V13:{graphicsCore:{}}},...(noIntl?{Intl:{}}:{})});
 vm.runInContext(fs.readFileSync(file,'utf8'),ctx);return ctx.window.V13.graphicsCore.richText;
}
const old=load(path.join(parent,f)),actual=load(path.join(candidate,f)),mirror=load(path.join(candidate,'server/Editor/parts/scripts/nsp-graphics-core-rich-text.js')),fallback=load(path.join(candidate,f),true);
const plain=x=>JSON.parse(JSON.stringify(x));const flag='🇮🇷', text='A'+flag+'Z';
function checkParts(api,text,runs=[],tracking=0){
 const out=plain(api.parts(text,runs,tracking));assert.equal(out.map(x=>x.text).join(''),text);
 let offset=0;for(const part of out){assert(api.isSafeBoundary(text,offset));offset+=part.text.length;}assert.equal(offset,text.length);return out;
}
test('previous flag split reproduced in the exact former module',()=>{
 assert.equal(flag.length,4);assert(old.isSafeBoundary(flag,2));assert.equal(plain(old.applyFormat(text,[],1,3,{bold:true}))[0].end,3);
});
for(const [name,a] of [['canonical',actual],['deployed',mirror]]){
 test(name+' interior flag halves round to one grapheme for formatting',()=>{
  assert(!a.isSafeBoundary(flag,2));const runs=plain(a.applyFormat(text,[],1,3,{bold:true}));
  assert.deepEqual(runs,[{start:1,end:5,style:{bold:true}}]);
  assert.equal(checkParts(a,text,runs,1).find(x=>x.style.bold).text,flag);
 });
 test(name+' legacy partial styles go plain without losing bytes',()=>{
  const split=[{start:1,end:3,style:{bold:true}},{start:3,end:5,style:{italic:true}}];
  assert.deepEqual(plain(a.normalizeRuns(text,split)),[]);assert.equal(checkParts(a,text,split).map(x=>x.text).join(''),text);
  assert.deepEqual(plain(a.normalizeRuns(text,[split[0],{...split[1],style:{bold:true}}])),[{start:1,end:5,style:{bold:true}}]);
 });
 test(name+' regular safely bounded rich copy/slice retains flags; partial range plain fallback',()=>{
  const runs=[{start:1,end:5,style:{bold:true}}];
  assert.deepEqual(plain(a.sliceRuns(runs,1,5,text)),[{start:0,end:4,style:{bold:true}}]);
  assert.deepEqual(plain(a.sliceRuns(runs,1,3,text)),[]);
 });
 test(name+' native grapheme clusters and Persian shaping are preserved',()=>{
  for(const word of ['A\u0301','👩‍👩‍👧‍👦','한','👍🏽','\r\n','خ\u200cوب','سَلام']){
   const actual=plain(a.applyFormat(word,[],0,1,{bold:true}));
   const native=new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(word);
   const all=[...native].map(x=>x.index);
   for(const x of actual){assert(x.end===word.length||all.includes(x.end));assert(a.isSafeBoundary(word,x.end));}
   if(word.includes('\u200c'))assert(!a.isSafeBoundary(word,2));
   checkParts(a,word,actual,3);
  }
 });
 test(name+' rebase never returns a half-cluster style and text stays intact',()=>{
  const next='A🇫🇷Z',runs=[{start:1,end:5,style:{bold:true}}];
  const shifted=a.rebase(text,next,runs);checkParts(a,next,shifted);
  const long='XA'+flag+'Z';const inserted=a.rebase(text,long,runs);assert.deepEqual(plain(inserted),[{start:2,end:6,style:{bold:true}}]);
 });
}
test('old platforms keep Unicode conservatively plain or whole rather than splitting',()=>{
 const runs=fallback.applyFormat(text,[],1,3,{italic:true});checkParts(fallback,text,runs,1);
 assert(!fallback.isSafeBoundary(flag,2));assert(!fallback.isSafeBoundary('한',1));assert(fallback.isSafeBoundary('AB',1));
});
test('ASCII and supplementary mixed ends do not amplify typical bounded Grapheme lookups',()=>{
 const sample=('A '.repeat(22000))+flag+(' B'.repeat(22000));
 const t=performance.now();let last;
 for(let i=0;i<40;i++)last=actual.applyFormat(sample,[],44000,44002,{bold:true});
 assert.equal(plain(last)[0].end,44004);
 console.log('bounded shared text, 40 operations, elapsed-ms='+Math.round(performance.now()-t)+' (no SLA)');
});
