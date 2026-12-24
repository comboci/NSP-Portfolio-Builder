import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parse } from '@babel/parser';

// Compose the ACTUAL editor include order. This is a build-time adapter, never
// eval, a second application boot, an iframe, or a separately maintained engine.
export function createEnginePluginFactory(root,inputs) {
 const editor=path.join(root,'server/Editor');
 const read=name=>fs.readFileSync(path.resolve(editor,name),'utf8').replace(/\r\n/g,'\n');
 const scoped={
  'parts/scripts/app-bootstrap.js':['parts/fragments/workspace-model.js'],
  'parts/scripts/editor-engine.js':['parts/fragments/editor-inspector.js','parts/fragments/editor-pointer.js'],
  'parts/scripts/v265-repository-projects.js':['repository-bridge.js']
 };
 const aliases={'@sha256-http':'sha256-http.js','@storage-bridge':'storage-bridge.js'};
 function include(name) {
  if(name==='@world-map'||name==='@iran-map'){
   const kind=name==='@world-map'?'world':'iran';
   if(inputs){
    const {sha256,bytes}=inputs.mapInfo(kind);
    return JSON.stringify({external:true,kind,sha256,bytes});
   }
   const bytes=fs.readFileSync(path.join(root,'docs/map-sources',kind==='world'?'world-countries.vector.json':'iran-provinces.vector.json'));
   return JSON.stringify({external:true,kind,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length});
  }
  name=aliases[name]||name;
  const text=read(name),matches=[...text.matchAll(/^\/\/ NSP:compose (.+)$/gm)].map(x=>x[1]);
  if(JSON.stringify(matches)!==JSON.stringify(scoped[name]||[]))throw Error('Unexpected editor composition: '+name);
  return text.replace(/^\/\/ NSP:compose (.+)$/gm,(_,fragment)=>read(fragment));
 }
 // Cache only the immutable virtual module source for this build invocation.
 // Every output still receives fresh plugin hooks and its own Rollup graph.
 let preparedSource;
 function prepare(){
   const manifest=inputs?inputs.readDeploymentManifest():fs.readFileSync(path.join(root,'deployment.manifest.json'),'utf8');
   const version=Number(JSON.parse(manifest).version.split('.')[0]);
   const html=read('portfolio-editor.html.in').replaceAll('@@NSP_BROWSER_VERSION@@',String(version))
    .replace(/<!-- NSP:include ([^\r\n]+?) -->/g,(_,name)=>include(name));
   const scripts=[],data=[];
   // Extract classic scripts first: they contain authored HTML templates
   // with <style> strings (e.g. Work research). Those are not shell CSS.
   let markup=html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(_,attrs,body)=>{
    if(/type="application\/json"/.test(attrs)){data.push('<script'+attrs+'>'+body+'</script>');return '';}
    const src=/src="([^"]+)"/.exec(attrs)?.[1];
    if(src){
     if(src==='./workspace-client.js')scripts.push(read('workspace-client.js'));
     else if(src==='./Portfolio%20Instruction/feature.js')scripts.push(fs.readFileSync(path.join(root,'Portfolio Instruction/feature.js'),'utf8'));
     else throw Error('Unregistered classic editor script: '+src);
    }else scripts.push(body);
    return '';
   });
   const css=[...markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(x=>x[1]).join('\n');
   markup=markup.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
   const head=/<head>([\s\S]*?)<\/head>/i.exec(markup)?.[1]||'';
   const body=/<body>([\s\S]*?)<\/body>/i.exec(markup)?.[1]||'';
   markup=head.replace(/<title>[\s\S]*?<\/title>/gi,'')+body+data.join('');
   const source=scripts.join('\n;\n');
   const ast=parse(source,{sourceType:'script',allowReturnOutsideFunction:false});
   // Existing async command handlers can await host UI without changing their
   // return contract. Synchronous domain functions are deliberately not made
   // async by an unsafe blanket rewrite.
   const dialogEdits=[];
   function dialogs(node,asyncContext=false,parent=null){
    if(!node||typeof node!=='object')return;
    if(/^(?:Function|ArrowFunction|ObjectMethod|ClassMethod)/.test(node.type))asyncContext=!!node.async;
    if(node.type==='CallExpression'&&asyncContext&&node.callee.type==='Identifier'&&['confirm','prompt'].includes(node.callee.name))
     dialogEdits.push({start:node.callee.start,end:node.callee.end,text:(parent?.type==='AwaitExpression'?'':'await ')+'env.ui.'+node.callee.name+'Async'});
    for(const [key,value] of Object.entries(node)){
     if(['loc','start','end','extra'].includes(key))continue;
     if(Array.isArray(value))value.forEach(child=>dialogs(child,asyncContext,node));else if(value&&typeof value==='object')dialogs(value,asyncContext,node);
    }
   }
   dialogs(ast.program);
   let adaptedSource=source;
   for(const edit of dialogEdits.sort((a,b)=>b.start-a.start))adaptedSource=adaptedSource.slice(0,edit.start)+edit.text+adaptedSource.slice(edit.end);
   const bindings=new Map();
   function names(pattern,mutable){
    if(pattern.type==='Identifier')bindings.set(pattern.name,mutable);
    else if(pattern.type==='ObjectPattern')for(const p of pattern.properties)names(p.value||p.argument,mutable);
    else if(pattern.type==='ArrayPattern')for(const p of pattern.elements)if(p)names(p,mutable);
    else if(pattern.type==='AssignmentPattern')names(pattern.left,mutable);
   }
   for(const node of ast.program.body){
    if(node.type==='FunctionDeclaration'&&node.id)bindings.set(node.id.name,true);
    if(node.type==='VariableDeclaration')for(const declaration of node.declarations)names(declaration.id,node.kind!=='const');
   }
   const descriptors=[...bindings].map(([name,mutable])=>JSON.stringify(name)+':{enumerable:true,get:()=>'+name+(mutable?',set:value=>{'+name+'=value}':'')+'}').join(',');
   return `export const markup=${JSON.stringify(markup)};export const legacyCss=${JSON.stringify(css)};export const version=${version};
export function boot(env){
 const window=env.window,globalThis=window,document=env.document,V13=window.V13;
 const fetch=env.fetch,localStorage=env.localStorage,sessionStorage=env.sessionStorage,history=env.history,location=env.location;
 const alert=env.alert,confirm=env.confirm,prompt=env.prompt;
 const setTimeout=env.setTimeout,clearTimeout=env.clearTimeout,setInterval=env.setInterval,clearInterval=env.clearInterval;
 const requestAnimationFrame=env.requestAnimationFrame,cancelAnimationFrame=env.cancelAnimationFrame;
 const MutationObserver=env.MutationObserver,ResizeObserver=env.ResizeObserver;
 const module=undefined,exports=undefined,URL=window.URL;
 const bindings=Object.defineProperties(Object.create(null),{${descriptors}});
 env.bind(bindings);
 ${adaptedSource}
 const legacyRender=render;
 render=function(){const result=legacyRender.apply(this,arguments);env.changed();return result;};
 Object.assign(V13.ui,env.ui);
 const legacyGo=go;go=async function(destination){if(!env.canNavigate(destination))return false;return legacyGo(destination);};
 const engine={bindings,get workspace(){return state},get route(){return tab},get menu(){return menuGroups},
  get storage(){return V13},navigate:destination=>go(destination),refresh:()=>render(),
  async close(){if(V13.printPending||V13.printCheckPending||V13.diskOperationActive)return false;if(V13.persistencePending)await V13.flushStorage();if(V13.saveBlocked||V13.saveError){if(V13.canRetireFailedStartupRead?.())return env.canNavigate('dashboard');return false;}return await go('dashboard')!==false;},
  dispose(){V13.v288DisposeContinuous?.();V13.editor?.resetAll?.();V13.nsp?.disposeQueryUi?.();}
 };
 env.changed();return engine;
}`;
 }
 return ()=>({name:'nsp-portfolio-engine',resolveId:id=>id==='virtual:portfolio-engine'?'\0portfolio-engine':null,
  load(id){return id==='\0portfolio-engine'?(preparedSource??=prepare()):null;}
 });
}
export function enginePlugin(root){return createEnginePluginFactory(root)();}
