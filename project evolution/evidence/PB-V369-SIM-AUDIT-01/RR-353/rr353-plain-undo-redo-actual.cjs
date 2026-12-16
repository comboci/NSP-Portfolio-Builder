'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--baseline-recovery';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-353',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[4];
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr353-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const prior=JSON.parse(fs.readFileSync(path.join(lab,'output/RR-165/results.json'),'utf8'));assert.equal(prior.status,'PASS');
  function fixtureBytes(a){const name=a.sha256+'.png',from=path.join(path.dirname(path.dirname(seed)),'assets',a.sha256.slice(0,2),name),to=path.join(data,'assets',a.sha256.slice(0,2),name);fs.mkdirSync(path.dirname(to),{recursive:true});const x=fs.readFileSync(from);assert.equal(require('node:crypto').createHash('sha256').update(x).digest('hex'),a.sha256);fs.writeFileSync(to,x);}
  const sourceAssets=path.join(path.dirname(path.dirname(seed)),'assets'),allFiles=fs.readdirSync(sourceAssets,{recursive:true}).filter(n=>/^[a-f0-9]{2}\/[a-f0-9]{64}\.png$/.test(n));
  assert.equal(allFiles.length,0);for(const f of allFiles)fixtureBytes({sha256:path.basename(f,'.png')});r.fixtureAssetCount=allFiles.length;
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
    window.__rr167Remove=[];const actual=Node.prototype.removeChild;
    const name=n=>n?{name:n.nodeName,cls:typeof n.className==='string'?n.className:null,label:n.getAttribute?.('aria-label')||null,attr:n.getAttributeNames?.().slice(0,15)||[],parent:n.parentNode?.nodeName||null}:null;
    Node.prototype.removeChild=function(child){
      if(child&&child.parentNode!==this)window.__rr167Remove.push({parent:name(this),child:name(child),real:name(child.parentNode),outerParent:name(this.parentNode),stack:new Error('Actual invalid React/DOM removeChild ownership').stack});
      return actual.call(this,child);
    };
  });
  page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];r.diagnostic=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.text().startsWith('[RR353]'))r.diagnostic.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert(original.pages.length>=3);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  const live=async()=>{const x=await json('/api/v1/workspace');return {w:x,m:JSON.parse(x.payload)};};
  const shot=name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  async function until(fn,label){for(let i=0;i<150;i++){const res=await fn();if(res)return res;await wait(70);}throw Error(label);}
  const newPuts=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [addedPage]=await Promise.all([newPuts(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(addedPage.status(),200);
  const activeDoc=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await activeDoc.waitFor();
  const activeId=await activeDoc.getAttribute('data-v13-page-id');await activeDoc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await shot('08a-added-isolated-test-page');
  const beforeUndo=await live();const root=page.locator('.pb-content');
  const shape=async()=> (await root.evaluateHandle(n=>[...n.querySelectorAll('[data-pb-visible-control]')].find(el=>el.getClientRects().length&&!el.disabled&&el.__portfolioOriginal?.dataset.v13Type==='shape'))).asElement();
  const tools=root.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();if(!await shape())await tools.click();
  const tool=await until(shape,'real toolbox transient shape');
  const [added]=await Promise.all([newPuts(),tool.click()]);assert.equal(added.status(),200);
  const edited=await live(), pEdited=edited.m.portfolios.find(p=>p.id===pfId), prev=beforeUndo.m.portfolios.find(p=>p.id===pfId);
  const newShape=pEdited.pages.find(p=>p.id===activeId).visualObjects.find(o=>o.type==='shape');assert(newShape);
  assert.equal(pEdited.pages.flatMap(p=>p.visualObjects).length,prev.pages.flatMap(p=>p.visualObjects).length+1);
  await activeDoc.locator('[data-v13-object-id="'+newShape.id+'"]:visible').first().waitFor();await shot('08b-shape-before-page-undo');
  const undo=async()=> (await root.evaluateHandle(n=>[...n.querySelectorAll('[data-pb-visible-control]')].find(el=>el.getClientRects().length&&!el.disabled&&el.__portfolioOriginal?.dataset.v13Action==='undo'))).asElement();
  const flags=async()=>({saveStatus:(await page.getByText(/SQLite:|ذخیره‌شده|در حال ذخیره/).filter({visible:true}).allTextContents()).map(x=>x.trim()).slice(0,15),alerts:await page.locator('.ant-message,.ant-notification,[role="alert"]').filter({visible:true}).allTextContents()});
  r.entryFlags=await flags();
  if(process.argv[7]==='--wait-save-settle')await page.getByText('ذخیره‌شده',{exact:true}).filter({visible:true}).first().waitFor({timeout:6500});
  const btn=await until(undo,'exact active Undo toolbar button');
  r.undoButton=await btn.evaluate(x=>({title:x.title,disabled:x.disabled,actualNativeCommand:x.__portfolioOriginal?.dataset.v13Action}));
  const modeUsed=process.argv[5]||'toolbar';
  if(modeUsed==='keyboard')await activeDoc.locator('[data-v13-object-id="'+newShape.id+'"]:visible').first().click();
  r.before={revision:edited.w.revision,shapeId:newShape.id,activePage:activeId,modeUsed,clean:process.argv[6]==='--clean'};
  r.realNativeAlerts=[];page.on('dialog',async d=>{r.realNativeAlerts.push(d.message());await d.dismiss();});
  const done=page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'),{timeout:3200}).catch(()=>null);
  if(modeUsed==='keyboard')await page.keyboard.press('Control+z');else await btn.click({noWaitAfter:true});
  const reply=await done;r.exitFlags=await flags();const postUndo=await live();const resultPortfolio=postUndo.m.portfolios.find(p=>p.id===pfId);
  const shapeInModel=resultPortfolio.pages.find(p=>p.id===activeId).visualObjects.some(o=>o.id===newShape.id);
  const shapeVisible=await activeDoc.locator('[data-v13-object-id="'+newShape.id+'"]:visible').count()>0;
  r.after={status:reply?.status()||null,route:reply?new URL(reply.url()).pathname:null,revision:postUndo.w.revision,shapeInModel,shapeVisible,errors,visibleDialogs:await page.getByRole('dialog').filter({visible:true}).allTextContents()};
  await shot('08-actual-after-undo');
  const pass=reply?.status()===200&&postUndo.w.revision===edited.w.revision+1&&!shapeInModel&&!shapeVisible;
  if(pass){
   assert.deepEqual(resultPortfolio.pages,prev.pages);
   assert.deepEqual(resultPortfolio.nspDataControls,prev.nspDataControls);
   const disk=new DatabaseSync(file,{readOnly:true});
   try{const delta=disk.prepare('SELECT PageRevision,PagePayload FROM PB_Page WHERE Id=? AND PortfolioId=?').get(activeId,pfId);assert.equal(delta.PageRevision,postUndo.w.revision);assert(!JSON.parse(delta.PagePayload).visualObjects.some(o=>o.id===newShape.id));assert.equal(disk.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(disk.prepare('PRAGMA foreign_key_check').all(),[]);r.sqlite={revision:delta.PageRevision,shapeAbsent:true,integrity:'ok'};}finally{disk.close();}
  }
  await shot('09-actual-page-after-undo');
  assert(pass,'independent ordinary page Undo must succeed');
  const paper=await activeDoc.evaluate(n=>{const scroll=n.closest('.v13-canvas-scroll'),box=scroll.getBoundingClientRect(),p=n.closest('.v287-page-paper');scroll.scrollTop=0;const b=p.getBoundingClientRect();return {outside:b.top>=box.bottom||b.bottom<=box.top,id:n.dataset.v13PageId};});assert(paper.outside);assert.equal(paper.id,activeId);
  const redo=await until(async()=> (await root.evaluateHandle(n=>[...n.querySelectorAll('[data-pb-visible-control]')].find(el=>el.getClientRects().length&&!el.disabled&&el.__portfolioOriginal?.dataset.v13Action==='redo'))).asElement(),'exact active Redo button');
  const awaited=page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/pages');
  await redo.click();const response=await awaited;assert.equal(response.status(),200);
  const again=await live();assert.equal(again.w.revision,postUndo.w.revision+1);
  const controls=again.m.portfolios.find(p=>p.id===pfId);assert.deepEqual(controls.pages,pEdited.pages);assert.deepEqual(controls.nspDataControls,pEdited.nspDataControls);
  assert(await activeDoc.locator('[data-v13-object-id="'+newShape.id+'"]:visible').count()>0);
  const readback=new DatabaseSync(file,{readOnly:true});try{const delta=readback.prepare('SELECT PageRevision,PagePayload FROM PB_Page WHERE Id=? AND PortfolioId=?').get(activeId,pfId);assert.equal(delta.PageRevision,again.w.revision);assert(JSON.parse(delta.PagePayload).visualObjects.some(o=>o.id===newShape.id));}finally{readback.close();}
  await shot('10-actual-redo-visible-and-persisted');
  r.redo={httpStatus:response.status(),revision:again.w.revision,page:activeId,exactGeometryAndControlState:true,physicalOffscreenBefore:true};r.status='PASS';
  await ctx.close();page=null;await stop();
 }

}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)r.finalDom=await page.evaluate(()=>window.__rr167Remove).catch(()=>null);if(page)await page.screenshot({path:path.join(out,'hotel-grid-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
