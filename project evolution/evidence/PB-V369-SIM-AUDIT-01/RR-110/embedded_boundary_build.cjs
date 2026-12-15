'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const lab=fs.realpathSync(process.argv[2]), repo=path.join(lab,'repo');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
const frontend=path.join(repo,'server','Frontend'), source=path.join(repo,'server/bin/Release/net10.0/EditorSource/frontend/portfolio-module.js');
const digest=crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const proof=JSON.parse(fs.readFileSync(path.join(path.dirname(source),'frontend-proof.json')));
assert.equal(proof.files['portfolio-module.js'],digest);
const out=path.join(lab,'output','RR-110','host');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const {build}=await import(pathToFileURL(path.join(frontend,'node_modules/vite/dist/node/index.js')).href);
 const fixture='import {mountPortfolio} from '+JSON.stringify(source)+';\n'+[
 "const requests=[];const observations={};",
 "let writable=true; const session={user:'synthetic-host-manager',role:'manager'};",
 "const root=document.querySelector('#portfolio-host');",
 "const handle=mountPortfolio(root,{baseUrl:new URL('/backend/',location.href).href,databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>writable},api:{fetch:(u,o)=>{requests.push({path:new URL(u).pathname,method:o?.method||'GET'});observations.normal={path:new URL(u).pathname,credentials:o.credentials,mode:o.mode,redirect:o.redirect};return fetch(u,o)}}});",
 "globalThis.pbQa={requests,observations,canWrite:()=>writable};",
 "document.querySelector('#local-sample').onclick=async()=>{const img=document.querySelector('#public-sample');img.src='/sample.svg';await img.decode();document.querySelector('#sample-status').textContent='Public image loaded';};",

 "document.querySelector('#host-read-only').onclick=async()=>{writable=false;session.role='reader';document.querySelector('#host-role').textContent='Synthetic host · Reader';if(await handle.navigate('dashboard'))await handle.navigate('v76projects');};",
 "document.querySelector('#host-only-control').onclick=()=>{document.querySelector('#host-counter').textContent=String(+document.querySelector('#host-counter').textContent+1)};"
 ].join('\n');
 await build({configFile:false,root:frontend,define:{'process.env.NODE_ENV':JSON.stringify('production')},
   resolve:{dedupe:['react','react-dom','antd','@ant-design/icons','@ant-design/cssinjs']},
   plugins:[{name:'isolated-host-entry',resolveId:id=>id.endsWith('pb-qa-host-fixture')?'\0pb-qa-host-fixture':null,load:id=>id==='\0pb-qa-host-fixture'?fixture:null}],
   build:{outDir:out,emptyOutDir:true,lib:{entry:'pb-qa-host-fixture',formats:['es'],fileName:()=> 'host.js'},target:'es2022',minify:true,rollupOptions:{output:{inlineDynamicImports:true}}}});
 fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>Isolated module host QA</title><style>body{margin:0}header{font:16px sans-serif;background:#27465a;color:white;padding:8px;display:flex;gap:12px;align-items:center}#portfolio-host{min-height:80vh}</style><header><strong id="host-role">Synthetic host · Manager</strong><button id="host-read-only">Switch to reader</button><button id="host-only-control">Host-only counter</button><span id="host-counter">0</span></header><button id="local-sample">Load public host sample</button><span id="sample-status"></span><img id="public-sample" alt="Synthetic host public sample" width="72" height="32"><main id="portfolio-host"></main><script type="module" src="/host.js"></script>');
 console.log(JSON.stringify({genuineModuleSha256:digest,bundledHostSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(out,'host.js'))).digest('hex')}));
})().catch(err=>{console.error(err);process.exitCode=1;});
