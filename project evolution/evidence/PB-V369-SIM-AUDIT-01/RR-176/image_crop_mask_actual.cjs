'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-176',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr176-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  // Clone all referenced small fixture blobs, checking exact digest before copying.
  const sourceAssets=path.join(path.dirname(path.dirname(seed)),'assets'),digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
  for(const k of fs.readdirSync(sourceAssets)){assert(/^[a-f0-9]{2}$/.test(k));fs.mkdirSync(path.join(data,'assets',k));for(const f of fs.readdirSync(path.join(sourceAssets,k))){assert(/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(f));const bytes=fs.readFileSync(path.join(sourceAssets,k,f));assert.equal(digest(bytes),f.split('.')[0]);fs.writeFileSync(path.join(data,'assets',k,f),bytes);}}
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
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert(original.pages.length>0);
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
 const state=async()=>{const w=await json('/api/v1/workspace');return{w,m:JSON.parse(w.payload)}};
 const until=async(fn,label)=>{for(let i=0;i<95;i++){const x=await fn();if(x)return x;await wait(90);}throw Error(label);};
 const mine=(await state()).m.imageLibrary.filter(x=>x.name==='rr171-same-name.png').sort((a,b)=>a.width-b.width);assert.equal(mine.length,2);assert.notEqual(mine[0].hash,mine[1].hash);
 const content=page.locator('.pb-content');
 const mirror=async selector=>(await content.evaluateHandle((root,s)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>n.getClientRects().length&&!n.disabled&&n.__portfolioOriginal?.matches(s)),selector)).asElement();
 await editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first().click();
 await (await until(()=>mirror('[data-v13-action="add"][data-v13-type="image"]'),'real Image tool')).click();
 const owned=async()=> (await state()).m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);
 const obj=await until(async()=> (await owned()).visualObjects.find(x=>x.type==='image'),'persisted inserted image');
 const current=async()=> (await owned()).visualObjects.find(x=>x.id===obj.id);
 const live=()=>doc.locator('[data-v13-object-id="'+obj.id+'"]:visible').first();
 async function selectProps(){
  const n=live();await n.waitFor();await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'center'}));
  if(!await n.evaluate(x=>x.classList.contains('v13-is-selected'))){
    const hit=await n.evaluate(x=>{const b=x.getBoundingClientRect(),y=b.y+b.height/2,z=b.x+b.width/2;return {x:z,y,id:x.getRootNode().elementFromPoint(z,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(hit.id,obj.id);await page.mouse.click(hit.x,hit.y);
  }
  const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  if(!await mirror('[data-v13-action="choose-object-image"]'))await sub.click();
 }
 async function bind(a,shotName){
  await selectProps();await (await until(()=>mirror('[data-v13-action="choose-object-image"]'),'visible source button')).click();
  const chooser=page.getByRole('dialog',{name:'انتخاب تصویر',exact:true}).filter({visible:true}).last();await chooser.waitFor();
  const image=chooser.locator('button[data-v222-pick-image="'+a.id+'"]').first();
  if(!await image.isVisible()){const folder=chooser.locator('button').filter({hasText:'RR173 Selected Assets'}).first();await folder.waitFor();await folder.click();}
  await image.waitFor();await shot(shotName+'-picker');await image.click();
  await until(async()=> (await current()).assetId===a.id,'exact selected source identity');await shot(shotName+'-canvas');
 }
 const parse=async()=> JSON.parse((await current()).imageEdit||'{}');
 const shapeInput='label:text-is("شکل ماسک") + select';
 const shape=()=>editor.locator(shapeInput+' + .pb-ant-island').getByRole('combobox').first();
 async function setShape(value,translated){
  await selectProps();const ant=shape(value);
  if(await ant.isVisible()){
    await ant.press('ArrowDown');const opt=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(translated)+']').last();await opt.waitFor();
    const p=await opt.boundingBox();assert(p);await page.mouse.click(p.x+p.width/2,p.y+p.height/2);
  }else{
    const native=editor.locator(shapeInput+':visible').first();await native.selectOption(value);
  }
  await until(async()=> (await parse()).shape===value,'saved actual mask '+value);
 }
 const nfield=(attr)=>editor.locator(attr+' + .pb-ant-island input:visible,'+attr+':visible').first();
 async function number(attr,v){const f=nfield(attr);await f.waitFor();await f.fill(String(v));await f.press('Tab');}
 async function adjust(k,v){
  await selectProps();
  const labels={zoom:'بزرگ‌نمایی',x:'موقعیت افقی',y:'موقعیت عمودی'};
  const f=editor.locator('label').filter({hasText:labels[k]}).locator('input:visible').first();
  await f.waitFor();await f.fill(String(v));await f.press('Tab');
  await until(async()=> (await parse())[k]===v,'saved real transform '+k);
 }
 const signature=async n=>{
   const svg=n.locator('svg[role="img"]:has(image)').first();await svg.waitFor({state:'attached'});
   return svg.evaluate(x=>{const y=x.querySelector('image'),clip=x.querySelector('clipPath rect'),outer=x.parentElement;
    return {clipMask:outer.style.clipPath,zoom:x.style.transform,origin:x.style.transformOrigin,view:x.getAttribute('viewBox'),clip:[Number(clip?.getAttribute('width')),Number(clip?.getAttribute('height'))],image:[Number(y.getAttribute('width')),Number(y.getAttribute('height')),Number(y.getAttribute('x')),Number(y.getAttribute('y'))],href:y.getAttribute('href')};});
 };
 const near=(a,b)=>Math.abs(a-b)<.001;
 async function testFrame(a,form){
   const k=await signature(live()),selected=await current();
   assert(k.href.startsWith('data:image/png;base64,'));assert.equal(digest(Buffer.from(k.href.split(',')[1],'base64')),a.hash);
   assert.equal(k.view,'0 0 '+selected.w+' '+selected.h);
   assert(k.clip.every((x,i)=>near(x,([a.width*.7,a.height*.6])[i])),JSON.stringify(k));
   assert(k.image.every((x,i)=>near(x,([a.width,a.height,-a.width*.1,-a.height*.2])[i])),JSON.stringify(k));
   assert.equal(k.zoom,'scale(1.4)');assert.equal(k.origin,'30% 65%');
   if(form==='circle')assert(k.clipMask.includes('circle'),k.clipMask);else assert(!/circle|ellipse/.test(k.clipMask),k.clipMask);
   return {...k,hrefHash:a.hash,href:undefined};
 }
 await bind(mine[0],'01-first-exact-asset');
 await selectProps();
 const details=editor.locator('[data-ge08-panel]').first(),hdr=details.locator('summary').first();await hdr.waitFor();
 if(!await details.evaluate(x=>x.open))await hdr.click();
 for(const [k,v] of [['cropW',70],['cropH',60],['cropX',10],['cropY',20]])await number('[data-ge08-field="'+k+'"]',v);
 await shot('02-exact-typed-crop-geometry');
 const apply=editor.getByText('اعمال غیرمخرب',{exact:true}).filter({visible:true}).first();await apply.click();
 const cropped=await until(async()=>{const e=await parse();return e.cropX===10&&e.cropY===20&&e.cropW===70&&e.cropH===60&&e;},'real crop X/Y/W/H save');
 r.exactCrop=cropped;await adjust('zoom',1.4);await adjust('x',30);await adjust('y',65);
 assert.equal((await parse()).shape,'rectangle');r.rectangle=await testFrame(mine[0],'rectangle');await shot('03-rectangle-crop-zoom-origin');
 // Print each real state from the genuine preview/standalone bridge.
 async function print(name,asset,expected){
   await page.evaluate(()=>{window.__rr176Prints=0;window.print=()=>window.__rr176Prints++;});
   const preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
   if(!await preview.isVisible())await page.locator('.pb-content summary[aria-label="منوی اصلی"]').first().click();
   await preview.click();const d=page.getByRole('dialog').filter({visible:true}).last();await d.waitFor();
   const previewItem=d.locator('[data-v13-object-id="'+obj.id+'"]').first();await previewItem.scrollIntoViewIfNeeded();
   const sig=await signature(previewItem);assert.equal(digest(Buffer.from(sig.href.split(',')[1],'base64')),asset.hash);assert.deepEqual({...sig,hrefHash:asset.hash,href:undefined},expected);await shot(name+'-preview');
   await d.getByRole('button',{name:/چاپ.*PDF/}).first().click();
   for(let i=0;i<75&&(await page.evaluate(()=>window.__rr176Prints))===0;i++){const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await ask.isVisible())await ask.getByRole('button',{name:'تأیید',exact:true}).click();await wait(100);}
   assert.equal(await page.evaluate(()=>window.__rr176Prints),1);
   const snap=page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print');await snap.waitFor({state:'attached'});
   const p=await signature(snap.locator('[data-v13-object-id="'+obj.id+'"]').first());
   assert.equal(digest(Buffer.from(p.href.split(',')[1],'base64')),asset.hash);assert.deepEqual({...p,hrefHash:asset.hash,href:undefined},expected);
   await page.pdf({path:path.join(out,name+'.pdf'),preferCSSPageSize:true,printBackground:true});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   const close=d.getByRole('button',{name:/بستن|Close/}).filter({visible:true}).first();if(await close.isVisible())await close.click();else await page.keyboard.press('Escape');
   return {...p,hrefHash:asset.hash,href:undefined};
 }
 r.printRectangle=await print('04-rectangle-red',mine[0],r.rectangle);
 await setShape('circle','دایره');r.circle=await testFrame(mine[0],'circle');await shot('05-circle-crop-zoom-origin');
 r.printCircle=await print('06-circle-red',mine[0],r.circle);
 const beforeReplace=await current();
 await bind(mine[1],'07-replacement-second-original');
 const afterReplace=await current();assert.equal(afterReplace.imageEdit,beforeReplace.imageEdit);assert.deepEqual([afterReplace.x,afterReplace.y,afterReplace.w,afterReplace.h],[beforeReplace.x,beforeReplace.y,beforeReplace.w,beforeReplace.h]);
 r.replaced=await testFrame(mine[1],'circle');r.printReplacement=await print('08-circle-blue',mine[1],r.replaced);
 await selectProps();
 const undo=page.getByRole('button',{name:/واگرد.*Ctrl/}).filter({visible:true}).first();await undo.waitFor();await undo.click();
 await until(async()=> (await current()).assetId===mine[0].id,'actual Undo restores prior identical crop/mask on old source');
 assert.deepEqual(await testFrame(mine[0],'circle'),r.circle);await shot('09-undo-prior-source-same-mask');
 const redo=page.getByRole('button',{name:/Redo.*Ctrl/}).filter({visible:true}).first();await redo.waitFor();await redo.scrollIntoViewIfNeeded();
 await live().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await page.evaluate(()=>window.scrollBy(0,-150));
 const tap=await redo.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,root=n.getRootNode();const active=root.querySelector('.v287-page-slot[data-v287-active=true]'),sv=active?.closest('.v13-canvas-scroll');const a=active?.getBoundingClientRect(),v=sv?.getBoundingClientRect();return {x,y,hit:root.elementFromPoint(x,y)?.closest('button')===n,active:a&&v&&a.top<v.bottom&&a.bottom>v.top};});
 assert(tap.hit&&tap.active,JSON.stringify(tap));await page.mouse.click(tap.x,tap.y);
 await until(async()=> (await current()).assetId===mine[1].id,'actual Redo restores replacement without edits');
 assert.deepEqual(await testFrame(mine[1],'circle'),r.replaced);await shot('10-redo-replacement-same-mask');
 await page.reload({waitUntil:'domcontentloaded'});await live().waitFor();assert.deepEqual(await testFrame(mine[1],'circle'),r.replaced);await shot('11-fresh-reload-exact-crop-mask');
 const db2=new DatabaseSync(file,{readOnly:true});const raw=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(row);
 const stored=row.PagePayload?JSON.parse(row.PagePayload):raw.portfolios.find(q=>q.id===pfId).pages.find(q=>q.id===pid);const s=stored.visualObjects.find(q=>q.id===obj.id);
 assert.deepEqual([s.assetId,s.imageEdit],[mine[1].id,afterReplace.imageEdit]);
 for(const x of mine){assert.equal(digest(fs.readFileSync(path.join(data,'assets',x.hash.slice(0,2),x.hash+'.png'))),x.hash);}
 assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(errors,[]);r.status='PASS';r.sources=mine.map(x=>({id:x.id,hash:x.hash,width:x.width,height:x.height}));r.page={id:pid,geom:[afterReplace.x,afterReplace.y,afterReplace.w,afterReplace.h]};r.sqlite={storedImageEdit:JSON.parse(s.imageEdit),integrity:'ok',foreignKeyViolations:0};
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,source:r.sources}));}
})();
