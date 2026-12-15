'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-169',focus?'controls-only':'');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page,fixtureServer;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr169-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const requests=[],external=[];
  page.on('request',q=>{const u=new URL(q.url());if(u.protocol==='http:'||u.protocol==='https:'){requests.push([q.method(),u.origin,u.pathname]);if(!u.hostname.startsWith('127.0.0.1'))external.push(u.href);}});
  const content='<html lang="en"><title>RR169 Local Fixture Body</title><body><h1>RR169_CAPTURE_SENTINEL</h1><p>No external resources.</p></body></html>',fixtureHits=[];
  fixtureServer=require('node:http').createServer((req,res)=>{fixtureHits.push([req.method,req.url]);if(req.url==='/deterministic-website'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(content);}else{res.writeHead(404);res.end();}});
  fixtureServer.listen(0,'127.0.0.1');await once(fixtureServer,'listening');
  const target='http://127.0.0.1:'+fixtureServer.address().port+'/deterministic-website', caption='RR169 Portfolio Link';
  const baseline=await fetch(target);assert.equal(baseline.status,200);assert.equal(await baseline.text(),content);
  r.fixture={url:target,bytes:Buffer.byteLength(content),sha256:require('node:crypto').createHash('sha256').update(content).digest('hex'),directProbeStatus:baseline.status};
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(x=>x.id===pfId);return{w,m,p,doc:p.pages.find(x=>x.id===pid)};};
  const until=async(fn,label)=>{for(let i=0;i<90;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
  const tb=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first(),contentArea=page.locator('.pb-content');
  await tb.click();const b=await until(async()=> (await contentArea.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{const d=el.__portfolioOriginal?.dataset;return d?.v13Action==='add'&&d.v13Type==='ourWebsite'&&el.getClientRects().length&&!el.disabled;}))).asElement(),'visible Website toolbox');
  await b.click({noWaitAfter:true});
  const o=await until(async()=> (await state()).doc.visualObjects.find(x=>x.type==='ourWebsite'),'real Website insertion');
  const item=()=>doc.locator('[data-v13-object-id="'+o.id+'"]:visible').first(),visual=()=>item().locator(':scope > [data-nsp-website]');
  await item().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await visual().waitFor();
  assert.equal(await visual().locator('[data-nsp-website-caption]').innerText(),'Our Website');assert.equal(await visual().evaluate(n=>n.tagName),'DIV');await shot('01-real-website-insert-no-url');
  const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
  if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
  const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
  const p=editor.locator('fieldset.nsp-property:has(legend:text-is("Our Website"))').first();
  if(!await p.isVisible())await sub.click();await p.waitFor();
  const get=async()=> (await state()).doc.visualObjects.find(x=>x.id===o.id);
  const field=(k)=>editor.locator('[data-v13-property="website.'+k+'"] + .pb-ant-island input:visible,[data-v13-property="website.'+k+'"]:visible').first();
  const edit=async(k,v)=>{const f=field(k);await f.fill(v);await f.press('Tab');};
  await edit('url',target);await until(async()=> (await get()).websiteOptions.url===target,'saved visible URL');await edit('displayText',caption);await until(async()=> (await get()).websiteOptions.displayText===caption,'saved visible caption');
  assert.equal(await visual().locator('[data-nsp-website-caption]').innerText(),caption);assert.equal(await visual().locator('[data-nsp-website-globe] svg').count(),1);
  assert.equal(await visual().locator('iframe,img,a').count(),0);assert.equal(await visual().innerText(),caption);
  r.inspector=await p.evaluate(n=>({text:n.innerText,visibleActions:[...n.querySelectorAll('button')].filter(x=>x.getClientRects().length).map(x=>x.innerText||x.title||x.getAttribute('aria-label')),status:n.querySelector('[data-nsp-website-capture-policy]')?.textContent||null}));
  r.explicitUnsupported=!!r.inspector.status&&/عکس|تصویر|capture/i.test(r.inspector.status)&&/پشتیبانی|فقط|not supported/i.test(r.inspector.status);
  r.noCaptureOrRefreshOffered=!r.inspector.visibleActions.some(t=>/capture|refresh|تصویربرداری|به.روزرسانی/i.test(t||''));
  await item().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('02-url-caption-and-actual-capture-policy');
  const policy=p.locator('[data-nsp-website-capture-policy]');
  if(await policy.count()){await policy.scrollIntoViewIfNeeded();assert(await policy.isVisible());await shot('02a-explicit-unsupported-policy-note');}

  const pre=await state();let invalidAlerts=[];page.on('dialog',d=>{invalidAlerts.push(d.message());d.dismiss();});
  await edit('url','ftp://127.0.0.1/not-a-web-link');
  for(let i=0;i<20&&!invalidAlerts.length;i++){const toast=page.locator('.ant-message-notice:visible,.ant-notification-notice:visible,[role="alert"]:visible').filter({hasText:/HTTP/}).first();if(await toast.isVisible()){invalidAlerts.push(await toast.innerText());await shot('03-non-http-protocol-rejected');break;}const a=await page.getByRole('alertdialog').filter({visible:true}).allTextContents();if(a.length){invalidAlerts.push(...a);await shot('03-non-http-protocol-rejected');break;}const x=await page.getByRole('dialog').filter({visible:true}).allTextContents();if(x.length&&x.join().includes('HTTP')){invalidAlerts.push(...x);await shot('03-non-http-protocol-rejected');break;}await wait(100);}
  if(!fs.existsSync(path.join(out,'03-non-http-protocol-rejected.png')))await shot('03-invalid-input-result');
  assert.equal((await get()).websiteOptions.url,target);assert.equal((await state()).w.revision,pre.w.revision);
  // The chosen URL is an ordinary invalid protocol check, never navigated.
  r.invalid={input:'ftp (ordinary unsupported protocol; no navigation)',unchanged:true,alerts:invalidAlerts};
  if(await page.getByRole('dialog').filter({visible:true}).count()){
   const d=page.getByRole('dialog').filter({visible:true}).last(),close=d.getByRole('button',{name:/تأیید|باشه|بستن|OK/}).first();
   if(await close.isVisible())await close.click();else await page.keyboard.press('Escape');
  }
  await page.evaluate(()=>{window.__rr169Prints=0;window.print=()=>window.__rr169Prints++;});
  const preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
  if(!await preview.isVisible())await page.locator('.pb-content summary[aria-label="منوی اصلی"]').first().click();
  await preview.click();const d=page.getByRole('dialog').filter({visible:true}).last();await d.waitFor();
  const printed=(root)=>root.locator('[data-v13-object-id="'+o.id+'"] [data-nsp-website]').first();
  const signature=async n=>{await n.waitFor({state:'attached'});return n.evaluate(x=>({tag:x.tagName,href:x.getAttribute('href'),target:x.getAttribute('target'),rel:x.getAttribute('rel'),caption:x.querySelector('[data-nsp-website-caption]')?.textContent,globe:!!x.querySelector('[data-nsp-website-globe] svg'),embed:!!x.querySelector('img,iframe')}));};
  const expect={tag:'A',href:target,target:'_blank',rel:'noopener noreferrer',caption,globe:true,embed:false};
  r.preview=await signature(printed(d));assert.deepEqual(r.preview,expect);
  await printed(d).scrollIntoViewIfNeeded();await shot('04-real-pdf-preview-link');
  await d.getByRole('button',{name:/چاپ.*PDF/}).first().click();
  for(let i=0;i<75&&(await page.evaluate(()=>window.__rr169Prints))===0;i++){const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await ask.isVisible())await ask.getByRole('button',{name:'تأیید',exact:true}).click();await wait(100);}
  assert.equal(await page.evaluate(()=>window.__rr169Prints),1);
  const snap=page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print');await snap.waitFor({state:'attached'});
  r.print=await signature(printed(snap));assert.deepEqual(r.print,expect);
  await page.pdf({path:path.join(out,'actual-website-print.pdf'),preferCSSPageSize:true,printBackground:true});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  assert.equal(await visual().locator('[data-nsp-website-caption]').innerText(),caption);await item().evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('05-reload-saved-link');
  const db2=new DatabaseSync(file,{readOnly:true}), q=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(q);
  const pg=q.PagePayload?JSON.parse(q.PagePayload):JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload).portfolios.find(z=>z.id===pfId).pages.find(z=>z.id===pid);
  assert.deepEqual(pg.visualObjects.find(z=>z.id===o.id).websiteOptions,(await get()).websiteOptions);assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  r.sqlite={mode:q.PagePayload?'page-row':'scoped-workspace',integrity:'ok',foreignKeyViolations:0};r.fixture.httpRequests=fixtureHits;
  assert.deepEqual(fixtureHits,[['GET','/deterministic-website']]);assert.deepEqual(external,[]);assert(!requests.some(x=>x[1]===new URL(target).origin));assert.deepEqual(errors,[]);
  r.browserFixtureRequests=requests.filter(x=>x[2]==='/deterministic-website');r.externalRequests=external;
  r.status=r.explicitUnsupported&&r.noCaptureOrRefreshOffered&&invalidAlerts.length?'PASS':'FAIL';
  if(r.status!=='PASS'){process.exitCode=1;r.error='Missing explicit capture/refresh unsupported policy or ordinary non-HTTP validation feedback; supported static label and printed link passed independently.';}
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();if(fixtureServer)await new Promise(r=>fixtureServer.close(r));await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error}));}
})();
