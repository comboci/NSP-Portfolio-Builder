'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawnSync}=require('node:child_process');
const {stageNativeSources,validateEvidenceDestination,assertExpectedOutcome}=require('./native-build-fixture.cjs');
function fixture(run){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'pfb-native-fixture-test-')),source=path.join(base,'repo');fs.mkdirSync(source);
 const git=(...args)=>execFileSync('git',args,{cwd:source,encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();
 function put(rel,data=rel){const p=path.join(source,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data);}
 try{
  git('init');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('config','commit.gpgsign','false');
  for(const rel of ['global.json','deployment.manifest.json','Portfolio Instruction/feature.js','Portfolio Instruction/feature.json','Portfolio Instruction/SECTIONS_STRUCTURE.json','docs/map-sources/iran-provinces.vector.json','docs/map-sources/world-countries.vector.json','server/NSP.Portfolio.Server.csproj'])put(rel);
  for(let i=0;i<101;i++)put('server/fixture-'+i+'.cs');
  git('add','.');git('commit','-m','fixture');
  run({source,git,put,root:path.join(base,'primary'),coldRoot:path.join(base,'cold'),evidence:path.join(base,'evidence')});
 }finally{fs.rmSync(base,{recursive:true,force:true});}
}
test('clean HEAD is recorded and two fresh isolated source copies exclude untracked artifacts',()=>fixture(f=>{
 f.put('server/bin/Release/untracked.dll');
 const info=stageNativeSources(f.source,f.root,f.coldRoot);assert.equal(info.head,f.git('rev-parse','HEAD'));assert.equal(info.trackedSourceFiles,109);
 for(const root of [f.root,f.coldRoot]){assert.ok(fs.existsSync(path.join(root,'server/NSP.Portfolio.Server.csproj')));assert.ok(!fs.existsSync(path.join(root,'server/bin')));assert.ok(!fs.existsSync(path.join(root,'server/obj')));}
 fs.writeFileSync(path.join(f.root,'server/fixture-0.cs'),'changed');assert.equal(fs.readFileSync(path.join(f.coldRoot,'server/fixture-0.cs'),'utf8'),'server/fixture-0.cs');
}));
test('dirty tracked source and staged changes cannot qualify an arbitrary worktree as HEAD',()=>fixture(f=>{
 f.put('server/fixture-0.cs','dirty');assert.throws(()=>stageNativeSources(f.source,f.root,f.coldRoot),/clean tracked checkout/);assert.ok(!fs.existsSync(f.root));
 f.git('add','server/fixture-0.cs');assert.throws(()=>stageNativeSources(f.source,f.root,f.coldRoot),/clean tracked checkout/);
}));
test('tracked bin output is rejected rather than starting a falsely cold fixture',()=>fixture(f=>{
 f.put('server/bin/Release/old.dll');f.git('add','.');f.git('commit','-m','tracked output');
 assert.throws(()=>stageNativeSources(f.source,f.root,f.coldRoot),/Tracked generated Build artifact/);
}));
test('evidence destination must be new, absolute and outside the checkout',()=>fixture(f=>{
 validateEvidenceDestination(f.source,f.evidence);
 for(const dest of ['relative',f.source,path.join(f.source,'evidence')])assert.throws(()=>validateEvidenceDestination(f.source,dest));
 fs.mkdirSync(f.evidence);assert.throws(()=>validateEvidenceDestination(f.source,f.evidence));
}));
test('expected failures require both a positive process exit code and matching diagnostic',()=>{
 const invoke=(code)=>spawnSync(process.execPath,['-e',code],{encoding:'utf8'});
 const failed=invoke('console.error("expected failure");process.exit(1)');
 assertExpectedOutcome('negative',failed,failed.stderr,{reject:true,match:/expected failure/});
 const success=invoke('console.log("expected failure")');
 assert.throws(()=>assertExpectedOutcome('negative',success,success.stdout,{reject:true,match:/expected failure/}),/must fail/);
 assert.throws(()=>assertExpectedOutcome('negative',{status:null,signal:'SIGTERM'},'expected failure',{reject:true,match:/expected failure/}),/exit code/);
 assert.throws(()=>assertExpectedOutcome('negative',failed,'wrong diagnostic',{reject:true,match:/expected failure/}));
 assertExpectedOutcome('positive',success,success.stdout,{match:/expected failure/});
});
test('staging reads committed bytes even when assume-unchanged hides worktree edits',()=>fixture(f=>{
 const relative='server/fixture-0.cs';
 f.git('update-index','--assume-unchanged',relative);f.put(relative,'hidden replacement');
 assert.equal(f.git('status','--porcelain=v1','--untracked-files=no'),'');
 const info=stageNativeSources(f.source,f.root,f.coldRoot);
 assert.equal(info.head,f.git('rev-parse','HEAD'));
 for(const root of [f.root,f.coldRoot])assert.equal(fs.readFileSync(path.join(root,relative),'utf8'),relative);
}));
test('staging reads committed bytes even when skip-worktree hides worktree edits',()=>fixture(f=>{
 const relative='server/fixture-1.cs';
 f.git('update-index','--skip-worktree',relative);f.put(relative,'hidden replacement');
 assert.equal(f.git('status','--porcelain=v1','--untracked-files=no'),'');
 const info=stageNativeSources(f.source,f.root,f.coldRoot);
 assert.equal(info.head,f.git('rev-parse','HEAD'));
 for(const root of [f.root,f.coldRoot])assert.equal(fs.readFileSync(path.join(root,relative),'utf8'),relative);
}));
test('evidence directory cannot alias the source checkout through an existing directory link',()=>fixture(f=>{
 const alias=path.join(path.dirname(f.source),'alias');
 fs.symlinkSync(f.source,alias,process.platform==='win32'?'junction':'dir');
 assert.throws(()=>validateEvidenceDestination(f.source,path.join(alias,'missing-parent','evidence')),/outside source checkout/);
}));
test('native staging copies only project-declared catalogue assets as exact tracked bytes',()=>fixture(f=>{
 const project='server/NSP.Portfolio.Server.csproj';
 const linked='Portfolio Instruction/assets/selected-cover.webp';
 const unlinked='Portfolio Instruction/assets/unreferenced-cover.webp';
 f.put(project,'<Project><ItemGroup><EmbeddedResource Include="../'+linked+'" LogicalName="NSP.Portfolio.Server.WorkCatalogueImage.selected-cover.webp" /></ItemGroup></Project>');
 const bytes=Buffer.from([0x52,0x49,0x46,0x46,0,0x80,0xff]);
 f.put(linked,bytes);f.put(unlinked,'not referenced');
 f.git('add','.');f.git('commit','-m','declared catalogue asset');
 const staged=stageNativeSources(f.source,f.root,f.coldRoot);
 assert.equal(staged.trackedSourceFiles,110);
 for(const dir of [f.root,f.coldRoot]){
  assert.deepEqual(fs.readFileSync(path.join(dir,linked)),bytes);
  assert.ok(!fs.existsSync(path.join(dir,unlinked)));
 }
}));
test('missing declared catalogue asset fails before writing either staged checkout',()=>fixture(f=>{
 const project='server/NSP.Portfolio.Server.csproj';
 f.put(project,'<Project><EmbeddedResource Include="../Portfolio Instruction/assets/missing.webp" /></Project>');
 f.git('add','.');f.git('commit','-m','missing catalogue asset');
 assert.throws(()=>stageNativeSources(f.source,f.root,f.coldRoot),/Missing tracked release input: Portfolio Instruction\/assets\/missing\.webp/);
 assert.ok(!fs.existsSync(f.root));assert.ok(!fs.existsSync(f.coldRoot));
}));
