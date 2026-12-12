'use strict';
const assert=require('node:assert/strict');
const mode=process.env.NSP_IDENTITY_FIXTURE;
const root=new URL(process.env.NSP_TEST_API_ROOT||'http://127.0.0.1:5098/api/');
assert.ok(['binary','legacy-ci'].includes(mode),'Explicit disposable identity fixture required');
assert.equal(process.env.ASPNETCORE_ENVIRONMENT,'Development');
assert.equal(root.protocol,'http:');assert.equal(root.hostname,'127.0.0.1');assert.equal(root.pathname,'/api/');
const legacy=mode==='legacy-ci';
async function http(route,method='GET',body=null,expected=200){
 const init={method,headers:{}};
 if(method!=='GET'){init.headers={'X-NSP-Write':'1','Content-Type':'application/json'};init.body=JSON.stringify(body);}
 const response=await fetch(new URL(route,root),init);
 const raw=await response.text();
 assert.equal(response.status,expected,route+': '+raw.slice(0,400));
 return raw?JSON.parse(raw):null;
}
const page=(id,title=id)=>({id,title,visualObjects:[]});
const portfolio=(id,pages)=>({id,name:id,pages});
function project(id,portfolios=[portfolio('pf',[page('page')])]){
 return {activeWorkspaceId:id,activeWorkspaceName:id,activePortfolioId:portfolios[0].id,portfolios,pages:portfolios[0].pages,projectWorkspaces:[]};
}
const snapshot=()=>http('v1/workspace');
const save=(revision,payload,expected=200)=>http('v1/workspace','PUT',{expectedRevision:revision,payload:JSON.stringify(payload)},expected);
async function unchanged(before){
 const after=await snapshot();assert.equal(after.revision,before.revision);assert.equal(after.payload,before.payload);
}
(async()=>{
 let ready=false;
 for(let i=0;i<60;i++){try{const h=await http('health');if(h.schema===3){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}
 assert.ok(ready,'disposable database ready');
 const original=await snapshot();
 if(legacy)assert.equal(original.exists,false,'legacy fixture must start empty');
 let revision=original.revision;
 try{
  const basic=project('case-project');
  revision=(await save(revision,basic)).revision;
  const before=await snapshot();
  const candidates=[
   ['project',()=>({...structuredClone(basic),projectWorkspaces:[{id:'CASE-PROJECT',name:'other',data:project('CASE-PROJECT')}]})],
   ['portfolio',()=>project('case-project',[portfolio('pf',[page('page')]),portfolio('PF',[page('page')])])],
   ['page',()=>project('case-project',[portfolio('pf',[page('page'),page('PAGE')])])],
   ['accent',()=>project('case-project',[portfolio('pf',[page('page'),page('páge')])])]
  ];
  if(legacy){
   for(const [name,make] of candidates){
    const failure=await save(revision,make(),400);
    assert.match(failure.message,/identity collision/i,name);
    await unchanged(before);
   }
   const alias=project('CASE-PROJECT');
   await save(revision,alias,400);await unchanged(before);
  }else{
   const distinct=project('case-project',[portfolio('pf',[page('page','lower'),page('PAGE','upper'),page('páge','accent')]),portfolio('PF',[page('page','other portfolio')])]);
   distinct.projectWorkspaces=[{id:'CASE-PROJECT',name:'other',data:project('CASE-PROJECT')}];
   revision=(await save(revision,distinct)).revision;
   assert.deepEqual((await http('v1/projects')).map(p=>p.id),['case-project','CASE-PROJECT']);
   const persisted=await snapshot();assert.deepEqual(JSON.parse(persisted.payload),distinct);
   const patch=(projectId,portfolioId,pageId,id=pageId)=>http('v1/pages','PUT',{expectedRevision:revision,projectId,portfolioId,pageId,payload:JSON.stringify(page(id,'edited'))});
   const reject=(projectId,portfolioId,pageId)=>http('v1/pages','PUT',{expectedRevision:revision,projectId,portfolioId,pageId,payload:JSON.stringify(page(pageId,'wrong'))},400);
   await reject('Case-Project','pf','page');await reject('case-project','Pf','page');await reject('case-project','pf','Page');await reject('case-project','pf','page ');
   await unchanged(persisted);
   revision=(await patch('case-project','pf','PAGE')).revision;
   const updated=JSON.parse((await snapshot()).payload);
   assert.deepEqual(updated.portfolios[0].pages.map(p=>p.title),['lower','edited','accent']);
   assert.equal(updated.portfolios[1].pages[0].title,'other portfolio');
   assert.equal(updated.projectWorkspaces[0].data.pages[0].title,'page');
   // Pruning the uppercase page, portfolio and project must not affect
   // their lowercase counterparts or the accent-distinct page.
   updated.portfolios[0].pages=updated.portfolios[0].pages.filter(p=>p.id!=='PAGE');
   updated.portfolios=updated.portfolios.filter(p=>p.id!=='PF');updated.pages=updated.portfolios[0].pages;updated.projectWorkspaces=[];
   revision=(await save(revision,updated)).revision;
   assert.deepEqual((await http('v1/projects')).map(p=>p.id),['case-project']);
   assert.deepEqual(JSON.parse((await snapshot()).payload),updated);
  }
  console.log('PASS identity parity '+mode+': exact scope, case/accent identities, atomic rejection or exact pruning.');
 }finally{
  if(original.exists){
   const current=await snapshot();
   assert.equal(current.revision,revision,'fixture revision changed unexpectedly; do not overwrite');
   const receipt=await save(revision,JSON.parse(original.payload));
   const restored=await snapshot();assert.equal(restored.revision,receipt.revision);
   assert.deepEqual(JSON.parse(restored.payload),JSON.parse(original.payload));
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
