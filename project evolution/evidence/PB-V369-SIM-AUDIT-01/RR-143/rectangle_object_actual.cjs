'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-143',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr143-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const piece=async()=>{const ws=await json('/api/v1/workspace'),m=JSON.parse(ws.payload);return m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(x=>x.type==='shape');};
  await page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first().click();
  const visibleOriginal=async(field,value=null)=>page.locator('.pb-content').evaluateHandle((root,[field,value])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{
   const o=el.__portfolioOriginal,d=o?.dataset;if(!d||!el.getClientRects().length||el.disabled)return false;
   return (d.v13Property===field||d.v13Type===field||d.propertyTab===field)&&(value===null||o.value===value);
  }),[field,value]);
  const sh=(await visibleOriginal('shape')).asElement();assert(sh);
  const [ins]=await Promise.all([put(),sh.click()]);assert.equal(ins.status(),200);
  const first=await piece();assert(first);const obj=doc.locator('[data-v13-object-id="'+first.id+'"]:visible');await obj.waitFor();await obj.scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(out,'rectangle-inserted.png'),animations:'disabled'});
  const ensure=async(name)=>{
   const item=page.locator('.pb-content').getByText(name,{exact:true}).filter({visible:true}).first();
   if(!await item.isVisible())await page.locator('.pb-content').getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();
   if(await pin.count())await pin.click();
   await item.click();
  };
  await ensure('اختصاصی');
  const cases=[['background','#3a8f5a','اختصاصی'],['borderColor','#8e2144','اختصاصی'],['borderWidth',4,'اختصاصی'],['cornerRadius',13,'اختصاصی'],['opacity',0.67,'اختصاصی'],['w',160,'عمومی'],['h',90,'عمومی']];
  r.formatted={};
  for(const [field,want,tab] of cases){
   try{
    if(field==='background'||field==='borderColor'){
     let w=editor.locator('.v18-color-field[data-v18-for="property:'+field+'"]').filter({visible:true}).first();
     if(!await w.isVisible())await ensure(tab);
     await w.getByRole('button',{name:/انتخاب رنگ/}).filter({visible:true}).first().click();
     const hex=w.locator('input[placeholder="#RRGGBB"]').filter({visible:true}).first();
     await hex.fill(want);await hex.press('Enter');
    }else{
     let e=(await visibleOriginal(field)).asElement();
     if(!e){await ensure(tab);e=(await visibleOriginal(field)).asElement();}
     assert(e,'Visible inspector control '+field);
     const i=await e.$('input')||e;
     await i.fill(String(field==='opacity'?Math.round(want*100):want));
     await i.press('Tab');
    }
    let now=await piece();for(let t=0;t<35&&now[field]!==want;t++){await wait(80);now=await piece();}
    r.formatted[field]={expected:want,actual:now[field],passed:now[field]===want};
    await obj.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'rectangle-'+field+'.png'),animations:'disabled'});
   }catch(e){r.formatted[field]={expected:want,passed:false,error:String(e)};await page.screenshot({path:path.join(out,'rectangle-'+field+'-failure.png'),animations:'disabled'}).catch(()=>{});}
  }
  const final=await piece();r.beforeUndo=final;
  const undo=page.getByRole('button',{name:/واگرد.*Ctrl/}).filter({visible:true}).first();r.undo={available:await undo.isVisible()&&await undo.isEnabled()};
  if(r.undo.available){
    await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    const [u]=await Promise.all([put(),undo.click()]);assert.equal(u.status(),200);
    const previous=await piece();r.undo.restoredHeight=previous.h;r.undo.onlyExpectedField=previous.h===first.h&&Object.keys(final).filter(k=>k!=='h').every(k=>JSON.stringify(previous[k])===JSON.stringify(final[k]));
    await obj.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'rectangle-undo-height.png'),animations:'disabled'});
    const redo=page.getByRole('button',{name:/انجام مجدد.*Ctrl|Redo.*Ctrl/}).filter({visible:true}).first();
    if(await redo.isVisible()&&await redo.isEnabled()){
     const [e]=await Promise.all([put(),redo.click()]);assert.equal(e.status(),200);r.undo.redoExact=JSON.stringify(await piece())===JSON.stringify(final);
    }
  }
  await page.reload({waitUntil:'domcontentloaded'});await obj.waitFor();await obj.scrollIntoViewIfNeeded();
  r.storedAfterReload=await piece();
  r.render=await obj.evaluate(n=>{const s=getComputedStyle(n),b=n.getBoundingClientRect();return {w:b.width,h:b.height,fill:s.backgroundColor,stroke:s.borderColor,strokeWidth:s.borderTopWidth,radius:s.borderRadius,opacity:s.opacity};});
  await page.screenshot({path:path.join(out,'rectangle-after-reload.png'),animations:'disabled'});
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status=Object.values(r.formatted).every(x=>x.passed)&&r.undo.onlyExpectedField&&r.undo.redoExact&&r.render.w===160&&r.render.h===90?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'rectangle-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,formatted:r.formatted,undo:r.undo,render:r.render}));}})();
