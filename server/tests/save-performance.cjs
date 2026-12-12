'use strict';
// Disposable SQL/SQLite CI only. No timing threshold and no operational database.
// Count actual row mutations using fixture-only triggers, not estimated calls.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
assert.equal(process.env.NSP_SAVE_PERF_FIXTURE,'isolated-ci');
assert.equal(process.env.ASPNETCORE_ENVIRONMENT,'Development');
const sqlite=process.env.Portfolio__DatabaseProvider==='SQLite';
const dataRoot=process.env.Portfolio__DataRoot;
assert.ok(dataRoot&&path.isAbsolute(dataRoot));
const root=new URL(process.env.NSP_TEST_API_ROOT||'http://127.0.0.1:5098/api/');
assert.equal(root.protocol,'http:');assert.equal(root.hostname,'127.0.0.1');
assert.equal(root.pathname,'/api/');
if(sqlite){
 assert.match(path.basename(dataRoot),/^nsp-sqlite-qualification-/);
 assert.equal(root.port,'5108');
}else{
 assert.equal(root.port,'5098');assert.equal(process.env.SQL_CI_CONTAINER,'nsp-portfolio-ci');
 assert.match(process.env.ConnectionStrings__Portfolio||'',/(?:^|;)Database=NSPPortfolioCi(?:;|$)/i);
 assert.ok(process.env.SQL_CI_PASSWORD);
}
const table='PB_AUD08_Counter',kinds=['Project','Portfolio','Page'],ops=['INSERT','UPDATE','DELETE'];
function sqlServer(query){
 return execFileSync('docker',['exec',process.env.SQL_CI_CONTAINER,'/opt/mssql-tools18/bin/sqlcmd',
  '-S','localhost','-U','sa','-P',process.env.SQL_CI_PASSWORD,'-C','-b','-d','NSPPortfolioCi','-h','-1','-W','-Q',query],
  {encoding:'utf8'}).trim();
}
function dbCall(query,read=false){
 if(!sqlite)return sqlServer(read?'SET NOCOUNT ON; '+query:query);
 const {DatabaseSync}=require('node:sqlite');
 const db=new DatabaseSync(path.join(dataRoot,'database','Portfolio.db'),{readOnly:read});
 try{
  db.exec('PRAGMA busy_timeout=5000');
  if(read){const row=db.prepare(query).get();return String(Object.values(row)[0]);}
  db.exec(query);
 }finally{db.close();}
}
const dbTable=name=>(sqlite?'':'dbo.')+name;
const count=(kind,op)=>Number(dbCall("SELECT COUNT(*) FROM "+dbTable(table)+" WHERE Kind='"+kind+"' AND Op='"+op+"'",true));
const clear=()=>dbCall('DELETE FROM '+dbTable(table));
const total=()=>Number(dbCall('SELECT COUNT(*) FROM '+dbTable(table),true));
const triggers=[];let counterCreated=false;
function install(){
 dbCall('CREATE TABLE '+dbTable(table)+'(Kind varchar(20) NOT NULL, Op varchar(20) NOT NULL)');counterCreated=true;
 for(const kind of kinds)for(const op of ops){
  const name='PB_AUD08_'+kind+'_'+op;
  if(sqlite)dbCall("CREATE TRIGGER "+name+" AFTER "+op+" ON PB_"+kind+
   " BEGIN INSERT INTO "+table+"(Kind,Op) VALUES('"+kind+"','"+op+"'); END;");
  else dbCall("CREATE TRIGGER dbo."+name+" ON dbo.PB_"+kind+" AFTER "+op+
   " AS BEGIN SET NOCOUNT ON; INSERT INTO dbo."+table+"(Kind,Op) SELECT '"+kind+"','"+op+"' FROM "+(op==='DELETE'?'deleted':'inserted')+"; END;");
  triggers.push(name);
 }
}
function uninstall(){
 for(const name of triggers.reverse())dbCall('DROP TRIGGER '+dbTable(name));
 dbCall('DROP TABLE '+dbTable(table));
}
async function request(route,method='GET',body){
 const start=performance.now();
 const response=await fetch(new URL(route,root),{method,headers:method==='GET'?{}:{'X-NSP-Write':'1','Content-Type':'application/json'},
  ...(method==='GET'?{}:{body:JSON.stringify(body)})});
 const raw=await response.text();
 return {status:response.status,body:raw?JSON.parse(raw):null,ms:performance.now()-start};
}
async function ok(route,method='GET',body,status=200){
 const result=await request(route,method,body);
 assert.equal(result.status,status,route+' '+JSON.stringify(result.body).slice(0,400));
 return result;
}
const read=async()=> (await ok('v1/workspace')).body;
const full=(revision,workspace,status=200)=>ok('v1/workspace','PUT',{expectedRevision:revision,payload:JSON.stringify(workspace)},status);
const scoped=(revision,page,projectId='audit08',status=200)=>ok('v1/pages','PUT',{expectedRevision:revision,projectId,portfolioId:'pf',pageId:page.id,payload:JSON.stringify(page)},status);
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII=';
const page=(id,title=id)=>({id,title,visualObjects:[]});
function project(id,pages){return {activeWorkspaceId:id,activeWorkspaceName:id,activePortfolioId:'pf',portfolios:[{id:'pf',name:'portfolio',pages}],pages,projectWorkspaces:[],customComponents:[]};}
const N=200;
const make=()=>{const p=project('audit08',Array.from({length:N},(_,i)=>page('p'+i)));
 p.projectWorkspaces=[{id:'audit08-other',name:'Other',data:project('audit08-other',[page('other')])}];
 p.imageLibrary=Array.from({length:20},(_,i)=>({id:'repeat'+i,src:image,thumbnail:image}));return p;};
