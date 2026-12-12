'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {readEditorPart}=require('./assemble-editor.cjs');
const root=path.resolve(__dirname,'../..');
const read=f=>readEditorPart(root,'parts/scripts/'+f);
const engine=read('editor-engine.js'),model=read('v137-page-first-model.js'),print=read('v82-print-preflight.js'),renderer=read('page-renderer.js');
function section(source,a,b){const start=source.indexOf(a),end=source.indexOf(b,start+a.length);assert.ok(start>=0&&end>start,'missing boundary '+a);return source.slice(start,end);}
function guideFixture(){
 const handlers={},guide={id:'g',axis:'x',mm:20},pg={id:'p'},state={activeWorkspaceId:'w',activePortfolioId:'pf'},E={current:{type:'page',id:'p'},epoch:1},V={};
 let rect={left:0,top:0,width:200,height:300},record=pg,captured=false,renders=0,failCapture=false;
 const calls=[],control={isConnected:true,dataset:{v83Guide:'g'},style:{},setPointerCapture(){if(failCapture)throw Error('capture');captured=true;},hasPointerCapture:()=>captured,releasePointerCapture(){captured=false;}};
 const surface={isConnected:true,getBoundingClientRect:()=>rect,closest:s=>s==='[data-v13-canvas-host]'?{}:{querySelectorAll:()=>[control]}};
 control.closest=s=>s==='[data-v83-guide]'?control:surface;
 const document={addEventListener:(name,fn)=>{(handlers[name]??=[]).push(fn);}};
 const run=new Function('document','E','V','state','key','record','locked','v83Guides','v83GuideBounds','v83MutateGuide','render',
 section(engine,'  let v83DraggingGuide=null;',"  document.addEventListener('click',event=>{")+'\nreturn ()=>v83DraggingGuide;')(
 document,E,V,state,c=>c.id,()=>record,()=>!!record.locked,()=>[guide],()=>({w:200,h:300,mmX:100,mmY:150}),
 (_c,_action,id,mm)=>{calls.push([id,mm]);guide.mm=mm;return true;},()=>renders++);
 const fire=(type,x=43,extras={})=>{const event={type,target:control,pointerId:1,button:0,isPrimary:true,clientX:x,clientY:100,
 preventDefault(){},stopPropagation(){},stopImmediatePropagation(){},...extras};for(const fn of handlers[type]||[])fn(event);};
 return {fire,run,calls,guide,E,V,state,control,surface,renders:()=>renders,captured:()=>captured,
 replace:()=>{record={id:'p'};},resize:()=>{rect={...rect,width:400};},failCapture:()=>{failCapture=true;}};
}
test('guide drag commits only the active page and preserves grab offset',()=>{
 const f=guideFixture();f.fire('pointerdown');assert.ok(f.run());f.fire('pointerup');assert.equal(f.calls.length,0);
 f.fire('pointerdown');f.fire('pointermove',63);assert.equal(f.guide.mm,20);assert.equal(f.control.style.left,'60px');
 f.fire('pointerup',63);assert.deepEqual(f.calls,[['g',30]]);assert.equal(f.run(),null);assert.equal(f.captured(),false);
});
test('guide cancel, lost capture, Escape, stale page, scale or lock never save',()=>{
 for(const mode of ['pointercancel','lostpointercapture','Escape','epoch','replacement','resize','busy','captureFailure']){
  const f=guideFixture();if(mode==='captureFailure')f.failCapture();
  f.fire('pointerdown');if(mode!=='captureFailure')f.fire('pointermove',63);
  if(mode==='Escape')f.fire('keydown',63,{key:'Escape'});
  else if(['pointercancel','lostpointercapture'].includes(mode))f.fire(mode,63);
  else{if(mode==='epoch')f.E.epoch++;if(mode==='replacement')f.replace();if(mode==='resize')f.resize();if(mode==='busy')f.V.printCheckPending=true;f.fire('pointerup',63);}
  assert.deepEqual(f.calls,[],mode);assert.equal(f.run(),null,mode);assert.equal(f.captured(),false,mode);
 }
});
function reorderFixture(){
 const a={id:'a',visualObjects:[]},b={id:'b',visualObjects:[]},p={id:'pf',pages:[a,b]};
 const state={activePortfolioId:'pf',pages:p.pages,portfolios:[p]},V={},h={past:[],future:[]};
 const copy=x=>JSON.parse(JSON.stringify(x));let reject=false,receipts=0;
 const logic=new Function('V','state','geOwner','v329CanMutate','v275Fingerprint','ge11FreezeHistoryValue','copy','objectSnapshot','history','v13SyncPages','v329PersistChange','v329AfterCommit','clearSelection','render','alert','v363TryNumberBeforePageChange',
 section(engine,'  const gePageStamp=','  function v91GoToHistoryStep(')+'\nreturn {gePageTxn,geApplyPageTxn};')(
 V,state,()=>p,()=>true,JSON.stringify,x=>x,copy,()=>({}),()=>h,()=>{p.pages=state.pages;},
 async(_owner,undo)=>{receipts++;if(reject){undo();return false;}return true;},async(_owner,work)=>work(),()=>{},()=>{},()=>{},
 ()=>{const had=Object.hasOwn(p,'pageNumberDefinition');if(!had)p.pageNumberDefinition={id:'number'};return ()=>{if(!had)delete p.pageNumberDefinition;};});
 return {a,b,p,state,h,logic,c:{type:'page',id:'a',portfolioId:'pf'},receipts:()=>receipts,reject:v=>{reject=v;}};
}
test('pure page reorder obtains full receipt, undo/redo preserves unrelated edits and numbering',async()=>{
 const f=reorderFixture(),{a,b,p,state,h,logic,c}=f,old=p.pages;
 f.reject(true);assert.equal(await logic.gePageTxn(c,old,[b,a],'reorder'),false);
 assert.equal(state.pages,old);assert.equal(h.past.length,0);assert.equal(p.pageNumberDefinition,undefined);
 f.reject(false);assert.equal(await logic.gePageTxn(c,old,[b,a],'reorder'),true);
 assert.deepEqual(p.pages.map(x=>x.id),['b','a']);assert.equal(f.receipts(),2);assert.equal(h.past.length,1);
 const entry=h.past[0];assert.deepEqual(entry.gePageTransition.from.items,[]);assert.deepEqual(entry.gePageTransition.to.items,[]);
 b.title='unrelated later edit';
 assert.equal(await logic.geApplyPageTxn(c,h,entry,false),true);assert.deepEqual(p.pages.map(x=>x.id),['a','b']);
 assert.equal(p.pages[1].title,'unrelated later edit');assert.equal(p.pageNumberDefinition.id,'number');
 assert.equal(await logic.geApplyPageTxn(c,h,entry,true),true);assert.deepEqual(p.pages.map(x=>x.id),['b','a']);
 const count=f.receipts();assert.equal(await logic.gePageTxn(c,p.pages,p.pages.slice(),'no-op'),true);assert.equal(f.receipts(),count);
});
test('template drag is bound to the exact workspace and catalog record',()=>{
 const a={id:'a',categoryId:'g'},b={id:'b',categoryId:'h'},groups=[{id:'g'},{id:'h'}],state={activeWorkspaceId:'w',templates:[a,b],templateCategories:groups};
 const V={},logic=new Function('V','state','tab','groups','templates','group','groupWithin',
 section(model,' function v210Current(',' function v210SetHover(')+'\nreturn {v210Current,v210Candidate,setState:x=>state=x};')(
 V,state,'v137library',()=>state.templateCategories,()=>state.templates,id=>groups.find(g=>g.id===id),()=>false);
 const drag={kind:'template',id:'a',owner:state,workspace:'w',groups,templates:state.templates,record:a};
 const target={isConnected:true,closest:()=>true,dataset:{v210DropKind:'group',v210DropId:'h'}};
 assert.equal(logic.v210Candidate(drag,target),true);target.isConnected=false;assert.equal(logic.v210Candidate(drag,target),false);target.isConnected=true;
 state.templates[0]={...a};assert.equal(logic.v210Candidate(drag,target),false);
 state.templates[0]=a;V.persistencePending=true;assert.equal(logic.v210Current(drag),false);
 V.persistencePending=false;logic.setState({...state});assert.equal(logic.v210Current(drag),false);
});
test('print context rejects unsaved in-place page change, replaced draft and mismatched DOM order',()=>{
 const pages=[{id:'a',title:'A'},{id:'b',title:'B'}],p={id:'pf',pages},state={activeWorkspaceId:'w',activePortfolioId:'pf',portfolios:[p]};
 let draft={id:'draft'},option='default';const V={workspaceRevision:7,editor:{printRecord:()=>draft}};
 const logic=new Function('state','V','optionToken',section(print,' const findPrintPortfolio=',' const renderScopedPrintPage=')+'\nreturn {printContext,contextCurrent,assertPrintPages};')(state,V,()=>option);
 const ctx=logic.printContext();assert.equal(logic.contextCurrent(ctx),true);pages[0].title='changed';
 assert.equal(logic.contextCurrent(ctx),false);pages[0].title='A';assert.equal(logic.contextCurrent(ctx),true);
 option='other';assert.equal(logic.contextCurrent(ctx),false);option='default';
 const d=logic.printContext(null);assert.equal(logic.contextCurrent(d),true);draft={...draft};assert.equal(logic.contextCurrent(d),false);
 const article=id=>({dataset:{v13PageId:id},querySelector:()=>({})}),dom=ids=>({querySelectorAll:()=>ids.map(article)});
 assert.equal(logic.assertPrintPages(dom(['a','b']),pages).length,2);
 for(const ids of [['b','a'],['a'],['a','b','c'],['a','a']])assert.throws(()=>logic.assertPrintPages(dom(ids),pages));
 assert.throws(()=>logic.assertPrintPages(dom(['a','a']),[pages[0],pages[0]]));
});
test('print readiness discovers images inserted by map hydration and refuses invalid or pending content',async()=>{
 let pending=true,hydrated=false,missing=false,decodes=0,fontAfter=false,broken=false;
 const image={complete:true,naturalWidth:10,decode:async()=>{decodes++;if(broken)throw Error('bad image');}};
 const root={isConnected:true,querySelector:s=>s==='[data-nsp-map-pending]'&&pending?{}:s==='[data-print-missing-image]'&&missing?{}:null,
 querySelectorAll:s=>s==='img'&&hydrated?[image]:[]};
 const doc={fonts:{get ready(){fontAfter=hydrated;return Promise.resolve();}}};
 const win={NspResumeMap:{hydrate:async()=>{hydrated=true;pending=false;}}};
 const wait=new Function('window','document','AbortController','setTimeout','clearTimeout',
 section(print,' async function waitForPrintAssets(',' V.waitForPrintAssets=waitForPrintAssets;')+'\nreturn waitForPrintAssets;')(win,doc,AbortController,setTimeout,clearTimeout);
 await wait(root,100);assert.equal(decodes,1);assert.equal(fontAfter,true);
 broken=true;await assert.rejects(()=>wait(root,100));broken=false;
 missing=true;await assert.rejects(()=>wait(root,100));missing=false;
 pending=true;win.NspResumeMap.hydrate=async()=>{};await assert.rejects(()=>wait(root,100));
 pending=false;root.isConnected=false;await assert.rejects(()=>wait(root,100));
});
test('font probe distinguishes exact bounded text and checks every SVG text run',async()=>{
 const fontStyle={fontFamily:'Persian',fontStyle:'normal',fontWeight:'400'},seen=[];
 const node=textContent=>({textContent,style:fontStyle}),glyphs=[node('پ'),node('ژ')],rich=node('ک');
 const inner={textContent:'پژ',querySelectorAll:s=>s==='svg text'?glyphs:[]};
 const inner2={textContent:'ک',style:fontStyle,querySelectorAll:s=>s==='svg text'?[]:[rich]};
 const el=x=>({querySelector:()=>x});
 const root={isConnected:true,querySelectorAll:()=>[el(inner),el(inner2)]};
 const source=section(renderer,'  function fontSample(','  function withFontDeadline(')+section(renderer,'  async function documentFontIssues(','  V.textTypography=');
 const issues=new Function('getComputedStyle','checkTypography','primaryFont',source+'\nreturn documentFontIssues;')(
 n=>n.style,async(_node,text)=>{seen.push(text);return {status:'unverified'};},x=>x);
 const result=await issues(root);assert.deepEqual(seen,['پ','ژ','ک']);assert.equal(result.length,3);
});
test('thumbnail scope and checked native print rules remain explicit',()=>{
 const thumbs=read('v134-thumbnail-virtualization.js'),nav=read('v222-navigation-print.js'),preview=read('v225-project-runtime-review.js');
 const css=fs.readFileSync(path.join(__dirname,'parts/styles/nsp-print-physical-pages.css'),'utf8');
 assert.match(thumbs,/observer!==watching\|\|stack!==observedStack/);
 assert.match(thumbs,/editTimer!==timer/);assert.match(thumbs,/includes\(expectedPage\)/);
 assert.match(nav,/V\.printPending\|\|V\.printCheckPending/);
 assert.match(preview,/inertBackground\.set\(el,el\.inert\)/);
 assert.match(css,/body\.v37-print-active>:not\(#v37-print-snapshot\)/);
 assert.match(css,/body:not\(\.v37-print-active\)>#nsp-unchecked-print-notice/);
});
