'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const custom=process.argv[3]==='--custom';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-138/print-regression',custom?'custom-scene':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr136-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const base=JSON.parse(initial.payload), active=base.portfolios.find(x=>x.id===base.activePortfolioId), fpage=active.pages[0];
  if(custom)fpage.pageStyleOverrides={...fpage.pageStyleOverrides,coordinateSpace:{width:713,height:1008}};
  fpage.visualObjects=[{id:'rr136-measured-shape',name:'RR136 measured shape',type:'shape',shape:'rect',x:100,y:125,w:50,h:45,background:'#285a7d'}];
  base.pages=base.pages.map(x=>x.id===fpage.id?fpage:x);
  const fixture=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(base)})});
  assert.equal(fixture.status,200);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  r.browserDialogs=[];
  page.on('dialog',async d=>{
    const accepted=d.type()==='confirm'&&/هشدار پیش‌بررسی چاپ شناسایی شد/.test(d.message());
    r.browserDialogs.push({type:d.type(),text:d.message(),accepted});
    if(accepted)await d.accept();else await d.dismiss();
  });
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
  const card=page.locator('.pb-content').getByText('1. '+original.pages[0].title,{exact:true}).filter({visible:true}).first();
  await card.click();
  const doc=page.locator('.pb-content .v13-editor-document:visible').first();await doc.waitFor();
  const state=async()=>{const ws=await json('/api/v1/workspace');const x=JSON.parse(ws.payload);return {rev:ws.revision,record:x.portfolios.find(p=>p.id===pfId).pages[0]};};
  const geometry=({record})=>(record.visualObjects||[]).map(o=>[o.id,o.x,o.y,o.w,o.h]);
  const originalState=await state(),originalGeometry=geometry(originalState);assert.deepEqual(originalGeometry,[['rr136-measured-shape',100,125,50,45]]);
  const dims=()=>doc.evaluate(n=>({css:[n.offsetWidth,n.offsetHeight],classes:n.className,style:n.getAttribute('style')}));
  const change=async(action,value)=>{
   await card.click({button:'right'});const menu=page.locator('.v223-page-context:visible');await menu.waitFor();
   const opt=menu.locator('[data-v235-page-action="'+action+'"][data-v244-value="'+value+'"]');const before=await state();
   if(await opt.getAttribute('aria-checked')==='true'){await page.keyboard.press('Escape');await doc.click({position:{x:4,y:4}});return null;}
   const pp=page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
   await opt.click();const response=await pp;assert.equal(response.status(),200);assert.equal((await state()).rev,before.rev+1);return response.status();
  };
  let printSignals=0;
  await page.exposeFunction('rr136NativePrintBridge',()=>{printSignals++;});
  await page.addInitScript(()=>{window.print=()=>{window.rr136NativePrintBridge();};});
  await page.evaluate(()=>{window.print=()=>{window.rr136NativePrintBridge();};});
  const pdf=async label=>{
   const n=printSignals,send=page.getByRole('button',{name:/چاپ\s*\/\s*PDF/}).filter({visible:true});
   if(!await send.count()){
    const btn=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
    if(!await btn.isVisible())await page.locator('.v284-main > summary').first().click();
    await btn.click();
    await page.getByRole('button',{name:/چاپ.*PDF/}).filter({visible:true}).first().waitFor();
    const shown=page.getByRole('dialog').filter({visible:true}).last();
    const rendered=shown.locator('article.v13-document[data-v13-page-id]');
    await rendered.first().waitFor();
    assert.equal(await rendered.count(),3);
    const mark=rendered.first().locator('[data-v13-object-id="rr136-measured-shape"]');
    await mark.waitFor();assert.equal(await mark.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(40, 90, 125)');
    await page.screenshot({path:path.join(out,label+'-print-preview.png'),animations:'disabled'});
   }
   const target=send.first();
   r.printDiagnostics ||= [];
   const diag={label};r.printDiagnostics.push(diag);
   await target.evaluate(el=>{
    const root=el.getRootNode(), body=root.querySelector('[data-pb-runtime-host]');
    const events=[];
    body.addEventListener('click',e=>events.push({tag:e.target.tagName,text:e.target.textContent.slice(0,80),native:!!e.target.closest('[data-v222-print-from-preview]'),trusted:e.isTrusted}),true);
    const messages=[];
    new MutationObserver(()=>{for(const n of root.querySelectorAll('.ant-message-notice-content'))if(!messages.includes(n.textContent))messages.push(n.textContent);}).observe(body,{subtree:true,childList:true});
    window.rr136diag={events,messages};
   });

   try{await target.click({timeout:1600});}
   catch(e){
    r.pointerInterception ||= [];r.pointerInterception.push({label,error:String(e)});
    await page.screenshot({path:path.join(out,label+'-print-pointer.png')});
    await target.focus();await target.press('Enter');
   }
   for(let i=0;i<60&&printSignals===n;i++){
    const warning=page.getByText(/هشدار پیش‌بررسی چاپ شناسایی شد/).filter({visible:true}).first();
    if(await warning.count()){
     await page.screenshot({path:path.join(out,label+'-preflight-dialog.png')});
     const prompt=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});
     if(await prompt.count())await prompt.getByRole('button',{name:'تأیید',exact:true}).click();
     else break;
    }
    await wait(100);
   }
   Object.assign(diag,await page.evaluate(()=>window.rr136diag),{errors:[...errors]});
   assert.equal(printSignals,n+1,'native print bridge must be reached after the app preflight');
   await page.locator('body.v37-print-active .pb-standalone-print#v37-print-snapshot').waitFor({state:'attached'});
   const receipt=await page.locator('.pb-standalone-print#v37-print-snapshot .v13-document').evaluateAll(ns=>ns.map(x=>({width:getComputedStyle(x).width,height:getComputedStyle(x).height,classes:x.className})));
   await page.pdf({path:path.join(out,label+'.pdf'),preferCSSPageSize:true,printBackground:true});
   await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));return receipt;
  };
  await change('paper','A4');
  if(custom)await change('orientation','landscape');
  for(const [orientation,label,w,h] of (custom?[['portrait','A4-portrait',713,1008],['landscape','A4-landscape',1008,713]]:[['portrait','A4-portrait',595,842],['landscape','A4-landscape',842,595]])){
   const http=await change('orientation',orientation),s=await state(),before=await dims();
   await page.screenshot({path:path.join(out,label+'-editor.png')});
   await page.setViewportSize({width:1024,height:768});const after=await dims();await page.screenshot({path:path.join(out,label+'-viewport-1024.png')});
   assert.deepEqual(geometry(await state()),originalGeometry);assert.deepEqual(after.css,before.css);assert.deepEqual(before.css,[w,h]);await page.setViewportSize({width:1440,height:950});
   r.cases.push({label,http,revision:s.rev,geometry:originalGeometry,before,after});try{r.cases.at(-1).print=await pdf(label);}catch(e){r.cases.at(-1).printError=String(e);await page.screenshot({path:path.join(out,label+'-print-failure.png')});}
   if(await page.getByRole('button',{name:'بستن ×',exact:true}).count())await page.getByRole('button',{name:'بستن ×',exact:true}).first().click();
   await doc.waitFor();r.cases.at(-1).closeAccessible=true;
  }
  r.customSceneFixture=custom?{width:713,height:1008}:null;
  r.customPhysical='NOT_RUN: editor only exposes enumerated A3/A4/A5; coordinateSpace affects scene not physical stock.';
  await ctx.close();page=null;await stop();
 }r.status=r.cases.every(c=>c.print)?'PASS_STANDARD_ONLY':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'format-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
