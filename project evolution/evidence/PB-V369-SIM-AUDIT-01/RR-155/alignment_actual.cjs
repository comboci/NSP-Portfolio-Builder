'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--text-only';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-155',focus?'inspector-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr155-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
   {id:'rr155-text',type:'text',name:'Alignment Text',text:'متن آزمون سنجش تراز\nAlignment fixture',textAlign:'right',direction:'rtl',verticalAlign:'top',x:80,y:100,w:70,h:75,fontSize:12},
   {id:'rr155-shape',type:'shape',shape:'rectangle',name:'Alignment Shape',x:190,y:228,w:92,h:86,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr155-image',type:'image',name:'Alignment Image',x:403,y:399,w:110,h:98,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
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

  const waitItems=async predicate=>{for(let i=0;i<45;i++){const a=await items(pid);if(predicate(a))return a;await wait(100);}throw Error('Expected object collection was not saved');};
  const hist=async (redo,anchor,condition)=>{
   const b=page.getByRole('button',{name:redo?/Redo.*Ctrl/:/واگرد.*Ctrl/}).filter({visible:true}).first();await b.scrollIntoViewIfNeeded();
   await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-140));
   const h=await b.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(h.hit,JSON.stringify(h));
   await page.mouse.click(h.x,h.y);return waitItems(condition);
  };
  const exact=(actual,expected)=>assert.deepEqual([...actual].sort((a,b)=>a.id.localeCompare(b.id)),[...expected].sort((a,b)=>a.id.localeCompare(b.id)));

  const initialSet=await items(pid),ids=defs.map(x=>x.id).sort(),anchor=live(defs[1].id);
  await select(defs[0]);for(const o of defs.slice(1)){const n=live(o.id);await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));const h=await visualHit(n);assert.equal(h.hit,o.id);await page.keyboard.down('Control');await page.mouse.click(h.x,h.y);await page.keyboard.up('Control');}
  const chosen=()=>doc.locator('[data-v13-object-id].v13-is-selected').evaluateAll(ns=>ns.map(n=>n.dataset.v13ObjectId).sort());
  assert.deepEqual(await chosen(),ids);await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('align-initial-three');
  const visible=(attr,val)=>editor.evaluateHandle((root,[attr,val])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>{
   const o=n.__portfolioOriginal;if(o?.getAttribute(attr)!==val)return false;const b=n.getBoundingClientRect();return n.getRootNode().elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button')===n;
  }),[attr,val]);
  const row=()=>editor.locator('[data-v96-align-menu] summary').first();
  const pulse=async b=>{const h=await b.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,disabled:n.disabled};});assert(!h.disabled);await page.mouse.click(h.x,h.y);};
  const openGeom=async op=>{
   await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-140));
   let b=(await visible('data-v96-align-run',op)).asElement();
   if(!b&&!await row().isVisible())await editor.locator('summary[aria-label="تراز"]').click();
   if(!b){const toggle=row();if(!await toggle.evaluate(n=>n.parentElement.open))await toggle.click();await wait(100);b=(await visible('data-v96-align-run',op)).asElement();}
   assert(b,'actual type '+op);return b;
  };
  const left=80,right=513,top=100,bottom=497,w=right-left,h=bottom-top;
  const oracle=key=>{
   const expected=new Map(defs.map(o=>[o.id,[o.x,o.y,o.w,o.h]]));
   if(key==='distributeX'||key==='distributeY'){
    const isX=key==='distributeX',at=isX?0:1,extent=isX?2:3,span=isX?w:h,gap=(span-defs.reduce((x,o)=>x+geos(o)[extent],0))/2;
    let cur=isX?left:top;for(const o of defs){const q=expected.get(o.id);q[at]=cur;cur+=q[extent]+gap;}
   }else{
    for(const o of defs){const q=expected.get(o.id);
     if(key==='left')q[0]=left;if(key==='centerX')q[0]=(left+right-o.w)/2;if(key==='right')q[0]=right-o.w;
     if(key==='top')q[1]=top;if(key==='middleY')q[1]=(top+bottom-o.h)/2;if(key==='bottom')q[1]=bottom-o.h;
    }
   }
   return expected;
  };
  r.geometry={};
  for(const name of focus?[]:['left','centerX','right','top','middleY','bottom','distributeX','distributeY']){
   assert.deepEqual(await chosen(),ids);
   const ctl=await openGeom(name);
   const [res]=await Promise.all([put(),pulse(ctl)]);assert.equal(res.status(),200);
   const saved=await items(pid),expected=oracle(name);
   for(const o of saved)assert(geos(o).every((v,i)=>near(v,expected.get(o.id)[i],.06)),JSON.stringify({name,id:o.id,actual:geos(o),expected:expected.get(o.id)}));
   r.geometry[name]={expected:[...expected],actual:saved.map(o=>[o.id,geos(o)])};await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('align-'+name);
   exact(await hist(false,anchor,a=>a.every(o=>geos(o).every((v,i)=>v===geos(initialSet.find(x=>x.id===o.id))[i]))),initialSet);
  }
  const t=defs[0];await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const blank=await doc.locator('[data-v13-surface]').evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+20,y=b.y+25;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-surface]')===n};});assert(blank.hit);await page.mouse.click(blank.x,blank.y);assert.deepEqual(await chosen(),[]);
  const textNode=await select(t);assert.deepEqual(await chosen(),[t.id]);const controls=[['textAlign','left'],['textAlign','center'],['textAlign','justify'],['textAlign','right'],['verticalAlign','middle'],['verticalAlign','bottom'],['verticalAlign','top'],['direction','ltr'],['direction','rtl']];
  r.text={};
  for(const [k,v] of controls){
   await textNode.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-155));
   const get=()=>editor.evaluateHandle((root,[k,v])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>{
    const d=n.__portfolioOriginal?.dataset,b=n.getBoundingClientRect();return d?.v227TextFormat===k&&d?.v227FormatValue===v&&n.getRootNode().elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button')===n;
   }),[k,v]);
   let btn=(await get()).asElement();
   if(!btn){const menu=editor.locator('summary[aria-label="تراز"]').first();if(!(await menu.evaluate(n=>n.parentElement.open)))await menu.click();btn=(await get()).asElement();}
   assert(btn,'visible '+k+'/'+v);
   const [res]=await Promise.all([put(),pulse(btn)]);assert.equal(res.status(),200);const obj=(await items(pid)).find(o=>o.id===t.id);assert.equal(obj[k],v);
   const properties=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first(),custom=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
   if(!await custom.isVisible())await properties.click();
   await custom.click();
   const props=await editor.evaluate((root,key)=>[...root.querySelectorAll('[data-pb-visible-control]')].filter(n=>{const o=n.__portfolioOriginal;return n.getClientRects().length&&o?.dataset.v13Property===key&&(o.type!=='radio'||o.checked&&((n.matches('input')?n:n.querySelector('input[type=radio]'))?.checked===true));}).map(n=>n.__portfolioOriginal.value),k);
   assert.deepEqual(props,[v],JSON.stringify({k,v,props}));
   r.text[k+'/'+v]={persisted:obj[k],inspector:props};await textNode.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('text-'+k+'-'+v);
  }
  const rb=(await editor.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>{const o=n.__portfolioOriginal;return n.getClientRects().length&&o?.dataset.v13Property==='textAlign'&&o.value==='left';}))).asElement();assert(rb);
  await rb.scrollIntoViewIfNeeded();await textNode.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const [reverse]=await Promise.all([put(),rb.click()]);assert.equal(reverse.status(),200);
  assert.equal((await items(pid)).find(o=>o.id===t.id).textAlign,'left');
  const toolbarSource=await editor.evaluate(root=>[...root.querySelectorAll('[data-v227-text-format="textAlign"][data-v227-format-value="left"]')].some(n=>n.getAttribute('aria-pressed')==='true'));assert(toolbarSource);
  r.reverseInspectorClick=true;await shot('text-inspector-sets-toolbar-pressed');
  await page.reload({waitUntil:'domcontentloaded'});await textNode.waitFor();const after=(await items(pid)).find(o=>o.id===t.id);assert.deepEqual([after.textAlign,after.verticalAlign,after.direction],['left','top','rtl']);await textNode.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await shot('text-align-reloaded');
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'alignment-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,utc:r.utc}));}})();
