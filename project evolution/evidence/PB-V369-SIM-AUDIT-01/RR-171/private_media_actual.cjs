'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-171',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr171-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const state=async()=>{const w=await json('/api/v1/workspace');return{w,m:JSON.parse(w.payload)};};
  const until=async(fn,label)=>{for(let i=0;i<95;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
  const aid='rr171-owner-private-album',name='RR171 Private Owner Album';
  const prep=await state();assert(!(prep.m.imageAlbums||[]).some(a=>a.id===aid));prep.m.imageAlbums=[...(prep.m.imageAlbums||[]),{id:aid,name,parentId:null,imageIds:[]}];
  const receipt=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:prep.w.revision,payload:JSON.stringify(prep.m)})});assert.equal(receipt.status,200);
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const fixtures=[['red','rr171-same-name.png','image/png','#d91d3b'],['blue','rr171-same-name.png','image/png','#136cc8'],['green','rr171-photo.jpg','image/jpeg','#14a849'],['purple','rr171-graphic.webp','image/webp','#823ac6']];
  const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
  const binaries=await page.evaluate(sets=>sets.map(([d,n,m,color],i)=>{const c=document.createElement('canvas');c.width=53+i*11;c.height=43+i*7;
    const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,c.width,c.height);x.fillStyle='#f0ebdc';x.fillRect(1+i,2+i,8,12);return {data:c.toDataURL(m,.89),width:c.width,height:c.height};}),fixtures);
  const expectedMedia=fixtures.map(([d,n,m,color],i)=>{const {data,width,height}=binaries[i];assert(data.startsWith('data:'+m+';base64,'));const b=Buffer.from(data.split(',')[1],'base64'),p=path.join(out,'fixtures',d,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b);return {d,n,m,color,width,height,p,sha:sha(b),length:b.length};});
  assert.equal(new Set(expectedMedia.map(e=>e.sha)).size,4);assert.equal(expectedMedia[0].n,expectedMedia[1].n);
  const before=await state(),writes=[];
  page.on('response',res=>{const u=new URL(res.url());if(u.origin===url&&res.request().method()!=='GET')writes.push([res.request().method(),u.pathname,res.status()]);});
  const content=page.locator('.pb-content');
  const go=async(label)=>{
    const link=page.getByText(label,{exact:true}).filter({visible:true}).first();
    if(!await link.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();
    await link.click();
  };
  async function library(){if(!await content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true}).isVisible())await go('کتابخانه تصاویر');await content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true}).waitFor();}
  await library();
  const album=content.locator('button').filter({hasText:name}).first();
  await album.waitFor();await album.click();await shot('01-private-folder-before-import');
  async function choose(entries){
    const action=content.getByRole('button',{name:new RegExp('عملیات پوشه '+name)}).first();await action.click();
    const [f]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'افزودن تصویر',exact:true}).filter({visible:true}).last().click()]);
    assert(f.isMultiple());await f.setFiles(entries.map(e=>e.p));
  }
  await choose(expectedMedia);
  const group=s=>s.m.imageLibrary.filter(a=>a.name.startsWith('rr171-'));
  const added=await until(async()=> {const s=await state();return group(s).length===4&&s.m.imageAlbums.find(a=>a.id===aid).imageIds.length===4?s:false;},'four independent image identities and exact private album membership');
  const actual=group(added);
  assert.equal(new Set(actual.map(a=>a.id)).size,4);
  assert.equal(actual.filter(a=>a.name===expectedMedia[0].n).length,2);
  for(const a of actual){const e=expectedMedia.find(z=>z.sha===a.hash);assert(e,JSON.stringify(actual.map(x=>[x.name,x.hash])));assert.equal(a.src.split(',')[0],'data:'+e.m+';base64');assert.equal(sha(Buffer.from(a.src.split(',')[1],'base64')),e.sha);assert.deepEqual([a.type,a.size,a.name,a.width,a.height],[e.m,e.length,e.n,e.width,e.height]);}
  assert(!added.m.globalImageLibrary?.some(a=>a.name.startsWith('rr171-')));assert(added.m.projectWorkspaces.every(x=>!x.data?.imageLibrary?.some(a=>a.name.startsWith('rr171-'))));
  assert.deepEqual(added.m.imageAlbums.find(a=>a.id===aid).imageIds.slice().sort(),actual.map(a=>a.id).sort());
  const tiles=content.locator('img[alt^="rr171-"]');await until(async()=>await tiles.count()===4,'display all four private cards');
  await until(async()=>await tiles.evaluateAll(xs=>xs.length===4&&xs.every(i=>i.complete&&i.naturalWidth>0)),'decoded thumbnails');
  assert.deepEqual(await tiles.evaluateAll(xs=>xs.map(i=>[i.naturalWidth,i.naturalHeight])),expectedMedia.map(e=>[e.width,e.height]));
  await shot('02-private-four-originals-two-same-name');
  r.previewClicks=[];
  for(const [i,e] of expectedMedia.entries()){
    const matches=content.getByRole('button',{name:'پیش‌نمایش تصویر '+e.n,exact:true});
    const index=expectedMedia.slice(0,i).filter(x=>x.n===e.n).length;await matches.nth(index).click();
    const modalHeading=page.getByRole('heading',{name:e.n,exact:true}).filter({visible:true}).last();await modalHeading.waitFor();
    const image=page.locator('img[alt='+JSON.stringify(e.n)+']:visible').last();await image.waitFor();
    await until(async()=>await image.evaluate(n=>n.complete&&n.naturalWidth>0),'visible image preview decodes');
    const size=await image.evaluate(n=>[n.naturalWidth,n.naturalHeight]);assert.deepEqual(size,[e.width,e.height]);r.previewClicks.push({name:e.n,size});
    await shot('02-preview-image-'+(i+1));const close=page.getByRole('button',{name:/بستن\s*×/}).filter({visible:true}).last();await close.click();await modalHeading.waitFor({state:'hidden'});
  }

  const firstWrites=writes.slice(),rev=added.w.revision;await choose(expectedMedia);await wait(750);
  const replay=await state();assert.equal(replay.w.revision,rev);assert.deepEqual(group(replay),actual);assert.equal(writes.length,firstWrites.length);await shot('03-identical-replay-no-added-records');
  await page.reload({waitUntil:'domcontentloaded'});await library();
  assert.deepEqual(group(await state()),actual);await until(async()=>await tiles.count()===4,'fresh reload cards');await shot('04-owner-reloaded-exact-identities');
  const part=added.m.projectWorkspaces.find(x=>x.data?.portfolios?.length),other=part?.id;assert(other&&other!==id);
  const side=page.locator('.pb-sidebar'), fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
  if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();
  await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();
  await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
  const row=page.locator('.pb-content tr[data-row-key="'+other+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
  if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();
  await editor.waitFor();await until(async()=> (await state()).m.activeWorkspaceId===other,'normal browser switched project');
  await library();assert.equal(await content.locator('img[alt^="rr171-"]').count(),0);
  const otherState=await state();assert.equal(group(otherState).length,0);assert(!otherState.m.imageAlbums.some(a=>a.id===aid));await shot('05-other-project-does-not-show-private-items');
  const keeper=otherState.m.projectWorkspaces.find(x=>x.id===id);assert(keeper);const kept=keeper.data.imageLibrary.filter(a=>a.name.startsWith('rr171-'));assert.deepEqual(kept.map(x=>x.id).sort(),actual.map(x=>x.id).sort());
  const db2=new DatabaseSync(file,{readOnly:true});r.sqlite={};
  const raw=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  const stored=raw.projectWorkspaces.find(q=>q.id===id).data.imageLibrary.filter(a=>a.name.startsWith('rr171-'));
  assert.deepEqual(stored.map(z=>z.hash).sort(),expectedMedia.map(z=>z.sha).sort());
  assert(!(raw.imageLibrary||[]).some(z=>z.name.startsWith('rr171-')));assert(!(raw.globalImageLibrary||[]).some(z=>z.name.startsWith('rr171-')));
  for(const z of stored){assert.equal(z.src.$nspStoredImageV3,z.hash);}

  for(const e of expectedMedia){
    const row=db2.prepare('SELECT MediaType,Bytes FROM PB_Asset WHERE Sha256=?').get(e.sha);assert(row);assert.deepEqual([row.MediaType,row.Bytes],[e.m,e.length]);
    const scopes=db2.prepare('SELECT ProjectId FROM PB_ProjectAsset WHERE AssetSha256=? ORDER BY ProjectId').all(e.sha).map(q=>q.ProjectId);assert(scopes.every(s=>s===id));r.sqlite[e.sha]={bytes:row.Bytes,mediaType:row.MediaType,explicitUploadLinkProjects:scopes,inlineWorkspaceOwner:id};
    const ext=e.m==='image/jpeg'?'jpg':e.m.split('/')[1],f=path.join(data,'assets',e.sha.slice(0,2),e.sha+'.'+ext);
    assert.equal(sha(fs.readFileSync(f)),e.sha);
  }
  assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  assert.deepEqual(errors,[]);r.privateAlbum=aid;r.scopes={owner:id,comparison:other,globalEntries:0,otherEntries:0};r.images=actual.map(a=>[a.name,a.id,a.hash,a.type,a.size]);r.writesOnlyOnce=firstWrites;r.fixture=expectedMedia.map(({p,...x})=>x);r.status='PASS';
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
})();
