'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-246'),seed=fs.realpathSync(process.argv[2]);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',cycles:[],browserVisits:[]};let server,browser,page;fs.mkdirSync(out,{recursive:true});
async function json(endpoint){for(let i=0;i<100;i++){try{const x=await fetch(url+endpoint);if(x.ok)return x.json();}catch{}await wait(100);}throw Error('Unavailable '+endpoint);}
async function write(endpoint,method,data,expectedRevision){
 const start=performance.now();const response=await fetch(url+endpoint,{method,headers:{accept:'application/json','content-type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(data)});
 const text=await response.text();assert.equal(response.status,200,text);const result=JSON.parse(text);assert.equal(result.revision,expectedRevision+1);
 return [response.status,result.revision,+((performance.now()-start).toFixed(2))];
}
const uid=(n,tag)=>'rr246-'+String(n).padStart(3,'0')+'-'+tag;
const srcHash=()=>createHash('sha256').update(fs.readFileSync(seed)).digest('hex');
(async()=>{try{
 const beforeHash=srcHash(),data=fs.mkdtempSync(path.join(lab,'data','rr246-crud-')),file=path.join(data,'database/Portfolio.db');fs.mkdirSync(path.dirname(file));
 const from=new DatabaseSync(seed,{readOnly:true});from.prepare('VACUUM INTO ?').run(file);from.close();
 const init=new DatabaseSync(file);assert.equal(init.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');init.close();
 fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
 const output=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{cwd:path.join(repo,'server'),env:{...process.env,Portfolio__DataRoot:data},stdio:['ignore',output,output]});fs.closeSync(output);
 const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');r.version=health.version;
 const base=await json('/api/v1/workspace');const baseline=JSON.parse(base.payload), initial=await json('/api/v1/projects'), backup=await json('/api/v1/backups');
 const prototype=baseline.projectWorkspaces[0].data;assert.deepEqual(prototype.portfolios,[]);
 const p0=baseline.portfolios.find(p=>p.id===baseline.activePortfolioId).pages[0];
 assert.equal(p0.designMode,'independent');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1680,height:1050},serviceWorkers:'block'});page.setDefaultTimeout(45000);
 const heading=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});
 async function projects(){
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  if(!await heading.isVisible()){
   const side=page.locator('.pb-sidebar'),group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  }
  await heading.waitFor();
 }
 const guard=async(n,name)=>{
  await projects();const cell=page.getByRole('cell',{name,exact:true}).filter({visible:true}).first();await cell.waitFor();
  const photo='browser-reload-cycle-'+String(n).padStart(3,'0')+'-record-visible.png';
  await page.screenshot({path:path.join(out,photo),animations:'disabled'});r.browserVisits.push([n,photo]);
 };
 let currentRev=base.revision;
 for(let n=1;n<=100;n++){
  const id=uid(n,'project'), pf=uid(n,'folio'), pid=uid(n,'page'), obj=uid(n,'object'),name='RR246 Synthetic CRUD '+String(n).padStart(3,'0');
  const doc={...structuredClone(p0),id:pid,title:name+' original',body:'',image:'',locked:false,visualObjects:[{id:obj,type:'text',name:'Load test atom',text:'Original '+n,x:35,y:30,w:300,h:70,fontSize:22,color:'#112233',visible:true,locked:false}]};
  for(const k of ['objectOrder','layerOrder','layers','snapshot','nspRepeat'])delete doc[k];
  const data={...structuredClone(prototype),title:name,activePortfolioId:pf,pages:[doc],portfolios:[{id:pf,name:'CRUD portfolio '+n,title:name,pages:[doc],nspDataControls:[]}]};
  const model=structuredClone(baseline);model.projectWorkspaces.push({id,name,createdBy:'Synthetic audit',createdAt:'2026-12-15T00:00:00.000Z',data});
  const first=await write('/api/v1/workspace','PUT',{expectedRevision:currentRev,payload:JSON.stringify(model)},currentRev);currentRev=first[1];
  // A normal authenticated UI-shaped page update: no access to any other ownership scope.
  doc.title=name+' edited';doc.visualObjects[0].text='Verified '+n;
  const edit=await write('/api/v1/pages','PUT',{expectedRevision:currentRev,projectId:id,portfolioId:pf,pageId:pid,payload:JSON.stringify(doc)},currentRev);currentRev=edit[1];
  const saved=await json('/api/v1/workspace'), read=JSON.parse(saved.payload).projectWorkspaces.find(x=>x.id===id).data.portfolios[0].pages[0];
  assert.equal(saved.revision,currentRev);assert.equal(read.id,pid);assert.equal(read.title,name+' edited');assert.deepEqual(read.visualObjects.map(x=>[x.id,x.text]),[[obj,'Verified '+n]]);
  if(n===1||n%10===0)await guard(n,name);
  const candidate=JSON.parse(saved.payload);candidate.projectWorkspaces=candidate.projectWorkspaces.filter(w=>w.id!==id);
  const deletion=await write('/api/v1/projects/delete','POST',{expectedRevision:currentRev,projectId:id,payload:JSON.stringify(candidate)},currentRev);currentRev=deletion[1];
  const after=await json('/api/v1/workspace');assert.equal(after.revision,currentRev);assert.deepEqual(JSON.parse(after.payload),baseline);
  r.cycles.push({n,create:first,edit,delete:deletion,readBack:true,baselineRestored:true});
 }
 await projects();assert.equal(await page.getByRole('cell',{name:/RR246 Synthetic CRUD/}).count(),0);
 const proof='browser-reload-final-baseline-no-test-project.png';await page.screenshot({path:path.join(out,proof),animations:'disabled'});r.browserVisits.push([100,proof]);
 assert.deepEqual(await json('/api/v1/projects'),initial);assert.deepEqual(await json('/api/v1/backups'),backup);
 const db=new DatabaseSync(file,{readOnly:true});assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 for(const table of ['PB_Project','PB_Portfolio','PB_Page'])assert.equal(db.prepare('SELECT count(*) as c FROM '+table+' WHERE Id LIKE ?').get('rr246-%').c,0);db.close();assert.equal(srcHash(),beforeHash);
 r.status='PASS';r.startRevision=base.revision;r.finalRevision=currentRev;
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);if(server&&server.exitCode===null&&server.signalCode===null){const ended=once(server,'exit');server.kill('SIGTERM');await Promise.race([ended,wait(2000)]);}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({...r,cycles:r.cycles.length}));}})();
