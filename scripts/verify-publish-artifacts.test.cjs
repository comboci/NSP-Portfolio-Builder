const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {verifyPublishedArtifacts}=require('./verify-publish-artifacts.cjs');
function fixture(run){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'pb-perf08-')),source=path.join(root,'source'),publish=path.join(root,'publish');
  const put=(base,rel,body)=>{const p=path.join(base,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,body);return p;};
  const manifest=JSON.stringify({version:'0.4.7',backend:{project:'server/NSP.Portfolio.Server.csproj'}});
  const pairs=[['deployment.manifest.json','deployment.manifest.json',manifest],
    ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(n=>['Portfolio Instruction/'+n,'EditorSource/Portfolio Instruction/'+n,n]),
    ...['iran-provinces.vector.json','world-countries.vector.json'].map(n=>['docs/map-sources/'+n,'EditorSource/maps/'+n,n]),
    ['server/bin/Release/net10.0/NSP.Portfolio.Server.dll','NSP.Portfolio.Server.dll','built DLL fixture']];
  try{
    for(const [input,output,body] of pairs){put(source,input,body);put(publish,output,body);}
    put(source,'server/Editor/portfolio-editor.html.in','<!-- NSP:include parts/scripts/example.js -->');
    put(source,'server/Editor/parts/scripts/example.js','editor');
    put(publish,'EditorSource/index.html','editor');
    put(publish,'NSP.Portfolio.Server.runtimeconfig.json',JSON.stringify({runtimeOptions:{tfm:'net10.0'}}));
    put(publish,'NSP.Portfolio.Server.deps.json',JSON.stringify({libraries:{'NSP.Portfolio.Server/0.4.7':{type:'project'}}}));
    put(publish,'web.config','<configuration/>');
    run({source,publish,put,verify:()=>verifyPublishedArtifacts(source,publish)});
  }finally{fs.rmSync(root,{recursive:true,force:true});}
}
test('matching current linked bytes and built DLL are accepted, without startup',()=>fixture(f=>{
  const result=f.verify();assert.equal(result.status,'LINKED_CONTENT_AND_BUILT_DLL_MATCH');assert.equal(result.compared.length,8);
}));
test('same-length timestamp-preserved editor change and stale DLL fail',()=>fixture(f=>{
  const p=path.join(f.publish,'EditorSource/index.html'),stat=fs.statSync(p);
  fs.writeFileSync(p,'edited');fs.utimesSync(p,stat.atime,stat.mtime);
  assert.throws(f.verify,/Published bytes differ: EditorSource\/index.html/);
  fs.writeFileSync(p,'editor');f.put(f.publish,'NSP.Portfolio.Server.dll','old DLL');
  assert.throws(f.verify,/Published bytes differ: NSP.Portfolio.Server.dll/);
}));
test('missing file, wrong deps version, wrong TFM, leaked diagnostic roots fail',()=>fixture(f=>{
  fs.rmSync(path.join(f.publish,'web.config'));assert.throws(f.verify);f.put(f.publish,'web.config','<configuration/>');
  f.put(f.publish,'NSP.Portfolio.Server.deps.json','{"libraries":{}}');assert.throws(f.verify,/dependency manifest/);
  f.put(f.publish,'NSP.Portfolio.Server.deps.json',JSON.stringify({libraries:{'NSP.Portfolio.Server/0.4.7':{type:'project'}}}));
  f.put(f.publish,'NSP.Portfolio.Server.runtimeconfig.json','{"runtimeOptions":{"tfm":"net11.0"}}');assert.throws(f.verify);
  f.put(f.publish,'NSP.Portfolio.Server.runtimeconfig.json','{"runtimeOptions":{"tfm":"net10.0"}}');
  f.put(f.publish,'tests/example.json','private');assert.throws(f.verify,/Diagnostic item/);
}));
test('overlapping or relative output and linked entries are rejected',()=>fixture(f=>{
  assert.throws(()=>verifyPublishedArtifacts(f.source,f.source),/separate/);
  assert.throws(()=>verifyPublishedArtifacts(f.source,'relative'),/Absolute/);
  if(process.platform!=='win32'){
    const p=path.join(f.publish,'EditorSource/index.html');fs.rmSync(p);fs.symlinkSync(path.join(f.source,'server/Editor/portfolio-editor.html.in'),p);
    assert.throws(f.verify,/invalid file/);
  }
}));

test('stale or absent linked map payload cannot qualify a publish',()=>fixture(f=>{
  const name='EditorSource/maps/iran-provinces.vector.json';
  f.put(f.publish,name,'stale');assert.throws(f.verify,/Published bytes differ: EditorSource\/maps/);
  fs.rmSync(path.join(f.publish,name));assert.throws(f.verify);
}));
