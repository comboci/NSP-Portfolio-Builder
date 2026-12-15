'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-162',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr162-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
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
  const read=async()=>{const w=await json('/api/v1/workspace');const m=JSON.parse(w.payload);return {w,m,p:m.portfolios.find(x=>x.id===pfId)};};
  const baseline=await read(),source=baseline.p.pages[0],target=baseline.p.pages[1],related=baseline.p.pages[2];
  const mk=(x)=>({visible:true,locked:false,rotation:0,fontSize:20,text:'',color:'#152638',background:'transparent',layerId:'default',layerOwnerId:source.id,layerOrigin:'page',...x});
  const a=mk({id:'rr162-text',type:'text',name:'RR162 trial text',text:'متن واقعی RR162',x:110,y:148,w:128,h:52,direction:'rtl',fontFamily:'Arial'});
  const b=mk({id:'rr162-shape',type:'shape',shape:'rectangle',name:'RR162 trial blue',x:272,y:217,w:84,h:65,background:'#2261a8',borderWidth:0});
  const c=mk({id:'rr162-unrelated',type:'shape',shape:'rectangle',name:'RR162 independent witness',x:431,y:355,w:74,h:37,background:'#259360'});
  source.visualObjects=[a,b,c];target.visualObjects=[];baseline.m.pages=baseline.p.pages;
  const seedReply=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:baseline.w.revision,payload:JSON.stringify(baseline.m)})});assert.equal(seedReply.status,200,await seedReply.text());
  await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();
  const name='RR162 کامپوننت مشترک آزمون';
  const doc=pid=>editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id="'+pid+'"]').first();
  const sht=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  const rowAll=i=>page.locator('.pb-content').getByText(String(i+1)+'. '+[source,target,related][i].title,{exact:true}).filter({visible:true}).first();
  const open=async(i)=>{const model=[source,target,related][i],d=doc(model.id);if(!await d.isVisible())await rowAll(i).click();await d.waitFor();return d;};
  const obs=(d,o)=>d.locator('[data-v13-surface] [data-v13-object-id="'+o.id+'"]:visible').first();
  const hit=async(o)=>{await o.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));return o.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=n.getRootNode().elementFromPoint(x,y);return {x,y,id:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});};
  const gotSelection=async d=>d.locator('[data-v13-surface] > [data-v13-object-id].v13-is-selected:visible').evaluateAll(l=>l.map(n=>n.dataset.v13ObjectId).sort());
  const waitUntil=async fn=>{for(let i=0;i<100;i++){const v=await fn();if(v)return v;await wait(90);}throw Error('Expected persisted component state not reached');};
  const watch=[];page.on('request',q=>{if(q.method()!=='GET')watch.push([q.method(),new URL(q.url()).pathname]);});
  let d=await open(0);let h=await hit(obs(d,a));assert.equal(h.id,a.id);await page.mouse.click(h.x,h.y);await wait(250);
  h=await hit(obs(d,b));assert.equal(h.id,b.id);await page.keyboard.down('Shift');await page.mouse.click(h.x,h.y);await page.keyboard.up('Shift');await obs(d,b).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));assert.deepEqual(await gotSelection(d),[a.id,b.id].sort());await sht('selected-shape-and-text-real-shift-click');
  const command=async()=>{
    h=await hit(obs(d,b));assert.equal(h.id,b.id);await page.mouse.click(h.x,h.y,{button:'right'});
    const label='تبدیل انتخاب به کامپوننت';
    const menu=page.getByRole('menuitem',{name:label,exact:true}).filter({visible:true}).first();
    if(await menu.count())return menu;
    const btn=page.getByRole('button',{name:label,exact:true}).filter({visible:true}).first();
    if(await btn.count())return btn;
    await page.keyboard.press('Escape');
    const edit=editor.getByText('ویرایش',{exact:true}).filter({visible:true}).first();
    if(await edit.count())await edit.click();
    await btn.waitFor();return btn;
  };
  const perform=async(cancel)=>{
    const item=await command();await sht(cancel?'real-create-component-command-before-cancel':'real-create-component-command-before-saving');
    let resolveNative;
    const witnessed=new Promise(r=>{resolveNative=r;});const native=async dlg=>{const observed={type:dlg.type(),message:dlg.message(),default:dlg.defaultValue(),cancel};r.nativePrompts=(r.nativePrompts||[]).concat(observed);resolveNative(observed);if(cancel)await dlg.dismiss();else if(dlg.type()==='prompt')await dlg.accept(name);else await dlg.dismiss();};
    page.on('dialog',native);
    const click=item.click();
    const modal=page.getByRole('dialog').filter({visible:true}).last();
    try {
     const mode=await Promise.race([witnessed.then(()=>true),modal.waitFor({timeout:7000}).then(()=>false)]);
     if(!mode){
      await sht(cancel?'component-name-dialog-before-cancel':'component-name-dialog-before-saving');
      if(!cancel)await modal.getByRole('textbox').fill(name);
      await modal.getByRole('button',{name:cancel?'انصراف':'تأیید',exact:true}).click();
     } else assert.equal((await witnessed).type,'prompt');
     await click;
    } finally{page.off('dialog',native);}
  };
  const before=await read();await perform(true);await wait(380);const cancelled=await read();assert.deepEqual([cancelled.w.revision,cancelled.w.payload],[before.w.revision,before.w.payload]);await sht('cancel-keeps-original-selection-and-page');
  assert.deepEqual(await gotSelection(d),[a.id,b.id].sort());await perform(false);
  const first=await waitUntil(async()=>{const t=await read(),def=t.m.customComponents.find(x=>x.name===name),page=t.p.pages.find(x=>x.id===source.id);return def&&page.visualObjects.some(o=>o.componentId===def.id)?{t,def,page}:false;});
  assert.equal(first.def.geRevision,1);assert.deepEqual([first.def.width,first.def.height],[246,134]);
  assert.deepEqual(first.def.objects.map(x=>[x.id,x.type,x.x,x.y,x.w,x.h]),[[a.id,'text',0,0,128,52],[b.id,'shape',162,69,84,65]]);
  assert.deepEqual(first.page.visualObjects.find(x=>x.id===c.id),cancelled.p.pages.find(x=>x.id===source.id).visualObjects.find(x=>x.id===c.id));
  assert(!first.page.visualObjects.some(x=>x.id===a.id||x.id===b.id));
  const instanceA=first.page.visualObjects.find(x=>x.componentId===first.def.id);assert.equal(instanceA.type,'custom');assert.deepEqual([instanceA.x,instanceA.y,instanceA.w,instanceA.h],[110,148,246,134]);
  const render=async(parent,id,label)=>{const n=obs(parent,{id});const rr=await hit(n);assert.equal(rr.id,id);await page.mouse.click(rr.x,rr.y);await wait(250);await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));const text=await n.textContent();assert(text.includes(a.text));assert.equal(await n.locator('[data-v13-object-id="'+b.id+'"]').count(),1);assert.equal(await n.locator('[data-nsp-layout-issue]').count(),0);await sht(label);};
  await render(d,instanceA.id,'source-now-linked-to-new-definition');
  d=await open(1);await d.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await sht('destination-before-linked-insertion');
  const sidebar=page.locator('.pb-sidebar');const navGroup=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});
  if(await navGroup.getAttribute('aria-expanded')!=='true')await navGroup.click();
  await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^کامپوننت‌های من$/}).click();
  const heading=page.getByRole('heading',{name:/کامپوننت‌های من/}).first(),save=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).first();
  await Promise.race([heading.waitFor(),save.waitFor()]);if(await save.isVisible()){await sht('save-and-return-to-common-component-library');await save.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();}
  await heading.waitFor();await sht('new-name-and-v1-appear-in-component-library');
  const libraryEntry=page.getByRole('button',{name:'درج کامپوننت در صفحه',exact:true}).filter({hasText:name,visible:true}).first();await libraryEntry.click();
  await d.waitFor();
  const both=await waitUntil(async()=>{const s=await read(),dest=s.p.pages.find(p=>p.id===target.id);return dest.visualObjects.find(x=>x.componentId===first.def.id)?{s,dest}:false;});
  const instanceB=both.dest.visualObjects.find(x=>x.componentId===first.def.id);assert.notEqual(instanceA.id,instanceB.id);assert.deepEqual([instanceB.type,instanceB.w,instanceB.h],['custom',246,134]);assert.equal(both.dest.visualObjects.length,1);
  assert.deepEqual(both.s.p.pages.find(x=>x.id===source.id).visualObjects,first.page.visualObjects);
  assert.deepEqual(both.s.p.pages.find(x=>x.id===related.id),cancelled.p.pages.find(x=>x.id===related.id));
  await render(d,instanceB.id,'second-page-library-inserted-linked-and-selected');
  await page.reload({waitUntil:'domcontentloaded'});await d.waitFor();await render(d,instanceB.id,'reloaded-second-page-linked-definition');const after=await read();
  assert.deepEqual(after.m.customComponents.find(x=>x.id===first.def.id),first.def);assert.deepEqual(after.p.pages.find(x=>x.id===target.id).visualObjects,both.dest.visualObjects);
  assert.deepEqual(after.p.pages.find(x=>x.id===source.id).visualObjects,first.page.visualObjects);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const w=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload),p=w.portfolios.find(x=>x.id===pfId);assert.deepEqual(w.customComponents.find(x=>x.id===first.def.id),first.def);
  for(const [pg,e] of [[source,first.page.visualObjects],[target,both.dest.visualObjects]]){const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pg.id);assert(row);assert.deepEqual((row.PagePayload?JSON.parse(row.PagePayload):p.pages.find(x=>x.id===pg.id)).visualObjects,e);}
  db2.close();r.persisted={definition:first.def,source:instanceA.id,destination:instanceB.id,sqliteExact:true,cancelMadeNoWrite:true};r.network=watch;
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'custom-component-create-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
