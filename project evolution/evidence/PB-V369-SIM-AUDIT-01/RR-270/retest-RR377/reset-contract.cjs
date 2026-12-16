const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=fs.readFileSync('repo/server/Editor/parts/scripts/editor-engine.js','utf8');
const guard=js.slice(js.indexOf('function finishInlineForDurableAction()'),js.indexOf('function finishInline(accept'));
const lines=js.split('\n').filter(x=>x.trimStart().startsWith('V.clearEditorHistory=function')||x.trimStart().startsWith('V.editor=Object.assign'));
const rows=[];
for(const state of ['composing','draft']) for(const method of ['resetSelection','resetAll','clearEditorHistory']){
 const E={inline:{composing:state==='composing'},epoch:0,histories:new Map()};
 for(const k of ['selected','multi','anchors','activeLayers','selectedLayers']) E[k]=new Map();
 const V={inlineTextState:state};let releases=0;
 const ctx={E,V,geRelease(){releases++},v107RefreshStorageStatus(){},catalogChanged(){return false},finishInline(){assert.equal(E.inline,null)},catalogDraft:null,v275Session:null,v231Clipboard:null,v231PasteSerial:0};
 vm.createContext(ctx);vm.runInContext(lines.join('\n')+'\n'+guard,ctx);
 (method==='clearEditorHistory'?V:V.editor)[method]();
 assert.equal(E.inline,null);assert.equal(releases,1);
 rows.push({before:state,method,currentEditor:E.inline,afterStorageState:V.inlineTextState,hasDrafts:V.editor.hasDrafts(),emptyEditorDurableGuard:ctx.finishInlineForDurableAction()});
}
console.log(JSON.stringify(rows,null,2));
if(rows.some(x=>x.afterStorageState||x.hasDrafts))process.exitCode=1;
