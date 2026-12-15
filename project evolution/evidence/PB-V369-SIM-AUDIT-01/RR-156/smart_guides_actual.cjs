'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-156',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr156-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   {id:'rr156-text',type:'text',name:'RR147 Text',text:'Trusted gesture text',x:76,y:115,w:115,h:66,fontSize:17,color:'#11306b'},
   {id:'rr156-shape',type:'shape',shape:'rectangle',name:'RR147 Rectangle',x:260,y:118,w:96,h:80,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr156-image',type:'image',name:'RR147 Image',x:408,y:115,w:110,h:72,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
  ];
  defs.push(
   {id:'rr156-region',type:'block',name:'Clipboard Region',x:65,y:340,w:190,h:125},
   {id:'rr156-child',type:'text',name:'Clipboard Child',x:95,y:365,w:90,h:35,text:'مرجع آزمایش',blockId:'rr156-region',color:'#233055'}
  );
  token.visualObjects=defs.map(o=>({visible:true,locked:false,rotation:0,fontSize:20,text:'',color:'#152638',background:'transparent',layerId:'default',layerOwnerId:pid,layerOrigin:'page',...o}));
  token.designGuides=[{id:'rr156-guide-x',axis:'x',mm:100}];token.guidesVisible=true;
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

  const shape=defs[1],obj=live(shape.id),surface=doc.locator('[data-v13-surface]');
  const projectPage=async()=>{const ws=await json('/api/v1/workspace');return {revision:ws.revision,p:JSON.parse(ws.payload).portfolios.find(x=>x.id===pfId).pages.find(x=>x.id===pid)};};
  const currentShape=async()=>((await projectPage()).p.visualObjects.find(x=>x.id===shape.id));
  const align=()=>obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const originalPage=await projectPage(),initialShape=await currentShape();r.cases=[];
  async function toggle(key,expected){
   await align();await page.evaluate(()=>window.scrollBy(0,-170));
   const ensure=async()=>{
    const guide=editor.locator('summary[aria-label="خط‌کش و راهنما"]').first();
    if(!await guide.evaluate(n=>n.parentElement.open))await guide.click();
    const detail=editor.locator('.v83-guide-panel > summary').filter({visible:true}).first();
    if(!await detail.evaluate(n=>n.parentElement.open))await detail.click();
   };
   async function find(){return editor.evaluateHandle((root,k)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>n.__portfolioOriginal?.dataset.ge04Pref===k&&n.getClientRects().length),key);}
   await ensure();let e=(await find()).asElement();assert(e,key);const before=await projectPage();
   const wrap=(await e.evaluateHandle(n=>n.closest('.ant-checkbox-wrapper')||n.parentElement)).asElement();assert(wrap);
   await wrap.click();await wait(150);await ensure();
   const n=(await find()).asElement();assert(n);assert.equal(await n.evaluate(x=>x.__portfolioOriginal.checked),expected,key);
   const after=await projectPage();assert.deepEqual(after,before);await shot('snap-pref-'+key+'-'+expected);
   await align();
  }
  await toggle('snapGrid',false);
  await toggle('showGrid',true);await surface.locator('.ge04-grid').waitFor();
  const guide=await surface.locator('.v83-guide[data-v83-guide="rr156-guide-x"]').evaluate(n=>parseFloat(n.style.left));assert(near(guide,100*595/210,.05));
  async function scale(){return surface.evaluate(n=>n.getBoundingClientRect().width/n.offsetWidth);}
  async function drive(desiredX,dy,label,wantX,expectGuide,rawAlt=false){
   await align();
   const x=await currentShape();
   const at=await visualHit(obj);assert.equal(at.hit,shape.id);assert(Number.isFinite(at.sx)&&Number.isFinite(at.sy));
   const move=put();
   await page.mouse.move(at.x,at.y);await page.mouse.down();if(rawAlt)await page.keyboard.down('Alt');
   await page.mouse.move(at.x+(desiredX-x.x)*at.sx,at.y+dy*at.sy,{steps:8});await wait(120);
   const lines=await surface.locator('[data-ge04-overlay]').evaluate(n=>[...n.querySelectorAll('line')].map(x=>({kind:x.getAttribute('class'),x1:Number(x.getAttribute('x1')),x2:Number(x.getAttribute('x2'))})));
   await shot(label+'-during');
   await page.mouse.up();if(rawAlt)await page.keyboard.up('Alt');const res=await move;assert.equal(res.status(),200);
   const then=await currentShape();assert(near(then.x,wantX,1.0),JSON.stringify({label,wantX,then,lines}));
   if(expectGuide)assert(lines.some(l=>l.x1===l.x2&&near(l.x1,guide,.3)),JSON.stringify({label,guide,lines}));
   else assert(!lines.some(l=>l.x1===l.x2&&near(l.x1,guide,.3)),JSON.stringify({label,guide,lines}));
   assert.deepEqual([then.w,then.h],[initialShape.w,initialShape.h]);await align();await shot(label+'-result');
   r.cases.push({label,scale:at.sx,targetX:desiredX,expectedX:wantX,storedX:then.x,lines});
   const restored=await hist(false,obj,list=>list.find(y=>y.id===shape.id)?.x===initialShape.x);assert.deepEqual(restored.find(y=>y.id===shape.id),initialShape);
  }
  assert(near(await scale(),1,.02));
  await drive(guide+6,100,'smart-guide-100',guide,true);
  const plus=page.getByRole('button',{name:'بزرگ‌نمایی',exact:true}).filter({visible:true}).first();await plus.click();await align();assert(near(await scale(),1.25,.02));
  await drive(guide+6,100,'smart-guide-125',guide,true);
  await plus.click();await align();assert(near(await scale(),1.5,.02));
  await drive(guide+7,100,'beyond-tolerance-150',guide+7,false);
  const minus=page.getByRole('button',{name:'کوچک‌نمایی',exact:true}).filter({visible:true}).first();await minus.click();await minus.click();await align();assert(near(await scale(),1,.02));
  await drive(80,155,'object-edge-smart-guide',76,false);
  await toggle('smart',false);
  await toggle('snapGrid',true);
  const gridStep=595*5/210,target=Math.round(320/gridStep)*gridStep,raw=target+2;
  const best=[0,initialShape.w/2,initialShape.w].map(off=>{const line=Math.round((raw+off)/gridStep)*gridStep;return {offset:off,line,delta:line-(raw+off)};}).sort((x,y)=>Math.abs(x.delta)-Math.abs(y.delta))[0];
  const withGrid=raw+best.delta;r.gridOracle=best;
  await drive(raw,130,'grid-snap-enabled',withGrid,false);
  assert(r.cases.at(-1).lines.some(l=>l.x1===l.x2&&l.kind.includes('grid')&&near(l.x1,best.line,.4)));
  await toggle('snapGrid',false);
  await drive(target+2,130,'grid-snap-disabled',target+2,false);
  await toggle('showGrid',false);assert.equal(await surface.locator('.ge04-grid').count(),0);
  const end=await projectPage();assert.deepEqual(end.p.designGuides,originalPage.p.designGuides);assert.deepEqual(end.p.visualObjects,originalPage.p.visualObjects);
  await page.reload({waitUntil:'domcontentloaded'});await obj.waitFor();assert.deepEqual((await projectPage()).p,end.p);await align();await shot('guide-state-reloaded');
  r.guide=guide;r.sessionTogglesNoPageWrite=true;r.geometryRestored=true;
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'smart-guide-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,utc:r.utc}));}})();
