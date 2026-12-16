'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn,execFileSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-382',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action=process.argv[6];
assert(['428.0.0','429.0.0','430.0.0'].includes(version));assert(['plain-fit','circle-overflow','rounded-missing','corner-both','rounded-fit'].includes(action));assert(dll.startsWith('/tmp/pb-v42')||dll.startsWith('/pb-release/'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
fs.mkdirSync(o,{recursive:true});const url='http://127.0.0.1:'+process.env.PB_APP_PORT,r={status:'NOT_FINISHED',version,action,scope:'Actual V428/V429 Graphics Review and browser print, 138 numbered fixture pages, isolated SQLite',screenshots:[],writes:[]},wait=ms=>new Promise(q=>setTimeout(q,ms));
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),textId='rr382-page-number',nativePrint=process.argv[7]==='native-print',total=nativePrint?1:138,last='rr382-page-'+total, resolvedId='shared-page-number-'+textId;
const data=fs.mkdtempSync(path.join(lab,'data','rr382-number-')),file=path.join(data,'database/Portfolio.db');
fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
const src=new DatabaseSync(seed,{readOnly:true}),seedHash=sha(fs.readFileSync(seed));src.prepare('VACUUM INTO ?').run(file);src.close();const init=new DatabaseSync(file);assert.equal(init.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');init.close();
let app,b,page;
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
async function shot(n){const f=path.join(o,n+'.png');await page.screenshot({path:f,animations:'disabled',timeout:10000});r.screenshots.push({name:n,sha256:sha(fs.readFileSync(f))});persist();}
async function get(p){const x=await fetch(url+p,{signal:AbortSignal.timeout(5000)});assert.equal(x.status,200);return x.json();}
async function until(fn,label){for(let i=0;i<300;i++){let x=await fn();if(x)return x;await wait(90);}throw Error(label);}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;let e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1900).then(()=>false)])){app.kill('SIGKILL');await e;}}
const reqRoutes=p=>p==='/api/v1/workspace'||p==='/api/v1/pages';
(async()=>{try{
 r.actualAssemblySHA256=sha(fs.readFileSync(dll));
 const log=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 await until(async()=>{try{const h=await get('/api/health');return h.version===version&&h.databaseProvider==='SQLite';}catch{return false;}},'version readiness');
 const base=await get('/api/v1/workspace'), model=JSON.parse(base.payload),owner=model.activeWorkspaceId,pfId=model.activePortfolioId,pf=model.portfolios.find(x=>x.id===pfId),pg=pf.pages[0];assert(pg);

 const [shape,probe]=action.split('-'),small=probe==='overflow'||probe==='both',missing=probe==='missing'||probe==='both';
 const attached={id:textId,type:'pageNumber',name:'RR382 diagnostic page number',text:'',x:65,y:65,w:small?14:108,h:small?14:48,color:'#152638',background:'transparent',fontFamily:missing?'RR382 Verified Absent Experimental Font':'DejaVu Sans',fontSize:small?44:19,
  textAlign:'center',fontWeight:'400',verticalAlign:'middle',pageNumberDigits:'en',pageNumberShape:shape,pageNumberPosition:'free',pageNumberShapeColor:'#edf6ff',pageNumberMargin:0,showOnFirstPage:false,visible:true,locked:false};
 pf.pageNumberDefinition=attached;
 pf.pages=Array.from({length:total},(_,i)=>({id:'rr382-page-'+(i+1),title:'RR382 numbered fixture '+(i+1),visualObjects:[],pageNumberVisibility:i===total-1?'shown':'hidden',image:'',body:'',chartLabels:'',chartValues:'',pageStyleOverrides:{paperSize:'A4',orientation:'portrait'},layers:[],layerOrder:[],objectOrder:[],designMode:'independent',locked:false,contentLocked:false}));
 model.pages=pf.pages;
 const setup=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:base.revision,payload:JSON.stringify(model)})});assert.equal(setup.status,200);r.initialSeed=(await setup.json()).revision;

 function sql(){
  const db=new DatabaseSync(file,{readOnly:true}),row=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get(),m=JSON.parse(row.Payload).portfolios.find(p=>p.id===pfId);
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');db.close();
  return {revision:row.Revision,pageCount:m.pages.length,ending:m.pages.at(-1).id,visible:m.pages.filter(p=>p.pageNumberVisibility==='shown').map(p=>p.id),number:m.pageNumberDefinition};
 }
 const before=sql();assert.equal(before.pageCount,total);assert.equal(before.ending,last);r.before=before;
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1130},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(42000);
 page.on('response',x=>{const m=x.request().method(),route=new URL(x.url()).pathname;if(reqRoutes(route)&&m!=='GET')r.writes.push({method:m,route,status:x.status()});});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({timeout:42000});
 const side=page.locator('.pb-sidebar'),content=page.locator('.pb-content');
 const projects=content.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}),open=async()=>{
  if(!await projects.isVisible()){
   const group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  }
  await projects.waitFor();const row=content.locator('tr[data-row-key="'+owner+'"]'),x=row.locator('button.ant-table-row-expand-icon');
  if(await x.getAttribute('aria-expanded')!=='true')await x.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(model.portfolios.findIndex(x=>x.id===pfId)).click();
 };

 const editor=content.locator('[data-v13-editor]').filter({visible:true}).first();
 await open();await editor.waitFor();
 const modern=version==='430.0.0';
 let modal, rendered;
 if(nativePrint){
  const make=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).filter({visible:true}).first();
  if(!await make.isVisible())await editor.locator('.v284-main > summary').first().click();
  await make.click({noWaitAfter:true,timeout:25000});
  modal=page.getByRole('dialog').filter({visible:true}).last();await modal.waitFor({timeout:30000});
  const ending=modal.locator('article[data-v13-page-id="'+last+'"]').first();await ending.waitFor({state:'attached'});
  rendered=ending.locator('[data-v13-object-id="'+resolvedId+'"]').first();
 }else{
  const thumb=editor.locator('[data-v85-page="'+last+'"]').first();
  await thumb.waitFor({state:'attached'});await thumb.scrollIntoViewIfNeeded();
  await thumb.click({noWaitAfter:true});
  const article=editor.locator('.v287-page-slot[data-v287-active="true"] article[data-v13-page-id="'+last+'"]').first();await article.waitFor();
  rendered=article.locator('[data-v13-object-id="'+resolvedId+'"]').first();
 }
 await rendered.waitFor({state:'attached'});await rendered.scrollIntoViewIfNeeded();
 r.ink=await rendered.evaluate((el,number)=>{
  const n=[...el.children].find(x=>x.textContent.trim()===number);
  const c=getComputedStyle(n);return {text:n.textContent,hook:n.matches('.v13-object-text,[data-nsp-page-number-text]'),
   element:[el.clientWidth,el.clientHeight],ink:[n.clientWidth,n.clientHeight,n.scrollWidth,n.scrollHeight],font:c.fontFamily,wrap:c.whiteSpace,clip:c.overflow};
 },String(total));
 assert.equal(r.ink.text,String(total));assert.equal(r.ink.hook,shape==='plain'||modern);
 if(small)assert(r.ink.ink[2]>r.ink.element[0]||r.ink.ink[3]>r.ink.element[1]);
 await shot(nativePrint?'02-real-print-preview-searchable-one-shape':'02-real-editor-138-shaped-number');

 if(nativePrint&&probe!=='fit'){
  const check=modal.getByRole('button',{name:'پیش‌بررسی',exact:true}).filter({visible:true}).first();
  await check.focus();await check.press('Enter');
  const heading=modal.getByText(/^\d+ خطا، \d+ هشدار$/).filter({visible:true}).last();
  await heading.waitFor({timeout:35000});
  const summary=(await heading.innerText()).trim();
  const issues=await heading.evaluate(n=>[...n.parentElement.querySelectorAll('li')].map(x=>x.innerText));
  const hits={overflow:issues.some(x=>x.includes('کادر محلی عبور کرده')),font:issues.some(x=>x.includes('RR382 Verified Absent Experimental Font'))};
  assert.deepEqual(hits,{overflow:small,font:missing},JSON.stringify({summary,issues}));
  r.actualPrintPreflight={summary,issues,hits};await shot('03-actual-standalone-print-preflight-scope');
 }
 if(nativePrint&&probe==='fit'){
  await page.evaluate(()=>{window.__rr382NativePrint=0;window.print=()=>{window.__rr382NativePrint++;};});
  const print=modal.getByRole('button',{name:/چاپ\s*\/\s*PDF/}).filter({visible:true}).first();
  await print.focus();await print.press('Enter');
  await until(async()=>{
   if(await page.evaluate(()=>window.__rr382NativePrint)>0)return true;
   const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});
   if(await ask.isVisible()){await shot('03-actual-print-confirmation');await ask.getByRole('button',{name:'تأیید',exact:true}).click({noWaitAfter:true});}
   return false;
  },'actual printable fit passed native print preparation');
  const frozen=page.locator('body.v37-print-active #v37-print-snapshot').first();await frozen.waitFor({state:'attached'});
  const article=frozen.locator('article[data-v13-page-id="'+last+'"]').first();await article.waitFor({state:'attached'});
  assert.equal(await article.locator('[data-v13-object-id="'+resolvedId+'"]').innerText(),String(total));
  const pdf=path.join(o,'exact-native-one-page.pdf');
  await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true,pageRanges:String(total)});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  const text=execFileSync('pdftotext',[pdf,'-'],{encoding:'utf8'}).trim();
  assert.equal(text,String(total));r.generatedPdf={text,size:fs.statSync(pdf).size,sha256:sha(fs.readFileSync(pdf)),reportedNative:1,range:String(total),noPhysicalPrinter:true};
 }
 assert.deepEqual(sql(),before);assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();await ctx.close();
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,action,error:r.error,report:r.report?.hits,ink:r.ink,pdf:r.generatedPdf}));}})();
