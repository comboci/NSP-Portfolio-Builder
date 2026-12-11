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
