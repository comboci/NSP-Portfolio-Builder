'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const lab=fs.realpathSync(process.argv[2]), repo="/workspace/shared/pb-rr115-keyboard-40a519e/candidate-source";
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
const frontend=path.join(repo,'server','Frontend'),source=fs.realpathSync(process.argv[3]),label=process.argv[4];
assert(['base','candidate','release'].includes(label));
const digest=crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const proof=JSON.parse(fs.readFileSync(path.join(path.dirname(source),'frontend-proof.json')));
assert.equal(proof.files['portfolio-module.js'],digest);
const out=path.join(lab,'host-'+label);
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const {build}=await import(pathToFileURL(path.join(frontend,'node_modules/vite/dist/node/index.js')).href);
 const fixture='import {mountPortfolio} from '+JSON.stringify(source)+';\n'+[
 "const leases={};const objIds=new WeakMap();let sequence=0;",
 "const root=document.querySelector('body');const session={user:'synthetic-font-host',role:'manager'};",
 "function mount(name){if(leases[name])return false;const c=document.querySelector('#mount-'+name+'-content');leases[name]=mountPortfolio(c,{baseUrl:new URL('/backend/',location.href).href,databaseProvider:'sqlite-mig006',session,permissions:{canWrite:()=>true}});return true;}",
 "async function unmount(name){if(!leases[name])return false;const ok=await leases[name].unmount();if(ok)delete leases[name];return ok;}",
 "function snapshot(){return [...document.fonts].filter(f=>/Source Sans Pro/i.test(f.family)).map(f=>{if(!objIds.has(f))objIds.set(f,++sequence);return {id:objIds.get(f),family:f.family,weight:f.weight,style:f.style,status:f.status};}).sort((a,b)=>a.id-b.id);}",
 "if(new URL(location.href).searchParams.get('hostFont')==='yes'){const s=document.createElement('style');s.textContent='@font-face{font-family:Source Sans Pro Semibold;src:url(/backend/fonts/source-sans-pro-semibold.woff2) format(woff2);font-style:normal;font-weight:400;} #host-demo{font-family:Source Sans Pro Semibold,sans-serif}';document.head.append(s);}",
 "for(const n of ['a','b'])for(const [o,fn] of Object.entries({mount,unmount}))document.querySelector('#'+o+'-'+n).onclick=async()=>{document.body.dataset.last='pending';document.body.dataset.last=String(await fn(n));};",
 "globalThis.fontQa={snapshot,ownerSample:()=>document.querySelector('#host-demo'),mount,unmount};document.body.dataset.ready='true';"
 ].join('\n');
 await build({configFile:false,root:frontend,define:{'process.env.NODE_ENV':JSON.stringify('production')},
   resolve:{dedupe:['react','react-dom','antd','@ant-design/icons','@ant-design/cssinjs']},
   plugins:[{name:'isolated-host-entry',resolveId:id=>id.endsWith('pb-qa-host-fixture')?'\0pb-qa-host-fixture':null,load:id=>id==='\0pb-qa-host-fixture'?fixture:null}],
   build:{outDir:out,emptyOutDir:true,lib:{entry:'pb-qa-host-fixture',formats:['es'],fileName:()=> 'host.js'},target:'es2022',minify:true,rollupOptions:{output:{inlineDynamicImports:true}}}});
 fs.writeFileSync(path.join(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>Owned two-container font host</title><style>body{margin:0}header{font:16px sans-serif;background:#27465a;color:white;padding:12px;display:flex;gap:12px;align-items:center}main{display:grid;grid-template-columns:1fr 1fr;gap:8px}section{min-height:75vh;max-width:100%;overflow:hidden}</style><header><strong id="host-demo">Host font sample · Portfolio QA</strong><button id="mount-a">Mount A</button><button id="mount-b">Mount B</button><button id="unmount-a">Unmount A</button><button id="unmount-b">Unmount B</button></header><main><section id="mount-a-placeholder"></section><section id="mount-b-placeholder"></section></main><script>document.querySelector("#mount-a-placeholder").id="mount-a-content";document.querySelector("#mount-b-placeholder").id="mount-b-content"</script><script type="module" src="/host.js"></script>');
 console.log(JSON.stringify({genuineModuleSha256:digest,bundledHostSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(out,'host.js'))).digest('hex')}));
})().catch(err=>{console.error(err);process.exitCode=1;});
