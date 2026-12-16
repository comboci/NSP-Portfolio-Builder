'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const evidenceName='nsp-build-evidence.tsv';
const app='NSP.Portfolio.Server';
const linked=Object.freeze([
 ['deployment.manifest.json','deployment.manifest.json'],
 // Match the native target's complete frontend and shell contract. Do not
 // normalize stale receipts by allowing unknown or optional path rows.
 ['server/Editor/portfolio-shell.html.in','EditorSource/portfolio-shell.html'],
 ...['portfolio-app.js','portfolio-module.js','portfolio-account.js','frontend-proof.json']
  .map(n=>['server/Frontend/dist/'+n,'EditorSource/frontend/'+n]),
 ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(n=>['Portfolio Instruction/'+n,'EditorSource/Portfolio Instruction/'+n]),
 ...['iran-provinces.vector.json','world-countries.vector.json'].map(n=>['docs/map-sources/'+n,'EditorSource/maps/'+n]),
 ['server/Editor/Fonts/SourceSansPro-LICENSE.txt','Editor/Fonts/SourceSansPro-LICENSE.txt']
]);
const immutable=Object.freeze([...linked.map(x=>x[1]),'EditorSource/index.html',app+'.dll']);
const required=Object.freeze([...immutable,app+'.deps.json',app+'.runtimeconfig.json']);
const digest=/^[a-f0-9]{64}$/;
const versionPattern=/^[1-9]\d*\.0\.0$/;
function validVersion(v){return typeof v==='string'&&versionPattern.test(v)&&Number(v.split('.')[0])>=355&&Number(v.split('.')[0])<=2147483647;}
function verifyDescriptor(m){
 assert.ok(validVersion(m?.version),'Invalid unified product version');
 assert.equal(m.schemaVersion,1);assert.equal(m.backend?.project,'server/NSP.Portfolio.Server.csproj');
 assert.equal(m.database?.provider,'SQLite');assert.equal(m.database.connectionStringName,'PortfolioSqlite');
 assert.deepEqual(m.database.initialization,{mode:'GwdStartupOnceV1',relativeFile:'database/Portfolio.db',healthPath:'/api/health'});
 return m.version;
}
function parseEvidence(text,version){
 assert.ok(validVersion(version),'Invalid expected version');
 assert.ok(typeof text==='string'&&Buffer.byteLength(text,'utf8')<=32768,'Invalid evidence size');
 const lines=text.replace(/\r\n/g,'\n').split('\n');if(lines.at(-1)==='')lines.pop();
 assert.equal(lines.length,required.length+4,'Incomplete build evidence');
 assert.equal(lines[0],'NSP-PFB-BUILD-1');assert.equal(lines[1],'version\t'+version,'Evidence version mismatch');
 const managed=lines[2].split('\t'),editor=lines[3].split('\t');
 assert.ok(managed.length===2&&managed[0]==='managed'&&digest.test(managed[1]),'Invalid managed identity');
 assert.ok(editor.length===2&&editor[0]==='editor'&&digest.test(editor[1]),'Invalid editor identity');
 const files=new Map();
 for(const line of lines.slice(4)){
  const fields=line.split('\t'),[relative,rawLength,sha256]=fields;
  assert.ok(fields.length===3&&required.includes(relative)&&!files.has(relative),'Invalid or duplicate evidence path');
  const length=Number(rawLength);
  assert.ok(/^[1-9]\d*$/.test(rawLength)&&Number.isSafeInteger(length)&&digest.test(sha256),'Invalid evidence byte identity');
  files.set(relative,{length,sha256});
 }
 assert.equal(files.size,required.length);
 return {version,managed:managed[1],editor:editor[1],files};
}
function plainBytes(root,relative){
 let file=root;
 assert.ok(fs.lstatSync(root).isDirectory(),'Non-plain artifact root');
 const parts=relative.split('/');
 for(const part of parts.slice(0,-1)){file=path.join(file,part);assert.ok(fs.lstatSync(file).isDirectory(),'Non-plain artifact parent: '+relative);}
 file=path.join(file,parts.at(-1));const stat=fs.lstatSync(file);
 assert.ok(stat.isFile()&&stat.size>0,'Missing or invalid file: '+relative);
 const data=fs.readFileSync(file);assert.equal(data.length,stat.size,'File changed during verification: '+relative);return data;
}
const sha=data=>createHash('sha256').update(data).digest('hex');
function verifyEvidence(root,version){
 const evidence=parseEvidence(plainBytes(root,evidenceName).toString('utf8'),version);
 for(const [relative,entry] of evidence.files){const data=plainBytes(root,relative);assert.equal(data.length,entry.length,'Evidence length differs: '+relative);assert.equal(sha(data),entry.sha256,'Evidence SHA-256 differs: '+relative);}
 return evidence;
}
function compareEvidence(build,publish){
 assert.equal(build.version,publish.version);assert.equal(build.managed,publish.managed,'Managed input identity differs');assert.equal(build.editor,publish.editor,'Editor input identity differs');
 for(const relative of immutable)assert.deepEqual(publish.files.get(relative),build.files.get(relative),'Immutable publish bytes differ: '+relative);
}
module.exports={evidenceName,app,linked,immutable,required,verifyDescriptor,parseEvidence,verifyEvidence,compareEvidence,plainBytes,sha};
