'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-177',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr177-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const state=async()=>{const w=await json('/api/v1/workspace');return{w,m:JSON.parse(w.payload)}};
 const until=async(fn,label)=>{for(let i=0;i<95;i++){const z=await fn();if(z)return z;await wait(90);}throw Error(label);};
 const c=page.locator('.pb-content'),dig=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
 const mirror=async selector=>(await c.evaluateHandle((root,s)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(n=>n.getClientRects().length&&!n.disabled&&n.__portfolioOriginal?.matches(s)),selector)).asElement();
 const xml='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 100"><g transform="translate(3 4)" stroke-width="2"><rect x="4" y="5" width="38" height="22" rx="3" fill="#d91d3b"/><circle cx="67" cy="24" r="12" fill="#136cc8"/><ellipse cx="106" cy="21" rx="13" ry="8" fill="#14a849"/><line x1="6" y1="45" x2="44" y2="47" stroke="#202020"/><polyline points="54,45 68,58 82,45" fill="none" stroke="#823ac6"/><polygon points="95,45 115,45 113,62" fill="#d79333"/><path d="M 12 70 L 38 78 L 54 64 Z" fill="#184b61"/></g></svg>';
 const files=Object.fromEntries(Object.entries({valid:xml,malformed:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><g></svg>',unsupported:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><text x="1" y="10">Ordinary unsupported SVG text only</text></svg>',invalidGeometry:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="1" y="1" width="-4" height="9"/></svg>'}).map(([key,data])=>{const p=path.join(out,key+'.svg');fs.writeFileSync(p,data);return [key,p]}));
 r.fixtures=Object.entries(files).map(([name,f])=>({name,hash:dig(fs.readFileSync(f)),bytes:fs.statSync(f).size}));
 const extern=[];page.on('request',req=>{const target=new URL(req.url());if(/^https?:$/.test(target.protocol)&&target.origin!==url)extern.push(target.origin);});
 await editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first().click();
 const button=await until(()=>mirror('[data-v13-action="add"][data-v13-type="vectorPath"]'),'real Vector Path toolbox');await button.click();
 const item=async()=> (await state()).m.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(x=>x.type==='vectorPath');
 const obj=await until(item,'actual vector object saved');const live=()=>doc.locator('[data-v13-object-id="'+obj.id+'"]:visible').first();
 await live().waitFor();await live().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('01-original-editable-vector-placeholder');
 async function props(){
  const n=live();await n.waitFor();await n.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));
  if(!await n.evaluate(x=>x.classList.contains('v13-is-selected'))){
    const h=await n.evaluate(x=>{const b=x.getBoundingClientRect(),xx=b.x+b.width/2,y=b.y+b.height/2;return {x:xx,y,id:x.getRootNode().elementFromPoint(xx,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(h.id,obj.id);await page.mouse.click(h.x,h.y);
  }
  const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  if(!await mirror('[data-nsp-import-svg]'))await sub.click();
 }
 async function openSVG(key){
  await props();const importButton=await until(()=>mirror('[data-nsp-import-svg]'),'real vector Import SVG control');
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),importButton.click()]);assert(!chooser.isMultiple());await chooser.setFiles(files[key]);
 }
 await openSVG('valid');
 const v=await until(async()=> (await item())?.svgData,'actual saved structured SVG');assert.deepEqual(v.viewBox,[0,0,180,100]);assert.equal(v.nodes.length,1);
 const nested=v.nodes[0].children[0];const tags=['rect','circle','ellipse','line','polyline','polygon','path'];
 assert.deepEqual(nested.children.map(x=>x.tag),tags);assert.equal(nested.attrs.transform,'translate(3 4)');assert.equal(nested.children[0].attrs.rx,'3');assert.equal(nested.children[6].attrs.d,'M 12 70 L 38 78 L 54 64 Z');
 const liveSignature=async root=>{
  const t=root.locator('svg[viewBox="0 0 180 100"]').first();await t.waitFor({state:'attached'});
  return t.evaluate(x=>({view:x.getAttribute('viewBox'),group:x.querySelector('g[transform]')?.getAttribute('transform'),children:[...x.querySelector('g[transform]').children].map(n=>({tag:n.localName,attrs:Object.fromEntries([...n.attributes].map(a=>[a.name,a.value]))})),unsupported:x.querySelectorAll('script,foreignObject,text,image').length}));
 };
 const exact=await liveSignature(live());assert.equal(exact.unsupported,0);assert.deepEqual(exact.children,nested.children.map(n=>({tag:n.tag,attrs:n.attrs})));await shot('02-valid-seven-structured-primitives-rendered');
 r.reject=[];
 for(const [key,expectedMessage] of [['malformed',/ساختار فایل SVG معتبر نیست/],['unsupported',/پشتیبانی.نشده.*text/],['invalidGeometry',/ابعاد SVG منفی/]]){
   const before=await state();await openSVG(key);
   const toast=page.locator('.ant-message-notice:visible,.ant-notification-notice:visible,[role="alert"]:visible').filter({hasText:expectedMessage}).last();await toast.waitFor();r.reject.push({key,message:await toast.innerText()});
   await shot('03-rejected-'+key);assert.equal((await state()).w.revision,before.w.revision);assert.deepEqual((await item()).svgData,v);assert.deepEqual(await liveSignature(live()),exact);
 }
 // The import remains an editable Vector Path object even though toolbar edits apply at object scope.
 await props();const general=editor.getByText('عمومی',{exact:true}).filter({visible:true}).first();await general.click();
 const width=editor.locator('[data-v13-property="w"] + .pb-ant-island input:visible,[data-v13-property="w"]:visible').first();await width.waitFor();
 const before=await item();const newWidth=before.w+24;await width.fill(String(newWidth));await width.press('Tab');const mod=await until(async()=>{const x=await item();return x.w===newWidth&&x;},'true editable vector frame');
 assert.deepEqual(mod.svgData,v);await shot('04-editable-vector-frame-resize-keeps-structured-svg');
 await page.evaluate(()=>{window.__rr177Prints=0;window.print=()=>window.__rr177Prints++;});
 const printPreview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
 if(!await printPreview.isVisible())await page.locator('.pb-content summary[aria-label="منوی اصلی"]').first().click();
 // The frame edit may require the real editor Save guard when opening global preview.
 await printPreview.click();let dlg=page.getByRole('dialog').filter({visible:true}).last();await dlg.waitFor();
 if((await dlg.getAttribute('aria-label'))==='ذخیره تغییرات صفحه'||(await dlg.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).count())){
  await shot('04a-real-save-editor-guard');await dlg.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();dlg=page.getByRole('dialog').filter({visible:true}).last();await dlg.waitFor();
 }
 const printObj=dlg.locator('[data-v13-object-id="'+obj.id+'"]').first();await printObj.waitFor();await printObj.scrollIntoViewIfNeeded();assert.deepEqual(await liveSignature(printObj),exact);
 await shot('05-live-print-preview-vector');
 await dlg.getByRole('button',{name:/چاپ.*PDF/}).first().click();
 for(let i=0;i<75&&(await page.evaluate(()=>window.__rr177Prints))===0;i++){const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await ask.isVisible())await ask.getByRole('button',{name:'تأیید',exact:true}).click();await wait(100);}
 assert.equal(await page.evaluate(()=>window.__rr177Prints),1);
 const snap=page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print');await snap.waitFor({state:'attached'});assert.deepEqual(await liveSignature(snap.locator('[data-v13-object-id="'+obj.id+'"]').first()),exact);
 await page.pdf({path:path.join(out,'actual-editable-svg-vector.pdf'),preferCSSPageSize:true,printBackground:true});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
 await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();assert.deepEqual(await liveSignature(live()),exact);assert.equal((await item()).w,newWidth);await shot('06-fresh-reload-vector-model');
 const db2=new DatabaseSync(file,{readOnly:true});const w=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(row);
 const p=row.PagePayload?JSON.parse(row.PagePayload):w.portfolios.find(q=>q.id===pfId).pages.find(q=>q.id===pid);
 assert.deepEqual(p.visualObjects.find(q=>q.id===obj.id).svgData,v);assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(errors,[]);assert.deepEqual(extern,[]);
 r.status='PASS';r.vector={id:obj.id,shapeTags:tags,viewBox:v.viewBox,geometry:[before.w,newWidth],painted:exact,integrity:'ok',foreignKeyViolations:0,externalRequests:extern};
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,reject:r.reject}));}
})();
