'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const rightClick=false;
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-138',rightClick?'right-click':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr138-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const read=async()=>{const ws=await json('/api/v1/workspace'),model=JSON.parse(ws.payload);return {ws,model,templates:model.templates};};
  const initialModel=await read(),fixture=initialModel.templates.find(t=>t.name==='RR137 real search template');assert(fixture);
  const shape={id:'rr138-source-object',name:'RR138 object',type:'shape',x:85,y:105,w:90,h:54,background:'#1d737e',color:'#152638',fontSize:20,locked:false,text:'',visible:true};
  Object.assign(fixture,{objects:[shape],layout:'standard',overrides:{}});
  const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initialModel.ws.revision,payload:JSON.stringify(initialModel.model)})});assert.equal(setup.status,200);
  await page.reload({waitUntil:'domcontentloaded'});
  const openLibrary=async()=>{
   if(!await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).isVisible())await page.locator('.pb-sidebar').getByText('داشبورد',{exact:true}).click();
   await page.getByRole('button',{name:'کتابخانه قالب‌ها',exact:true}).click();
   await page.getByRole('heading',{name:'طراحی قالب‌ها',exact:true}).waitFor();
  };
  const byTitle=name=>page.locator('.pb-content').locator('strong').filter({hasText:new RegExp('^'+name+'$')}).filter({visible:true}).last();
  const card=name=>byTitle(name).locator('xpath=ancestor::section[.//button[normalize-space()="پیش‌نمایش"]][1]');
  const lookup=async id=>(await read()).templates.find(t=>t.id===id);
  const writes=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const action=async(name,label)=>{
   const c=card(name), item=c.getByRole('button',{name:label,exact:true}).first();
   if(!await item.isVisible())await c.getByText('•••',{exact:true}).first().click();
   await item.click();
  };
  const prompt=async(name,label)=>{
   const p=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await p.waitFor();
   await page.screenshot({path:path.join(out,label+'-prompt.png')});
   await p.getByRole('textbox').fill(name);await p.getByRole('button',{name:'تأیید',exact:true}).click();
  };
  await openLibrary();
  const before=await lookup(fixture.id);assert.deepEqual(before.objects,[shape]);
  const copyName='RR138 Independent Template';
  await action(fixture.name,'کپی قالب');
  const [copy]=await Promise.all([writes(),prompt(copyName,'copy')]);assert.equal(copy.status(),200);
  const copied=(await read()).templates.find(t=>t.name===copyName);assert(copied&&copied.id!==fixture.id);assert.deepEqual(copied.objects,before.objects);
  await page.screenshot({path:path.join(out,'copy-result.png')});
  const renameName='RR138 Renamed Copy';
  await action(copyName,'تغییر نام');const [rename]=await Promise.all([writes(),prompt(renameName,'rename')]);assert.equal(rename.status(),200);
  assert.equal((await lookup(copied.id)).name,renameName);assert.deepEqual(await lookup(fixture.id),before);
  await page.screenshot({path:path.join(out,'rename-result.png')});
  await action(renameName,'پیش‌نمایش');
  const preview=page.getByRole('dialog').filter({visible:true}).last();
  await preview.waitFor();
  const matches=preview.locator('[data-v13-object-id]:visible');
  await matches.first().waitFor();
  await matches.first().scrollIntoViewIfNeeded();
  await preview.evaluate(async el=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const animations=(el.closest('.ant-modal')||el).getAnimations({subtree:true}).filter(x=>x.playState!=='finished'&&Number.isFinite(x.effect?.getComputedTiming().endTime));
   await Promise.allSettled(animations.map(x=>x.finished));
  });
  await page.screenshot({path:path.join(out,'copied-template-preview.png'),animations:'disabled'});
  r.preview={visibleObjectCount:await matches.count(),titleVisible:await preview.getByText(renameName,{exact:true}).isVisible()};
  if(r.preview.visibleObjectCount>0)r.preview.geometry=await matches.first().evaluate(n=>[n.style.left,n.style.top,n.style.width,n.style.height]);
  const close=preview.getByRole('button',{name:'بستن',exact:true}); if(await close.count())await close.first().click();else await page.keyboard.press('Escape');
  await preview.waitFor({state:'hidden'});
  await action(renameName,'ویرایش در طراح');
  const canvas=page.locator('.pb-content [data-v13-canvas-host] .v13-page-surface:visible').first();await canvas.waitFor();
  const o=canvas.locator('[data-v13-object-id]:visible').first();await o.waitFor();
  const b=await o.boundingBox();assert(b&&b.width>0&&b.height>0);
  r.edit={present:true,before:await o.evaluate(n=>n.style.left)};
  await page.screenshot({path:path.join(out,'copied-template-editor-before.png')});
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+33,b.y+b.height/2,{steps:8});await page.mouse.up();
  r.edit.after=await o.evaluate(n=>n.style.left);r.edit.moved=r.edit.after!==r.edit.before;
  await page.screenshot({path:path.join(out,'copied-template-editor-after.png')});
  const save=page.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).filter({visible:true});
  if(await save.count()&&r.edit.moved){
   const [saved]=await Promise.all([writes(),save.first().click()]);assert.equal(saved.status(),200);
   r.edit.storedX=(await lookup(copied.id)).objects[0].x;
   await page.screenshot({path:path.join(out,'copied-template-saved.png'),animations:'disabled'});
   assert.notEqual(r.edit.storedX,shape.x);assert.deepEqual(await lookup(fixture.id),before);
  }
  await openLibrary();
  await action(renameName,'حذف قالب');const conf=page.locator('.ant-popconfirm:visible');await conf.waitFor();await page.screenshot({path:path.join(out,'delete-copy-confirm.png')});
  const [deleted]=await Promise.all([writes(),conf.getByRole('button',{name:'حذف',exact:true}).click()]);assert.equal(deleted.status(),200);
  assert.equal(await lookup(copied.id),undefined);assert.deepEqual(await lookup(fixture.id),before);
  await page.screenshot({path:path.join(out,'delete-copy-result.png')});
  const grp=page.getByRole('button',{name:'RR137 Child Renamed',exact:true});
  if(!await grp.isVisible())await page.getByRole('button',{name:'بازکردن شاخهٔ RR137 Destination',exact:true}).click();
  const groupRow=grp.locator('xpath=ancestor::section[.//div[contains(@class,"ant-collapse")]][1]');
  const newButton=groupRow.getByRole('button',{name:'＋ قالب جدید',exact:true});
  if(!await newButton.isVisible())await groupRow.getByText('•••',{exact:true}).first().click();
  await newButton.click();
  const freshName='RR138 Fresh Blank Template';
  const [createFresh]=await Promise.all([writes(),prompt(freshName,'standalone-create')]);assert.equal(createFresh.status(),200);
  const fresh=(await read()).templates.find(t=>t.name===freshName);
  assert(fresh&&fresh.id!==copied.id&&fresh.id!==fixture.id);assert.equal(fresh.categoryId,fixture.categoryId);assert.equal(fresh.objects.length,0);
  await page.locator('.pb-content [data-v13-editor]').waitFor();await page.screenshot({path:path.join(out,'standalone-create-result.png'),animations:'disabled'});
  assert.deepEqual(await lookup(fixture.id),before);
  Object.assign(r,{sourceId:fixture.id,copyId:copied.id,freshTemplateId:fresh.id,copyStatus:copy.status(),createFreshStatus:createFresh.status(),renameStatus:rename.status(),deleteStatus:deleted.status(),sourceUnchanged:true});
  await ctx.close();page=null;await stop();
  const db2=new DatabaseSync(file,{readOnly:true});
  assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status=r.preview.visibleObjectCount>0&&r.edit.storedX!=null?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'template-crud-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
