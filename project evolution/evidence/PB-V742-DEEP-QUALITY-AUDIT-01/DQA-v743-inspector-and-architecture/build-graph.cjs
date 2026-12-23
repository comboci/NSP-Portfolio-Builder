const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=process.argv[2],tree=process.argv[3],out=process.argv[4],parser=require(path.join(root,'server/Frontend/node_modules/@babel/parser'));
const get=p=>cp.execFileSync('git',['show',tree+':'+p],{cwd:root,maxBuffer:20*1024*1024}).toString('utf8');
const inventory=cp.execFileSync('git',['ls-tree','-r','--name-only',tree],{cwd:root,maxBuffer:20*1024*1024}).toString('utf8').trim().split('\n'),existing=new Set(inventory);
const files=new Map(),edges=[],calls=new Map(),definitions=new Map(),errors=[];
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function add(f){if(!files.has(f)){const content=get(f);files.set(f,{path:f,sha256:sha(content),bytes:Buffer.byteLength(content)})}return files.get(f)}
function edge(from,to,kind,line,extra={}){edges.push({from,to,kind,line,...extra})}
function resolve(from,spec){if(spec==='virtual:portfolio-engine')return {to:'server/Frontend/build/engine-plugin.mjs',kind:'bundler_virtual_module'};if(!spec.startsWith('.'))return{to:spec,kind:'external_package'};const clean=spec.split('?')[0];const f=path.posix.normalize(path.posix.join(path.posix.dirname(from),clean));for(const p of [f,f+'.ts',f+'.tsx',f+'.js',f+'/index.ts',f+'/index.tsx'])if(existing.has(p))return{to:p,kind:spec.includes('?inline')?'inline_asset':'local_import'};return {to:f,kind:'unresolved_local_import'};}
function walk(f,ast){
 const visit=(node,owner='<module>',parent=null)=>{
  if(!node||typeof node!=='object')return;
  if(node.type==='FunctionDeclaration'||node.type==='FunctionExpression'||node.type==='ArrowFunctionExpression'||node.type==='ObjectMethod'||node.type==='ClassMethod'){
   const n=node.id?.name||((parent?.type==='VariableDeclarator')?parent.id?.name:undefined)||((parent?.type==='AssignmentExpression')?parent.left?.name:undefined)||node.key?.name;
   if(n){owner=n;const a=definitions.get(n)||[];a.push({file:f,line:node.loc?.start.line??null});definitions.set(n,a)}
  }
  if(['ImportDeclaration','ExportAllDeclaration','ExportNamedDeclaration'].includes(node.type)&&node.source?.value){const x=resolve(f,node.source.value);edge(f,x.to,x.kind,node.loc?.start.line,{specifier:node.source.value})}
  if(node.type==='CallExpression'||node.type==='OptionalCallExpression'){
   const c=node.callee;let target=c?.type==='Identifier'?c.name:null;
   if(c?.type==='Import'&&node.arguments[0]?.type==='StringLiteral'){const x=resolve(f,node.arguments[0].value);edge(f,x.to,'dynamic_'+x.kind,node.loc?.start.line)}
   if(c?.type==='Identifier'&&c.name==='require'&&node.arguments[0]?.type==='StringLiteral'){const x=resolve(f,node.arguments[0].value);edge(f,x.to,'require_'+x.kind,node.loc?.start.line)}
   if(['MemberExpression','OptionalMemberExpression'].includes(c?.type)){let x=c;const parts=[];while(['MemberExpression','OptionalMemberExpression'].includes(x?.type)){parts.unshift(x.computed?(x.property?.value??'?'):x.property?.name);x=x.object}if(['V13','V','window','N','M'].includes(x?.name))target=[x.name,...parts].join('.')}
   if(target){const k=[f,owner,target].join('|'),v=calls.get(k)||{file:f,caller:owner,target,count:0,firstLine:node.loc?.start.line};v.count++;calls.set(k,v)}
  }
  for(const [k,v] of Object.entries(node))if(!['loc','start','end','leadingComments','trailingComments','innerComments','comments','tokens','extra'].includes(k)){if(Array.isArray(v))for(const x of v)if(x?.type)visit(x,owner,node);else{}else if(v?.type)visit(v,owner,node);}
 };
 visit(ast)
}
const ts=inventory.filter(p=>/^server\/Frontend\/src\/.+\.tsx?$/.test(p)&&!p.endsWith('.d.ts'));
for(const f of ts){add(f);try{walk(f,parser.parse(get(f),{sourceType:'module',plugins:['typescript','jsx']}))}catch(e){errors.push({file:f,error:e.message})}}
const html='server/Editor/portfolio-editor.html.in',entry='server/Frontend/build/engine-plugin.mjs';add(html);add(entry);
const template=get(html),includes=[...template.matchAll(/<!-- NSP:include ([^\r\n]+?) -->/g)];
const aliases={'@sha256-http':'sha256-http.js','@storage-bridge':'storage-bridge.js','@world-map':'../../docs/map-sources/world-countries.vector.json','@iran-map':'../../docs/map-sources/iran-provinces.vector.json'};
const ordered=[];
for(const m of includes){const key=m[1],f=path.posix.normalize('server/Editor/'+(aliases[key]||key));ordered.push(f);edge(html,f,'legacy_ordered_include',template.slice(0,m.index).split('\n').length,{order:ordered.length});if(!existing.has(f)){errors.push({file:f,error:'include missing'});continue;}add(f);if(!f.endsWith('.js'))continue;
 let source=get(f);source=source.replace(/^\/\/ NSP:compose ([^\r\n]+)\r?\n/gm,(all,part,offset)=>{const fragment=path.posix.normalize('server/Editor/'+part);add(fragment);edge(f,fragment,'legacy_composed_fragment',source.slice(0,offset).split('\n').length);return get(fragment)+'\n';});
 try{walk(f,parser.parse(source,{sourceType:'script',allowReturnOutsideFunction:false}))}catch(e){errors.push({file:f,error:e.message})}}
