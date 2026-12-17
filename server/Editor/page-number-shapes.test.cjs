'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const {readEditorPart}=require('./assemble-editor.cjs');
const root=require('node:path').resolve(__dirname,'../..');
const read=f=>readEditorPart(root,'parts/scripts/'+f);

test('legacy number choices remain first and new silhouettes share the same validation and picker contract',()=>{
 const boot=read('app-bootstrap.js'),editor=read('editor-engine.js'),render=read('page-renderer.js');
 const parsed=vm.runInNewContext(boot.slice(boot.indexOf('const v20PageNumberShapes='),boot.indexOf('function v20VisualFields('))+
 '\nJSON.stringify({ keys:Object.keys(v20PageNumberShapes), filled:Object.keys(v20PageNumberShapes).filter(v20PageNumberFillShape) })');
 const {keys,filled}=JSON.parse(parsed);
 assert.deepEqual(keys,['plain','circle','rounded','corner','capsule','outline','underline','resume-tab']);
 assert.deepEqual(filled,['circle','rounded','corner','capsule','resume-tab']);
 assert.match(boot,/pageNumberShape:Object\.keys\(v20PageNumberShapes\)/);
 assert.match(editor,/pageNumberShape:Object\.keys\(v20PageNumberShapes\)/);
 assert.match(editor,/numberPick\('Shape','pageNumberShape',Object\.entries\(v20PageNumberShapes\)/);
 assert.match(render,/\['circle','rounded','corner'\]\.includes\(o\.pageNumberShape\)/);
});
test('new page-number art stays separate from a real escaped text descendant',()=>{
 const src=read('page-renderer.js');
 const section=src.slice(src.indexOf("if(type==='pageNumber'&&['capsule'"),src.indexOf("else if(type==='pageNumber'&&['circle'")).trimEnd();
 const compile=new Function('o','value','type','safeColor','html',`let styles='',content='';${section} return {styles,content};`);
 const draw=(shape,pageNumberPosition,value='۱۲۳')=>compile({pageNumberShape:shape,pageNumberPosition},value,'pageNumber',(_,d)=>d,v=>v.replace('<','&lt;'));
 for(const shape of ['capsule','outline','underline','resume-tab']){
  const {styles,content}=draw(shape,'bottom-right');
  assert.match(styles,/justify-content:center/);
  assert.match(content,new RegExp('data-nsp-page-number-art="'+shape+'"'));
  assert.match(content,/<\/svg><div class="v13-object-text"[^>]+>۱۲۳<\/div>/);
 }
 const left=draw('resume-tab','top-left').content;
 assert.match(left,/translate\(100 0\) scale\(-1 1\) translate\(0 40\) scale\(1 -1\)/);
 assert.match(left,/padding-right:22%/);
 assert.doesNotMatch(draw('resume-tab','bottom-right').content,/translate\(/);
 assert.match(draw('resume-tab','bottom-right','<123').content,/&lt;123/);
});


// PB-AUD-02: use the real Scene, structural mutation and validation source.
// The DOM/SQL/browser integration gate remains separate.
function auditScene(source){
 const window={V13:{graphicsCore:{}}};new Function('window',source)(window);return window.V13.graphicsCore.scene;
}
function auditPortfolio(){
 const number={id:'number',type:'pageNumber',name:'Number',text:'',x:500,y:790,w:60,h:30,fontSize:18,color:'#152638',pageNumberDigits:'fa',pageNumberShape:'resume-tab',pageNumberPosition:'bottom-right',pageNumberMargin:12,showOnFirstPage:false,visible:true,locked:false};
 const first={id:'a',visualObjects:[number],pageNumberVisibility:'hidden'},second={id:'b',visualObjects:[{...number,id:'stale',pageNumberDigits:'en',pageNumberShape:'circle'}],pageNumberVisibility:'shown'},third={id:'c',visualObjects:[]};
 const p={id:'portfolio-a',pages:[first,second,third]};
 const resolve=pg=>({width:pg.id==='b'?842:595,height:pg.id==='b'?595:842,objects:pg.visualObjects.map(o=>({...o,origin:'page',ownerId:pg.id,layerId:'default',layerOrigin:'page',layerOwnerId:pg.id,layerVisible:true,renderVisible:true}))});
 return {p,number,first,second,third,resolve};
}
async function auditDeleteNumber(sceneSource,editorSource,assert){
 const scene=auditScene(sceneSource),{p,first,second,third,resolve}=auditPortfolio();
 const state={activePortfolioId:p.id,pages:p.pages,portfolios:[p]},V={graphicsCore:{scene},resolvePage:resolve,textFlow:{}};
 let selected='a',reject=false,seen=false;
 const a=editorSource.indexOf('  function v363NumberBeforePageChange('),b=editorSource.indexOf('  let v235PendingPageClick=',a);
 const start=editorSource.indexOf('  V.deletePortfolioPage=async function('),end=editorSource.indexOf('  async function v235SelectThumbnailPage(',start);
 assert.ok(start>=0&&end>start);
 const helpers=a>=0&&b>a?editorSource.slice(a,b):'';
 new Function('V','state','selected','finishInline','v329CanMutate','confirm','alert','v13SyncPages','v329PersistChange','v329AfterCommit','v13ResetEditorContext','render','v363ValidatePageNumberDefinition',
  helpers+editorSource.slice(start,end))(
   V,state,selected,()=>{},()=>true,()=>true,()=>{},()=>{p.pages=state.pages;},
   async(owner,rollback)=>{seen=true;if(reject){rollback();return false;}return true;},async(owner,cb)=>{cb();return true;},()=>{},()=>{},x=>x);
 reject=true;await V.deletePortfolioPage(first.id,true);
 assert.equal(seen,true);assert.equal(p.pages[0],first);assert.equal(Object.hasOwn(p,'pageNumberDefinition'),false);
 reject=false;await V.deletePortfolioPage(first.id,true);
 assert.equal(p.pages.length,2);
 const display=scene.sharedPageNumber(second,resolve(second),p,resolve).objects.find(o=>o.type==='pageNumber');
 assert.equal(display.pageNumberDigits,'fa');assert.equal(display.pageNumberShape,'resume-tab');assert.equal(display.ownerId,p.id);
 assert.equal(display.pageNumberVisibility,'shown');assert.equal(scene.shouldPaint(display,{pageIndex:1}),true);
 assert.equal(display.x,770);assert.equal(display.y,553);
 assert.equal(p.pageNumberDefinition.id,'number');assert.equal(Object.hasOwn(p.pageNumberDefinition,'ownerId'),false);
 assert.equal(p.pageNumberDefinition.pageNumberVisibility,undefined);
 await V.deletePortfolioPage(second.id,true);await V.deletePortfolioPage(third.id,true);
 assert.equal(p.pages.length,0);assert.equal(p.pageNumberDefinition.pageNumberShape,'resume-tab');
 const restored=JSON.parse(JSON.stringify(p)),fresh={id:'fresh',visualObjects:[]};restored.pages.push(fresh);
 const shown=scene.sharedPageNumber(fresh,resolve(fresh),restored,resolve).objects.find(o=>o.type==='pageNumber');
 assert.equal(shown.ownerId,p.id);assert.equal(scene.shouldPaint(shown,{pageIndex:2}),true);assert.equal(scene.shouldPaint(shown,{pageIndex:1}),false);
}
function auditNumberDefinition(sceneSource,assert){
 const scene=auditScene(sceneSource),{p,first,second,third,resolve}=auditPortfolio();
 const raw=JSON.stringify(p);
 p.pageNumberDefinition=scene.capturePortfolioNumber(p,resolve);
 assert.equal(p.pageNumberDefinition.pageNumberDigits,'fa');assert.equal(p.pageNumberDefinition.pageNumberShape,'resume-tab');
 assert.equal(JSON.stringify({...p,pageNumberDefinition:undefined}),raw);
 assert.equal(scene.capturePortfolioNumber(p,resolve),undefined);
 p.pages=[second,third,first];const shown=scene.sharedPageNumber(second,resolve(second),p,resolve);
 assert.equal(shown.objects.filter(o=>o.type==='pageNumber').length,1);assert.equal(shown.objects.at(-1).pageNumberDigits,'fa');
 first.pageNumberVisibility='hidden';assert.equal(scene.shouldPaint(scene.sharedPageNumber(first,resolve(first),p,resolve).objects.at(-1),{pageIndex:3}),false);
 p.pageNumberDefinition.visible=false;assert.equal(scene.shouldPaint(scene.sharedPageNumber(second,resolve(second),p,resolve).objects.at(-1),{pageIndex:2}),false);
 p.pageNumberDefinition=null;assert.equal(scene.sharedPageNumber(second,resolve(second),p,resolve).objects.some(o=>o.type==='pageNumber'),false);
 const other={id:'other',pages:[second]};assert.equal(scene.sharedPageNumber(second,resolve(second),other,resolve).objects.at(-1).pageNumberDigits,'en');
 const frozen={...first,visualObjects:[]};assert.equal(scene.sharedPageNumber(frozen,resolve(frozen),null,resolve).objects.length,0);
}
async function auditNumberStorage(boot,editor,assert){
 assert.match(boot,/Object\.hasOwn\(source,'pageNumberDefinition'\)\)portfolio\.pageNumberDefinition=v13Copy\(source\.pageNumberDefinition\)/);
 assert.match(boot,/pfo\.pageNumberDefinition=v363ValidatePageNumberDefinition\(pfo\.pageNumberDefinition\)/);
 assert.match(boot,/function removePage\(id,confirmed=false\)\{return window\.V13\.deletePortfolioPage\?\.\(id,confirmed\)/);
 const start=boot.indexOf('function v363DerivedNumberToken('),end=boot.indexOf('function v20SceneToken(',start);
 const derived=new Function(boot.slice(start,end)+'\nreturn v363DerivedNumberToken;')();
 assert.equal(derived(JSON.stringify(['portfolioNumber','portfolio-a','shared-page-number-number'])),true);
 assert.equal(derived(JSON.stringify(['page','a','number'])),false);
 assert.equal(derived('invalid'),false);
 const action=editor.slice(editor.indexOf('V.editor.openPageNumber=async function'));
 const writeStart=action.indexOf('      if(legacy)p.pageNumberDefinition=next;');
 const writeEnd=action.indexOf('          status.textContent=',writeStart);
 assert.ok(writeStart>=0&&writeEnd>writeStart,'Expected live model write and rollback callback');
 const segment=action.slice(writeStart,writeEnd);
 const guarded=new Function('legacy','p','owner','creating','catalog','next','remove','numberId','page','had','old','prior','previousId','v329PersistChange',
   'return (async()=>{'+segment.replace('      try{','').replace('        if(!await v329PersistChange(owner,()=>{','        await v329PersistChange(owner,()=>{').replace('        })){','        });')+'})();');
 await returnRollbackAssertions(guarded,assert);
 assert.match(editor,/localObjectOrder\(c,doc\)\.concat\(token\)/);
 assert.match(editor,/undoNumber\(\);v13SyncPages\(\)/);
}
async function returnRollbackAssertions(write,assert){
 const next={id:'new-number',name:'New Number'},old={id:'old-number',name:'Old Number'};
 for(const spec of [{legacy:true,p:{pageNumberDefinition:old},had:true,old},{legacy:true,p:{},had:false},{legacy:false,p:{},prior:[old],page:{pageNumberControlId:'old-number'}},{legacy:false,p:{},prior:undefined,page:{}}]){
  const page=spec.page||{},owner=spec.prior?{pageNumberControls:spec.prior}:{};
  const before=JSON.stringify({p:spec.p,owner,page});let calls=0;
  await write(spec.legacy,spec.p,owner,!spec.legacy,spec.prior||[],next,false,undefined,page,spec.had,spec.old,spec.prior,page.pageNumberControlId,async (actualOwner,undo)=>{
   calls++;assert.equal(actualOwner,owner);
   if(spec.legacy)assert.deepEqual(spec.p.pageNumberDefinition,next);
   else{assert.equal(owner.pageNumberControls.at(-1),next);assert.equal(page.pageNumberControlId,next.id);}
   undo();return false;
  });
  assert.equal(calls,1);assert.equal(JSON.stringify({p:spec.p,owner,page}),before);
 }
}
test('PB-AUD-02 master deletion, rejected transaction, last page and reload preserve the portfolio number',()=>auditDeleteNumber(read('nsp-graphics-core-scene.js'),read('editor-engine.js'),assert));
test('PB-AUD-02 independent number survives reorder, legacy duplicate, per-page visibility and explicit removal',()=>auditNumberDefinition(read('nsp-graphics-core-scene.js'),assert));
test('PB-AUD-02 storage, portable export and page order exclude derived tokens',()=>auditNumberStorage(read('app-bootstrap.js'),read('editor-engine.js'),assert));


// V363 INT-02/03: test actual template and multi-page transaction bodies
// against the real legacy-number capture logic with simulated receipts.
function integratedNumberHarness(sceneSource,editorSource,modelSource){
 const scene=auditScene(sceneSource),{p,first,second,third,resolve}=auditPortfolio();
 first.visualObjects[0].templateSourceId='old-template';
 const state={activeWorkspaceId:'qa',activePortfolioId:p.id,pages:p.pages,portfolios:[p]};
 const V={graphicsCore:{scene},resolvePage:resolve,pageOwner:pg=>p.pages.includes(pg)?p:null};
 const completedTemplateHistories=[];
 V.editor={beginTemplatePageHistory:(owner,portfolioId,target)=>{assert.equal(owner,state);assert.equal(portfolioId,p.id);return()=>completedTemplateHistories.push(target.id);}};
 const copy=x=>JSON.parse(JSON.stringify(x));
 let reject=false,throwTemplate=false,receipts=[],uidCounter=0;
 const persist=async(owner,undo,opts={})=>{
  receipts.push({pageScope:opts.pageScope??null,number:copy(p.pageNumberDefinition??null)});
  if(reject){undo();return false;}return true;
 };
 const notify=()=>{},sync=()=>{p.pages=state.pages;},after=async(owner,work)=>work();
 const a=editorSource.indexOf('  function v363NumberBeforePageChange('),b=editorSource.indexOf('  async function v85MovePage(',a);
 new Function('V','v363ValidatePageNumberDefinition','alert',editorSource.slice(a,b))(V,x=>x,notify);
 const t=modelSource.indexOf(' function writeTemplateToPage('),u=modelSource.indexOf(' async function applyTemplate(',t);
 const hist={past:[],future:[]};
 const g=editorSource.indexOf('  const gePageStamp='),h=editorSource.indexOf('  function v91GoToHistoryStep(',g);
 const tx=new Function('V','state','geOwner','v329CanMutate','v275Fingerprint','ge11FreezeHistoryValue','copy','objectSnapshot','history','v13SyncPages','v329PersistChange','v329AfterCommit','clearSelection','render','alert','v363TryNumberBeforePageChange',
  editorSource.slice(g,h)+'\nreturn {gePageTxn,geApplyPageTxn};')(
  V,state,()=>p,()=>true,JSON.stringify,x=>x,copy,()=>({}),()=>hist,sync,persist,after,notify,notify,notify,V.preparePortfolioNumberMutation);
 const tpl=new Function('V','state','copy','instantiate','v329CanMutate','v329PersistChange','alert',
  modelSource.slice(t,u)+'\nreturn typeof persistTemplateToPage==="function"?persistTemplateToPage:null;')(
  V,state,copy,()=>{if(throwTemplate)throw Error('template failure');return {objects:[{id:'new-shape',type:'shape'}],layers:[]};},()=>true,persist,notify);
 // The real template body reads resolved layers; supply the page-local layer
 // list while preserving the original Scene fixture.
 V.resolvePage=(pg,opts)=>({...resolve(pg),layers:[]});
 return {V,state,p,first,second,third,scene,resolve,tx,tpl,hist,receipts,completedTemplateHistories,setReject:x=>reject=x,setThrow:x=>throwTemplate=x};
}
async function auditIntegratedTemplateNumber(sceneSource,editorSource,modelSource,assert){
 const h=integratedNumberHarness(sceneSource,editorSource,modelSource),{p,first,second,scene,resolve}=h;
 assert.ok(h.tpl,'Shared template persistence entry required');
 const before=JSON.stringify(p);
 h.setThrow(true);assert.equal(await h.tpl(h.state,p.id,first,{id:'fresh',objects:[],style:{}}),false);
 assert.equal(JSON.stringify(p),before);assert.equal(h.receipts.length,0);assert.equal(h.completedTemplateHistories.length,0);
 h.setThrow(false);h.setReject(true);
 assert.equal(await h.tpl(h.state,p.id,first,{id:'fresh',objects:[],style:{}}),false);
 assert.equal(JSON.stringify(p),before);assert.equal(h.receipts.at(-1).pageScope,null);assert.equal(h.completedTemplateHistories.length,0);
 h.setReject(false);
 assert.equal(await h.tpl(h.state,p.id,first,{id:'fresh',objects:[],style:{}}),true);
 assert.equal(first.visualObjects.some(o=>o.type==='pageNumber'),false);assert.deepEqual(h.completedTemplateHistories,[first.id]);
 assert.equal(p.pageNumberDefinition.pageNumberDigits,'fa');
 assert.equal(scene.sharedPageNumber(second,resolve(second),p,resolve).objects.at(-1).pageNumberShape,'resume-tab');
 assert.equal(h.receipts.at(-1).pageScope,null);
 // Already-promoted numbers must not be changed, and ordinary template
 // changes remain scoped page saves.
 const saved=JSON.stringify(p.pageNumberDefinition);
 assert.equal(await h.tpl(h.state,p.id,second,{id:'second-template',objects:[],style:{}}),true);
 assert.equal(JSON.stringify(p.pageNumberDefinition),saved);
 assert.equal(h.receipts.at(-1).pageScope[1],p.id);
 p.pageNumberDefinition=null;
 assert.equal(await h.tpl(h.state,p.id,second,{id:'third-template',objects:[],style:{}}),true);
 assert.equal(p.pageNumberDefinition,null);
}
async function auditIntegratedStructuralNumber(sceneSource,editorSource,modelSource,assert){
 const h=integratedNumberHarness(sceneSource,editorSource,modelSource),{p,state,first,second,third,tx,scene,resolve}=h;
 const c={type:'page',id:second.id,portfolioId:p.id},before=p.pages,next=[second,third],raw=JSON.stringify(p);
 h.setReject(true);assert.equal(await tx.gePageTxn(c,before,next,'test'),false);
 assert.equal(JSON.stringify(p),raw);assert.equal(h.hist.past.length,0);assert.equal(state.pages,before);
 h.setReject(false);assert.equal(await tx.gePageTxn(c,before,next,'test'),true);
 assert.equal(p.pageNumberDefinition?.pageNumberDigits,'fa');
 assert.equal(scene.sharedPageNumber(second,resolve(second),p,resolve).objects.at(-1).pageNumberShape,'resume-tab');
 assert.equal(h.hist.past.length,1);
 const entry=h.hist.past[0];
 assert.equal(await tx.geApplyPageTxn(c,h.hist,entry,false),true);
 assert.equal(p.pages[0].id,first.id);assert.equal(p.pageNumberDefinition.pageNumberDigits,'fa');
 assert.equal(await tx.geApplyPageTxn(c,h.hist,entry,true),true);
 assert.equal(p.pages.length,2);assert.equal(p.pageNumberDefinition.pageNumberDigits,'fa');
 // Old in-memory history without an independent number can also remove
 // the master. The first Undo/Redo must protect that legacy definition.
 const old=integratedNumberHarness(sceneSource,editorSource,modelSource);
 const e={gePageTransition:{from:{order:['b','c'],items:[['a',null]]},to:{order:['a','b','c'],items:[['a',old.first]]}}};
 old.hist.past.push(e);
 assert.equal(await old.tx.geApplyPageTxn(c,old.hist,e,false),true);
 assert.equal(old.p.pageNumberDefinition.pageNumberDigits,'fa');assert.equal(old.p.pages.length,2);
}
test('INT-02 template replacement preserves legacy number and uses a full receipt only on promotion',()=>auditIntegratedTemplateNumber(read('nsp-graphics-core-scene.js'),read('editor-engine.js'),read('v137-page-first-model.js'),assert));
test('INT-03 structural page transaction and old-history undo preserve independent number and roll back failed promotion',()=>auditIntegratedStructuralNumber(read('nsp-graphics-core-scene.js'),read('editor-engine.js'),read('v137-page-first-model.js'),assert));
