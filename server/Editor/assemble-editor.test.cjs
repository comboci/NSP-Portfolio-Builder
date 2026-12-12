'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto');
const {assembleEditor,readEditorPart,scopedFragments}=require('./assemble-editor.cjs');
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
 const fragments=Object.values(scopedFragments).flat().filter(x=>x.startsWith('parts/'));
 assert.deepEqual([...refs.filter(x=>x.startsWith('parts/')),...fragments].sort(),files);
 assert.ok(refs.includes('@iran-map')&&refs.includes('@world-map')&&refs.includes('@sha256-http')&&refs.includes('@storage-bridge'));
 for(const owner of Object.keys(scopedFragments)){
  assert.ok(refs.includes(owner));
  const body=readEditorPart(root,owner);assert.ok(!body.includes('// NSP:compose'));new Function(body);
 }
 const html=assembleEditor(root);assert.equal(html,assembleEditor(root));
 assert.ok(html.startsWith('<!doctype html>'));assert.ok(html.endsWith('</body></html>\n'));
 assert.ok(!html.includes('<!-- NSP:include'));
 for(const [kind,name] of [['iran','iran-provinces.vector.json'],['world','world-countries.vector.json']]){
  const body=html.match(new RegExp('<script id="nsp-'+kind+'-map-data" type="application/json">([^<]+)</script>'))[1];
  const bytes=fs.readFileSync(path.join(root,'docs','map-sources',name));
  assert.deepEqual(JSON.parse(body),{external:true,kind,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});
  assert.ok(body.length<200);
 }
 assert.ok(Buffer.byteLength(html,'utf8')<2*1024*1024,'initial assembly must not inline the large map datasets');
});
test('assembly retains wrappers/order/whitespace and emits an exact map byte descriptor',()=>fixture(f=>{
 f.template('<style>'+marker('parts/styles/first.css')+'</style>\r\n<script>'+marker('parts/scripts/first.js')+'</script><script>'+marker('@iran-map')+'</script>');
 f.put('server/Editor/parts/styles/first.css','\r\na{}\r\n');
 f.put('server/Editor/parts/scripts/first.js','\nlet a=1;\n');
 f.put('docs/map-sources/iran-provinces.vector.json','{"label":"<"}\n');
 const bytes=Buffer.from('{"label":"<"}\n');
 const descriptor=JSON.stringify({external:true,kind:'iran',sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});
 assert.equal(f.read(),'<style>\na{}\n</style>\n<script>\nlet a=1;\n</script><script>'+descriptor+'</script>');
 f.put('docs/map-sources/iran-provinces.vector.json','');
 assert.throws(f.read,/Empty map asset/);
}));
test('duplicate, invalid, missing or unresolved includes fail closed',()=>fixture(f=>{
 f.put('server/Editor/parts/scripts/a.js','x');
 f.template(marker('parts/scripts/a.js')+marker('parts/scripts/a.js'));assert.throws(f.read,/Duplicate/);
 f.template(marker('../secret.js'));assert.throws(f.read,/Invalid/);
 f.template(marker('parts/scripts/missing.js'));assert.throws(f.read,/ENOENT/);
 f.template('<html>');assert.throws(f.read,/Missing/);
 f.template(marker('parts/scripts/a.js')+'<!-- NSP:include bad');assert.throws(f.read,/unresolved/);
}));

test('scoped composition is exact, ordered and owner-bound',()=>fixture(f=>{
 const owner='parts/scripts/editor-engine.js',prefix='server/Editor/';
 const first='parts/fragments/editor-inspector.js',second='parts/fragments/editor-pointer.js';
 f.template(marker(owner));
 f.put(prefix+first,'const a=1;\n');f.put(prefix+second,'const b=a+1;\n');
 f.put(prefix+owner,'(function(){\n// NSP:compose '+first+'\n// NSP:compose '+second+'\n})();\n');
 assert.equal(f.read(),'(function(){\nconst a=1;\nconst b=a+1;\n})();\n');
 f.put(prefix+owner,'// NSP:compose '+second+'\n// NSP:compose '+first+'\n');assert.throws(f.read,/Invalid scoped composition/);
 f.put(prefix+owner,'// NSP:compose '+first+'\n');assert.throws(f.read,/Invalid scoped composition/);
 f.put(prefix+owner,'// NSP:compose '+first+'\n// NSP:compose '+second+'\n// NSP:compose '+second+'\n');assert.throws(f.read,/Invalid scoped composition/);
 f.template(marker(first));assert.throws(f.read,/Invalid editor include/);
 f.template(marker('parts/scripts/example.js'));f.put(prefix+'parts/scripts/example.js','// NSP:compose '+first+'\n');
 assert.throws(f.read,/Invalid scoped composition/);
 f.template(marker(owner));f.put(prefix+owner,'// NSP:compose '+first+'\n// NSP:compose '+second+'\n');
 f.put(prefix+second,'// NSP:compose ../secret.js\n');assert.throws(f.read,/Unresolved scoped composition/);
}));
test('release version binds from manifest, never from authored historical UI version',()=>fixture(f=>{
 const token='@@NSP_BROWSER_VERSION@@';
 f.template(token+':'+token+':'+token+marker('parts/scripts/a.js'));
 f.put('server/Editor/parts/scripts/a.js','x');f.put('deployment.manifest.json','{"version":"363.0.0"}');
 assert.equal(f.read(),'363:363:363x');
 f.put('deployment.manifest.json','{"version":"352.0.0"}');assert.throws(f.read,/Invalid editor release version/);
 f.put('deployment.manifest.json','{"version":"363.1.0"}');assert.throws(f.read,/Invalid editor release version/);
 f.put('deployment.manifest.json','{"version":"2147483648.0.0"}');assert.throws(f.read,/Invalid editor release version/);
 f.put('deployment.manifest.json','{"version":"363.0.0"}');f.template(token+marker('parts/scripts/a.js'));
 assert.throws(f.read,/Invalid editor release version/);
}));
