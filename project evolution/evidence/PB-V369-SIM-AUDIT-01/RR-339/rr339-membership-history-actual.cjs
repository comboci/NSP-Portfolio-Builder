'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-339',process.argv[3]);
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr339-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const rootName='RR171 Private Owner Album',start=await state(), sc=start.m.activeWorkspaceId;
 const putState=(value,revision)=>fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:revision,payload:JSON.stringify(value)})});
 const initialRoot=start.m.imageAlbums.find(x=>x.name===rootName);assert(initialRoot&&initialRoot.imageIds.length===4);
 const initialImages=start.m.imageLibrary.filter(x=>x.name.startsWith('rr171-'));
 const seedNested={id:'rr339-nested-album',name:'RR339 Nested Membership',parentId:initialRoot.id,imageIds:[initialImages.find(a=>a.name==='rr171-graphic.webp').id,initialImages.find(a=>a.name==='rr171-same-name.png').id]};
 const seedOther={id:'rr339-unrelated-album',name:'RR339 Unrelated Membership',parentId:'',imageIds:[initialImages.find(a=>a.name==='rr171-same-name.png').id]};
 start.m.imageAlbums.push(seedNested,seedOther);const setup=await putState(start.m,start.w.revision);assert.equal(setup.status,200);
 await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();
 const other=start.m.projectWorkspaces.find(x=>x.data?.portfolios?.length);assert(other&&other.id!==sc);const otherIndex=start.m.projectWorkspaces.indexOf(other)+1;
 const originals=start.m.imageLibrary.filter(x=>x.name.startsWith('rr171-'));assert.equal(originals.length,4);
 const personal=originals.find(x=>x.name==='rr171-graphic.webp'),publicFile=originals.find(x=>x.name==='rr171-photo.jpg');
 assert(personal&&publicFile);assert(!start.m.globalImageLibrary.some(x=>x.hash===personal.hash||x.hash===publicFile.hash));assert(!other.data.imageLibrary.some(x=>x.hash===personal.hash||x.hash===publicFile.hash));
 const content=page.locator('.pb-content'),writes=[];
 page.on('response',r=>{if(new URL(r.url()).origin===url&&r.request().method()!=='GET')writes.push([r.request().method(),new URL(r.url()).pathname,r.status()]);});
 async function library(){
   const h=content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});
   if(!await h.isVisible()){
    const m=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await m.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await m.click();
   }await h.waitFor();
 }
 const search=()=>content.getByPlaceholder('نام تصویر').first();
 const preview=a=>content.getByRole('button',{name:'پیش‌نمایش تصویر '+a.name,exact:true}).first();
 async function find(a){await search().fill(a.name);await preview(a).waitFor();assert.equal(await content.locator('img[alt^="rr171-"]:visible').count(),1);}
 async function approve(photo,re){
   const q=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true}).last();await q.waitFor();const text=await q.innerText();assert.match(text,re);await shot(photo);
   await q.getByRole('button',{name:'تأیید',exact:true}).click();await q.waitFor({state:'hidden'});return text;
 }
 await library();await content.locator('button').filter({hasText:rootName}).first().click();
 await find(personal);await shot('01-private-original-before-grant');
 const share=content.locator('button').filter({hasText:/^اشتراک با پروژه دیگر$/}).filter({visible:true}).first();
 await share.click();
 const recipient=page.getByRole('dialog',{name:'ورود مقدار',exact:true}).filter({visible:true}).last();await recipient.waitFor();
 const text=await recipient.innerText();assert(text.includes(otherIndex+' — '+other.name));
 r.actualGrantPrompt={message:text,destinationIndex:otherIndex,destinationId:other.id};
 await recipient.getByRole('textbox').fill(String(otherIndex));await shot('01a-actual-select-synthetic-target-index');
 await recipient.getByRole('button',{name:'تأیید',exact:true}).click();await recipient.waitFor({state:'hidden'});
 const shared=await until(async()=> (await state()).m.projectWorkspaces.find(x=>x.id===other.id).data.imageLibrary.find(x=>x.sharedFrom===sc&&x.hash===personal.hash),'exact scoped grant persisted');
 assert.equal(shared.src,personal.src);assert.notEqual(shared.public,true);await shot('02-explicit-private-grant-confirmed');
 await find(publicFile);
 const publish=content.locator('button').filter({hasText:/^انتشار عمومی$/}).filter({visible:true}).first();await publish.click();
 r.explicitPublicConfirm=await approve('03-explicit-synthetic-publication',/عمومی/);
 const published=await until(async()=> (await state()).m.globalImageLibrary.find(x=>x.hash===publicFile.hash&&x.public===true),'separate public owner persisted');
 assert.notEqual(published.id,publicFile.id);assert.equal(published.src,publicFile.src);
 await shot('04-synthetic-publication-source-private-survives');
 const beforeDeletion=await state(),removedIds=new Set([personal.id,publicFile.id]);const memberMap=m=>m.imageAlbums.map(a=>[a.id,a.imageIds]);
 const expectedMembership=(deleted)=>beforeDeletion.m.imageAlbums.map(a=>[a.id,a.imageIds.filter(id=>!deleted.has(id))]);
 const getCounter=async name=>content.getByRole('button',{name:new RegExp(name)}).first().innerText();
 const snapshots=[beforeDeletion];const mutations=[];

 for(const [i,a] of [personal,publicFile].entries()){
   await find(a);await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();
   const remove=content.locator('button').filter({hasText:/حذف انتخاب/}).first();assert.match(await remove.textContent(),/\(1\)/);
   const revision=(await state()).w.revision;await remove.click();let prompts=0;
   for(let tick=0;tick<75&&(await state()).m.imageLibrary.some(x=>x.id===a.id);tick++){
     const notice=page.locator('.ant-popconfirm:visible,.ant-popover:visible,[role="dialog"]:visible').filter({hasText:/تصویر.*حذف/}).last();
     if(await notice.isVisible()){
       const m=await notice.innerText();assert.match(m,/1 تصویر/);
       const confirm=notice.getByRole('button',{name:/^(حذف|تأیید)$/}).last();if(await confirm.isVisible()){prompts++;await shot('05-'+(i+1)+'-confirm-exact-source-delete-'+prompts);await confirm.click();}
     }
     await wait(100);
   }
   assert(prompts>=1);assert(!(await state()).m.imageLibrary.some(x=>x.id===a.id),'original private logical record removed');
   assert.equal((await state()).w.revision,revision+1);
   assert.equal(await preview(a).count(),0);await shot('06-'+(i+1)+'-source-private-original-removed');
   const actual=await state();assert.equal(actual.w.revision,revision+1);
   const expected=expectedMembership(new Set([personal.id,publicFile.id].slice(0,i+1)));
   assert.deepEqual(memberMap(actual.m),expected);
   const sqlite=new DatabaseSync(file,{readOnly:true});
   try{const row=sqlite.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(row.Revision,actual.w.revision);const m=JSON.parse(row.Payload);assert.deepEqual(memberMap(m),expected);assert(!m.imageLibrary.some(x=>x.id===a.id));}finally{sqlite.close();}
   snapshots.push(actual);mutations.push({operation:'delete',revision:[revision,actual.w.revision],selectedImage:a.id,exactSQLiteMemberships:true});

 }
 const after=await state();
 const rootAlbum=after.m.imageAlbums.find(x=>x.name===rootName);
 r.sourceAlbum={danglingLocalIds:rootAlbum.imageIds.filter(i=>!after.m.imageLibrary.some(x=>x.id===i)),membershipCount:rootAlbum.imageIds.length};
 assert.deepEqual(r.sourceAlbum,{danglingLocalIds:[],membershipCount:2});
 await search().fill('');r.sourceAlbum.visibleBadge=await getCounter(rootName);assert.match(r.sourceAlbum.visibleBadge,/2/);
 await shot('06-album-source-count-exact-after-both-deletions');
 async function reverse(redo,expect,photo){
   const before=await state(),control=content.getByRole('button',{name:redo?'انجام دوباره کتابخانه خصوصی':'واگرد کتابخانه خصوصی',exact:true});
   assert(await control.isEnabled());await control.click();
   const next=await until(async()=>{const v=await state();return v.w.revision===before.w.revision+1?v:null;},'real library history receipt');
   assert.deepEqual(memberMap(next.m),memberMap(expect.m));assert.deepEqual(next.m.imageLibrary.map(a=>a.id),expect.m.imageLibrary.map(a=>a.id));
   assert.deepEqual(next.m.globalImageLibrary,expect.m.globalImageLibrary);
   assert.deepEqual(next.m.projectWorkspaces.find(x=>x.id===other.id).data.imageLibrary,expect.m.projectWorkspaces.find(x=>x.id===other.id).data.imageLibrary);
   const sql=new DatabaseSync(file,{readOnly:true});
   try{const row=sql.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(row.Revision,next.w.revision);assert.deepEqual(memberMap(JSON.parse(row.Payload)),memberMap(expect.m));}finally{sql.close();}
   await shot(photo);mutations.push({operation:redo?'redo':'undo',revision:[before.w.revision,next.w.revision],exactSQLiteMemberships:true});
 }
 await reverse(false,snapshots[1],'10-undo-second-removal');
 await reverse(false,snapshots[0],'11-undo-both-exact-memberships');
 await reverse(true,snapshots[1],'12-redo-first-exact-memberships');
 await reverse(true,snapshots[2],'13-redo-both-exact-memberships');
 r.mutations=mutations;

 assert(after.m.projectWorkspaces.find(x=>x.id===other.id).data.imageLibrary.some(x=>x.id===shared.id&&x.hash===personal.hash));
 assert(after.m.globalImageLibrary.some(x=>x.id===published.id&&x.hash===publicFile.hash));
 assert.deepEqual(after.m.imageLibrary.filter(x=>x.name==='rr171-same-name.png').map(x=>x.id).sort(),originals.filter(x=>x.name==='rr171-same-name.png').map(x=>x.id).sort());
 const side=page.locator('.pb-sidebar'), fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
 if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();
 await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
 const row=page.locator('.pb-content tr[data-row-key="'+other.id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
 await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();
 await editor.waitFor();await until(async()=>(await state()).m.activeWorkspaceId===other.id,'target project became active via app');
 await library();
 const expectView=async(a,photo)=>{
   await find(a);await preview(a).click();const heading=page.getByRole('heading',{name:a.name,exact:true}).filter({visible:true}).last();await heading.waitFor();
   const image=page.locator('img[alt='+JSON.stringify(a.name)+']:visible').last();
   await until(async()=>await image.evaluate((n,[w,h])=>n.complete&&n.naturalWidth===w&&n.naturalHeight===h,[a.width,a.height]),'correct actual surviving thumbnail dimensions');
   await shot(photo);await page.getByRole('button',{name:/بستن\s*×/}).filter({visible:true}).last().click();await heading.waitFor({state:'hidden'});
 };
 await expectView(personal,'07-target-actual-private-grant-still-opens');
 await expectView(publicFile,'08-target-actual-public-original-still-opens');
 await page.reload({waitUntil:'domcontentloaded'});await library();await find(personal);await shot('09-target-fresh-reload-retains-private-grant');
 const end=await state(),still=end.m.imageLibrary.find(x=>x.id===shared.id),glob=end.m.globalImageLibrary.find(x=>x.id===published.id);
 assert.equal(digest(Buffer.from(still.src.split(',')[1],'base64')),personal.hash);
 assert.equal(digest(Buffer.from(glob.src.split(',')[1],'base64')),publicFile.hash);
 assert(!end.m.globalImageLibrary.some(x=>x.hash===personal.hash));assert(!end.m.imageLibrary.some(x=>x.hash===publicFile.hash));
 const db2=new DatabaseSync(file,{readOnly:true}),raw=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 assert.equal(raw.imageLibrary.find(x=>x.id===shared.id).src.$nspStoredImageV3,personal.hash);
 assert.equal(raw.globalImageLibrary.find(x=>x.id===published.id).src.$nspStoredImageV3,publicFile.hash);
 for(const a of [personal,publicFile]){
  const stored=db2.prepare('SELECT MediaType,Bytes FROM PB_Asset WHERE Sha256=?').get(a.hash);assert.deepEqual([stored.MediaType,stored.Bytes],[a.type,a.size]);
  const ext=a.type==='image/jpeg'?'jpg':a.type.split('/')[1];assert.equal(digest(fs.readFileSync(path.join(data,'assets',a.hash.slice(0,2),a.hash+'.'+ext))),a.hash);
 }
 assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(errors,[]);r.proof={source:sc,recipient:other.id,shared:{id:shared.id,hash:personal.hash},published:{id:published.id,hash:publicFile.hash},retainedOriginalBytes:2,logicalSourceRecordsRemoved:2,integrity:'ok',foreignKeyViolations:0};r.writes=writes;r.status='PASS';
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,proof:r.proof,sourceAlbum:r.sourceAlbum}));}
})();
