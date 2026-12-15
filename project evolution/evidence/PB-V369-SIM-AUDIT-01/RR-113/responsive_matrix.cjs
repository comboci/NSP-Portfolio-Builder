'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-113');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr113-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const dimensions=[[1920,1080],[1366,768],[1024,768],[768,1024],[390,844]];
  for(const [width,height] of dimensions){
   const ctx=await browser.newContext({locale:'fa-IR',viewport:{width,height},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(7500);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const entry={width,height};r.cases.push(entry);
   try{
    await page.goto(url+'/',{waitUntil:'domcontentloaded'});
    await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
    const mobile=page.getByRole('button',{name:'نمایش منو',exact:true});const drawerExpected=width<768;assert.equal(await mobile.isVisible(),drawerExpected);
    if(drawerExpected){await mobile.click();await page.getByRole('dialog',{name:'پورتفولیو',exact:true}).waitFor();}
    else{const fold=page.getByRole('button',{name:'جمع کردن منو',exact:true});await fold.click();await fold.click();}
    const nav=drawerExpected?page.getByRole('dialog',{name:'پورتفولیو',exact:true}):page.locator('.pb-sidebar');
    const groups=nav.locator('.ant-menu-submenu-title');for(let i=0;i<await groups.count();i++){const g=groups.nth(i);if(await g.getAttribute('aria-expanded')!=='true')await g.click();}
    const query=nav.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^Data Query Builder$/});await query.click();
    await page.getByRole('heading',{name:'کوئری‌های رزومه',exact:true}).waitFor();
    entry.screenshot='responsive-'+width+'x'+height+'.png';
    await page.screenshot({path:path.join(out,entry.screenshot)});
    await page.locator('.pb-content button').filter({hasText:/^کوئری جدید$/}).click();
    const dialog=page.locator('.pb-query-dialog');await dialog.waitFor();
    const body=dialog.locator('.ant-modal-body');const scroll=await body.evaluate(el=>({client:el.clientHeight,scroll:el.scrollHeight}));
    entry.scroll=scroll;if(scroll.scroll>scroll.client){await body.evaluate(el=>el.scrollTop=el.scrollHeight);assert(await body.evaluate(el=>el.scrollTop>0));}
    await dialog.getByRole('button',{name:'تغییر اندازهٔ ویرایشگر',exact:true}).click();
    assert.match(await dialog.getAttribute('class'),/pb-maximized/);
    const footer=dialog.locator('.ant-modal-footer button').filter({hasText:/^ذخیره کوئری$/});entry.maxScreenshot='responsive-'+width+'x'+height+'-max.png';await page.screenshot({path:path.join(out,entry.maxScreenshot),animations:'disabled'});
    const rect=await footer.boundingBox();entry.primaryRect=rect;
    assert(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,'Primary modal action clipped');
    await dialog.locator('.ant-modal-footer').getByRole('button',{name:'انصراف',exact:true}).click();await dialog.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);entry.status='PASS';
   }catch(e){entry.status='FAIL';entry.error=String(e);entry.failure='responsive-'+width+'x'+height+'-failure.png';await page.screenshot({path:path.join(out,entry.failure)}).catch(()=>{});}
   await ctx.close();page=null;
  }
  const final=await json('/api/v1/workspace');assert.deepEqual([final.revision,final.payload],[initial.revision,initial.payload]);
  assert(r.cases.every(x=>x.status==='PASS'));await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
