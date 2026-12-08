'use strict';
// Isolated transport test, no production DB and no customer data.
// Optional real archives: node server/tests/mig009-zip.cjs file1.zip file2.zip
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const zlib=require('node:zlib');
const root=process.env.NSP_TEST_API_ROOT||'http://127.0.0.1:5098/api/';
const endpoint=root+'v1/transport/zip/import';
const project={app:'NSP Portfolio Builder',kind:'NSP-Project-Backup',schemaVersion:2,project:{name:'Fixture',data:{portfolios:[]}}};
const payload=Buffer.from(JSON.stringify(project));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=','base64');
// ZIP32 STORE/DEFLATE writer with optional deliberately invalid metadata.
function zip(entries,deflate=false){
 const locals=[],centrals=[];let offset=0,centralLength=0;
 for(const [name,value,options={}] of entries){
  const n=Buffer.from(name),raw=Buffer.from(value),compressed=deflate?zlib.deflateRawSync(raw):raw;
  const method=deflate?8:0,crc=(zlib.crc32(raw)^(options.badCrc?1:0))>>>0;
  const flags=0x800|(options.encrypted?1:0);
  const l=Buffer.alloc(30);l.writeUInt32LE(0x04034b50,0);l.writeUInt16LE(20,4);l.writeUInt16LE(flags,6);l.writeUInt16LE(method,8);
  l.writeUInt32LE(crc,14);l.writeUInt32LE(compressed.length,18);l.writeUInt32LE(raw.length,22);l.writeUInt16LE(n.length,26);
  const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(0x314,4);c.writeUInt16LE(20,6);c.writeUInt16LE(flags,8);c.writeUInt16LE(method,10);
  c.writeUInt32LE(crc,16);c.writeUInt32LE(compressed.length,20);c.writeUInt32LE(raw.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(options.symlink?0xa1ff0000:0x81a40000,38);c.writeUInt32LE(offset,42);
  locals.push(l,n,compressed);centrals.push(c,n);offset+=l.length+n.length+compressed.length;centralLength+=c.length+n.length;
 }
 const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(entries.length,8);e.writeUInt16LE(entries.length,10);e.writeUInt32LE(centralLength,12);e.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,...centrals,e]);
}
const core=[['project file/Fixture/project.json',payload],['Image/test.png',png]];
const fa=[['Preview/overview-fa.jpg',png],['Preview/page-1.png',png],['validation-fa.json','{}'],['README-FA.md','notes']];
const master=[['Builder-Update/index.html','<script>throw Error("must never execute")</script>'],['Builder-Update/README-FA.txt','notes'],['conversion-report.json','{}'],['Preview/comparison.png',png],['Preview/page-2.png',png],['README-FA.md','notes'],['SCALE-FIX-FA.txt','notes'],['static-validation.json','{}'],['transport-validation.json','{}']];
async function send(bytes,expected){
 const response=await fetch(endpoint,{method:'POST',headers:{'X-NSP-Write':'1','Content-Type':'application/zip'},body:bytes});
 const body=await response.text();assert.equal(response.status,expected,body.slice(0,250));
 return JSON.parse(body);
}
async function reject(entries,message,deflate=false){
 const bad=await send(zip(entries,deflate),400);
 assert.equal(bad.error,'INVALID_ZIP');assert.match(bad.message,message);
}
async function testClientError(){
 const bridge=fs.readFileSync(path.join(__dirname,'../Editor/repository-bridge.js'),'utf8');
 const end=bridge.indexOf('function showServerZipError(');assert.ok(end>0);
 const sandbox={fetch:async()=>new Response(JSON.stringify({error:'INVALID_ZIP',message:'Unexpected file: example.txt'}),{status:400,headers:{'Content-Type':'application/json'}})};
 vm.createContext(sandbox);vm.runInContext(bridge.slice(0,end),sandbox);
 await assert.rejects(()=>sandbox.serverZipRequest('import',new Uint8Array(), 'application/zip'),/HTTP 400.*Unexpected file: example\.txt/);
 sandbox.fetch=async()=>new Response('<html>proxy error</html>',{status:502,headers:{'Content-Type':'text/html'}});
 await assert.rejects(()=>sandbox.serverZipRequest('import',new Uint8Array()),e=>e.message.includes('HTTP 502')&&!e.message.includes('<html>'));
}
(async()=>{
 await testClientError();
 for(const [entries,ignored,deflate] of [[core,0,false],[[...core,...fa],fa.length,true],[[...master,...core],master.length,false],[[...core,['README.txt','']],1,false]]){
  const r=await send(zip(entries,deflate),200);
  assert.equal(r.projectJson,payload.toString());assert.deepEqual(r.images,{'test.png':png.toString('base64')});
  assert.equal(r.entryCount,2);assert.equal(r.ignoredEntryCount,ignored);
  assert.equal(r.expandedBytes,entries.reduce((a,x)=>a+Buffer.byteLength(x[1]),0));
 }
 await reject([...core,['unexpected.exe','x']],/Unexpected file/);
 await reject([...core,['Preview/../escape.png',png]],/Unsafe or duplicate/);
 await reject([...core,['Preview/page-1.png',png],['preview/PAGE-1.PNG',png]],/Unsafe or duplicate/);
 await reject([...core,['Preview/link.png','target',{symlink:true}]],/Unsafe or duplicate/);
 await reject([...core,['README-FA.md','bad',{badCrc:true}]],/CRC\/length mismatch/);
 await reject([...core,['README-FA.md','secret',{encrypted:true}]],/Invalid ZIP entry/);
 await reject([...core,['project.json',payload]],/Multiple project.json/);
 await reject([['Image/test.png',png],...fa],/Missing project.json/);
 await reject([...core,['README-FA.md',Buffer.alloc(24*1024*1024+1)]],/Invalid ZIP entry/,true);
 await reject([...core,...[1,2,3,4].map(i=>['Preview/large-'+i+'.png',Buffer.alloc(21*1024*1024)])],/Expanded ZIP exceeds limit/,true);
 for(const filename of process.argv.slice(2)){
  const r=await send(fs.readFileSync(filename),200);const data=JSON.parse(r.projectJson);
  assert.equal(Object.keys(r.images).length,data.manifest.imageCount);
  assert.equal(data.project.data.portfolios.reduce((a,p)=>a+p.pages.length,0),data.manifest.pageCount);
  console.log('PASS original package:',path.basename(filename),r.entryCount,'core entries,',r.ignoredEntryCount,'sidecars');
 }
 console.log('PASS legacy ZIP sidecars, STORE/DEFLATE, unchanged JSON/assets, CRC/path/size/security and detailed HTTP errors');
})().catch(e=>{console.error(e);process.exitCode=1;});
