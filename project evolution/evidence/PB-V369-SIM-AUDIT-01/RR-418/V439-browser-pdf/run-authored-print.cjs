'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=process.cwd(),out=path.join(lab,'results',process.env.PB_ATTEMPT||'native-01');fs.mkdirSync(out);
const appPath=process.env.PB_NATIVE_PUBLISH||'/workspace/shared/pb-rr118-dialog-guards-a5d4764/final-publish',dll=path.join(appPath,'NSP.Portfolio.Server.dll'),hostFolder='/workspace/shared/pb-rr118-dialog-guards-a5d4764/candidate-host/output/RR-115/host';
const variant=process.env.PB_VARIANT||'original';assert(['original','base','candidate','release'].includes(variant));
const seedRoot='/workspace/shared/pb-rr118-dialog-guards-a5d4764/owned-sqlite-Qjt6vp/data';const seed=path.join(seedRoot,'database/Portfolio.db');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),hash=p=>sha(fs.readFileSync(p)),sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
assert.equal(fs.readFileSync('.pb-disposable','utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trim().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
assert.equal(fs.readFileSync('/proc/net/route','utf8').trim().split('\n').length,1);
const r={status:'INCOMPLETE',audit:'174bb11b815e250b0434b40ba1b656f2de02757b',product:'bc6e99f4c6d474af5e7533bfa73d852614848e1b',module:hash(path.join(appPath,'EditorSource/frontend/portfolio-module.js')),dll:hash(dll),genuineV438HostFixture:hash(path.join(hostFolder,'host.js')),variant,seed:hash(seed),samples:[],photos:[],http:[],errors:[],checks:{}};
if(variant==='release'){
 const proof=JSON.parse(fs.readFileSync(path.join(appPath,'EditorSource/frontend/frontend-proof.json')));assert.equal(r.module,proof.files['portfolio-module.js']);assert.equal(r.dll,process.env.PB_EXPECTED_DLL);r.releaseVersion='439.0.0';
}else{assert.equal(r.module,'b30405fc30e54eff4b62b6ab5bcb012b30e3c14ca23b88ac9d248f2fa0bb7ed3');assert.equal(r.dll,'46b7cb3b2a51a4950644baf950551c0067ef1da5277afddb781caf25e51e1eb8');}assert.equal(r.genuineV438HostFixture,'4c6ab5cecfe6da0cdf5c7ecff21ce3224c6cc65cfb61ece79530efb83ccdab13');
const root=fs.mkdtempSync(path.join(lab,'owned-')),dbFile=path.join(root,'database','Portfolio.db');fs.mkdirSync(path.dirname(dbFile),{recursive:true});fs.cpSync(path.join(seedRoot,'assets'),path.join(root,'assets'),{recursive:true});const from=new DatabaseSync(seed,{readOnly:true});from.prepare('VACUUM INTO ?').run(dbFile);from.close();const own=new DatabaseSync(dbFile);own.prepare('PRAGMA journal_mode=WAL').get();
const original=own.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();
const model=JSON.parse(original.Payload), pg=model.portfolios.find(x=>x.id===model.activePortfolioId).pages.find(x=>x.id==='rr117-page');
const fontsToAuthor=[
 {id:'rr117-target',text:'Bundled font witness BOLD',fontFamily:'Source Sans Pro',fontWeight:700},
 {id:'rr117-sibling',text:'Bundled font witness SEMIBOLD',fontFamily:'Source Sans Pro Semibold',fontWeight:400}
];
const preparedBefore=sha(original.Payload);
for(const spec of fontsToAuthor){const o=pg.visualObjects.find(n=>n.id===spec.id);Object.assign(o,spec,{w:330,fontSize:18,direction:'ltr',textAlign:'left'});}
const authored=JSON.stringify(model);
assert.equal(own.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1 AND Revision=?').run(authored,original.Revision).changes,1);
assert.equal(own.prepare('PRAGMA integrity_check').get().integrity_check,'ok');own.close();
r.syntheticFixtureAuthoring={scoped:'isolated clone before product starts; not a UI save test',sourcePayloadSHA:preparedBefore,authoredPayloadSHA:sha(authored),objects:fontsToAuthor};
const save=()=>fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(r,null,2)+'\n');
function state(){const c=new DatabaseSync(dbFile,{readOnly:true});try{const w=c.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get(),m=JSON.parse(w.Payload),p=m.portfolios.find(x=>x.id===m.activePortfolioId);return {rev:w.Revision,sha:sha(w.Payload),active:m.activeWorkspaceId,pid:m.activePortfolioId,pages:p.pages.map(a=>a.id),integrity:c.prepare('PRAGMA integrity_check').get().integrity_check,fk:c.prepare('PRAGMA foreign_key_check').all()};}finally{c.close();}}
if(variant!=='original'){r.activeHostBundle=hash(path.join(lab,'host-'+variant,'host.js'));r.activeFrontendModule=variant==='candidate'?hash(path.join(lab,'candidate-source/server/Frontend/dist/portfolio-module.js')):r.module;r.activeStandaloneBundle=variant==='candidate'?hash(path.join(lab,'candidate-source/server/Frontend/dist/portfolio-app.js')):hash(path.join(appPath,'EditorSource/frontend/portfolio-app.js'));}
let browser,page,app,proxy,ctx;
const shot=async(name)=>{const f=path.join(out,name+'.png');await page.screenshot({path:f,animations:'disabled',timeout:18000});r.photos.push({name,sha256:hash(f),bytes:fs.statSync(f).size});save();};
async function port(){const s=net.createServer();await new Promise((ok,no)=>s.once('error',no).listen(0,'127.0.0.1',ok));const p=s.address().port;await new Promise(ok=>s.close(ok));return p;}
const until=async(fn,n,t=180)=>{for(let i=0;i<t;i++){const x=await fn();if(x)return x;await sleep(80);}throw Error(n);};
const findRuntime=()=>{
 const roots=[document];for(const root of roots)for(const node of root.querySelectorAll('*')){
  if(node.shadowRoot)roots.push(node.shadowRoot);
  const key=Object.keys(node).find(x=>x.startsWith('__reactFiber$'));
  if(key)for(let f=node[key],i=0;f&&i<18;f=f.return,i++){
   const x=f.memoizedProps?.runtime??f.pendingProps?.runtime;
   if(x&&typeof x.bindFocus==='function'&&x.rawStyles instanceof Map&&x.requests instanceof Set)return x;
  }
 }return null;
};
const counters=(x)=>{
 if(!x)return null;
 const styles=[...x.rawStyles.keys()],targets=[...x.eventWrappers.keys()];
 let wrappers=0,emptyWrapperLanes=0;for(const a of x.eventWrappers.values())for(const b of a.values()){wrappers+=b.size;if(!b.size)emptyWrapperLanes++;}
 return {route:x.engine.route,disposed:x.disposed,headStyles:x.head.querySelectorAll('style').length,rawStyles:styles.length,disconnectedStyles:styles.filter(q=>!q.isConnected).length,eventTargets:targets.length,disconnectedEventTargets:targets.filter(q=>q instanceof Node&&!q.isConnected).length,wrappers,emptyWrapperLanes,cleanupClosures:x.cleanups.length,subscriptions:x.listeners.size,requests:x.requests.size,urls:x.objectUrls.size,connectedBody:x.body.isConnected,nativeTimerInventory:window.__rr263TimerCounts?.()??null};
};
(async()=>{
 const portA=await port(),portH=await port(),origin='http://127.0.0.1:'+portA,host='http://127.0.0.1:'+portH;
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,DOTNET_ROOT:process.env.DOTNET_ROOT,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:root,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',ASPNETCORE_URLS:origin,ConnectionStrings__Portfolio:'',ConnectionStrings__PortfolioSqlite:''};
 const fd=fs.openSync(path.join(out,'kestrel.log'),'w');app=spawn('dotnet',[dll],{env,cwd:appPath,stdio:['ignore',fd,fd]});fs.closeSync(fd);
 const px=fs.openSync(path.join(out,'proxy.log'),'w');proxy=spawn('python3',['proxy.py'],{env:{PATH:process.env.PATH,PB_LAB:lab,PB_APP_PORT:String(portA),PB_OFFICE_PORT:String(portH),PB_HOST_VARIANT:variant},cwd:lab,stdio:['ignore',px,px]});fs.closeSync(px);
 r.health=await until(async()=>{try{const p=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(900),redirect:'error'});if(!p.ok){r.lastHttpHealth={status:p.status,body:await p.json().catch(()=>null)};return false;}return p.json();}catch{return false;}},'V438 app');
 assert.equal(r.health.version,variant==='release'?'439.0.0':'438.0.0');assert.equal(r.health.databaseProvider,'SQLite');assert.equal(r.health.schema,3);if(variant==='release')assert.equal(r.health.browserVersion,439);
 browser=await chromium.launch({executablePath:'/workspace/shared/FA323-Recovery/browsers/chrome-headless-shell-linux64/chrome-headless-shell',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--renderer-process-limit=1']});r.browser=browser.version();

 const fonts=[];r.fontHttp=fonts;
 const openPage=async(allowed)=>{ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1510,height:960},serviceWorkers:'block'});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());const method=route.request().method();return ['http:','https:'].includes(u.protocol)&&(u.origin!==allowed||!['GET','HEAD'].includes(method))?route.abort():route.continue();});
 page=await ctx.newPage();page.setDefaultTimeout(16000);page.on('pageerror',e=>r.errors.push(e.message));
 page.on('response',e=>{const u=new URL(e.url());if(u.origin===allowed&&u.pathname.includes('/api/'))r.http.push([e.request().method(),u.pathname,e.status()]);if(u.origin===allowed&&/\.woff2$/.test(u.pathname))fonts.push({path:u.pathname,status:e.status(),requestMethod:e.request().method()});});
 };
 const base=state();r.checks.dbBefore=base;const home='داشبورد پورتفولیو';
 const snap=()=>page.evaluate(()=>window.fontQa.snapshot());
 const types=(rows)=>rows.map(x=>x.family.replace(/["']/g,'')+'|'+x.weight).sort();
 const expectBoth=(rows)=>assert.deepEqual(types(rows),['Source Sans Pro Semibold|400','Source Sans Pro|700'].sort());
 await openPage(origin);let printHits=0;await page.exposeFunction('fontQaNativePrintBridge',()=>{printHits++;});await page.addInitScript(()=>{window.print=()=>window.fontQaNativePrintBridge();});
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});const dashboard=page.getByRole('heading',{name:home,exact:true}),editor=page.locator('.pb-content [data-v13-editor]').filter({visible:true}).first();
 await dashboard.or(editor).first().waitFor();
 if(!await editor.isVisible()){
  const side=page.locator('.pb-sidebar'),g=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
  if(await g.getAttribute('aria-expanded')!=='true')await g.click();await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const row=page.locator('.pb-content tr[data-row-key="'+base.active+'"]'),ex=row.locator('button.ant-table-row-expand-icon');
  await ex.waitFor();if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click();await editor.waitFor();
 }
 await page.getByText('V439',{exact:true}).filter({visible:true}).first().waitFor();
 const faceState=async()=>page.evaluate(()=>[...document.fonts].filter(f=>/Source Sans Pro/i.test(f.family)).map(f=>({family:f.family,weight:f.weight,status:f.status})));
 r.checks.standaloneFonts=await until(async()=>{const f=await faceState();return f.length>=2&&f.some(x=>x.family.includes('Semibold')&&x.status==='loaded')&&f.some(x=>x.weight==='700'&&x.status==='loaded')&&f;},'standalone font load');
 await shot('07-real-standalone-resume-editor');
 const preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).filter({visible:true}).first();
 if(!await preview.isVisible())await editor.locator('.v284-main > summary').first().click();
 await preview.click();
 const modal=page.getByRole('dialog').filter({visible:true}).last();await modal.waitFor();
 const articles=modal.locator('article[data-v13-page-id]');await articles.first().waitFor();const ids=await articles.evaluateAll(a=>a.map(n=>n.dataset.v13PageId));assert.deepEqual(ids,base.pages);
 const glyphs=await articles.first().evaluate((n)=>[...n.querySelectorAll('*')].filter(e=>e.childElementCount===0&&e.textContent.startsWith('Bundled font witness')).map(e=>({text:e.textContent,family:getComputedStyle(e).fontFamily,weight:getComputedStyle(e).fontWeight})));
 assert.equal(glyphs.length,2);assert(glyphs.some(x=>x.text.endsWith('BOLD')&&x.family.includes('Source Sans Pro')&&x.weight==='700'));assert(glyphs.some(x=>x.text.endsWith('SEMIBOLD')&&x.family.includes('Source Sans Pro Semibold')&&x.weight==='400'));
 r.checks.representativeGlyphStyles=glyphs;

 const refresh=modal.getByRole('button',{name:/پیش‌بررسی|بررسی چاپ/}).filter({visible:true}).first();if(await refresh.isVisible())await refresh.click();
 const result=modal.getByText(/^\d+ خطا، \d+ هشدار$/).filter({visible:true}).last();await result.waitFor({timeout:55000});const status=await result.innerText();
 await shot('08-real-standalone-print-preflight');
 const print=modal.getByRole('button',{name:/چاپ\s*\/\s*PDF/}).filter({visible:true}).first();await print.focus();await print.press('Enter');
 await until(async()=>{const conf=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await conf.isVisible()&&/هشدار پیش‌بررسی چاپ شناسایی شد/.test(await conf.innerText()))await conf.getByRole('button',{name:'تأیید',exact:true}).click();return printHits===1;},'native print dispatch',240);
 const frozen=page.locator('body > #v37-print-snapshot.pb-standalone-print');await frozen.waitFor({state:'attached'});assert.deepEqual(await frozen.locator('article[data-v13-page-id]').evaluateAll(a=>a.map(x=>x.dataset.v13PageId)),ids);
 await page.emulateMedia({media:'print'});await frozen.waitFor();await shot('09-real-frozen-print-snapshot');
 const pdf=path.join(out,'actual-v439-resume.pdf');await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});
 const info=spawnSync('pdfinfo',[pdf],{encoding:'utf8'}),fontInfo=spawnSync('pdffonts',[pdf],{encoding:'utf8'});assert.equal(info.status,0);assert.equal(fontInfo.status,0);
 const pages=Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]);assert.equal(pages,ids.length);
 fs.writeFileSync(path.join(out,'pdf-fonts.txt'),fontInfo.stdout);fs.writeFileSync(path.join(out,'pdf-info.txt'),info.stdout);
 const found=fontInfo.stdout.split('\n').filter(x=>/SourceSansPro/i.test(x));
 const normalized=found.map(x=>x.trim().split(/\s+/)[0].replace(/^.*[+]/,''));
 const text=spawnSync('pdftotext',[pdf,'-'],{encoding:'utf8'});assert.equal(text.status,0);assert(text.stdout.includes('Bundled font witness BOLD'));assert(text.stdout.includes('Bundled font witness SEMIBOLD'));
 assert(normalized.some(v=>/SourceSansPro-Bold/i.test(v)));assert(normalized.some(v=>/SourceSansPro-Semibold/i.test(v)));
 assert(found.every(x=>/yes\s+yes\s+yes/.test(x)));
 fs.writeFileSync(path.join(out,'pdf-text-samples.txt'),text.stdout.split('\n').filter(x=>x.includes('Bundled font witness')).join('\n')+'\n');
r.checks.print={ids,pageCount:pages,preflight:status,pdfBytes:fs.statSync(pdf).size,pdfSHA:hash(pdf),sourceSansRows:found,nativePrintBridgeOnly:true};save();
 await page.emulateMedia({media:'screen'});await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));await frozen.waitFor({state:'detached'});
 assert.deepEqual(state(),base);assert.equal(hash(seed),r.seed);assert.deepEqual(r.errors,[]);assert(r.http.every(row=>row[0]==='GET'));r.checks.dbAfter=state();r.status='OBSERVED';
})().catch(async e=>{r.error=String(e.stack||e).slice(0,3200);process.exitCode=1;if(page)try{await shot('unexpected-state');}catch{}}).finally(async()=>{r.utc=new Date().toISOString();save();if(browser)await browser.close().catch(()=>{});for(const c of [proxy,app])if(c?.exitCode===null){const wait=once(c,'exit');c.kill('SIGTERM');await Promise.race([wait,sleep(1500)]);}console.log(JSON.stringify({status:r.status,error:r.error,checks:Object.keys(r.checks),photos:r.photos.length}));});
