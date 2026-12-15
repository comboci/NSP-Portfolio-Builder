'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--baseline-recovery';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-167',focus?'v385-baseline-recovery':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr167-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const prior=JSON.parse(fs.readFileSync(path.join(lab,'output/RR-165/results.json'),'utf8'));assert.equal(prior.status,'PASS');
  function fixtureBytes(a){const name=a.sha256+'.png',from=path.join(path.dirname(path.dirname(seed)),'assets',a.sha256.slice(0,2),name),to=path.join(data,'assets',a.sha256.slice(0,2),name);fs.mkdirSync(path.dirname(to),{recursive:true});const x=fs.readFileSync(from);assert.equal(require('node:crypto').createHash('sha256').update(x).digest('hex'),a.sha256);fs.writeFileSync(to,x);}
  const sourceAssets=path.join(path.dirname(path.dirname(seed)),'assets'),allFiles=fs.readdirSync(sourceAssets,{recursive:true}).filter(n=>/^[a-f0-9]{2}\/[a-f0-9]{64}\.png$/.test(n));
  assert.equal(allFiles.length,4);for(const f of allFiles)fixtureBytes({sha256:path.basename(f,'.png')});r.fixtureAssetCount=allFiles.length;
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
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1200},serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
    window.__rr167Remove=[];const actual=Node.prototype.removeChild;
    const name=n=>n?{name:n.nodeName,cls:typeof n.className==='string'?n.className:null,label:n.getAttribute?.('aria-label')||null,attr:n.getAttributeNames?.().slice(0,15)||[],parent:n.parentNode?.nodeName||null}:null;
    Node.prototype.removeChild=function(child){
      if(child&&child.parentNode!==this)window.__rr167Remove.push({parent:name(this),child:name(child),real:name(child.parentNode),outerParent:name(this.parentNode),stack:new Error('Actual invalid React/DOM removeChild ownership').stack});
      return actual.call(this,child);
    };
  });
  page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const original=JSON.parse(initial.payload),id=original.activeWorkspaceId,pfId=original.activePortfolioId;assert.equal(original.pages.length,5);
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
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(q=>q.id===pfId);return {w,m,p,doc:p.pages.find(q=>q.id===pid)};};
  const waitValue=async(fn,label)=>{for(let i=0;i<100;i++){const z=await fn();if(z)return z;await wait(90);}throw Error(label);};
  const [grms,iptv]=prior.verified.systems;
  const begin=await state();assert(begin.p.nspDataControls.some(x=>x.type==='systems'&&x.entries.some(k=>k.id===grms.id)));
  const cid='rr167-grid-context',cname='RR167 مجموعه پنج هتل مستقل';
  const records=Array.from({length:5},(_,i)=>{const k=String(i+1).padStart(2,'0');return {recordId:'rr167-'+k,hotelId:'rr167-hotel-'+k,projectId:'rr167-project-'+k,hotelNameFa:'هتل آزمون '+k,hotelNameEn:'Test Hotel '+k,projectName:'RR167 Synthetic Hotel '+k,cityFa:[0,2].includes(i)?'مشهد':'تهران',cityEn:[0,2].includes(i)?'Mashhad':'Tehran',countryFa:'ایران',countryCode:'IR',stars:3+i%3,projectYear:1401+i,implementedSystems:[]};});
  const fixture={id:cid,type:'hotelContext',name:cname,entries:[],sourceKind:'legacy',sourceProfileId:'rr167-assembly-profile',dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:'rr167-assembly-profile'},loadedAt:'2026-12-15T00:00:00.000Z',records}};
  begin.p.nspDataControls=[...(begin.p.nspDataControls||[]),fixture];
  begin.doc.pageStyleOverrides={...(begin.doc.pageStyleOverrides||{}),paperSize:'A3',orientation:'landscape'};
  begin.m.pages=begin.p.pages;
  const fixtureReceipt=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:begin.w.revision,payload:JSON.stringify(begin.m)})});assert.equal(fixtureReceipt.status,200,await fixtureReceipt.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const logs=[];page.on('response',q=>{if(new URL(q.url()).origin===url)logs.push([q.request().method(),new URL(q.url()).pathname,q.status()]);});
  const open=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await open.click();
  const button=page.getByRole('button',{name:'Hotel Grid',exact:true}).filter({visible:true}).first();await button.waitFor();await shot('hotel-grid-real-toolbox-control-before-insertion');await button.click();
  const obj=await waitValue(async()=>(await state()).doc.visualObjects.find(o=>o.nspBase==='hotelGrid'),'insert exact Hotel Grid');
  assert.equal(obj.type,'nspComponent');assert.equal(obj.nspDefinitionId,'nsp-hotel-grid');assert.equal(obj.nspVersion,1);
  const getObj=async()=>(await state()).doc.visualObjects.find(o=>o.id===obj.id);
  const live=()=>doc.locator('[data-v13-surface] [data-v13-object-id="'+obj.id+'"]:visible').first();
  async function orient(){
   const n=live();await n.waitFor();await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));
   if(!await n.evaluate(t=>t.classList.contains('v13-is-selected'))){
    const p=await n.evaluate(t=>{const b=t.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return{x,y,id:t.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});assert.equal(p.id,obj.id);await page.mouse.click(p.x,p.y);await n.evaluate(t=>t.scrollIntoView({block:'center',inline:'nearest'}));
   }
  }
  async function props(){
   await orient();const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
   const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
   const real=editor.locator('[data-nsp-hprop="hotelContextId"] + .pb-ant-island,[data-nsp-hprop="hotelContextId"]:visible').first();
   if(!await real.isVisible())await sub.click();await real.waitFor();
  }
  async function choose(key,label,value){
   await props();const attr='[data-nsp-hprop="'+key+'"]',orig=editor.locator(attr).first();
   if(await orig.inputValue()===value)return;
   const ant=editor.locator(attr+' + .pb-ant-island').getByRole('combobox').first();
   if(await ant.isVisible()){
    await ant.press('ArrowDown');const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(label)+']').last();await option.waitFor();
    const b=await option.boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
   }else{const g=editor.locator(attr+':visible').first();await g.selectOption({label});}
   await waitValue(async()=>key==='hotelContextId'?(await getObj()).hotelContextId===value:(await getObj()).nspOptions[key]===value,'saved UI property '+key);
  }
  const pagination=process.argv[3]==='--pagination';
  async function field(key,value){
    await props();const attrs='[data-nsp-hprop="'+key+'"]',o=editor.locator(attrs).first();
    const elem=editor.locator(attrs+' + .pb-ant-island input:visible,'+attrs+':visible').first();await elem.waitFor();
    if(typeof value==='boolean'){assert.equal(await elem.getAttribute('type'),'checkbox');if(await elem.isChecked()!==value)await elem.click();}
    else{await elem.fill(String(value));await elem.press('Tab');}
    await waitValue(async()=>(await getObj()).nspOptions[key]===value,'persisted actual field '+key+':'+value);
  }
  const receive=async(label,ids,bounds,over)=>{
    await orient();const host=live().locator('.nsp-component-content');await host.waitFor();
    const take=()=>host.evaluate((n,{values})=>{
     const base=n.getBoundingClientRect(),z=base.width/n.offsetWidth;
     const frames=[...n.querySelectorAll('[data-v13-object-id$="-frame"]')].map(el=>{const b=el.getBoundingClientRect();return {id:el.dataset.v13ObjectId,geometry:[(b.x-base.x)/z,(b.y-base.y)/z,b.width/z,b.height/z]};});
     const text=[...n.querySelectorAll('[data-v13-object-id$="-name"] .v13-object-text')].map(el=>({value:el.textContent.trim(),client:[el.clientWidth,el.clientHeight],scroll:[el.scrollWidth,el.scrollHeight]}));
     return {frames,text,warning:n.getAttribute('data-nsp-layout-issue'),overflowMarker:!!n.querySelector('[data-nsp-hotel-text-placeholder]')};
    },{values:ids});
    const seen=await take();assert.deepEqual(seen.text.map(x=>x.value),ids.map(i=>records[i-1].hotelNameFa),JSON.stringify(seen));assert.equal(seen.frames.length,ids.length);assert(!seen.overflowMarker);
    for(const [i,g] of bounds.entries())assert(seen.frames[i].geometry.every((v,j)=>Math.abs(v-g[j])<1.2),JSON.stringify({actual:seen.frames[i].geometry,expect:g}));
    assert.equal((seen.warning||'').includes('همهٔ هتل‌های انتخاب‌شده در Grid جا نمی‌شوند'),over,JSON.stringify(seen));
    assert(seen.text.every(o=>o.client[0]>0&&o.client[1]>0&&o.scroll[0]<=o.client[0]+1&&o.scroll[1]<=o.client[1]+1),JSON.stringify(seen));
    await shot(label);r.cases.push({label,ids,render:seen});return seen;
  };
  await choose('hotelContextId',cname,cid);
  await field('showImage',false);
  for(const [k,v] of Object.entries({cols:2,count:5,gap:12,cardW:300,cardH:150}))await field(k,v);
  const g2=[[0,0,300,150],[312,0,300,150],[0,162,300,150],[312,162,300,150],[0,324,300,150]];
  await receive('grid-five-distinct-hotels-two-columns-three-rows',[1,2,3,4,5],g2,false);
  await field('count',3);
  await receive('grid-explicit-capacity-three-warns-without-losing-records',[1,2,3],g2.slice(0,3),true);
  await field('contextFilter','تهران');
  await receive('grid-real-filter-matches-only-three-tehran-hotels',[2,4,5],g2.slice(0,3),false);
  await field('contextFilter','');await field('count',5);await field('cols',1);
  await receive('grid-one-column-three-visible-and-one-overflow-warning',[1,2,3],[[0,0,300,150],[0,162,300,150],[0,324,300,150]],true);
  await field('cols',2);
  await orient();
  const ph=live().locator('[data-v13-resize=s]:visible').first();await ph.waitFor();await ph.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  const mouse=await ph.evaluate(n=>{const b=n.getBoundingClientRect(),s=n.closest('[data-v13-surface]'),x=b.x+b.width/2,y=b.y+b.height/2;return{x,y,yes:n===n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-resize]'),scale:s.getBoundingClientRect().height/s.offsetHeight};});assert(mouse.yes,JSON.stringify(mouse));
  await page.mouse.move(mouse.x,mouse.y);await page.mouse.down();await page.keyboard.down('Alt');await page.mouse.move(mouse.x,mouse.y-180*mouse.scale,{steps:10});await page.mouse.up();await page.keyboard.up('Alt');
  await waitValue(async()=>Math.abs((await getObj()).h-300)<1,'actual canvas height shrink to 300');
  const retry=page.getByRole('button',{name:'تلاش مجدد',exact:true}).filter({visible:true}).first();
  const visibleOutcome=await Promise.race([live().waitFor({timeout:9000}).then(()=>true),retry.waitFor({timeout:9000}).then(()=>false)]);
  if(!visibleOutcome){
    const bug={error:await page.locator('.pb-content [role=alert]:visible').first().innerText(),dom:await page.evaluate(()=>window.__rr167Remove),console:errors,storedHeight:(await getObj()).h};
    assert(bug.error.includes('removeChild'));assert.equal(bug.storedHeight,300);r.resizeUiFailure=bug;await shot('actual-grid-resize-ui-error-stored-height-300');
    await retry.click();
    r.retryRestoredEditor=await doc.waitFor({timeout:4000}).then(()=>true,()=>false);
    if(!r.retryRestoredEditor){await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();}
    await shot('editor-after-recovery-unchanged-grid');
  }
  await receive('shorter-grid-renders-only-complete-two-card-row',[1,2],g2.slice(0,2),true);
  await props();const controls=await editor.evaluate(root=>[...root.querySelectorAll('[data-nsp-hotel-props] button,[data-nsp-hotel-props] input,[data-nsp-hotel-props] select')].filter(n=>n.getClientRects().length).map(n=>n.getAttribute('aria-label')||n.title||n.textContent.trim()).filter(Boolean));
  const pageModel=await state();r.baselineControls={renderedControls:controls,generationCount:await editor.locator('[data-nsp-generate-pages]').count(),pinCount:await editor.locator('[data-nsp-hprop="paginate"]').count(),pageCount:pageModel.p.pages.length,managedCount:pageModel.p.pages.filter(p=>p.nspRepeat?.sourcePageId===pid).length};
  await shot('short-grid-properties-pagination-control-observation');
  if(!pagination){
    assert.equal(r.baselineControls.generationCount,0);assert.equal(r.baselineControls.pinCount,0);assert.equal(r.baselineControls.managedCount,0);
    await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();await receive('real-reload-retains-safe-grid-preview-and-all-input-records',[1,2],g2.slice(0,2),true);
  }else{
    assert.equal(r.baselineControls.generationCount,1);assert.equal(r.baselineControls.pinCount,1);assert.equal(r.baselineControls.managedCount,0);
    assert(!r.resizeUiFailure);assert.deepEqual(await page.evaluate(()=>window.__rr167Remove),[]);
    const otherBefore=pageModel.p.pages.filter(p=>p.id!==pid),rid=n=>records[n-1].recordId;
    const tree=async(want,label)=>{
      const found=await waitValue(async()=>{
        const ws=await state(),after=ws.p.pages.filter(p=>p.nspRepeat?.sourcePageId===pid&&p.nspRepeat.sourceObjectId===obj.id);
        const rows=[ws.doc.visualObjects.find(o=>o.id===obj.id),...after.map(pg=>pg.visualObjects.find(o=>o.nspBase==='hotelGrid'))];
        return JSON.stringify(rows.map(o=>o?.nspOptions.contextRecordIds||[]))===JSON.stringify(want.map(g=>g.map(rid)))?{ws,after,rows}:false;
      },label);
      const targetIndex=found.ws.p.pages.findIndex(q=>q.id===pid);
      assert.deepEqual(found.ws.p.pages.slice(targetIndex+1,targetIndex+1+found.after.length).map(q=>q.id),found.after.map(q=>q.id));
      assert.deepEqual(found.ws.p.pages.filter(q=>q.id!==pid&&!found.after.some(ap=>ap.id===q.id)),otherBefore);
      assert(found.after.every((q,i)=>q.nspRepeat.contextId===cid&&q.nspRepeat.sourceObjectId===obj.id&&/^[a-f0-9]{64}$/.test(q.nspRepeat.baseline)&&q.nspRepeat.identities.objects[obj.id]===found.rows[i+1].id));
      const flat=found.rows.flatMap(o=>o.nspOptions.contextRecordIds);assert.equal(new Set(flat).size,flat.length);
      r.paginationCases=(r.paginationCases||[]).concat({label,groups:found.rows.map(o=>o.nspOptions.contextRecordIds),ids:found.after.map(q=>q.id),signed:found.after.every(q=>/^[a-f0-9]{64}$/.test(q.nspRepeat.baseline)),unrelatedExact:true});
      return found;
    };
    const scopeSnapshot=async(pageId,recordIds,label)=>{
      const slot=editor.locator('.v287-page-slot[data-v287-page="'+pageId+'"]');
      if(await slot.getAttribute('data-v287-active')!=='true'){
        const paper=slot.locator('.v287-page-paper');await paper.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));await paper.click({position:{x:25,y:25}});
      }
      const pane=slot.locator('.v287-page-paper [data-v13-surface] .nsp-component-content').first();await pane.waitFor();await pane.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
      const titles=await pane.locator('[data-v13-object-id$="-name"] .v13-object-text').allTextContents();
      assert.deepEqual(titles.map(v=>v.trim()),recordIds.map(i=>records[i-1].hotelNameFa));
      assert(!(await pane.getAttribute('data-nsp-layout-issue')));await shot(label);
    };
    await props();const generate=()=>page.getByRole('button',{name:'تولید / بازآرایی صفحات',exact:true}).filter({visible:true}).first();
    await generate().click();const one=await tree([[1,2],[3,4],[5]],'first explicit signed Grid generation');
    const originalIds=one.after.map(pg=>pg.id);await scopeSnapshot(pid,[1,2],'source-after-grid-generation-shows-first-two');
    await scopeSnapshot(originalIds[0],[3,4],'first-actual-grid-continuation-shows-next-two');
    await scopeSnapshot(originalIds[1],[5],'second-actual-grid-continuation-shows-last-hotel');
    await scopeSnapshot(pid,[1,2],'returned-to-owner-page-before-regeneration');await props();await generate().click();
    const repeated=await tree([[1,2],[3,4],[5]],'repeat generation same stable IDs');assert.deepEqual(repeated.after.map(pg=>pg.id),originalIds);
    await field('paginate',true);await tree([[1,2],[3,4],[5]],'automatic enabled with same signed chunks');
    await field('contextFilter','تهران');
    const newRows=await tree([[2,4],[5]],'automatic filter reflow preserves one continuation ID');assert.deepEqual(newRows.after.map(pg=>pg.id),[originalIds[0]]);
    await scopeSnapshot(pid,[2,4],'filtered-page-owner-shows-two-tehran-hotels');
    await scopeSnapshot(originalIds[0],[5],'filtered-continuation-shows-final-tehran-hotel-once');
    assert.equal(await editor.locator('.v287-page-slot[data-v287-page="'+originalIds[1]+'"]').count(),0);
    await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
    const reopen=await tree([[2,4],[5]],'reload retains exact signed managed page set');
    assert.deepEqual(reopen.after.map(pg=>pg.id),[originalIds[0]]);
    await scopeSnapshot(pid,[2,4],'reload-source-filter-result-exact');
    await scopeSnapshot(originalIds[0],[5],'reload-filtered-managed-grid-continuation-exact');
    assert.deepEqual(await page.evaluate(()=>window.__rr167Remove),[]);
  }
  const e=await getObj(),rr=await state();assert.equal(e.hotelContextId,cid);assert.deepEqual(rr.p.nspDataControls.find(c=>c.id===cid),fixture);
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const wsRow=db2.prepare('SELECT Payload,Revision FROM PB_Workspace WHERE Id=1').get(),root=JSON.parse(wsRow.Payload),p=root.portfolios.find(q=>q.id===pfId);assert.deepEqual(p.nspDataControls.find(x=>x.id===cid),fixture);
  const sc=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(sc);const disk=sc.PagePayload?JSON.parse(sc.PagePayload):p.pages.find(x=>x.id===pid);
  assert.deepEqual(disk.visualObjects.find(o=>o.id===obj.id),e);assert.equal(Number(wsRow.Revision),rr.w.revision);if(pagination){
    const managed=p.pages.filter(q=>q.nspRepeat?.sourcePageId===pid&&q.nspRepeat.sourceObjectId===obj.id);assert.equal(managed.length,1);
    const m=managed[0],row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,m.id);assert(row);
    const pag=row.PagePayload?JSON.parse(row.PagePayload):m;
    assert.equal(pag.nspRepeat.contextId,cid);assert(/^[a-f0-9]{64}$/.test(pag.nspRepeat.baseline));
    assert.deepEqual(pag.visualObjects.find(q=>q.nspBase==='hotelGrid').nspOptions.contextRecordIds,[records[4].recordId]);
  }db2.close();
  r.verified={boundId:cid,exactRecordIds:records.map(x=>x.recordId),sqliteExact:true,baselineNoPagination:!pagination,correctDynamicPagination:pagination,noColorPortalError:!r.resizeUiFailure,network:logs.filter(x=>x[0]!=='GET')};
 }r.status=process.argv[3]==='--pagination'?'PASS':r.resizeUiFailure?'SUPPORTED_BASELINE_WITH_CONFIRMED_UI_FAILURE':'SUPPORTED_BASELINE_PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)r.finalDom=await page.evaluate(()=>window.__rr167Remove).catch(()=>null);if(page)await page.screenshot({path:path.join(out,'hotel-grid-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
