const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const repo=path.resolve(process.argv[2]||'repo'),editor=path.join(repo,'server/Editor');
const ts=require(path.join(repo,'server/Frontend/node_modules/typescript'));
const {scopedFragments}=require(path.join(editor,'assemble-editor.cjs'));
const template=fs.readFileSync(path.join(editor,'portfolio-editor.html.in'),'utf8');
const aliases={'@sha256-http':'sha256-http.js','@storage-bridge':'storage-bridge.js'};
const scripts=[];
for(const m of template.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 if(/type="application\/json"/.test(m[1]))continue;
 const src=/src="([^"]+)"/.exec(m[1])?.[1],ref=/<!-- NSP:include ([^\r\n]+?) -->/.exec(m[2])?.[1];
 if(src){scripts.push({path:src==='./workspace-client.js'?'server/Editor/workspace-client.js':src==='./Portfolio%20Instruction/feature.js'?'Portfolio Instruction/feature.js':src,kind:'external'});continue}
 if(ref){const f=aliases[ref]||ref;scripts.push({path:'server/Editor/'+f,kind:'include'});for(const part of scopedFragments[f]||[])scripts.push({path:'server/Editor/'+part,kind:'scoped-fragment',owner:f});}
}
function file(src){
 const data=fs.readFileSync(path.join(repo,src.path),'utf8'),ast=ts.createSourceFile(src.path,data,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const line=n=>ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1;
 const writes=[],events=[],observers=[],timers=[];
 function visit(n){
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken){
   const lhs=n.left.getText(ast);
   if(['render','go'].includes(lhs)||/^(?:V|V13|window\.V13)\.[\w$][\w$.]*$/.test(lhs))writes.push({line:line(n),target:lhs.replace(/^(V|V13|window\.V13)\./,'V13.'),rhsKind:ts.SyntaxKind[n.right.kind]});
  }
  if(ts.isCallExpression(n)){
   const name=n.expression.getText(ast);
   if(/\.(addEventListener|removeEventListener)$/.test(name))events.push({line:line(n),target:name,operation:name.endsWith('addEventListener')?'add':'remove',event:n.arguments[0]&&ts.isStringLiteralLike(n.arguments[0])?n.arguments[0].text:'dynamic'});
   if(/^(setInterval|clearInterval|requestAnimationFrame|cancelAnimationFrame|setTimeout|clearTimeout)$/.test(name))timers.push({line:line(n),name});
  }
  if(ts.isNewExpression(n)&&/^(MutationObserver|ResizeObserver|IntersectionObserver|AbortController)$/.test(n.expression.getText(ast)))observers.push({line:line(n),name:n.expression.getText(ast)});
  ts.forEachChild(n,visit);
 }
 visit(ast);return {...src,sha256:crypto.createHash('sha256').update(data).digest('hex'),writes,events,observers,timers};
}
const entries=scripts.map(file),groups={};
for(const f of entries)for(const w of f.writes){(groups[w.target]??=[]).push({file:f.path,line:w.line,rhsKind:w.rhsKind})}
const overlaps=Object.entries(groups).filter(([k,arr])=>new Set(arr.map(x=>x.file)).size>1).map(([target,sites])=>({target,sites})).sort((a,b)=>b.sites.length-a.sites.length);
const allScriptFiles=fs.readdirSync(path.join(editor,'parts/scripts')).filter(x=>x.endsWith('.js')).map(x=>'server/Editor/parts/scripts/'+x);
const included=new Set(entries.map(f=>f.path));
const out={scope:'Actual active legacy template include and explicit composition, static AST inventory. V/V13 alias normalization and repeat assignments are candidates, not proof of conflict or dead code. React bridge/engine-plugin layers require manual ownership correlation. No test execution by this script.',entries,overlaps,unreferencedInEditorTemplate:allScriptFiles.filter(x=>!included.has(x)),totals:{files:entries.length,writes:entries.reduce((n,f)=>n+f.writes.length,0),eventCallSites:entries.reduce((n,f)=>n+f.events.length,0),observerAndAbortSites:entries.reduce((n,f)=>n+f.observers.length,0),timerSites:entries.reduce((n,f)=>n+f.timers.length,0),crossFileWriteTargets:overlaps.length}};
console.log(JSON.stringify(out,null,2));
