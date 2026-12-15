'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-135');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr135-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,3);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  const add=page.getByRole('button',{name:'افزودن صفحه',exact:true});const response=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [created]=await Promise.all([response(),add.click()]);assert.equal(created.status(),200);
  const state=async()=>{
   const ws=await json('/api/v1/workspace');const model=JSON.parse(ws.payload);assert.equal(model.activeWorkspaceId,id);assert.equal(model.activePortfolioId,pfId);
   const p=model.portfolios.find(z=>z.id===pfId);return {ws,model,p,ids:p.pages.map(q=>q.id)};
  };
  const baseline=await state();assert.equal(baseline.ids.length,4);assert(baseline.p.pageNumberDefinition?.showOnFirstPage);
  const changed=[];
  const remove=async(index,cancel,probe)=>{
   const before=await state(),record=before.p.pages[index];assert(record);
   const card=page.locator('.pb-content').getByText(String(index+1)+'. '+record.title,{exact:true}).filter({visible:true}).first();await card.click({button:'right'});
   const menu=page.locator('.v223-page-context:visible');await menu.waitFor();await menu.getByRole('menuitem',{name:'حذف صفحه',exact:true}).click();
   const confirmation=page.locator('.ant-popconfirm:visible');await confirmation.waitFor();
   if(cancel){
    await page.screenshot({path:path.join(out,'page-delete-cancel-confirmation.png')});await confirmation.getByRole('button',{name:'انصراف',exact:true}).click();await confirmation.waitFor({state:'hidden'});
    const after=await state();assert.deepEqual([before.ws.revision,before.ws.payload],[after.ws.revision,after.ws.payload]);r.cancelUnchanged=true;return;
   }
   const [result]=await Promise.all([response(),confirmation.getByRole('button',{name:'حذف',exact:true}).click()]);assert.equal(result.status(),200);await confirmation.waitFor({state:'hidden'});
   const after=await state();assert.deepEqual(after.ids,before.ids.filter(x=>x!==record.id));assert.equal(after.ws.revision,before.ws.revision+1);
   assert.deepEqual(after.model.portfolios.filter(p=>p.id!==pfId),baseline.model.portfolios.filter(p=>p.id!==pfId));
   assert.deepEqual(after.model.projectWorkspaces,baseline.model.projectWorkspaces);
   assert.deepEqual(after.p.pageNumberDefinition,baseline.p.pageNumberDefinition);
   const selected=await editor.locator('[data-v13-canvas-host] [data-v13-page-id]').first().getAttribute('data-v13-page-id');
   assert(after.ids.includes(selected));const ordinal=after.ids.indexOf(selected)+1;
   assert(await editor.locator('[data-v13-canvas-host] [data-v13-page-id="'+selected+'"]').first().getByText(String(ordinal),{exact:true}).first().isVisible());
   const db2=new DatabaseSync(file,{readOnly:true});assert.deepEqual(db2.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(id,pfId).map(x=>x.Id),after.ids);
   assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
   changed.push({probe,deletedId:record.id,selected,ordinal,rows:after.ids,status:result.status()});
   await page.screenshot({path:path.join(out,'page-delete-'+probe+'.png')});
  };
  await remove(1,true,'cancel');
  await remove(1,false,'middle');
  const undo=page.getByRole('button',{name:/واگرد.*(Ctrl|تغییر صفحه)|Undo.*واگرد/i}).filter({visible:true}).first();
  r.undo={available:await undo.count()>0&&await undo.isEnabled(),scope:'Committed delete does not expose undo; rollback callback only protects failed persistence.'};
  if(r.undo.available){
   const [recovery]=await Promise.all([response(),undo.click()]);assert.equal(recovery.status(),200);
   const undone=await state();assert.deepEqual(undone.ids,baseline.ids);r.undo.restoredOriginalIds=true;r.undo.http=recovery.status();
   await page.screenshot({path:path.join(out,'page-delete-undo.png')});
   await remove(1,false,'middle-after-undo');
  }
  await remove(0,false,'first');
  await remove(1,false,'last');
  r.changes=changed;assert.equal((await state()).ids.length,1);
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
