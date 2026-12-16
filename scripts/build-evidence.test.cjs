'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {evidenceName,required,verifyDescriptor,parseEvidence,verifyEvidence,compareEvidence,sha}=require('./build-evidence.cjs');
const version='363.0.0',managed='a'.repeat(64),editor='b'.repeat(64);
function fixture(run){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'pfb-proof-'));
 function put(root,relative,data){const p=path.join(root,relative);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data);return p;}
 function make(root,change={}){
  const rows=required.map(relative=>{const data=Buffer.from(change[relative]??'fixture:'+relative);put(root,relative,data);return `${relative}\t${data.length}\t${sha(data)}`;});
  const content=['NSP-PFB-BUILD-1','version\t'+version,'managed\t'+managed,'editor\t'+editor,...rows].join('\n')+'\n';put(root,evidenceName,content);return content;
 }
 try{const build=path.join(base,'build'),publish=path.join(base,'publish'),text=make(build);make(publish);run({build,publish,text,put,make});}finally{fs.rmSync(base,{recursive:true,force:true});}
}
test('current generic GWD SQLite descriptor; rejects changed backend, version or initialization contract',()=>{
 const m={schemaVersion:1,version,backend:{project:'server/NSP.Portfolio.Server.csproj'},database:{provider:'SQLite',connectionStringName:'PortfolioSqlite',initialization:{mode:'GwdStartupOnceV1',relativeFile:'database/Portfolio.db',healthPath:'/api/health'}}};
 assert.equal(verifyDescriptor(m),version);
 for(const mutate of [x=>x.version='363.1.0',x=>x.backend.project='../other.csproj',x=>x.database.provider='SqlServer',x=>x.database.initialization.relativeFile='../Portfolio.db']){const other=structuredClone(m);mutate(other);assert.throws(()=>verifyDescriptor(other));}
});
test('exact receipt and critical file hashes, mutable GWD metadata not treated as source bytes',()=>fixture(f=>{
 f.put(f.publish,'appsettings.json','changed by deployment');f.put(f.publish,'gwd-release-integrity.json','operation metadata');
 compareEvidence(verifyEvidence(f.build,version),verifyEvidence(f.publish,version));
 assert.equal(verifyEvidence(f.publish,version).files.size,required.length);
}));
test('reject malformed, missing, duplicate, traversal and wrong-version evidence',()=>fixture(f=>{
 const rows=f.text.trimEnd().split('\n');
 for(const edit of [x=>x.pop(),x=>x[x.length-1]=x[x.length-2],x=>x[x.length-1]='../outside\t1\t'+editor,x=>x[2]='managed\tbad',x=>x[4]=x[4].replace(/\t\d+\t/,'\t0\t')]){const changed=rows.slice();edit(changed);assert.throws(()=>parseEvidence(changed.join('\n'),version));}
 assert.throws(()=>parseEvidence(f.text,'364.0.0'),/version/);
}));
test('same-length timestamp-preserved corruption or missing linked artifact rejected',()=>fixture(f=>{
 const rel='EditorSource/index.html',p=path.join(f.publish,rel),before=fs.statSync(p),data=fs.readFileSync(p);data[0]^=1;fs.writeFileSync(p,data);fs.utimesSync(p,before.atime,before.mtime);
 assert.throws(()=>verifyEvidence(f.publish,version),/SHA-256 differs/);
 fs.rmSync(p);assert.throws(()=>verifyEvidence(f.publish,version));
}));
test('independently sealed but stale immutable content cannot match build; publish deps may differ',()=>fixture(f=>{
 const before=verifyEvidence(f.build,version);
 f.make(f.publish,{'NSP.Portfolio.Server.deps.json':'publish-specific deps'});compareEvidence(before,verifyEvidence(f.publish,version));
 f.make(f.publish,{'EditorSource/index.html':'old editor'});assert.throws(()=>compareEvidence(before,verifyEvidence(f.publish,version)),/Immutable publish bytes differ/);
}));
test('symlink artifact rejected, even with correct bytes',()=>fixture(f=>{
 if(process.platform==='win32')return;
 const rel='EditorSource/index.html',p=path.join(f.publish,rel);fs.rmSync(p);fs.symlinkSync(path.join(f.build,rel),p);assert.throws(()=>verifyEvidence(f.publish,version),/invalid file/);
}));

test('unified receipt requires all five native shell and frontend entries',()=>{
 const actual=[
  'EditorSource/portfolio-shell.html',
  'EditorSource/frontend/portfolio-app.js',
  'EditorSource/frontend/portfolio-module.js',
  'EditorSource/frontend/portfolio-account.js',
  'EditorSource/frontend/frontend-proof.json'
 ];
 for(const asset of actual)assert.ok(required.includes(asset),asset);
 assert.equal(required.length,16);
});
