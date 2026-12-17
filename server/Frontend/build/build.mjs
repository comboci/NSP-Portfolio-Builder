import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const frontend=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),root=path.resolve(frontend,'../..');
const dist=path.join(frontend,'dist'),proof=path.join(dist,'frontend-proof.json');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function walk(folder){return fs.readdirSync(folder,{withFileTypes:true}).flatMap(item=>{
 if(['node_modules','dist'].includes(item.name))return [];
 const file=path.join(folder,item.name);return item.isDirectory()?walk(file):[file];
});}
const lockFile=path.join(frontend,'package-lock.json'),manifestFile=path.join(frontend,'package.json');
const deploymentFile=path.join(root,'deployment.manifest.json');
const mapFiles={
 iran:path.join(root,'docs/map-sources','iran-provinces.vector.json'),
 world:path.join(root,'docs/map-sources','world-countries.vector.json')
};
const keepBytes=new Set([lockFile,manifestFile,deploymentFile]),keepMeta=new Set(Object.values(mapFiles));
const selectedInputs=new Map();
// Retain up to 256 KiB for each of three small JSON inputs; vector and
// ordinary editor/source bytes are never retained past their hash pass.
const snapshotLimit=256*1024;
const files=[...walk(frontend),...walk(path.join(root,'server/Editor/parts')),
 ...['portfolio-editor.html.in','workspace-client.js','storage-bridge.js','repository-bridge.js','sha256-http.js'].map(x=>path.join(root,'server/Editor',x)),
 ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(x=>path.join(root,'Portfolio Instruction',x)),
 ...Object.values(mapFiles),deploymentFile].sort();
const fingerprint=crypto.createHash('sha256');
for(const [index,file] of files.entries()){
 const data=fs.readFileSync(file),sha256=hash(data);
 if(keepBytes.has(file)||keepMeta.has(file)){
  selectedInputs.set(file,{sha256,bytes:data.length,data:keepBytes.has(file)&&data.length<=snapshotLimit?data:undefined});
 }
 if(index)fingerprint.update('\n');
 fingerprint.update(path.relative(root,file).replaceAll('\\','/')+'\t'+sha256);
}
const inputIdentity=fingerprint.digest('hex');
function fingerprintedBytes(file){
 const selected=selectedInputs.get(file);
 if(!selected)throw Error('Frontend fingerprint input missing: '+path.relative(root,file));
 // Unusually large JSON inputs are read on demand, not retained in memory.
 // Never consume a second read that no longer matches the fingerprint.
 if(selected.data)return selected.data;
 const data=fs.readFileSync(file);
 if(data.length!==selected.bytes||hash(data)!==selected.sha256)throw Error('Frontend fingerprint input changed during build: '+path.relative(root,file));
 return data;
}
const outputNames=['portfolio-app.js','portfolio-module.js','portfolio-account.js'];
function valid(){try{const p=JSON.parse(fs.readFileSync(proof,'utf8'));return p.schemaVersion===1&&p.inputIdentity===inputIdentity&&outputNames.every(name=>hash(fs.readFileSync(path.join(dist,name)))===p.files[name]);}catch{return false;}}
if(valid()){console.log('[PFB UI] Exact source and assets unchanged.');process.exit(0);}
if(process.argv.includes('--verify'))throw Error('Portfolio frontend source/assets differ. A normal source build is required; no restore or build was attempted.');
function command(program,args){const result=spawnSync(program,args,{cwd:frontend,stdio:'inherit',shell:process.platform==='win32'&&program==='npm'});if(result.status!==0)throw Error('Frontend tool failed: '+program);}
const lockBytes=fingerprintedBytes(lockFile),manifestBytes=fingerprintedBytes(manifestFile);
const lockHash=selectedInputs.get(lockFile).sha256,installed=path.join(frontend,'node_modules/.portfolio-lock');
const lock=JSON.parse(lockBytes.toString('utf8')),manifest=JSON.parse(manifestBytes.toString('utf8'));
const lockRoot=lock.packages?.[''];
// A lock receipt cannot authorize a package.json change that was not locked.
function ordered(value){
 if(Array.isArray(value))return value.map(ordered);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])]));
 return value;
}
const dependencyFields=['dependencies','devDependencies','optionalDependencies','peerDependencies','peerDependenciesMeta','engines'];
if(lock.lockfileVersion!==3||!lockRoot||lockRoot.name!==manifest.name||lockRoot.version!==manifest.version||
   dependencyFields.some(field=>JSON.stringify(ordered(lockRoot[field]??{}))!==JSON.stringify(ordered(manifest[field]??{})))){
 throw Error('Frontend package.json and package-lock.json differ; regenerate and verify the lockfile before building.');
}
// npm shrinkwrap takes precedence over package-lock.json. Do not claim that a
// package-lock receipt proves a shrinkwrap installation.
if(fs.existsSync(path.join(frontend,'npm-shrinkwrap.json')))throw Error('Portfolio frontend requires package-lock.json without npm-shrinkwrap.json.');
// A root override is not recorded as such in the lock root. Let npm ci
// validate that case without using or writing this package-lock-only receipt.
const canUseReceipt=!Object.hasOwn(manifest,'overrides')&&!Object.hasOwn(manifest,'workspaces');
const buildPackages=['typescript','vite','esbuild'];
function hasLockedBuildTools(){
 try{
  if(!fs.statSync(path.join(frontend,'node_modules/typescript/bin/tsc')).isFile())return false;
  return buildPackages.every(name=>{
   const locked=lock.packages?.['node_modules/'+name]?.version;
   const actual=JSON.parse(fs.readFileSync(path.join(frontend,'node_modules',name,'package.json'),'utf8'));
   return typeof locked==='string'&&actual.name===name&&actual.version===locked;
  });
 }catch{return false;}
}
function hasInstallReceipt(){
 try{return fs.readFileSync(installed,'utf8')===lockHash;}catch{return false;}
}
if(canUseReceipt&&hasInstallReceipt()&&hasLockedBuildTools()){
 console.log('[PFB UI] Lock receipt and local build tools validated; skipping npm ci.');
}else{
 console.log('[PFB UI] Frontend dependency receipt missing, stale or incomplete; running npm ci.');
 command('npm',['ci','--ignore-scripts','--no-audit','--no-fund']);
 if(hash(fs.readFileSync(lockFile))!==lockHash||hash(fs.readFileSync(manifestFile))!==selectedInputs.get(manifestFile).sha256||!hasLockedBuildTools()){
  throw Error('Frontend dependency validation failed after npm ci; lock receipt was not written.');
 }
 if(canUseReceipt)fs.writeFileSync(installed,lockHash);
}
// Keep TypeScript's disposable build info out of the source and published
// files. tsc owns source/config/compiler invalidation and still returns its
// normal diagnostics and exit code before Vite. npm ci replaces this cache.
command(process.execPath,['node_modules/typescript/bin/tsc','--project','tsconfig.json','--noEmit',
 '--incremental','--tsBuildInfoFile','node_modules/.portfolio-typecheck.tsbuildinfo']);
