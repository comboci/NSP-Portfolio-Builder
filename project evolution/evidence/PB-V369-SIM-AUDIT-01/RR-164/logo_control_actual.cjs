'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-164',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr164-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(q=>q.id===pfId);return {w,m,p,doc:p.pages.find(q=>q.id===pid)};};
  const logs=[];page.on('response',q=>{if(new URL(q.url()).origin===url&&q.request().method()!=='GET')logs.push([q.request().method(),new URL(q.url()).pathname,q.status()]);});
  const hash=p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const awaitValue=async(fn,label)=>{for(let i=0;i<75;i++){const o=await fn();if(o)return o;await wait(95);}throw Error(label);};
  const assets=[{name:'rr164-logo-fixture-red.png',origin:'rr146-checker-red.png',color:[194,41,69,255]},{name:'rr164-logo-fixture-blue.png',origin:'rr146-checker-blue.png',color:[29,112,181,255]}];for(const a of assets){a.f=path.join(out,a.name);fs.copyFileSync(path.join(lab,'output/RR-146',a.origin),a.f);a.sha256=hash(a.f);}
  const libButton=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await libButton.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await libButton.click();
  const content=page.locator('.pb-content');await content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true}).filter({visible:true}).first().waitFor();
  await content.getByRole('button',{name:'عملیات کتابخانه تصاویر',exact:true}).filter({visible:true}).first().click();
  const [upload]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'افزودن تصویر',exact:true}).filter({visible:true}).last().click()]);
  await upload.setFiles(assets.map(x=>x.f));
  const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});await confirm.waitFor();await shot('two-logo-image-fixtures-real-upload-confirmation');await confirm.getByRole('button',{name:'تأیید',exact:true}).click();
  for(const a of assets){await content.getByText(a.name,{exact:true}).filter({visible:true}).first().waitFor();a.id=await awaitValue(async()=>[...((await state()).m.globalImageLibrary||[])].find(o=>o.name===a.name)?.id,'asset registry '+a.name);}
  assert.notEqual(assets[0].id,assets[1].id);await shot('actual-imported-red-and-blue-in-image-library');
  await page.goBack({waitUntil:'domcontentloaded'});await doc.waitFor();
  const toggle=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();
  const mirror=async(selector)=>{
   return (await editor.evaluateHandle((n,s)=>[...n.querySelectorAll('[data-pb-visible-control]')].find(b=>{const o=b.__portfolioOriginal;return o?.matches(s)&&b.getClientRects().length&&!b.disabled&&b.getBoundingClientRect().width>0;}),selector)).asElement();
  };
  async function actualTool(selector){
   await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));let b=await mirror(selector);
   if(!b){await toggle.click();await wait(180);b=await mirror(selector);}
   assert(b,'visible toolbar control '+selector);await b.click();
  }
  const originalIds=new Set(((await state()).p.nspDataControls||[]).map(c=>c.id));await actualTool('[data-nsp-add-control="logo"]');
  const control=await awaitValue(async()=>((await state()).p.nspDataControls||[]).find(c=>c.type==='logo'&&!originalIds.has(c.id)),'new portfolio logo control');
  assert.equal(control.name,'Hotel Logos');
  const panel=editor.locator('[data-nsp-control-properties]').filter({visible:true}).first();
  const props=editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first();
  async function ensurePanel(){
   if(!await panel.isVisible()){if(!await props.isVisible())await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await props.click();}
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
   await panel.waitFor();
  }
  async function choose(scope,attr,label,value){
   const orig=scope.locator(attr).first();await orig.waitFor({state:'attached'});
   if(await orig.inputValue()===value)return;
   const ant=scope.locator(attr+' + .pb-ant-island').getByRole('combobox').first();
   if(await ant.isVisible()){
    await ant.press('ArrowDown');
    const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:label}).last();await option.waitFor();
    const b=await option.boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
   }else{
    const direct=scope.locator(attr+':visible').first();
    if(await direct.count())await direct.selectOption({label});
    else{
     const el=await mirror(attr);assert(el,'real mirrored select '+attr);
     const rr=await el.boundingBox();assert(rr);await page.mouse.click(rr.x+rr.width/2,rr.y+rr.height/2);
     await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:label}).last().click();
    }
   }
   await wait(180);const reading=scope.locator(attr).first();if(await reading.count())assert.equal(await reading.inputValue(),value,attr);
  }
  const named='RR164 مجموعه لوگوی دو نسخه';
  const getC=async()=>((await state()).p.nspDataControls||[]).find(c=>c.id===control.id);
  await ensurePanel();
  const nm=panel.getByRole('textbox',{name:'Name',exact:true}).filter({visible:true}).first();
  if(await nm.count()){await nm.fill(named);await nm.press('Tab');}
  else{const n=panel.locator('input:visible').first();await n.fill(named);await n.press('Tab');}
  await awaitValue(async()=>(await getC()).name===named,'new collection name persisted');
  await ensurePanel();await shot('named-real-logo-control-properties');
  const names=['RR164 قرمز','RR164 آبی'];
  for(const [j,v] of names.entries()){
    await ensurePanel();const inp=panel.locator('[data-nsp-entry-title] + .pb-ant-island input:visible,[data-nsp-entry-title]:visible').first();
    await inp.waitFor();await inp.fill(v);await panel.getByRole('button',{name:'+ افزودن',exact:true}).filter({visible:true}).first().click();
    const made=await awaitValue(async()=>(await getC()).entries.find(e=>e.name===v),'actual entry '+v);assert(made.id);assets[j].variant=made.id;
    await ensurePanel();const entry=panel.locator('[data-nsp-entry="'+made.id+'"]').first();await entry.waitFor();
    await choose(entry,'[data-nsp-entry-field="assetId"]',assets[j].name,assets[j].id);
    await awaitValue(async()=>(await getC()).entries.find(e=>e.id===made.id&&e.assetId===assets[j].id),'actual asset assignment '+v);
    await ensurePanel();await shot('persisted-variant-'+j+'-uses-real-library-image');
  }
  await actualTool('[data-v13-action="add"][data-v13-type="image"]');
  const image=await awaitValue(async()=>(await state()).doc.visualObjects.find(o=>o.type==='image'),'insert actual image');
  const live=()=>doc.locator('[data-v13-surface] [data-v13-object-id="'+image.id+'"]:visible').first();
  const orient=async()=>{const l=live();await l.waitFor();await l.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));if(!await l.evaluate(n=>n.classList.contains('v13-is-selected'))){
   const point=await l.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return{x,y,id:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(point.id,image.id);await page.mouse.click(point.x,point.y);await l.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));}
  };
  const inspector=async()=>{
    await orient();const special=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();if(!await special.isVisible())await props.click();
    const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
    const original=editor.locator('[data-nsp-image-source]').first();
    const visibleSource=editor.locator('[data-nsp-image-source] + .pb-ant-island,[data-nsp-image-source]:visible').first();
    if(!await visibleSource.isVisible())await special.click();
    await original.waitFor({state:'attached'});
  };
  const pic=async(j,label)=>{
    const hit=live().locator('img,svg image').first();await hit.waitFor();
    await live().evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    const decoded=await hit.evaluate(async x=>{
      const src=x.getAttribute('src')||x.getAttribute('href');const image=new Image();image.src=src;await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const paint=c.getContext('2d');paint.drawImage(image,0,0);return {size:[c.width,c.height],rgba:[...paint.getImageData(12,12,1,1).data]};});
    assert.deepEqual(decoded,{size:[64,32],rgba:assets[j].color});await shot(label);return decoded;
  };
  await inspector();await choose(editor,'[data-nsp-image-source]','Data Control','control');
  const linked=await awaitValue(async()=>{const o=(await state()).doc.visualObjects.find(x=>x.id===image.id);return o?.nspBinding?.controlId===control.id&&o;},'real logo control binding');
  assert.deepEqual(linked.nspBinding,{kind:'logo',controlId:control.id,variantId:assets[0].variant});
  r.first=await pic(0,'first-variant-bound-red-pixels');
  await inspector();await choose(editor,'[data-nsp-image-variant]',names[1],assets[1].variant);
  const verify=async()=>{const o=(await state()).doc.visualObjects.find(o=>o.id===image.id);assert.deepEqual(o.nspBinding,{kind:'logo',controlId:control.id,variantId:assets[1].variant});for(const k of ['src','image','dataUrl','assetId'])assert(!o[k],k);assert.deepEqual([o.x,o.y,o.w,o.h],[linked.x,linked.y,linked.w,linked.h]);return o;};
  await awaitValue(async()=>(await state()).doc.visualObjects.find(o=>o.id===image.id)?.nspBinding?.variantId===assets[1].variant,'real variant switch');
  r.switched=await pic(1,'real-variant-switch-blue-pixels');await verify();
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();const boundExpected=await verify();r.reloaded=await pic(1,'reloaded-exact-blue-variant-binding');
  const finalC=await getC();assert.deepEqual(finalC.entries.map(o=>[o.id,o.assetId]),assets.map(a=>[a.variant,a.id]));const finalState=await state();
  await ctx.close();page=null;await stop();
  const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const wsDb=db2.prepare('SELECT Payload,Revision FROM PB_Workspace WHERE Id=1').get(),agg=JSON.parse(wsDb.Payload),p=agg.portfolios.find(q=>q.id===pfId);assert.deepEqual(p.nspDataControls.find(c=>c.id===control.id),finalC);
  const pg=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(pg);const docDb=pg.PagePayload?JSON.parse(pg.PagePayload):p.pages.find(q=>q.id===pid);
  assert.deepEqual(docDb.visualObjects.find(q=>q.id===image.id),boundExpected);assert.equal(Number(wsDb.Revision),finalState.w.revision);db2.close();
  r.verified={definition:finalC,links:assets.map(({name,id,variant,sha256})=>({name,id,variant,sha256})),binding:boundExpected.nspBinding,sqliteExact:true};r.network=logs;
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'logo-control-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
