'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const read=f=>fs.readFileSync(require.resolve('./parts/scripts/'+f),'utf8');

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
function auditNumberStorage(boot,editor,assert){
 assert.match(boot,/Object\.hasOwn\(source,'pageNumberDefinition'\)\)portfolio\.pageNumberDefinition=v13Copy\(source\.pageNumberDefinition\)/);
 assert.match(boot,/pfo\.pageNumberDefinition=v363ValidatePageNumberDefinition\(pfo\.pageNumberDefinition\)/);
 assert.match(boot,/function removePage\(id,confirmed=false\)\{return window\.V13\.deletePortfolioPage\?\.\(id,confirmed\)/);
 const start=boot.indexOf('function v363DerivedNumberToken('),end=boot.indexOf('function v20SceneToken(',start);
 const derived=new Function(boot.slice(start,end)+'\nreturn v363DerivedNumberToken;')();
 assert.equal(derived(JSON.stringify(['portfolioNumber','portfolio-a','shared-page-number-number'])),true);
 assert.equal(derived(JSON.stringify(['page','a','number'])),false);
 assert.equal(derived('invalid'),false);
 assert.match(editor,/p\.pageNumberDefinition=next;[\s\S]*?v329PersistChange\(owner,\(\)=>\{if\(had\)p\.pageNumberDefinition=old;else delete p\.pageNumberDefinition;\}\)/);
 assert.match(editor,/localObjectOrder\(c,doc\)\.concat\(token\)/);
 assert.match(editor,/undoNumber\(\);v13SyncPages\(\)/);
}
test('PB-AUD-02 master deletion, rejected transaction, last page and reload preserve the portfolio number',()=>auditDeleteNumber(read('nsp-graphics-core-scene.js'),read('editor-engine.js'),assert));
test('PB-AUD-02 independent number survives reorder, legacy duplicate, per-page visibility and explicit removal',()=>auditNumberDefinition(read('nsp-graphics-core-scene.js'),assert));
test('PB-AUD-02 storage, portable export and page order exclude derived tokens',()=>auditNumberStorage(read('app-bootstrap.js'),read('editor-engine.js'),assert));