for(const f of ['server/Program.cs','server/LocalPortfolioAccounts.cs','server/NSP.Portfolio.Server.csproj','server/Frontend/build/build.mjs','src-tauri/src/main.rs','src-tauri/tauri.conf.json','native-ui/index.html','server/Editor/portfolio-shell.html.in'])add(f);
edge('server/Program.cs','server/Editor/portfolio-shell.html.in','server_shell_entry',199);edge('server/Editor/portfolio-shell.html.in','server/Frontend/src/standalone.tsx','script_bundle_entry',3);edge('server/LocalPortfolioAccounts.cs','server/Frontend/src/account.tsx','account_bundle_entry',168);edge('server/Frontend/build/build.mjs','server/Frontend/src/index.tsx','module_bundle_entry',135);edge('server/Frontend/build/engine-plugin.mjs',html,'assemble_legacy_order',null);edge('src-tauri/tauri.conf.json','native-ui/index.html','native_frontend_dist',7);
const rawCalls=[...calls.values()].map(x=>({...x,candidateDefinitions:definitions.get(x.target)||[],resolution:x.target.includes('.')?'dynamic_member':definitions.has(x.target)?'named_candidate_not_lexically_proven':'external_or_unresolved'}));
const graph={task:'DQA-002',audited_main:'60d1c059c73d33d1de4b7e4592f0f3c76037ba44',tree,method:'Babel AST on exact tracked TS/TSX modules and assembled legacy script order; static import resolution, explicit compose edges, grouped direct/member call sites. Named candidates do not assert lexical runtime dispatch. C# and native entry edges hand-mapped; full dynamic dispatch and server DI graph not proven.',nodes:[...files.values()],edges,legacy_include_order:ordered,definitions:Object.fromEntries(definitions),callSites:rawCalls,parse_errors:errors,unresolved_local_imports:edges.filter(x=>x.kind.includes('unresolved')),metrics:{sourceNodes:files.size,edges:edges.length,legacyIncludes:ordered.length,callSiteGroups:rawCalls.length,namedDefinitions:definitions.size,parseErrors:errors.length}};
fs.writeFileSync(out,JSON.stringify(graph,null,2)+'\n');console.log(JSON.stringify({metrics:graph.metrics,errors,unresolved:graph.unresolved_local_imports}));
