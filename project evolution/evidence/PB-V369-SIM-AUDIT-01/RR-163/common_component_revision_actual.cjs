'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-163',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr163-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const previous=JSON.parse(fs.readFileSync(path.join(lab,'output/RR-162/results.json'),'utf8'));assert.equal(previous.status,'PASS');
  const reference=previous.persisted.definition,ra=previous.persisted.source,rb=previous.persisted.destination,oldText=reference.objects.find(o=>o.type==='text').text,newText='متن نسخهٔ دوم | RR163 V2';
  const read=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(t=>t.id===pfId);return {w,m,p,def:m.customComponents.find(t=>t.id===reference.id)};};
  const start=await read();assert.deepEqual(start.def,reference);const docs=start.p.pages.slice(0,3);assert(docs[0].visualObjects.some(o=>o.id===ra)&&docs[1].visualObjects.some(o=>o.id===rb));
  const doc=i=>editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id="'+docs[i].id+'"]').first();
  const shot=n=>page.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
  const stateObj=async(i,o)=>(await read()).p.pages.find(p=>p.id===docs[i].id).visualObjects.find(t=>t.id===o);
  const pinRev=o=>o?.geCommonPin?.definitions.find(d=>d.id===o.geCommonPin.root)?.geRevision;
  const geom=o=>[o.x,o.y,o.w,o.h];
  const waitUntil=async(fn,label)=>{for(let i=0;i<90;i++){const x=await fn();if(x)return x;await wait(90);}throw Error(label);};
  const el=(i,o)=>doc(i).locator('[data-v13-surface] [data-v13-object-id="'+o+'"]:visible').first();
  const point=async n=>{await n.waitFor();await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));return n.evaluate(t=>{const b=t.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,p=t.getRootNode().elementFromPoint(x,y);return {x,y,hit:p?.closest('[data-v13-object-id]')?.dataset.v13ObjectId,button:p?.closest('button')===t};});};
  const open=async i=>{if(!await doc(i).isVisible())await page.locator('.pb-content').getByText(String(i+1)+'. '+docs[i].title,{exact:true}).filter({visible:true}).first().click();await doc(i).waitFor();return doc(i);};
  const expose=async(i,o)=>{await open(i);const n=el(i,o),q=await point(n);assert.equal(q.hit,o);await page.mouse.click(q.x,q.y);await wait(250);await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));return n;};
  const scopedVisual=async(i,o,text,label)=>{
    const n=await expose(i,o);const contents=await n.innerText();assert(contents.includes(text),JSON.stringify({contents,text}));
    assert.equal(await n.locator('[data-nsp-layout-issue]').count(),0);await shot(label);
  };
  const mirror=(selector,label)=>editor.evaluateHandle((n,{selector,label})=>[...n.querySelectorAll('[data-pb-visible-control]')].find(b=>b.__portfolioOriginal?.matches(selector)&&b.getClientRects().length&&(!label||b.textContent.includes(label))),{selector,label});
  const versionPane=async(i,o,policy,v)=>{
    const n=await expose(i,o);const special=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
    if(!await special.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
    const lock=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await lock.count())await lock.click();
    const accessible=policy==='pinned'?'سنجاق نسخهٔ انتخابی و وابستگی‌ها':'اتصال به نسخه جاری';
    const b=page.getByRole('button',{name:accessible,exact:true}).filter({visible:true}).first();
    if(!await b.isVisible())await special.click();
    await b.waitFor();
    if(policy==='pinned'){
      const orig=editor.locator('[data-ge04-component-version]').first();
      if(await orig.inputValue()!==String(v)){
        const h=(await mirror('[data-ge04-component-version]')).asElement();
        assert(h,'visible revision selector');
        const input=editor.locator('[data-ge04-component-version] + .pb-ant-island').getByRole('combobox');await input.press('ArrowDown');
        const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:new RegExp('^v'+v+'(?: |$)')}).first();await option.waitFor();
        const pt=await option.boundingBox();assert(pt);await page.mouse.click(pt.x+pt.width/2,pt.y+pt.height/2);assert.equal(await orig.inputValue(),String(v));
      }
    }
    await b.scrollIntoViewIfNeeded();await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));
    const q=await b.evaluate(t=>{const r=t.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:t.getRootNode().elementFromPoint(x,y)?.closest('button')===t};});assert(q.hit,JSON.stringify(q));
    return q;
  };
  const confirmPolicy=async(q)=>{
    let nativeDone;const native=new Promise(r=>{nativeDone=r;});const h=async(d)=>{r.confirmations=(r.confirmations||[]).concat(d.message());nativeDone(true);if(d.type()==='confirm')await d.accept();else await d.dismiss();};
    page.on('dialog',h);
    try{
      await page.mouse.click(q.x,q.y);
      const box=page.getByRole('dialog').filter({visible:true}).last();
      const isNative=await Promise.race([native,box.waitFor({timeout:6500}).then(()=>false)]);
      if(!isNative){await shot('relink-confirmation-actual');const action=box.getByRole('button',{name:'تأیید',exact:true});await action.click();}
    }finally{page.off('dialog',h);}
  };
  const myLibrary=async i=>{
    await open(i);const sidebar=page.locator('.pb-sidebar'),ops=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});
    if(await ops.getAttribute('aria-expanded')!=='true')await ops.click();
    await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^کامپوننت‌های من$/}).click();
    const h=page.getByRole('heading',{name:/کامپوننت‌های من/}).first(),save=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).first();
    await Promise.race([h.waitFor(),save.waitFor()]);if(await save.isVisible()){await shot('save-and-return-to-library-page-'+i);await save.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();}
    await h.waitFor();
  };
  const beforeA=await stateObj(0,ra),beforeB=await stateObj(1,rb);assert(!beforeA.geCommonPin&&!beforeB.geCommonPin);
  await scopedVisual(0,ra,oldText,'original-v1-live-before-pinning');
  let q=await versionPane(0,ra,'pinned',1);await page.mouse.click(q.x,q.y);
  const pinnedA=await waitUntil(async()=>{const o=await stateObj(0,ra);return pinRev(o)===1&&o;},'A actual v1 pin');assert.deepEqual(geom(pinnedA),geom(beforeA));
  await scopedVisual(0,ra,oldText,'old-instance-pinned-to-v1');
  await myLibrary(1);await shot('library-v1-before-editing');
  const edit=page.getByRole('button',{name:'ویرایش',exact:true}).filter({visible:true}).first();await edit.click();
  const draft=editor.locator('[data-v13-surface] [data-v13-object-id="'+reference.objects.find(o=>o.type==='text').id+'"]:visible').first();
  const label=page.locator('.pb-content input[value='+JSON.stringify(reference.name)+']:visible').first();await label.waitFor();assert.equal(await label.inputValue(),reference.name);await shot('common-definition-edit-surface-v1');
  const hit=await point(draft);assert.equal(hit.hit,reference.objects.find(o=>o.type==='text').id);await page.mouse.click(hit.x,hit.y);await wait(700);
  const hit2=await point(draft);assert.equal(hit2.hit,hit.hit);await page.mouse.dblclick(hit2.x,hit2.y,{delay:45});
  const text=editor.locator('textarea[data-v18-inline-editor]:visible').first();await text.waitFor();assert.equal(await text.inputValue(),oldText);
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:url});await page.evaluate(v=>navigator.clipboard.writeText(v),newText);
  await text.press('Control+a');await text.press('Control+v');assert.equal(await text.inputValue(),newText);await shot('v2-draft-edit-real-inline-text');
  await text.press('Control+Enter');await wait(350);await draft.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));assert((await draft.textContent()).includes(newText));
  const btn=page.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).filter({visible:true}).first();await btn.click();await doc(1).waitFor();
  const v2=await waitUntil(async()=>{const p=await read();return p.def.geRevision===2&&p;},'submitted and committed V2');
  assert(v2.def.objects.find(x=>x.type==='text').text===newText&&v2.def.geCommonRevisions[0].revision===1);
  assert(v2.def.geCommonRevisions[0].pin.definitions.find(x=>x.id===reference.id).objects.find(x=>x.type==='text').text===oldText);
  await scopedVisual(1,rb,newText,'previous-live-instance-follows-v2');
  await scopedVisual(0,ra,oldText,'pinned-instance-keeps-v1-after-v2');
  assert.equal(pinRev(await stateObj(0,ra)),1);assert.deepEqual(geom(await stateObj(0,ra)),geom(beforeA));assert.deepEqual(geom(await stateObj(1,rb)),geom(beforeB));
  await myLibrary(2);await shot('library-now-shows-revision-v2');
  await page.getByRole('button',{name:'درج کامپوننت در صفحه',exact:true}).filter({hasText:reference.name,visible:true}).first().click();await doc(2).waitFor();
  const rc=await waitUntil(async()=>{const p=await read();return p.p.pages.find(x=>x.id===docs[2].id).visualObjects.find(x=>x.componentId===reference.id)?.id;},'new v2 instance');
  assert(rc!==ra&&rc!==rb);await scopedVisual(2,rc,newText,'new-v2-library-instance-visible');
  q=await versionPane(1,rb,'pinned',1);await shot('version-menu-archive-one-selected-before-revert');await page.mouse.click(q.x,q.y);
  const pinB=await waitUntil(async()=>{const o=await stateObj(1,rb);return pinRev(o)===1&&o;},'old live instance explicitly reverts to archive 1');assert.deepEqual(geom(pinB),geom(beforeB));
  await scopedVisual(1,rb,oldText,'explicit-revert-displays-archived-v1');
  q=await versionPane(1,rb,'live',2);await confirmPolicy(q);await waitUntil(async()=>!(await stateObj(1,rb)).geCommonPin,'explicit Live relink');
  await scopedVisual(1,rb,newText,'relinked-instance-follows-v2-again');
  await page.reload({waitUntil:'domcontentloaded'});await scopedVisual(1,rb,newText,'after-reload-live-v2');await scopedVisual(0,ra,oldText,'after-reload-pinned-v1');await scopedVisual(2,rc,newText,'after-reload-new-v2');
  const finish=await read(),fA=await stateObj(0,ra),fB=await stateObj(1,rb),fC=await stateObj(2,rc);assert.equal(pinRev(fA),1);assert(!fB.geCommonPin&&!fC.geCommonPin);assert.deepEqual(geom(fA),geom(beforeA));assert.deepEqual(geom(fB),geom(beforeB));assert.deepEqual(finish.def,v2.def);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const stored=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload),p=stored.portfolios.find(x=>x.id===pfId);
  assert.deepEqual(stored.customComponents.find(o=>o.id===reference.id),finish.def);
  for(const [i,v] of [[0,fA],[1,fB],[2,fC]]){const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,docs[i].id);assert(row);assert.deepEqual((row.PagePayload?JSON.parse(row.PagePayload):p.pages.find(x=>x.id===docs[i].id)).visualObjects.find(x=>x.id===v.id),v);}
  db2.close();r.verified={v1Pinned:fA.id,oldLiveV2:fB.id,newLiveV2:fC.id,definitionId:finish.def.id,revisions:[1,2],archiveExact:true,retainsFrame:true,sqliteExact:true};
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'common-revision-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
