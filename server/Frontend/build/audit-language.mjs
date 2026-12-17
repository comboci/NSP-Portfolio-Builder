// Standalone source audit: node build/audit-language.mjs
// No browser, application initialization, network, or build side effects.
import ts from 'typescript';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {relative,join} from 'node:path';
const root=fileURLToPath(new URL('../../',import.meta.url));
const issues=[];
const en=new Set(),fa=new Set();
function source(file){
 return ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
}
function visit(node,fn){
 fn(node);
 ts.forEachChild(node,child=>{visit(child,fn);});
}
function report(node,reason){
 const file=node.getSourceFile();
 const line=file.getLineAndCharacterOfPosition(node.getStart()).line+1;
 issues.push(relative(root,file.fileName)+':'+line+' '+reason);
}
for(const path of ['language.tsx','editor-messages.ts']){
 const file=source(join(root,'Frontend/src',path));
 visit(file,node=>{
  if(!ts.isVariableDeclaration(node)||!node.initializer||!ts.isObjectLiteralExpression(node.initializer))return;
  const name=node.name.getText();
  const keys=['words','editorEnglish'].includes(name)?en:['officePersian','editorPersian'].includes(name)?fa:null;
  if(!keys)return;
  for(const entry of node.initializer.properties){
   if(!ts.isPropertyAssignment(entry)||!ts.isStringLiteralLike(entry.name)||!ts.isStringLiteralLike(entry.initializer)||!entry.initializer.text.trim()){
    report(entry,'Expected a non-empty literal translation');continue;
   }
   if(keys.has(entry.name.text))report(entry,'Duplicate key '+entry.name.text);
   keys.add(entry.name.text);
  }
 });
}
let count=0;
function scan(dir){
 for(const item of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,item.name);
  if(item.isDirectory()){scan(path);continue;}
  if(!/\.(?:js|tsx?)$/.test(path))continue;
  const file=source(path);
  visit(file,node=>{
   if(!ts.isCallExpression(node)&&!ts.isNewExpression(node))return;
   const fn=node.expression;
   const name=ts.isIdentifier(fn)?fn.text:ts.isPropertyAccessExpression(fn)?fn.name.text:'';
   if(!['t','alert','notify','prompt','confirm','toast','Error','confirmAsync','promptAsync'].includes(name))return;
   const arg=node.arguments?.[0];
   if(!arg||!ts.isStringLiteralLike(arg)||!arg.text.trim())return;
   const key=arg.text;
   count++;
   if(/[\u0600-\u06ff]/u.test(key)){
    if(!en.has(key))report(arg,'Missing English: '+key);
   }else if(/[a-z]/i.test(key)&&!fa.has(key)&&key!=='Remove default Page Number from this portfolio?'){
    report(arg,'Missing Persian: '+key);
   }
  });
 }
}
scan(join(root,'Frontend/src'));
scan(join(root,'Editor'));
console.log({literalCalls:count,english:en.size,persian:fa.size,issues:issues.length});
if(issues.length){console.error(issues.join('\n'));process.exitCode=1;}
