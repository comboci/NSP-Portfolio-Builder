'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const pattern=/<!-- NSP:include ([^\r\n]+?) -->/g;
const modulePath=/^parts\/(?:scripts\/[a-z0-9-]+\.js|styles\/[a-z0-9-]+\.css|data\/[a-z0-9-]+\.json)$/;
const maps={'@world-map':'world-countries.vector.json','@iran-map':'iran-provinces.vector.json'};
function assembleEditor(sourceRoot=root){
 const editor=path.join(sourceRoot,'server','Editor'),seen=new Set();
 const read=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
 const template=read(path.join(editor,'portfolio-editor.html.in'));
 const result=template.replace(pattern,(_,ref)=>{
  if(seen.has(ref))throw Error('Duplicate editor include: '+ref);seen.add(ref);
  if(Object.hasOwn(maps,ref)){
   const data=fs.readFileSync(path.join(sourceRoot,'docs','map-sources',maps[ref]));
   if(!data.length)throw Error('Empty map asset: '+ref);
   return JSON.stringify({external:true,kind:ref==='@iran-map'?'iran':'world',sha256:createHash('sha256').update(data).digest('hex'),bytes:data.length});
  }
  if(!modulePath.test(ref))throw Error('Invalid editor include: '+ref);
  return read(path.join(editor,ref));
 });
 if(!seen.size||result.includes('<!-- NSP:include'))throw Error('Missing or unresolved editor includes');
 return result;
}
module.exports={assembleEditor};
if(require.main===module){
 const args=process.argv.slice(2),html=assembleEditor();
 const sha=createHash('sha256').update(html,'utf8').digest('hex');
 if(args.length===2&&args[0]==='--expect-sha256'){
  if(sha!==args[1])throw Error('Assembled editor SHA256 mismatch: '+sha);
 }else if(args.length!==0)throw Error('Usage: node server/Editor/assemble-editor.cjs [--expect-sha256 HASH]');
 console.log(JSON.stringify({bytes:Buffer.byteLength(html,'utf8'),sha256:sha}));
}
