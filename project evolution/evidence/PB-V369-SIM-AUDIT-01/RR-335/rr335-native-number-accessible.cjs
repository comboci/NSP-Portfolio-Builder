'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-335',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=process.argv[4];
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,officeServer;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr335-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(x=>x.id===pfId);return {w,m,p,ids:p.pages.map(q=>q.id)}};
 const until=async(fn,label)=>{for(let i=0;i<90;i++){const v=await fn();if(v)return v;await wait(100);}throw Error(label);};
 const ctl=page.getByRole('button',{name:'Configure Page Number',exact:true}).filter({visible:true}).first();
 const dialog=()=>page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();
 await ctl.click();await dialog().waitFor();r.realModal=await dialog().evaluate(n=>[...n.querySelectorAll('select,[role=combobox],input[type=checkbox]')].map(c=>({tag:c.tagName,title:c.getAttribute('aria-label'),id:c.id,context:c.closest('.ant-select')?.textContent||c.parentElement.textContent,html:c.outerHTML.slice(0,260)})));await shot('01-real-shared-number-dialog');
 const names=['Number Format','Shape','Position','Text color source','Horizontal alignment','Vertical alignment'];
 r.exactAccessibleNames={};for(const key of names)r.exactAccessibleNames[key]=await dialog().getByRole('combobox',{name:key,exact:true}).count();
 r.baselineWrong=Object.values(r.exactAccessibleNames).some(n=>n!==1);
 if(process.argv[5]==='--baseline'){
  assert(r.baselineWrong);r.status='DEFECT_REPRODUCED';
 }else{
 assert.deepEqual(Object.values(r.exactAccessibleNames),Array(6).fill(1));
 const formPick=async(label,term,option)=>{const input=dialog().getByRole('combobox',{name:label,exact:true});await input.focus();await input.press('ArrowDown');await input.fill(term);const op=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(option)+']').last();await op.waitFor();await shot('keyboard-option-'+label.replaceAll(' ','-'));const active=await input.getAttribute('aria-activedescendant');assert(active);const hidden=await page.evaluate(id=>{const scan=document.querySelectorAll('*');for(const n of scan){const hit=n.shadowRoot?.getElementById(id);if(hit)return hit.textContent;}return document.getElementById(id)?.textContent;},active);r.keyboardMaps??=[];r.keyboardMaps.push({label,activeOption:option,ariaActiveDescendant:!!active,mirroredOptionText:hidden||null});await input.press('Enter');await dialog().locator('.ant-select').filter({hasText:option}).first().waitFor();};
 await formPick('Number Format','Persian','Persian — ۱۲۳');await formPick('Position','top-left','top-left');
 const first=dialog().getByRole('checkbox',{name:'Show on First Page',exact:true});if(!await first.isChecked())await first.click();assert(await first.isChecked());await shot('02-number-format-fa-top-left');
 const [saved]=await Promise.all([put(),dialog().getByRole('button',{name:'Save',exact:true}).click()]);assert.equal(saved.status(),200);await dialog().waitFor({state:'hidden'});
 const base=await state(),n=base.p.pageNumberDefinition;assert.equal(n.pageNumberDigits,'fa');assert.equal(n.pageNumberPosition,'top-left');assert.equal(n.showOnFirstPage,true);
 const selector=id=>editor.locator('.v287-page-slot[data-v287-page="'+id+'"]').first();
 const fa=i=>String(i).replace(/[0-9]/g,x=>'۰۱۲۳۴۵۶۷۸۹'[x]);
 async function num(id,index){
   const pg=selector(id);await pg.waitFor();await pg.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));const number=pg.locator('[data-v13-object-id="shared-page-number-'+n.id+'"]');await number.waitFor();
   assert.equal(await number.count(),1);
   const flow=await number.evaluate(p=>{const a=p.getBoundingClientRect(),b=p.closest('.v13-page-surface').getBoundingClientRect();return {text:p.textContent.trim(),left:a.x-b.x,top:a.y-b.y,scale:b.width/p.closest('.v13-page-surface').offsetWidth};});
   assert.equal(flow.text,fa(index));assert(Math.abs(flow.left/flow.scale-n.pageNumberMargin)<1.5,JSON.stringify(flow));assert(Math.abs(flow.top/flow.scale-n.pageNumberMargin)<1.5,JSON.stringify(flow));return flow;
 }
 r.initialDisplayed=[];
 for(const [i,id] of base.ids.entries()){r.initialDisplayed.push(await num(id,i+1));await shot('03-before-number-page-'+(i+1));}
 await selector(base.ids[0]).evaluate(t=>t.scrollIntoView({block:'center',inline:'center'}));await shot('03-first-page-fa-position');
 const oldRev=base.w.revision;await ctl.click();await dialog().waitFor();await shot('04-second-number-opens-same-singleton');
 await dialog().getByRole('button',{name:'Cancel',exact:true}).click();assert.equal((await state()).w.revision,oldRev);assert.equal((await state()).p.pageNumberDefinition.id,n.id);
 const [added]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(added.status(),200);
 const plus=await state();assert.equal(plus.ids.length,base.ids.length+1);const latest=plus.ids.find(x=>!base.ids.includes(x));assert(latest);
 await num(latest,plus.ids.indexOf(latest)+1);await selector(latest).evaluate(t=>t.scrollIntoView({block:'center',inline:'center'}));await shot('05-new-page-inherits-number');
 const up=page.getByRole('button',{name:'جابه‌جایی صفحه به بالا',exact:true});
 const oldIndex=plus.ids.indexOf(latest);assert(oldIndex>0);const expectedIds=plus.ids.slice();[expectedIds[oldIndex],expectedIds[oldIndex-1]]=[expectedIds[oldIndex-1],expectedIds[oldIndex]];
 const [moved]=await Promise.all([put(),up.nth(oldIndex).click()]);assert.equal(moved.status(),200);
 const after=await state();assert.deepEqual(after.ids,expectedIds);assert.deepEqual(after.p.pageNumberDefinition,n);
 r.reorderedDisplayed=[];for(const [i,id] of after.ids.entries()){r.reorderedDisplayed.push(await num(id,i+1));await shot('06-after-number-page-'+(i+1));}
 await selector(latest).evaluate(t=>t.scrollIntoView({block:'center',inline:'center'}));await shot('06-page-move-renumbers-existing-objects');
 assert.equal(after.p.pages.flatMap(x=>x.visualObjects||[]).filter(x=>x.type==='pageNumber').length,0);
 const db2=new DatabaseSync(file,{readOnly:true});r.scopedOrder=db2.prepare('SELECT Id FROM PB_Page WHERE ProjectId=? AND PortfolioId=? ORDER BY Position').all(id,pfId).map(x=>x.Id);
 assert.deepEqual(r.scopedOrder,after.ids);assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
 db2.close();
 // Save the independently completed Page Number witness even if the next half fails.
 r.numbers={id:n.id,settings:[n.pageNumberDigits,n.pageNumberPosition,n.showOnFirstPage],count:after.ids.length,states:'all independent page values and no duplicate'};
 const disk=new DatabaseSync(file,{readOnly:true});
 try{const row=disk.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();assert.equal(row.Revision,after.w.revision);const sqlPortfolio=JSON.parse(row.Payload).portfolios.find(x=>x.id===pfId);assert.deepEqual(sqlPortfolio.pageNumberDefinition,n);r.sqlite={revision:row.Revision,exactDefinition:true,foreignKeyErrors:0};}finally{disk.close();}
 await page.reload({waitUntil:'domcontentloaded'});await editor.waitFor();const reopened=await state();assert.deepEqual(reopened.p.pageNumberDefinition,n);await num(reopened.ids[0],1);await shot('07-reload-retains-independent-persian-number');assert.equal(errors.length,0);r.status='PASS';
 }
 await ctx.close();page=null;await stop();
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'actual-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
})();
