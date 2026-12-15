'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-158',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr158-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  {id:'rr158-region',type:'block',name:'RR158 region',x:90,y:128,w:360,h:235,background:'#e2ebf4',borderColor:'#284561',borderWidth:1},
  {id:'rr158-a',type:'shape',shape:'rectangle',blockId:'rr158-region',name:'RR158 red',x:120,y:170,w:80,h:42,background:'#bd313f'},
  {id:'rr158-b',type:'shape',shape:'rectangle',blockId:'rr158-region',name:'RR158 blue',x:230,y:215,w:68,h:58,background:'#1261b4'},
  {id:'rr158-c',type:'shape',shape:'rectangle',blockId:'rr158-region',name:'RR158 green',x:330,y:180,w:56,h:26,background:'#33915e'},
  {id:'rr158-independent',type:'shape',shape:'rectangle',name:'RR158 unrelated',x:465,y:395,w:80,h:45,background:'#663988'}];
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
  const select=async o=>{const loc=live(o.id);await loc.waitFor();await loc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const h=o.type!=='block'?await visualHit(loc):await loc.evaluate(n=>{const b=n.getBoundingClientRect();return [[.88,.1],[.5,.05],[.9,.18],[.12,.1]].map(([u,v])=>{const x=b.x+b.width*u,y=b.y+b.height*v,t=n.getRootNode().elementFromPoint(x,y);return {x,y,hit:t?.closest('[data-v13-object-id]')?.dataset.v13ObjectId}}).find(q=>q.hit===n.dataset.v13ObjectId);});assert.equal(h?.hit,o.id);await page.mouse.click(h.x,h.y);await loc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));return loc;};

  const waitItems=async predicate=>{for(let i=0;i<45;i++){const a=await items(pid);if(predicate(a))return a;await wait(100);}throw Error('Expected object collection was not saved');};
  const hist=async (redo,anchor,condition)=>{
   const b=page.getByRole('button',{name:redo?/Redo.*Ctrl/:/واگرد.*Ctrl/}).filter({visible:true}).first();await b.scrollIntoViewIfNeeded();
   await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await page.evaluate(()=>window.scrollBy(0,-140));
   const h=await b.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(h.hit,JSON.stringify(h));
   await page.mouse.click(h.x,h.y);return waitItems(condition);
  };
  const exact=(actual,expected)=>assert.deepEqual([...actual].sort((a,b)=>a.id.localeCompare(b.id)),[...expected].sort((a,b)=>a.id.localeCompare(b.id)));
  const [region,a,b,c,independent]=defs;
  const read=async()=>{const list=await items(pid);return Object.fromEntries(list.map(o=>[o.id,o]));};
  const pos=(list,o)=>geos(list[o.id]);
  const close=(actual,expected)=>assert(actual.every((v,i)=>Math.abs(v-expected[i])<=.9),JSON.stringify({actual,expected}));
  async function controls(o){
    await select(o);
    const block=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
    if(!await block.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
    const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
    const panel=page.locator('[data-ge06-panel][data-ge06-id="'+o.id+'"]').filter({visible:true}).first();
    if(!await panel.isVisible())await block.click();
    await panel.waitFor();
    if(await panel.getAttribute('open')===null)await panel.locator('summary').click();
    return panel;
  }
  const control=(p,k)=>p.locator('[data-ge06-field="'+k+'"] + .pb-ant-island');
  async function set(p,v){for(const [k,val] of Object.entries(v)){
    const orig=p.locator('[data-ge06-field="'+k+'"]');const x=control(p,k);
    if(typeof val==='boolean'){const b=x.getByRole('checkbox');if(await b.isChecked()!==val)await b.click();assert.equal(await b.isChecked(),val);}
    else if(typeof val==='number'){if(await orig.inputValue()===String(val))continue;const b=x.getByRole('spinbutton');await b.fill(String(val));await b.press('Tab');assert.equal(await orig.inputValue(),String(val),k);}
    else {if(await orig.inputValue()===val)continue;const b=x.getByRole('combobox');await b.press('ArrowDown');
      const labels={row:'ردیف',column:'ستون',grid:'شبکه',start:'آغاز',center:'وسط',end:'پایان',stretch:'کشش'};
      const choice=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title="'+labels[val]+'"]').last();
      const rect=await choice.boundingBox();assert(rect,'Visible actual Ant choice '+val);await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
      assert.equal(await orig.inputValue(),val,k);
    }
  }}
  async function action(p,k,anchor){
    const btn=p.locator('[data-ge06-action="'+k+'"] + .pb-ant-island button');await btn.scrollIntoViewIfNeeded();
    await anchor.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    const h=await btn.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('button')===n};});assert(h.hit,JSON.stringify(h));await page.mouse.click(h.x,h.y);
  }
  async function done(pred){return waitItems(x=>pred(Object.fromEntries(x.map(o=>[o.id,o])))).then(x=>Object.fromEntries(x.map(o=>[o.id,o])));}
  const untouched=(await read())[independent.id];
  let p=await controls(a);
  await set(p,{minW:75,maxW:95,maxH:50});await action(p,'limits',live(a.id));
  let stateDone=await done(x=>x[a.id].geLayoutLimits?.maxW===95);
  close(pos(stateDone,a),[120,170,80,42]);p=await controls(a);await shot('member-constraints-saved-without-moving');
  p=await controls(region);await set(p,{mode:'row',top:14,right:12,bottom:14,left:12,gap:11,align:'start',justify:'start'});
  const pre=await read();await action(p,'preview',doc);await wait(300);
  assert.match(await p.locator('[data-ge06-result]').textContent(),/3.*0.*0/);
  assert.deepEqual(await read(),pre);await shot('row-preview-read-only');
  await action(p,'apply',doc);stateDone=await done(x=>x[region.id].geAutoLayout?.mode==='row');
  close(pos(stateDone,a),[102,142,80,42]);close(pos(stateDone,b),[193,142,68,58]);close(pos(stateDone,c),[272,142,56,26]);assert.deepEqual(stateDone[independent.id],untouched);await shot('actual-row-with-configured-padding-gaps');
  r.row=[a,b,c].map(o=>pos(stateDone,o));
  p=await controls(region);await set(p,{mode:'column',reactive:true,align:'stretch',gap:11});await action(p,'apply',doc);
  stateDone=await done(x=>x[region.id].geAutoLayout?.mode==='column'&&x[region.id].geAutoLayout.reactive===true);
  close(pos(stateDone,a),[102,142,95,42]);close(pos(stateDone,b),[102,195,336,58]);close(pos(stateDone,c),[102,264,336,26]);await shot('reactive-column-with-clamped-member-width');
  r.column=[a,b,c].map(o=>pos(stateDone,o));
  const target=await select(region);const resize=doc.locator('[data-v13-resize="e"]:visible').first();
  await resize.waitFor();const hp=await visualHit(resize);assert.equal(hp.handle,'e');
  await page.mouse.move(hp.x,hp.y);await page.mouse.down();await page.keyboard.down('Alt');await page.mouse.move(hp.x+60*hp.sx,hp.y,{steps:8});await page.mouse.up();await page.keyboard.up('Alt');
  stateDone=await done(x=>Math.abs(x[region.id].w-420)<1&&Math.abs(x[b.id].w-396)<1);
  close(pos(stateDone,a),[102,142,95,42]);close(pos(stateDone,b),[102,195,396,58]);close(pos(stateDone,c),[102,264,396,26]);await shot('reactive-parent-resize-reflows-unclamped-children');
  r.resize=[region,a,b,c].map(o=>pos(stateDone,o));
  p=await controls(region);await set(p,{mode:'grid',columns:2,rowGap:18,columnGap:14,align:'start'});await action(p,'apply',doc);
  stateDone=await done(x=>x[region.id].geAutoLayout?.mode==='grid');
  close(pos(stateDone,a),[102,142,95,42]);close(pos(stateDone,b),[307,142,191,58]);close(pos(stateDone,c),[102,218,191,26]);await shot('grid-with-two-columns-and-second-row');r.grid=[a,b,c].map(o=>pos(stateDone,o));
  const beforeOrder=await read();const nC=await select(c);
  const [reordered]=await Promise.all([put(),clickControl('back',nC,'ترتیب')]);assert.equal(reordered.status(),200);assert.deepEqual(await read(),beforeOrder);
  const pageWithOrder=JSON.parse((await json('/api/v1/workspace')).payload).portfolios.find(q=>q.id===pfId).pages.find(z=>z.id===pid);
  assert(pageWithOrder.objectOrder?.length>=3);r.stackOrder=pageWithOrder.objectOrder;await shot('member-stack-order-changed-without-moving');
  p=await controls(region);await action(p,'apply',doc);
  stateDone=await done(x=>Math.abs(x[c.id].y-142)<.9&&Math.abs(x[a.id].x-307)<.9);
  close(pos(stateDone,c),[102,142,191,26]);close(pos(stateDone,a),[307,142,95,42]);close(pos(stateDone,b),[102,202,191,58]);assert.deepEqual(stateDone[independent.id],untouched);
  await shot('explicit-grid-follows-reordered-members');r.reorderedGrid=[c,a,b].map(o=>pos(stateDone,o));
  p=await controls(region);await set(p,{mode:'row',gap:1000});await action(p,'preview',doc);
  assert.match(await p.locator('[data-ge06-result]').textContent(),/3.*[12].*0/);await shot('overflow-preview-does-not-save');await action(p,'apply',doc);await wait(850);assert.deepEqual(await read(),stateDone);await shot('overflow-apply-is-atomic');
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();assert.deepEqual(await read(),stateDone);await shot('reloaded-deterministic-grid');
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const row=JSON.parse(db2.prepare('SELECT PagePayload FROM PB_Page WHERE Id=?').get(pid).PagePayload);assert.equal(row.visualObjects.find(o=>o.id===region.id).geAutoLayout.mode,'grid');exact(row.visualObjects,Object.values(stateDone));db2.close();r.sqliteExact=true;
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'auto-layout-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
