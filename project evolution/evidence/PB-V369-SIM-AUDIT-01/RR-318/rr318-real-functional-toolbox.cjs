'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-318/V406-full-functional');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[3];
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr318-full-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const addPage=page.getByRole('button',{name:'افزودن صفحه',exact:true});
  const [newPage]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/workspace'),addPage.click()]);
  assert.equal(newPage.status(),200);
  const canvas=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await canvas.waitFor();
  const pid=await canvas.getAttribute('data-v13-page-id');assert(pid&&!original.pages.some(x=>x.id===pid));
  const dataState=async()=>{const ws=await json('/api/v1/workspace');const m=JSON.parse(ws.payload);const pf=m.portfolios.find(x=>x.id===pfId),p=pf.pages.find(x=>x.id===pid);return {rev:ws.revision,objects:p.visualObjects||[],page:p,controls:pf.nspDataControls||[],number:pf.pageNumberDefinition||null};};
  assert.deepEqual((await dataState()).objects,[]);
  const toggle=page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();
  async function scrollActive(){await canvas.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));}
  await scrollActive();await toggle.click();
  const content=page.locator('.pb-content');
  const inventory=()=>content.evaluate(root=>{
   const out=[];
   for(const el of root.querySelectorAll('[data-pb-visible-control]')){
    const source=el.__portfolioOriginal;if(!source||!source.closest('[data-v220-toolbox-slot]'))continue;
    const ds=source.dataset, group=source.closest('[data-nsp-general],[data-nsp-tools],[data-nsp-data-tools]');
    const code=ds.nspInsert?'nsp:'+ds.nspInsert:ds.nspAddControl?'data:'+ds.nspAddControl:ds.v13Type?ds.v13Action+':'+ds.v13Type:source.hasAttribute('data-nsp-component-editor')?'route:component-editor':null;
    if(code)out.push({code,disabled:!!el.disabled,visible:el.getClientRects().length>0,group:group?.hasAttribute('data-nsp-general')?'General':group?.hasAttribute('data-nsp-tools')?'NSP':group?.hasAttribute('data-nsp-data-tools')?'Data Context':null,label:el.getAttribute('aria-label')||el.title||el.textContent?.trim(),schemaSource:source.dataset.v13Type||null});
   }
   return out;
  });
  for(let i=0;i<40&&!(await inventory()).some(x=>x.visible);i++)await wait(100);
  r.inventory=await inventory();assert(r.inventory.some(x=>x.visible&&x.code==='add:text'),JSON.stringify(r.inventory));
  r.duplicateVisiblePairs=await content.evaluate(root=>[...root.querySelectorAll('[data-pb-visible-control]')].filter(el=>{
   const o=el.__portfolioOriginal;return o?.closest('[data-v220-toolbox-slot]')&&el.getClientRects().length>0&&o.getClientRects().length>0;
  }).map(el=>{const o=el.__portfolioOriginal;return {title:el.getAttribute('aria-label')||el.textContent,originalDisplay:getComputedStyle(o).display,mirrorDisplay:getComputedStyle(el).display};}));

  await page.screenshot({path:path.join(out,'fresh-page-toolbox-inventory.png'),animations:'disabled'});
  const order=x=>x.code==='add:block'?80:x.code.startsWith('data:')?90:x.code.startsWith('route:')?120:x.code.startsWith('nsp:')?50:0;
  for(const item of r.inventory.filter(x=>!x.disabled&&x.visible&&(!focus||/^(data:|route:)/.test(x.code))).sort((a,b)=>order(a)-order(b))){
   await scrollActive();
   if(!(await inventory()).some(x=>x.visible))await toggle.click();
   const b=await content.evaluateHandle((root,code)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{
    const s=el.__portfolioOriginal;if(!s||!el.getClientRects().length||el.disabled||!s.closest('[data-v220-toolbox-slot]'))return false;
    const d=s.dataset;return (d.nspInsert?'nsp:'+d.nspInsert:d.nspAddControl?'data:'+d.nspAddControl:d.v13Type?d.v13Action+':'+d.v13Type:s.hasAttribute('data-nsp-component-editor')?'route:component-editor':'')===code;
   }),item.code);
   const el=b.asElement();const start=await dataState(),startNetwork=network.length;
   try{
    if(!el)throw Error('Visible control no longer found');await el.click({timeout:10000,noWaitAfter:true});
    if(item.code==='route:component-editor'){
     const heading=page.getByRole('heading',{name:/Component Editor|ویرایشگر کامپوننت/}).first();
     const guard=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).last();
     await Promise.race([heading.waitFor(),guard.waitFor()]);
     const encountered=await guard.isVisible();
     if(encountered){
      await page.screenshot({path:path.join(out,'component-editor-unsaved-guard.png'),animations:'disabled'});
      await guard.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();
     }
     await heading.waitFor({timeout:10000});
     const after=await dataState();assert.deepEqual(after.objects,start.objects);
     assert(after.rev===start.rev||encountered&&after.rev===start.rev+1);
     r.cases.push({...item,status:'ROUTE_ONLY',screen:await heading.textContent(),guardHandled:encountered,rev:[start.rev,after.rev],network:network.slice(startNetwork)});
     await page.screenshot({path:path.join(out,'component-editor-route-result.png'),animations:'disabled'});continue;
    }
    let after=await dataState(),dialogs=[];
    for(let i=0;i<20;i++){
     after=await dataState();dialogs=await page.getByRole('dialog').filter({visible:true}).allTextContents();
     if(after.rev!==start.rev||dialogs.length)break;await wait(100);
    }
    const known=new Set(start.objects.map(o=>o.id)),created=after.objects.filter(o=>!known.has(o.id)),changedFields=Object.keys(after.page).filter(k=>JSON.stringify(after.page[k])!==JSON.stringify(start.page[k]));
    const previousControls=new Set(start.controls.map(c=>c.id));
    const freshControls=after.controls.filter(c=>!previousControls.has(c.id));
    const receipt={...item,status:created.length?'PASS':freshControls.length||changedFields.length?'CONTROL_WRITTEN':dialogs.length?'INTERACTION_REQUIRED':'NO_WRITE',controls:freshControls.map(c=>({id:c.id,type:c.type||c.kind,keys:Object.keys(c).sort()})),
      revision:[start.rev,after.rev],created:created.map(o=>({id:o.id,type:o.type,nspBinding:o.nspBinding||null,once:!!o.once,keys:Object.keys(o).sort()})),changedFields,dialogs:dialogs.map(s=>s.slice(0,350)),network:network.slice(startNetwork),alerts:await page.locator('.ant-message-notice-content').allTextContents()};
    if(created.length){
      assert.equal(created.length,1);const o=created[0];assert.equal(typeof o.id,'string');
      if(item.schemaSource)assert.equal(o.type,item.schemaSource);
      if(item.code.startsWith('add-once:'))assert.equal(o.once,true);
      if(item.code.startsWith('nsp:'))assert.equal(o.type,'nspComponent');
    }
    if(item.code.startsWith('data:'))assert.equal(freshControls.length,1);
    r.cases.push(receipt);
    await page.screenshot({path:path.join(out,item.code.replace(/[^A-Za-z0-9_-]/g,'-')+'-result.png'),animations:'disabled'});
    if(dialogs.length){
     const dlg=page.getByRole('dialog').filter({visible:true}).last(),dismiss=dlg.getByRole('button',{name:/انصراف|بستن|Cancel|Close/}).first();
     if(await dismiss.count())await dismiss.click();else await page.keyboard.press('Escape');
     await dlg.waitFor({state:'hidden',timeout:2200}).catch(()=>{});
    }
   }catch(e){r.cases.push({...item,status:'UNQUALIFIED',error:String(e)});await page.screenshot({path:path.join(out,item.code.replace(/[^A-Za-z0-9_-]/g,'-')+'-failure.png'),animations:'disabled'}).catch(()=>{});}
   await b.dispose();
  }
  r.final=await dataState();await ctx.close();page=null;await stop();
  const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status=r.cases.every(e=>['PASS','CONTROL_WRITTEN','ROUTE_ONLY'].includes(e.status))?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'toolbox-inventory-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,inventory:r.inventory,count:r.cases.length,error:r.error}));}})();
