'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const pattern=/<!-- NSP:include ([^\r\n]+?) -->/g;
const modulePath=/^parts\/(?:scripts\/[a-z0-9-]+\.js|styles\/[a-z0-9-]+\.css|data\/[a-z0-9-]+\.json)$/;
const maps={'@world-map':'world-countries.vector.json','@iran-map':'iran-provinces.vector.json'};
// Explicit, owner-bound source composition; no free-form recursive includes.
const scopedFragments=Object.freeze({
 'parts/scripts/app-bootstrap.js':Object.freeze(['parts/fragments/workspace-model.js']),
 'parts/scripts/editor-engine.js':Object.freeze(['parts/fragments/editor-inspector.js','parts/fragments/editor-pointer.js']),
 'parts/scripts/v265-repository-projects.js':Object.freeze(['repository-bridge.js'])
});
const aliases=Object.freeze({'@sha256-http':'sha256-http.js','@storage-bridge':'storage-bridge.js'});
const composePattern=/^\/\/ NSP:compose ([^\r\n]+)\n/gm;
const versionToken='@@NSP_BROWSER_VERSION@@';
const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
function readEditorPart(sourceRoot,ref){
 if(!modulePath.test(ref))throw Error('Invalid editor include: '+ref);
 const editor=path.join(sourceRoot,'server','Editor'),source=read(path.join(editor,ref));
 const expected=scopedFragments[ref]||[];
 const actual=[...source.matchAll(composePattern)].map(m=>m[1]);
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Invalid scoped composition: '+ref);
 const result=source.replace(composePattern,(_,part)=>read(path.join(editor,part)));
 if(result.includes('// NSP:compose'))throw Error('Unresolved scoped composition: '+ref);
 return result;
}
function bindVersion(template,sourceRoot){
 if(!template.includes(versionToken))return template; // small test fixtures
 const version=JSON.parse(read(path.join(sourceRoot,'deployment.manifest.json'))).version;
 const match=typeof version==='string'&&/^([1-9]\d*)\.0\.0$/.exec(version);
 if(!match||!Number.isSafeInteger(Number(match[1]))||Number(match[1])<355||Number(match[1])>2147483647||template.split(versionToken).length!==4)
  throw Error('Invalid editor release version contract.');
 return template.replaceAll(versionToken,match[1]);
}
function assembleEditor(sourceRoot=root){
 const editor=path.join(sourceRoot,'server','Editor'),seen=new Set();
 const template=bindVersion(read(path.join(editor,'portfolio-editor.html.in')),sourceRoot);
 const result=template.replace(pattern,(_,ref)=>{
  if(seen.has(ref))throw Error('Duplicate editor include: '+ref);seen.add(ref);
  if(Object.hasOwn(maps,ref)){
   const data=fs.readFileSync(path.join(sourceRoot,'docs','map-sources',maps[ref]));
   if(!data.length)throw Error('Empty map asset: '+ref);
   return JSON.stringify({external:true,kind:ref==='@iran-map'?'iran':'world',sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length});
  }
  if(Object.hasOwn(aliases,ref))return read(path.join(editor,aliases[ref]));
  return readEditorPart(sourceRoot,ref);
 });
 if(!seen.size||result.includes('<!-- NSP:include')||result.includes('// NSP:compose')||result.includes(versionToken))throw Error('Missing or unresolved editor includes');
 return result;
}
module.exports={assembleEditor,readEditorPart,scopedFragments};
if(require.main===module){
 const args=process.argv.slice(2),html=assembleEditor();
 const sha=createHash('sha256').update(html,'utf8').digest('hex');
 if(args.length===2&&args[0]==='--expect-sha256'){
  if(sha!==args[1])throw Error('Assembled editor SHA256 mismatch: '+sha);
 }else if(args.length!==0)throw Error('Usage: node server/Editor/assemble-editor.cjs [--expect-sha256 HASH]');
 console.log(JSON.stringify({bytes:Buffer.byteLength(html,'utf8'),sha256:sha}));
}
