'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {assembleEditor}=require('./assemble-editor.cjs');
const root=path.resolve(__dirname,'../..');
const marker=ref=>'<!-- NSP:include '+ref+' -->';
function fixture(run){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-editor-assembly-'));
 const put=(rel,body)=>{const p=path.join(dir,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,body,'utf8');};
 const template=s=>put('server/Editor/portfolio-editor.html.in',s);
 try{run({put,template,read:()=>assembleEditor(dir)});}finally{fs.rmSync(dir,{recursive:true,force:true});}
}
test('every checked-in module is referenced exactly once; no includes survive',()=>{
 const template=fs.readFileSync(path.join(__dirname,'portfolio-editor.html.in'),'utf8');
 const refs=[...template.matchAll(/<!-- NSP:include ([^\r\n]+?) -->/g)].map(m=>m[1]);
 assert.equal(new Set(refs).size,refs.length);
 const files=fs.readdirSync(path.join(__dirname,'parts'),{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>path.relative(__dirname,path.join(f.parentPath,f.name)).split(path.sep).join('/')).sort();
 assert.deepEqual(refs.filter(x=>x.startsWith('parts/')).sort(),files);
 assert.ok(refs.includes('@iran-map')&&refs.includes('@world-map'));
 const html=assembleEditor(root);assert.equal(html,assembleEditor(root));
 assert.ok(html.startsWith('<!doctype html>'));assert.ok(html.endsWith('</body></html>\n'));
 assert.ok(!html.includes('<!-- NSP:include'));
});
test('assembly retains wrappers, order, whitespace and script-safe map data',()=>fixture(f=>{
 f.template('<style>'+marker('parts/styles/first.css')+'</style>\r\n<script>'+marker('parts/scripts/first.js')+'</script><script>'+marker('@iran-map')+'</script>');
 f.put('server/Editor/parts/styles/first.css','\r\na{}\r\n');
 f.put('server/Editor/parts/scripts/first.js','\nlet a=1;\n');
 f.put('docs/map-sources/iran-provinces.vector.json','{"label":"<"}\n');
 assert.equal(f.read(),'<style>\na{}\n</style>\n<script>\nlet a=1;\n</script><script>{"label":"\\u003c"}</script>');
}));
test('duplicate, invalid, missing or unresolved includes fail closed',()=>fixture(f=>{
 f.put('server/Editor/parts/scripts/a.js','x');
 f.template(marker('parts/scripts/a.js')+marker('parts/scripts/a.js'));assert.throws(f.read,/Duplicate/);
 f.template(marker('../secret.js'));assert.throws(f.read,/Invalid/);
 f.template(marker('parts/scripts/missing.js'));assert.throws(f.read,/ENOENT/);
 f.template('<html>');assert.throws(f.read,/Missing/);
 f.template(marker('parts/scripts/a.js')+'<!-- NSP:include bad');assert.throws(f.read,/unresolved/);
}));
