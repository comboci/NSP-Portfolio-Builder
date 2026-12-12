'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const {createHash}=require('node:crypto');
const path=require('node:path');
const root=process.env.NSP_TEST_API_ROOT||'http://127.0.0.1:5098/api/';
const sqlite=process.env.Portfolio__DatabaseProvider==='SQLite';
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=';
const page=(id,title)=>({id,title,visualObjects:[]});
function project(id,title){const pages=[page('g1',title),page('g2','unchanged')];return {activeWorkspaceId:id,activeWorkspaceName:id,activePortfolioId:'f1',portfolios:[{id:'f1',name:'portfolio',pages}],pages,imageLibrary:[{id:'img',src:image}],customComponents:[]};}
const first=project('p1','original'),other=project('p2','other');
first.projectWorkspaces=[{id:'p2',name:'p2',data:other}];first.globalImageLibrary=[{id:'global',src:image}];
async function http(route,method='GET',body=null,expected=200){
 const init={method,headers:{}};
 if(method!=='GET')init.headers['X-NSP-Write']='1';
 if(body!==null){if(body instanceof FormData)init.body=body;else if(body instanceof Uint8Array){init.body=body;init.headers['Content-Type']='application/zip';}else{init.body=JSON.stringify(body);init.headers['Content-Type']='application/json';}}
 const response=await fetch(root+route,init);const contentType=response.headers.get('content-type')||'';
 if(response.status!==expected)throw Error(route+' expected '+expected+' got '+response.status+': '+(await response.text()).slice(0,500));
 return contentType.includes('application/zip')?new Uint8Array(await response.arrayBuffer()):contentType.includes('json')?await response.json():await response.text();
}
function sql(query){
 if(sqlite){
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(path.join(process.env.Portfolio__DataRoot,'database','Portfolio.db'),{readOnly:true});
  try {const row=db.prepare(query.replace(/^SET NOCOUNT ON; /,'').replaceAll('dbo.','')).get();return String(Object.values(row)[0]);}finally{db.close();}
 }
 return execFileSync('docker',['exec',process.env.SQL_CI_CONTAINER,'/opt/mssql-tools18/bin/sqlcmd','-S','localhost','-U','sa','-P',process.env.SQL_CI_PASSWORD,'-C','-b','-d','NSPPortfolioCi','-h','-1','-W','-Q',query],{encoding:'utf8'}).trim();
}
(async()=>{
 let ready=false;
 for(let i=0;i<90;i++){try{const health=await http('health');if(health.schema===3&&health.databaseProvider===(sqlite?'SQLite':'SqlServer')){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,1000));}
 assert.ok(ready,'SQL health schema 3');
 assert.equal((await http('v1/workspace')).exists,false);
 assert.equal((await http('v1/workspace','PUT',{expectedRevision:0,payload:JSON.stringify(first)})).revision,1);
 assert.equal(JSON.parse((await http('v1/workspace')).payload).globalImageLibrary[0].src,image);
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_Asset"),/^1$/);
 assert.match(sql("SET NOCOUNT ON; SELECT CASE WHEN Payload LIKE '%$nspStoredImageV3%' AND Payload NOT LIKE '%data:image/png;base64,iVBOR%' THEN 1 ELSE 0 END FROM dbo.PB_Workspace"),/^1$/);
 const assetRoot=path.join(process.env.Portfolio__DataRoot,'assets');
 const pngFiles=()=>fs.readdirSync(assetRoot,{recursive:true}).filter(x=>String(x).endsWith('.png'));
 const files=pngFiles();assert.equal(files.length,1);
 const original=Buffer.from(image.split(',')[1],'base64');
 const digest=createHash('sha256').update(original).digest('hex');
 const assetFile=path.join(assetRoot,digest.slice(0,2),digest+'.png');
 const assetForm=(project,bytes)=>{const f=new FormData();f.append('projectId',project);f.append('file',new Blob([bytes],{type:'image/png'}),'fixture.png');return f;};
 const unseen=Buffer.concat([original,Buffer.from([0])]);
 await http('v1/assets','POST',assetForm('missing',unseen),404);
 await http('v1/assets','POST',assetForm('P1',unseen),404);
 assert.deepEqual(pngFiles(),files,'rejected owner must not create physical assets');
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_Asset"),/^1$/);
 const registered=await http('v1/assets','POST',assetForm('p1',original));
 assert.equal(registered.sha256,digest);assert.equal(registered.bytes,original.length);
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_ProjectAsset"),/^1$/);
 // Verify the exact bytes cannot be redirected through an asset symlink.
 const outside=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-asset-link-'));
 const outsideFile=path.join(outside,'matching.png');
 fs.writeFileSync(outsideFile,original);
 const held=assetFile+'.retained-test';
 fs.renameSync(assetFile,held);
 try{
  fs.symlinkSync(outsideFile,assetFile,'file');
  await http('v1/assets/'+digest,'GET',null,503);
  await http('v1/assets','POST',assetForm('p2',original),503);
  assert.deepEqual(fs.readFileSync(outsideFile),original);
  assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_ProjectAsset"),/^1$/);
 }finally{
  fs.rmSync(assetFile,{force:true});
  fs.renameSync(held,assetFile);fs.rmSync(outside,{recursive:true,force:true});
 }
 const response=await fetch(root+'v1/assets/'+digest);
 assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),original);
 const range=await fetch(root+'v1/assets/'+digest,{headers:{Range:'bytes=0-7'}});
 assert.equal(range.status,206);assert.deepEqual(Buffer.from(await range.arrayBuffer()),original.subarray(0,8));
 const damaged=Buffer.from(original);damaged[damaged.length-1]^=1;
 try{
  fs.writeFileSync(assetFile,damaged);
  await http('v1/assets/'+digest,'GET',null,503);
  await http('v1/assets','POST',assetForm('p2',original),503);
  const backupCount=(await http('v1/backups')).length;
  await http('v1/backups','POST',{name:'must not accept corrupt asset',expectedRevision:1},503);
  assert.equal((await http('v1/backups')).length,backupCount);
  assert.deepEqual(fs.readFileSync(assetFile),damaged,'integrity error must not overwrite existing data');
  assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_ProjectAsset"),/^1$/);
 }finally{fs.writeFileSync(assetFile,original);}
 const recoveredAsset=await fetch(root+'v1/assets/'+digest);
 assert.equal(recoveredAsset.status,200);assert.deepEqual(Buffer.from(await recoveredAsset.arrayBuffer()),original);

 const update={expectedRevision:1,projectId:'p1',portfolioId:'f1',pageId:'g1',payload:JSON.stringify(page('g1','new title'))};
 assert.equal((await http('v1/pages','PUT',update)).revision,2);
 await http('v1/pages','PUT',update,409);
 await http('v1/pages','PUT',{...update,expectedRevision:2,pageId:'bad'},400);
 await http('v1/pages','PUT',{...update,expectedRevision:2,projectId:'P1'},400);
 await http('v1/pages','PUT',{...update,expectedRevision:2,payload:JSON.stringify({id:'g1'})},400);
 const saved=await http('v1/workspace');assert.equal(saved.revision,2);
 for(const mutate of [
  p=>{p.projectWorkspaces={};},
  p=>{delete p.projectWorkspaces[0].data.portfolios;},
  p=>{delete p.portfolios[0].pages;},
  p=>{p.pages=[];},
  p=>{p.projectRegistryEmpty=true;}
 ]){
  const invalid=JSON.parse(saved.payload);mutate(invalid);
  await http('v1/workspace','PUT',{expectedRevision:2,payload:JSON.stringify(invalid)},400);
  const unchanged=await http('v1/workspace');assert.equal(unchanged.revision,2);assert.equal(unchanged.payload,saved.payload);
 }
 const parsed=JSON.parse(saved.payload);
 assert.equal(parsed.portfolios[0].pages[0].title,'new title');assert.equal(parsed.pages[0].title,'new title');
 assert.equal(parsed.portfolios[0].pages[1].title,'unchanged');assert.equal(parsed.projectWorkspaces[0].data.pages[0].title,'other');
 assert.match(sql("SET NOCOUNT ON; SELECT CASE WHEN Payload LIKE '%original%' AND Payload NOT LIKE '%new title%' THEN 1 ELSE 0 END FROM dbo.PB_Workspace"),/^1$/);
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_Page WHERE PagePayload IS NOT NULL AND PageRevision=2"),/^1$/);
 const backup=await http('v1/backups','POST',{name:'before delete',expectedRevision:2});
 assert.equal(JSON.parse((await http('v1/backups/'+backup.id)).payload).pages[0].title,'new title');
 assert.equal(JSON.parse((await http('v1/backups/'+backup.id)).payload).imageLibrary[0].src,image);
 const candidate={...other,projectWorkspaces:[],globalImageLibrary:first.globalImageLibrary};
 await http('v1/projects/delete','POST',{expectedRevision:2,projectId:'wrong',payload:JSON.stringify(candidate)},400);
 const tampered=JSON.parse(JSON.stringify(candidate));tampered.portfolios[0].pages[0].title='unrelated mutation';tampered.pages=tampered.portfolios[0].pages;
 await http('v1/projects/delete','POST',{expectedRevision:2,projectId:'p1',payload:JSON.stringify(tampered)},400);
 assert.equal((await http('v1/workspace')).payload,saved.payload);
 const missingShared={...candidate,globalImageLibrary:[]};
 await http('v1/projects/delete','POST',{expectedRevision:2,projectId:'p1',payload:JSON.stringify(missingShared)},400);
 assert.equal((await http('v1/workspace')).revision,2);
 assert.equal((await http('v1/projects/delete','POST',{expectedRevision:2,projectId:'p1',payload:JSON.stringify(candidate)})).revision,3);
 assert.deepEqual((await http('v1/projects')).map(x=>x.id),['p2']);
 assert.equal(JSON.parse((await http('v1/workspace')).payload).pages[0].title,'other');
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_Page WHERE PagePayload IS NOT NULL"),/^0$/);
 assert.equal(JSON.parse((await http('v1/backups/'+backup.id)).payload).pages[0].title,'new title');
 assert.match(sql("SET NOCOUNT ON; SELECT COUNT(*) FROM dbo.PB_Asset"),/^1$/);
 const envelope={app:'NSP Portfolio Builder',kind:'NSP-Project-Backup',schemaVersion:2,project:{name:'Example',data:{portfolios:[],imageLibrary:[{id:'img',path:'../../Image/test.png'}]}}};
 const form=new FormData();form.append('folder','Example');form.append('project',new Blob([JSON.stringify(envelope)]),'project.json');form.append('image',new Blob([Buffer.from(image.split(',')[1],'base64')]),'test.png');
 const zip=await http('v1/transport/zip/export','POST',form);assert.ok(zip.length>100);
 const unpacked=await http('v1/transport/zip/import','POST',zip);assert.deepEqual(JSON.parse(unpacked.projectJson),envelope);assert.equal(unpacked.images['test.png'],image.split(',')[1]);
 const corrupt=Uint8Array.from(zip);const z=Buffer.from(corrupt.buffer);
 const central=z.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));assert.ok(central>=0);corrupt[central+16]^=1;
 await http('v1/transport/zip/import','POST',corrupt,400);
 await http('v1/transport/zip/import','POST',new Uint8Array([0,1,2]),400);
 // MIG-005: explicit CAS restore preserves a complete pre-restore snapshot.
 const raw=await http('v1/backups','POST',{name:'raw only',expectedRevision:3,rawOnly:true});
 assert.match((await http('v1/backups/'+raw.id)).payload,/\$nspStoredImageV3/,'raw-only retrieval retains compact forensic data');
 const checkpointCount=(await http('v1/backups')).length;
 await http('v1/backups/'+backup.id+'/restore','POST',{expectedRevision:3,confirm:false},400);
 await http('v1/backups/'+raw.id+'/restore','POST',{expectedRevision:3,confirm:true},400);
 await http('v1/backups/'+backup.id+'/restore','POST',{expectedRevision:2,confirm:true},409);
 assert.equal((await http('v1/backups')).length,checkpointCount);
 assert.equal((await http('v1/backups/'+backup.id+'/restore','POST',{expectedRevision:3,confirm:true})).revision,4);
 const restored=await http('v1/workspace');assert.equal(restored.revision,4);
 assert.equal(JSON.parse(restored.payload).pages[0].title,'new title');
 assert.equal(JSON.parse(restored.payload).imageLibrary[0].src,image);
 assert.deepEqual((await http('v1/projects')).map(x=>x.id),['p1','p2']);
 const protection=(await http('v1/backups')).find(x=>x.name.startsWith('Before restore #'+backup.id));
 assert.ok(protection);assert.equal(protection.workspaceRevision,3);
 assert.equal(JSON.parse((await http('v1/backups/'+protection.id)).payload).activeWorkspaceId,'p2');
 assert.equal((await http('v1/session')).role,'manager');
 const blocked=await fetch(root+'v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1','Origin':'https://unrelated.invalid'},body:JSON.stringify({expectedRevision:4,payload:restored.payload})});
 assert.equal(blocked.status,403);assert.equal((await http('v1/workspace')).revision,4);
 const headers=await fetch(root+'health');assert.equal(headers.headers.get('x-content-type-options'),'nosniff');assert.equal(headers.headers.get('x-frame-options'),'DENY');assert.equal(headers.headers.get('strict-transport-security'),null);
 assert.equal(headers.headers.get('cross-origin-resource-policy'),'same-origin');
 assert.ok(headers.headers.get('content-security-policy').includes("form-action 'self'"));
 const opaque=await fetch(root+'v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1','Origin':'null'},body:JSON.stringify({expectedRevision:4,payload:restored.payload})});
 assert.equal(opaque.status,403);assert.equal((await http('v1/workspace')).revision,4);
 console.log('PASS MIG-005 SQL named restore, CAS, raw-only rejection, transactional pre-restore checkpoint, origin and response headers.');
 console.log('PASS '+(sqlite?'SQLite':'SQL Server')+' schema 3: independent page, stale CAS, owner isolation, dedup/roundtrip, backups, exact project deletion, server ZIP CRC and corrupt input.');
 if(!sqlite)execFileSync(process.execPath,[path.join(__dirname,'mig006-sqlite.cjs')],{stdio:'inherit',env:process.env});
})().catch(error=>{console.error(error);process.exitCode=1;});
