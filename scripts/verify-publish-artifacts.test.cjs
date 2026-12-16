const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {verifyPublishedArtifacts}=require('./verify-publish-artifacts.cjs');
const {required,evidenceName,sha}=require('./build-evidence.cjs');
function fixture(run){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'pb-perf08-')),source=path.join(root,'source'),publish=path.join(root,'publish');
  const put=(base,rel,body)=>{const p=path.join(base,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,body);return p;};
  const version='363.0.0',app='NSP.Portfolio.Server';
  const manifest=JSON.stringify({schemaVersion:1,version,backend:{project:'server/NSP.Portfolio.Server.csproj'},database:{provider:'SQLite',connectionStringName:'PortfolioSqlite',initialization:{mode:'GwdStartupOnceV1',relativeFile:'database/Portfolio.db',healthPath:'/api/health'}}});
  const deps=JSON.stringify({runtimeTarget:{name:'.NETCoreApp,Version=v10.0'},targets:{'.NETCoreApp,Version=v10.0':{[app+'/'+version]:{dependencies:{'Microsoft.Data.SqlClient':'6.1.8','Microsoft.Data.Sqlite':'10.0.15'}},'Microsoft.Data.SqlClient/6.1.8':{},'Microsoft.Data.Sqlite/10.0.15':{}}},libraries:{[app+'/'+version]:{type:'project'},'Microsoft.Data.SqlClient/6.1.8':{type:'package'},'Microsoft.Data.Sqlite/10.0.15':{type:'package'}}});
  const pairs=[['deployment.manifest.json','deployment.manifest.json',manifest],
    ['server/Editor/portfolio-shell.html.in','EditorSource/portfolio-shell.html','react shell fixture'],
    ...['portfolio-app.js','portfolio-module.js','portfolio-account.js','frontend-proof.json']
      .map(n=>['server/Frontend/dist/'+n,'EditorSource/frontend/'+n,'frontend artifact '+n]),
    ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(n=>['Portfolio Instruction/'+n,'EditorSource/Portfolio Instruction/'+n,n]),
    ...['iran-provinces.vector.json','world-countries.vector.json'].map(n=>['docs/map-sources/'+n,'EditorSource/maps/'+n,n]),
    ['server/Editor/Fonts/SourceSansPro-LICENSE.txt','Editor/Fonts/SourceSansPro-LICENSE.txt','license'],
    ['server/bin/Release/net10.0/NSP.Portfolio.Server.dll','NSP.Portfolio.Server.dll','built DLL fixture']];
  try{
    for(const [input,output,body] of pairs){put(source,input,body);put(publish,output,body);}
    put(source,'server/Editor/portfolio-editor.html.in','<!-- NSP:include parts/scripts/example.js -->');
    put(source,'server/Editor/parts/scripts/example.js','editor');
    put(publish,'EditorSource/index.html','editor');
    put(publish,'NSP.Portfolio.Server.runtimeconfig.json',JSON.stringify({runtimeOptions:{tfm:'net10.0'}}));
    put(publish,'NSP.Portfolio.Server.deps.json',deps);
    put(source,'server/NSP.Portfolio.Server.csproj','<Project><ItemGroup><PackageReference Include="Microsoft.Data.SqlClient" Version="6.1.8" /><PackageReference Include="Microsoft.Data.Sqlite" Version="10.0.15" /></ItemGroup></Project>');
    for(const name of ['Microsoft.Data.SqlClient','Microsoft.Data.Sqlite'])put(publish,name+'.dll','dependency fixture');
    const build=path.join(source,'server/bin/Release/net10.0');
    for(const relative of required)put(build,relative,fs.readFileSync(path.join(publish,relative)));
    for(const name of ['Microsoft.Data.SqlClient','Microsoft.Data.Sqlite'])put(build,name+'.dll',fs.readFileSync(path.join(publish,name+'.dll')));
    function seal(root){
      const rows=required.map(relative=>{const data=fs.readFileSync(path.join(root,relative));return relative+'\t'+data.length+'\t'+sha(data);});
      put(root,evidenceName,['NSP-PFB-BUILD-1','version\t'+version,'managed\t'+'a'.repeat(64),'editor\t'+'b'.repeat(64),...rows].join('\n')+'\n');
    }
    seal(build);seal(publish);
    put(publish,'web.config','<configuration/>');
    run({source,publish,put,seal,deps,verify:()=>verifyPublishedArtifacts(source,publish)});
  }finally{fs.rmSync(root,{recursive:true,force:true});}
}
test('matching current linked bytes and built DLL are accepted, without startup',()=>fixture(f=>{
  const result=f.verify();assert.equal(result.status,'LINKED_CONTENT_AND_BUILT_DLL_MATCH');assert.equal(result.compared.length,16);assert.ok(result.compared.includes('Microsoft.Data.SqlClient.dll'));assert.ok(result.compared.includes('Microsoft.Data.Sqlite.dll'));assert.equal(result.artifactEvidence.verifiedFiles,16);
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
  f.put(f.publish,'NSP.Portfolio.Server.deps.json','{"libraries":{}}');f.seal(f.publish);assert.throws(f.verify,/dependency manifest/);
  f.put(f.publish,'NSP.Portfolio.Server.deps.json',f.deps);f.seal(f.publish);
  f.put(f.publish,'NSP.Portfolio.Server.runtimeconfig.json','{"runtimeOptions":{"tfm":"net11.0"}}');f.seal(f.publish);assert.throws(f.verify);
  f.put(f.publish,'NSP.Portfolio.Server.runtimeconfig.json','{"runtimeOptions":{"tfm":"net10.0"}}');f.seal(f.publish);
  f.put(f.publish,'tests/example.json','private');assert.throws(f.verify,/Diagnostic or private data item/);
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

test('receipt tampering and missing direct dependency are rejected',()=>fixture(f=>{
  const proof=path.join(f.publish,evidenceName),before=fs.readFileSync(proof);
  fs.writeFileSync(proof,before.toString('utf8').replace('editor\t'+'b'.repeat(64),'editor\t'+'c'.repeat(64)));
  assert.throws(f.verify,/Editor input identity differs/);fs.writeFileSync(proof,before);
  fs.rmSync(path.join(f.publish,'Microsoft.Data.Sqlite.dll'));assert.throws(f.verify);
}));
test('stale extra editor file and accidentally included database rejected',()=>fixture(f=>{
  const extra=f.put(f.publish,'EditorSource/old-editor.js','old');assert.throws(f.verify,/Unexpected editor payload/);fs.rmSync(extra);
  f.put(f.publish,'database/Portfolio.db','fixture');assert.throws(f.verify,/Diagnostic or private data item/);
}));

test('resealed dependency manifest cannot omit application dependency edges or target package entries',()=>fixture(f=>{
  const original=JSON.parse(f.deps),targetName=original.runtimeTarget.name,appKey='NSP.Portfolio.Server/363.0.0';
  const malformed=[
    m=>{m.targets[targetName]={};},
    m=>{delete m.targets[targetName][appKey].dependencies['Microsoft.Data.Sqlite'];},
    m=>{m.targets[targetName][appKey].dependencies['Microsoft.Data.SqlClient']='0.0.0';},
    m=>{delete m.targets[targetName]['Microsoft.Data.Sqlite/10.0.15'];}
  ];
  for(const mutate of malformed){
    const altered=structuredClone(original);mutate(altered);
    f.put(f.publish,'NSP.Portfolio.Server.deps.json',JSON.stringify(altered));f.seal(f.publish);
    assert.throws(f.verify,/dependency runtime target|dependency edge|target package/);
  }
}));

test('same-length timestamp-preserved replacement of either direct dependency DLL is rejected',()=>fixture(f=>{
  for(const name of ['Microsoft.Data.SqlClient','Microsoft.Data.Sqlite']){
    const file=path.join(f.publish,name+'.dll'),stat=fs.statSync(file),original=fs.readFileSync(file),changed=Buffer.from(original);
    changed[0]^=1;fs.writeFileSync(file,changed);fs.utimesSync(file,stat.atime,stat.mtime);
    assert.throws(f.verify,/Published bytes differ: Microsoft\.Data\./);
    fs.writeFileSync(file,original);
  }
}));
test('missing or changed direct dependency in the reference Build cannot qualify a Publish',()=>fixture(f=>{
  const file=path.join(f.source,'server/bin/Release/net10.0/Microsoft.Data.Sqlite.dll'),original=fs.readFileSync(file);
  fs.rmSync(file);assert.throws(f.verify);
  const changed=Buffer.from(original);changed[0]^=1;fs.writeFileSync(file,changed);
  assert.throws(f.verify,/Published bytes differ: Microsoft\.Data\.Sqlite\.dll/);
}));

// Model the SDK's portable dependency layout: root managed DLLs, culture
// satellites, and RID-specific files retaining the runtimes/ path.
function withTransitive(f,run){
  const build=path.join(f.source,'server/bin/Release/net10.0');
  const deps=JSON.parse(f.deps),target=deps.targets[deps.runtimeTarget.name];
  target['Microsoft.Data.Sqlite/10.0.15'].dependencies={'Fixture.Transitive':'1.2.3'};
  target['Fixture.Transitive/1.2.3']={
    runtime:{'lib/net10.0/Fixture.Transitive.dll':{}},
    resources:{'lib/net10.0/fr/Fixture.Transitive.resources.dll':{locale:'fr'}},
    runtimeTargets:{'runtimes/win-x64/native/fixture.dll':{rid:'win-x64',assetType:'native'},'runtimes/linux-x64/native/libfixture.so':{rid:'linux-x64',assetType:'native'}}
  };
  deps.libraries['Fixture.Transitive/1.2.3']={type:'package',sha512:'sha512-fixture',path:'fixture.transitive/1.2.3'};
  const assets=['Fixture.Transitive.dll','fr/Fixture.Transitive.resources.dll','runtimes/win-x64/native/fixture.dll','runtimes/linux-x64/native/libfixture.so'];
  for(const root of [build,f.publish]){
    f.put(root,'NSP.Portfolio.Server.deps.json',JSON.stringify(deps));
    for(const asset of assets)f.put(root,asset,'bytes:'+asset);
    f.seal(root);
  }
  run({build,deps,assets});
}
test('valid transitive runtime payload and independently formatted deps manifest qualify',()=>fixture(f=>withTransitive(f,({deps})=>{
  f.put(f.publish,'NSP.Portfolio.Server.deps.json',JSON.stringify(deps,null,2));f.seal(f.publish);
  assert.equal(f.verify().status,'LINKED_CONTENT_AND_BUILT_DLL_MATCH');
})));
test('missing or altered transitive, native or satellite binaries fail qualification',()=>fixture(f=>withTransitive(f,({assets})=>{
  for(const asset of assets){
    const file=path.join(f.publish,asset),original=fs.readFileSync(file),stat=fs.statSync(file);
    const changed=Buffer.from(original);changed[0]^=1;fs.writeFileSync(file,changed);fs.utimesSync(file,stat.atime,stat.mtime);
    assert.throws(f.verify,/Published bytes differ/);
    fs.rmSync(file);assert.throws(f.verify);
    fs.writeFileSync(file,original);
  }
})));
test('resealing after removing or changing a transitive graph entry cannot qualify',()=>fixture(f=>withTransitive(f,({deps})=>{
  for(const mutate of [
    t=>{delete t['Microsoft.Data.Sqlite/10.0.15'].dependencies;delete t['Fixture.Transitive/1.2.3'];},
    t=>{t['Microsoft.Data.Sqlite/10.0.15'].dependencies['Fixture.Transitive']='9.0.0';},
    t=>{delete t['Fixture.Transitive/1.2.3'].runtimeTargets;}
  ]){
    const altered=structuredClone(deps);mutate(altered.targets[altered.runtimeTarget.name]);
    f.put(f.publish,'NSP.Portfolio.Server.deps.json',JSON.stringify(altered));f.seal(f.publish);
    assert.throws(f.verify,/runtime dependency/i);
  }
})));
test('unsafe runtime asset paths are rejected even if both receipts are resealed',()=>fixture(f=>withTransitive(f,({build,deps})=>{
  const target=deps.targets[deps.runtimeTarget.name]['Fixture.Transitive/1.2.3'];
  for(const bad of ['../outside.dll','C:/outside.dll','runtimes/win-x64/native/../outside.dll','runtimes\\win-x64\\native\\outside.dll']){
    target.runtimeTargets={[bad]:{rid:'win-x64',assetType:'native'}};
    for(const root of [build,f.publish]){f.put(root,'NSP.Portfolio.Server.deps.json',JSON.stringify(deps));f.seal(root);}
    assert.throws(f.verify,/Unsafe runtime asset path/);
  }
})));
test('extra stale binary not declared in the build is rejected',()=>fixture(f=>withTransitive(f,()=>{
  for(const extra of ['Old.Transitive.dll','runtimes/win-x64/native/old.dll','fr/Old.resources.dll']){
    const p=f.put(f.publish,extra,'stale');assert.throws(f.verify,/Unexpected runtime binary/);fs.rmSync(p);
  }
})));

test('an unresolved transitive edge is rejected even when both manifests agree',()=>fixture(f=>withTransitive(f,({build,deps})=>{
  delete deps.targets[deps.runtimeTarget.name]['Fixture.Transitive/1.2.3'];
  for(const root of [build,f.publish]){f.put(root,'NSP.Portfolio.Server.deps.json',JSON.stringify(deps));f.seal(root);}
  assert.throws(f.verify,/Unresolved runtime dependency edge/);
})));

test('missing or changed bytes for every required shell/frontend artifact are rejected',()=>fixture(f=>{
 const outputs=['EditorSource/portfolio-shell.html',
  ...['portfolio-app.js','portfolio-module.js','portfolio-account.js','frontend-proof.json'].map(n=>'EditorSource/frontend/'+n)];
 for(const asset of outputs){
  const file=path.join(f.publish,asset),before=fs.readFileSync(file);
  const changed=Buffer.from(before);changed[changed.length-1]^=1;
  fs.writeFileSync(file,changed);
  assert.throws(f.verify,error=>error.message.includes('Published bytes differ: '+asset));
  fs.rmSync(file);
  assert.throws(f.verify,error=>error.code==='ENOENT'||error.message.includes(asset));
  fs.writeFileSync(file,before);
 }
 assert.equal(f.verify().artifactEvidence.verifiedFiles,16);
}));
