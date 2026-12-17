'use strict';
// Manual CI-only qualification; disposable tracked-source copy, no application
// host, IIS, SQLite/SQL Server or deployment. The only invocation of the app
// is the explicit offline --verify-artifact command.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {stageNativeSources,validateEvidenceDestination,assertExpectedOutcome}=require('./native-build-fixture.cjs');
const {verifyPublishedArtifacts}=require('./verify-publish-artifacts.cjs');
const {verifyEvidence,sha,app}=require('./build-evidence.cjs');
assert.equal(process.env.NSP_NATIVE_BUILD_FIXTURE,'isolated-ci','Explicit disposable build fixture required');
const source=path.resolve(__dirname,'..');
const destination=process.env.NSP_NATIVE_BUILD_EVIDENCE_OUT;
validateEvidenceDestination(source,destination);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pfb-native-build-')),root=path.join(temp,'source'),coldRoot=path.join(temp,'cold-source');
const env={...process.env,DOTNET_NOLOGO:'1',DOTNET_CLI_UI_LANGUAGE:'en-US',DOTNET_CLI_TELEMETRY_OPTOUT:'1'};
const project='server/NSP.Portfolio.Server.csproj';
const build=path.join(root,'server/bin/Release/net10.0');
const marker=path.join(root,'server/obj/portfolio-editor/Release/net10.0/portable/ManagedIdentity.g.cs');
const html=path.join(path.dirname(marker),'index.html');
const output=path.join(temp,'evidence');fs.mkdirSync(output);
const report={status:'FAIL',scope:'isolated native .NET build/publish, no host/DB/IIS',steps:[]};
let index=0;
function run(label,args,{reject,match,cwd=root}={}){
 const start=performance.now();
 const result=spawnSync('dotnet',args,{cwd,env,encoding:'utf8',timeout:240000,maxBuffer:32*1024*1024,windowsHide:true});
 const log=(result.stdout||'')+'\n'+(result.stderr||'');fs.writeFileSync(path.join(output,String(++index).padStart(2,'0')+'.log'),log);
 const step={label,args,fixture:cwd===coldRoot?'cold-publish':'build-matrix',status:result.status,signal:result.signal,error:result.error?.message,expected:reject?'nonzero':'zero',outcome:'FAIL',elapsedMs:performance.now()-start};
 report.steps.push(step);
 assertExpectedOutcome(label,result,log,{reject,match});
 step.outcome='PASS';
 return log;
}
const fileHash=file=>sha(fs.readFileSync(file));
function changePreservingTime(file,text){
 const stat=fs.statSync(file);fs.appendFileSync(file,text);fs.utimesSync(file,stat.atime,stat.mtime);
}
function offline(dir,reject=false,cwd=root){
 return run('offline artifact check',[path.join(dir,app+'.dll'),'--verify-artifact'],reject?{reject:true,cwd,match:/Release artifact bytes differ|InvalidDataException|FileNotFoundException/}:{cwd,match:/ARTIFACT_BYTES_VERIFIED/});
}
try{
 const staged=stageNativeSources(source,root,coldRoot);
 report.sourceCommit=staged.head;report.trackedSourceFiles=staged.trackedSourceFiles;
 const version=JSON.parse(fs.readFileSync(path.join(root,'deployment.manifest.json'),'utf8')).version;
 run('SDK',['--version'],{match:/^10\.0\.\d+/m});
 // Independent normal Publish: no prior restore/build or bin/obj in this
 // checkout. The SDK owns its restore and compile, just as GWD does.
 const coldPublish=path.join(temp,'cold-standard-publish');
 run('cold standard publish',['publish',project,'-c','Release','-o',coldPublish,'-v:normal'],
  {cwd:coldRoot,match:/\[PFB ARTIFACT\] PUBLISH_VERIFIED/});
 offline(coldPublish,false,coldRoot);verifyPublishedArtifacts(coldRoot,coldPublish);
 run('restore',['restore',project]);
 const args=['build',project,'-c','Release','--no-restore','-warnaserror','-v:normal'];
 run('cold build',args,{match:/\[PFB ARTIFACT\] BUILD_VERIFIED/});
 const cold=verifyEvidence(build,version),dll=path.join(build,app+'.dll');
 const stable={dll:fileHash(dll),marker:fileHash(marker),markerTime:fs.statSync(marker).mtimeMs,htmlTime:fs.statSync(html).mtimeMs};
 const warm=run('unchanged build',args,{match:/\[PFB EDITOR\] CACHE_HIT/});
 assert.match(warm,/Skipping target "CoreCompile" because all output files are up-to-date/);
 assert.equal(fileHash(dll),stable.dll);assert.equal(fileHash(marker),stable.marker);
 assert.equal(fs.statSync(marker).mtimeMs,stable.markerTime);assert.equal(fs.statSync(html).mtimeMs,stable.htmlTime);
 const unchanged=path.join(temp,'unchanged-publish');
 run('unchanged no-build publish',['publish',project,'-c','Release','--no-build','-o',unchanged],{match:/\[PFB ARTIFACT\] PUBLISH_VERIFIED/});
 offline(unchanged);verifyPublishedArtifacts(root,unchanged);
 // Editor-only mutation retains the actual managed binary, but no-build
 // cannot silently produce a mixed release from a previous build.
 const css=path.join(root,'server/Editor/parts/styles/base.css');
 changePreservingTime(css,'\n/* AUD11 disposable editor change */\n');
 run('reject changed editor on no-build',['publish',project,'-c','Release','--no-build','-o',path.join(temp,'rejected-editor')],
   // The frontend verification can reject a changed editor input before
  // the legacy assembly verifier; either must refuse a mixed release.
  {reject:true,match:/Portfolio frontend source\/assets differ\. A normal source build is required; no restore or build was attempted\.|No-build publish requires the exact prior editor assembly/});
 const editorPublish=path.join(temp,'editor-publish');
 const editorLog=run('native editor-only publish',['publish',project,'-c','Release','--no-restore','-o',editorPublish,'-v:normal'],
  {match:/\[PFB ARTIFACT\] PUBLISH_VERIFIED/});
 assert.match(editorLog,/\[PFB EDITOR\] ASSEMBLED/);
 assert.match(editorLog,/Skipping target "CoreCompile" because all output files are up-to-date/);
 assert.equal(fileHash(dll),stable.dll);assert.equal(fileHash(marker),stable.marker);
 const editor=verifyEvidence(editorPublish,version);assert.notEqual(editor.editor,cold.editor);assert.equal(editor.managed,cold.managed);
 offline(editorPublish);verifyPublishedArtifacts(root,editorPublish);
 // A preserved-timestamp C# edit must change the authored managed marker
 // and actual DLL metadata, not be accepted under an old same-version binary.
 changePreservingTime(path.join(root,'server/Program.cs'),'\n// AUD11 disposable managed change\n');
 run('reject changed managed inputs on no-build',['publish',project,'-c','Release','--no-build','-o',path.join(temp,'rejected-managed')],
  {reject:true,match:/No-build publish has changed\/missing managed inputs/});
 run('managed rebuild',args,{match:/\[PFB MANAGED\] INPUTS_CHANGED/});
 assert.notEqual(fileHash(dll),stable.dll);
 const fresh=path.join(temp,'managed-publish');
 run('fresh no-build publish',['publish',project,'-c','Release','--no-build','-o',fresh],{match:/\[PFB ARTIFACT\] PUBLISH_VERIFIED/});
 const current=verifyEvidence(fresh,version);assert.notEqual(current.managed,cold.managed);
 offline(fresh);verifyPublishedArtifacts(root,fresh);
 const catalogue=path.join(root,'Portfolio Instruction/feature.json');
 changePreservingTime(catalogue,'\n ');
 run('reject changed linked bytes on no-build',['publish',project,'-c','Release','--no-build','-o',path.join(temp,'rejected-linked')],
  {reject:true,match:/Portfolio frontend source\/assets differ\. A normal source build is required; no restore or build was attempted\.|Native SDK copied stale or different bytes|Prior build evidence differs/});
 // No false acceptance of a corrupted publish, even if length/time match.
 const asset=path.join(fresh,'EditorSource/maps/world-countries.vector.json'),stat=fs.statSync(asset),bytes=fs.readFileSync(asset);
 bytes[0]^=1;fs.writeFileSync(asset,bytes);fs.utimesSync(asset,stat.atime,stat.mtime);
 offline(fresh,true);assert.throws(()=>verifyEvidence(fresh,version),/SHA-256 differs/);
 report.status='PASS';
}catch(error){report.error=String(error?.stack||error);console.error(report.error);process.exitCode=1;}
finally{
 try{
  fs.writeFileSync(path.join(output,'result.json'),JSON.stringify(report,null,2)+'\n');
  if(destination){validateEvidenceDestination(source,destination);fs.cpSync(output,destination,{recursive:true,errorOnExist:true,force:false});}
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
if(report.status==='PASS')console.log('PFB_AUD11 '+JSON.stringify(report));
