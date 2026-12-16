'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls',race=process.argv[3]==='--race';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,race?'output/RR-180-race':'output/RR-180',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr180-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
 const c=page.locator('.pb-content'),shot=async name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const state=async()=>{const w=await json('/api/v1/workspace');return {w,m:JSON.parse(w.payload)}};
 const until=async(fn,label)=>{for(let i=0;i<90;i++){const x=await fn();if(x)return x;await wait(100);}throw Error(label);};
 const requests=[],external=[];
 page.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)){requests.push(u.pathname);if(u.origin!==url)external.push(u.href);}});
 const act=async(label)=>{const a=page.getByText(label,{exact:true}).filter({visible:true}).first();if(!await a.isVisible())await page.getByText('عملیات',{exact:true}).filter({visible:true}).first().click();await a.click();};
 const n='RR180 feature audit local only',beta='نمونهٔ نمایشی بتا',alpha='نمونهٔ نمایشی آلفا';
 const make=(id,word,fa,num)=>({id,category_id:'rr180-cat',item_type:'feature',page:num,meaning_fa:fa,keyword_or_phrase_en:word,source_text_en:'RR180 independently authored synthetic metadata',translation_fa:'این داده برای آزمون داخلی ساخته شده است.',capability_or_claim_fa:'فقط شاهد شبیه‌سازی؛ نه قابلیت عملیاتی',nsp_proposed_location:'صفحهٔ نمونه',nsp_validation_warning:'فاقد دادهٔ واقعی',image_ids:[],quantitative_table_ids:[]});
 const fixture={schema:'nsp-portfolio-feature-library-v1',categories:[{category_id:'rr180-cat',title_fa:'دستهٔ آزمایشی'}],catalogs:[{company:'RR180 Sandbox',title:n,filename:'rr180-only-synthetic.pdf',page_count:7,source_pdf_url:'',features:[make('rr180-alpha','Alpha Local',alpha,1),make('rr180-beta','Beta Local',beta,3)],images:[],tables:[]}]};
 let releaseCatalog, routeSeen, routeDelivered;
 if(race){
  const delayed=new Promise(r=>releaseCatalog=r);
  routeSeen=new Promise(seen=>{routeDelivered=new Promise(delivered=>{
   page.route('**/Portfolio%20Instruction/feature.json',async route=>{
    seen();await delayed;
    const starter={...fixture,catalogs:[{...fixture.catalogs[0],company:'RR180 Late Bundled Fixture',features:[]}]};
    await route.fulfill({status:200,json:starter});delivered();
   },{times:1}).catch(delivered);
  });});
 }
 const filePath=path.join(out,'rr180-authored-catalog.json');fs.writeFileSync(filePath,JSON.stringify(fixture,null,2));
 await act('کتابخانه تحقیق Work');const title=c.getByRole('heading',{name:'کتابخانه تحقیق Work',exact:true});await title.waitFor();
 await c.getByPlaceholder('نام شرکت یا موضوع').fill('Honeywell');await c.getByText(/Honeywell/i).filter({visible:true}).first().waitFor();await shot('01-research-company-filter');
 await c.locator('button').filter({hasText:/ایده.های طراحی صفحات/}).first().click();
 const [pick]=await Promise.all([page.waitForEvent('filechooser'),c.locator('button').filter({hasText:/ورود فایل feature.json/}).first().click()]);
 assert(!pick.isMultiple());await pick.setFiles(filePath);
 await c.getByText(/JSON انتخاب.شده از دستگاه/).filter({visible:true}).first().waitFor();
 await c.getByRole('heading',{name:alpha,exact:true}).waitFor();
 if(race){
  await Promise.race([routeSeen,wait(4000).then(()=>{throw Error('Expected real Work catalog request');})]);
  const response=page.waitForResponse(r=>r.url().endsWith('/Portfolio%20Instruction/feature.json'));
  releaseCatalog();await routeDelivered;const late=await response;assert.equal(late.status(),200);await late.finished();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await c.getByText(/RR180 Late Bundled Fixture/).filter({visible:true}).count(),0);
  assert.equal(await c.getByRole('heading',{name:alpha,exact:true}).count(),1);
  r.lateCatalog={status:200,starterDidNotOverwriteLocal:true};
  await shot('11-late-starter-did-not-replace-imported-catalog');
 }

 const layout=()=>c.evaluate(x=>{const root=x.querySelector('.work-feature-layout'),style=root?getComputedStyle(root):null;return {present:!!root,display:style?.display||null,columns:style?.gridTemplateColumns||null,width:root?.clientWidth||null};});
 r.researchLayout=await layout();await shot('02-imported-safe-feature-two-platform-layout');
 const find=c.getByPlaceholder(/شعار، انرژی/).first();await find.fill('Beta Local');
 await until(async()=> await c.locator('button').filter({hasText:beta}).count()===1,'actual feature filter returns beta');
 assert.equal(await c.locator('button').filter({hasText:alpha}).count(),0);await shot('03-actual-feature-search-beta-only');
 await c.locator('button').filter({hasText:beta}).first().click();
 await c.getByRole('heading',{name:beta,exact:true}).waitFor();await c.getByText('این داده برای آزمون داخلی ساخته شده است.',{exact:true}).waitFor();r.bilingual=await c.evaluate(n=>{const en=n.querySelector('.work-feature-source-en'),fa=n.querySelector('.work-feature-source-fa');return {en:en&&getComputedStyle(en).direction,fa:fa&&getComputedStyle(fa).direction};});assert.deepEqual(r.bilingual,{en:'ltr',fa:'rtl'});await shot('04-feature-preview-synthetic-bilingual-metadata');
 await page.setViewportSize({width:840,height:1050});r.narrow=await layout();assert.equal(r.narrow.columns?.split(' ').length,1);await shot('10-responsive-single-column-catalog');
 await page.setViewportSize({width:1440,height:1200});
 const native=c.locator('select#work-feature-review-choice:visible').first();
 if(await native.isVisible())await native.selectOption('selected');
 else{
   const ant=c.locator('.ant-select').filter({hasText:'بررسی نشده'}).getByRole('combobox').first();await ant.press('ArrowDown');
   const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:'برای طراحی NSP مناسب است'}).last();await option.waitFor();const b=await option.boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
 }
 const note='RR180 local-only authored review';
 await c.getByPlaceholder(/برای مثال: مناسب برای صفحه انرژی/).fill(note);await c.locator('button').filter({hasText:/ثبت نظر این مورد/}).click();
 await c.getByText(/در همین مرورگر ثبت شد|آخرین ثبت/).filter({visible:true}).first().waitFor();await shot('05-feature-review-saved-local-only');
 const [download]=await Promise.all([page.waitForEvent('download'),c.locator('button').filter({hasText:/دریافت جمع.بندی/}).first().click()]);
 assert.equal(download.suggestedFilename(),'NSP_Feature_Review_Summary.json');const reviewFile=path.join(out,'actual-feature-review-summary.json');await download.saveAs(reviewFile);
 const review=JSON.parse(fs.readFileSync(reviewFile,'utf8'));assert.equal(review.schema,'nsp-portfolio-feature-review-v1');assert.equal(review.decisions.length,1);assert.equal(review.source,path.basename(filePath));
 const only=review.decisions[0];assert.deepEqual([only.source_id,only.company,only.catalog,only.source_file,only.page,only.keyword_en,only.decision,only.note],['rr180-beta','RR180 Sandbox',n,'rr180-only-synthetic.pdf',3,'Beta Local','selected',note]);
 await shot('06-actual-feature-review-exported');r.review={source:review.source,sourceId:only.source_id,decision:only.decision,reason:only.note,fileHash:require('node:crypto').createHash('sha256').update(fs.readFileSync(reviewFile)).digest('hex')};
 await act('کتابخانه استایل مرکزی');await c.getByRole('heading',{name:'کتابخانه استایل مرکزی',exact:true}).waitFor();await shot('07-actual-central-style-library');
 const style='RR180 Shared Synthetic Style';await c.getByPlaceholder('عنوان اصلی').first().fill(style);
 await c.locator('button').filter({hasText:/ایجاد استایل/}).first().click();
 const saved=await until(async()=> (await state()).m.styleLibrary.find(z=>z.name===style),'authored style durable actual UI');
 assert.deepEqual([saved.fontFamily,saved.fontSize,saved.color,saved.fontWeight],['Tahoma',20,'#152638','normal']);
 r.styleLayout=await c.evaluate(n=>[...n.querySelectorAll('.v93-style-grid,.pb-grid')].slice(0,5).map(e=>({class:e.className,display:getComputedStyle(e).display,columns:getComputedStyle(e).gridTemplateColumns})));
 assert(r.styleLayout.some(v=>v.class.includes('v93-style-grid')&&v.display==='grid'&&v.columns.split(' ').length>=2));
 await shot('08-style-authored-with-exact-defaults');
 await page.reload({waitUntil:'domcontentloaded'});assert.deepEqual((await state()).m.styleLibrary.find(z=>z.name===style),saved);await c.getByRole('heading',{name:'کتابخانه استایل مرکزی',exact:true}).waitFor();await shot('09-style-directory-fresh-reload');
 const db2=new DatabaseSync(file,{readOnly:true}),raw=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
 assert.deepEqual(raw.styleLibrary.find(z=>z.name===style),saved);assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
 assert.deepEqual(external,[]);assert.deepEqual(errors.filter(e=>!/Failed to load resource.*404/.test(e)),[]);
 r.style={...saved,integrity:'ok',foreignKeyViolations:0};r.requests={loopbackFeatureAsset:requests.filter(p=>p.includes('feature.json')),external};
 r.status=r.researchLayout.present&&r.researchLayout.display==='grid'&&r.researchLayout.columns?.split(' ').length>=2?'PASS':'FAIL';
 if(r.status==='FAIL'){r.error='Work metadata works but the actual desktop two-column feature layout was discarded.';process.exitCode=1;}
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,layout:r.researchLayout,style:r.style}));}
})();
