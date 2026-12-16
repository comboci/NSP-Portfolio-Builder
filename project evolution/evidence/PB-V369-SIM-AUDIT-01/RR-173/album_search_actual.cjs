'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-173',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr173-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const until=async(fn,label)=>{for(let i=0;i<75;i++){const x=await fn();if(x)return x;await wait(90);}throw Error(label);};
 const rootName='RR171 Private Owner Album',child1='RR173 Nested A',child2='RR173 Nested B',renamed='RR173 Selected Assets';
 const content=page.locator('.pb-content');
 const node=s=>content.locator('button').filter({hasText:s}).first();
 const action=s=>content.getByRole('button',{name:new RegExp('عملیات پوشه '+s)}).first();
 const command=s=>page.locator('button').filter({hasText:s}).filter({visible:true}).last();
 const album=async s=>(await state()).m.imageAlbums.find(x=>x.name===s||x.id===s);
 const tiles=()=>content.locator('img[alt^="rr171-"]:visible');
 const names=()=>tiles().evaluateAll(xs=>xs.map(n=>n.alt));
 const counts=()=>content.locator('small').filter({hasText:/^[\d۰-۹]+ تصویر$/}).first().textContent();
 async function library(){
   const h=content.getByRole('heading',{name:'کتابخانه تصاویر',exact:true});if(!await h.isVisible()){
    const menu=page.getByText('کتابخانه تصاویر',{exact:true}).filter({visible:true}).first();if(!await menu.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await menu.click();
   }await h.waitFor();
 }
 async function promptAction(trigger,value,photo){
   let listener;const ack=new Promise(resolve=>{listener=async d=>{assert.equal(d.type(),'prompt');(r.nativePrompts??=[]).push({message:d.message(),value});await d.accept(value);resolve(true);};page.once('dialog',listener);});
   await shot(photo+'-trigger');await trigger.click();if(await Promise.race([ack,wait(300).then(()=>false)]))return;
   page.off('dialog',listener);const m=page.getByRole('dialog',{name:'ورود مقدار',exact:true}).filter({visible:true}).last();await m.getByRole('textbox').fill(value);await shot(photo);await m.getByRole('button',{name:'تأیید',exact:true}).click();
 }
 await library();await node(rootName).click();
 const parent=await album(rootName), begin=await state();assert.equal(parent.id,'rr171-owner-private-album');assert.equal(parent.imageIds.length,4);
 const originals=begin.m.imageLibrary.filter(x=>parent.imageIds.includes(x.id));const same=originals.filter(x=>x.name==='rr171-same-name.png');
 assert.equal(same.length,2);assert.equal(new Set(same.map(x=>x.hash)).size,2);await until(async()=>await tiles().count()===4,'four real original previews');await shot('01-root-four-originals');
 async function child(parentName, parentId,target){
   await action(parentName).click();await promptAction(command(/^افزودن زیرپوشه$/),target,'nested-'+target.slice(-1));
   const got=await until(()=>album(target),'actual nested album persisted '+target);assert.equal(got.parentId,parentId);assert.deepEqual(got.imageIds,[]);return got;
 }
 const c1=await child(rootName,parent.id,child1),c2=await child(child1,c1.id,child2);r.parents={root:parent.id,child1:c1.id,child2:c2.id};
 await action(child2).click();await promptAction(command(/^تغییر نام پوشه$/),renamed,'rename-nested-target');
 const afterRename=await until(()=>album(renamed),'same nested album renamed');assert.equal(afterRename.id,c2.id);assert.equal(afterRename.parentId,c1.id);await shot('02-nested-tree-after-rename');
 await node(rootName).click();const search=content.getByPlaceholder('نام تصویر').first();await search.fill('rr171-same-name');
 await wait(250);
 r.filtered={names:await names(),countLabel:await counts(),query:await search.inputValue()};
 await shot('03-search-exact-subset');
 const filtersOK=r.filtered.names.length===2&&r.filtered.names.every(x=>x==='rr171-same-name.png')&&r.filtered.countLabel.trim()==='2 تصویر';
 r.filterCorrectBeforeSelection=filtersOK;
 const prior=(await state()).w.revision;
 await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();
 const selection=content.locator('button').filter({hasText:/حذف انتخاب/}).first();
 r.selected={visible:await names(),caption:await selection.textContent(),query:await search.inputValue(),revision:(await state()).w.revision};
 await shot('04-filtered-select-all-result');
 if(!filtersOK||r.selected.visible.length!==2||!r.selected.caption?.includes('(2)')||r.selected.query!=='rr171-same-name'||r.selected.revision!==prior){
   r.error='Select All does not preserve exactly the filtered scope and current query/count.';r.failedStage='select-all';process.exitCode=1;break;
 }
 await search.fill('RR173_NO_MATCH');
 await until(async()=>await tiles().count()===0&&((await counts())||'').trim()==='0 تصویر','zero-result count');
 assert((await selection.textContent()).includes('(0)')); assert(await selection.isDisabled());assert.equal((await state()).w.revision,prior);
 const empty=content.getByText('تصویری مطابق جست‌وجو نیست.',{exact:true}).first();await empty.waitFor();await shot('04a-narrowing-to-no-match-clears-hidden-selection');
 await search.fill('rr171-same-name');await until(async()=>await tiles().count()===2,'refilter two genuine images');
 await content.getByRole('button',{name:'انتخاب همه',exact:true}).first().click();assert((await selection.textContent()).includes('(2)'));
 assert.equal(await search.inputValue(),'rr171-same-name');
 await action(renamed).click();const move=command(/^انتقال تصاویر انتخاب‌شده به این پوشه$/);await move.waitFor();await shot('05-filtered-move-destination-menu');await move.click();
 const saved=await until(async()=>{const x=await album(renamed);return x.imageIds.length===2&&x;},'two exact images moved');
 assert.deepEqual(saved.imageIds.slice().sort(),same.map(x=>x.id).sort());
 assert.deepEqual((await album(rootName)).imageIds.slice().sort(),originals.filter(x=>!same.some(y=>y.id===x.id)).map(x=>x.id).sort());
 assert.equal((await state()).w.revision,prior+1);await shot('06-moved-only-filtered-identities');
 await page.reload({waitUntil:'domcontentloaded'});await library();await node(renamed).click();await until(async()=>await tiles().count()===2,'exact target thumbnails after reload');
 assert.deepEqual(await names(),['rr171-same-name.png','rr171-same-name.png']);await shot('07-reload-moved-nested-items');
 await node(rootName).click();await until(async()=>await tiles().count()===4,'parent view includes direct and nested items');await shot('08-reload-parent-recursive-scope');
 const end=await state();assert.deepEqual(end.m.imageLibrary.filter(x=>originals.some(y=>y.id===x.id)),originals);assert.deepEqual(end.m.globalImageLibrary,begin.m.globalImageLibrary);
 const db2=new DatabaseSync(file,{readOnly:true}),stored=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 assert.equal(stored.imageAlbums.find(x=>x.id===c1.id).parentId,parent.id);assert.equal(stored.imageAlbums.find(x=>x.id===c2.id).parentId,c1.id);
 assert.deepEqual(stored.imageAlbums.find(x=>x.id===c2.id).imageIds,saved.imageIds);assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
 db2.close();assert.deepEqual(errors,[]);r.sqlite={integrity:'ok',foreignKeyViolations:0,exactParents:true,exactTarget:saved.imageIds};r.status='PASS';
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,stage:r.failedStage,filtered:r.filtered,selected:r.selected}));}
})();
