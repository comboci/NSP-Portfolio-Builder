'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const dll=path.resolve(__dirname,'../bin/Release/net10.0/NSP.Portfolio.Server.dll');
const source=process.env.NSP_RECOVERY_FIXTURE_ROOT,kind=process.env.NSP_RECOVERY_FIXTURE_KIND;
assert.ok(source&&path.isAbsolute(source)&&['workspace','accounts'].includes(kind),'Explicit stopped disposable source required');
const sourceFile=path.join(source,'database','Portfolio.db');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-recovery-drill-'));
const pack=path.join(tmp,'package'),restored=path.join(tmp,'restored');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const cli=(...args)=>JSON.parse(execFileSync('dotnet',[dll,...args],{env:process.env,encoding:'utf8'}));
const reject=(...args)=>assert.throws(()=>execFileSync('dotnet',[dll,...args],{env:process.env,stdio:'pipe'}));
function contents(file){
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const names=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'PB_%' ORDER BY name").all().map(r=>r.name);
  return Object.fromEntries(names.map(name=>{
   assert.match(name,/^PB_[A-Za-z]+$/);
   return [name,db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all()];
  }));
 }finally{db.close();}
}
let server;
async function stop(){
 if(!server)return;const p=server;server=undefined;
 if(p.exitCode!==null||p.signalCode!==null)return;
 const exited=once(p,'exit');p.kill('SIGTERM');await exited;
}
(async()=>{
 const before=contents(sourceFile),sourceHash=hash(sourceFile);
 const revision=before.PB_Workspace[0]?.Revision??0;
 if(kind==='workspace'){
  assert.ok(revision>0);assert.ok(before.PB_Asset.length>0);assert.ok(before.PB_Backup.length>0);
  assert.ok(before.PB_Page.some(p=>p.PagePayload!==null),'fixture must include an overlay');
 }else assert.ok(before.PB_User.length>=2);
 reject('--sqlite-backup',source,pack);assert.equal(fs.existsSync(pack),false);
 reject('--sqlite-backup',source,path.join(source,'nested-package'),'--confirm-quiescent');
 const backup=cli('--sqlite-backup',source,pack,'--confirm-quiescent');
 assert.equal(backup.status,'BACKUP_VERIFIED');assert.equal(backup.revision,revision);
 const manifestFile=path.join(pack,'backup-manifest.json'),manifest=JSON.parse(fs.readFileSync(manifestFile,'utf8'));
 assert.equal(manifest.revision,revision);assert.equal(manifest.assets,before.PB_Asset.length);
 assert.equal(manifest.backups,before.PB_Backup.length);assert.equal(manifest.accounts,before.PB_User?.length??null);
 assert.deepEqual(contents(path.join(pack,'database','Portfolio.db')),before);
 const packageHash=hash(manifestFile),databaseHash=hash(path.join(pack,'database','Portfolio.db'));
 const recovery=cli('--sqlite-restore-test',pack,restored);
 assert.equal(recovery.status,'RESTORE_DRILL_VERIFIED');assert.equal(recovery.revision,revision);
 assert.deepEqual(contents(path.join(restored,'database','Portfolio.db')),before);
 assert.equal(fs.existsSync(path.join(restored,'database','Portfolio.db.gwd-initialize')),false);
 reject('--sqlite-restore-test',pack,restored);reject('--sqlite-backup',source,pack,'--confirm-quiescent');
 assert.equal(hash(manifestFile),packageHash);assert.equal(hash(path.join(pack,'database','Portfolio.db')),databaseHash);
 const extra=path.join(pack,'unexpected.txt');fs.writeFileSync(extra,'untracked');
 reject('--sqlite-restore-test',pack,path.join(tmp,'extra-rejected'));fs.unlinkSync(extra);
 const asset=manifest.files.find(f=>f.relativePath.startsWith('assets/'));
 if(asset){
  const file=path.join(pack,asset.relativePath),bytes=fs.readFileSync(file),damaged=Buffer.from(bytes);
  damaged[damaged.length-1]^=1;fs.writeFileSync(file,damaged);
  reject('--sqlite-restore-test',pack,path.join(tmp,'corrupt-rejected'));
  fs.writeFileSync(file,bytes);fs.unlinkSync(file);
  reject('--sqlite-restore-test',pack,path.join(tmp,'missing-rejected'));fs.writeFileSync(file,bytes);
  const sourceAsset=path.join(source,asset.relativePath);const original=fs.readFileSync(sourceAsset);
  try{
   fs.writeFileSync(sourceAsset,damaged);
   reject('--sqlite-backup',source,path.join(tmp,'bad-source'),'--confirm-quiescent');
   assert.equal(fs.existsSync(path.join(tmp,'bad-source')),false);
  }finally{fs.writeFileSync(sourceAsset,original);}
  const old=fs.readFileSync(manifestFile);
  fs.unlinkSync(file);
  try{
   const incomplete={...manifest,files:manifest.files.filter(f=>f!==asset)};
   fs.writeFileSync(manifestFile,JSON.stringify(incomplete));
   reject('--sqlite-restore-test',pack,path.join(tmp,'metadata-rejected'));
   assert.equal(fs.existsSync(path.join(tmp,'metadata-rejected')),false);
  }finally{fs.writeFileSync(file,bytes);fs.writeFileSync(manifestFile,old);}
 }
 const env={...process.env,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:restored,
  ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',ASPNETCORE_URLS:'http://127.0.0.1:5108',
  Portfolio__AllowAnonymousLoopback:kind==='workspace'?'true':'false'};
 delete env.ConnectionStrings__Portfolio;delete env.ConnectionStrings__PortfolioSqlite;
 delete env.Portfolio__Access__ManagerUsers__0;
 server=spawn('dotnet',[dll],{env,stdio:'inherit'});
 const root='http://127.0.0.1:5108/api/';
 let ready=false;
 for(let i=0;i<60;i++){try{const r=await fetch(root+'health');if(r.status===200){ready=true;break;}}catch{}
  if(server.exitCode!==null)break;await new Promise(r=>setTimeout(r,500));}
 assert.ok(ready,'recovered isolated server ready');
 const headers={};
 if(kind==='accounts'){
  const login=await fetch(root+'v1/auth/login',{method:'POST',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},
   body:JSON.stringify({userName:'admin',password:'Local-test-Password-2026'})});
  assert.equal(login.status,200);headers.Cookie=login.headers.get('set-cookie').split(';')[0];
 }
 const response=await fetch(root+'v1/workspace',{headers});assert.equal(response.status,200);
 const snapshot=await response.json();assert.equal(snapshot.revision,revision);
 if(kind==='workspace'){
  const payload=JSON.parse(snapshot.payload);
  for(const delta of before.PB_Page.filter(p=>p.PagePayload!==null)){
   const owner=payload.activeWorkspaceId===delta.ProjectId?payload:payload.projectWorkspaces.find(p=>p.id===delta.ProjectId).data;
   assert.deepEqual(owner.portfolios.find(p=>p.id===delta.PortfolioId).pages.find(p=>p.id===delta.Id),JSON.parse(delta.PagePayload));
  }
  const backups=await fetch(root+'v1/backups',{headers});assert.equal(backups.status,200);
  assert.equal((await backups.json()).length,before.PB_Backup.length);
 }
 await stop();
 assert.equal(hash(sourceFile),sourceHash,'source database bytes unchanged');
 assert.deepEqual(contents(sourceFile),before);
 assert.equal(hash(manifestFile),packageHash);assert.equal(hash(path.join(pack,'database','Portfolio.db')),databaseHash);
 console.log('PASS isolated SQLite recovery '+kind+': database, assets, named backups, overlays/account data, corruption and no overwrite.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true});});
