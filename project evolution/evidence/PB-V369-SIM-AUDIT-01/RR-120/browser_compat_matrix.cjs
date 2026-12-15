'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium,firefox}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-120');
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

 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr120-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   assert.notEqual(old.projectRegistryEmpty,true);assert.equal(count(old.projectWorkspaces),0);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],1);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',Portfolio__DevelopmentLoopbackHosts__0:'rr120.invalid',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const engines=[['Chromium',chromium,path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell')],['Firefox',firefox,path.join(lab,'tools/pw-browsers/firefox-1538/firefox/firefox')],['Chromium-insecure-alias',chromium,path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell')]];
  for(const [name,engine,bin] of engines){
   const current={name,installed:fs.existsSync(bin)};r.cases.push(current);
   if(!current.installed){current.status='NOT_RUN';continue;}
   try{
    browser=await engine.launch({executablePath:bin,headless:true,...(name.startsWith('Chromium')?{args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--host-resolver-rules=MAP rr120.invalid 127.0.0.1']}:{} )});
    current.version=browser.version();
    const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block',acceptDownloads:true});
    page=await ctx.newPage();page.setDefaultTimeout(10000);const errors=[],failed=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',x=>failed.push([new URL(x.url()).pathname,x.failure()?.errorText]));
    const entry=name.endsWith('alias')?url.replace('127.0.0.1','rr120.invalid'):url;await page.goto(entry+'/',{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
    current.capabilities=await page.evaluate(()=>({secure:window.isSecureContext,clipboard:!!navigator.clipboard,saveFilePicker:typeof window.showSaveFilePicker}));
    const shown=(await page.locator('.pb-statistics .ant-statistic-content-value').allTextContents()).map(Number);assert.deepEqual(shown,expected);current.dashboardCounts=shown;if(name.endsWith('alias'))assert.deepEqual([current.capabilities.secure,current.capabilities.clipboard],[false,false]);
    await page.screenshot({path:path.join(out,name+'-dashboard.png')});
    const open=()=>page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();await open();
    await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
    const input=page.waitForEvent('filechooser',{timeout:5000});
    await page.locator('.pb-content button').filter({hasText:/ورود پروژه ZIP/}).first().click();
    const chooser=await input;
    current.projectZipFilePicker={observedRealBrowserFileChooser:true,allowsMultiple:chooser.isMultiple()};
    await page.screenshot({path:path.join(out,name+'-projects.png')});
    const ex=page.locator('button.ant-table-row-expand-icon:visible').first();await ex.waitFor();if((await ex.getAttribute('aria-expanded'))!=='true')await ex.click();
    await page.locator('.pb-content button').filter({hasText:/^باز کردن$/}).first().click();
    const native=page.locator('.pb-content [data-v13-editor]').first();await native.waitFor();current.editorBox=await native.boundingBox();assert(current.editorBox.width>0&&current.editorBox.height>0);
    await page.getByRole('button',{name:'Configure Page Number',exact:true}).waitFor();await page.screenshot({path:path.join(out,name+'-editor.png')});
    if(name.endsWith('alias')){
     const canvas=native.locator('[data-v13-canvas-host] [data-v13-surface]').first();await canvas.click({button:'right',position:{x:50,y:50}});
     const ctxMenu=page.locator('.pb-context-menu');const appeared=await ctxMenu.waitFor({timeout:1800}).then(()=>true,()=>false);
     if(appeared){await ctxMenu.locator('[role=menuitem]').filter({hasText:/چسباندن متن از کلیپ/}).click();const modal=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await modal.waitFor();await page.screenshot({path:path.join(out,name+'-clipboard-fallback.png')});await modal.getByRole('button',{name:'انصراف',exact:true}).click();current.clipboardFallback='prompt appeared and cancelled';}
     else{current.clipboardFallback='NOT_QUALIFIED: canvas menu did not open';await page.screenshot({path:path.join(out,name+'-clipboard-unqualified.png')});}
    }
    const final=await json('/api/v1/workspace');assert.deepEqual([final.revision,final.payload],[initial.revision,initial.payload]);
    assert.deepEqual(errors,[]);current.errors=errors;current.failedRequests=failed;current.status='PASS';await ctx.close();page=null;
   }catch(e){current.status='FAIL';current.error=String(e);if(page)await page.screenshot({path:path.join(out,name+'-failure.png')}).catch(()=>{});}
   finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1800)]);browser=null;}
  }
  r.fallbacks={clipboardAbsent:'Checked application smoke; fallback result recorded per alias case',insecureContext:'Chromium isolated alias case; no external DNS or network',noFileSystemAccessPicker:'native HTML file chooser exercised for project ZIP in available browser'};
  await stop();

 }r.status='PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
