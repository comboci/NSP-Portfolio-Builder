'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-154',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr154-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   {id:'rr154-text',type:'text',name:'RR147 Text',text:'Trusted gesture text',x:76,y:115,w:115,h:66,fontSize:17,color:'#11306b'},
   {id:'rr154-shape',type:'shape',shape:'rectangle',name:'RR147 Rectangle',x:260,y:118,w:96,h:80,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr154-image',type:'image',name:'RR147 Image',x:408,y:115,w:110,h:72,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
  ];
  defs.push(
   {id:'rr154-region',type:'block',name:'Clipboard Region',x:65,y:340,w:190,h:125},
   {id:'rr154-child',type:'text',name:'Clipboard Child',x:95,y:365,w:90,h:35,text:'مرجع آزمایش',blockId:'rr154-region',color:'#233055'}
  );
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

  const waitItems=async predicate=>{for(let i=0;i<45;i++){const a=await items(pid);if(predicate(a))return a;await wait(100);}throw Error('Expected object collection was not saved');};
  const hist=async (redo,anchor,condition)=>{
   const b=page.getByRole('button',{name:redo?/Redo.*Ctrl/:/واگرد.*Ctrl/}).filter({visible:true}).first();await b.scrollIntoViewIfNeeded();
   await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-140));
   const h=await b.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(h.hit,JSON.stringify(h));
   await page.mouse.click(h.x,h.y);return waitItems(condition);
  };
  const exact=(actual,expected)=>assert.deepEqual([...actual].sort((a,b)=>a.id.localeCompare(b.id)),[...expected].sort((a,b)=>a.id.localeCompare(b.id)));

  const [a,b]=defs,target=[a.id,b.id].sort();
  const selected=()=>doc.locator('[data-v13-object-id].v13-is-selected').evaluateAll(ns=>ns.map(n=>n.dataset.v13ObjectId).sort());
  const alive=await items(pid), anchor=live(a.id);
  await select(a);const bnode=live(b.id);await bnode.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const at=await visualHit(bnode);
  assert.equal(at.hit,b.id);await page.keyboard.down('Shift');await page.mouse.click(at.x,at.y);await page.keyboard.up('Shift');
  assert.deepEqual(await selected(),target);await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('shift-click-selected-expected-two');
  const surface=doc.locator('[data-v13-surface]');const align=()=>anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  async function draw(points,label,expect,crossing){
    await align();
    const pair=await surface.evaluate((n,qs)=>{const b=n.getBoundingClientRect(),sx=b.width/n.offsetWidth,sy=b.height/n.offsetHeight;
     return qs.map(([x,y])=>{const xx=b.x+x*sx,yy=b.y+y*sy;return {x:xx,y:yy,hit:n.getRootNode().elementFromPoint(xx,yy)?.closest('[data-v13-surface]')===n,sx,sy};});},points);
    assert(pair[0].hit&&pair[1].hit,JSON.stringify(pair));
    await page.mouse.move(pair[0].x,pair[0].y);await page.mouse.down();await page.mouse.move(pair[1].x,pair[1].y,{steps:10});
    const box=surface.locator('.v13-marquee:visible');await box.waitFor();assert.equal(await box.getAttribute('data-crossing'),String(crossing));await shot(label+'-during');
    await page.mouse.up();assert.deepEqual(await selected(),expect);await align();await shot(label+'-result');
    return pair[0].sx;
  }
  const z100=await draw([[55,100],[315,223]],'marquee-ltr-100',[a.id],false);assert(near(z100,1,.015));await draw([[315,223],[55,100]],'marquee-rtl-100',target,true);
  const zoomIn=page.getByRole('button',{name:'بزرگ‌نمایی',exact:true}).filter({visible:true}).first();
  await zoomIn.click();await align();const zoomed=await draw([[55,100],[315,223]],'marquee-ltr-zoomed',[a.id],false);assert(zoomed>1.1&&zoomed<1.6);
  await draw([[315,223],[55,100]],'marquee-rtl-zoomed',target,true);
  const groupBox=doc.locator('[data-ge03-group-box]');const gotBounds=await groupBox.evaluate(n=>[n.style.left,n.style.top,n.style.width,n.style.height].map(parseFloat));assert.deepEqual(gotBounds,[76,115,280,83]);
  const move=await visualHit(live(b.id));assert.equal(move.hit,b.id);
  const [m]=await Promise.all([put(),(async()=>{await page.mouse.move(move.x,move.y);await page.mouse.down();await page.keyboard.down('Alt');await page.mouse.move(move.x+21*move.sx,move.y+16*move.sy,{steps:8});await page.mouse.up();await page.keyboard.up('Alt');})()]);assert.equal(m.status(),200);
  const shifted=await items(pid);
  for(const o of shifted){const old=alive.find(z=>z.id===o.id);if(!target.includes(o.id))assert.deepEqual(o,old);else{assert(near(o.x,old.x+21)&&near(o.y,old.y+16));assert.deepEqual([o.w,o.h],[old.w,old.h]);}}
  assert.deepEqual(await selected(),target);await align();await shot('marquee-two-moved-at-zoom');
  const blank=await surface.evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+15,y=r.y+28;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-surface]')===n};});assert(blank.hit);await page.mouse.click(blank.x,blank.y);assert.deepEqual(await selected(),[]);await align();await shot('marquee-cleared-blank');
  await draw([[340,260],[55,100]],'marquee-before-page-switch',target,true);
  const [np]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(np.status(),200);
  const id2=await doc.getAttribute('data-v13-page-id');assert.notEqual(id2,pid);assert.deepEqual(await selected(),[]);assert.deepEqual((await items(id2))||[],[]);assert.deepEqual(await items(pid),shifted);await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('new-page-no-cross-selection');
  r.selection={shiftClick:target,directional100:true,directionalZoomed:true,scales:[z100,zoomed],bounds:gotBounds,selectedMove:[21,16],untouchedIds:alive.filter(o=>!target.includes(o.id)).map(o=>o.id),newPageHasNoSelection:true,sourcePagePersisted:true};
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'marquee-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
