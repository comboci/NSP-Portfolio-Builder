'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-187');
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
 for(const mode of ['before','after']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr187-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const base=JSON.parse(initial.payload);const id=base.activeWorkspaceId, portfolio=base.portfolios.find(x=>x.id===base.activePortfolioId);
  assert(portfolio.pages.length>=3);const target=portfolio.pages[0];
  const nav=async()=>{const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}await h.waitFor();
  };
  if(!await page.locator('.pb-content [data-v13-editor]').isVisible()){
   await nav();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');const ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
   const index=base.portfolios.findIndex(x=>x.id===portfolio.id);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  const editor=page.locator('.pb-content [data-v13-editor]');await editor.waitFor();
  const card=page.locator('.pb-content').getByText('1. '+target.title,{exact:true}).filter({visible:true}).first();await card.waitFor();
  await card.click();await page.locator('.v287-page-slot[data-v287-active=true] [data-v13-page-id="'+target.id+'"]').waitFor();
  await card.click({button:'right'});await page.locator('.v223-page-context button').filter({hasText:/^تغییر نام صفحه/}).click();
  const form=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await form.waitFor();const input=form.getByRole('textbox');
  const title='RR187 lost reply '+mode;await input.fill(title);
  const shot=n=>page.screenshot({path:path.join(out,mode+'-'+n+'.png'),animations:'disabled'});
  await shot('01-authored-unsent-rename');
  let real=null,captured=false;
  const baseBefore=await json('/api/v1/workspace');
  await page.route('**/api/v1/pages',async route=>{
    if(route.request().method()!=='PUT'){await route.continue();return;}
    captured=true;
    if(mode==='after'){
      const actual=await route.fetch({maxRetries:0});real={status:actual.status(),body:await actual.json()};
    }
    await route.abort('failed');
  },{times:1});
  await form.getByRole('button',{name:'تأیید',exact:true}).click();
  const uncertain=page.getByText('نیازمند بازیابی',{exact:true}).filter({visible:true}).first();await uncertain.waitFor();assert(captured);
  const trueServer=await json('/api/v1/workspace'),expect=mode==='after'?title:target.title;
  assert.equal(trueServer.revision,baseBefore.revision+(mode==='after'?1:0));
  assert.deepEqual(real,mode==='after'?{status:200,body:{revision:baseBefore.revision+1}}:null);
  if(mode==='before')assert.equal(trueServer.payload,baseBefore.payload);
  assert.equal(JSON.parse(trueServer.payload).portfolios.find(x=>x.id===portfolio.id).pages.find(x=>x.id===target.id).title,expect);
  await shot('02-actual-unknown-state');
  const b=page.getByRole('button',{name:'خروجی پیش‌نویس و بازخوانی',exact:true}).first();await b.waitFor();
  const dialogs=[];
  page.on('dialog',async d=>{
    dialogs.push({type:d.type(),message:d.message()});
    if((d.type()==='confirm'&&/پیش از بازخوانی|آیا فایل JSON/.test(d.message()))||(d.type()==='beforeunload'&&dialogs.filter(x=>x.type==='confirm').length===2))await d.accept();else await d.dismiss();
  });
  const [download]=await Promise.all([page.waitForEvent('download'),b.click()]);
  const draftPath=path.join(out,mode+'-browser-export.json');await download.saveAs(draftPath);
  const draft=JSON.parse(fs.readFileSync(draftPath));assert(JSON.stringify(draft).includes(title),'actual draft contains unresolved user edit');
  await page.waitForLoadState('domcontentloaded');
  assert.equal(dialogs.filter(x=>x.type==='confirm').length,2);r.nativeDialogs??={};r.nativeDialogs[mode]=dialogs;
  await editor.waitFor();await page.locator('.pb-content').getByText('1. '+expect,{exact:true}).filter({visible:true}).first().waitFor();
  await page.getByText('ذخیره‌شده',{exact:true}).filter({visible:true}).first().waitFor();
  await shot('05-reloaded-authoritative-version');
  const check=new DatabaseSync(file,{readOnly:true});const sql=check.prepare('SELECT Revision FROM PB_Workspace WHERE Id=1').get();
  const row=check.prepare('SELECT Title,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,portfolio.id,target.id);
  assert.equal(sql.Revision,trueServer.revision);assert.equal(row.Title,expect);
  assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(),[]);check.close();
  r.cases.push({mode,realReceiptBeforeDrop:real,base:baseBefore.revision,sqliteRevision:sql.Revision,sqliteTitle:row.Title,draftFile:download.suggestedFilename(),draftSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(draftPath)).digest('hex'),savedDraftContainsCandidate:true});
  assert.deepEqual(errors.filter(x=>!/Failed to load resource|ERR_FAILED/.test(x)),[]);await ctx.close();page=null;await stop();
 }r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
