'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),zlib=require('node:zlib'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),dll=fs.realpathSync(process.argv[2]),sources=process.argv.slice(3,5).map(x=>fs.realpathSync(x)),origin='http://127.0.0.1:'+process.env.PB_APP_PORT,out=path.join(lab,'output/RR-371',process.argv[5]);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert(dll.startsWith('/tmp/pb-v420-'));assert(sources.every(s=>s.startsWith(path.join(lab,'data')+path.sep)));
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),dbp=x=>path.join(x,'database/Portfolio.db'),delay=ms=>new Promise(r=>setTimeout(r,ms));
const result={status:'NOT_FINISHED',exactReleaseAssembly:sha(fs.readFileSync(dll)),scope:'disposable actual V420 loopback / two independent prior audit witnesses / synthetic media',snapshots:{},controls:{}};
function save(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');}
function scanRefs(obj,media,locations){
 function v(x){
  if(typeof x==='string'){
   const loc=x.match(/^\/?api\/v1\/(?:projects\/[^/]+\/)?assets\/([a-f0-9]{64})(?:$|[?#])/i);if(loc)locations.add(loc[1].toLowerCase());
   const b=x.match(/^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);if(b)media.add(sha(Buffer.from(b[1],'base64')));return;
  }
  if(Array.isArray(x)){for(const y of x)v(y);return;}
  if(x&&typeof x==='object'){if(/^[a-f0-9]{64}$/i.test(String(x.$nspStoredImageV3??'')))locations.add(x.$nspStoredImageV3.toLowerCase());for(const y of Object.values(x))v(y);}
 }
 v(obj);
}
function readInventory(root){
 const d=new DatabaseSync(dbp(root),{readOnly:true});assert.equal(d.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 const a=d.prepare('SELECT * FROM PB_Asset ORDER BY 1').all(),l=d.prepare('SELECT ProjectId,AssetSha256 FROM PB_ProjectAsset ORDER BY 1,2').all(),b=d.prepare('SELECT Id,Name,Payload FROM PB_Backup ORDER BY Id').all(),w=d.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
 const dkey=Object.keys(a[0]??{}).find(k=>k.toLowerCase()==='sha256')??Object.keys(a[0]??{})[0];
 const assets=new Map(a.map(r=>[r[dkey],r]));assert([...assets.keys()].every(k=>/^[a-f0-9]{64}$/.test(k)));
 const projects=d.prepare('SELECT Id FROM PB_Project ORDER BY Id').all().map(r=>r.Id);d.close();
 const wm=new Set(),wr=new Set(),backupRefs=new Set(),backupInline=new Set();scanRefs(JSON.parse(w.Payload),wm,wr);
 const backups=b.map(x=>{const i=new Set(),r=new Set();scanRefs(JSON.parse(x.Payload),i,r);for(const y of i)backupInline.add(y);for(const y of r)backupRefs.add(y);return {id:x.Id,name:x.Name,bodySha256:sha(x.Payload),inlineImageCount:i.size,externalDigestCount:r.size};});
 const files={},temp=[];
 function visit(dir){
  for(const x of fs.readdirSync(dir,{withFileTypes:true})){
   const p=path.join(dir,x.name);
   if(x.isDirectory()){visit(p);continue;}
   assert(x.isFile());const relative=path.relative(root,p), bytes=fs.readFileSync(p), digest=sha(bytes);
   const found=x.name.match(/^([a-f0-9]{64})\.(?:png|jpe?g|webp|gif)$/i);if(!found){temp.push({relative,bytes:bytes.length,sha256:digest,kind:x.name.endsWith('.tmp')?'temporary-partial':'other-physical'});continue;}
   const id=found[1].toLowerCase(),owners=l.filter(y=>y.AssetSha256===id).map(y=>y.ProjectId);
   assert.equal(id,digest);
   files[id]={relative,bytes:bytes.length,sha256:digest,registered:assets.has(id),ownerCount:owners.length,workspaceRef:wr.has(id),workspaceInline:wm.has(id),backupRef:backupRefs.has(id),backupInline:backupInline.has(id)};
  }
 }
 visit(path.join(root,'assets'));
 const missing=[...assets.keys()].filter(k=>!files[k]);assert.deepEqual(missing,[]);
 return {workspaceRevision:w.Revision,workspacePayloadSha256:sha(w.Payload),registered:a.length,relations:l,projects,backups,files,temp,counts:{physical:Object.keys(files).length,unregisteredPhysical:Object.values(files).filter(x=>!x.registered).length,registeredNoOwner:Object.values(files).filter(x=>x.registered&&!x.ownerCount).length,workspaceRefs:wr.size,workspaceInline:wm.size,backupRefs:backupRefs.size,backupInline:backupInline.size}};
}
function crc32(b){let s=0xffffffff;for(const x of b){s^=x;for(let j=0;j<8;j++)s=(s>>>1)^((s&1)?0xedb88320:0);}return (s^0xffffffff)>>>0;}
function chunk(name,bytes){const t=Buffer.from(name),header=Buffer.alloc(4),tail=Buffer.alloc(4);header.writeUInt32BE(bytes.length);tail.writeUInt32BE(crc32(Buffer.concat([t,bytes])));return Buffer.concat([header,t,bytes,tail]);}
const pngHeader=Buffer.alloc(13);pngHeader.writeUInt32BE(1,0);pngHeader.writeUInt32BE(1,4);pngHeader[8]=8;pngHeader[9]=6;
const data=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',pngHeader),chunk('IDAT',zlib.deflateSync(Buffer.from([0,73,37,219,255]))),chunk('tEXt',Buffer.from('Comment\0RR371 genuine synthetic test media')),chunk('IEND',Buffer.alloc(0))]),digest=sha(data);
const original=sources.map(x=>sha(fs.readFileSync(dbp(x))));
const root=fs.mkdtempSync(path.join(lab,'data','rr371-asset-inventory-'));fs.mkdirSync(path.join(root,'database'));fs.cpSync(path.join(sources[0],'assets'),path.join(root,'assets'),{recursive:true});
const seed=new DatabaseSync(dbp(sources[0]),{readOnly:true});seed.prepare('VACUUM INTO ?').run(dbp(root));seed.close();let app;
const cfg={...process.env,Portfolio__DataRoot:root,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;const done=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([done.then(()=>true),delay(1800).then(()=>false)])){app.kill('SIGKILL');await done;}app=null;}
async function launch(name){
 const log=fs.openSync(path.join(out,name+'.log'),'w');app=spawn('dotnet',[dll],{env:cfg,cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 for(let i=0;i<250;i++){if(app.exitCode!==null)break;try{const x=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(1500)});if(x.ok){const h=await x.json();assert.equal(h.version,'420.0.0');assert.equal(h.databaseProvider,'SQLite');return;}}catch{}await delay(100);}throw Error('Missing exact V420 SQLite readiness '+JSON.stringify({code:app.exitCode,signal:app.signalCode,logBytes:fs.statSync(path.join(out,name+'.log')).size}));
}
async function upload(id){
 const form=new FormData();form.set('projectId',id);form.set('file',new Blob([data],{type:'image/png'}),'rr371-disposable.png');
 const r=await fetch(origin+'/api/v1/assets',{method:'POST',headers:{'X-NSP-Write':'1',Origin:origin},body:form});return {status:r.status,body:await r.json()};
}
async function readAsset(url){const r=await fetch(origin+url);return {status:r.status,digest:r.ok?sha(Buffer.from(await r.arrayBuffer())):null};}
(async()=>{try{
 const d=new DatabaseSync(dbp(root));assert.equal(d.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');d.close();
 const baseline=readInventory(root);const named=readInventory(sources[1]);result.snapshots={originalOwnerAudit:baseline,namedBackupAudit:named};
 assert.equal(new Set(baseline.relations.map(y=>y.ProjectId)).size,2);assert.equal(named.backups.length,2);assert(named.counts.backupRefs+named.counts.backupInline>0);assert(!baseline.files[digest]);
 const owner=baseline.relations[0].ProjectId;
 const db=new DatabaseSync(dbp(root));db.exec("CREATE TRIGGER rr371_lab_refuse_test_storage_write BEFORE INSERT ON PB_ProjectAsset BEGIN SELECT RAISE(ABORT,'RR371 planned disposable storage refusal'); END");db.close();
 await launch('actual-planned-storage-refusal');
 result.controls.plannedStorageFailure=await upload(owner);assert.equal(result.controls.plannedStorageFailure.status,503);
 const after=readInventory(root),x=after.files[digest];assert(x);assert(!x.registered);assert.equal(x.ownerCount,0);assert.equal(x.workspaceRef,false);assert.equal(x.backupRef,false);assert.equal(after.workspaceRevision,baseline.workspaceRevision);assert.equal(after.workspacePayloadSha256,baseline.workspacePayloadSha256);
 assert.deepEqual(after.relations,baseline.relations);assert.equal(after.registered,baseline.registered);assert.equal(after.counts.unregisteredPhysical,baseline.counts.unregisteredPhysical+1);
 const reference=await readAsset('/api/v1/assets/'+digest);assert.equal(reference.status,404);result.controls.unregisteredNormalRead=reference;
 const temporary=path.join(root,'assets',x.relative.split(path.sep).slice(1,-1).join(path.sep),'rr371-inventory-fixture-ordinary-partial.tmp');
 fs.writeFileSync(temporary,data.subarray(0,13),{flag:'wx'});result.snapshots.afterFailureAndTemporary=readInventory(root);
 assert(result.snapshots.afterFailureAndTemporary.temp.some(t=>t.relative.endsWith('rr371-inventory-fixture-ordinary-partial.tmp')&&t.bytes===13));save();
 await stop();const undo=new DatabaseSync(dbp(root));undo.exec('DROP TRIGGER rr371_lab_refuse_test_storage_write');undo.close();await launch('actual-recovery');
 result.controls.ordinaryRetry=await upload(owner);assert.equal(result.controls.ordinaryRetry.status,200);assert.equal(result.controls.ordinaryRetry.body.sha256,digest);
 const recovered=readInventory(root);const y=recovered.files[digest];assert(y.registered);assert.equal(y.ownerCount,1);assert.equal(y.sha256,x.sha256);assert.equal(y.relative,x.relative);assert.equal(recovered.workspaceRevision,baseline.workspaceRevision);
 for(const [k,v] of Object.entries(baseline.files))assert.deepEqual(recovered.files[k],v);
 assert.deepEqual(recovered.relations.filter(t=>t.AssetSha256!==digest),baseline.relations);assert.equal(recovered.counts.unregisteredPhysical,baseline.counts.unregisteredPhysical);assert.equal(recovered.temp.length,result.snapshots.afterFailureAndTemporary.temp.length);
 const read=await readAsset('/api/v1/projects/'+encodeURIComponent(owner)+'/assets/'+digest);assert.equal(read.status,200);assert.equal(read.digest,digest);
 result.controls.recoveredNormalOwnerRead=read;result.snapshots.recovered=recovered;
 for(let i=0;i<sources.length;i++)assert.equal(sha(fs.readFileSync(dbp(sources[i]))),original[i]);
 result.status='OBSERVED';
}catch(e){result.error=e.stack;console.error(e.stack);process.exitCode=1;}
finally{await stop();result.utc=new Date().toISOString();save();console.log(JSON.stringify({status:result.status,error:result.error,controls:result.controls,classes:Object.fromEntries(Object.entries(result.snapshots).map(([k,v])=>[k,v.counts]))}));}})();
