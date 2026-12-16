const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=fs.readFileSync('mobile-callback.txt','utf8');
async function run(width,scrollWidth,innerScroll) {
 const ctx={assert,innerWidth:width,document:{documentElement:{scrollWidth,dir:'rtl'}},state:{activeWorkspaceId:'qa-project'},ready:()=>{},h:{errors:[]},path:require('node:path'),out:'none',mode:'probe',
 page:{setViewportSize(){},reload(){},evaluate:f=>f(),screenshot(){}}};
 const observation=await vm.runInNewContext('(async()=>{h.errors=[];'+source+'})()',ctx);
 assert.equal(observation.scrollWidth,scrollWidth);
 const scopedLayoutCheck=observation.scrollWidth<=observation.width+1;
 return {width,scrollWidth,syntheticIntentionalInternalScroll:innerScroll,oldCallbackPassed:true,proposedRootOnlyCheckPassed:scopedLayoutCheck};
}
Promise.all([run(390,390,820),run(390,391,820),run(390,820,820)]).then(results=>{assert.deepEqual(results.map(x=>x.proposedRootOnlyCheckPassed),[true,true,false]);console.log(JSON.stringify({fixtureOnly:true,screenshotsGenerated:0,results},null,2));}).catch(e=>{console.error(e);process.exitCode=1});
