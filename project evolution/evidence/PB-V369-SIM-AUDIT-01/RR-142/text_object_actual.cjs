'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-142',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr142-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const addPage=page.getByRole('button',{name:'افزودن صفحه',exact:true});
  const put=()=>page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/'));
  const [createdPage]=await Promise.all([put(),addPage.click()]);assert.equal(createdPage.status(),200);
  const doc=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await doc.waitFor();
  const pid=await doc.getAttribute('data-v13-page-id');assert(!original.pages.some(x=>x.id===pid));
  const state=async()=>{const ws=await json('/api/v1/workspace'),m=JSON.parse(ws.payload);return {rev:ws.revision,page:m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid)};};
  await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first().click();
  const add=await page.locator('.pb-content').evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{
   const d=el.__portfolioOriginal?.dataset;return d?.v13Action==='add'&&d?.v13Type==='text'&&el.getClientRects().length>0;
  }));
  assert(add.asElement(),'visible Text action present');
  const [inserted]=await Promise.all([put(),add.asElement().click()]);assert.equal(inserted.status(),200);await add.dispose();
  const first=(await state()).page.visualObjects.find(x=>x.type==='text');assert(first);
  const object=doc.locator('[data-v13-object-id="'+first.id+'"]:visible');await object.waitFor();await object.scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(out,'added-text.png'),animations:'disabled'});
  await object.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  r.hit=await object.evaluate(n=>{
   const b=n.getBoundingClientRect(),root=n.getRootNode(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2),hit=root.elementFromPoint(x,y);
   window.rr142Clicks=[];for(const k of ['pointerdown','pointerup','click','dblclick'])root.addEventListener(k,e=>window.rr142Clicks.push([k,e.detail,e.isTrusted,e.target.closest('[data-v13-object-id]')?.dataset.v13ObjectId]),true);
   return {x,y,id:n.dataset.v13ObjectId,hit:hit?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};
  });
  assert.equal(r.hit.hit,r.hit.id,JSON.stringify(r.hit));
  await page.mouse.dblclick(r.hit.x,r.hit.y);
  r.eventTrace=await page.evaluate(()=>window.rr142Clicks);
  r.inlineState=await editor.evaluate(n=>[...n.querySelectorAll('textarea')].map(t=>({aria:t.getAttribute('aria-label'),attr:[...t.attributes].map(x=>x.name),value:t.value,visible:t.getClientRects().length>0})));

  const box=editor.locator('textarea[data-v18-inline-editor]:visible').first();
  await box.waitFor();
  const intended='QA English line\nمتن فارسی آزمایشی ۱۲۳';
  await box.fill(intended);
  await box.press('Control+a');await box.press('Control+b');
  await page.screenshot({path:path.join(out,'multiline-english-persian-edit.png'),animations:'disabled'});
  const [updated]=await Promise.all([put(),box.press('Control+Enter')]);assert.equal(updated.status(),200);
  const last=async()=>(await state()).page.visualObjects.find(x=>x.id===first.id);
  const op=(await last());r.storedText=op.text;assert.equal(op.text,intended);
  await object.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'multiline-committed.png'),animations:'disabled'});
  const runs=op.geTextRuns||[];
  const results={fontWeight:{expected:'bold',stored:runs,passed:runs.some(run=>run.style?.bold===true&&run.start===0&&run.end===intended.length)}};
  r.format=results;
  const buttonByOriginal=async(field,value)=>page.locator('.pb-content').evaluateHandle((root,[field,value])=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{
   const o=el.__portfolioOriginal,d=o?.dataset;return el.getClientRects().length&&!el.disabled&&(d?.v13Property===field||d?.v227TextFormat===field)&&(value==null||o.value===value||d?.v227Value===value||d?.v227TextValue===value||d?.v227FormatValue===value);
  }),[field,value]);
  function delay(n){return new Promise(r=>setTimeout(r,n));}
  const fields=['fontFamily','fontSize','fontWeight','color','direction','textAlign'];
  const bindings=()=>page.locator('.pb-content').evaluate(root=>[...root.querySelectorAll('[data-pb-visible-control]')].flatMap(x=>{
   const o=x.__portfolioOriginal,d=o?.dataset;if(!o||!x.getClientRects().length)return[];
   const k=d.v13Property||d.v227TextFormat||d.v13Action;if(!k)return[];return [{k,tag:x.tagName,role:x.getAttribute('role'),title:x.getAttribute('aria-label')||x.title,text:x.textContent?.trim().slice(0,80),originalValue:o.value}];
  }));
  r.availableInitial=await bindings();
  const inspector=page.locator('.pb-content').getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first();
  const specific=()=>page.locator('.pb-content').getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
  async function openSpecific(){
   if(!await specific().isVisible())await inspector.click();
   await specific().waitFor();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();
   if(await pin.count())await pin.click();
   await specific().click();
  }
  await openSpecific();
  r.availableWithInspector=await bindings();
  for(const [field,value] of [['fontFamily','Arial'],['fontSize',26],['color','#477db3'],['direction','ltr'],['textAlign','center']]){
   try{
    let h,orig;
    if(['direction','textAlign'].includes(field)){
     const label=field==='direction'?'چپ به راست LTR':'وسط‌چین';
     const align=page.getByRole('button',{name:label,exact:true}).filter({visible:true}).first();
     if(!await align.isVisible())await page.locator('.pb-content summary[aria-label="تراز"]').first().click();
     await align.click();orig={tag:'TOOLBAR',type:'button'};
    }else if(field==='color'){
     if(!await specific().isVisible())await openSpecific();
     const w=editor.locator('.v18-color-field[data-v18-for="property:color"]').filter({visible:true}).first();await w.waitFor();
     const toggle=w.getByRole('button',{name:/انتخاب رنگ/}).filter({visible:true}).first();await toggle.click();
     const hex=w.locator('input[placeholder="#RRGGBB"]').filter({visible:true}).first();await hex.fill(value);await hex.press('Enter');
     orig={tag:'CUSTOM',type:'color'};
    }else{
     if(!(await buttonByOriginal(field,null)).asElement())await openSpecific();
     h=await buttonByOriginal(field,['direction','textAlign'].includes(field)?value:null);const el=h.asElement();
     if(!el)throw Error('Visible field not found '+field);
     orig=await el.evaluate(n=>({tag:n.__portfolioOriginal?.tagName,type:n.__portfolioOriginal?.type,opts:[...(n.__portfolioOriginal?.options||[])].map(o=>[o.value,o.textContent])}));
     if(orig.tag==='SELECT'){
      const option=orig.opts.find(o=>o[0]===String(value));assert(option);
      await el.click();
      const search=await el.$('input');if(search&&await search.isVisible()&&await search.isEditable())await search.fill(option[1].trim());
      const spot=page.locator('.ant-select-item-option-content').getByText(option[1].trim(),{exact:true}).filter({visible:true}).last();
      await spot.click({timeout:6000});
     }else if(orig.type==='radio'||orig.tag==='BUTTON'){await el.click();}
     else{const control=await el.$('input')||el;await control.fill(String(value));await control.press('Tab');}
    }
    let stored=await last();
    for(let t=0;t<35&&stored[field]!==value;t++){await delay(80);stored=await last();}
    results[field]={expected:value,stored:stored[field],passed:stored[field]===value,tag:orig.tag,type:orig.type};
    await object.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'format-'+field+'.png'),animations:'disabled'});if(h)await h.dispose();
   }catch(e){results[field]={expected:value,passed:false,error:String(e)};await page.screenshot({path:path.join(out,'format-'+field+'-failure.png'),animations:'disabled'}).catch(()=>{});}
  }
  await page.reload({waitUntil:'domcontentloaded'});await object.waitFor();await object.scrollIntoViewIfNeeded();
  r.reloaded=await last();assert.equal(r.reloaded.text,intended);
  r.render=await object.evaluate(n=>{const t=n.querySelector('.v13-object-text'),b=n.getBoundingClientRect();let s=getComputedStyle(t);return {text:t.innerText,width:b.width,height:b.height,dir:s.direction,weight:s.fontWeight,renderedInlineWeights:[...t.querySelectorAll('*')].map(e=>getComputedStyle(e).fontWeight),font:s.fontFamily,align:s.textAlign,color:s.color,size:s.fontSize};});
  assert(r.render.text.includes('QA English line')&&r.render.text.includes('متن فارسی آزمایشی ۱۲۳'));
  assert(r.render.width>0&&r.render.height>0);
  assert(r.render.renderedInlineWeights.some(x=>Number(x)>=700),'Bold ink must survive actual reload');await page.screenshot({path:path.join(out,'text-after-reload.png'),animations:'disabled'});
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status=Object.values(r.format).every(e=>e.passed)?'PASS':'PARTIAL';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'text-object-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,format:r.format,render:r.render}));}})();
