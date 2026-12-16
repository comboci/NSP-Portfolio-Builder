'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-340',process.argv[3]);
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr340-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const share=content.getByRole('button',{name:'اشتراک با پروژه دیگر',exact:true}).first();
 const candidates=start.m.projectWorkspaces.filter(x=>x.name===other.name);assert.equal(candidates.length,2);const unchosen=candidates.find(x=>x.id!==other.id);
 const ordinal=x=>start.m.projectWorkspaces.findIndex(p=>p.id===x.id)+1;
 const recipient=()=>page.getByRole('dialog',{name:'ورود مقدار',exact:true}).filter({visible:true}).last();
 async function open(){await share.click();const q=recipient();await q.waitFor();return q;}
 let q=await open(),label=await q.innerText();const before=(await state()).w.revision;
 r.labels={prompt:label,expected:[...candidates.map(x=>({name:x.name,id:x.id,ordinal:ordinal(x)}))]};
 if(process.argv[5]==='--baseline'){
   assert(candidates.every(x=>label.includes(ordinal(x)+' — '+x.name)&&!label.includes(x.id.slice(0,8))));
   await shot('02-V410-actual-identical-destination-labels');
   await q.getByRole('button',{name:'انصراف',exact:true}).click();assert.equal((await state()).w.revision,before);r.status='DEFECT_REPRODUCED';
 }else{
   assert(candidates.every(x=>label.includes(ordinal(x)+' — '+x.name)&&label.includes(x.id.slice(0,8))));await shot('02-visible-unique-project-references');
   const confirm=()=>page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true}).last();
   async function pick(target){await q.getByRole('textbox').fill(String(ordinal(target)));await q.getByRole('button',{name:'تأیید',exact:true}).click();const panel=confirm();await panel.waitFor();const msg=await panel.innerText();assert(msg.includes(personal.name)&&msg.includes(target.name)&&msg.includes(target.id.slice(0,8)));return panel;}
   const notChosen=await pick(unchosen);await shot('03-cancel-uniquely-labeled-other-project');await notChosen.getByRole('button',{name:'انصراف',exact:true}).click();await notChosen.waitFor({state:'hidden'});assert.equal((await state()).w.revision,before);
   q=await open();const show=await pick(other);await shot('04-confirm-actual-chosen-project-with-code');assert.equal((await state()).w.revision,before);
   const [stored]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/workspace'),show.getByRole('button',{name:'تأیید',exact:true}).click()]);
   assert.equal(stored.status(),200);
   const grant=await until(async()=>{const n=await state();return n.w.revision===before+1?n:null;},'exact selected project grant persisted');
   const target=p=>grant.m.projectWorkspaces.find(x=>x.id===p.id).data.imageLibrary;
   const linked=target(other).find(a=>a.hash===personal.hash&&a.sharedFrom===sc);
   assert(linked);assert.equal(linked.src,personal.src);assert.notEqual(linked.public,true);
   assert.deepEqual(target(unchosen),unchosen.data.imageLibrary);assert(!grant.m.globalImageLibrary.some(a=>a.hash===personal.hash));
   const sql=new DatabaseSync(file,{readOnly:true});try{const row=sql.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get(),raw=JSON.parse(row.Payload);assert.equal(row.Revision,grant.w.revision);const picks=raw.projectWorkspaces.find(p=>p.id===other.id).data.imageLibrary,not=raw.projectWorkspaces.find(p=>p.id===unchosen.id).data.imageLibrary;assert.equal(picks.find(x=>x.id===linked.id).src.$nspStoredImageV3,personal.hash);assert(!not.some(a=>a.hash===personal.hash));}finally{sql.close();}
   await shot('05-actual-grant-saved');
   const side=page.locator('.pb-sidebar'),fileMenu=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await fileMenu.getAttribute('aria-expanded')!=='true')await fileMenu.click();
   await side.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
   const row=page.locator('.pb-content tr[data-row-key="'+other.id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();await editor.waitFor();await library();await find(personal);
   await preview(personal).click();const photo=page.getByRole('heading',{name:personal.name,exact:true}).filter({visible:true}).last();await photo.waitFor();await shot('06-authorized-selected-project-image-open');
   r.grant={revision:[before,grant.w.revision],receipt:stored.status(),selected:other.id,unchosen:unchosen.id,cancelHadNoWrite:true,noWriteBeforeConfirmation:true,selectedGrantExactSqliteAndOriginal:true,otherUnchanged:true,noPublicGrant:true};
   assert.deepEqual(errors,[]);r.status='PASS'; 
 }
 await ctx.close();page=null;await stop();
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,grant:r.grant}));}
})();
