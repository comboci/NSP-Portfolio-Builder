'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-160',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr160-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const shot=async name=>{const n=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-surface] [data-v13-object-id]:visible').first();if(await n.count())await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});};
  const actorA={id,pf:pfId};const actorB={id:original.projectWorkspaces.find(x=>x.data&&x.id!==id)?.id};assert(actorB.id&&actorB.id!==actorA.id);
  const dataScope=(root,pid)=>root.activeWorkspaceId===pid?root:root.projectWorkspaces.find(x=>x.id===pid)?.data;
  const ws=await json('/api/v1/workspace'),st=JSON.parse(ws.payload),stateA=dataScope(st,actorA.id),stateB=dataScope(st,actorB.id);
  if(!stateB.portfolios?.some(p=>p.pages?.length)){
   const src=stateA.portfolios.find(p=>p.id===actorA.pf),newid=require('node:crypto').randomUUID(),newPageId=require('node:crypto').randomUUID();
   const bpage={...src.pages[0],id:newPageId,title:'RR160 B isolated first page',visualObjects:[]};
   stateB.portfolios=[{...src,id:newid,title:'RR160 project B fixture',pages:[bpage],pageCatalog:undefined}];stateB.activePortfolioId=newid;stateB.pages=[bpage];
  }
  actorB.pf=stateB.portfolios.find(p=>p.pages?.length).id;actorA.pages=stateA.portfolios.find(p=>p.id===actorA.pf).pages.slice(0,2);actorB.pages=stateB.portfolios.find(p=>p.id===actorB.pf).pages.slice(0,1);
  assert.equal(actorA.pages.length,2);assert(actorB.pages[0]);
  const make=(id,pid,x,y,color)=>({id,type:'shape',shape:'rectangle',name:id,x,y,w:94,h:58,visible:true,locked:false,rotation:0,fontSize:20,text:'',color:'#152638',background:color,borderWidth:0,layerId:'default',layerOwnerId:pid,layerOrigin:'page'});
  for(const [label,a] of [['A',actorA],['B',actorB]]){
    for(const [j,p] of a.pages.entries())p.visualObjects=[make('rr160-'+label+j+'-base',p.id,125,172,label==='A'?'#bf3438':'#1562ab'),make('rr160-'+label+j+'-spare',p.id,305,260,'#459175')];
    const scope=dataScope(st,a.id);if(Array.isArray(scope.pages))scope.pages=scope.pages.map(p=>a.pages.find(x=>x.id===p.id)||p);
  }
  const seedReply=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:ws.revision,payload:JSON.stringify(st)})});assert.equal(seedReply.status,200,await seedReply.text());
  await page.reload({waitUntil:'domcontentloaded'});
  const record=async(a,j)=>{const q=dataScope(JSON.parse((await json('/api/v1/workspace')).payload),a.id);return q.portfolios.find(p=>p.id===a.pf).pages.find(p=>p.id===a.pages[j].id);};
  const exact=(a,b)=>assert.deepEqual(a,b);
  const waitFor=async (fn,label)=>{for(let i=0;i<70;i++){const v=await fn();if(v)return v;await wait(90);}throw Error(label);};
  const doc=i=>editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id="'+i+'"]').first();
  const row=(a,j)=>page.locator('.pb-content').getByText(String(j+1)+'. '+a.pages[j].title,{exact:true}).filter({visible:true}).first();
  const openPage=async(a,j)=>{if(!await doc(a.pages[j].id).isVisible()){await row(a,j).click();await doc(a.pages[j].id).waitFor();}return doc(a.pages[j].id);};
  const rootOf=n=>n;
  const watched=[];page.on('request',q=>{if(['PUT','POST','DELETE','PATCH'].includes(q.method()))watched.push([q.method(),new URL(q.url()).pathname]);});
  const histButton=(redo=false)=>page.getByRole('button',{name:redo?/Redo.*Ctrl/:/واگرد.*Ctrl/}).filter({visible:true}).first();
  const moveCenter=async node=>{
    await node.waitFor();await node.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    return node.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=n.getRootNode().elementFromPoint(x,y),s=n.closest('[data-v13-surface]'),z=s?s.getBoundingClientRect().width/s.offsetWidth:1;return {x,y,z,hit:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId||null};});
  };
  const getObj=(a,j,i)=>doc(a.pages[j].id).locator('[data-v13-surface] [data-v13-object-id="'+a.pages[j].visualObjects[i].id+'"]:visible').first();
  const clickObj=async(a,j,i)=>{const n=getObj(a,j,i);const h=await moveCenter(n);assert.equal(h.hit,a.pages[j].visualObjects[i].id);await page.mouse.click(h.x,h.y);await wait(250);return n;};
  const gesture=async(a,j,i,dx,dy)=>{
   const n=await clickObj(a,j,i);const h=await moveCenter(n);assert.equal(h.hit,a.pages[j].visualObjects[i].id);await page.mouse.move(h.x,h.y);await page.mouse.down();await page.keyboard.down('Alt');await page.mouse.move(h.x+dx*h.z,h.y+dy*h.z,{steps:8});await page.mouse.up();await page.keyboard.up('Alt');
  };
  const deleteAt=async(a,j,i)=>{
   const n=await clickObj(a,j,i);await moveCenter(n);await page.evaluate(()=>window.scrollBy(0,-155));
   const find=()=>editor.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(b=>{if(b.__portfolioOriginal?.dataset.v13Action!=='delete-object')return false;const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.width>0&&r.height>0&&b.getRootNode().elementFromPoint(x,y)?.closest('button')===b;}));
   let b=(await find()).asElement();if(!b){await editor.locator('summary').getByText('ویرایش',{exact:true}).filter({visible:true}).first().click();await wait(150);b=(await find()).asElement();}
   assert(b,'real Delete toolbar control');const pt=await b.evaluate(n=>{const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,disabled:n.disabled};});assert(!pt.disabled);await page.mouse.click(pt.x,pt.y);
  };
  const hist=async(a,j,redo,label,test)=>{
    const n=doc(a.pages[j].id),s=histButton(redo);await s.waitFor();await s.scrollIntoViewIfNeeded();
    await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-140));assert(await s.isEnabled(),label);
    const hit=await s.evaluate(b=>{const q=b.getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2;return {x,y,ok:b.getRootNode().elementFromPoint(x,y)?.closest('button')===b};});assert(hit.ok,JSON.stringify(hit));await page.mouse.click(hit.x,hit.y);
    await waitFor(async()=>test((await record(a,j)).visualObjects),label);await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));await shot(label);
  };
  const noHistory=async(a,j,label)=>{
    const n=doc(a.pages[j].id);const candidate=n.locator('[data-v13-object-id]:visible').first();await clickObj(a,j,0);
    await candidate.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));const before=await json('/api/v1/workspace');
    const disabled={undo:await histButton(false).isDisabled(),redo:await histButton(true).isDisabled()};assert(disabled.undo&&disabled.redo,JSON.stringify(disabled));r.noHistory=(r.noHistory||[]).concat({label,...disabled});const c=watched.length;await page.keyboard.press('Control+z');await page.keyboard.press('Control+y');await wait(460);
    const final=await json('/api/v1/workspace');exact([before.revision,before.payload],[final.revision,final.payload]);assert.equal(watched.length,c);await shot(label);
  };
  const toProject=async(a)=>{
    const side=page.locator('.pb-sidebar');const fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
    if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();
    await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();
    const heading=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}),saveDialog=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).first();
    await Promise.race([heading.waitFor(),saveDialog.waitFor()]);if(await saveDialog.isVisible()){await page.screenshot({path:path.join(out,'save-and-return-before-project-'+a.id.slice(0,8)+'.png'),animations:'disabled'});await saveDialog.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();}
    await heading.waitFor();
    const list=page.locator('.pb-content tr[data-row-key="'+a.id+'"]'),exp=list.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
    const q=dataScope(JSON.parse((await json('/api/v1/workspace')).payload),a.id);const index=q.portfolios.findIndex(x=>x.id===a.pf);assert(index>=0);
    await list.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
    await waitFor(async()=>JSON.parse((await json('/api/v1/workspace')).payload).activeWorkspaceId===a.id,'active project isolated');
    await openPage(a,0);
  };
  const baseA=(await record(actorA,0)).visualObjects, baseA2=(await record(actorA,1)).visualObjects,baseB=(await record(actorB,0)).visualObjects;
  await openPage(actorA,0);
  await gesture(actorA,0,0,31,24);await waitFor(async()=>{const z=(await record(actorA,0)).visualObjects[0];return Math.abs(z.x-156)<1&&Math.abs(z.y-196)<1;},'A1 property drag');const moved=(await record(actorA,0)).visualObjects;await shot('project-A-page-one-property-edit');
  await deleteAt(actorA,0,1);await waitFor(async()=>(await record(actorA,0)).visualObjects.length===1,'A1 actual structure delete');const minus=(await record(actorA,0)).visualObjects;await shot('project-A-page-one-delete-second-element');
  await openPage(actorA,1);await noHistory(actorA,1,'page-two-has-no-stale-A1-undo');exact((await record(actorA,0)).visualObjects,minus);
  await gesture(actorA,1,0,20,36);await waitFor(async()=>{const z=(await record(actorA,1)).visualObjects[0];return Math.abs(z.x-145)<1&&Math.abs(z.y-208)<1;},'A2 property edit');const movedA2=(await record(actorA,1)).visualObjects;await shot('project-A-page-two-property-edit');
  await hist(actorA,1,false,'undo-A2-leaves-A1-structure-intact',x=>JSON.stringify(x)===JSON.stringify(baseA2));exact((await record(actorA,0)).visualObjects,minus);
  await hist(actorA,1,true,'redo-A2-leaves-A1-structure-intact',x=>JSON.stringify(x)===JSON.stringify(movedA2));exact((await record(actorA,0)).visualObjects,minus);
  await openPage(actorA,0);
  await hist(actorA,0,false,'undo-A1-delete-exact',x=>x.length===2);exact((await record(actorA,0)).visualObjects,moved);
  await hist(actorA,0,false,'undo-A1-property-exact',x=>Math.abs(x[0].x-baseA[0].x)<1);exact((await record(actorA,0)).visualObjects,baseA);
  await hist(actorA,0,true,'redo-A1-property-exact',x=>Math.abs(x[0].x-moved[0].x)<1);exact((await record(actorA,0)).visualObjects,moved);
  await hist(actorA,0,true,'redo-A1-delete-exact',x=>x.length===1);exact((await record(actorA,0)).visualObjects,minus);exact((await record(actorA,1)).visualObjects,movedA2);
  await toProject(actorB);await noHistory(actorB,0,'project-B-cannot-undo-or-redo-project-A');exact((await record(actorB,0)).visualObjects,baseB);exact((await record(actorA,0)).visualObjects,minus);exact((await record(actorA,1)).visualObjects,movedA2);
  await gesture(actorB,0,0,17,29);await waitFor(async()=>{const z=(await record(actorB,0)).visualObjects[0];return Math.abs(z.x-142)<1&&Math.abs(z.y-201)<1;},'B property edit');const movedB=(await record(actorB,0)).visualObjects;await shot('project-B-own-property-edit');
  await hist(actorB,0,false,'project-B-own-undo-exact',x=>Math.abs(x[0].x-baseB[0].x)<1);exact((await record(actorB,0)).visualObjects,baseB);
  await hist(actorB,0,true,'project-B-own-redo-exact',x=>Math.abs(x[0].x-movedB[0].x)<1);exact((await record(actorB,0)).visualObjects,movedB);exact((await record(actorA,0)).visualObjects,minus);
  await toProject(actorA);exact((await record(actorA,0)).visualObjects,minus);exact((await record(actorA,1)).visualObjects,movedA2);exact((await record(actorB,0)).visualObjects,movedB);await shot('return-project-A-does-not-apply-B-history');
  await page.reload({waitUntil:'domcontentloaded'});await openPage(actorA,0);await noHistory(actorA,0,'reload-clears-session-history-not-committed-A-content');
  exact((await record(actorA,0)).visualObjects,minus);exact((await record(actorA,1)).visualObjects,movedA2);exact((await record(actorB,0)).visualObjects,movedB);
  await ctx.close();page=null;await stop();
  const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const aggregate=db2.prepare('SELECT Payload,Revision FROM PB_Workspace WHERE Id=1').get(), stateDb=JSON.parse(aggregate.Payload);
  r.database={revision:Number(aggregate.Revision),scopes:[]};
  for(const [a,j,expected] of [[actorA,0,minus],[actorA,1,movedA2],[actorB,0,movedB]]){
    const q=db2.prepare('SELECT Title,PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(a.id,a.pf,a.pages[j].id);assert(q);assert.equal(q.Title,a.pages[j].title);
    const scoped=dataScope(stateDb,a.id).portfolios.find(p=>p.id===a.pf).pages.find(p=>p.id===a.pages[j].id);
    const exactPage=q.PagePayload?JSON.parse(q.PagePayload):scoped;exact(exactPage.visualObjects,expected);
    r.database.scopes.push({project:a.id,portfolio:a.pf,page:a.pages[j].id,storage:q.PagePayload?'PB_Page payload':'PB_Workspace aggregate plus PB_Page metadata',objects:exactPage.visualObjects.map(o=>[o.id,o.x,o.y])});
  }
  db2.close();r.actual={samePageUndoRedo:true,crossPageIsolation:true,crossProjectIsolation:true,reloadKeptCommittedContent:true,exactSqliteRows:3};r.network=watched;
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'history-isolation-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
