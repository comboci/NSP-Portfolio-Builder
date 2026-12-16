import {parse} from '@babel/parser';

// Authored classic handlers are interpreted against the module's lexical
// bindings. No eval/new Function and no functions installed on the host window.
// User values remain literal AST values; prototype traversal is forbidden.
const blocked=new Set(['__proto__','prototype','constructor','eval','Function']);
type Context={bindings:Record<string,any>;locals:Record<string,any>;self:unknown};
class Returned {constructor(readonly value:unknown){}}
function member(node:any,c:Context):{object:any;key:string}{
 const object=value(node.object,c),key=String(node.computed?value(node.property,c):node.property.name);
 if(blocked.has(key))throw Error('این دسترسی در آداپتور مجاز نیست.');return {object,key};
}
function assign(node:any,v:any,c:Context):any{
 if(node.type==='Identifier'){
  if(blocked.has(node.name))throw Error('Invalid assignment.');
  if(Object.hasOwn(c.locals,node.name))c.locals[node.name]=v;else if(Object.hasOwn(c.bindings,node.name))c.bindings[node.name]=v;else throw Error('Unknown command variable.');
 }else{const {object,key}=member(node,c);object[key]=v;}return v;
}
function value(n:any,c:Context):any{
 if(!n)return undefined;
 switch(n.type){
  case 'StringLiteral':case 'NumericLiteral':case 'BooleanLiteral':return n.value;
  case 'NullLiteral':return null;
  case 'ThisExpression':return c.self;
  case 'Identifier':
   if(blocked.has(n.name))throw Error('Invalid command.');
   if(n.name==='undefined')return undefined;
   if(Object.hasOwn(c.locals,n.name))return c.locals[n.name];
   if(Object.hasOwn(c.bindings,n.name))return c.bindings[n.name];
   throw Error('فرمان شناخته نشد: '+n.name);
  case 'MemberExpression':case 'OptionalMemberExpression':{
   const {object,key}=member(n,c);if(n.optional&&object==null)return undefined;return object[key];
  }
  case 'CallExpression':case 'OptionalCallExpression':{
   let fn,receiver;
   if(['MemberExpression','OptionalMemberExpression'].includes(n.callee.type)){const m=member(n.callee,c);receiver=m.object;if(n.callee.optional&&receiver==null)return undefined;fn=receiver[m.key];}
   else fn=value(n.callee,c);
   if(n.optional&&fn==null)return undefined;
   if(typeof fn!=='function')throw Error('فرمان قابل اجرا نیست.');
   const args=n.arguments.flatMap((arg:any)=>arg.type==='SpreadElement'?[...value(arg.argument,c)]:[value(arg,c)]);
   return Reflect.apply(fn,receiver,args);
  }
  case 'ObjectExpression':{
   const result:Record<string,any>={};
   for(const p of n.properties){if(p.type==='SpreadElement')Object.assign(result,value(p.argument,c));else{
    const key=p.computed?value(p.key,c):p.key.name??p.key.value;if(blocked.has(String(key)))throw Error('Invalid property.');result[key]=value(p.value,c);
   }}return result;
  }
  case 'ArrayExpression':return n.elements.flatMap((e:any)=>e?.type==='SpreadElement'?[...value(e.argument,c)]:[value(e,c)]);
  case 'TemplateLiteral':return n.quasis.map((q:any,i:number)=>q.value.cooked+(i<n.expressions.length?String(value(n.expressions[i],c)):'')).join('');
  case 'ConditionalExpression':return value(n.test,c)?value(n.consequent,c):value(n.alternate,c);
  case 'LogicalExpression':{const a=value(n.left,c);return n.operator==='&&'?a&&value(n.right,c):n.operator==='||'?a||value(n.right,c):a??value(n.right,c);}
  case 'BinaryExpression':{
   const a=value(n.left,c),b=value(n.right,c);
   switch(n.operator){case '+':return a+b;case '-':return a-b;case '*':return a*b;case '/':return a/b;case '%':return a%b;case '===':return a===b;case '!==':return a!==b;case '==':return a==b;case '!=':return a!=b;case '>':return a>b;case '<':return a<b;case '>=':return a>=b;case '<=':return a<=b;case 'in':return a in b;}
   throw Error('Unsupported command operator.');
  }
  case 'UnaryExpression':{if(n.operator==='typeof'){try{return typeof value(n.argument,c);}catch{return 'undefined';}}const a=value(n.argument,c);switch(n.operator){case '!':return !a;case '+':return +a;case '-':return -a;case 'void':return undefined;}throw Error('Unsupported unary command.');}
  case 'AssignmentExpression':{
   const op=n.operator;
   // An unknown compound operator is not a plain assignment. Reject it before
   // evaluating either operand, so it cannot silently replace a valid value.
   if(op!=='='&&op!=='+='&&op!=='-='&&op!=='*=')throw Error('Unsupported authored assignment operator.');
   const right=value(n.right,c);
   if(op==='=')return assign(n.left,right,c);
   const old=value(n.left,c);
   return assign(n.left,op==='+='?old+right:op==='-='?old-right:old*right,c);
  }
  case 'UpdateExpression':{const old=value(n.argument,c),next=n.operator==='++'?old+1:old-1;assign(n.argument,next,c);return n.prefix?next:old;}
  case 'SequenceExpression':return n.expressions.reduce((_last:any,e:any)=>value(e,c),undefined);
  case 'ArrowFunctionExpression':case 'FunctionExpression':return function(this:unknown,...args:unknown[]){const locals={...c.locals};n.params.forEach((p:any,i:number)=>{if(p.type!=='Identifier')throw Error('Unsupported callback parameter.');locals[p.name]=args[i];});const nested={...c,locals,self:n.type==='ArrowFunctionExpression'?c.self:this};try{return n.body.type==='BlockStatement'?statement(n.body,nested):value(n.body,nested);}catch(e){if(e instanceof Returned)return e.value;throw e;}};
  default:throw Error('Unsupported authored handler syntax: '+n.type);
 }
}
function statement(n:any,c:Context):any{
 switch(n.type){
  case 'BlockStatement':{let result;for(const s of n.body)result=statement(s,c);return result;}
  case 'ExpressionStatement':return value(n.expression,c);
  case 'ReturnStatement':throw new Returned(value(n.argument,c));
  case 'IfStatement':return value(n.test,c)?statement(n.consequent,c):n.alternate?statement(n.alternate,c):undefined;
  case 'VariableDeclaration':for(const d of n.declarations){if(d.id.type!=='Identifier')throw Error('Unsupported local binding.');c.locals[d.id.name]=value(d.init,c);}return;
  case 'EmptyStatement':return;
  case 'ThrowStatement':throw value(n.argument,c);
  default:throw Error('Unsupported authored command statement: '+n.type);
 }
}
export function authoredHandler(source:string,bindings:Record<string,any>,globals:Record<string,any>){
 const ast=parse('function action(event){'+source+'}',{sourceType:'script'}).program.body[0] as any;
 return function(this:unknown,event:Event){try{return statement(ast.body,{bindings,locals:{...globals,event},self:this});}catch(e){if(e instanceof Returned)return e.value;throw e;}};
}
