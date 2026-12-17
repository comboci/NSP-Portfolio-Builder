const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");const ts=require(process.env.TS_MODULE||"typescript");
const source=fs.readFileSync("server/Frontend/src/legacy-surface.tsx","utf8");
const ast=ts.createSourceFile("legacy-surface.tsx",source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
assert.equal(ast.parseDiagnostics.length,0);
const p=source.slice(source.indexOf("  const route=runtime.engine.route;"),source.indexOf("  const slots=new Map<HTMLElement,HTMLElement>();"));
assert.ok(p.includes("canvas.scrollTop===0"));
const js=ts.transpileModule(p,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022}});
assert.deepEqual(js.diagnostics,[]);
function check(name,o,top,writes){
 const slot={},other={},shadow={},ed={querySelector:s=>s===".v13-canvas-scroll.v287-continuous"&&!o.noCanvas?c:null};
 let y=o.before??3307,count=0,appends=0,attached=false;
 const c={isConnected:!o.offline,clientHeight:o.height??1300,scrollHeight:o.extent??38064,
 closest:()=>o.foreign?{}:ed,querySelector:()=>o.noActive?null:attached&&o.changedActive?other:slot,
 getRootNode:()=>o.root?{}:shadow,get scrollTop(){return y;},set scrollTop(v){y=v;count++;}};
 const runtime={engine:{route:o.route??"visual"},shadow,source:{contains:()=>!o.foreignSource},reactHost:{contains:()=>!o.wrongTarget}};
 const node={isConnected:!o.detached,matches:()=>false,querySelector:()=>ed};
 const target={append(n){assert.equal(n,node);appends++;attached=true;y=o.after??0;if(o.switchRoute)runtime.engine.route="Other";if(o.disconnectedAfter)c.isConnected=false;},contains:()=>!o.removed};
 vm.runInNewContext(js.outputText,{runtime,node,target,getComputedStyle:()=>({visibility:o.hidden?"hidden":"visible"})});
 assert.deepEqual([y,count,appends],[top,writes,1],name);console.log("PASS "+name);
}
check("same connected canvas zero-clamped",{},3307,1);
check("latest observed position has priority",{before:3037},3037,1);
for(const [name,o,top] of [["at top",{before:0},0],["append kept another position",{after:2910},2910],["different route",{route:"dashboard"},0],["route changed during append",{switchRoute:true},0],["detached node",{detached:true},0],["foreign source",{foreignSource:true},0],["foreign editor",{foreign:true},0],["different host",{wrongTarget:true},0],["other shadow root",{root:true},0],["no active page",{noActive:true},0],["different active page",{changedActive:true},0],["removed canvas",{removed:true},0],["disconnected after append",{disconnectedAfter:true},0],["not visible",{hidden:true},0],["too short after append",{extent:2500},0],["zero height",{height:0},0]])check(name,o,top,0);
