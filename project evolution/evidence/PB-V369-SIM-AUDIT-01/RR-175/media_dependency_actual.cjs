'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-175',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr175-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const asset=(await state()).m.imageLibrary.find(x=>x.name==='rr171-photo.jpg');assert(asset&&asset.type==='image/jpeg');
 const content=page.locator('.pb-content');
 const tool=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();
 const mirror=async selector=>(await content.evaluateHandle((root,s)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>n.getClientRects().length&&!n.disabled&&n.__portfolioOriginal?.matches(s)),selector)).asElement();
 await tool.click();const ins=await until(()=>mirror('[data-v13-action="add"][data-v13-type="image"]'),'real Image toolbox');
 await ins.click();
 const owned=async()=>{const {m}=await state();return m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);};
 const object=await until(async()=> (await owned()).visualObjects.find(x=>x.type==='image'),'actual blank image object');
 const objectData=async()=> (await owned()).visualObjects.find(x=>x.id===object.id);
 const element=()=>doc.locator('[data-v13-object-id="'+object.id+'"]:visible').first();
 await element().waitFor();await element().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('01-inserted-image-object');
 async function inspect(){
   const n=element();await n.waitFor();await n.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));
   if(!await n.evaluate(x=>x.classList.contains('v13-is-selected'))){
      const hit=await n.evaluate(x=>{const b=x.getBoundingClientRect(),y=b.y+b.height/2,z=b.x+b.width/2;return {x:z,y,id:x.getRootNode().elementFromPoint(z,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(hit.id,object.id);await page.mouse.click(hit.x,hit.y);
   }
   const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
   if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
   if(!await mirror('[data-v13-action="choose-object-image"]'))await sub.click();
 }
 await inspect();const choose=await until(()=>mirror('[data-v13-action="choose-object-image"]'),'real image selector');await choose.click();
 const dialog=page.getByRole('dialog',{name:'انتخاب تصویر',exact:true}).filter({visible:true}).last();await dialog.waitFor();
 const card=dialog.getByRole('button',{name:asset.name,exact:true}).first();await card.waitFor();await shot('02-picker-offers-exact-original');
 await card.click();await until(async()=> (await objectData())?.assetId===asset.id,'bound same private asset');
 const rendering=element().locator('img,svg image').first();await rendering.waitFor();
 const actual=await rendering.evaluate(async (node)=>{const n=new Image();n.src=node.getAttribute('src')||node.getAttribute('href');await n.decode();return [n.naturalWidth,n.naturalHeight];});assert.deepEqual(actual,[asset.width,asset.height]);await shot('03-object-bound-real-image');
 const lib=async()=>{
  const h=content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});
  if(!await h.isVisible()){
   const menu=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await menu.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await menu.click();
   const saving=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).last();
   await Promise.race([saving.waitFor(),h.waitFor()]);
   if(await saving.isVisible()){await shot('03a-save-before-leaving-image-editor');await saving.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();await saving.waitFor({state:'hidden'});}
  }await h.waitFor();
  const privateAlbum=content.locator('button').filter({hasText:'RR171 Private Owner Album'}).first();await privateAlbum.click();
  const filter=content.getByPlaceholder('نام تصویر').first();await filter.fill(asset.name);
  const matching=content.getByRole('button',{name:'پیش‌نمایش تصویر '+asset.name,exact:true});await matching.first().waitFor();assert.equal(await matching.count(),1);
 };
 const goBack=async()=>{await page.goBack({waitUntil:'domcontentloaded'});await doc.waitFor();};
 async function removal(name,goal){
  const before=await state();assert(before.m.imageLibrary.some(x=>x.id===asset.id));
  await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();
  const remove=content.locator('button').filter({hasText:/حذف انتخاب/}).first();assert.match(await remove.textContent(),/\(1\)/);
  await remove.click();
  const notice=page.locator('.ant-popconfirm:visible,.ant-popover:visible,[role="dialog"]:visible').filter({hasText:/1 تصویر.*حذف/}).last();
  await notice.waitFor();await shot(name+'-confirmation');
  if(goal==='cancel'){
   await notice.getByRole('button',{name:/^انصراف$/}).first().click();await notice.waitFor({state:'hidden'});
   const now=await state();assert.equal(now.w.revision,before.w.revision);assert(now.m.imageLibrary.some(x=>x.id===asset.id));await shot(name+'-cancelled-no-removal');return{outcome:'cancel',writes:0};
  }
  let alerts=[];
  for(let j=0;j<65;j++){
   const toast=page.locator('.ant-message-notice:visible,.ant-notification-notice:visible,[role="alert"]:visible').filter({hasText:/استفاده/}).last();
   if(await toast.isVisible()){alerts.push(await toast.innerText());await shot(name+'-blocked-by-reference');break;}
   if(!(await state()).m.imageLibrary.some(x=>x.id===asset.id))break;
   if(await notice.isVisible()){
    const ok=notice.getByRole('button',{name:/^(حذف|تأیید)$/}).last();if(await ok.isVisible())await ok.click();
   }
   await wait(100);
  }
  const end=await state(),kept=end.m.imageLibrary.some(x=>x.id===asset.id),delta=end.w.revision-before.w.revision;
  if(goal==='blocked'){assert(kept&&alerts.length&&delta===0,JSON.stringify({kept,alerts,delta}));}
  else{assert(!kept&&delta===1,JSON.stringify({kept,alerts,delta}));await shot(name+'-now-safe-source-record-removed');}
  return{outcome:kept?'blocked':'removed',alerts,writes:delta};
 }
 await lib();r.blocked=await removal('04-active-image','blocked');
 assert.equal((await objectData()).assetId,asset.id);await goBack();await rendering.waitFor();await shot('05-object-render-intact-after-refused-delete');
 await inspect();const clear=await until(()=>mirror('[data-v13-action="clear-object-image"]'),'visible Clear Image');await clear.click();
 const empty=await until(async()=>{const x=await objectData();return x&&!x.assetId&&x;},'actual image unbound but object exists');
 assert.deepEqual([empty.id,empty.type,empty.w,empty.h],[object.id,'image',object.w,object.h]);for(const k of ['assetId','src','image','dataUrl','imageFileName'])assert(!empty[k],k);
 await shot('06-unbound-original-object-still-valid');
 await page.reload({waitUntil:'domcontentloaded'});await element().waitFor();assert(!(await objectData()).assetId);
 await lib();r.cancel=await removal('07-unbound-cancel','cancel');
 await lib();r.deleted=await removal('08-unbound-confirm','delete');
 const final=await state();assert(!final.m.imageLibrary.some(x=>x.id===asset.id));assert.deepEqual(await objectData(),empty);
 r.orphanAlbumMemberships=final.m.imageAlbums.filter(x=>x.imageIds.includes(asset.id)).map(x=>x.id);
 const db2=new DatabaseSync(file,{readOnly:true});const scoped=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(scoped);
 const workspace=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 const saved=scoped.PagePayload?JSON.parse(scoped.PagePayload):workspace.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);
 assert.deepEqual(saved.visualObjects.find(x=>x.id===object.id),empty);
 assert(!workspace.imageLibrary.some(x=>x.id===asset.id));
 const img=db2.prepare('SELECT MediaType,Bytes FROM PB_Asset WHERE Sha256=?').get(asset.hash);
 // Inline object-catalog removal does not itself authorize a physical garbage collection.
 assert.deepEqual([img.MediaType,img.Bytes],[asset.type,asset.size]);assert.equal(digest(fs.readFileSync(path.join(data,'assets',asset.hash.slice(0,2),asset.hash+'.jpg'))),asset.hash);
 assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 await goBack();await element().waitFor();assert.equal(await rendering.count(),0);await shot('09-unbound-object-remains-after-final-removal');
 assert.deepEqual(errors,[]);r.status='PASS';r.proof={objectId:object.id,assetId:asset.id,hash:asset.hash,physicalBytesPreserved:true,sqliteIntegrity:'ok',foreignKeyViolations:0};
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,proof:r.proof,orphanAlbumMemberships:r.orphanAlbumMemberships}));}
})();
