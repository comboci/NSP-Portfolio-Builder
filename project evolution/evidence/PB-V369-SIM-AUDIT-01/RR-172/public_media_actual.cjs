'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-172',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr172-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const until=async(fn,label)=>{for(let i=0;i<95;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
 const a='RR172 Public Source', b='RR172 Public Target', n='rr172-public-photo.png',label='rr172-public-renamed.png',p=path.join(out,n);
 const baseline=await state(), privateOwner=baseline.m.projectWorkspaces.find(x=>(x.data.imageAlbums||[]).some(y=>y.id==='rr171-owner-private-album'));assert(privateOwner&&privateOwner.id!==id);
 const privately=privateOwner.data.imageLibrary.filter(x=>x.name.startsWith('rr171-'));assert.equal(privately.length,4);
 const witness=privately.find(x=>x.name==='rr171-same-name.png'&&x.width===53);assert(witness);
 const publicBytes=fs.readFileSync(path.join(lab,'output/RR-171/fixtures/red/rr171-same-name.png'));assert.equal(digest(publicBytes),witness.hash);fs.writeFileSync(p,publicBytes);
 const content=page.locator('.pb-content'),writes=[];page.on('response',r=>{if(new URL(r.url()).origin===url&&r.request().method()!=='GET')writes.push([r.request().method(),new URL(r.url()).pathname,r.status()]);});
 async function library(){
  const h=content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});
  if(!await h.isVisible()){
   const u=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();
   if(!await u.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await u.click();
  }
  await h.waitFor();
 }
 const nameButton=s=>content.locator('button').filter({hasText:s}).first();
 const action=s=>content.getByRole('button',{name:s?new RegExp('عملیات پوشه '+s):'عملیات کتابخانه تصاویر'}).first();
 const actionButton=s=>page.locator('button').filter({hasText:s}).filter({visible:true}).last();
 const album=async s=>(await state()).m.globalImageAlbums.find(x=>x.name===s);
 await library();
 async function promptAction(trigger,value,photo){
  let handler;
  const handled=new Promise(resolve=>{handler=async d=>{assert.equal(d.type(),'prompt');(r.nativePrompts??=[]).push({message:d.message(),value});await d.accept(value);resolve(true);};page.once('dialog',handler);});
  await shot(photo+'-trigger');await trigger.click();
  if(await Promise.race([handled,wait(300).then(()=>false)]))return;
  page.off('dialog',handler);
  const q=page.getByRole('dialog',{name:'ورود مقدار',exact:true}).filter({visible:true}).last();
  await q.getByRole('textbox').fill(value);await shot(photo);await q.getByRole('button',{name:'تأیید',exact:true}).click();
 }
 async function create(s){
  await action('').click();await promptAction(actionButton(/^پوشه جدید$/),s,'new-public-album-'+(s===a?'source':'target'));
  const f=await until(()=>album(s),'public album receipt '+s);assert.deepEqual(f.imageIds,[]);assert(!(await state()).m.imageAlbums.some(z=>z.name===s));return f.id;
 }
 const ids={source:await create(a),target:await create(b)};
 await nameButton(a).click();
 async function upload(photo){
  await action(a).click();const [q]=await Promise.all([page.waitForEvent('filechooser'),actionButton(/^افزودن تصویر$/).click()]);assert(q.isMultiple());
  await q.setFiles(p);const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true}).last();await confirm.waitFor();
  assert((await confirm.innerText()).includes('مشترک'));await shot(photo);await confirm.getByRole('button',{name:'تأیید',exact:true}).click();await confirm.waitFor({state:'hidden'});
 }
 await upload('01-explicit-public-confirmation');
 const asset=await until(async()=>{const x=(await state()).m.globalImageLibrary.find(z=>z.name===n);return x&&(await album(a)).imageIds.includes(x.id)&&x;},'actual public asset and source metadata');
 assert(asset.public);assert.notEqual(asset.id,witness.id);assert.equal(asset.hash,witness.hash);assert.equal(digest(Buffer.from(asset.src.split(',')[1],'base64')),witness.hash);
 await content.getByRole('button',{name:'پیش‌نمایش تصویر '+n,exact:true}).waitFor();await shot('02-public-import-src-same-hash-distinct-id');
 const rev=(await state()).w.revision;await upload('03-explicit-duplicate-public-confirmation');await wait(650);
 assert.equal((await state()).w.revision,rev);assert.equal((await state()).m.globalImageLibrary.filter(z=>z.hash===asset.hash).length,1);
 await promptAction(content.locator('button').filter({hasText:/^تغییر نام تصویر عمومی$/}).first(),label,'rename-public-original');
 await until(async()=> (await state()).m.globalImageLibrary.some(x=>x.id===asset.id&&x.name===label&&x.hash===witness.hash),'public rename exact unchanged original');
 await content.getByRole('button',{name:'پیش‌نمایش تصویر '+label,exact:true}).waitFor();await shot('04-public-rename-preserves-original');
 await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();
 const sameRevision=(await state()).w.revision;await action(a).click();
 assert(!await actionButton(/^انتقال تصاویر انتخاب‌شده به این پوشه$/).isVisible());
 await page.keyboard.press('Escape');assert.equal((await state()).w.revision,sameRevision);
 await action(b).click();const move=actionButton(/^انتقال تصاویر انتخاب‌شده به این پوشه$/);
 assert(await actionButton(/^افزودن تصاویر انتخاب‌شده به این پوشه$/).isVisible());
 r.moveOffered=await move.isVisible();
 await shot('05-destination-actions');
 if(r.moveOffered){
   const before=(await state()).w.revision;await move.click();
   const moved=await until(async()=>!((await album(a)).imageIds.includes(asset.id))&&(await album(b)).imageIds.includes(asset.id),'atomic move removes only source membership and adds target');
   assert(moved);assert.equal((await state()).w.revision,before+1);assert.deepEqual((await album(a)).imageIds,[]);assert.deepEqual((await album(b)).imageIds,[asset.id]);
   await shot('06-atomic-move-target-public');
 }else{
   const copy=actionButton(/^افزودن تصاویر انتخاب‌شده به این پوشه$/);await copy.waitFor();await copy.click();
   await until(async()=> (await album(b)).imageIds.includes(asset.id),'existing destination membership copies');
   assert.deepEqual((await album(a)).imageIds,[asset.id]);assert.deepEqual((await album(b)).imageIds,[asset.id]);await shot('06-observed-copy-not-move');
 }
 await nameButton(a).click();
 assert.equal(await content.getByRole('button',{name:'پیش‌نمایش تصویر '+label,exact:true}).count(),r.moveOffered?0:1);
 await shot('07-source-membership-after-command');
 await page.reload({waitUntil:'domcontentloaded'});await library();await nameButton(b).click();
 await content.getByRole('button',{name:'پیش‌نمایش تصویر '+label,exact:true}).waitFor();await shot('08-public-target-reload');
 const side=page.locator('.pb-sidebar'), fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
 if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();
 await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
 const row=page.locator('.pb-content tr[data-row-key="'+privateOwner.id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
 await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();
 await editor.waitFor();await until(async()=>(await state()).m.activeWorkspaceId===privateOwner.id,'switched to original private project using real UI');
 await library();await nameButton(b).click();await content.getByRole('button',{name:'پیش‌نمایش تصویر '+label,exact:true}).waitFor();await shot('09-public-visible-second-project');
 await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();
 const crossRevision=(await state()).w.revision;await action('RR171 Private Owner Album').click();
 assert(!await actionButton(/^انتقال تصاویر انتخاب‌شده به این پوشه$/).isVisible());await shot('09a-cross-scope-move-not-offered');await page.keyboard.press('Escape');
 assert.equal((await state()).w.revision,crossRevision);r.negativeMove={sameAlbumNoAction:true,crossScopeNoAction:true,noRevisionChange:true};
 await nameButton('RR171 Private Owner Album').click();const previews=content.locator('img[alt^="rr171-"]');await until(async()=>await previews.count()===4,'private originals still visible only in private album');await shot('10-private-album-originals-unchanged');
 const end=await state();
 assert.deepEqual(end.m.imageLibrary.filter(x=>x.name.startsWith('rr171-')),privately);
 assert.equal(end.m.globalImageLibrary.length,(baseline.m.globalImageLibrary||[]).length+1);
 for(const x of privately.filter(z=>z.id!==witness.id))assert(!end.m.globalImageLibrary.some(z=>z.hash===x.hash));
 assert(end.m.projectWorkspaces.find(z=>z.id===id).data.imageLibrary.every(z=>!z.name.startsWith('rr171-')));
 const db2=new DatabaseSync(file,{readOnly:true}),stored=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload),saved=stored.globalImageLibrary.find(x=>x.id===asset.id);
 assert.equal(saved.src.$nspStoredImageV3,witness.hash);assert.equal(saved.name,label);
 assert.equal(db2.prepare('SELECT count(*) AS n FROM PB_Asset WHERE Sha256=?').get(witness.hash).n,1);
 for(const x of [a,b])assert.deepEqual(stored.globalImageAlbums.find(k=>k.name===x).imageIds,(await album(x)).imageIds);
 assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(errors,[]);r.sqlite={assetRowsAtDigest:1,privateOriginalCount:4,integrity:'ok',foreignKeyViolations:0};
 r.public={id:asset.id,hash:asset.hash,renamed:label,unrelatedPrivateCount:3,duplicateRevision:rev,source:(await album(a)).imageIds,target:(await album(b)).imageIds};r.writes=writes;r.status=r.moveOffered?'PASS':'FAIL';
 if(!r.moveOffered){r.error='The actual Image Library offered copy/add to destination, but no verified move preserving the source album and removing only its membership.';process.exitCode=1;}
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,public:r.public}));}
})();
