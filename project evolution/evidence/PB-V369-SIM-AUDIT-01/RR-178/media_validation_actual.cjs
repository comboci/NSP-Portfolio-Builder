'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-178',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr178-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const state=async()=>{const w=await json('/api/v1/workspace');return{w,m:JSON.parse(w.payload)}};
 const until=async(fn,label)=>{for(let i=0;i<125;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
 const content=page.locator('.pb-content'),albumId='rr178-validation-album',albumName='RR178 File Validation';
 const good=fs.readFileSync(path.join(lab,'output/RR-171/fixtures/red/rr171-same-name.png'));
 const big=fs.readFileSync(path.join(out,'large-valid.png'));
 const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
 assert(good.length===260);assert(big.length>24*1024*1024&&big.length<27*1024*1024);
 const cases=[
  {key:'empty',name:'rr178-empty.png',mimeType:'image/png',buffer:Buffer.alloc(0)},
  {key:'truncated',name:'rr178-truncated.png',mimeType:'image/png',buffer:good.subarray(0,4)},
  {key:'unsupported',name:'rr178-note.txt',mimeType:'text/plain',buffer:Buffer.from('Ordinary non-image input fixture.')},
  {key:'mismatch',name:'rr178-declared-jpeg.jpg',mimeType:'image/jpeg',buffer:good},
  {key:'oversized',name:'rr178-over-limit.png',mimeType:'image/png',buffer:big}
 ];
 const valid={name:'rr178-valid.png',mimeType:'image/png',buffer:good};
 const prep=await state();prep.m.imageAlbums=[...(prep.m.imageAlbums||[]),{id:albumId,name:albumName,parentId:null,imageIds:[]}];
 const seeded=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:prep.w.revision,payload:JSON.stringify(prep.m)})});assert.equal(seeded.status,200);
 await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();
 const dbsnap=()=>{
  const dbc=new DatabaseSync(file,{readOnly:true});
  const assets=dbc.prepare('SELECT Sha256,MediaType,Bytes FROM PB_Asset ORDER BY Sha256').all(),links=dbc.prepare('SELECT ProjectId,AssetSha256 FROM PB_ProjectAsset ORDER BY ProjectId,AssetSha256').all();
  assert.equal(dbc.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(dbc.prepare('PRAGMA foreign_key_check').all(),[]);dbc.close();
  const root=path.join(data,'assets'),files=[];
  for(const k of fs.readdirSync(root).sort()){const dir=path.join(root,k);assert(fs.statSync(dir).isDirectory());for(const f of fs.readdirSync(dir).sort()){const p=path.join(dir,f);files.push([f,digest(fs.readFileSync(p))]);}}
  return {assets,links,files};
 };
 async function gallery(){
   const h=content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});
   if(!await h.isVisible()){
    const menu=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await menu.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await menu.click();
   } await h.waitFor();await content.locator('button').filter({hasText:albumName}).first().click();
 }
 async function choose(a){
   await gallery();await content.getByRole('button',{name:new RegExp('عملیات پوشه '+albumName)}).first().click();
   const [f]=await Promise.all([page.waitForEvent('filechooser'),page.locator('button').filter({hasText:/^افزودن تصویر$/}).filter({visible:true}).last().click()]);assert(f.isMultiple());
   await f.setFiles({name:a.name,mimeType:a.mimeType,buffer:a.buffer});
 }
 const statuses=[],browserErrors=[];
 page.on('response',res=>{const u=new URL(res.url());if(u.origin===url&&res.request().method()!=='GET')statuses.push([res.request().method(),u.pathname,res.status()]);});
 page.on('pageerror',e=>browserErrors.push(String(e)));
 const inventory=async()=>{const {w,m}=await state();return {revision:w.revision,images:m.imageLibrary||[],album:(m.imageAlbums||[]).find(x=>x.id===albumId),global:m.globalImageLibrary||[]};};
 await choose(valid);
 const registered=await until(async()=>{const x=await inventory();return x.images.some(a=>a.hash===digest(good))&&x.album.imageIds.length===1&&x;},'actual positive private image');
 const saved=registered.images.find(x=>x.hash===digest(good));assert.equal(saved.name,valid.name);assert.equal(saved.type,valid.mimeType);assert.equal(saved.size,good.length);
 await content.getByRole('button',{name:'پیش‌نمایش تصویر '+valid.name,exact:true}).waitFor();await shot('01-valid-original-saved');
 const durable=dbsnap();assert.equal(durable.assets.filter(a=>a.Sha256===saved.hash&&a.Bytes===good.length).length,1);
 await choose({...valid,name:'rr178-same-bytes-different-name.png'});await wait(600);assert.deepEqual(await inventory(),registered);assert.deepEqual(dbsnap(),durable);await shot('02-duplicate-bytes-no-second-identity');
 r.browser=[];
 for(const a of cases){
   const before=await inventory(), dbBefore=dbsnap(),from=statuses.length;
   await choose(a);
   let evidence;
   for(let i=0;i<100;i++){
    const toast=page.locator('.ant-message-notice:visible,.ant-notification-notice:visible,[role="alert"]:visible').filter({hasText:/فقط PNG|قابل خواندن نیست|ثبت|خطا|نامعتبر|تصویر|image|MiB/i}).last();
    const stopped=statuses.slice(from).find(x=>x[2]>=400);
    if(await toast.isVisible()||stopped){evidence={visibleMessage:await toast.isVisible()?await toast.innerText():null,stopped:stopped||null};await shot('03-invalid-'+a.key);break;}
    await wait(100);
   }
   const after=await inventory(),assetAfter=dbsnap();
   r.browser.push({name:a.key,mime:a.mimeType,bytes:a.buffer.length,sha256:digest(a.buffer),evidence,storageDelta:statuses.slice(from),sameRevision:after.revision===before.revision,zeroRowsAndFiles:JSON.stringify(assetAfter)===JSON.stringify(dbBefore)});
   assert(evidence,'visible ordinary image rejection '+a.key);assert.deepEqual(after,before);assert.deepEqual(assetAfter,dbBefore);
   // A real rejected store may pause the local UI; a refreshed page is an independent clean retry.
   await page.reload({waitUntil:'domcontentloaded'});await gallery();
 }
 r.api=[];
 async function endpoint(a){
   const fields=new FormData();fields.append('projectId',id);fields.append('file',new Blob([a.buffer],{type:a.mimeType}),a.name);
   const p=await fetch(url+'/api/v1/assets',{method:'POST',headers:{'X-NSP-Write':'1'},body:fields});return {status:p.status,body:await p.json()};
 }
 for(const a of cases){
   const before=dbsnap(), response=await endpoint(a);r.api.push({case:a.key,status:response.status,body:response.body});
   assert.equal(response.status,400,JSON.stringify(response));assert.equal(response.body.error,'INVALID_ASSET');assert.deepEqual(dbsnap(),before);
 }
 const positives=[];
 for(let i=0;i<2;i++){const response=await endpoint(valid);assert.equal(response.status,200);assert.equal(response.body.sha256,digest(good));assert.equal(response.body.bytes,good.length);positives.push(response.body);}
 assert.deepEqual(positives[0],positives[1]);const final=dbsnap(),a=final.assets.filter(x=>x.Sha256===digest(good)),l=final.links.filter(x=>x.AssetSha256===digest(good));
 assert.equal(a.length,1);assert.deepEqual(l.map(x=>x.ProjectId),[id]);assert.equal(final.files.filter(x=>x[1]===digest(good)).length,1);
 assert.equal((await inventory()).images.filter(x=>x.hash===digest(good)).length,1);
 assert.deepEqual(browserErrors,[]);r.status='PASS';r.sqlite={validAssets:a,exactLinks:l,validPhysicalCopies:1,integrity:'ok',fkViolations:0};r.duplicates={browserRevisionUnchanged:true,api:positives};
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,browser:r.browser,api:r.api}));}
})();
