'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const project='server/NSP.Portfolio.Server.csproj';
const linked=new Set(['global.json','deployment.manifest.json','Portfolio Instruction/feature.js','Portfolio Instruction/feature.json','Portfolio Instruction/SECTIONS_STRUCTURE.json','docs/map-sources/iran-provinces.vector.json','docs/map-sources/world-countries.vector.json']);
function git(source,args){return execFileSync('git',args,{cwd:source,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});}
function cleanHead(source){
 const head=git(source,['rev-parse','--verify','HEAD']).trim();
 assert.match(head,/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,'Expected Git HEAD object ID');
 assert.equal(git(source,['status','--porcelain=v1','-z','--untracked-files=no']),'','Native qualification requires a clean tracked checkout');
 return head;
}
function stageNativeSources(source,root,coldRoot){
 const head=cleanHead(source);
 const tracked=git(source,['ls-files','-z']).split('\0').filter(Boolean);
 const paths=tracked.filter(rel=>linked.has(rel)||rel.startsWith('server/'));
 assert.ok(paths.includes(project)&&paths.length>100,'Expected tracked source tree');
 assert.ok([...linked].every(rel=>paths.includes(rel)),'Missing tracked release input');
 assert.ok(!fs.existsSync(root)&&!fs.existsSync(coldRoot),'Fresh isolated source roots required');
 for(const rel of paths){
  assert.ok(!/^server\/(?:bin|obj)\//i.test(rel),'Tracked generated Build artifact: '+rel);
  const from=path.join(source,rel),to=path.join(root,rel);assert.ok(fs.lstatSync(from).isFile(),'Non-plain source file: '+rel);
  fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);
 }
 assert.equal(cleanHead(source),head,'Source HEAD changed during fixture staging');
 fs.cpSync(root,coldRoot,{recursive:true,errorOnExist:true,force:false});
 return {head,trackedSourceFiles:paths.length};
}
function validateEvidenceDestination(source,destination){
 if(!destination)return;
 assert.ok(path.isAbsolute(destination)&&!fs.existsSync(destination),'new absolute evidence folder required');
 const rel=path.relative(source,destination);
 assert.ok(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'Evidence folder must be outside source checkout');
}
function assertExpectedOutcome(label,result,log,{reject,match}={}){
 assert.ifError(result.error);
 assert.ok(Number.isInteger(result.status)&&result.signal==null,label+' must terminate with an exit code, not a signal');
 if(reject){assert.ok(result.status>0,label+' must fail');assert.match(log,match,label);}
 else{assert.equal(result.status,0,label+': '+log.slice(-6000));if(match)assert.match(log,match,label);}
}
module.exports={stageNativeSources,validateEvidenceDestination,assertExpectedOutcome};
