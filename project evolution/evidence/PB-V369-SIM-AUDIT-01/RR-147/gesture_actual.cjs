'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-147',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr147-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   {id:'rr147-text',type:'text',name:'RR147 Text',text:'Trusted gesture text',x:76,y:115,w:115,h:66,fontSize:17,color:'#11306b'},
   {id:'rr147-shape',type:'shape',shape:'rectangle',name:'RR147 Rectangle',x:260,y:118,w:96,h:80,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr147-image',type:'image',name:'RR147 Image',x:408,y:115,w:110,h:72,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
  ];
  token.visualObjects=defs.map(o=>({visible:true,locked:false,rotation:0,layerId:'default',layerOwnerId:pid,layerOrigin:'page',...o}));
  state.pages=state.pages.map(p=>p.id===pid?token:p);
  const seedReply=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:model.revision,payload:JSON.stringify(state)})});
  assert.equal(seedReply.status,200,await seedReply.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const current=async id=>{const ws=await json('/api/v1/workspace');return JSON.parse(ws.payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(o=>o.id===id);};
  const live=id=>doc.locator('[data-v13-object-id="'+id+'"]:visible').first();
  function near(x,y,len=.9){return Math.abs(x-y)<=len;}
  const geos=o=>[o.x,o.y,o.w,o.h];
  const gestures=[];r.gestures=gestures;
  const visualHit=async l=>l.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,root=n.getRootNode(),t=root.elementFromPoint(x,y);const surf=n.closest('[data-v13-surface]');const b=surf.getBoundingClientRect();return {x,y,hit:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId,handle:t?.closest('[data-v13-resize]')?.dataset.v13Resize,sx:b.width/surf.offsetWidth,sy:b.height/surf.offsetHeight};});
  async function gesture(o,handle,dx,dy,label,alt=true){
   const locator=live(o.id);await locator.waitFor();await locator.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   if(handle){
    const h=locator.locator('[data-v13-resize="'+handle+'"]');
    if(!await h.count()){const t=await visualHit(locator);assert.equal(t.hit,o.id);await page.mouse.click(t.x,t.y);}
    await h.waitFor();await locator.evaluate(n=>n.scrollIntoView({block:"center",inline:"nearest"}));const hit=await visualHit(h);assert.equal(hit.handle,handle,JSON.stringify(hit));
   }
   const t=await visualHit(handle?locator.locator('[data-v13-resize="'+handle+'"]'):locator);assert.equal(t.hit,o.id);
   const before=await current(o.id),changes=put();
   await page.mouse.move(t.x,t.y);await page.mouse.down();if(alt)await page.keyboard.down('Alt');
   await page.mouse.move(t.x+dx*t.sx,t.y+dy*t.sy,{steps:8});
   if(!alt){r.gridPreview=await doc.locator('[data-ge04-overlay]').evaluate(svg=>[...svg.querySelectorAll('line.grid')].map(n=>['x1','y1','x2','y2'].map(k=>Number(n.getAttribute(k)))));await shot('grid-snap-during-pointer');}
   await page.mouse.up();if(alt)await page.keyboard.up('Alt');
   const response=await changes;assert.equal(response.status(),200);
   const after=await current(o.id);assert(geos(after).every(Number.isFinite));
   gestures.push({label,handle,before:geos(before),after:geos(after),scale:[t.sx,t.sy]});
   await locator.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot(label);
   return {before,after};
  }
  for(const o of defs){
   const g=await gesture(o,null,22,14,'move-'+o.type);assert(near(g.after.x,g.before.x+22)&&near(g.after.y,g.before.y+14),JSON.stringify(g));
   assert.deepEqual([g.after.w,g.after.h],[g.before.w,g.before.h]);
  }
  const shape=defs[1];
  for(const h of ['nw','n','ne','e','se','s','sw','w']){
   const dx=h.includes('w')?-6:h.includes('e')?6:0,dy=h.includes('n')?-5:h.includes('s')?5:0;
   const g=await gesture(shape,h,dx,dy,'resize-'+h);
   const exp=[g.before.x+(dx<0?dx:0),g.before.y+(dy<0?dy:0),g.before.w+Math.abs(dx),g.before.h+Math.abs(dy)];
   assert(geos(g.after).every((x,i)=>near(x,exp[i])),JSON.stringify({h,after:geos(g.after),exp}));
  }
  const limit=await gesture(shape,'e',-155,0,'resize-minimum');assert.equal(limit.after.w,1);assert.equal(limit.after.h,limit.before.h);
  const keyboardUndo=async o=>{const b=page.getByRole('button',{name:/واگرد.*Ctrl/}).filter({visible:true}).first();await b.scrollIntoViewIfNeeded();
   const loc=live(o.id);await loc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   const at=await b.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(at.hit,JSON.stringify(at));
   const [response]=await Promise.all([put(),page.mouse.click(at.x,at.y)]);assert.equal(response.status(),200);return current(o.id);};
  assert.deepEqual(geos(await keyboardUndo(shape)),geos(limit.before));await shot('resize-minimum-undo-single');
  const beforeGrid=await current(shape.id),snap=await gesture(shape,null,13,98,'move-grid-snap',false);
  const dmm=await doc.locator('[data-v13-surface]').evaluate(n=>({width:n.offsetWidth,height:n.offsetHeight}));
  const stepX=dmm.width*5/210,stepY=dmm.height*5/297;
  r.snap={before:geos(beforeGrid),after:geos(snap.after),increments:[stepX,stepY],distanceToGrid:[Math.abs(snap.after.x-Math.round(snap.after.x/stepX)*stepX),Math.abs(snap.after.y-Math.round(snap.after.y/stepY)*stepY)]};
  const gridX=r.gridPreview?.find(q=>q[0]===q[2])?.[0],gridY=r.gridPreview?.find(q=>q[1]===q[3])?.[1];r.snap.alignedEdges={gridX:gridX??null, gridY:gridY??null};
  const gridDist=(v,start,length)=>Math.min(...[start,start+length/2,start+length].map(x=>Math.abs(v-x)));
  assert(Number.isFinite(gridX)||Number.isFinite(gridY),JSON.stringify(r.snap));if(Number.isFinite(gridX))assert(gridDist(gridX,snap.after.x,snap.after.w)<=1.1);if(Number.isFinite(gridY))assert(gridDist(gridY,snap.after.y,snap.after.h)<=1.1);
  assert.deepEqual(geos(await keyboardUndo(shape)),geos(beforeGrid));await shot('move-snap-undo-single');
  await page.reload({waitUntil:'domcontentloaded'});await live(shape.id).waitFor();assert.deepEqual(geos(await current(shape.id)),geos(beforeGrid));
  await live(shape.id).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('gesture-reloaded');
  r.gestures=gestures;
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'gesture-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
