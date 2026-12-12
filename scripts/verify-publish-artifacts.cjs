// Explicit isolated acceptance check; never run from ordinary Publish.
// Compare actual bytes, not timestamps. No build, database, startup or writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {app,linked,immutable,verifyDescriptor,verifyEvidence,compareEvidence,plainBytes:bytes,sha}=require('./build-evidence.cjs');
const inside=(parent,child)=>{const rel=path.relative(parent,child);return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep));};
function plainDirectory(file){
  assert.ok(fs.lstatSync(file).isDirectory(),'Expected a plain directory');
  return fs.realpathSync(file);
}
// The default portable SDK layout is the only profile qualified here. The
// reference Build is assumed current; this is not trusted NuGet provenance.
const portableTarget='.NETCoreApp,Version=v10.0';
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function safeAssetPath(value){
  assert.ok(typeof value==='string'&&value.length>0&&value.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!/[\\:\x00-\x1f<>"|?*]/.test(part)&&!/[. ]$/.test(part)),'Unsafe runtime asset path: '+value);
  return value;
}
function runtimeGraph(deps){
  assert.equal(deps.runtimeTarget?.name,portableTarget,'Runtime dependency target is not default portable net10.0');
  const target=deps.targets?.[portableTarget];
  assert.ok(record(target)&&record(deps.libraries),'Runtime dependency graph is missing');
  const nodes=new Map(),assets=new Set();
  for(const [key,entry] of Object.entries(target)){
    const library=deps.libraries[key];
    assert.ok(record(entry)&&Object.hasOwn(deps.libraries,key)&&record(library)&&typeof library.type==='string','Invalid runtime dependency library: '+key);
    const node={type:library.type,path:library.path,sha512:library.sha512};
    for(const section of ['dependencies','runtime','native','resources','runtimeTargets']){
      const entries=entry[section]===undefined?{}:entry[section];
      assert.ok(record(entries),'Invalid runtime dependency section: '+key+'/'+section);
      node[section]=entries;
      for(const [asset,meta] of Object.entries(entries)){
        if(section==='dependencies'){
          assert.ok(typeof meta==='string'&&meta.length>0,'Invalid runtime dependency edge: '+key+'/'+asset);
          continue;
        }
        safeAssetPath(asset);
        assert.ok(record(meta),'Invalid runtime dependency asset metadata: '+asset);
        const name=asset.split('/').at(-1);
        if(name==='_._')continue; // NuGet empty-asset placeholder, not a copied file.
        let destination=name;
        if(section==='runtimeTargets'){
          assert.ok(asset.startsWith('runtimes/')&&typeof meta.rid==='string'&&meta.rid.length>0&&['runtime','native'].includes(meta.assetType),'Invalid runtime dependency RID asset: '+asset);
          destination=asset;
        }else if(section==='resources'){
          const locale=safeAssetPath(meta.locale);
          assert.ok(!locale.includes('/'),'Unsafe runtime asset path: '+locale);
          destination=locale+'/'+name;
        }
        if(meta.localPath!==undefined)destination=safeAssetPath(meta.localPath);
        assets.add(destination);
      }
    }
    nodes.set(key,node);
  }
  for(const [key,node] of nodes)for(const [name,version] of Object.entries(node.dependencies))
    assert.ok(nodes.has(name+'/'+version),'Unresolved runtime dependency edge: '+key+' -> '+name+'/'+version);
  return {nodes,assets};
}
// Check the actual binary inventory as well as assets named in deps.json, so
// an undeclared stale copy-local binary cannot silently qualify a publish.
function runtimeBinaryPaths(root){
  const files=new Set();
  function scanRuntime(dir,relative){
    assert.ok(fs.lstatSync(dir).isDirectory(),'Non-plain runtime directory: '+relative);
    for(const name of fs.readdirSync(dir)){
      const full=path.join(dir,name),rel=relative+'/'+name,stat=fs.lstatSync(full);
      safeAssetPath(rel);
      if(stat.isDirectory())scanRuntime(full,rel);
      else{assert.ok(stat.isFile(),'Non-plain runtime binary: '+rel);files.add(rel);}
    }
  }
  for(const name of fs.readdirSync(root)){
    const full=path.join(root,name),stat=fs.lstatSync(full);
    if(name.toLowerCase()==='runtimes')scanRuntime(full,name);
    else if(/\.(?:dll|dylib|so(?:\.\d+)*)$/i.test(name)){
      assert.ok(stat.isFile(),'Non-plain runtime binary: '+name);files.add(safeAssetPath(name));
    }else if(stat.isDirectory()){
      for(const child of fs.readdirSync(full))if(/\.resources\.dll$/i.test(child)){
        const rel=safeAssetPath(name+'/'+child);
        assert.ok(fs.lstatSync(path.join(full,child)).isFile(),'Non-plain runtime binary: '+rel);files.add(rel);
      }
    }
  }
  return files;
}
function verifyRuntimeDependencyParity(build,publish,deps,compare){
  const reference=runtimeGraph(JSON.parse(bytes(build,app+'.deps.json').toString('utf8')));
  const candidate=runtimeGraph(deps);
  assert.deepEqual(candidate.nodes,reference.nodes,'Runtime dependency graph differs from reference Build');
  assert.deepEqual(candidate.assets,reference.assets,'Runtime dependency assets differ from reference Build');
  const before=runtimeBinaryPaths(build),after=runtimeBinaryPaths(publish);
  for(const relative of after)assert.ok(before.has(relative),'Unexpected runtime binary: '+relative);
  for(const relative of before)assert.ok(after.has(relative),'Missing published runtime binary: '+relative);
  for(const relative of new Set([...reference.assets,...before]))compare(relative);
  return {target:portableTarget,libraries:reference.nodes.size,declaredAssets:reference.assets.size,binaryFiles:before.size};
}
function verifyPublishedArtifacts(source,publish){
  assert.ok(path.isAbsolute(source)&&path.isAbsolute(publish),'Absolute source and publish directories required');
  source=plainDirectory(source);publish=plainDirectory(publish);
  assert.ok(!inside(source,publish)&&!inside(publish,source),'Publish directory must be separate from source');
  const manifest=JSON.parse(bytes(source,'deployment.manifest.json').toString('utf8'));
  verifyDescriptor(manifest);
  const compared=[];
  function compare(sourcePath,artifact){
    const expected=sha(bytes(source,sourcePath)),actual=sha(bytes(publish,artifact));
    assert.equal(actual,expected,'Published bytes differ: '+artifact);
    compared.push(artifact);
  }
  for(const [input,output] of linked)compare(input,output);
  const assembled=require('../server/Editor/assemble-editor.cjs').assembleEditor(source);
  assert.equal(sha(bytes(publish,'EditorSource/index.html')),sha(Buffer.from(assembled,'utf8')),'Published bytes differ: EditorSource/index.html');
  compared.push('EditorSource/index.html');
  compare('server/bin/Release/net10.0/'+app+'.dll',app+'.dll');
  const buildEvidence=verifyEvidence(path.join(source,'server/bin/Release/net10.0'),manifest.version);
  const publishedEvidence=verifyEvidence(publish,manifest.version);
  compareEvidence(buildEvidence,publishedEvidence);
  const runtime=JSON.parse(bytes(publish,app+'.runtimeconfig.json').toString('utf8'));
  assert.equal(runtime.runtimeOptions.tfm,'net10.0');
  const deps=JSON.parse(bytes(publish,app+'.deps.json').toString('utf8'));
  assert.equal(deps.libraries?.[app+'/'+manifest.version]?.type,'project','Published dependency manifest does not match server version');
  assert.ok(typeof deps.runtimeTarget?.name==='string'&&Object.hasOwn(deps.targets||{},deps.runtimeTarget.name),'Invalid dependency runtime target');
  const target=deps.targets[deps.runtimeTarget.name];
  const projectTarget=target?.[app+'/'+manifest.version];
  const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  assert.ok(isRecord(target)&&isRecord(projectTarget)&&isRecord(projectTarget.dependencies),'Invalid application dependency runtime target');
  const xml=bytes(source,'server/NSP.Portfolio.Server.csproj').toString('utf8');
  for(const name of ['Microsoft.Data.SqlClient','Microsoft.Data.Sqlite']){
    const pin=[...xml.matchAll(/<PackageReference Include="([^"]+)" Version="([^"]+)"\s*\/>/g)].filter(m=>m[1]===name);
    assert.equal(pin.length,1,'Expected one literal direct package pin: '+name);
    assert.equal(deps.libraries?.[name+'/'+pin[0][2]]?.type,'package','Published package pin differs: '+name);
    assert.ok(Object.hasOwn(projectTarget.dependencies,name)&&projectTarget.dependencies[name]===pin[0][2],'Published application dependency edge differs: '+name);
    assert.ok(Object.hasOwn(target,name+'/'+pin[0][2])&&isRecord(target[name+'/'+pin[0][2]]),'Missing or invalid target package: '+name);
    // Standard portable folder publish must retain the actual built direct DLL bytes.
    compare('server/bin/Release/net10.0/'+name+'.dll',name+'.dll');
  }
  const dependencyParity=verifyRuntimeDependencyParity(path.join(source,'server/bin/Release/net10.0'),publish,deps,relative=>{
    if(!compared.includes(relative))compare('server/bin/Release/net10.0/'+relative,relative);
  });
  bytes(publish,'web.config'); // GWD/SDK may transform this file; do not assert source equality.
  function walk(dir,relative=''){
    for(const name of fs.readdirSync(dir)){
      const file=path.join(dir,name),rel=relative?relative+'/'+name:name;
      assert.ok(!/^(?:tests|artifacts|outputs|testresults|editor\/parts)(?:\/|$)|(?:^|\/)[^/]*\.test\.cjs$|(?:^|\/)(?:\.env(?:\.[^/]*)?|[^/]+\.(?:db(?:-wal|-shm|-journal)?|bak|pfx|p12|pem|key))$/i.test(rel),'Diagnostic or private data item in runtime payload: '+rel);
      const stat=fs.lstatSync(file);
      if(stat.isDirectory())walk(file,rel);
      else{
        assert.ok(stat.isFile(),'Unsupported published entry: '+rel);
        if(/^EditorSource\//i.test(rel))assert.ok(immutable.includes(rel),'Unexpected editor payload: '+rel);
      }
    }
  }
  walk(publish);
  return {status:'LINKED_CONTENT_AND_BUILT_DLL_MATCH',version:manifest.version,compared,dependencyParity,
    artifactEvidence:{managedInputSha256:publishedEvidence.managed,editorInputSha256:publishedEvidence.editor,verifiedFiles:publishedEvidence.files.size},
    scope:'default Release net10.0 folder publish; byte evidence, selected runtime graph and portable binary parity versus reference Build, not full source/SDK provenance or runtime acceptance'};
}
module.exports={verifyPublishedArtifacts};
if(require.main===module){
  try{
    const args=process.argv.slice(2);
    assert.ok(args.length===2&&args[0]==='--publish-dir','Usage: node scripts/verify-publish-artifacts.cjs --publish-dir ABSOLUTE_PATH');
    console.log(JSON.stringify(verifyPublishedArtifacts(path.resolve(__dirname,'..'),args[1]),null,2));
  }catch(error){console.error('[PB PUBLISH CHECK] '+error.message);process.exitCode=1;}
}
