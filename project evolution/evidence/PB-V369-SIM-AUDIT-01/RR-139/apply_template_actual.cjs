'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-139');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr139-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const projects=await json('/api/v1/projects');let initial=await json('/api/v1/workspace');
  const fixture=JSON.parse(initial.payload),fp=fixture.portfolios.find(p=>p.id===fixture.activePortfolioId),first=fp.pages[0],cat=fixture.templateCategories[0].id;
  const shape=(id,x,y,background)=>({id,x,y,w:45,h:44,name:id,type:'shape',background,color:'#152638',fontSize:20,text:'',visible:true,locked:false});
  const independent=shape('rr139-independent',60,75,'#6e3ca0');
  first.visualObjects=[independent];fixture.pages=fixture.pages.map(p=>p.id===first.id?first:p);
  fixture.templates=[{id:'rr139-master-a',name:'RR139 Master A',categoryId:cat,layout:'standard',objects:[shape('rr139-shape-a',220,175,'#a0224e')],layers:[],style:{orientation:'portrait',paperSize:'A4'},overrides:{}},{id:'rr139-master-b',name:'RR139 Master B',categoryId:cat,layout:'standard',objects:[shape('rr139-shape-b',300,220,'#268861')],layers:[],style:{orientation:'landscape',paperSize:'A4'},overrides:{}}];
  const fx=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(fixture)})});assert.equal(fx.status,200);initial=await json('/api/v1/workspace');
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
  const current=async()=>{const ws=await json('/api/v1/workspace');const m=JSON.parse(ws.payload),p=m.portfolios.find(q=>q.id===pfId);return {rev:ws.revision,m,p,page:p.pages.find(x=>x.id===first.id)};};
  const before=await current();assert(before.p.pageNumberDefinition?.showOnFirstPage);
  const card=page.locator('.pb-content').getByText('1. '+first.title,{exact:true}).filter({visible:true}).first();
  const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});
  const put=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const choose=async label=>{
   await card.click({button:'right'});const menu=page.locator('.v223-page-context:visible');await menu.waitFor();
   await menu.getByRole('menuitem',{name:'انتخاب قالب از کتابخانه…',exact:true}).click();
   const chooser=page.getByRole('dialog').filter({visible:true}).last();await chooser.waitFor();
   const option=chooser.getByRole('button',{name:new RegExp('RR139 Master '+label)});await option.waitFor();
   await page.screenshot({path:path.join(out,'chooser-'+label+'.png'),animations:'disabled'});
   await option.click();
  };
  const validate=(s,t)=>{
   assert.equal(s.page.pageTemplateId,t.id);assert.deepEqual(s.p.pageNumberDefinition,before.p.pageNumberDefinition);
   assert.deepEqual(s.p.pages.filter(x=>x.id!==first.id),before.p.pages.filter(x=>x.id!==first.id));
   assert.deepEqual(s.m.templates,before.m.templates);
   const own=s.page.visualObjects.find(x=>x.id===independent.id),inherit=s.page.visualObjects.find(x=>x.templateSourceId===t.id);
   assert(own&&inherit);assert.equal(s.page.visualObjects.length,2);
   assert.deepEqual([own.x,own.y,own.w,own.h],[60,75,45,44]);assert.notEqual(inherit.id,t.objects[0].id);
   assert.deepEqual([inherit.x,inherit.y,inherit.w,inherit.h],[t.objects[0].x,t.objects[0].y,45,44]);return inherit.id;
  };
  const [a]=await Promise.all([put(),choose('A')]);assert.equal(a.status(),200);
  const firstState=await current();r.apply={http:a.status(),revision:firstState.rev,templateId:firstState.page.pageTemplateId,clonedObjectId:validate(firstState,fixture.templates[0])};
  const scene=editor.locator('.v13-editor-document:visible').first();await scene.waitFor();
  await scene.locator('[data-v13-object-id="'+r.apply.clonedObjectId+'"]').waitFor();assert(await scene.getByText('1',{exact:true}).first().isVisible());
  await page.screenshot({path:path.join(out,'apply-a-result.png'),animations:'disabled'});
  await choose('B');
  if(!await confirm.isVisible()){
   try{await confirm.waitFor({timeout:1800});}catch{}
  }
  if(!await confirm.isVisible()){
   r.replaceBlockedAlert=(await page.locator('.ant-message-notice-content').allTextContents());await page.screenshot({path:path.join(out,'replace-no-confirm-dialog.png'),animations:'disabled'});assert.deepEqual(await current(),firstState);throw Error('Checked template replacement warning could not open over the chooser.');
  }
  await page.screenshot({path:path.join(out,'replace-b-cancel-confirm.png'),animations:'disabled'});
  await confirm.getByRole('button',{name:'انصراف',exact:true}).click();await confirm.waitFor({state:'hidden'});assert.deepEqual(await current(),firstState);
  const chooser=page.getByRole('dialog').filter({visible:true}).last();await chooser.getByRole('button',{name:/RR139 Master B/}).click();await confirm.waitFor();
  const [b]=await Promise.all([put(),confirm.getByRole('button',{name:'تأیید',exact:true}).click()]);assert.equal(b.status(),200);
  const secondState=await current();r.replace={http:b.status(),revision:secondState.rev,templateId:secondState.page.pageTemplateId,clonedObjectId:validate(secondState,fixture.templates[1]),cancelPreserved:true};
  assert(!secondState.page.visualObjects.some(x=>x.id===r.apply.clonedObjectId));await scene.locator('[data-v13-object-id="'+r.replace.clonedObjectId+'"]').waitFor();
  await page.screenshot({path:path.join(out,'replace-b-result.png'),animations:'disabled'});
  const undo=page.getByRole('button',{name:/واگرد.*Ctrl/}).filter({visible:true}).first();r.undo={visible:await undo.isVisible(),enabled:await undo.isVisible()&&await undo.isEnabled()};
  if(r.undo.enabled){
   const [u]=await Promise.all([put(),undo.click()]);assert.equal(u.status(),200);const backed=await current();r.undo.http=u.status();r.undo.restored=validate(backed,fixture.templates[0])===r.apply.clonedObjectId;
   await scene.locator('[data-v13-object-id="'+r.apply.clonedObjectId+'"]').waitFor();
   assert(await scene.getByText('1',{exact:true}).first().isVisible());
   await page.screenshot({path:path.join(out,'undo-replacement-result.png'),animations:'disabled'});
   await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();
   const reread=await current();assert.deepEqual(reread,backed);
   await scene.locator('[data-v13-object-id="'+r.apply.clonedObjectId+'"]').waitFor();
   r.undo.reload=true;
   await page.screenshot({path:path.join(out,'undo-replacement-reload.png'),animations:'disabled'});
  }
  await ctx.close();page=null;await stop();const check=new DatabaseSync(file,{readOnly:true});assert.equal(check.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(check.prepare('PRAGMA foreign_key_check').all(),[]);check.close();
 }r.status=r.undo?.restored?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'template-apply-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
