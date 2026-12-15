'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const lab=fs.realpathSync(process.argv[2]), repo=path.join(lab,'repo');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
const frontend=path.join(repo,'server','Frontend'), source=path.join(repo,'server/bin/Release/net10.0/EditorSource/frontend/portfolio-module.js');
const digest=crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const proof=JSON.parse(fs.readFileSync(path.join(path.dirname(source),'frontend-proof.json')));
assert.equal(proof.files['portfolio-module.js'],digest);
const out=path.join(lab,'output','RR-119','host');
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const {build}=await import(pathToFileURL(path.join(frontend,'node_modules/vite/dist/node/index.js')).href);
 const fixture='import {mountPortfolio} from '+JSON.stringify(source)+';\n'+[
 "const slots=new Map(),events=[];",
 "const root=id=>document.querySelector('#'+id);",
 "const options=(id,pending)=>({baseUrl:new URL('/backend/',location.href).href,databaseProvider:'sqlite-mig006',session:{user:'synthetic-mount-lab',role:'manager'},permissions:{canWrite:()=>true},notifications:{error:t=>events.push({id,kind:'notice',text:t}),info:t=>events.push({id,kind:'info',text:t})},api:{fetch:(u,o)=>{const path=new URL(u).pathname;events.push({id,kind:'request',path});if(pending&&path.endsWith('/api/v1/workspace')&&o.method!=='PUT'){events.push({id,kind:'pending',path});return new Promise((resolve,reject)=>{o.signal.addEventListener('abort',()=>{events.push({id,kind:'abort',path});reject(new DOMException('Isolated pending-request abort','AbortError'));},{once:true});});}return fetch(u,o);}}});",
 "const start=(id,pending=false)=>{if(slots.has(id))throw Error('Fixture slot occupied');const prior=root(id);const handle=mountPortfolio(prior,options(id,pending));slots.set(id,handle);return true;};",
 "const stop=async id=>{const h=slots.get(id);if(!h)throw Error('Fixture slot absent');const ok=await h.unmount();if(ok)slots.delete(id);return ok;};",
 "const fault=id=>{const prior=Crypto.prototype.randomUUID;try{Crypto.prototype.randomUUID=function(){throw Error('Synthetic startup interruption');};start(id);return false;}catch(e){events.push({id,kind:'startup',message:String(e)});return !root(id).shadowRoot?.childNodes.length;}finally{Crypto.prototype.randomUUID=prior;}};",
 "const hostOnly=document.querySelector('#host-only-control');hostOnly.onclick=()=>{document.querySelector('#host-counter').textContent=String(+document.querySelector('#host-counter').textContent+1)};",
 "globalThis.mountQa={start,stop,fault,events,slots,root};"
 ].join('\n');
 await build({configFile:false,root:frontend,define:{'process.env.NODE_ENV':JSON.stringify('production')},
   resolve:{dedupe:['react','react-dom','antd','@ant-design/icons','@ant-design/cssinjs']},
   plugins:[{name:'isolated-host-entry',resolveId:id=>id.endsWith('pb-qa-host-fixture')?'\0pb-qa-host-fixture':null,load:id=>id==='\0pb-qa-host-fixture'?fixture:null}],
   build:{outDir:out,emptyOutDir:true,lib:{entry:'pb-qa-host-fixture',formats:['es'],fileName:()=> 'host.js'},target:'es2022',minify:true,rollupOptions:{output:{inlineDynamicImports:true}}}});
 fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>Isolated Portfolio lifecycle</title><header><button id="host-only-control">Host-only counter</button><span id="host-counter">0</span><p id="host-caption">Unchanged synthetic host</p></header><main id="slotA"></main><main id="slotB"></main><script type="module" src="/host.js"></script>');
 console.log(JSON.stringify({genuineModuleSha256:digest,bundledHostSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(out,'host.js'))).digest('hex')}));
})().catch(err=>{console.error(err);process.exitCode=1;});
