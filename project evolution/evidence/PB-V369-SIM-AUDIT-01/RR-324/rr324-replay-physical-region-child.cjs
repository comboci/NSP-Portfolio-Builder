'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-324',process.argv[3]);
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr324-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:Number(process.argv[5]||1440),height:1200},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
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
   {id:'rr149-text',type:'text',name:'RR147 Text',text:'Trusted gesture text',x:76,y:115,w:115,h:66,fontSize:17,color:'#11306b'},
   {id:'rr149-shape',type:'shape',shape:'rectangle',name:'RR147 Rectangle',x:260,y:118,w:96,h:80,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr149-image',type:'image',name:'RR147 Image',x:408,y:115,w:110,h:72,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
  ];
  defs.push(
   {id:'rr149-region',type:'block',name:'Clipboard Region',x:65,y:340,w:190,h:125},
   {id:'rr149-child',type:'text',name:'Clipboard Child',x:95,y:365,w:90,h:35,text:'مرجع آزمایش',blockId:'rr149-region',color:'#233055'}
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
  const source=defs[1],srcLoc=await select(source),base=await items(pid);assert.equal(base.length,defs.length);
  await clickControl("clipboard-copy",srcLoc);assert.deepEqual(await items(pid),base);await shot('toolbar-copy-source-unchanged');
  const [pa]=await Promise.all([put(),clickControl("clipboard-paste",srcLoc)]);assert.equal(pa.status(),200);
  let a=await items(pid);const pasted=a.find(o=>!base.some(x=>x.id===o.id));assert(pasted);const originalObjectObject=a.find(o=>o.id===source.id);
  assert.deepEqual(originalObjectObject,base.find(o=>o.id===source.id));
  assert.deepEqual(geos(pasted),[originalObjectObject.x+18,originalObjectObject.y+18,originalObjectObject.w,originalObjectObject.h]);
  assert.equal(pasted.background,originalObjectObject.background);await live(pasted.id).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('toolbar-paste-new-id');
  const pastedLoc=await select(pasted);
  const [cu]=await Promise.all([put(),clickControl('clipboard-cut',pastedLoc)]);assert.equal(cu.status(),200);
  assert.deepEqual(await items(pid),base);await shot('toolbar-cut-removed-once');
  const [p2]=await Promise.all([put(),clickControl("clipboard-paste",srcLoc)]);assert.equal(p2.status(),200);
  a=await items(pid);const reinserted=a.find(o=>!base.some(x=>x.id===o.id));assert(reinserted&&reinserted.id!==pasted.id);await live(reinserted.id).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('paste-cut-clipboard');
  const region=defs[3],reg=live(region.id);await reg.waitFor();await reg.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const border=await reg.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+10,y=b.y+10;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});
  assert.equal(border.hit,region.id);await page.mouse.click(border.x,border.y);await reg.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await clickControl('clipboard-copy',reg);const beforeDest=await items(pid);
  const [add]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(add.status(),200);
  await doc.waitFor();const newPage=await doc.getAttribute('data-v13-page-id');assert.notEqual(newPage,pid);await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const [destResp]=await Promise.all([put(),clickControl('clipboard-paste',doc)]);assert.equal(destResp.status(),200);
  const dst=await items(newPage), dstReg=dst.find(x=>x.type==='block'), dstChild=dst.find(x=>x.type==='text');
  assert.equal(dst.length,2);assert(dstReg&&dstChild);assert.notEqual(dstReg.id,region.id);assert.notEqual(dstChild.id,defs[4].id);assert.equal(dstChild.blockId,dstReg.id);
  assert.equal(dstChild.text,'مرجع آزمایش');assert.deepEqual(geos(dstReg),[region.x+18,region.y+18,region.w,region.h]);
  assert.deepEqual(await items(pid),beforeDest);
  const newLoc=live(dstReg.id);await newLoc.waitFor();await newLoc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('cross-page-region-and-remapped-child');
  const [du]=await Promise.all([put(),clickControl('duplicate',newLoc)]);assert.equal(du.status(),200);
  const expanded=await items(newPage), other=expanded.filter(x=>!dst.some(y=>y.id===x.id));assert.equal(other.length,2);
  const dupBlock=other.find(x=>x.type==='block'), dupText=other.find(x=>x.type==='text');assert.equal(dupText.blockId,dupBlock.id);
  await live(dupBlock.id).evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('duplicate-region-relationships');
  // A real focused visible control records keyboard routing; clipboard state remains page-local to this app.
  await newLoc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const keyFocus=editor.getByRole('button',{name:/واگرد.*Ctrl/}).filter({visible:true}).first();await keyFocus.evaluate(n=>n.focus({preventScroll:true}));
  const beforeKey=await items(newPage);
  await page.keyboard.press('Control+c');assert.deepEqual(await items(newPage),beforeKey);
  const [kp]=await Promise.all([put(),page.keyboard.press('Control+v')]);assert.equal(kp.status(),200);
  const afterKey=await items(newPage),keyNew=afterKey.filter(x=>!beforeKey.some(y=>y.id===x.id));assert.equal(keyNew.length,2);assert.equal(keyNew.find(x=>x.type==='text').blockId,keyNew.find(x=>x.type==='block').id);
  await shot('keyboard-copy-paste');
  await page.reload({waitUntil:'domcontentloaded'});await live(keyNew.find(x=>x.type==='block').id).waitFor();assert.deepEqual(await items(newPage),afterKey);assert.deepEqual(await items(pid),beforeDest);
  r.clipboard={source:source.id,toolbarPaste:pasted.id,cutAndRepaste:reinserted.id,destinationPage:newPage,firstRegion:dstReg.id,childParent:dstChild.blockId,duplicateRegion:dupBlock.id,duplicateChildParent:dupText.blockId,keyboardRemap:true,exactSourceAfterReload:true};await shot('clipboard-reloaded');
  // Verify right-click plus true Ctrl+X independently with a disposable ordinary object.
  const keyboardChild=keyNew.find(x=>x.type==='text');const choice=live(keyboardChild.id);
  await choice.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const cp=await visualHit(choice);if(cp.hit!==keyboardChild.id)throw Error('Context target obscured: '+JSON.stringify(cp));

  r.testedVisualHit=cp;r.beforeContextRevision=(await json('/api/v1/workspace')).revision;
  await page.evaluate(()=>{
   const host=document.querySelector('#portfolio-root'),root=host.shadowRoot;
   globalThis.rr324ContextTrace=[];
   globalThis.rr324Timeline=[];
   const trace=x=>globalThis.rr324Timeline.push({time:performance.now(),...x});
   root.addEventListener('scroll',e=>{
    const n=e.target,menu=root.querySelector('#v137-menu');
    trace({type:'scroll',className:typeof n.className==='string'?n.className:null,scrollTop:n.scrollTop,insideMenu:!!menu?.contains(n),visibleMenu:!!root.querySelector('.pb-context-menu')});
   },true);
   new MutationObserver(records=>{
    for(const event of records){
     for(const n of event.addedNodes)if(n.nodeType===1&&n.matches?.('#v137-menu,.pb-context-menu'))trace({type:'menu-mounted',target:n.id||n.className});
     for(const n of event.removedNodes)if(n.nodeType===1&&n.matches?.('#v137-menu,.pb-context-menu'))trace({type:'menu-removed',target:n.id||n.className});
    }
   }).observe(root,{subtree:true,childList:true});

   const log=scope=>e=>{const t=e.target,path=e.composedPath(),o=path[0]?.closest?.('[data-v13-object-token]');
    const record={scope,trusted:e.isTrusted,tag:t.tagName,targetId:t.id,objectToken:o?.dataset.v13ObjectToken??null,shadowObject:t.closest?.('[data-v13-object-id]')?.dataset?.v13ObjectId??null,pointer:[e.clientX,e.clientY]};
    queueMicrotask(()=>{record.prevented=e.defaultPrevented;record.opened=[...root.querySelectorAll('#v137-menu,.pb-context-menu')].map(n=>n.id||n.className);globalThis.rr324ContextTrace.push(record);});
   };
   window.addEventListener('contextmenu',log('window'),true);root.addEventListener('contextmenu',log('shadow'),true);
  });
  await page.mouse.click(cp.x,cp.y,{button:'right'});
  const contextMenu=page.locator('.pb-context-menu:visible,#v137-menu:visible').last(),contextCopy=contextMenu.getByText(/کپی آبجکت/).filter({visible:true}).first();
  await wait(400);
  const contextObserved=await contextCopy.isVisible();
  if(contextObserved)r.visibleMenuRect=await contextMenu.boundingBox();
  r.clipboard.contextMenuObserved=contextObserved;
  r.contextTrace=await page.evaluate(()=>globalThis.rr324ContextTrace);
  r.contextTimeline=await page.evaluate(()=>globalThis.rr324Timeline);
  assert.equal((await json('/api/v1/workspace')).revision,r.beforeContextRevision);
  r.clipboard.contextMenuProbe=await editor.evaluate(n=>{const root=n.getRootNode();return [...root.querySelectorAll('#v137-menu,.pb-context-menu')].map(m=>({visible:!!m.getClientRects().length,klass:m.className,text:m.textContent.slice(0,160)}));});
  await shot(contextObserved?'object-context-menu':'object-context-menu-missing');
  if(contextObserved){await contextCopy.click();assert.deepEqual(await items(newPage),afterKey);}
  await choice.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const ci=await visualHit(choice);assert.equal(ci.hit,keyboardChild.id);await page.mouse.click(ci.x,ci.y);
  await choice.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await keyFocus.evaluate(n=>n.focus({preventScroll:true}));
  const [keyCut]=await Promise.all([put(),page.keyboard.press('Control+x')]);assert.equal(keyCut.status(),200);
  const afterCut=await items(newPage);assert.equal(afterCut.length,afterKey.length-1);assert(!afterCut.some(x=>x.id===keyboardChild.id));assert(afterCut.some(x=>x.id===keyboardChild.blockId));await shot('keyboard-cut-child-only');
  await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await keyFocus.evaluate(n=>n.focus({preventScroll:true}));
  const [keyRestore]=await Promise.all([put(),page.keyboard.press('Control+v')]);assert.equal(keyRestore.status(),200);
  const keyPasted=(await items(newPage)).find(x=>!afterCut.some(y=>y.id===x.id));assert(keyPasted&&keyPasted.id!==keyboardChild.id&&!keyPasted.blockId&&keyPasted.text===keyboardChild.text);await shot('keyboard-cut-paste-child-standalone');
  r.clipboard.contextCopyNoMutation=contextObserved?true:null;r.clipboard.shortcutCutRemovesOnlySelected=true;r.clipboard.contextChildId=keyboardChild.id;r.clipboard.newStandaloneChild=keyPasted.id;
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status=r.clipboard.contextMenuObserved?'PASS':'DEFECT_REPRODUCED';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'clipboard-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
