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
const files=[...walk(frontend),...walk(path.join(root,'server/Editor/parts')),
 ...['portfolio-editor.html.in','workspace-client.js','storage-bridge.js','repository-bridge.js','sha256-http.js'].map(x=>path.join(root,'server/Editor',x)),
 ...['feature.js','feature.json','SECTIONS_STRUCTURE.json'].map(x=>path.join(root,'Portfolio Instruction',x)),
 ...['iran-provinces.vector.json','world-countries.vector.json'].map(x=>path.join(root,'docs/map-sources',x)),path.join(root,'deployment.manifest.json')].sort();
const inputIdentity=hash(files.map(file=>path.relative(root,file).replaceAll('\\','/')+'\t'+hash(fs.readFileSync(file))).join('\n'));
const outputNames=['portfolio-app.js','portfolio-module.js','portfolio-account.js'];
function valid(){try{const p=JSON.parse(fs.readFileSync(proof,'utf8'));return p.schemaVersion===1&&p.inputIdentity===inputIdentity&&outputNames.every(name=>hash(fs.readFileSync(path.join(dist,name)))===p.files[name]);}catch{return false;}}
if(valid()){console.log('[PFB UI] Exact source and assets unchanged.');process.exit(0);}
if(process.argv.includes('--verify'))throw Error('Portfolio frontend source/assets differ. A normal source build is required; no restore or build was attempted.');
function command(program,args){const result=spawnSync(program,args,{cwd:frontend,stdio:'inherit',shell:process.platform==='win32'&&program==='npm'});if(result.status!==0)throw Error('Frontend tool failed: '+program);}
const lockHash=hash(fs.readFileSync(path.join(frontend,'package-lock.json'))),installed=path.join(frontend,'node_modules/.portfolio-lock');
if(!fs.existsSync(installed)||fs.readFileSync(installed,'utf8')!==lockHash){
 command('npm',['ci','--ignore-scripts','--no-audit','--no-fund']);fs.writeFileSync(installed,lockHash);
}
command(process.execPath,['node_modules/typescript/bin/tsc','--project','tsconfig.json','--noEmit']);
const {build}=await import('vite');const {enginePlugin}=await import('./engine-plugin.mjs');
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
 await build({configFile:false,root:frontend,base:'./',plugins:[enginePlugin(root)],esbuild:{jsx:'automatic'},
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
