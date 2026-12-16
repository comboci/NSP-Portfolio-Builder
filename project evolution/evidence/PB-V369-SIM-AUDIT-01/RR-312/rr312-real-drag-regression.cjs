'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-312/V405-page-reorder-regression');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr312-page-reorder-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,2);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  const add=page.getByRole('button',{name:'افزودن صفحه',exact:true});
  const response=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/workspace');
  const [created]=await Promise.all([response(),add.click()]);assert.equal(created.status(),200);
  const ordered=async()=>{const ws=await json('/api/v1/workspace');const model=JSON.parse(ws.payload);assert.equal(model.activeWorkspaceId,id);assert.equal(model.activePortfolioId,pfId);const p=model.portfolios.find(x=>x.id===pfId);return {revision:ws.revision,ids:p.pages.map(q=>q.id),pages:p.pages,number:p.pageNumberDefinition};};
  const start=await ordered();assert.equal(start.ids.length,3);assert.equal(new Set(start.ids).size,3);
  const controls=page.getByRole('button',{name:'Configure Page Number',exact:true});await controls.click();
  const noDialog=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();await noDialog.waitFor();
  const toggle=noDialog.getByRole('checkbox',{name:'Show on First Page',exact:true});if(!await toggle.isChecked())await toggle.click();
  const [committed]=await Promise.all([response(),noDialog.getByRole('button',{name:'Save',exact:true}).click()]);assert.equal(committed.status(),200);await noDialog.waitFor({state:'hidden'});
  const baseline=await ordered();assert(baseline.number.showOnFirstPage);
  const up=page.getByRole('button',{name:'جابه‌جایی صفحه به بالا',exact:true}),down=page.getByRole('button',{name:'جابه‌جایی صفحه به پایین',exact:true});
  assert.equal(await up.count(),3);assert.equal(await down.count(),3);assert(await up.first().isDisabled());assert(await down.last().isDisabled());
  const changes=[];
  async function move(control,wanted,name){
   const before=await ordered();const [result]=await Promise.all([response(),control.click()]);assert.equal(result.status(),200);
   const after=await ordered();assert.deepEqual(after.ids,wanted);assert.equal(after.revision,before.revision+1);
   assert.deepEqual(after.number,baseline.number);
   assert.equal(new Set(after.ids).size,3);
   changes.push({name,before:before.ids,after:after.ids,http:result.status(),revision:after.revision});await page.screenshot({path:path.join(out,'reorder-'+name+'.png')});
  }
  const [a,b,c]=baseline.ids;await move(up.nth(2),[a,c,b],'up');await move(down.nth(1),[a,b,c],'down');
  const thumbnails=page.locator('.pb-content [draggable=true]:visible');const byTitle=title=>thumbnails.filter({hasText:new RegExp('\\. '+title+'$')}).first();
  const card=label=>page.locator('.pb-content').getByText(label,{exact:false}).filter({visible:true}).first();
  const from=thumbnails.filter({hasText:'صفحه 3'}).first(), to=thumbnails.filter({hasText:'صفحه 1'}).first();
  r.visibleDraggable=await thumbnails.count();
  if(await from.count()&&await to.count()){
   const box=await from.boundingBox();assert(box);await page.mouse.move(box.x+box.width/2,box.y+Math.min(15,box.height/2));await page.mouse.down();await page.mouse.move(box.x+box.width/2+8,box.y+10,{steps:4});await page.keyboard.press('Escape');await page.mouse.up();
   assert.deepEqual((await ordered()).ids,[a,b,c]);r.cancelDragUnchanged=true;
   await page.screenshot({path:path.join(out,'reorder-cancelled-drag.png')});
   await page.evaluate(()=>{const root=document.querySelector('#portfolio-root').shadowRoot;globalThis.rr133Drag=[];for(const type of ['dragstart','dragover','drop','dragend'])root.addEventListener(type,e=>{const t=e.target,raw=t.closest?.('[data-v85-page]');const a={type,trusted:e.isTrusted,target:t.tagName,ownId:raw?.dataset.v85Page,draggable:t.draggable};queueMicrotask(()=>{a.prevented=e.defaultPrevented;globalThis.rr133Drag.push(a);});},true);});

   const ordinaryCardHit=async card=>{
    await card.scrollIntoViewIfNeeded();
    return await card.evaluate(el=>{
     const r=el.getBoundingClientRect(),root=el.getRootNode();
     for(const fx of [.75,.64,.9,.5])for(const y of [14,25,38]){
      const x=Math.round(r.width*fx),hit=root.elementFromPoint(r.x+x,r.y+y);
      if(hit&&el.contains(hit)&&!hit.closest('button,input,select,textarea,a,[data-pb-visible-control]'))
       return {x,y,tag:hit.tagName};
     }return null;
    });
   };
   const sourceHit=await ordinaryCardHit(from),targetHit=await ordinaryCardHit(to);assert(sourceHit&&targetHit);
   r.actualCardHits={sourceHit,targetHit};
   await from.dragTo(to,{sourcePosition:{x:sourceHit.x,y:sourceHit.y},targetPosition:{x:targetHit.x,y:targetHit.y}});

   r.dragEvents=await page.evaluate(()=>globalThis.rr133Drag);

   let result=await ordered();for(let attempt=0;attempt<25&&result.ids.join()!==[c,a,b].join();attempt++){await wait(100);result=await ordered();}
   r.drag={supported:result.ids.join()===[c,a,b].join(),actual:result.ids,revision:result.revision};await page.screenshot({path:path.join(out,'reorder-drag.png')});
  }else r.drag={supported:false,reason:'No visible draggable page handle found'};
  const last=await ordered();const nativePage=editor.locator('[data-v13-canvas-host] [data-v13-page-id]').first();
  const selected=await nativePage.getAttribute('data-v13-page-id');const ordinal=last.ids.indexOf(selected)+1;assert(ordinal>0);
  const numeral=nativePage.getByText(String(ordinal),{exact:true}).first();
  r.displayNumber={expected:ordinal,shown:await numeral.isVisible(),selected};assert(r.displayNumber.shown);
  const db2=new DatabaseSync(file,{readOnly:true});const ids=db2.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(id,pfId).map(x=>x.Id);assert.deepEqual(ids,last.ids);db2.close();
  await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();assert.deepEqual((await ordered()).ids,last.ids);
  await page.screenshot({path:path.join(out,'reorder-reload.png')});r.changes=changes;
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status=r.drag.supported&&r.cancelDragUnchanged?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
