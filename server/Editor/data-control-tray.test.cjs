'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=require('./assemble-editor.cjs').assembleEditor();
const script=html.match(/<script id="nsp-tray">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script,'nonvisual controls script must exist');
const start=script.indexOf(' for(const c of collections(p)){',script.indexOf('function patch(){'));
const end=script.indexOf('\n N.mountTray?.(p,row,u);',start);
assert.ok(start>=0&&end>start,'control button bindings must be in tray patch');
const bindings=script.slice(start,end);
// Include the production name-provenance predicate in the isolated binding VM.
const nameLabels=script.match(/\blabels=(\{[^\n]*?\});/);
const systemNameRule=script.match(/^const systemControlName=[^\n]+;$/m);
assert.ok(nameLabels&&systemNameRule,'production data-control name predicate must exist');
const nameSource='const labels='+nameLabels[1]+';\n'+systemNameRule[0];

function setup(systemName=false,name="System Logos"){
 const calls=[],selected=[],row={buttons:[],append(button){this.buttons.push(button);}};
 const p={id:'portfolio-1'},u={control:null};
 const live={getAttribute:k=>k==='data-nsp-control'?'control-1':null};
 const editor={querySelectorAll:()=>[live]};
 const sandbox={
  p,u,row,editor,
  collections:()=>[{id:'control-1',type:'systems',name,systemName}],
  trayButton:(name,kind,onclick,attrs)=>({name,kind,onclick,attrs}),
  selectDataTarget:(_,target)=>selected.push(target.control),
  openTrayMenu:(_,owner,anchor,control)=>calls.push({owner,anchor,control}),
  document:{querySelector:()=>editor}
 };
 vm.runInNewContext(nameSource+"\n"+bindings,sandbox);
 assert.equal(row.buttons.length,1);
 return {button:row.buttons[0],selected,calls,live,p};
}
test('left click selects the data control without opening an actions menu',()=>{
 const x=setup();
 x.button.onclick();
 assert.deepEqual(x.selected,['control-1']);
 assert.equal(x.calls.length,0);
});
test('right click suppresses native menu and opens scoped actions without changing selection',()=>{
 const x=setup();
 let prevented=0,stopped=0;
 x.button.oncontextmenu({
  preventDefault(){prevented++;},
  stopPropagation(){stopped++;}
 });
 assert.equal(prevented,1);
 assert.equal(stopped,1);
 assert.deepEqual(x.selected,[]);
 assert.equal(x.calls.length,1);
 assert.equal(x.calls[0].owner,x.p);
 assert.equal(x.calls[0].anchor,x.button);
 assert.equal(x.calls[0].control.id,'control-1');
});
test('only proven system data-control names get a localization marker',()=>{
 assert.equal(Object.hasOwn(setup(true).button.attrs,'data-pb-system-control-name'),true);
 assert.equal(Object.hasOwn(setup(false).button.attrs,'data-pb-system-control-name'),false);
 assert.equal(Object.hasOwn(setup(true,'User label').button.attrs,'data-pb-system-control-name'),false);
});
test('the custom menu contains actions, not a redundant Properties item',()=>{
 const open=script.slice(script.indexOf('function openTrayMenu('),script.indexOf('function patch(){'));
 assert.match(open,/action\('Delete','delete'/);
 assert.match(open,/action\('Refresh','refresh'/);
 assert.match(open,/action\('Set Data Source','source'/);
 assert.doesNotMatch(open,/text:'تبدیل به…'/); // Convert To was removed before V354.
 assert.doesNotMatch(open,/action\('ویژگی‌ها'/);
 assert.match(open,/trayMenuCleanup=\(\)=>\{menu.remove\(\);document.removeEventListener/);
 assert.match(script,/if\(trayMenuScope&&[^\n]*activeWorkspaceId[^\n]*activePortfolioId[^\n]*\)closeTrayMenu\(\)/);
});

test('ordinary selection, insertion and pointer gestures never force the Properties dock open',()=>{
 const engine=require('./assemble-editor.cjs').readEditorPart(path.resolve(__dirname,'../..'),'parts/scripts/editor-engine.js');
 function between(start,end){
  const a=engine.indexOf(start),b=engine.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'missing source range: '+start);
  return engine.slice(a,b);
 }
 const sections=[
  between('function add(c,type,extra,drop,generatedNameKind){','const toolboxDragType='),
  between('function beginInline(c,token){',"document.addEventListener('pointerdown',event=>"),
  between('function finishMarquee(', '// G03:'),
  between('function geFinishTransform(', 'function geKeyRotate('),
  between('function pointerDown(event){','// RR-062:'),
  between('function finishObjectDrag(', "document.addEventListener('pointerdown',pointerDown)"),
  between('visualSelect=function(id){','visualChange=function'),
  between('V.editor.nspSelectDataTarget=function','V.editor.beginFontPreview=')
 ];
 for(const section of sections)assert.doesNotMatch(section,/openObjectProperties\s*\(|dock\?*\.\s*(?:open|show)/);
 assert.match(sections[0],/setSelection\(c,\[token\],token\);return commit\(c,before,true\)/);
 assert.match(sections[4],/selectTarget\(c,token,event,false\)/);
 assert.match(sections[5],/const refreshUI=\(\)=>render\(\)/);
 assert.match(sections[7],/E\.dataTarget=\{\.\.\.target,pageKey:key\(c\),epoch:E\.epoch\}/);
 assert.match(script,/action\('Set Data Source','source',\(\)=>\{selectDataTarget\(p,\{control:control\.id\}\);V\.dock\?\.show\?\.\('properties'\)/);
});


test('Visible unpinned dock panels may open by hover; portfolio Page Number action is explicit',()=>{
 const dock=fs.readFileSync(path.join(__dirname,'parts/scripts/v16-docking-controller.js'),'utf8');
 const hover=dock.slice(dock.indexOf('function scheduleHoverOpen(id)'),dock.indexOf('function showFrame'));
 assert.match(hover,/prefs\.visible\[id\]===false\|\|prefs\.pinned\[id\]/);
 assert.doesNotMatch(hover,/id==='properties'/);
 assert.match(hover,/openPanel\(id,false\)/);
 assert.match(script,/trayButton\(item\.name,'pageNumber',\(\)=>void V\.editor\.openPageNumber\(\{numberId:item\.id\}\)/);
 assert.match(script,/V\.editor\.openPageNumber\(\{legacy:true\}\)/);
 const engine=require('./assemble-editor.cjs').readEditorPart(path.resolve(__dirname,'../..'),'parts/scripts/editor-engine.js');
 assert.match(engine,/if\(existing\)\{if\(ownObject\(c,existing\)\)/);
 assert.match(engine,/V\.editor\.openPageNumber=async function/);
 const action=engine.slice(engine.indexOf('V.editor.openPageNumber=async function'),engine.indexOf("  document.addEventListener('click',event=>{",engine.indexOf('V.editor.openPageNumber=async function')));
 assert.match(action,/V\.dock\?\.show\?\.\('properties'\)/);
 assert.match(action,/const host=V\.dock\?\.propertiesBody\?\.\(\)/);
 assert.match(action,/dialog\.dataset\.numberProperties=''/);
 assert.match(action,/host\.prepend\(dialog\);host\.scrollTop=0/);
 assert.match(action,/form\.reportValidity\(\)\)void apply\(false\)/);
 assert.match(action,/cancelButton\.onclick=\(\)=>\{if\(!busy\)closeProperties\(\);\}/);
 assert.doesNotMatch(action,/visualOpenPage\(|\.showModal\(/);
});



// PB-AUD-10: execute the real dock policy in isolation. Properties is unlike
// the other rails; only an explicit request may reveal it.
test('Properties hover and implicit opens are rejected while explicit opens work',()=>{
 const dockSource=fs.readFileSync(path.join(__dirname,'parts/scripts/v16-docking-controller.js'),'utf8');
 const hover=dockSource.slice(dockSource.indexOf(' function scheduleHoverOpen('),dockSource.indexOf(' function showFrame('));
 const open=dockSource.slice(dockSource.indexOf(' function openPanel('),dockSource.indexOf(' function togglePin('));
 assert.ok(hover.includes('scheduleHoverOpen')&&open.includes('openPanel'));
 const timers=[],frames={properties:{contains:()=>false},layers:{contains:()=>false}};
 const dock={flyout:null,hoverTimer:null,frames,edges:{layers:{isConnected:true,matches:()=>true}}};
 const prefs={visible:{properties:false,layers:true},pinned:{properties:false,layers:false},side:{properties:'left',layers:'left'},activeBySide:{}};
 let synced=0;
 const policy=vm.runInNewContext(hover+open+'\n({scheduleHoverOpen,openPanel})',{
  dock,prefs,ids:['properties','layers'],clearHoverTimer(){},clearTimer(){},savePrefs(){},
  setTimeout(fn,delay){timers.push({fn,delay});return timers.length;},
  closeFlyout(){dock.flyout=null;},commitFocusBeforeHiding(){},syncDock(){synced++;},document:{activeElement:null}
 });
 policy.scheduleHoverOpen('properties');assert.equal(timers.length,0);
 policy.openPanel('properties',false);assert.equal(prefs.visible.properties,false);assert.equal(dock.flyout,null);assert.equal(synced,0);
 policy.openPanel('properties',true);assert.equal(prefs.visible.properties,true);assert.equal(dock.flyout,'properties');assert.equal(synced,1);
 policy.scheduleHoverOpen('layers');assert.equal(timers.length,1);assert.equal(timers[0].delay,220);
 timers[0].fn();assert.equal(dock.flyout,'layers');assert.equal(synced,2);
});

// Retain the positive property-edit assertions, but require a deliberate
// reveal in the historical harness and explicit/no-auto-open checks in the
// supported server-browser harness. Static anchors are NOT runtime evidence.
test('graphics acceptance no longer relies on selection opening Properties',()=>{
 const legacy=fs.readFileSync(path.join(__dirname,'../../scripts/nsp-components-qa/adapter.cjs'),'utf8');
 const drag=fs.readFileSync(path.join(__dirname,'../../scripts/nsp-components-qa/late.cjs'),'utf8');
 const server=fs.readFileSync(path.join(__dirname,'../tests/mig004-browser.cjs'),'utf8');
 const runner=fs.readFileSync(path.join(__dirname,'../../scripts/nsp-components-qa/run.cjs'),'utf8');
 assert.match(legacy,/await logo\.click\(\);[\s\S]*?dock\.visible\('properties'\)\),false[\s\S]*?dock\.show\('properties'\)[\s\S]*?getByLabel\('Variant ID'\)/);
 assert.match(drag,/await select\(h,obj\.id\);[\s\S]*?dock\.visible\('properties'\)\),false[\s\S]*?dock\.show\('properties'\)[\s\S]*?data-v13-property="name"/);
 assert.match(server,/ordinary object selection must not reveal Properties/);
 assert.match(server,/Properties must not open on hover/);
 assert.match(server,/Set Data Source explicitly reveals Properties/);
 assert.match(server,/propertyEdit:'persisted and undone'/);
 assert.match(runner,/LEGACY_STANDALONE_NOT_APPLICABLE/);
});
