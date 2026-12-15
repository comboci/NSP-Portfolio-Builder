'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--baseline-probe';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-159',focus?'v384-baseline':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr159-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
    window.__rr159Wheel=[];window.__rr159Pan=[];
    const describe=e=>{const p=e.composedPath();return {trusted:e.isTrusted,inside:p.some(n=>n?.classList?.contains('v13-canvas-scroll')),outerTarget:e.target?.tagName,liveTag:p[0]?.tagName};};
    window.addEventListener('wheel',e=>window.__rr159Wheel.push({...describe(e),ctrl:e.ctrlKey,shift:e.shiftKey,delta:e.deltaY}),{capture:true,passive:true});
    window.addEventListener('pointerdown',e=>window.__rr159Pan.push({...describe(e),button:e.button}),{capture:true,passive:true});
  });
  page=await ctx.newPage();page.setDefaultTimeout(12000);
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

  const ids=[...original.pages.map(q=>q.id),pid];const shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
  const beforeFixture=await json('/api/v1/workspace'),m=JSON.parse(beforeFixture.payload),pf=m.portfolios.find(q=>q.id===pfId);
  const fixtureTitles=Object.fromEntries(pf.pages.map(p=>[p.id,p.title]));
  for(const [i,p] of pf.pages.entries()){
   p.visualObjects=[{id:'rr159-'+i,type:'shape',shape:'rectangle',name:'RR159 test marker '+i,x:105+i*11,y:155+i*7,w:140,h:85,visible:true,locked:false,rotation:0,fontSize:20,text:'',color:'#152638',background:['#b03240','#1261b4','#309263','#68429a'][i],borderWidth:0,layerId:'default',layerOwnerId:p.id,layerOrigin:'page'}];
  }
  const testPage=pf.pages.at(-1);for(let i=4;i<14;i++){const newid='rr159-page-'+i;pf.pages.push({...testPage,id:newid,title:'RR159 viewport fixture '+i,visualObjects:[]});ids.push(newid);fixtureTitles[newid]='RR159 viewport fixture '+i;}
  m.pages=pf.pages;
  const receipt=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:beforeFixture.revision,payload:JSON.stringify(m)})});assert.equal(receipt.status,200,await receipt.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const reference=await json('/api/v1/workspace');r.baselineRevision=reference.revision;r.cases=[];
  const writes=[];page.on('request',q=>{if(q.method()==='PUT'||q.method()==='PATCH'||q.method()==='POST'||q.method()==='DELETE')writes.push([q.method(),new URL(q.url()).pathname]);});
  const slot=i=>editor.locator('.v287-page-slot[data-v287-page="'+ids[i]+'"]');
  const row=i=>page.locator('.pb-content').getByText(String(i+1)+'. '+fixtureTitles[ids[i]],{exact:true}).filter({visible:true}).first();
  const sc=editor.locator('.v13-canvas-scroll:visible').first();
  const readScroll=()=>sc.evaluate(n=>({x:n.scrollLeft,y:n.scrollTop,w:n.clientWidth,h:n.clientHeight,sh:n.scrollHeight,sw:n.scrollWidth}));
  const state=async(label,i)=>{const active=await doc.getAttribute('data-v13-page-id');assert.equal(active,ids[i],label);const z=await doc.locator('[data-v13-surface]').first().evaluate(n=>n.getBoundingClientRect().width/n.offsetWidth);assert(z>0);const p={label,index:i,active,zoom:z,scroll:await readScroll(),viewport:page.viewportSize()};r.cases.push(p);return p;};
  const press=async (name)=>page.getByRole('button',{name,exact:true}).filter({visible:true}).first().click();
  const opts=async name=>{const b=page.getByRole('button',{name,exact:true}).filter({visible:true}).first();if(!await b.isVisible()){const m=page.getByRole('button',{name:'تنظیمات بزرگ‌نمایی',exact:true}).filter({visible:true}).first();await m.click();}await b.click();};
  const picked=async(i,label)=>{
   await slot(i).locator('[data-v13-editor], [data-v13-page-id="'+ids[i]+'"] [data-v13-surface]').last().waitFor();
   const target=doc.locator('[data-v13-surface] [data-v13-object-id="rr159-'+i+'"]:visible').first();
   await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   const data=await target.evaluate(n=>{const r=n.getBoundingClientRect(),s=n.closest('[data-v13-surface]'),b=s.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=n.getRootNode().elementFromPoint(x,y);return {x,y,hit:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId,coords:[(r.x-b.x)/(b.width/s.offsetWidth),(r.y-b.y)/(b.height/s.offsetHeight),r.width/(b.width/s.offsetWidth),r.height/(b.height/s.offsetHeight)]};});
   assert.equal(data.hit,'rr159-'+i,JSON.stringify(data));const g=[105+i*11,155+i*7,140,85];assert(data.coords.every((v,j)=>Math.abs(v-g[j])<1),JSON.stringify(data));
   await page.mouse.click(data.x,data.y);assert(await target.evaluate(n=>n.classList.contains('v13-is-selected')));await wait(450);
   await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await wait(120);
   const h=await target.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,el=n.getRootNode().elementFromPoint(x,y);return {x,y,actual:el?.closest('[data-v13-object-id]')?.dataset.v13ObjectId,inside:!!el?.closest('.v13-canvas-scroll')};});
   assert(h.inside&&h.actual==='rr159-'+i,JSON.stringify(h));await state(label,i);await shot(label);return {coords:data.coords,point:[h.x,h.y]};
  };
  await row(1).click();await doc.waitFor();await picked(1,'second-page-hit-test-at-100');
  await press('بزرگ‌نمایی');assert((await state('toolbar zoom',1)).zoom>1.1);
  const ui=await picked(1,'second-page-hit-at-toolbar-zoom');const [x,y]=ui.point;
  await page.evaluate(()=>{window.__rr159Wheel=[];});await page.mouse.move(x,y);await page.keyboard.down('Control');await page.mouse.wheel(0,-180);await page.waitForTimeout(120);await page.keyboard.up('Control');await wait(380);
  r.wheel=await page.evaluate(()=>window.__rr159Wheel);assert(r.wheel.some(e=>e.ctrl&&e.trusted&&e.inside),JSON.stringify(r.wheel));
  const wheelState=await state('Ctrl wheel zoom',1);if(!focus)assert(wheelState.zoom>1.3);await shot(focus?'actual-trusted-ctrl-wheel-remains-125-percent':'ctrl-wheel-increases-real-canvas-zoom');
  if(!focus){
    const p=await picked(1,'shift-wheel-start-over-actual-object');
    await page.evaluate(()=>{window.__rr159Wheel=[];});await page.mouse.move(...p.point);await page.keyboard.down('Shift');await page.mouse.wheel(0,-100);await page.waitForTimeout(120);await page.keyboard.up('Shift');await wait(260);
    r.shiftWheel=await page.evaluate(()=>window.__rr159Wheel);assert(r.shiftWheel.some(e=>e.shift&&e.trusted&&e.inside),JSON.stringify(r.shiftWheel));
    const newZ=await state('Shift wheel zoom',1);assert(newZ.zoom>wheelState.zoom+.07,JSON.stringify(newZ));await shot('advertised-shift-wheel-zooms-actual-canvas');
  }
  const ppos=await picked(1,'pointer-pan-start-hit-confirmed');const [px,py]=ppos.point;
  const p0=await readScroll();await page.evaluate(()=>{window.__rr159Pan=[];});await page.mouse.move(px,py);await page.mouse.down({button:'middle'});await page.mouse.move(px+25,py-135,{steps:12});await page.mouse.up({button:'middle'});await wait(300);
  const p1=await state('Middle pointer pan',1);r.middlePointer={before:p0,after:p1.scroll,event:await page.evaluate(()=>window.__rr159Pan)};if(!focus)assert(Math.abs(p1.scroll.y-p0.y)>70,JSON.stringify(r.middlePointer));await shot(focus?'actual-middle-drag-baseline':'middle-pointer-pans-without-editing');if(focus){r.baselineProbe=true;break;}
  const targetPaper=slot(2).locator('.v287-page-paper');await targetPaper.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  assert.equal(await slot(2).getAttribute('data-v287-active'),'false');await state('scroll not activation',1);await shot('scroll-to-third-preserves-active-second');
  await targetPaper.click({position:{x:30,y:30}});await doc.waitFor();await picked(2,'adjacent-third-paper-actual-activation-and-hit');
  const sideRow=row(2);await sideRow.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const listGeometry=()=>sideRow.evaluate(n=>{
    const q=n.getBoundingClientRect(),x=q.x+q.width*.5,y=q.y+q.height*.5,list=[];
    for(let s=n;s;s=s.parentElement||s.getRootNode()?.host||null){const st=getComputedStyle(s);list.push({name:String(s.className)||s.tagName,top:s.scrollTop,max:s.scrollHeight-s.clientHeight,overflow:st.overflowY});}
    const win=document.scrollingElement;list.push({name:'documentRoot',top:win.scrollTop,max:win.scrollHeight-win.clientHeight,overflow:'window'});
    const el=n.getRootNode().elementFromPoint(x,y);return {x,y,onThumbnail:!!el?.closest('[data-v85-page]'),tag:el?.className,list};
  });
  const side=await listGeometry();r.thumbnailWheelStartingGeometry=side;
  assert(side.onThumbnail||side.x>950,JSON.stringify(side));await page.mouse.move(side.x,side.y);await page.mouse.wheel(0,640);await wait(450);
  const after=await listGeometry();r.thumbnailWheel={before:side,after};
  assert(side.list.some((v,j)=>after.list[j]?.name===v.name&&Math.abs(after.list[j].top-v.top)>35),JSON.stringify(r.thumbnailWheel));
  await state('thumbnail wheel no activation',2);await shot('thumbnail-list-scroll-keeps-third-active');
  const lastLabel=row(13);await lastLabel.scrollIntoViewIfNeeded();await wait(160);
  r.lastLabelHit=await lastLabel.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,h=n.getRootNode().elementFromPoint(x,y);return {x,y,hit:h?.textContent,expected:n.textContent,same:h===n||n.contains(h)};});
  assert(r.lastLabelHit.same,JSON.stringify(r.lastLabelHit));await page.mouse.click(r.lastLabelHit.x,r.lastLabelHit.y);
  const lastSurface=slot(13).locator('[data-v13-page-id="'+ids[13]+'"] [data-v13-surface]').first();
  await lastSurface.waitFor();await lastSurface.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await state('last thumbnail activation',13);await shot('last-page-activated-through-thumbnail');
  await page.setViewportSize({width:1024,height:760});await wait(400);await lastSurface.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await state('narrow view target retained',13);await shot('narrow-viewport-retains-selected-page');
  await page.setViewportSize({width:1440,height:1200});await wait(350);await row(2).click();await picked(2,'restored-viewport-same-document-coordinates');
  const currentState=await json('/api/v1/workspace');assert.deepEqual([currentState.revision,currentState.payload],[reference.revision,reference.payload]);assert.deepEqual(writes,[]);
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();const reopened=await picked(2,'reload-page-hit-coordinates-restored');r.reloadedCoords=reopened.coords;assert.deepEqual(writes,[]);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const wsDb=db2.prepare('SELECT Payload, Revision FROM PB_Workspace WHERE Id=1').get();
  const initialSaved=JSON.parse(reference.payload),realSaved=JSON.parse(wsDb.Payload);
  assert.deepEqual(realSaved,initialSaved);assert.equal(Number(wsDb.Revision),reference.revision);
  const rowDb=db2.prepare('SELECT Title,Position,PagePayload,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,ids[2]);assert(rowDb);assert.equal(rowDb.Title,fixtureTitles[ids[2]]);
  const exactPage=(rowDb.PagePayload?JSON.parse(rowDb.PagePayload):realSaved.portfolios.find(p=>p.id===pfId).pages.find(q=>q.id===ids[2]));
  assert.deepEqual(exactPage.visualObjects.map(o=>[o.x,o.y,o.w,o.h]),[[127,169,140,85]]);
  r.databaseReceipt={revision:Number(wsDb.Revision),storage:rowDb.PagePayload?'scoped PB_Page':'aggregate PB_Workspace + scoped page metadata',pageId:ids[2],pageRevision:rowDb.PageRevision};db2.close();r.zeroWrites=writes.length;r.sqliteExact=true;
 }r.status=focus?'BASELINE_OBSERVED':'PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'continuous-canvas-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
