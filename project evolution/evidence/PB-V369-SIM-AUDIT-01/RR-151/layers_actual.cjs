'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-151',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr151-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const put=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [created]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(created.status(),200);
  const doc=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await doc.waitFor();
  const pid=await doc.getAttribute('data-v13-page-id');assert(!original.pages.some(x=>x.id===pid));await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));

  const shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  const model=await json('/api/v1/workspace'),state=JSON.parse(model.payload),token=state.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);

  const defs=[
   {id:'rr151-blue',type:'shape',shape:'rectangle',name:'Layer Blue',x:210,y:160,w:130,h:110,background:'#1261b4',borderWidth:0},
   {id:'rr151-red',type:'shape',shape:'rectangle',name:'Layer Red',x:150,y:130,w:130,h:110,background:'#c9293f',borderWidth:0}
  ];
  token.visualObjects=defs.map(o=>({visible:true,locked:false,rotation:0,fontSize:20,text:'',color:'#152638',background:'transparent',layerId:'default',layerOwnerId:pid,layerOrigin:'page',...o}));
  state.pages=state.pages.map(p=>p.id===pid?token:p);
  const seedReply=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:model.revision,payload:JSON.stringify(state)})});
  assert.equal(seedReply.status,200,await seedReply.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const current=async id=>{const ws=await json('/api/v1/workspace');return JSON.parse(ws.payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(o=>o.id===id);};
  const live=id=>doc.locator('[data-v13-object-id="'+id+'"]:visible').first();
  function near(x,y,len=.9){return Math.abs(x-y)<=len;}
  const geos=o=>[o.x,o.y,o.w,o.h];

  const visualHit=async l=>l.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,root=n.getRootNode(),t=root.elementFromPoint(x,y);const surf=n.closest('[data-v13-surface]');const b=surf.getBoundingClientRect();return {x,y,hit:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId,handle:t?.closest('[data-v13-resize]')?.dataset.v13Resize,sx:b.width/surf.offsetWidth,sy:b.height/surf.offsetHeight};});
  const items=async pid=>{const ws=await json('/api/v1/workspace');return JSON.parse(ws.payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects;};
  const clickControl=async (action,anchor,group='ویرایش')=>{
    await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    await page.evaluate(()=>window.scrollBy(0,-160));
    const find=()=>editor.evaluateHandle((root,action)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>{
     if(n.__portfolioOriginal?.dataset.v13Action!==action)return false;
     const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
     return b.width>0&&b.height>0&&n.getRootNode().elementFromPoint(x,y)?.closest('button')===n;
    }),action);
    let button=(await find()).asElement();
    if(!button){const menu=editor.locator('summary').getByText(group,{exact:true}).filter({visible:true}).first();await menu.click();await wait(150);button=(await find()).asElement();}
    if(!button&&action==='duplicate'){
     const name=page.getByRole('button',{name:/تکثیر|تکرار عنصر/}).filter({visible:true}).first();
     if(await name.count()){await name.click();return;}
    }
    assert(button,'visible hit-tested control '+action);const coords=await button.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,disabled:n.disabled};});
    assert(!coords.disabled,JSON.stringify(coords));await page.mouse.click(coords.x,coords.y);
  };
  const select=async o=>{const loc=live(o.id);await loc.waitFor();await loc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const h=await visualHit(loc);assert.equal(h.hit,o.id);await page.mouse.click(h.x,h.y);await loc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));return loc;};

  const blue=defs[0],red=defs[1], redNode=live(red.id),blueNode=live(blue.id);
  const wsPage=async()=>JSON.parse((await json('/api/v1/workspace')).payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);
  const selectUnique=async o=>{const node=live(o.id);await node.waitFor();await node.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   const h=await node.evaluate((n,color)=>{const b=n.getBoundingClientRect(),x=b.x+(color==='red'?34:108),y=b.y+25;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};},o===red?'red':'blue');
   assert.equal(h.hit,o.id,JSON.stringify(h));await page.mouse.click(h.x,h.y);await node.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));return node;};
  const top=async expected=>{await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const data=await doc.locator('[data-v13-surface]').evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+233,y=b.y+193,hit=n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]');return {id:hit?.dataset.v13ObjectId,color:hit?getComputedStyle(hit).backgroundColor:null,point:[x,y]};});assert.equal(data.id,expected,JSON.stringify(data));r.scene.push(data);};
  r.scene=[];await top(red.id);await shot('layer-z-initial-red-top');
  await selectUnique(red);const [back]=await Promise.all([put(),clickControl('back',redNode,'ترتیب')]);assert.equal(back.status(),200);await top(blue.id);await shot('layer-z-back-blue-top');
  await selectUnique(red);const [front]=await Promise.all([put(),clickControl('front',redNode,'ترتیب')]);assert.equal(front.status(),200);await top(red.id);await shot('layer-z-front-red-top');
  const oldPage=await wsPage(),existing=new Set((oldPage.layers||[]).map(l=>l.id));
  const layerButton=page.getByRole('button',{name:'لایهٔ جدید',exact:true}).filter({visible:true}).first();
  if(!await layerButton.isVisible())await editor.getByText('لایه‌ها',{exact:true}).filter({visible:true}).first().click();
  const [layerReceipt]=await Promise.all([put(),layerButton.click()]);assert.equal(layerReceipt.status(),200);
  const layer=(await wsPage()).layers.find(l=>!existing.has(l.id));assert(layer&&layer.visible);
  await selectUnique(red);
  if(!await layerButton.isVisible())await editor.getByText('لایه‌ها',{exact:true}).filter({visible:true}).first().click();
  const pickLayer=async()=>editor.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>el.__portfolioOriginal?.hasAttribute('data-v20-layer-destination')&&el.getClientRects().length));
  const sel=(await pickLayer()).asElement();assert(sel);await sel.click();
  const opt=page.locator('.ant-select-item-option-content').getByText(layer.name,{exact:true}).filter({visible:true}).last();
  const [m]=await Promise.all([put(),opt.click()]);assert.equal(m.status(),200);
  const by=(x,id)=>x.visualObjects.find(z=>z.id===id);
  const placed=await wsPage();assert.equal(by(placed,red.id).layerId,layer.id);assert.equal(by(placed,blue.id).layerId,by(oldPage,blue.id).layerId);
  await top(red.id);await shot('layer-new-red-only');
  const getLayerCtl=(action)=>editor.evaluateHandle((root,[id,action])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>{const d=n.__portfolioOriginal?.dataset;return d?.v13Action===action&&d.v13Id?.includes(id)&&n.getClientRects().length;}),[layer.id,action]);
  const toggle=async()=>{if(!await layerButton.isVisible())await editor.getByText('لایه‌ها',{exact:true}).filter({visible:true}).first().click();const h=(await getLayerCtl('toggle-layer-visible')).asElement();assert(h);const [t]=await Promise.all([put(),h.click()]);assert.equal(t.status(),200);};
  await toggle();const hidden=await wsPage();assert.equal(hidden.layers.find(l=>l.id===layer.id).visible,false);assert.equal(by(hidden,red.id).visible,true);await top(blue.id);await shot('layer-hidden-only-red');
  async function pdf(name,id){
   await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   await page.evaluate(()=>window.scrollBy(0,-140));
   await page.evaluate(()=>{const root=document.querySelector('[data-pb-shadow-host]');void root;});
   const preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
   if(!await preview.isVisible())await page.locator('.pb-content summary[aria-label="منوی اصلی"]').first().click();
   await preview.click();const d=page.getByRole('dialog').filter({visible:true}).last();await d.waitFor();
   const piece=d.locator('[data-v13-object-id="'+id+'"]:visible');await piece.waitFor();await piece.scrollIntoViewIfNeeded();await shot(name+'-preview');
   await d.getByRole('button',{name:/چاپ.*PDF/}).first().click();
   for(let i=0;i<75&&!((await page.evaluate(()=>window.__rr151Prints||0))>0);i++){const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await ask.isVisible())await ask.getByRole('button',{name:'تأیید',exact:true}).click();await wait(100);}
   assert.equal(await page.evaluate(()=>window.__rr151Prints),1);
   await page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print').waitFor({state:'attached'});
   await page.pdf({path:path.join(out,name+'.pdf'),preferCSSPageSize:true,printBackground:true});
   await page.evaluate(()=>{window.dispatchEvent(new Event('afterprint'));window.__rr151Prints=0;});
   const close=d.getByRole('button',{name:/بستن|Close/}).filter({visible:true}).first();
   if(await close.isVisible())await close.click();else await page.keyboard.press('Escape');
  }
  await page.evaluate(()=>{window.__rr151Prints=0;window.print=()=>window.__rr151Prints++;});
  await pdf('hidden-layer',blue.id);
  await toggle();const unhidden=await wsPage();assert.equal(unhidden.layers.find(l=>l.id===layer.id).visible,true);await top(red.id);await shot('layer-shown-again');
  const layerSel=(await getLayerCtl('select-layer')).asElement();assert(layerSel);await layerSel.click();
  const properties=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first();
  const pane=editor.locator('.v20-layer-properties').filter({visible:true}).first();
  if(!await pane.isVisible())await properties.click();await pane.waitFor();
  r.layerProperties=await pane.evaluate(n=>({text:n.innerText,controls:[...n.querySelectorAll('[data-pb-visible-control]')].map(x=>x.getAttribute('aria-label')||x.title||x.textContent)}));await shot('layer-property-controls');
  r.layerLockOffered=/قفل لایه|lock layer/i.test(r.layerProperties.text+' '+r.layerProperties.controls.join(' '));
  await pdf('visible-layer',red.id);
  await page.reload({waitUntil:'domcontentloaded'});await redNode.waitFor();await top(red.id);
  const after=await wsPage();assert.equal(by(after,red.id).layerId,layer.id);assert.equal(after.layers.find(l=>l.id===layer.id).visible,true);assert.equal(by(after,blue.id).layerId,by(oldPage,blue.id).layerId);await shot('layer-reloaded');
  r.Layers={id:layer.id,hideAndShow:true,unrelatedLayerUnchanged:true};
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS_OFFERED_CONTROLS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'layer-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