const {build}=await import('vite');const {createEnginePluginFactory}=await import('./engine-plugin.mjs');
const makeEnginePlugin=createEnginePluginFactory(root,{
 readDeploymentManifest:()=>fingerprintedBytes(deploymentFile).toString('utf8'),
 mapInfo(kind){
  const {sha256,bytes}=selectedInputs.get(mapFiles[kind]);
  return {sha256,bytes};
 }
});
// Rollup intentionally ignores React Server Component directives in these
// browser-only Ant Design bundles. Keep every other diagnostic visible.
function isAntdClientDirective(warning){
 if(warning.code!=='MODULE_LEVEL_DIRECTIVE'||typeof warning.message!=='string')return false;
 const message=warning.message.replaceAll('\\','/');
 return /^Module level directives cause errors when bundled, "use client" in "(?:[^"]*\/)?node_modules\/(?:antd|@ant-design\/icons)\/es\/[^"]+" was ignored\.$/.test(message);
}
for(const [entry,name,external] of [
 ['standalone.tsx','portfolio-app',[]],
 ['account.tsx','portfolio-account',[]],
 ['index.tsx','portfolio-module',['react','react-dom','react-dom/client','react/jsx-runtime','antd','@ant-design/icons','@ant-design/cssinjs']]
]){
 let clientDirectiveCount=0;
 await build({configFile:false,root:frontend,base:'./',plugins:[makeEnginePlugin()],esbuild:{jsx:'automatic'},
 // Browser library outputs must not depend on a Node process global.
 define:{'process.env.NODE_ENV':JSON.stringify('production')},
 build:{outDir:dist,emptyOutDir:false,target:'es2022',minify:true,lib:{entry:path.join(frontend,'src',entry),formats:['es'],fileName:()=>name+'.js'},
  rollupOptions:{external,onwarn(warning,warn){
   if(isAntdClientDirective(warning)){clientDirectiveCount++;return;}
   warn(warning);
  },output:{inlineDynamicImports:true}},sourcemap:false}});
 if(clientDirectiveCount)console.log('[PFB UI] '+name+': '+clientDirectiveCount+' browser-only Ant Design "use client" directives ignored as expected.');
}
const receipt={schemaVersion:1,inputIdentity,files:Object.fromEntries(outputNames.map(name=>[name,hash(fs.readFileSync(path.join(dist,name)))]))};
fs.writeFileSync(proof,JSON.stringify(receipt,null,2)+'\n');
