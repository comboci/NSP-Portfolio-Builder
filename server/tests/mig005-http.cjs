'use strict';
// HTTP-only production smoke. All ports and credentials are CI-local.
const assert=require('node:assert/strict');
const version=require('../../deployment.manifest.json').version;
assert.match(version,/^[1-9]\d*\.0\.0$/);
const browserVersion=Number(version.split('.')[0]);
const url='http://127.0.0.1:5099/';
(async()=>{
 let ready=false;
 for(let i=0;i<60;i++){
  try{const r=await fetch(url+'api/health');if(r.ok){const h=await r.json();assert.equal(h.schema,3);assert.equal(h.service,'NSP.Portfolio.Server');ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,500));
 }
 assert.ok(ready,'HTTP health');
 const h=await fetch(url+'api/health',{redirect:'manual'});assert.equal(h.status,200);assert.equal(h.headers.get('location'),null);
 const alias=await fetch(url+'api/v1/health',{redirect:'manual'});assert.equal(alias.status,200);const identity=await alias.json();assert.equal(identity.protocol,'http');assert.equal(identity.browserVersion,browserVersion);assert.equal(identity.version,version);assert.equal(identity.releaseId,version+'-'+process.env.GITHUB_SHA.slice(0,12));assert.equal(identity.commit,process.env.GITHUB_SHA);assert.equal(h.headers.get('x-content-type-options'),'nosniff');assert.equal(h.headers.get('strict-transport-security'),null);
 for(const route of ['', 'api/v1/session','api/v1/workspace','api/v1/projects','api/v1/backups','workspace-client.js','editor-static-'+'0'.repeat(64)+'.json']){
  const r=await fetch(url+route);assert.equal(r.status,401,'anonymous must not get '+route);
 }
 const w=await fetch(url+'api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:'{}'});
 assert.equal(w.status,401);
 let tlsDenied=false;
 try{const r=await fetch('https://127.0.0.1:5099/api/health',{redirect:'manual'});tlsDenied=!r.ok;}
 catch{tlsDenied=true;}
 assert.ok(tlsDenied,'HTTPS is not served on HTTP listener');
 console.log('PASS production HTTP-only health and alias, no redirect, anonymous denial (even if loopback flag is true), protected writes, no HTTPS access, security headers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
