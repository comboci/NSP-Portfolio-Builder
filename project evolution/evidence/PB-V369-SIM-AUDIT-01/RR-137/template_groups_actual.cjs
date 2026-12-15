'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const rightClick=process.argv[3]==='--right-click';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-137',rightClick?'right-click':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr137-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const groups=async()=>{const ws=await json('/api/v1/workspace');const m=JSON.parse(ws.payload);return {revision:ws.revision,groups:m.templateCategories||[],templates:m.templates||[]};};
  const find=async name=>(await groups()).groups.find(x=>x.name===name);
  const located=title=>page.locator('.pb-content').getByText(title,{exact:true}).filter({visible:true}).first();
  const top='RR137 Root',sub='RR137 Child',target='RR137 Destination',renamed='RR137 Child Renamed',empty='RR137 Empty';
  const action=async(title,command)=>{
   const root=title==='گروه‌بندی قالب‌ها';
   if(rightClick){
    const target=root?page.getByRole('button',{name:/همهٔ قالب‌ها/}).first():page.getByRole('button',{name:title,exact:true});
    await target.evaluate(el=>{
     if(window.rr137Context)return;
     window.rr137Context=[];el.getRootNode().addEventListener('contextmenu', e=>{
      const t=e.target,o=t.closest('[data-pb-visible-control]')?.__portfolioOriginal;
      window.rr137Context.push({trusted:e.isTrusted,text:t.textContent.trim().slice(0,80),target:String(t.className),originalClass:o?.className,group:!!t.closest('.v206-tree-row'),library:!!t.closest('.v206-library')});
     },true);
    });
    await target.click({button:'right'});
    r.contextEvents=await page.evaluate(()=>window.rr137Context);
    r.menuState||=[];r.menuState.push(await target.evaluate(el=>{
     const r=el.getRootNode();
     return [...r.querySelectorAll('.v211-context-menu,.pb-context-menu')].map(n=>({class:n.className,label:n.getAttribute('aria-label'),text:n.textContent,box:[n.offsetWidth,n.offsetHeight]}));
    }));


    const item=page.getByRole('menuitem',{name:command,exact:true});
    await item.waitFor();await page.screenshot({path:path.join(out,'context-'+String((r.contextCount=(r.contextCount||0)+1))+'.png')});
    await item.click();return;
   }

   const group=root?located(title):page.getByRole('button',{name:title,exact:true});
   const row=group.locator('xpath=ancestor::section[.//div[contains(@class,"ant-collapse")]][1]');
   const item=row.getByRole('button',{name:command,exact:true});
   if(!await item.isVisible())await row.getByText('•••',{exact:true}).first().click();
   await item.click();
  };
  const setPrompt=async(label,value,validate)=>{
   const p=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await p.waitFor();
   const body=await p.innerText();if(validate)validate(body);
   await page.screenshot({path:path.join(out,label+'-prompt.png')});
   if(value===null)await p.getByRole('button',{name:'انصراف',exact:true}).click();
   else {await p.getByRole('textbox').fill(value);await p.getByRole('button',{name:'تأیید',exact:true}).click();}
   return body;
  };
  const writes=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const create=async(parent,name,label)=>{
   const prior=await groups();await action(parent||'گروه‌بندی قالب‌ها',parent?'＋ زیرگروه جدید':'＋ گروه اصلی جدید');
   const [res]=await Promise.all([writes(),setPrompt(label,name)]);assert.equal(res.status(),200);
   const g=await find(name);assert(g);assert.equal(g.parentId||null,parent?(await find(parent)).id:null);assert.equal((await groups()).revision,prior.revision+1);
   await page.screenshot({path:path.join(out,label+'-result.png')});return g;
  };
  const original=await groups();
  const root=await create(null,top,'root'),child=await create(top,sub,'child'),dest=await create(null,target,'destination');
  await action(sub,'تغییر نام');
  const [rename]=await Promise.all([writes(),setPrompt('rename-child',renamed)]);assert.equal(rename.status(),200);
  assert.equal((await find(renamed)).id,child.id);
  await page.screenshot({path:path.join(out,'rename-child-result.png')});
  const before=await groups();await action(top,'انتقال گروه');
  await setPrompt('reject-cycle-and-invalid','99999',msg=>assert(!msg.includes(renamed),'Descendants may not be move destinations'));
  await page.getByText('مقصد نامعتبر است.',{exact:true}).waitFor();
  await page.screenshot({path:path.join(out,'reject-invalid-result.png')});assert.deepEqual(await groups(),before);
  await action(top,'حذف گروه خالی');
  await page.getByText('ابتدا زیرگروه‌های این گروه را جابه‌جا یا حذف کنید.',{exact:true}).waitFor();
  await page.screenshot({path:path.join(out,'reject-nonempty-result.png')});assert.deepEqual(await groups(),before);
  await action(renamed,'انتقال گروه');
  const p=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await p.waitFor();
  const choices=(await p.innerText()).split('\n');const option=choices.find(x=>x.trim().endsWith(target));assert(option,choices.join('\n'));const pick=option.trim().match(/^([0-9]+)\s*—/)[1];
  const [move]=await Promise.all([writes(),setPrompt('move-child',pick)]);assert.equal(move.status(),200);assert.equal((await find(renamed)).parentId,dest.id);assert.equal((await find(renamed)).id,child.id);
  await page.screenshot({path:path.join(out,'move-child-result.png')});
  const fixtureTitle='RR137 real search template';
  await action(renamed,'＋ قالب جدید');
  const [ct]=await Promise.all([writes(),setPrompt('template-in-child',fixtureTitle)]);assert.equal(ct.status(),200);
  const withTemplate=await groups();const createdTemplate=withTemplate.templates.find(t=>t.name===fixtureTitle);
  assert(createdTemplate);assert.equal(createdTemplate.categoryId,child.id);
  await page.screenshot({path:path.join(out,'template-in-child-result.png')});
  await page.locator('.pb-sidebar').getByText('داشبورد',{exact:true}).click();
  await page.getByRole('button',{name:'کتابخانه قالب‌ها',exact:true}).click();
  await page.getByRole('heading',{name:'طراحی قالب‌ها',exact:true}).waitFor();
  const childButton=page.getByRole('button',{name:renamed,exact:true});
  if(!await childButton.isVisible())await page.getByRole('button',{name:'بازکردن شاخهٔ '+target,exact:true}).click();
  await childButton.waitFor();

  await action(renamed,'حذف گروه خالی');
  await page.getByText('ابتدا قالب‌های این گروه را جابه‌جا یا حذف کنید.',{exact:true}).waitFor();
  await page.screenshot({path:path.join(out,'reject-template-nonempty.png')});assert.deepEqual(await groups(),withTemplate);
  const search=page.getByRole('searchbox',{name:'جستجو در گروه‌ها و قالب‌ها',exact:true});
  await search.fill(renamed);await search.press('Tab');await located(fixtureTitle).waitFor();
  await page.screenshot({path:path.join(out,'search-renamed-child.png')});
  await search.fill('RR137 definitely no matching record');await search.press('Tab');
  const matches=page.locator('.pb-content').getByText(fixtureTitle,{exact:true});
  await matches.first().waitFor({state:'hidden'});
  r.noMatchBody=(await page.locator('.pb-content').innerText()).slice(-2000);
  r.libraryIconBoxes=await page.locator('.pb-content svg.v213-tree-icon:visible').evaluateAll(ns=>ns.map(x=>[Math.round(x.getBoundingClientRect().width),Math.round(x.getBoundingClientRect().height)]));
  await page.screenshot({path:path.join(out,'search-no-match.png')});
  assert(r.libraryIconBoxes.length&&r.libraryIconBoxes.every(([w,h])=>w>0&&w<=30&&h>0&&h<=30),JSON.stringify(r.libraryIconBoxes));
  await search.fill('');await search.press('Tab');
  const emptyGroup=await create(null,empty,'empty');
  await action(empty,'حذف گروه خالی');
  const confirm=page.locator('.ant-popconfirm:visible');await confirm.waitFor();await page.screenshot({path:path.join(out,'delete-empty-confirm.png')});
  const [del]=await Promise.all([writes(),confirm.getByRole('button',{name:'حذف',exact:true}).click()]);assert.equal(del.status(),200);
  assert(!(await groups()).groups.some(x=>x.id===emptyGroup.id));await page.screenshot({path:path.join(out,'delete-empty-result.png')});
  const final=await groups();assert.deepEqual(final.templates.filter(t=>t.id!==createdTemplate.id),original.templates);
  assert.equal(final.templates.find(t=>t.id===createdTemplate.id).categoryId,child.id);
  assert(final.templates.every(t=>final.groups.some(g=>g.id===t.categoryId)));
  await ctx.close();page=null;await stop();
  const verify=new DatabaseSync(file,{readOnly:true}),dbState=JSON.parse(verify.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  assert.deepEqual(dbState.templateCategories,final.groups);assert.deepEqual(verify.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(verify.prepare('PRAGMA integrity_check').get().integrity_check,'ok');verify.close();
  Object.assign(r,{root:root.id,destination:dest.id,child:child.id,deleted:emptyGroup.id,childParent:dest.id,invalidAndCycleUnchanged:true,nonemptyUnchanged:true,templatesUnchanged:original.templates.length,createdTemplateId:createdTemplate.id,createdTemplateCategory:createdTemplate.categoryId,sqliteIntegrity:'ok',foreignKeys:0,network});
 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'group-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
