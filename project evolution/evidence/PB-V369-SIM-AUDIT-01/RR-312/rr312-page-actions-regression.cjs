'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-312',process.argv[3]==='--inline'?'V405-inline-regression':'V405-library-duplicate-regression');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr311-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),1);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],2);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const base=JSON.parse(initial.payload);const id=base.activeWorkspaceId, p0=base.portfolios.find(x=>x.id===base.activePortfolioId);
  assert(p0.pages.length&&p0.pages[0].visualObjects.length>=2);const selected=p0.pages[0];
  const image=selected.visualObjects.find(x=>x.type==='image'&&x.src?.startsWith('data:image/png'));
  assert(image);const withLibrary=process.argv[3]!=='--inline',assetId=crypto.randomUUID(),inline=image.src;
  const digest=crypto.createHash('sha256').update(Buffer.from(inline.split(',')[1],'base64')).digest('hex');
  if(withLibrary){base.imageLibrary ||= [];base.imageLibrary.push({id:assetId,name:'RR134 project-private image',src:inline,width:160,height:96,mediaType:'image/png'});image.assetId=assetId;delete image.src;}
  base.pages=base.pages.map(x=>x.id===selected.id?selected:x);
  const bound=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(base)})});
  assert.equal(bound.status,200);
  await page.reload({waitUntil:'domcontentloaded'});
  const editor=page.locator('.pb-content [data-v13-editor]');
  if(!await editor.isVisible()){
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});await dash.waitFor();
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]');const ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
   const index=base.portfolios.findIndex(x=>x.id===p0.id);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  await page.getByRole('button',{name:'Configure Page Number',exact:true}).click();
  const number=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();await number.waitFor();
  const first=number.getByRole('checkbox',{name:'Show on First Page',exact:true});if(!await first.isChecked())await first.click();
  const transport=()=>page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname.startsWith('/api/v1/'));
  const [configured]=await Promise.all([transport(),number.getByRole('button',{name:'Save',exact:true}).click()]);assert.equal(configured.status(),200);await number.waitFor({state:'hidden'});
  const before=await json('/api/v1/workspace');const pivot=JSON.parse(before.payload);const source=pivot.portfolios.find(x=>x.id===p0.id);const original=source.pages.find(x=>x.id===selected.id);
  assert(source.pageNumberDefinition.showOnFirstPage);
  const originalImage=original.visualObjects.find(o=>o.type==='image');
  const originalNode=editor.locator('[data-v13-canvas-host] [data-v13-object-id="'+originalImage.id+'"]').first();await originalNode.waitFor();
  const imageProbe=async loc=>await loc.evaluate(async el=>{
   const nodes=[...el.querySelectorAll('img,svg image')];
   const references=nodes.map(n=>({n,source:n.getAttribute('src')||n.getAttribute('href')||n.getAttribute('xlink:href')})).filter(x=>x.source);
   const paths=[];
   for(const {n,source} of references){
    const i=new Image();i.src=source;await i.decode();const bytes=await (await fetch(i.src)).arrayBuffer();
    paths.push({tag:n.localName,scheme:new URL(i.src).protocol,width:i.naturalWidth,height:i.naturalHeight,loaded:true,sha:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')});
   }
   const styling=[el,...el.querySelectorAll('*')].filter(e=>getComputedStyle(e).backgroundImage!=='none').map(e=>({tag:e.localName,backgroundPresent:true}));
   return {paths,styling,text:el.textContent.slice(0,100),domTagCount:nodes.length};
  });
  r.originalBrowserImage=await imageProbe(originalNode);
  await page.screenshot({path:path.join(out,'duplicate-page-original-image-control.png')});

  const card=title=>page.locator('.pb-content').getByText(title,{exact:false}).filter({visible:true}).first();
  await card(original.title).click({button:'right'});const menu=page.locator('.v223-page-context:visible');await menu.waitFor();await page.screenshot({path:path.join(out,'duplicate-page-context.png')});
  const copyAction=menu.getByRole('menuitem',{name:'کپی صفحه در زیر صفحهٔ اصلی',exact:true});
  const [written]=await Promise.all([transport(),copyAction.click()]);assert.equal(written.status(),200);
  const after=await json('/api/v1/workspace');const result=JSON.parse(after.payload);const next=result.portfolios.find(x=>x.id===source.id);
  assert.equal(after.revision,before.revision+1);assert.equal(next.pages.length,source.pages.length+1);
  const originalIndex=next.pages.findIndex(x=>x.id===original.id);
  const originalNow=next.pages[originalIndex],copy=next.pages[originalIndex+1];assert.notEqual(copy.id,original.id);
  assert.deepEqual(originalNow,original);assert.deepEqual(next.pageNumberDefinition,source.pageNumberDefinition);
  const comparable=os=>os.map(o=>[o.type,o.name,o.text??'',o.assetId??'',o.x,o.y,o.w,o.h]);
  assert.deepEqual(comparable(copy.visualObjects),comparable(original.visualObjects));assert(copy.visualObjects.every(o=>!original.visualObjects.some(x=>x.id===o.id)));if(withLibrary)assert(copy.visualObjects.some(o=>o.assetId===assetId));else assert(copy.visualObjects.some(o=>o.src===inline));
  const article=editor.locator('[data-v13-canvas-host] [data-v13-page-id="'+copy.id+'"]');await article.waitFor();
  const objectImage=copy.visualObjects.find(o=>o.type==='image');
  r.copyArticle=await article.evaluate(el=>({children:[...el.querySelectorAll('[data-v13-object-id]')].map(n=>({id:n.dataset.v13ObjectId,text:n.textContent.slice(0,60),images:[...n.querySelectorAll('img')].map(x=>({type:new URL(x.src).protocol,loaded:x.complete,width:x.naturalWidth}))})),text:el.textContent.slice(0,160)}));
  const actualNode=article.locator('[data-v13-object-id="'+objectImage.id+'"]').first();await actualNode.waitFor();await actualNode.scrollIntoViewIfNeeded();
  r.copiedBrowserImage=await imageProbe(actualNode);
  const sourceMatch=r.originalBrowserImage.paths.some(p=>p.width===160&&p.sha===digest);
  const copyMatch=r.copiedBrowserImage.paths.some(p=>p.width===160&&p.sha===digest);
  if(sourceMatch&&copyMatch)r.imageReceipt={original:r.originalBrowserImage.paths[0],copy:r.copiedBrowserImage.paths[0]};else r.imageNotQualified=true;
  r.displayedOrdinal=await article.getByText(String(originalIndex+2),{exact:true}).first().isVisible();await page.screenshot({path:path.join(out,'duplicate-page-shared-number-image.png')});
  const hasCopy=page.locator('.pb-content').getByText(String(originalIndex+2)+'. '+copy.title,{exact:true}).filter({visible:true}).first();await hasCopy.click({button:'right'});await menu.waitFor();await menu.getByRole('menuitem',{name:/تغییر نام صفحه/}).click();
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await dialog.getByRole('textbox').fill('RR134 renamed copy only');
  const [renamed]=await Promise.all([transport(),dialog.getByRole('button',{name:'تأیید',exact:true}).click()]);assert.equal(renamed.status(),200);await dialog.waitFor({state:'hidden'});
  const last=JSON.parse((await json('/api/v1/workspace')).payload),lp=last.portfolios.find(p=>p.id===source.id);
  assert.deepEqual(lp.pages.find(x=>x.id===original.id),original);assert.equal(lp.pages.find(x=>x.id===copy.id).title,'RR134 renamed copy only');assert.deepEqual(lp.pageNumberDefinition,source.pageNumberDefinition);
  await page.screenshot({path:path.join(out,'duplicate-page-independent-edit.png')});
  const db2=new DatabaseSync(file,{readOnly:true});for(const q of [original.id,copy.id])assert.equal(db2.prepare('SELECT count(*) n FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,source.id,q).n,1);assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  r.cases.push({source:original.id,copy:copy.id,localObjectIdsRemapped:true,originalExactUnchanged:true,libraryBinding:withLibrary?assetId:null,imageDigest:digest,currentSharedPortfolioNumberPreserved:true,copiedOrdinal:originalIndex+2,legacyMasterTemplate:'not active in page-first product; not claimed'});
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status=!r.imageNotQualified&&r.displayedOrdinal?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
