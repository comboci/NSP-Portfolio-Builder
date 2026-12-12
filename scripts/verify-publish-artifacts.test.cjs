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
  const result=f.verify();assert.equal(result.status,'LINKED_CONTENT_AND_BUILT_DLL_MATCH');assert.equal(result.compared.length,11);assert.ok(result.compared.includes('Microsoft.Data.SqlClient.dll'));assert.ok(result.compared.includes('Microsoft.Data.Sqlite.dll'));assert.equal(result.artifactEvidence.verifiedFiles,11);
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
