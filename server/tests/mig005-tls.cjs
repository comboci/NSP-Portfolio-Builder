'use strict';
// HTTPS-only production smoke. All ports and credentials are CI-local.
// The runner trusts the generated short-lived test CA; no TLS bypass.
const assert=require('node:assert/strict');
const url='https://127.0.0.1:5099/';
(async()=>{
 let ready=false;
 for(let i=0;i<60;i++){
  try{const r=await fetch(url+'api/health');if(r.ok){const h=await r.json();assert.equal(h.schema,3);assert.equal(h.service,'NSP.Portfolio.Server');ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,500));
 }
 assert.ok(ready,'trusted HTTPS health');
 const h=await fetch(url+'api/health');assert.equal(h.status,200);assert.equal(h.headers.get('x-content-type-options'),'nosniff');assert.equal(h.headers.get('strict-transport-security'),null);
 for(const route of ['', 'api/v1/session','api/v1/workspace','api/v1/projects','api/v1/backups','workspace-client.js']){
  const r=await fetch(url+route);assert.equal(r.status,401,'anonymous must not get '+route);
 }
 const w=await fetch(url+'api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:'{}'});
 assert.equal(w.status,401);
 let plainDenied=false;
 try{const r=await fetch('http://127.0.0.1:5099/api/health',{redirect:'manual'});plainDenied=!r.ok;}
 catch{plainDenied=true;}
 assert.ok(plainDenied,'plain HTTP cannot be used on HTTPS listener');
 console.log('PASS production HTTPS trusted health, anonymous denial (even if loopback flag is true), protected writes, no HTTP access, security headers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
