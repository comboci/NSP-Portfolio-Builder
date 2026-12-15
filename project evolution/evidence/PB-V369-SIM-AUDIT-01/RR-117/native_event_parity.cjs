'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-117');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr117-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
  const ex=page.locator('button.ant-table-row-expand-icon:visible').first();await ex.waitFor();if((await ex.getAttribute('aria-expanded'))!=='true')await ex.click();
  await page.locator('.pb-content button').filter({hasText:/^باز کردن$/}).first().click();
  const editor=page.locator('.pb-content [data-v13-editor]').first();await editor.waitFor();
  const before=await json('/api/v1/workspace');const oldDefinition=JSON.parse(before.payload).portfolios[0].pageNumberDefinition??null;
  await page.getByRole('button',{name:'Configure Page Number',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();await dialog.waitFor();
  await dialog.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});
  await page.evaluate(()=>{
   const shadow=document.querySelector('#portfolio-root').shadowRoot;const form=[...shadow.querySelectorAll('dialog form')].find(f=>f.querySelector('input[name="pageNumberMargin"]'));
   if(!form)throw Error('Actual retained native form is absent');
   globalThis.pbEventLog=[];for(const type of ['click','change','input','submit'])form.addEventListener(type,e=>{globalThis.pbEventLog.push({type,tag:e.target.tagName,name:e.target.name??'',trusted:e.isTrusted});},true);
  });
  const name=dialog.getByRole('textbox',{name:'Name',exact:true});await name.fill('RR117 synthetic number');
  const toggle=dialog.getByRole('checkbox',{name:'Show on First Page',exact:true});const oldChecked=await toggle.isChecked();await toggle.click();assert.equal(await toggle.isChecked(),!oldChecked);
  const fmt=dialog.getByRole('combobox',{name:/Number Format/});await fmt.press('ArrowDown');
  await page.locator('.ant-select-item-option-content:visible').filter({hasText:/Persian/}).click();
  await page.screenshot({path:path.join(out,'controls-before-save.png')});
  const native=await page.evaluate(()=>{const f=[...document.querySelector('#portfolio-root').shadowRoot.querySelectorAll('dialog form')].find(f=>f.querySelector('input[name="pageNumberMargin"]'));return {name:f.elements.name.value,first:f.elements.showOnFirstPage.checked,digits:f.elements.pageNumberDigits.value};});
  assert.deepEqual(native,{name:'RR117 synthetic number',first:!oldChecked,digits:'fa'});
  const tracked=[];page.on('response',x=>{const p=new URL(x.url());if(p.origin===url&&['/api/v1/workspace','/api/v1/pages'].includes(p.pathname)&&x.request().method()==='PUT')tracked.push([p.pathname,x.status()]);});
  await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden'});
  const final=await json('/api/v1/workspace');const def=JSON.parse(final.payload).portfolios[0].pageNumberDefinition;
  assert.deepEqual([def.name,def.showOnFirstPage,def.pageNumberDigits],[native.name,native.first,native.digits]);
  r.receipt={before:before.revision,final:final.revision,oldDefinitionPresent:!!oldDefinition,newDefinition:native,tracked};
  assert.equal(final.revision,before.revision+1,'one persisted revision');assert.deepEqual(tracked,[['/api/v1/workspace',200]],'one observed workspace write');
  const events=await page.evaluate(()=>globalThis.pbEventLog);const countEvents=(type,name)=>events.filter(x=>x.type===type&&x.name===name).length;
  r.receipt.events=events;assert.equal(countEvents('input','name'),1,'native text input');assert.equal(countEvents('change','showOnFirstPage'),1,'native checkbox change');assert.equal(countEvents('change','pageNumberDigits'),1,'native select change');assert.equal(events.filter(x=>x.type==='submit'&&x.tag==='FORM').length,1,'native submit');
  r.cases.push({before:before.revision,final:final.revision,oldDefinitionPresent:!!oldDefinition,newDefinition:native,tracked,events});
  await page.screenshot({path:path.join(out,'single-durable-write.png')});
  const canvas=editor.locator('[data-v13-canvas-host] [data-v13-surface]').first();await canvas.click({button:'right',position:{x:50,y:50}});
  const menus=page.locator('.pb-context-menu:visible');r.contextMenuOpened=await menus.waitFor({timeout:2000}).then(()=>true,()=>false);
  await page.screenshot({path:path.join(out,'canvas-context-menu.png')});
  const object=canvas.locator('[data-v13-object-token][data-v13-origin="page"]');const originalCount=await object.count();
  if(r.contextMenuOpened){
   await menus.locator('[role=menuitem]').filter({hasText:/^افزودن متن$/}).click();
  }else{
   const add=editor.locator('.pb-ant-island button').filter({hasText:/^\+ متن$/}).first();
   if(await add.isVisible())await add.click();
  }
  r.dragDrop='NOT_RUN';
  try{
   await object.nth(originalCount).waitFor({timeout:2500});
   const row=object.nth(originalCount);await row.scrollIntoViewIfNeeded();const box=await row.boundingBox();const rect=await canvas.boundingBox();assert(box&&rect);
   const x=Math.min(rect.x+rect.width-10,box.x+box.width/2),y=Math.min(rect.y+rect.height-10,box.y+box.height/2);
   const beforeDrag=await json('/api/v1/workspace');
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+34,y+30,{steps:12});await page.mouse.up();
   const afterDrag=await json('/api/v1/workspace');const initialObjects=JSON.parse(beforeDrag.payload).portfolios[0].pages[0].visualObjects;
   const newObjects=JSON.parse(afterDrag.payload).portfolios[0].pages[0].visualObjects;
   r.dragDrop={initialRevision:beforeDrag.revision,finalRevision:afterDrag.revision,objectCountBefore:initialObjects.length,objectCountAfter:newObjects.length,coordinatesChanged:JSON.stringify(newObjects.map(o=>[o.x,o.y]))!==JSON.stringify(initialObjects.map(o=>[o.x,o.y]))};
   await page.screenshot({path:path.join(out,'native-object-drag.png')});
  }catch(error){r.dragDrop={status:'NOT_QUALIFIED',error:String(error)};await page.screenshot({path:path.join(out,'native-object-drag-unqualified.png')});}
  r.radio='NOT_RUN';r.status='PARTIAL';assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }if(r.status==='FAIL')r.status='PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
