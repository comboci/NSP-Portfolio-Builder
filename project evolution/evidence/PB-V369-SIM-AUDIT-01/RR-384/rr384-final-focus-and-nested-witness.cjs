'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-384',process.argv[3]);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=fs.realpathSync(process.argv[4]),version=process.argv[5];
assert(dll.startsWith('/pb-release/'));assert(['431.0.0','432.0.0'].includes(version));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'NOT_FINISHED',version,cases:[],screenshots:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr384-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');assert.equal(health.version,version);
  const projects=await json('/api/v1/projects');let initial=await json('/api/v1/workspace');
  const fixture=JSON.parse(initial.payload),fp=fixture.portfolios.find(p=>p.id===fixture.activePortfolioId),first=fp.pages[0],cat=fixture.templateCategories[0].id;
  const shape=(id,x,y,background)=>({id,x,y,w:45,h:44,name:id,type:'shape',background,color:'#152638',fontSize:20,text:'',visible:true,locked:false});
  const independent=shape('rr384-independent',60,75,'#6e3ca0');
  first.visualObjects=[independent];fixture.pages=fixture.pages.map(p=>p.id===first.id?first:p);
  fixture.templates=[{id:'rr384-master-a',name:'RR384 Master A',categoryId:cat,layout:'standard',objects:[shape('rr384-shape-a',220,175,'#a0224e')],layers:[],style:{orientation:'portrait',paperSize:'A4'},overrides:{}},{id:'rr384-master-b',name:'RR384 Master B',categoryId:cat,layout:'standard',objects:[shape('rr384-shape-b',300,220,'#268861')],layers:[],style:{orientation:'landscape',paperSize:'A4'},overrides:{}}];
  if(Array.isArray(fixture.globalTemplates))fixture.globalTemplates=fixture.templates;
  const fx=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(fixture)})});assert.equal(fx.status,200);initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block',reducedMotion:'no-preference'});page=await ctx.newPage();page.setDefaultTimeout(28000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,3);
  const editor=page.locator('.pb-content [data-v13-editor]').first();
  if(!await editor.isVisible()){
   const side=page.locator('.pb-sidebar'), group=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});
   if(await group.getAttribute('aria-expanded')!=='true')await group.click();
   await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click({noWaitAfter:true});
   const row=page.locator('.pb-content tr[data-row-key="'+id+'"]'),exp=row.locator('button.ant-table-row-expand-icon');
   if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
   const index=original.portfolios.findIndex(p=>p.id===pfId);
   await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).nth(index).click();
  }
  await editor.waitFor();
  const current=async()=>{const ws=await json('/api/v1/workspace');const m=JSON.parse(ws.payload),p=m.portfolios.find(q=>q.id===pfId);return {rev:ws.revision,m,p,page:p.pages.find(x=>x.id===first.id)};};

  const before=await current();r.version=health.version;
  const stableSeed=sha(fs.readFileSync(seed));
  const cardById=page.locator('.pb-content [data-v85-page='+JSON.stringify(first.id)+']').filter({visible:true}).first();
  const cardTitle=page.locator('.pb-content').getByText('1. '+first.title,{exact:true}).filter({visible:true}).first();
  const cardByRole=cardTitle.locator('xpath=ancestor::*[@role="button"][1]');
  const findCard=async()=>await cardById.isVisible()?cardById:await cardByRole.isVisible()?cardByRole:cardTitle;
  const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});
  const chooseDialog=page.getByRole('dialog').filter({hasText:/انتخاب قالب برای/}).filter({visible:true}).last();
  const queryInput=chooseDialog.getByPlaceholder('نام قالب یا دسته‌بندی',{exact:true});
  const isModern=version==='432.0.0';
  function persist(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');}
  async function shot(n){const f=path.join(out,n+'.png');await page.screenshot({path:f,animations:'disabled',timeout:18000});r.screenshots.push({name:n,sha256:sha(fs.readFileSync(f))});persist();}
  async function until(f,m){for(let i=0;i<210;i++){const j=await f();if(j)return j;await wait(75);}throw Error(m);}
  async function show(){
   await cardTitle.waitFor().catch(()=>{});const card=await findCard();await card.waitFor();await card.focus();
   await card.click({button:'right',noWaitAfter:true});const menu=page.locator('.v223-page-context:visible');await menu.waitFor();
   await menu.getByRole('menuitem',{name:'انتخاب قالب از کتابخانه…',exact:true}).click({noWaitAfter:true});
   await chooseDialog.waitFor();await queryInput.waitFor();
  }
  const readFocus=()=>editor.evaluate(async h=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const root=h.getRootNode(),dialogs=[...root.querySelectorAll('.ant-modal[role=dialog],.ant-modal [role=dialog]')].filter(x=>x.getClientRects().length>0);
   const active=root.activeElement;const a=active??document.activeElement;
   const modal=[...root.querySelectorAll('.pb-portals .ant-modal')].filter(x=>x.getClientRects().length>0).at(-1);
   const boundary=modal?.querySelector('[data-pb-template-focus]')||modal;
   const list=boundary?Array.from(boundary.querySelectorAll('button,input,a[href],select,textarea,[tabindex],[contenteditable=true]')).filter(n=>n.tabIndex>=0&&n.getClientRects().length>0&&!n.matches(':disabled,[aria-disabled=true]')&&!n.closest('[hidden],[inert],[aria-hidden=true]')&&getComputedStyle(n).visibility==='visible'):[];
   const label=x=>x?.getAttribute('aria-label')||x?.getAttribute('placeholder')||(x?.textContent||'').trim().slice(0,75);
   return {inside:!!modal?.contains(a),tag:a?.tagName,editorControl:!!a?.closest('.pb-content,.pb-sidebar,[data-v13-editor]'),portalControl:!!a?.closest('.pb-portals'),label:label(a),role:a?.getAttribute('role'),card:a?.closest('[data-v85-page]')?.dataset.v85Page??null,rootActive:active?.tagName??null,outerActive:document.activeElement?.tagName??null,outerIsShadowHost:document.activeElement===root.host,first:label(list[0]),last:label(list.at(-1)),dialogCount:dialogs.length};
  });
  function sql(){
   const db=new DatabaseSync(file,{readOnly:true}),w=db.prepare('SELECT Revision,Payload FROM PB_Workspace').get();
   const owner=db.prepare('SELECT PagePayload,PageRevision FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,first.id);
   const main=JSON.parse(w.Payload).portfolios.find(x=>x.id===pfId),pg=owner?.PagePayload?JSON.parse(owner.PagePayload):main.pages.find(x=>x.id===first.id);
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.close();
   return {revision:w.Revision,pageRevision:owner?.PageRevision??null,pageHash:sha(JSON.stringify(pg)),objects:pg.visualObjects.map(x=>({id:x.id,name:x.name,template:x.templateSourceId??null,background:x.background}))};
  }
  r.before=sql();r.writesAfterSetup=network.filter(e=>e[0]==='PUT');
  await show();
  r.entry=await readFocus();await shot('01-actual-initial-template-chooser-focus');
  if(isModern){await until(async()=>{const a=await readFocus();return a.inside&&a.tag==='INPUT';},'initial keyboard focus enters the actual search input');r.entrySettled=await readFocus();await shot('01b-actual-search-focus-after-modal-open');}
  else await queryInput.focus();
  r.tab=[];
  for(let i=0;i<27;i++){
   await page.keyboard.press('Tab');const f=await readFocus();r.tab.push(f);
   if(!isModern&&!f.inside&&f.editorControl){await shot('02-legacy-focus-escaped-visible-chooser');break;}
  }
  r.shiftTab=[];
  if(isModern){
   for(let i=0;i<27;i++){await page.keyboard.press('Shift+Tab');r.shiftTab.push(await readFocus());}
   assert(r.tab.every(a=>a.inside));assert(r.shiftTab.every(a=>a.inside));
   assert(new Set(r.tab.map(a=>a.label)).size>=8);
   for(const [arr,from,to] of [[r.tab,'last','first'],[r.shiftTab,'first','last']]){
    assert(arr.some((x,i)=>i>0&&arr[i-1].label===arr[i-1][from]&&x.label===x[to]),'live focus traversed the actual boundary '+from);
   }
   await shot('02-real-keyboard-cycles-stay-in-chooser');
   await queryInput.fill('RR384 Master B');
   await chooseDialog.getByRole('button',{name:/RR384 Master B/}).waitFor();
   await page.keyboard.press('Tab');assert((await readFocus()).inside);await shot('03-live-search-keeps-keyboard-focus-inside');
  }else{
   r.baselineLeak=r.tab.some(a=>!a.inside&&a.editorControl);
   r.baselineInitialAbsent=!(r.entry.inside&&r.entry.tag==='INPUT');
   assert(r.baselineLeak||r.baselineInitialAbsent,'exact previous baseline must still show one defect; no assumed reproduction');
  }
  await page.keyboard.press('Escape');await chooseDialog.waitFor({state:'hidden'});
  if(isModern)await until(async()=>{const f=await readFocus();return f.card===first.id;},'focus returns to the owning page card on Escape');
  r.afterEscape={focus:await readFocus(),sqlite:sql(),writes:network.filter(q=>q[0]==='PUT')};
  assert.deepEqual(r.afterEscape.sqlite,r.before);assert.deepEqual(r.afterEscape.writes,r.writesAfterSetup);await shot('04-escape-close-and-card-focus');
  if(isModern){
   await show();
   const a=chooseDialog.getByRole('button',{name:/RR384 Master A/}).first();await a.waitFor();
   const [write]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/')),a.click({noWaitAfter:true})]);
   assert.equal(write.status(),200);await chooseDialog.waitFor({state:'hidden'});
   await until(()=>sql().objects.some(x=>x.template==='rr384-master-a'),'first real template saved');
   r.firstTemplate=sql();await shot('05-real-first-template-with-independent-shape');
   await show();await chooseDialog.getByRole('button',{name:/RR384 Master B/}).first().click({noWaitAfter:true});await confirm.waitFor();
   await shot('06-separate-replacement-confirmation-belongs-to-itself');
   const nestedFocus=await confirm.evaluate(root=>{const a=root.getRootNode().activeElement;return root.contains(a);});r.nestedFocusBeforeCancel=nestedFocus;
   await confirm.getByRole('button',{name:/انصراف|لغو|Cancel/}).first().click({noWaitAfter:true});await confirm.waitFor({state:'hidden'});
   assert(await chooseDialog.isVisible());assert.deepEqual(sql(),r.firstTemplate);
   await until(async()=>{const f=await readFocus();return f.inside;},'nested Cancel returns focus to chooser without manually focusing it');
   r.nestedReturn=await readFocus();await shot('07b-focus-returned-after-nested-cancel-without-manual-focus');
   await queryInput.focus();await page.keyboard.press('Tab');assert((await readFocus()).inside);
   await shot('07-cancelled-replacement-remains-in-template-chooser');
   await chooseDialog.getByRole('button',{name:/RR384 Master B/}).first().click({noWaitAfter:true});await confirm.waitFor();
   const [accepted]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname.startsWith('/api/v1/')),confirm.getByRole('button',{name:'تأیید',exact:true}).click({noWaitAfter:true})]);
   assert.equal(accepted.status(),200);await chooseDialog.waitFor({state:'hidden'});
   await until(()=>sql().objects.some(x=>x.template==='rr384-master-b'),'second real template replacement saved');
   r.replaced=sql();assert(r.replaced.objects.some(x=>x.id==='rr384-independent'&&x.background==='#6e3ca0'));assert(!r.replaced.objects.some(x=>x.template==='rr384-master-a'));
   await shot('08-actual-replacement-and-independent-shape');
  }
  assert.equal(sha(fs.readFileSync(seed)),stableSeed);
  r.network=network;
  r.status='OBSERVED';persist();await ctx.close();
 }
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page){try{const f=path.join(out,'unexpected-state.png');await page.screenshot({path:f,animations:'disabled',timeout:7000});r.screenshots.push({name:'unexpected-state',sha256:sha(fs.readFileSync(f))});}catch{}}}
finally{r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');if(browser)await Promise.race([browser.close(),wait(2200)]);await stop();console.log(JSON.stringify({status:r.status,error:r.error,baselineLeak:r.baselineLeak,tab:r.tab?.filter(t=>t.inside).length,shift:r.shiftTab?.filter(t=>t.inside).length,escape:r.afterEscape,replaced:r.replaced}));}})();
