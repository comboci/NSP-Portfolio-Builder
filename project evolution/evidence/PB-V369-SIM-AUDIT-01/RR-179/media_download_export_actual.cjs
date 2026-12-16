'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-179',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr179-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  // Clone all referenced small fixture blobs, checking exact digest before copying.
  const sourceAssets=path.join(path.dirname(path.dirname(seed)),'assets'),digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
  for(const k of fs.readdirSync(sourceAssets)){assert(/^[a-f0-9]{2}$/.test(k));fs.mkdirSync(path.join(data,'assets',k));for(const f of fs.readdirSync(path.join(sourceAssets,k))){assert(/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(f));const bytes=fs.readFileSync(path.join(sourceAssets,k,f));assert.equal(digest(bytes),f.split('.')[0]);fs.writeFileSync(path.join(data,'assets',k,f),bytes);}}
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert(original.pages.length>0);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
 const shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const state=async()=>{const w=await json('/api/v1/workspace');return{w,m:JSON.parse(w.payload)}};
 const until=async(fn,label)=>{for(let i=0;i<85;i++){const x=await fn();if(x)return x;await wait(90);}throw Error(label);};
 const base=await state(),p=base.m.portfolios.find(x=>x.id===pfId),c=page.locator('.pb-content');
 const masked=p.pages.flatMap(x=>x.visualObjects||[]).find(q=>q.type==='image'&&q.assetId&&JSON.parse(q.imageEdit||'{}').cropW===70);
 assert(masked);const asset=base.m.imageLibrary.find(x=>x.id===masked.assetId);assert(asset&&asset.width===64&&asset.height===50);
 const maskedIndex=p.pages.findIndex(x=>x.visualObjects.some(o=>o.id===masked.id)),maskedPage=p.pages[maskedIndex];
 const canvas=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id="'+maskedPage.id+'"]').first();
 if(!await canvas.isVisible())await c.getByText(String(maskedIndex+1)+'. '+maskedPage.title,{exact:true}).filter({visible:true}).first().click();
 await canvas.waitFor();
 const live=canvas.locator('[data-v13-object-id="'+masked.id+'"]:visible').first();await live.waitFor();await live.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('01-project-object-uses-target-original');
 const expectedBytes=Buffer.from(asset.src.split(',')[1],'base64');assert.equal(digest(expectedBytes),asset.hash);
 r.expected={assetId:asset.id,sourceHash:asset.hash,sourceBytes:asset.size,sourceType:asset.type,objectId:masked.id,workspaceId:id,expectedProjectAssetIds:base.m.imageLibrary.map(x=>x.id).sort(),unrelatedWorkspaceIds:base.m.projectWorkspaces.map(x=>x.id),unreferencedGlobalIds:(base.m.globalImageLibrary||[]).map(x=>x.id)};
 async function library(){
   const h=c.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});if(!await h.isVisible()){
    const menu=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await menu.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await menu.click();
   }await h.waitFor();await c.locator('button').filter({hasText:'RR173 Selected Assets'}).first().click();
 }
 await library();const candidates=c.getByRole('button',{name:'پیش‌نمایش تصویر '+asset.name,exact:true});assert.equal(await candidates.count(),2);await shot('02-gallery-original-actions');
 const find=async()=> (await c.evaluateHandle((root,id)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>n.getClientRects().length&&n.__portfolioOriginal?.dataset.v222Grant==='download-original'&&n.__portfolioOriginal?.dataset.v222GrantId===id),asset.id)).asElement();
 let dl=await find();
 if(!dl){
   await candidates.last().click();const head=page.getByRole('heading',{name:asset.name,exact:true}).filter({visible:true}).last();await head.waitFor();await shot('03-gallery-lightbox-no-original-download');
   const direct=page.getByRole('button',{name:/دریافت اصل تصویر/}).filter({visible:true}).last();
   if(await direct.isVisible())dl=await direct.elementHandle();
   if(!dl){const close=page.getByRole('button',{name:/بستن\s*×/}).filter({visible:true}).last();await close.click();}
 }
 if(dl){
  const [download]=await Promise.all([page.waitForEvent('download'),dl.click()]);
  const local=path.join(out,'downloaded-original.png');await download.saveAs(local);assert.equal(download.suggestedFilename(),asset.name);
  const bytes=fs.readFileSync(local);assert.deepEqual(bytes,expectedBytes);r.download={suggestedFilename:download.suggestedFilename(),bytes:bytes.length,sha256:digest(bytes)};await shot('03-original-downloaded-exact-bytes');
 }else r.downloadMissing=true;
 const side=page.locator('.pb-sidebar'), fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
 if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();
 await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();
 await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
 const row=c.locator('tr[data-row-key="'+id+'"]'), exportButton=row.locator('button').filter({hasText:/^Export ZIP$/}).first();await exportButton.waitFor();
 await shot('04-explicit-project-export-action');
 const pending=page.waitForEvent('download',{timeout:7000}).catch(()=>null);
 await exportButton.click();
 const response=await Promise.race([pending,until(async()=>{const toast=page.locator('.ant-message-notice:visible,.ant-notification-notice:visible,[role="alert"]:visible').filter({hasText:/ZIP.*آماده|خروجی.*نشد/}).last();return await toast.isVisible()?await toast.innerText():false;},'temporary export response').catch(()=>null)]);
 if(typeof response==='string'){r.exportMissing=response;await shot('05-project-export-unavailable');}
 else if(response){const dest=path.join(out,'actual-exported-project.zip');await response.saveAs(dest);const bytes=fs.readFileSync(dest);assert(bytes.subarray(0,4).equals(Buffer.from([80,75,3,4])));r.export={originalName:response.suggestedFilename(),bytes:bytes.length,sha256:digest(bytes)};await shot('05-actual-project-zip-downloaded');}
 else {r.exportMissing='No actual download receipt or explicit notification.';await shot('05-no-project-download-observed');}
 assert.equal((await state()).w.revision,base.w.revision);
 const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(errors,[]);r.status=r.download&&r.export?'PASS':'FAIL';if(r.status==='FAIL'){r.error='Original download and/or Project ZIP is not available through actual current UI.';process.exitCode=1;}
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,downloadMissing:r.downloadMissing,exportMissing:r.exportMissing}));}
})();
