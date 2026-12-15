'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-144',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr144-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const [fresh]=await Promise.all([put(),page.getByRole('button',{name:'افزودن صفحه',exact:true}).click()]);assert.equal(fresh.status(),200);
  const doc=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await doc.waitFor();
  const pid=await doc.getAttribute('data-v13-page-id');assert(!original.pages.some(x=>x.id===pid));
  await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const toggle=page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();await toggle.click();
  const lookup=async()=>{const ws=await json('/api/v1/workspace'),m=JSON.parse(ws.payload);return {ws,m,p:m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid)}};
  const visibleTools=await editor.evaluate(root=>[...root.querySelectorAll('[data-pb-visible-control]')].flatMap(el=>{
   const o=el.__portfolioOriginal;if(!o?.closest('[data-v220-toolbox-slot]')||!el.getClientRects().length||el.disabled)return[];
   return [{type:o.dataset.v13Type||null,id:o.dataset.nspInsert||null,label:el.getAttribute('aria-label')||el.textContent.trim()}];
  }));assert(visibleTools.some(x=>x.type==='shape'));r.offered=visibleTools;r.directEllipse=visibleTools.some(x=>/^(circle|ellipse)$/.test(x.type||''));
  await page.screenshot({path:path.join(out,'actual-basic-shape-inventory.png'),animations:'disabled'});
  const model=await lookup();
  assert(!model.p.visualObjects?.length);
  const shape={id:'rr144-elliptic-circle',name:'RR144 ellipse probe',type:'circle',x:75,y:110,w:110,h:110,background:'#6b4e9b',color:'#152638',fontSize:20,text:'',visible:true,locked:false};
  model.p.visualObjects=[shape];model.m.pages=model.m.pages.map(p=>p.id===pid?model.p:p);
  const inserted=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:model.ws.revision,payload:JSON.stringify(model.m)})});
  assert.equal(inserted.status,200);r.fixtureInjection='Supported circle schema through ordinary authenticated CAS Workspace write; direct toolbox control was not observed; not claimed as UI creation.';
  await page.reload({waitUntil:'domcontentloaded'});
  const obj=doc.locator('[data-v13-object-id="'+shape.id+'"]:visible');await obj.waitFor();await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await obj.click({position:{x:55,y:45}});await obj.waitFor();await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.screenshot({path:path.join(out,'circle-native-scene.png'),animations:'disabled'});
  const ensure=async(name)=>{
   const item=page.locator('.pb-content').getByText(name,{exact:true}).filter({visible:true}).first();
   if(!await item.isVisible())await page.locator('.pb-content').getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();
   if(await pin.count())await pin.click();await item.click();
  };
  const value=async()=> (await lookup()).p.visualObjects.find(x=>x.id===shape.id);
  const number=async(k,want)=>{
   let c=await editor.evaluateHandle((root,k)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(x=>x.__portfolioOriginal?.dataset.v13Property===k&&x.getClientRects().length),k);
   if(!c.asElement()){await ensure('عمومی');c=await editor.evaluateHandle((root,k)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(x=>x.__portfolioOriginal?.dataset.v13Property===k&&x.getClientRects().length),k);}
   assert(c.asElement());const i=await c.asElement().$('input')||c.asElement();await i.fill(String(want));await i.press('Tab');
   for(let t=0;t<35&&(await value())[k]!==want;t++)await wait(80);
   assert.equal((await value())[k],want);await c.dispose();await obj.scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(out,'ellipse-size-'+k+'.png'),animations:'disabled'});
  };
  await ensure('عمومی');await number('w',145);await number('h',80);
  await ensure('اختصاصی');
  const w=editor.locator('.v18-color-field[data-v18-for="property:background"]').filter({visible:true}).first();await w.waitFor();
  await w.getByRole('button',{name:/انتخاب رنگ/}).filter({visible:true}).first().click();const hex=w.locator('input[placeholder="#RRGGBB"]').filter({visible:true}).first();await hex.fill('#8b2480');await hex.press('Enter');
  for(let t=0;t<35&&(await value()).background!=='#8b2480';t++)await wait(80);
  r.stored=await value();assert.deepEqual([r.stored.type,r.stored.w,r.stored.h,r.stored.background],['circle',145,80,'#8b2480']);
  await page.reload({waitUntil:'domcontentloaded'});await obj.waitFor();await obj.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const facts=()=>obj.evaluate(n=>{const b=n.getBoundingClientRect(),k=getComputedStyle(n);return [b.width,b.height,k.borderRadius,k.backgroundColor];});
  r.scene=await facts();assert.deepEqual(r.scene,[145,80,'50%','rgb(139, 36, 128)']);
  await page.screenshot({path:path.join(out,'ellipse-actual-scene-reload.png'),animations:'disabled'});
  let prints=0;await page.exposeFunction('rr144Bridge',()=>{prints++;});await page.evaluate(()=>{window.print=()=>window.rr144Bridge();});
  const previewControl=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();if(!await previewControl.isVisible())await page.locator('.v284-main > summary').first().click();await previewControl.click();
  const dialog=page.getByRole('dialog').filter({visible:true}).last();const previewObj=dialog.locator('[data-v13-object-id="'+shape.id+'"]:visible');await previewObj.waitFor();await previewObj.scrollIntoViewIfNeeded();
  assert.equal(await previewObj.evaluate(n=>getComputedStyle(n).borderRadius),'50%');await page.screenshot({path:path.join(out,'ellipse-print-preview.png'),animations:'disabled'});
  await dialog.getByRole('button',{name:/چاپ.*PDF/}).first().click();
  for(let i=0;i<70&&prints===0;i++){
   const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});
   if(await ask.isVisible()){await page.screenshot({path:path.join(out,'ellipse-print-confirm.png'),animations:'disabled'});await ask.getByRole('button',{name:'تأیید',exact:true}).click();}
   await wait(100);
  }
  assert.equal(prints,1);
  await page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print').waitFor({state:'attached'});
  await page.pdf({path:path.join(out,'ellipse-native.pdf'),preferCSSPageSize:true,printBackground:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 }r.status='PASS_INTERNAL_SCHEMA_ONLY';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'ellipse-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,scene:r.scene,directEllipse:r.directEllipse}));}})();
