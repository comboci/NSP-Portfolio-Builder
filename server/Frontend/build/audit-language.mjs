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
// Optional source-only UI sink inventory. A literal matching the dictionary is
// not proof that the rendering path consumes a translation. Dynamic values,
// user-authored content and legacy markup fragments remain review candidates.
const inventoryMode=process.argv.includes('--ui-sinks');
const sinks=[];
const visibleAttributes=new Set(['title','placeholder','aria-label','aria-description','alt','label','description','tooltip','message']);
const textFields=new Set(['textContent','innerText','title','placeholder','ariaLabel','alt']);
const naturalLanguage=value=>/[\u0600-\u06ff]|[A-Za-z]{2,}/u.test(value);
function sink(node,kind,value,classification){
 const text=typeof value==='string'?value.trim():null;
 if(text&&!naturalLanguage(text))return;
 if(typeof value==='string'&&!text)return;
 const file=node.getSourceFile(),line=file.getLineAndCharacterOfPosition(node.getStart()).line+1;
 const language=text?/[\u0600-\u06ff]/u.test(text)?'fa-containing':'en-containing':'dynamic';
 sinks.push({file:relative(root,file.fileName),line,kind,classification,language,
  ...(text?{text,dictionaryKeyPresent:language==='fa-containing'?en.has(text):fa.has(text)}:{})});
}
function expressionSink(node,kind,value){
 if(!value)return;
 if(ts.isStringLiteralLike(value))return sink(node,kind,value.text,'literal-review');
 if(ts.isCallExpression(value)){
  const fn=value.expression,name=ts.isIdentifier(fn)?fn.text:ts.isPropertyAccessExpression(fn)?fn.name.text:'';
  if(['t','recoveryText','officeText'].includes(name))return sink(node,kind,value.arguments[0]&&ts.isStringLiteralLike(value.arguments[0])?value.arguments[0].text:null,'translation-call');
 }
 if(ts.isTemplateExpression(value)){
  for(const part of [value.head,...value.templateSpans.map(span=>span.literal)])
   sink(part,kind,part.text,'template-fragment-review');
  for(const span of value.templateSpans)expressionSink(span.expression,kind+':interpolation',span.expression);
  return;
 }
 if(ts.isConditionalExpression(value)&&ts.isStringLiteralLike(value.whenTrue)&&ts.isStringLiteralLike(value.whenFalse)){
  sink(value.whenTrue,kind,value.whenTrue.text,'conditional-branch-review');
  sink(value.whenFalse,kind,value.whenFalse.text,'conditional-branch-review');return;
 }
 sink(node,kind,null,'dynamic-review');
}
function markupSinks(node,value,classification='markup-literal-review'){
 // Literal HTML fragments only. No claim about the assembled/rendered DOM.
 if(!/<[a-z][\s>]/i.test(value)&&!/<[a-z][a-z0-9-]+[\s>]/i.test(value)&&!/>[^<>]+</.test(value))return;
 for(const m of value.matchAll(/\b(title|placeholder|aria-label|aria-description|alt)\s*=\s*(["'])([^"']+)\2/gi))
  sink(node,'legacy-html-attribute:'+m[1],m[3],classification);
 for(const m of value.matchAll(/>([^<>]+)</g))
  sink(node,'legacy-html-text',m[1],classification);
}
function inspectSink(node){
 if(ts.isJsxText(node))return sink(node,'jsx-text',node.getText(),'literal-review');
 if(ts.isJsxAttribute(node)){
  const name=node.name.getText();if(!visibleAttributes.has(name)||!node.initializer)return;
  const v=node.initializer;return expressionSink(node,'jsx-attribute:'+name,ts.isJsxExpression(v)?v.expression:v);
 }
 if(ts.isJsxExpression(node)&&!ts.isJsxAttribute(node.parent))return expressionSink(node,'jsx-child',node.expression);
 if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(node.left)&&textFields.has(node.left.name.text))
  return expressionSink(node,'dom-assignment:'+node.left.name.text,node.right);
 if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='setAttribute'){
  const [name,value]=node.arguments;if(name&&ts.isStringLiteralLike(name)&&visibleAttributes.has(name.text))return expressionSink(node,'dom-attribute:'+name.text,value);
 }
 // Template spans can hold user data, functions or localized values. Preserve
 // that uncertainty rather than treating the entire string as a translation.
 if(ts.isTemplateExpression(node)){
  const template=[node.head.text,...node.templateSpans.map(span=>'⟦…⟧'+span.literal.text)].join('');
  markupSinks(node,template,'markup-template-review');
 }
 if(ts.isCallExpression(node)){
  const fn=node.expression;
  const name=ts.isIdentifier(fn)?fn.text:ts.isPropertyAccessExpression(fn)?fn.name.text:'';
  if(['alert','confirm','prompt','notify','toast','confirmAsync','promptAsync'].includes(name))
   expressionSink(node,'dialog-or-notice:'+name,node.arguments[0]);
  if(ts.isPropertyAccessExpression(fn)&&['message','notification'].includes(fn.expression.getText())&&
     ['success','warning','error','info','open'].includes(name))
   expressionSink(node,'ant-notice:'+name,node.arguments[0]);
 }
 if(ts.isStringLiteralLike(node))markupSinks(node,node.text);
}
let count=0;
function scan(dir){
 for(const item of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,item.name);
  if(item.isDirectory()){scan(path);continue;}
  if(!/\.(?:js|tsx?)$/.test(path))continue;
  const file=source(path);
  visit(file,node=>{
   if(inventoryMode)inspectSink(node);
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
if(inventoryMode){
 const counts={};for(const item of sinks)counts[item.classification]=(counts[item.classification]||0)+1;
 console.log(JSON.stringify({scope:'Static source UI sink candidates, NOT rendered localization coverage',literalCalls:count,english:en.size,persian:fa.size,dictionaryIssues:issues.length,sinkCounts:counts,sinks},null,2));
 if(issues.length)process.exitCode=1;
}else{
 console.log({literalCalls:count,english:en.size,persian:fa.size,issues:issues.length});
 if(issues.length){console.error(issues.join('\n'));process.exitCode=1;}
}
