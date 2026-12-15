'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-106');
const base='http://127.0.0.1:'+process.env.PB_APP_PORT, dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr106-workspace-'));
const seed=path.join(lab,'data','schema-initial','database');
assert(!fs.existsSync(path.join(seed,'Portfolio.db-wal'))||fs.statSync(path.join(seed,'Portfolio.db-wal')).size===0);
fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
const file=path.join(data,'database','Portfolio.db');fs.copyFileSync(path.join(seed,'Portfolio.db'),file,fs.constants.COPYFILE_EXCL);
const env={...process.env,Portfolio__DataRoot:data};
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const receipt={scope:'known write route and benign existing payload, authorized disposable loopback LAB',cases:[]};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const logs=fs.openSync(path.join(out,'kestrel.log'),'w');
const server=spawn('dotnet',[dll],{env,stdio:['ignore',logs,logs],cwd:path.join(repo,'server')});fs.closeSync(logs);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const ws='/api/v1/workspace';
async function state(){
 const a=await fetch(base+ws);assert.equal(a.status,200);return a.json();
}
async function write(before,extra){
 return fetch(base+ws,{method:'PUT',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify({expectedRevision:before.revision,payload:before.payload})});
}
(async()=>{try{
 for(let i=0;i<80;i++){try{const r=await fetch(base+'/api/health');if(r.ok){receipt.health=await r.json();break}}catch{}await wait(100);}
 assert.equal(receipt.health?.version,ver);assert.equal(receipt.health?.databaseProvider,'SQLite');
 const before=await state();assert(before.revision>0&&before.payload);
 for(const [name,headers,http] of [
  ['Origin absent; write marker absent',{},400],
  ['Same origin; write marker absent',{Origin:base},400],
  ['Same origin; incorrect write marker',{Origin:base,'X-NSP-Write':'0'},400],
  ['Foreign Origin metadata on local URL',{Origin:'https://example.invalid','X-NSP-Write':'1'},403],
  ['Cross-site Fetch Metadata on local URL',{Origin:base,'Sec-Fetch-Site':'cross-site','X-NSP-Write':'1'},403]
 ]){
  const res=await write(before,headers);assert.equal(res.status,http,name);
  const a=await state();assert.deepEqual([a.revision,a.payload],[before.revision,before.payload]);
  receipt.cases.push({name,http:res.status,revision:a.revision,unchanged:true});
 }
 const same=await write(before,{Origin:base,'Sec-Fetch-Site':'same-origin','X-NSP-Write':'1'});
 assert.equal(same.status,200);const changed=await state();assert.equal(changed.revision,before.revision+1);
 receipt.cases.push({name:'Advertised same-origin client',http:same.status,revision:changed.revision});
 const native=await write(changed,{'X-NSP-Write':'1'});assert.equal(native.status,200);
 const final=await state();assert.equal(final.revision,before.revision+2);
 receipt.cases.push({name:'Documented native client with X-NSP-Write and no Origin',http:native.status,revision:final.revision,expectedAllow:true});
 const db=new DatabaseSync(file,{readOnly:true});
 try {
  const x=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
  assert.equal(x.Revision,final.revision);
  assert.equal(x.Payload,final.payload);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  receipt.sqlite={revision:x.Revision,payloadSha256:sha(x.Payload),integrity:'ok',foreignKeyViolations:0};
 }finally{db.close();}
 receipt.status='PASS';
}catch(error){receipt.status='FAIL';receipt.error=String(error);process.exitCode=1;}
finally{
 if(server.exitCode===null){const done=once(server,'exit');server.kill('SIGTERM');await Promise.race([done,wait(2000)]);}
 receipt.utc=new Date().toISOString();
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}})();
