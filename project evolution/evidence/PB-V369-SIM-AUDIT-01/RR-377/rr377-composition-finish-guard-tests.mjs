import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.PB_RR377_STAGE;
const js=fs.readFileSync(path.join(root,'server/Editor/parts/scripts/editor-engine.js'),'utf8');
const {storagePresentation}=await import(pathToFileURL(path.join(root,'server/Frontend/src/storage-presentation.ts')).href);
const a=js.indexOf('function finishInlineForDurableAction()'), b=js.indexOf('function finishInline(accept',a);assert(a>=0&&b>a);
function fixture(composing,canFinish=true){
 const e={inline:{composing,status:{textContent:''}}}, calls={finish:0,refresh:0};
 const ctx=vm.createContext({E:e,V:{editor:{refreshStorageStatus(){calls.refresh++;}}},finishInline(){calls.finish++;if(canFinish)e.inline=null;}});
 vm.runInContext(js.slice(a,b)+'\nglobalThis.guard=finishInlineForDurableAction;',ctx);
 return {e,calls,guard:ctx.guard};
}
test('explicit actions neither close nor approve current native composition',()=>{
 const x=fixture(true);assert.equal(x.guard(),false);assert.equal(x.calls.finish,0);assert.match(x.e.inline.status.textContent,/ترکیب حروف/);
});
test('completed ordinary inline text can proceed only once its editor closes',()=>{
 const x=fixture(false);assert.equal(x.guard(),true);assert.equal(x.calls.finish,1);assert.equal(x.e.inline,null);
 const y=fixture(false,false);assert.equal(y.guard(),false);assert.equal(y.calls.finish,1);
});
test('Ctrl+S, Save & Back and authored navigation all check guard before durable commands',()=>{
 const c=js.indexOf('TASK-023 / V121'),s=js.indexOf('V.editor.saveAndBack=async function'),g=js.indexOf('go=async function(destination)');
 const A=js.slice(c,c+680),B=js.slice(s,s+470),C=js.slice(g,g+510);
 for(const q of [A,B,C])assert(q.includes('!finishInlineForDurableAction()'));
 assert(A.indexOf('finishInlineForDurableAction()')<A.indexOf('v117EnsurePagePersisted(context,true)'));
 assert(B.indexOf('finishInlineForDurableAction()')<B.indexOf("go('v76projects')"));
});
test('old durable revision is not green during or directly after unmet inline edit',()=>{
 const base={startupReady:true,workspaceRevision:12};
 assert.equal(storagePresentation({...base,inlineTextState:'composing'}).state,'composition');
 assert.equal(storagePresentation({...base,inlineTextState:'draft'}).state,'unconfirmed');
 assert.equal(storagePresentation({...base,inlineTextState:'draft',persistencePending:true}).state,'saving');
 assert.equal(storagePresentation(base).state,'saved');
});
