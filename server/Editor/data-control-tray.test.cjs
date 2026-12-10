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

function setup(){
 const calls=[],selected=[],row={buttons:[],append(button){this.buttons.push(button);}};
 const p={id:'portfolio-1'},u={control:null};
 const live={getAttribute:k=>k==='data-nsp-control'?'control-1':null};
 const editor={querySelectorAll:()=>[live]};
 const sandbox={
  p,u,row,
  collections:()=>[{id:'control-1',type:'systems',name:'System Logos'}],
  trayButton:(name,kind,onclick,attrs)=>({name,kind,onclick,attrs}),
  selectDataTarget:(_,target)=>selected.push(target.control),
  openTrayMenu:(_,owner,anchor,control)=>calls.push({owner,anchor,control}),
  document:{querySelector:()=>editor}
 };
 vm.runInNewContext(bindings,sandbox);
 assert.equal(row.buttons.length,1);
 return {button:row.buttons[0],selected,calls,live,p};
}
test('left click selects the data control without opening an actions menu',()=>{
 const x=setup();
 x.button.onclick();
 assert.deepEqual(x.selected,['control-1']);
 assert.equal(x.calls.length,0);
});
test('right click suppresses native menu and opens actions on rerendered button',()=>{
 const x=setup();
 let prevented=0,stopped=0;
 x.button.oncontextmenu({
  preventDefault(){prevented++;},
  stopPropagation(){stopped++;}
 });
 assert.equal(prevented,1);
 assert.equal(stopped,1);
 assert.deepEqual(x.selected,['control-1']);
 assert.equal(x.calls.length,1);
 assert.equal(x.calls[0].owner,x.p);
 assert.equal(x.calls[0].anchor,x.live);
 assert.equal(x.calls[0].control.id,'control-1');
});
test('the custom menu contains actions, not a redundant Properties item',()=>{
 const open=script.slice(script.indexOf('function openTrayMenu('),script.indexOf('function patch(){'));
 assert.match(open,/action\('Delete','delete'/);
 assert.match(open,/action\('Refresh','refresh'/);
 assert.match(open,/action\('Set Data Source','source'/);
 assert.doesNotMatch(open,/text:'تبدیل به…'/); // Convert To was removed before V354.
 assert.doesNotMatch(open,/action\('ویژگی‌ها'/);
 assert.match(open,/trayMenuCleanup=\(\)=>\{menu.remove\(\);document.removeEventListener/);
 assert.match(script,/closeTrayMenu\(\);\s*editor.querySelector\('\[data-nsp-tray\]'\)/);
});

test('ordinary selection, insertion and pointer gestures never force the Properties dock open',()=>{
 const engine=fs.readFileSync(path.join(__dirname,'parts/scripts/editor-engine.js'),'utf8');
 function between(start,end){
  const a=engine.indexOf(start),b=engine.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'missing source range: '+start);
  return engine.slice(a,b);
 }
 const sections=[
  between('function add(c,type,extra,drop){','const toolboxDragType='),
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


test('Properties cannot open by hover and the Page Number action is explicit',()=>{
 const dock=fs.readFileSync(path.join(__dirname,'parts/scripts/v16-docking-controller.js'),'utf8');
 assert.match(dock,/id==='properties'\|\|prefs\.pinned\[id\]/);
 assert.match(script,/trayButton\('Page Number'/);
 const engine=fs.readFileSync(path.join(__dirname,'parts/scripts/editor-engine.js'),'utf8');
 assert.match(engine,/if\(existing\)\{if\(ownObject\(c,existing\)\)/);
 assert.match(engine,/V\.editor\.openPageNumber=async function/);
});
