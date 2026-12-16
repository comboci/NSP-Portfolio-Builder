'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-184');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr184-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  let expected;
  if(mode==='empty'){
   Object.assign(old,{projectRegistryEmpty:true,projectWorkspaces:[],portfolios:[],pages:[],templates:[],activePortfolioId:null});
   db.exec('PRAGMA foreign_keys=ON; BEGIN; DELETE FROM PB_Page; DELETE FROM PB_Portfolio; DELETE FROM PB_Project;');db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));db.exec('COMMIT;');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);expected=[0,0,0,0];
  }else{
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),2);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],3);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const target=projects.find(x=>x.id===JSON.parse(initial.payload).activeWorkspaceId);assert(target);
  const candidate=['RR184 first independent editor','RR184 second independent editor'];
  const arrived=[],actualReceipts=[];let resolveBoth,releaseNetwork;
  const both=new Promise(r=>resolveBoth=r),gate=new Promise(r=>releaseNetwork=r);
  const pathName='/api/v1/workspace';
  const exact=x=>new URL(x.url()).pathname===pathName;
  const openProjects=async p=>{
   const h=p.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});
   if(await h.isVisible())return;
   const dashboard=p.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
   await p.getByRole('heading',{name:/^(داشبورد پورتفولیو|پروژه‌ها و پورتفولیوها)$/}).waitFor();
   if(await dashboard.isVisible())await p.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   await h.waitFor();
  };
  const sessions=await Promise.all(candidate.map(async(name,i)=>{
    const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});
    const pg=await ctx.newPage();pg.setDefaultTimeout(12000);const faults=[];pg.on('pageerror',e=>faults.push(e.message));
    await pg.route('**/api/v1/workspace',async route=>{
      const req=route.request();
      if(req.method()!=='PUT'){await route.continue();return;}
      arrived.push({i,base:req.postDataJSON().expectedRevision,timestamp:new Date().toISOString()});if(arrived.length===2)resolveBoth();await gate;
      const backend=await route.fetch({maxRetries:0});actualReceipts.push({i,body:await backend.json(),status:backend.status()});
      await route.fulfill({response:backend}); // exact real Kestrel result

    });
    await pg.goto(url+'/',{waitUntil:'domcontentloaded'});await openProjects(pg);
    const row=pg.locator('.pb-content tr[data-row-key="'+target.id+'"]');
    await row.locator('button').filter({hasText:/^نام$/}).click();
    const dialog=pg.getByRole('dialog',{name:'ورود مقدار',exact:true});await dialog.waitFor();
    const textbox=dialog.getByRole('textbox');assert.equal(await textbox.inputValue(),target.name);await textbox.fill(name);
    await pg.screenshot({path:path.join(out,'0'+(i+1)+'-independent-browser-edited-own-form.png'),animations:'disabled'});
    return {i,name,ctx,pg,row,dialog,faults};
  }));
  page=sessions[0].pg;
  const results=sessions.map(async x=>{
    const [resp]=await Promise.all([x.pg.waitForResponse(re=>exact(re)&&re.request().method()==='PUT'),x.dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);
    const wire=actualReceipts.find(v=>v.i===x.i);assert.equal(resp.status(),wire.status);return {i:x.i,name:x.name,status:resp.status(),receipt:wire.body};
  });
  await Promise.race([both,wait(8000).then(()=>{throw Error('Both real browser writes did not reach the barrier');})]);
  assert.deepEqual(arrived.map(x=>x.base),[initial.revision,initial.revision]);releaseNetwork();
  const receipts=await Promise.all(results);assert.deepEqual(receipts.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
  const winner=receipts.find(x=>x.status===200),loser=receipts.find(x=>x.status===409);
  assert.deepEqual(winner.receipt,{revision:initial.revision+1});assert.equal(loser.receipt.error,'WRITE_CONFLICT');
  const final=await json('/api/v1/workspace');assert.equal(final.revision,initial.revision+1);
  const list=await json('/api/v1/projects');assert.equal(list.find(x=>x.id===target.id).name,winner.name);
  assert.deepEqual(list.filter(x=>x.id!==target.id),projects.filter(x=>x.id!==target.id));
  await openProjects(sessions[winner.i].pg);
  await sessions[winner.i].row.getByRole('cell',{name:winner.name,exact:true}).waitFor();
  await sessions[winner.i].pg.screenshot({path:path.join(out,'03-real-accepted-browser.png'),animations:'disabled'});
  const other=sessions[loser.i].pg;
  const conflict=other.getByText(/نسخه|تعارض|WRITE_CONFLICT|ذخیره نشد|تغییر کرده|بازیابی/).filter({visible:true});
  r.browserConflictLabels=await conflict.allTextContents();
  await other.screenshot({path:path.join(out,'04-real-rejected-browser.png'),animations:'disabled'});
  await other.reload({waitUntil:'domcontentloaded'});await openProjects(other);
  await sessions[loser.i].row.getByRole('cell',{name:winner.name,exact:true}).waitFor();
  assert.equal(await sessions[loser.i].row.getByRole('cell',{name:loser.name,exact:true}).count(),0);
  await other.screenshot({path:path.join(out,'05-reload-shows-only-accepted-value.png'),animations:'disabled'});
  const db2=new DatabaseSync(file,{readOnly:true});
  const rel=db2.prepare('SELECT Name FROM PB_Project WHERE Id=?').get(target.id);
  const ws=db2.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
  assert.deepEqual([rel.Name,ws.Revision,ws.Payload],[winner.name,final.revision,final.payload]);
  assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  r.cases.push({barrier:arrived,receipts,finalRevision:final.revision,sqliteName:rel.Name,sqliteIntegrity:'ok',foreignKeyViolations:0,reconciledByReload:true});
  assert(sessions.every(x=>x.faults.length===0));await Promise.all(sessions.map(x=>x.ctx.close()));page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
