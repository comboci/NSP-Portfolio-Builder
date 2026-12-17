'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const project='server/NSP.Portfolio.Server.csproj';
const linked=new Set(['global.json','deployment.manifest.json','Portfolio Instruction/feature.js','Portfolio Instruction/feature.json','Portfolio Instruction/SECTIONS_STRUCTURE.json','docs/map-sources/iran-provinces.vector.json','docs/map-sources/world-countries.vector.json']);
function git(source,args,encoding='utf8'){return execFileSync('git',['--no-replace-objects',...args],{cwd:source,encoding,windowsHide:true,maxBuffer:16*1024*1024});}
function cleanHead(source){
 const head=git(source,['rev-parse','--verify','HEAD']).trim();
 assert.match(head,/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/,'Expected Git HEAD object ID');
 assert.equal(git(source,['status','--porcelain=v1','-z','--untracked-files=no']),'','Native qualification requires a clean tracked checkout');
 return head;
}
function stageNativeSources(source,root,coldRoot){
 const head=cleanHead(source);
 // Git status may intentionally hide assume-unchanged or skip-worktree edits.
 // Stage canonical committed blob bytes, never bytes from the mutable worktree.
 const entries=git(source,['ls-tree','-r','-z','--full-tree',head]).split('\0').filter(Boolean).map(row=>{
  const tab=row.indexOf('\t');assert.ok(tab>0,'Invalid Git tree entry');
  const [mode,type,oid]=row.slice(0,tab).split(' '),rel=row.slice(tab+1);
  return {mode,type,oid,rel};
 });
 const declaration=entries.find(entry=>entry.rel===project);
 assert.ok(declaration&&declaration.type==='blob'&&['100644','100755'].includes(declaration.mode),'Expected tracked server project');
 const projectText=git(source,['cat-file','blob',declaration.oid]);
 // The exact committed project owns the finite catalogue resource list.
 // Include declared images only; the working tree and other catalogue files are not fixture inputs.
 const catalogue=[...projectText.matchAll(/<EmbeddedResource\s+Include="\.\.\/(Portfolio Instruction\/assets\/[A-Za-z0-9][A-Za-z0-9._-]*\.webp)"(?=\s|\/?>)/g)].map(entry=>entry[1]);
 assert.equal(new Set(catalogue).size,catalogue.length,'Duplicate declared catalogue asset');
 const required=new Set([...linked,...catalogue]);
 const chosen=entries.filter(entry=>required.has(entry.rel)||entry.rel.startsWith('server/'));
 const paths=chosen.map(entry=>entry.rel);
 assert.ok(paths.includes(project)&&paths.length>100,'Expected tracked source tree');
 const tracked=new Set(paths);
 for(const rel of required)assert.ok(tracked.has(rel),'Missing tracked release input: '+rel);
 assert.ok(!fs.existsSync(root)&&!fs.existsSync(coldRoot),'Fresh isolated source roots required');
 for(const {mode,type,oid,rel} of chosen){
  assert.ok(!/^server\/(?:bin|obj)\//i.test(rel),'Tracked generated Build artifact: '+rel);
  assert.ok(type==='blob'&&['100644','100755'].includes(mode),'Non-plain source file: '+rel);
  assert.ok(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid),'Invalid Git blob identity: '+rel);
  assert.ok(rel.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!/[\\:\x00-\x1f]/.test(part)),'Unsafe Git source path: '+rel);
 }
 for(const {mode,oid,rel} of chosen){
  const to=path.join(root,rel),data=git(source,['cat-file','blob',oid],null);
  fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data,{flag:'wx',mode:mode==='100755'?0o755:0o644});
 }
 assert.equal(cleanHead(source),head,'Source HEAD changed during fixture staging');
 fs.cpSync(root,coldRoot,{recursive:true,errorOnExist:true,force:false});
 return {head,trackedSourceFiles:paths.length};
}
function validateEvidenceDestination(source,destination){
 if(!destination)return;
 assert.ok(path.isAbsolute(destination)&&!destination.split(/[\\/]/).includes('..'),'new absolute evidence folder required');
 const outside=(base,child)=>{const rel=path.relative(base,child);return rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel);};
 assert.ok(outside(source,destination),'Evidence folder must be outside source checkout');
 // Resolve the closest existing parent, including directory links/junctions.
 // A new leaf under an alias of the checkout is not an external destination.
 let parent=path.resolve(destination),missing=[];
 for(;;){
  try{fs.lstatSync(parent);break;}
  catch(error){if(error.code!=='ENOENT')throw error;}
  const next=path.dirname(parent);assert.notEqual(next,parent,'Missing evidence filesystem root');
  missing.unshift(path.basename(parent));parent=next;
 }
 assert.ok(missing.length>0&&fs.statSync(parent).isDirectory(),'new absolute evidence folder required');
 const physical=path.join(fs.realpathSync.native(parent),...missing);
 assert.ok(outside(fs.realpathSync.native(source),physical),'Evidence folder must be outside source checkout');
}
function assertExpectedOutcome(label,result,log,{reject,match}={}){
 assert.ifError(result.error);
 assert.ok(Number.isInteger(result.status)&&result.signal==null,label+' must terminate with an exit code, not a signal');
 if(reject){assert.ok(result.status>0,label+' must fail');assert.match(log,match,label);}
 else{assert.equal(result.status,0,label+': '+log.slice(-6000));if(match)assert.match(log,match,label);}
}
module.exports={stageNativeSources,validateEvidenceDestination,assertExpectedOutcome};
