'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-128');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr128-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),1);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],2);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const pre=JSON.parse(initial.payload);const id=pre.activeWorkspaceId;
  assert(/^[a-f0-9-]+$/i.test(id));assert.equal(pre.portfolios.length,2);
  const active=pre.portfolios.find(p=>p.id===pre.activePortfolioId);const nonactive=pre.portfolios.find(p=>p.id!==active.id);assert(active.pages.length&&nonactive.pages.length);
  const other=pre.projectWorkspaces[0];assert(other?.id);
  const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');
  const nav=async()=>{const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
    const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
    else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
    await h.waitFor();};
  const subtree=async()=>{await nav();const ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();return row.locator('xpath=following-sibling::tr[1]');};
  await nav();await row.locator('button').filter({hasText:/^\+ پورتفولیو$/}).click();
  const prompt=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const name='RR128 fallback portfolio';await prompt.getByRole('textbox').fill(name);
  const receipt=()=>page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname==='/api/v1/workspace');
  const [created]=await Promise.all([receipt(),prompt.getByRole('button',{name:'تأیید',exact:true}).click()]);assert.equal(created.status(),200);await prompt.waitFor({state:'hidden'});
  const state=await json('/api/v1/workspace');const baseline=JSON.parse(state.payload),fallback=baseline.portfolios.find(p=>p.name===name);assert(fallback);assert.equal(baseline.activePortfolioId,active.id);
  const removals=[];
  async function remove(portfolio,cancel,step){
   const before=await json('/api/v1/workspace');const model=JSON.parse(before.payload);const idx=model.portfolios.findIndex(x=>x.id===portfolio.id);assert(idx>=0);
   const sub=await subtree();const del=sub.locator('button').filter({hasText:/^حذف$/});assert.equal(await del.count(),model.portfolios.length);
   await del.nth(idx).click();
   const confirm=page.locator('.ant-popconfirm:visible');await confirm.waitFor();
   assert((await confirm.innerText()).includes(portfolio.name));
   if(cancel){
    await page.screenshot({path:path.join(out,'portfolio-delete-cancel-confirmation.png')});await confirm.getByRole('button',{name:'انصراف',exact:true}).click();await confirm.waitFor({state:'hidden'});
    const after=await json('/api/v1/workspace');assert.deepEqual([after.revision,after.payload],[before.revision,before.payload]);
    await page.screenshot({path:path.join(out,'portfolio-delete-cancel-preserved.png')});
   }else{
    const [updated]=await Promise.all([receipt(),confirm.getByRole('button',{name:'حذف',exact:true}).click()]);assert.equal(updated.status(),200);await confirm.waitFor({state:'hidden'});
    const after=await json('/api/v1/workspace'),rendered=JSON.parse(after.payload);assert.equal(after.revision,before.revision+1);
    assert.deepEqual(rendered.portfolios.map(x=>x.id),model.portfolios.map(x=>x.id).filter(x=>x!==portfolio.id));assert.deepEqual(rendered.projectWorkspaces.find(x=>x.id===other.id),other);
    const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('SELECT count(*) n FROM PB_Portfolio WHERE ProjectId=? AND Id=?').get(id,portfolio.id).n,0);assert.equal(db2.prepare('SELECT count(*) n FROM PB_Page WHERE ProjectId=? AND PortfolioId=?').get(id,portfolio.id).n,0);assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
    removals.push({step,removed:portfolio.id,activeBefore:model.activePortfolioId,activeAfter:rendered.activePortfolioId,residue:rendered.portfolios.length,http:updated.status()});
    await page.screenshot({path:path.join(out,'portfolio-delete-'+step+'.png')});
   }
  }
  await remove(nonactive,true,'cancel');
  await remove(nonactive,false,'non-active');assert.equal(removals[0].activeAfter,active.id);
  await remove(active,false,'active');assert.equal(removals[1].activeAfter,fallback.id);
  await remove(fallback,false,'last');assert.equal(removals[2].activeAfter,null);assert.equal(removals[2].residue,0);
  const final=JSON.parse((await json('/api/v1/workspace')).payload);assert.equal(final.activeWorkspaceId,id);assert.deepEqual(final.pages,[]);
  r.cases.push({id,otherProjectUntouched:other.id,cancelUnchanged:true,removals});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