const png=Buffer.from(image.split(',')[1],'base64');
const novel=Buffer.concat([png,Buffer.from('audit08-test-only-distinct')]);
const novelUri='data:image/png;base64,'+novel.toString('base64');
const fileFor=bytes=>{const hash=createHash('sha256').update(bytes).digest('hex');return path.join(dataRoot,'assets',hash.slice(0,2),hash+'.png');};
const assetFile=fileFor(png),novelFile=fileFor(novel);
const assetsCount=()=>Number(dbCall('SELECT COUNT(*) FROM '+dbTable('PB_Asset'),true));
(async()=>{
 const health=(await ok('health')).body;
 assert.equal(health.databaseProvider,sqlite?'SQLite':'SqlServer');assert.equal(health.schema,3);
 const original=await read();assert.ok(original.exists,'fixture requires previously seeded workspace');
 assert.ok(!fs.existsSync(novelFile),'unique test asset must not already exist');
 let revision=original.revision;
 const report={provider:health.databaseProvider,pages:N+1,source:'actual isolated HTTP/DB test fixture',timingsMs:{}};
 try{
  const start=await full(revision,make());revision=start.body.revision;
  assert.equal(revision,original.revision+1);report.timingsMs.seed=start.ms;
  const before=await read();assert.equal(before.revision,revision);
  assert.deepEqual(JSON.parse(before.payload),make());
  const countBefore=assetsCount();
  install();clear();
  const noChange=await full(revision,JSON.parse(before.payload));revision=noChange.body.revision;
  report.timingsMs.unchangedFull=noChange.ms;report.unchangedIndexRows=total();
  assert.equal(revision,before.revision+1);assert.equal(total(),0,'no unchanged index row may be written');
  assert.equal(assetsCount(),countBefore);
  let snapshot=await read();const changed=JSON.parse(snapshot.payload);
  changed.portfolios[0].pages[10].title='title changed';changed.pages=changed.portfolios[0].pages;
  clear();const one=await full(revision,changed);revision=one.body.revision;
  report.timingsMs.oneTitleFull=one.ms;report.oneTitleIndexRows=total();
  assert.equal(total(),1);assert.equal(count('Page','UPDATE'),1);

  // The actual page overlays are distinct and keep the original titles.
  clear();
  for(const id of ['p1','p2']){
   const p={...page(id),note:'overlay '+id};
   const saved=await scoped(revision,p);revision=saved.body.revision;
   report.timingsMs['scoped_'+id]=saved.ms;
  }
  assert.equal(total(),2);assert.equal(count('Page','UPDATE'),2);
  snapshot=await read();const materialized=JSON.parse(snapshot.payload);
  assert.equal(materialized.pages[1].note,'overlay p1');assert.equal(materialized.pages[2].note,'overlay p2');
  assert.deepEqual(materialized.pages,materialized.portfolios[0].pages);
  assert.equal(materialized.projectWorkspaces[0].data.pages[0].title,'other');
  clear();const collapse=await full(revision,materialized);revision=collapse.body.revision;
  report.timingsMs.foldOverlays=collapse.ms;report.foldedOverlayRows=total();
  assert.equal(total(),2);assert.equal(count('Page','UPDATE'),2);
  assert.equal(Number(dbCall('SELECT COUNT(*) FROM '+dbTable('PB_Page')+' WHERE PagePayload IS NOT NULL OR PageRevision IS NOT NULL',true)),0);
  assert.deepEqual(JSON.parse((await read()).payload),materialized);

  // One reorder and one removal: verify exact affected rows.
  const reordered=structuredClone(materialized),pages=reordered.portfolios[0].pages;
  [pages[4],pages[5]]=[pages[5],pages[4]];pages.pop();reordered.pages=pages;
  clear();revision=(await full(revision,reordered)).body.revision;
  assert.equal(count('Page','UPDATE'),2);assert.equal(count('Page','DELETE'),1);assert.equal(total(),3);
  assert.deepEqual(JSON.parse((await read()).payload),reordered);

  const stable=await read(),stale=JSON.parse(stable.payload);
  stale.imageLibrary.push({id:'new-unregistered',src:novelUri});
  clear();await full(revision-1,stale,409);
  await scoped(revision,{...page('missing'),thumbnail:novelUri},'audit08',400);
  await scoped(revision-1,{...page('p1'),thumbnail:novelUri},'audit08',409);
  assert.ok(!fs.existsSync(novelFile),'rejected writes cannot create physical image');
  assert.equal(total(),0);assert.equal(assetsCount(),countBefore);
  assert.deepEqual(await read(),stable);

  // Corrupt an already registered immutable image in the disposable fixture.
  // The prepared full save reaches index changes; the failure must roll all
  // of them back, including trigger rows and revision.
  const originalBytes=fs.readFileSync(assetFile),damaged=Buffer.from(originalBytes);
  damaged[damaged.length-1]^=1;fs.writeFileSync(assetFile,damaged);
  try{
   const failed=JSON.parse(stable.payload);failed.portfolios[0].pages[3].title='must rollback';failed.pages=failed.portfolios[0].pages;
   await full(revision,failed,503);
   assert.deepEqual(fs.readFileSync(assetFile),damaged,'existing corrupt bytes must never be overwritten');
   assert.equal(total(),0,'failed full index mutations rolled back');
  }finally{fs.writeFileSync(assetFile,originalBytes);}
  assert.deepEqual(await read(),stable);

  // True concurrent requests at the same CAS revision: exactly one commit.
  const alternative=JSON.parse(stable.payload);alternative.portfolios[0].pages[6].title='full winner';alternative.pages=alternative.portfolios[0].pages;
  const competing=page('p7','page winner');
  clear();
  const pair=await Promise.all([
   request('v1/workspace','PUT',{expectedRevision:revision,payload:JSON.stringify(alternative)}),
   request('v1/pages','PUT',{expectedRevision:revision,projectId:'audit08',portfolioId:'pf',pageId:competing.id,payload:JSON.stringify(competing)})
  ]);
  assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
  revision++;assert.equal(pair.find(r=>r.status===200).body.revision,revision);
  const winner=await read();assert.equal(winner.revision,revision);
  const expected=pair[0].status===200?alternative:JSON.parse(stable.payload);
  if(pair[1].status===200){expected.portfolios[0].pages[7]=competing;expected.pages=expected.portfolios[0].pages;}
  assert.deepEqual(JSON.parse(winner.payload),expected);
  assert.equal(total(),1,'only winning index row changes');
  report.concurrent=pair.map(r=>({status:r.status,ms:r.ms}));
  report.status='PASS';console.log('PFB_AUD08 '+JSON.stringify(report));
 }finally{
  if(counterCreated)uninstall();
  const current=await read();
  assert.equal(current.revision,revision,'fixture revision not owned; no automatic restore');
  const restore=await full(revision,JSON.parse(original.payload));
  assert.equal(restore.body.revision,revision+1);
  assert.deepEqual(JSON.parse((await read()).payload),JSON.parse(original.payload));
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
