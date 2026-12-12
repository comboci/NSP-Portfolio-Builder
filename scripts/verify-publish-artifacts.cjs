// Explicit isolated acceptance check; never run from ordinary Publish.
// Compare actual bytes, not timestamps. No build, database, startup or writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const inside=(parent,child)=>{const rel=path.relative(parent,child);return rel===''||(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep));};
function plainDirectory(file){
  assert.ok(fs.lstatSync(file).isDirectory(),'Expected a plain directory');
  return fs.realpathSync(file);
}
function bytes(root,relative){
  const parts=relative.split('/');let file=root;
  for(const part of parts.slice(0,-1)){
    file=path.join(file,part);assert.ok(fs.lstatSync(file).isDirectory(),'Non-plain artifact parent: '+relative);
  }
  file=path.join(file,parts.at(-1));
  const stat=fs.lstatSync(file);assert.ok(stat.isFile()&&stat.size>0,'Missing or invalid file: '+relative);
  const data=fs.readFileSync(file);assert.equal(data.length,stat.size,'File changed during verification: '+relative);
  return data;
}
const linked=[
  ['deployment.manifest.json','deployment.manifest.json'],
  ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(name=>['Portfolio Instruction/'+name,'EditorSource/Portfolio Instruction/'+name]),
  ...['iran-provinces.vector.json','world-countries.vector.json'].map(name=>['docs/map-sources/'+name,'EditorSource/maps/'+name])
];
function verifyPublishedArtifacts(source,publish){
  assert.ok(path.isAbsolute(source)&&path.isAbsolute(publish),'Absolute source and publish directories required');
  source=plainDirectory(source);publish=plainDirectory(publish);
  assert.ok(!inside(source,publish)&&!inside(publish,source),'Publish directory must be separate from source');
  const manifest=JSON.parse(bytes(source,'deployment.manifest.json').toString('utf8'));
  assert.equal(manifest.backend.project,'server/NSP.Portfolio.Server.csproj');
  assert.match(manifest.version,/^\d+\.\d+\.\d+$/);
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
  const app='NSP.Portfolio.Server';
  compare('server/bin/Release/net10.0/'+app+'.dll',app+'.dll');
  const runtime=JSON.parse(bytes(publish,app+'.runtimeconfig.json').toString('utf8'));
  assert.equal(runtime.runtimeOptions.tfm,'net10.0');
  const deps=JSON.parse(bytes(publish,app+'.deps.json').toString('utf8'));
  assert.equal(deps.libraries?.[app+'/'+manifest.version]?.type,'project','Published dependency manifest does not match server version');
  bytes(publish,'web.config'); // SDK may transform this file; do not assert source equality.
  function walk(dir,relative=''){
    for(const name of fs.readdirSync(dir)){
      const file=path.join(dir,name),rel=relative?relative+'/'+name:name;
      assert.ok(!/^(?:tests|artifacts|outputs|testresults)(?:\/|$)|^editor\/.*\.test\.cjs$/i.test(rel),'Diagnostic item in runtime payload: '+rel);
      const stat=fs.lstatSync(file);
      if(stat.isDirectory())walk(file,rel);
      else assert.ok(stat.isFile(),'Unsupported published entry: '+rel);
    }
  }
  walk(publish);
  return {status:'LINKED_CONTENT_AND_BUILT_DLL_MATCH',version:manifest.version,compared,scope:'stable default Release net10.0 folder publish; not independent compiler provenance or runtime acceptance'};
}
module.exports={verifyPublishedArtifacts};
if(require.main===module){
  try{
    const args=process.argv.slice(2);
    assert.ok(args.length===2&&args[0]==='--publish-dir','Usage: node scripts/verify-publish-artifacts.cjs --publish-dir ABSOLUTE_PATH');
    console.log(JSON.stringify(verifyPublishedArtifacts(path.resolve(__dirname,'..'),args[1]),null,2));
  }catch(error){console.error('[PB PUBLISH CHECK] '+error.message);process.exitCode=1;}
}
