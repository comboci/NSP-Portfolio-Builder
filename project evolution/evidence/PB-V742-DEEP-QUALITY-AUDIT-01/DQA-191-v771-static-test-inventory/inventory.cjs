const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const repo=path.resolve(process.argv[2]||'repo');
const ts=require(path.join(repo,'server/Frontend/node_modules/typescript'));
const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).filter(e=>!['node_modules','bin','obj','.git'].includes(e.name)).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const targets=['scripts','server/Editor','server/Frontend'].flatMap(d=>walk(path.join(repo,d))).filter(f=>/\.test\.cjs$/.test(f)).sort();
function analyze(file) {
 const data=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,data,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const declarations=[],matches=[],evaluations=[],sourceSlicing=[];
 const line=n=>ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1;
 function visit(n) {
  if(ts.isCallExpression(n)){
   const f=n.expression.getText(ast);
   if(['test','it'].includes(f)&&n.arguments[0]&&ts.isStringLiteralLike(n.arguments[0]))declarations.push({line:line(n),name:n.arguments[0].text});
   if(/^assert\.(match|doesNotMatch)$/.test(f))matches.push({line:line(n),operation:f,subject:n.arguments[0]?.getText(ast)});
   if(/\.slice$/.test(f)&&n.arguments.length>=1)sourceSlicing.push({line:line(n),expression:n.getText(ast).slice(0,200)});
  }
  if(ts.isNewExpression(n)&&n.expression.getText(ast)==='Function')evaluations.push({line:line(n),expression:n.getText(ast).slice(0,200)});
  ts.forEachChild(n,visit);
 }
 visit(ast);
 return {file:path.relative(repo,file),sha256:crypto.createHash('sha256').update(data).digest('hex'),totalLines:data.split('\n').length,declarations,matches,evaluations,sourceSlicing};
}
const files=targets.map(analyze);
const out={scope:'AST source inventory only; regex assertions can also check actual returned values, and new Function can evaluate real behavior but may depend on source boundaries. Lists are candidates, not an automatic failure or pass. No tests executed by this script.',files,totals:{files:files.length,declaredTests:files.reduce((a,f)=>a+f.declarations.length,0),regexAssertions:files.reduce((a,f)=>a+f.matches.length,0),newFunctionSites:files.reduce((a,f)=>a+f.evaluations.length,0),sliceSites:files.reduce((a,f)=>a+f.sourceSlicing.length,0)}};
console.log(JSON.stringify(out,null,2));
