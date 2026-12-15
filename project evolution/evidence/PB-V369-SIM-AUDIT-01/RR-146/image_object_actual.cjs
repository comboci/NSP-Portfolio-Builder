'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-146',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr146-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const piece=async()=>{const ws=await json('/api/v1/workspace'),m=JSON.parse(ws.payload);return m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(x=>x.type==='image');};

  const shot=async n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  const content=page.locator('.pb-content'),main=content.locator('summary[aria-label="منوی اصلی"]').first();
  const libButton=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();
  if(!await libButton.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();
  await libButton.click();
  const lib=page.locator('.pb-content');await lib.getByRole('heading',{name:'کتابخانه تصاویر',exact:true}).filter({visible:true}).first().waitFor();
  await lib.getByRole('button',{name:'عملیات کتابخانه تصاویر',exact:true}).filter({visible:true}).first().click();
  const [upload]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'افزودن تصویر',exact:true}).filter({visible:true}).last().click()]);
  const assetNames=['rr146-checker-red.png','rr146-checker-blue.png'];
  await upload.setFiles(assetNames.map(n=>path.join(out,n)));
  const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});await ask.waitFor();await shot('image-import-confirmation');await ask.getByRole('button',{name:'تأیید',exact:true}).click();
  for(const n of assetNames)await lib.getByText(n,{exact:true}).filter({visible:true}).first().waitFor();
  await shot('image-local-library');
  await page.goBack({waitUntil:'domcontentloaded'}).catch(()=>{});
  await editor.waitFor();await doc.waitFor();await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first().click();
  const rendered=(name,value=null)=>content.evaluateHandle((root,[name,value])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{const o=el.__portfolioOriginal,d=o?.dataset;return d&&el.getClientRects().length&&!el.disabled&&(d.v13Property===name||d.v13Type===name||d.v13Action===name)&&(value===null||o.value===value);}),[name,value]);
  const [ins]=await Promise.all([put(),(await rendered('image')).asElement().click()]);assert.equal(ins.status(),200);
  const first=await piece();assert(first);const obj=doc.locator('[data-v13-object-id="'+first.id+'"]:visible');await obj.waitFor();await obj.scrollIntoViewIfNeeded();
  r.first=first;await shot('image-object-blank');
  const custom=content.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
  if(!await custom.isVisible())await content.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();await custom.click();
  const replace=async n=>{
   const pick=page.getByRole('dialog',{name:'انتخاب تصویر',exact:true}).filter({visible:true}).last();
   if(!await pick.isVisible()){
     const b=(await rendered('choose-object-image')).asElement();
     if(b){
     await b.evaluate(n=>{const root=n.getRootNode();root.__rr146clicks=[];root.addEventListener('click',e=>{const k=e.target.closest?.('button');if(k)root.__rr146clicks.push({target:k.textContent.trim(),legacy:k.dataset.v13Action,marked:k.hasAttribute('data-pb-visible-control'),trusted:e.isTrusted});},true);});
     await b.click();
     await wait(500);
     r.pickerProbe=await content.evaluate(n=>{const root=n.getRootNode();return {clicked:root.__rr146clicks,dialogs:[...root.querySelectorAll('[role=dialog],dialog,.v81-picker-backdrop')].map(d=>({aria:d.getAttribute('aria-label'),text:d.textContent.slice(0,170),show:!!d.getClientRects().length})),active:root.activeElement?.textContent?.slice(0,150)};});
    }
     else{await page.locator('.pb-content').getByText('رسانه',{exact:true}).filter({visible:true}).first().click();await page.getByRole('button',{name:/انتخاب تصویر از کتابخانه|انتخاب تصویر/,exact:false}).filter({visible:true}).first().click();}
   }
   const item=pick.getByRole('button',{name:n,exact:true});await item.waitFor();await shot(n.includes('red')?'image-picker-first-real':'image-picker-replacement-real');const key=await item.getAttribute('data-v222-pick-image');
   await item.click();for(let i=0;i<60&&(await piece()).assetId!==key;i++)await wait(100);
   assert.equal((await piece()).assetId,key);await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   const img=obj.locator('img,svg image').first();await img.waitFor();
   const actual=await img.evaluate(async element=>{const n=new Image();n.src=element.getAttribute('src')||element.getAttribute('href');await n.decode();const c=document.createElement('canvas');c.width=n.naturalWidth;c.height=n.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(n,0,0);return {dimensions:[n.naturalWidth,n.naturalHeight],color:Array.from(ctx.getImageData(12,12,1,1).data)};});
   assert.deepEqual(actual.dimensions,[64,32]);assert.deepEqual(actual.color,n.includes('red')?[194,41,69,255]:[29,112,181,255]);
   await shot(n.includes('red')?'image-original':'image-replacement');return {assetId:key,...actual};
  };
  r.initial=await replace(assetNames[0]);r.replacement=await replace(assetNames[1]);assert.notEqual(r.initial.assetId,r.replacement.assetId);
  const cancelPickerButton=(await rendered('choose-object-image')).asElement();assert(cancelPickerButton);await cancelPickerButton.click();
  const opened=page.getByRole('dialog',{name:'انتخاب تصویر',exact:true}).filter({visible:true}).last();await opened.waitFor();
  await page.keyboard.press('Escape');await opened.waitFor({state:'hidden'});assert.equal((await piece()).assetId,r.replacement.assetId);await shot('image-picker-escape-keeps-replacement');
  const props=content.getByText('عمومی',{exact:true}).filter({visible:true}).first();if(!await props.isVisible())await content.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();await props.click();
  const before=await piece(),lock=(await rendered('aspectRatioLocked')).asElement();assert(lock,'rendered aspect ratio control');await lock.click();
  for(let i=0;i<40&&!(await piece()).aspectRatioLocked;i++)await wait(100);assert.equal((await piece()).aspectRatioLocked,true);
  const wrapper=(await rendered('w')).asElement();const width=await wrapper.$('input')||wrapper;await width.fill(String(before.w+40));await width.press('Tab');for(let i=0;i<40&&(await piece()).w!==before.w+40;i++)await wait(100);
  const size=await piece();assert.equal(size.w,before.w+40);assert(Math.abs(size.w/size.h-before.w/before.h)<.03);
  r.size={before:[before.w,before.h],after:[size.w,size.h]};await shot('image-resized-ratio');await page.reload({waitUntil:'domcontentloaded'});await obj.waitFor();await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));assert.equal((await piece()).assetId,r.replacement.assetId);assert.equal((await piece()).w,260);await shot('image-replaced-resized-reloaded');const imgHandle=obj.locator('img,svg image').first();await imgHandle.waitFor();
  const hit=await obj.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};});await page.mouse.click(hit.x,hit.y);if(!await custom.isVisible())await content.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();await custom.click();
  const clear=page.getByRole('button',{name:'پاک‌کردن تصویر',exact:true}).filter({visible:true}).last();
  assert(await clear.isVisible(),'actual source clear control in the image inspector');
  await clear.scrollIntoViewIfNeeded();
  await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const clearHit=await clear.evaluate(n=>{const root=n.getRootNode(),b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
    root.__rr146clear=[];root.addEventListener('click',e=>{const k=e.target.closest?.('button');if(k)root.__rr146clear.push({label:k.textContent,legacy:k.dataset.v13Action,trusted:e.isTrusted});},true);
    return {x,y,hit:root.elementFromPoint(x,y)?.closest('button')===n};});assert(clearHit.hit);await shot('image-clear-control-before-click');
  await page.mouse.click(clearHit.x,clearHit.y);
  for(let i=0;i<40&&(await piece()).assetId;i++)await wait(100);
  r.clearProbe=await content.evaluate(n=>{const root=n.getRootNode();return {clicks:root.__rr146clear,body:root.querySelector('.pb-runtime-body').innerText.match(/(?:باید|نشد|نمی‌توان|قابل ویرایش)[^\n]{0,100}/g)?.slice(-10)};});
  assert(!(await piece()).assetId);
  await page.reload({waitUntil:'domcontentloaded'});await obj.waitFor();await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));const clean=await piece();for(const k of ['assetId','src','image','dataUrl','imageFileName'])assert(!clean[k],k);assert.equal(clean.w,size.w);assert.equal(clean.h,size.h);assert.equal(await obj.locator('img,svg image').count(),0);const w=JSON.parse((await json('/api/v1/workspace')).payload);assert([r.initial.assetId,r.replacement.assetId].every(id=>w.globalImageLibrary.some(a=>a.id===id)));r.clear={checkedReferenceFields:['assetId','src','image','dataUrl','imageFileName'],bothOriginalsRetained:true,geometryRetained:true,persistedAfterReload:true};await shot('image-clear-reloaded');
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE Id=?').get(pid);assert(row);
  const definition=JSON.parse(row.PagePayload),stored=definition.visualObjects?.find(o=>o.id===first.id);assert(stored,'object in authoritative PB_Page row');assert(!stored.assetId&&!stored.src&&!stored.image&&!stored.dataUrl&&!stored.imageFileName);assert.equal(stored.w,size.w);assert.equal(stored.h,size.h);r.sqlite={databaseProvider:health.databaseProvider,pageObjectInAuthoritativeRow:true,integrityCheck:'ok',foreignKeyViolations:0};db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'image-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
