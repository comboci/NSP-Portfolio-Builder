// Static source checks or explicit read-only SDK evaluation.
// No restore, application build, database, IIS, or deployment.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const project=path.join(root,'server','NSP.Portfolio.Server.csproj');
const config=JSON.parse(fs.readFileSync(path.join(root,'global.json'),'utf8'));
assert.deepEqual(config.sdk,{version:'10.0.100',rollForward:'latestFeature',allowPrerelease:false});
const xml=fs.readFileSync(project,'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'deployment.manifest.json'),'utf8'));
assert.match(xml,/<TargetFramework>net10\.0<\/TargetFramework>/);
assert.ok(xml.includes('<Version>'+manifest.version+'</Version>'));
assert.equal(manifest.backend.project,'server/NSP.Portfolio.Server.csproj');
assert.equal(manifest.database.provider,'SQLite');
const requiredExclusions=['$(DefaultItemExcludes)','tests/**','artifacts/**','outputs/**','TestResults/**','Editor/**/*.test.cjs','Editor/parts/**','Frontend/**'];
const exclusionProperties=[...xml.replace(/<!--[^]*?-->/g,'').matchAll(/<DefaultItemExcludes(\s[^>]*)?>([^<]*)<\/DefaultItemExcludes>/g)];
assert.equal(exclusionProperties.length,1,'expected one project DefaultItemExcludes property');
assert.equal(exclusionProperties[0][1]?.trim()||'','','DefaultItemExcludes must be unconditional');
const exclusions=exclusionProperties[0][2].split(';').map(token=>token.trim()).filter(Boolean);
for(const required of requiredExclusions)assert.ok(exclusions.includes(required),'DefaultItemExcludes missing required token: '+required);
assert.equal(exclusions.length,requiredExclusions.length,'DefaultItemExcludes must not contain unexpected or duplicate tokens');
assert.doesNotMatch(xml,/<(?:SkipCompilerExecution|BuildProjectReferences|DisableFastUpToDateCheck|NoRestore|NoBuild|EnableDefaultCompileItems|IncludeSourceRevisionInInformationalVersion)>/);
const embedded=[
  ['Sqlite/schema3.sql','NSP.Portfolio.Server.sqlite-schema3.sql'],
  ...['workspace-client.js'].map(x=>['Editor/'+x,'NSP.Portfolio.Server.'+x])
];
const linked=[
  ['../deployment.manifest.json','deployment.manifest.json'],
  ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(x=>['../Portfolio Instruction/'+x,'EditorSource/Portfolio Instruction/'+x]),
  ...['iran-provinces.vector.json','world-countries.vector.json'].map(x=>['../docs/map-sources/'+x,'EditorSource/maps/'+x])
];
for(const [file,name] of embedded){
  assert.ok(xml.includes('<EmbeddedResource Include="'+file+'" LogicalName="'+name+'" />'));
  assert.ok(fs.statSync(path.resolve(path.dirname(project),file)).isFile());
}
for(const [file,target] of linked){
  assert.ok(xml.includes('<Content Include="'+file+'" Link="'+target+'" TargetPath="'+target+'" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />'));
  assert.ok(fs.statSync(path.resolve(path.dirname(project),file)).isFile());
}
const targets=fs.readFileSync(path.join(root,'server/Editor/EditorAssembly.targets'),'utf8');
assert.ok(xml.includes('<Import Project="Editor/EditorAssembly.targets" />'));
assert.ok(!xml.includes('<Content Include="Editor/portfolio-editor.html.in"'));
assert.ok(targets.includes('<Content Include="$(PortfolioEditorGenerated)" Link="EditorSource/index.html" TargetPath="EditorSource/index.html" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />'));
assert.ok(targets.includes('BeforeTargets="AssignTargetPaths;ComputeFilesToPublish"'));
assert.match(targets,/CACHE_HIT: exact inputs and assembled bytes verified/);
assert.match(targets,/InputIdentity/);assert.match(targets,/VerifyOnly/);
const proofTargets=fs.readFileSync(path.join(root,'server/Editor/ArtifactEvidence.targets'),'utf8');
assert.ok(xml.includes('<Import Project="Editor/ArtifactEvidence.targets" />'));
assert.match(proofTargets,/BeforeTargets="AssignTargetPaths;CoreCompile;ComputeFilesToPublish"/);
assert.match(proofTargets,/AfterTargets="Publish"/);assert.match(proofTargets,/GetMetadataReader\(\)/);
assert.doesNotMatch(proofTargets,/<Exec\b/);
assert.doesNotMatch(targets,/<Exec\b/);
require('../server/Editor/assemble-editor.cjs').assembleEditor(root);
const args=process.argv.slice(2);
assert.ok(!args.length||(args.length===1&&args[0]==='--evaluate'),'Use no arguments or --evaluate');
console.log('PASS static SDK, native compiler, embedded and linked content contracts');
if(args.length){
  const env={...process.env,DOTNET_NOLOGO:'1',DOTNET_CLI_UI_LANGUAGE:'en-US'};
  const run=args=>{
    const r=spawnSync('dotnet',args,{cwd:root,env,encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024,windowsHide:true});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr+'\n'+r.stdout);return r.stdout.trim();
  };
  assert.match(run(['--version']),/^10\.0\.\d+$/,'selected SDK must be stable .NET 10');
  const actual=JSON.parse(run(['msbuild',project,'-nologo','-p:Configuration=Release','-getProperty:TargetFramework,PortfolioEditorGenerated','-getItem:Compile,Content,EmbeddedResource']));
  assert.equal(actual.Properties.TargetFramework,'net10.0');
  const rel=i=>path.relative(path.dirname(project),i.FullPath??path.resolve(path.dirname(project),i.Identity)).split(path.sep).join('/').toLowerCase();
  const reserved=p=>/^(?:tests|artifacts|outputs|testresults)\//.test(p)||/^editor\/.*\.test\.cjs$/.test(p);
  assert.ok(actual.Items.Compile.some(i=>rel(i)==='program.cs'),'real managed entry point retained');
  for(const kind of ['Compile','Content','EmbeddedResource']){
    assert.ok(actual.Items[kind].every(i=>!reserved(rel(i))),kind+' excludes project-local diagnostic roots');
  }
  for(const [file,name] of embedded){
    assert.ok(actual.Items.EmbeddedResource.some(i=>rel(i)===file.toLowerCase()&&i.LogicalName===name),'embedded resource retained: '+file);
  }
  for(const [file,target] of linked){
    assert.ok(actual.Items.Content.some(i=>rel(i)===file.toLowerCase()&&i.TargetPath?.replace(/\\/g,'/')===target),'linked content retained: '+target);
  }
  assert.ok(actual.Items.Content.some(i=>i.TargetPath?.replace(/\\/g,'/')==='EditorSource/index.html'&&rel(i)===actual.Properties.PortfolioEditorGenerated.replace(/\\/g,'/').toLowerCase()),'assembled editor linked content retained');
  assert.ok(actual.Items.Content.every(i=>!rel(i).startsWith('editor/parts/')),'editor modules must not leak into publish');
  const frontendFiles=['portfolio-app.js','portfolio-module.js','portfolio-account.js','frontend-proof.json'];
  const frontendOutputs=new Map(frontendFiles.map(name=>['frontend/dist/'+name,'EditorSource/frontend/'+name]));
  const normalized=value=>value?.replace(/\\/g,'/');
  const fromFrontend=i=>rel(i).startsWith('frontend/');
  for(const kind of ['Compile','EmbeddedResource']){
    assert.ok(actual.Items[kind].every(i=>!fromFrontend(i)),kind+' must not include Frontend inputs');
  }
  const frontendContent=actual.Items.Content.filter(i=>fromFrontend(i)||normalized(i.TargetPath)?.toLowerCase().startsWith('editorsource/frontend/')||normalized(i.Link)?.toLowerCase().startsWith('editorsource/frontend/'));
  const unique=new Set();
  for(const i of frontendContent){
    const source=rel(i), target=frontendOutputs.get(source);
    assert.ok(target,'unexpected Frontend content item: '+source);
    assert.ok(!unique.has(source),'duplicate Frontend content item: '+source);
    unique.add(source);
    assert.equal(normalized(i.TargetPath),target,'Frontend TargetPath mismatch: '+source);
    assert.equal(normalized(i.Link),target,'Frontend Link mismatch: '+source);
    assert.equal(i.CopyToOutputDirectory,'PreserveNewest','Frontend output copy mismatch: '+source);
    assert.equal(i.CopyToPublishDirectory,'PreserveNewest','Frontend publish copy mismatch: '+source);
  }
  for(const source of frontendOutputs.keys()){
    assert.ok(unique.has(source),'missing explicit Frontend content item: '+source);
  }
  console.log('PASS native SDK item evaluation; compile/publish and runtime NOT_RUN');
}else console.log('Native SDK evaluation, compile/publish and runtime NOT_RUN');
