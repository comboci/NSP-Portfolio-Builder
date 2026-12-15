'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-157',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr157-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const defs=[{id:'rr157-manuscript',type:'text',name:'RR157 RTL/LTR Flow',text:'متن اولیه',x:78,y:123,w:300,h:120,fontSize:19,fontFamily:'Arial',color:'#233055',direction:'rtl',textAlign:'right',verticalAlign:'top'}];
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

  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:url});
  r.client={errors:[],messages:[],network:[]};
  page.on('pageerror',e=>r.client.errors.push(String(e)));page.on('console',m=>{if(m.type()==='warning'||m.type()==='error')r.client.messages.push(m.text());});
  page.on('dialog',d=>{r.client.messages.push(d.message());d.dismiss();});
  page.on('response',q=>{if(q.request().method()!=='GET')r.client.network.push([q.request().method(),new URL(q.url()).pathname,q.status()]);});
  await editor.evaluate(n=>{const root=n.getRootNode();window.__rr157Notices=[];window.__rr157Probes=[];const probes=new WeakSet();const measure=()=>{for(const probe of root.querySelectorAll('[aria-hidden=true][style*="-100000px"]')){if(probes.has(probe))continue;probes.add(probe);const frame=probe.querySelector('.v13-object'),txt=probe.querySelector('.v13-object-text');window.__rr157Probes.push({className:probe.className,display:getComputedStyle(probe).display,hostWidth:probe.offsetWidth,frameHeight:frame?.getBoundingClientRect().height,textWidth:txt?.clientWidth});}};const collect=()=>{for(const d of [...root.querySelectorAll('[role=alert],.ant-notification-notice,.ant-message-notice,[role=alertdialog]'),...document.querySelectorAll('[role=alert],.ant-notification-notice,.ant-message-notice')]){
    const t=d.textContent?.trim();if(t&&!window.__rr157Notices.includes(t))window.__rr157Notices.push(t);}};new MutationObserver(()=>{collect();measure();}).observe(root,{subtree:true,childList:true,attributes:true});new MutationObserver(collect).observe(document.body,{subtree:true,childList:true,attributes:true});});
  const origin=defs[0],node=live(origin.id),textarea=editor.locator('textarea[data-v18-inline-editor]:visible').first();
  const activeProject=async()=>{const q=await json('/api/v1/workspace');return JSON.parse(q.payload).portfolios.find(p=>p.id===pfId);};
  const fullBefore=await activeProject(),other=fullBefore.pages.filter(p=>p.id!==pid);r.basePageCount=fullBefore.pages.length;
  const onlySource=async()=>{const p=await activeProject();return p.pages.find(q=>q.id===pid).visualObjects.find(o=>o.id===origin.id);};
  const continuation=p=>p.pages.filter(x=>x.flowGenerated?.sourcePageId===pid&&x.flowGenerated?.sourceObjectId===origin.id).sort((a,b)=>a.flowGenerated.index-b.flowGenerated.index);
  const settleFlow=async(content,expectedFlow)=>{for(let i=0;i<120;i++){const p=await activeProject(),master=p.pages.find(x=>x.id===pid).visualObjects.find(x=>x.id===origin.id);const more=continuation(p);if(expectedFlow?master?.flowFullText===content&&more.length>=1:master?.text===content&&!master.flowFullText&&!more.length)return {p,master,more};await wait(100);}throw Error('Text flow did not converge for '+content.length+' UTF16 units');};
  const visibleSource=async()=>{await node.waitFor();await node.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));};
  async function inline(){
   await visibleSource();
   if(!(await node.evaluate(n=>n.classList.contains('v13-is-selected')))){const h=await visualHit(node);assert.equal(h.hit,origin.id);await page.mouse.click(h.x,h.y);await visibleSource();}
   await wait(700);
   const h=await visualHit(node);assert.equal(h.hit,origin.id);
   await page.mouse.dblclick(h.x,h.y,{delay:40});await textarea.waitFor();
  }
  async function paste(value){
   await page.evaluate(v=>navigator.clipboard.writeText(v),value);
   await textarea.press('Control+a');await textarea.press('Control+v');assert.equal(await textarea.inputValue(),value);
  }
  async function reflow(){
   await visibleSource();
   const block=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
   if(!await block.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
   await block.click();
   const trigger=page.getByRole('button',{name:'تقسیم / بازآرایی متن بین صفحات',exact:true}).filter({visible:true}).first();
   await trigger.scrollIntoViewIfNeeded();await visibleSource();const h=await trigger.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(h.hit,JSON.stringify(h));await page.mouse.click(h.x,h.y);
  }
  const text=Array.from({length:14},(_,i)=>(i%2?'Paragraph '+String(i+1).padStart(2,'0')+': Hotel test A–Z number '+(400+i)+' and measured result.':'بند '+(i+1)+'؛ متن آزمایشی نمونه برای نمایش درست فارسی، فاصله و ترتیب نشانه‌ها.')).join('\n');
  const short='نسخه کوتاه ۱۲۳؛ short final row.';
  await inline();await paste(text);
  await textarea.evaluate(t=>t.setSelectionRange(0,8));await textarea.press('Control+b');await shot('long-real-clipboard-in-inline-editor');
  await textarea.press('Control+Enter');
  for(let i=0;i<45&&(await onlySource())?.text!==text;i++)await wait(100);assert.equal((await onlySource()).text,text);assert.equal(continuation(await activeProject()).length,0);await shot('authored-text-awaits-explicit-flow');r.explicitControlPolicy=true;await reflow();
  const long=await settleFlow(text,true).catch(async e=>{const p=await activeProject();r.nonconvergence={notices:await page.evaluate(()=>window.__rr157Notices),probes:await page.evaluate(()=>window.__rr157Probes),master:await onlySource(),generated:p.pages.filter(x=>x.flowGenerated).map(x=>x.flowGenerated)};throw e;});
  const allText=[long.master.text,...long.more.map(q=>q.visualObjects.find(o=>o.flowContinuationId===q.flowGenerated.flowId)?.text)];
  assert(allText.every(x=>typeof x==='string'));assert.equal(allText.join(''),text);
  assert.deepEqual(long.more.map(q=>q.flowGenerated.index),long.more.map((q,i)=>i+1));
  const f0=long.p.pages.findIndex(x=>x.id===pid);assert.deepEqual(long.p.pages.slice(f0+1,f0+1+long.more.length).map(p=>p.id),long.more.map(p=>p.id));
  assert(long.more.every(q=>/^v2:[a-f0-9]{64}$/.test(q.flowFingerprint)&&q.flowGenerated.contentPolicy==='isolated-v1'));
  assert(long.master.geFlowRuns?.length);assert.equal(long.master.geFlowRuns[0].start,0);assert(long.master.geFlowRuns[0].end>=8&&long.master.geFlowRuns[0].end<=12&&long.master.geFlowRuns[0].style.bold===true);
  const measured=await page.evaluate(()=>window.__rr157Probes||[]);assert(measured.some(p=>p.display!=='none'&&p.frameHeight>0&&p.textWidth>0),JSON.stringify(measured));
  r.long={len:text.length,pageIds:long.more.map(p=>p.id),chunkLengths:allText.map(x=>x.length),richRun:long.master.geFlowRuns[0],exactJoin:true,actualMeasurementRects:measured};
  await visibleSource();await shot('long-flow-generated-pages');
  const showTail=editor.locator('.v287-page-slot').filter({has:page.locator('[data-v13-page-id="'+long.more.at(-1).id+'"]')}).first();
  if(await showTail.count()){await showTail.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('long-flow-last-page');}
  await page.reload({waitUntil:'domcontentloaded'});await visibleSource();
  const beforeEdit=await settleFlow(text,true);assert.deepEqual(beforeEdit.more.map(x=>x.id),long.more.map(x=>x.id));await shot('long-flow-reopened');
  await inline();assert.equal(await textarea.inputValue(),text);await paste(short);await shot('shorten-with-native-clipboard');await textarea.press('Control+Enter');
  for(let i=0;i<55&&(await onlySource())?.flowFullText!==short;i++)await wait(100);assert.equal((await onlySource()).flowFullText,short);await reflow();
  const shorter=await settleFlow(short,false);assert.deepEqual(shorter.p.pages.filter(p=>p.id!==pid),other);
  const c=await onlySource();assert.equal(c.text,short);assert(!c.flowFullText&&!c.flowId);
  await visibleSource();await shot('short-removes-only-continuations');
  const target=await select(origin);const [removed]=await Promise.all([put(),clickControl('delete-object',target)]);assert.equal(removed.status(),200);assert(!await onlySource());
  await shot('short-source-deleted');await hist(false,doc,list=>list.some(o=>o.id===origin.id&&o.text===short));
  const restored=await settleFlow(short,false);assert.deepEqual(restored.master,c);await visibleSource();await shot('undo-delete-restores-short-text');
  await page.reload({waitUntil:'domcontentloaded'});await visibleSource();const final=await settleFlow(short,false);assert.deepEqual(final.master,c);await shot('short-text-reloaded-exact');
  r.short={text:short,oldPagesRemoved:long.more.length,otherPagesPreserved:true,deleteAndUndoExact:true,finalPageCount:final.p.pages.length};
  r.measurementProbes=await page.evaluate(()=>window.__rr157Probes);await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const rec=JSON.parse(db2.prepare('SELECT PagePayload FROM PB_Page WHERE Id=?').get(pid).PagePayload);assert.equal(rec.visualObjects.find(x=>x.id===origin.id).text,short);db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'text-flow-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
