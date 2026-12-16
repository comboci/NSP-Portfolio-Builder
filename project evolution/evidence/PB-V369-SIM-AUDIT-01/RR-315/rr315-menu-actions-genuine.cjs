'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const rightClick=process.argv[3]==='--right-click';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-315',process.argv[3]);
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr315-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  await page.getByRole('button',{name:'کتابخانه قالب‌ها',exact:true}).click();
  await page.getByRole('heading',{name:'طراحی قالب‌ها',exact:true}).waitFor();

  const heading=page.getByRole('heading',{name:'طراحی قالب‌ها',exact:true});
  const content=page.locator('.pb-content');
  const roots=page.getByRole('button',{name:/همهٔ قالب‌ها/}).filter({visible:true});
  const group=page.getByRole('button',{name:'RR137 Child Renamed',exact:true});
  const template=content.locator('button').filter({hasText:/^RR137 real search template$/}).filter({visible:true}).first();
  for(const name of ['RR137 Destination','RR137 Child Renamed']){
   const unopened=page.getByRole('button',{name:'بازکردن شاخهٔ '+name,exact:true});
   if(await unopened.isVisible())await unopened.click();
  }
  await group.waitFor();await template.waitFor();
  await page.evaluate(()=>{const root=document.querySelector('#portfolio-root').shadowRoot;globalThis.rr315=[];
    for(const name of ['contextmenu','click','keydown'])root.addEventListener(name,e=>{
      if(name==='click'&&e.target?.getAttribute?.('role')!=='menuitem')return;
      const t=e.target,orig=t.closest?.('[data-pb-visible-control]')?.__portfolioOriginal??t;
      const record={type:e.type,key:e.key??null,trusted:e.isTrusted,text:t.textContent?.trim().slice(0,65),sourceClass:typeof orig.className==='string'?orig.className:null,sourceAction:orig.dataset?.v137Action??null,sourceId:orig.dataset?.v137Id??null,group:orig.closest?.('.v206-tree-row')?.dataset?.v210DropId??null,library:!!orig.closest?.('.v206-library'),pointer:[e.clientX??null,e.clientY??null]};
      queueMicrotask(()=>{record.prevented=e.defaultPrevented;record.menuNodes=[...root.querySelectorAll('.v211-context-menu,.pb-context-menu')].map(n=>({class:n.className,label:n.getAttribute('aria-label'),text:n.textContent?.trim().slice(0,150),id:n.querySelector('button')?.dataset?.v137Id??null}));globalThis.rr315.push(record);});
    },true);
  });
  const cases=[
   [roots.first(),'＋ گروه اصلی جدید','root'],
   [group,'＋ زیرگروه جدید','group'],
   [template,'پیش‌نمایش','template']
  ];
  r.cases=[];
  for(const [trigger,item,label] of cases){
   await heading.click();await trigger.scrollIntoViewIfNeeded();
   const b=await trigger.boundingBox();assert(b);await trigger.click({button:'right'});
   const hit=page.locator('.pb-context-menu:visible').getByRole('menuitem',{name:item,exact:true});
   const displayed=await hit.waitFor({state:'visible',timeout:900}).then(()=>true,()=>false);
   const snapshot=await page.evaluate(()=>{const root=document.querySelector('#portfolio-root').shadowRoot;return [...root.querySelectorAll('.v211-context-menu,.pb-context-menu')].map(n=>{const q=n.getBoundingClientRect();return {class:n.className,text:n.textContent?.trim(),coords:[q.x,q.y,q.width,q.height],actionId:n.querySelector('button')?.dataset?.v137Id??null};});});
   r.cases.push({label,displayed,item,trigger:[b.x,b.y,b.width,b.height],snapshot});
   await page.screenshot({path:path.join(out,'context-'+label+(displayed?'-visible':'-missing')+'.png')});
  }

  await heading.click();
  await group.click();
  const filtered=await page.getByText('RR137 real search template',{exact:true}).filter({visible:true}).count();assert(filtered>=1);
  r.leftClickDidNotWrite=(await json('/api/v1/workspace')).revision===initial.revision;assert(r.leftClickDidNotWrite);
  const row=group.locator('xpath=ancestor::section[.//div[contains(@class,"ant-collapse")]][1]');
  await row.getByText('•••',{exact:true}).first().click();
  const dots=await row.getByRole('button',{name:'＋ زیرگروه جدید',exact:true}).isVisible();r.threeDot=dots;
  await page.screenshot({path:path.join(out,'ordinary-three-dot-menu.png')});
  await heading.click();
  async function action(trigger,name){await trigger.scrollIntoViewIfNeeded();await trigger.click({button:'right'});const hit=page.locator('.pb-context-menu:visible').getByRole('menuitem',{name,exact:true});await hit.waitFor();await hit.click();}
  const view=async()=>{const w=await json('/api/v1/workspace');return {revision:w.revision,p:JSON.parse(w.payload)};};
  const put=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/workspace');
  const prompt=page.getByRole('dialog',{name:'ورود مقدار',exact:true});
  async function submit(name,label){
   await prompt.waitFor();await prompt.getByRole('textbox').fill(name);
   await page.screenshot({path:path.join(out,label+'-prompt.png')});
   const [receipt]=await Promise.all([put(),prompt.getByRole('button',{name:'تأیید',exact:true}).click()]);
   assert.equal(receipt.status(),200);await prompt.waitFor({state:'hidden'});
   const after=await view(),group=after.p.templateCategories.find(x=>x.name===name);assert(group);
   await page.screenshot({path:path.join(out,label+'-saved.png')});return {group,revision:after.revision,http:receipt.status()};
  }
  await action(roots.first(),'＋ گروه اصلی جدید');const parent=await submit('RR315 New Root','context-create-root');assert(!parent.group.parentId);
  const fresh=page.getByRole('button',{name:'RR315 New Root',exact:true});await fresh.waitFor();
  await action(fresh,'＋ زیرگروه جدید');const child=await submit('RR315 New Child','context-create-child');assert.equal(child.group.parentId,parent.group.id);
  // Escape/scroll/recapture on the existing group is not necessary for the
  // preceding immediate fresh-group test. Reopen the original target chain
  // only for the template preview control.
  await roots.first().click();
  for(const name of ['RR137 Destination','RR137 Child Renamed']){
   const unopened=page.getByRole('button',{name:'بازکردن شاخهٔ '+name,exact:true});
   if(await unopened.isVisible())await unopened.click();
  }
  await template.waitFor();const beforeView=await view();await action(template,'پیش‌نمایش');
  const overlay=page.getByRole('dialog').filter({visible:true}).last();await overlay.waitFor();
  assert((await overlay.textContent()).includes('RR137 real search template'));
  await page.screenshot({path:path.join(out,'context-template-preview-opened.png')});
  const afterView=await view();assert.deepEqual(afterView,beforeView);
  r.actualActions={root:parent,child,templatePreviewDidNotWrite:true};
  assert.equal(parent.revision,initial.revision+1);assert.equal(child.revision,initial.revision+2);
  const db2=new DatabaseSync(file,{readOnly:true});const native=db2.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();const stored=JSON.parse(native.Payload);assert.equal(native.Revision,child.revision);assert(stored.templateCategories.some(x=>x.id===child.group.id&&x.parentId===parent.group.id));r.sqlite={revision:native.Revision,integrity:db2.prepare('PRAGMA integrity_check').get().integrity_check,foreignKeys:db2.prepare('PRAGMA foreign_key_check').all().length};db2.close();
  r.contextEvents=await page.evaluate(()=>globalThis.rr315);if(!dots)throw Error('ordinary three-dot menu not visible');assert.deepEqual(errors,[]);
  r.status=r.cases.every(x=>x.displayed)?'PASS':'DEFECT_REPRODUCED';await ctx.close();page=null;await stop();
 }
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'group-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
