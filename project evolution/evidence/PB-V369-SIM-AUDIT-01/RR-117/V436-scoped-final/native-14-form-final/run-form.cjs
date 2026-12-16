'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),net=require('node:net');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const lab=process.cwd(),out=path.join(lab,'results',process.env.PB_ATTEMPT||'native-01');
fs.mkdirSync(out);
const publish=process.env.PB_PUBLISH||'/workspace/shared/pb-rr385-v435-browser/publish',dll=path.join(publish,'NSP.Portfolio.Server.dll');
const seed='/workspace/shared/pb-rr385-v435-browser/sqlite-KlgvkS/data/database/Portfolio.db';
const rootParent=fs.mkdtempSync(path.join(lab,'owned-sqlite-')),root=path.join(rootParent,'data');
fs.chmodSync(rootParent,0o700);fs.writeFileSync(path.join(rootParent,'.pb-disposable'),'PB-V369-SIM-AUDIT-01\n');fs.mkdirSync(path.join(root,'database'),{recursive:true});fs.mkdirSync(path.join(root,'assets'));
const dbFile=path.join(root,'database','Portfolio.db');
const from=new DatabaseSync(seed,{readOnly:true});from.prepare('VACUUM INTO ?').run(dbFile);from.close();const own=new DatabaseSync(dbFile);assert.equal(own.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');own.close();
const objectId='rr117-target',otherId='rr117-sibling',pageId='rr117-page';
const state=()=>{
 const db=new DatabaseSync(dbFile,{readOnly:true});try{
 const row=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get(),m=JSON.parse(row.Payload);
 const port=m.portfolios.find(p=>p.id===m.activePortfolioId);
 const overlay=db.prepare('SELECT PageRevision,PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(m.activeWorkspaceId,m.activePortfolioId,pageId);
 const rootpage=port.pages.find(x=>x.id===pageId);
 const overlayPage=overlay?.PagePayload?JSON.parse(overlay.PagePayload):null;
 const pg=overlayPage?.page??overlayPage??rootpage;
 const objects=pg?.visualObjects??[];
 const pick=id=>objects.find(x=>x.id===id)??null;
 return {revision:row.Revision,pageRevision:overlay?.PageRevision??null,active:m.activeWorkspaceId,portfolio:m.activePortfolioId,
  payloadSHA:sha(row.Payload),pageSHA:pg?sha(JSON.stringify(pg)):null,otherPageSHA:port.pages.find(x=>x.id==='rr117-second')?sha(JSON.stringify(port.pages.find(x=>x.id==='rr117-second'))):null,
  pages:port.pages.map(p=>p.id),objects:objects.map(o=>o.id),target:pick(objectId),sibling:pick(otherId),order:m.editorialSectionOrder??null,
  integrity:db.prepare('PRAGMA integrity_check').get().integrity_check,foreign:db.prepare('PRAGMA foreign_key_check').all()};
 }finally{db.close();}
};
const attempt=process.env.PB_FOCUS||'all';
const r={status:'NOT_FINISHED',attempt,artifactSHA256:sha(fs.readFileSync(dll)),seedSha:sha(fs.readFileSync(seed)),results:{},screenshots:[],network:[],pageErrors:[]};
assert.equal(r.artifactSHA256,process.env.PB_EXPECTED_DLL||'4762849a135d0044227b7a136606a03544b2c2c889ed8c0018cb01b998d7a243');
let app,browser,page;
const persist=()=>fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(r,null,2)+'\n');
async function socket(){const s=net.createServer();await new Promise((ok,no)=>s.once('error',no).listen(0,'127.0.0.1',ok));const port=s.address().port;await new Promise(ok=>s.close(ok));return port;}
async function until(fn,name,max=100){for(let i=0;i<max;i++){const v=await fn();if(v)return v;await sleep(110);}throw Error(name);}
async function shot(name){const f=path.join(out,name+'.png');await page.screenshot({path:f,animations:'disabled',timeout:12000});r.screenshots.push({name,bytes:fs.statSync(f).size,sha256:sha(fs.readFileSync(f))});persist();}
(async()=>{
 assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(l=>l.split(':')[0].trim()),['lo']);
 const origin='http://127.0.0.1:'+await socket();r.origin=origin;
 const env={PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR,DOTNET_ROOT:process.env.DOTNET_ROOT,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:root,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',ASPNETCORE_URLS:origin,ConnectionStrings__Portfolio:'',ConnectionStrings__PortfolioSqlite:''};
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');app=spawn('dotnet',[dll],{env,cwd:publish,stdio:['ignore',log,log]});fs.closeSync(log);
 r.health=await until(async()=>{try{const h=await fetch(origin+'/api/health',{redirect:'error',signal:AbortSignal.timeout(800)});if(h.ok)return h.json();}catch{}},'health');
 assert.equal(r.health.version,process.env.PB_VERSION||'435.0.0');assert.equal(r.health.databaseProvider,'SQLite');
 const initial=await(await fetch(origin+'/api/v1/workspace')).json(),model=JSON.parse(initial.payload);
 const pf=model.portfolios.find(p=>p.id===model.activePortfolioId);
 const blank=(id,title,visualObjects=[])=>({id,title,body:'',image:'',chartLabels:'',chartValues:'',visualObjects,locked:false,contentLocked:false,snapshot:null,designMode:'independent'});
 const text=(id,content,x,y)=>({id,type:'text',name:'عنصر',color:'#152638',text:content,x,y,w:145,h:46,background:'#e1eff8',fontFamily:'Tahoma',fontSize:18,textAlign:'right',direction:'rtl',visible:true,locked:false});
 pf.pages=[blank(pageId,'صفحه رویدادهای مرورگر',[text(objectId,'متن شاهد ۱۱۷',78,90),text(otherId,'آبجکت کنترل',260,145)]),blank('rr117-second','صفحه مستقل')];model.pages=pf.pages;
 const seedResponse=await fetch(origin+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(model)})});
 assert.equal(seedResponse.status,200);r.seedSetup={status:seedResponse.status,before:initial.revision,after:state()};assert.deepEqual(r.seedSetup.after.objects,[objectId,otherId]);
 browser=await chromium.launch({executablePath:'/workspace/shared/FA323-Recovery/browsers/chrome-headless-shell-linux64/chrome-headless-shell',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--renderer-process-limit=1']});r.browser=browser.version();
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1600,height:1000},serviceWorkers:'block'});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)return route.abort();return route.continue();});
 await ctx.addInitScript(()=>{
  window.__rr117=[];
  for(const type of ['click','change','input','contextmenu','dragstart','dragover','drop','dragend','pointerdown','pointerup','submit'])window.addEventListener(type,e=>{
   if(!e.isTrusted)return;const t=e.composedPath().find(x=>x?.nodeType===1);if(t) window.__rr117.push({type,tag:t.tagName,attr:t.getAttribute('data-v13-object-id'),s:t.closest?.('[data-v13-object-id]')?.dataset.v13ObjectId??null,name:t.getAttribute('name'),value:t.value??null,inputType:t.type??null,label:(t.textContent??'').trim().slice(0,95),button:e.button??null,client:[e.clientX??null,e.clientY??null],dragRow:t.closest?.('[draggable=true]')?.querySelector('small')?.textContent?.split(' · ')[0].trim()??null});
  },true);
 });
 page=await ctx.newPage();page.setDefaultTimeout(12500);
 page.on('pageerror',e=>r.pageErrors.push(e.message));
 page.on('response',e=>{const u=new URL(e.url());if(u.origin===origin&&e.request().method()!=='GET'){r.network.push({method:e.request().method(),path:u.pathname,status:e.status()});persist();}});
 const events=async()=>page.evaluate(()=>window.__rr117), nav=async(groupText,item)=>{
  const side=page.locator('.pb-sidebar'),group=side.locator('.ant-menu-submenu-title').filter({hasText:groupText});await group.waitFor();
  if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await side.locator('[role=menuitem]').filter({hasText:item}).click();
 };
 const content=page.locator('.pb-content'),editor=content.locator('[data-v13-editor]').filter({visible:true}).first();
 async function toEditor(){
  if(await editor.isVisible())return;
  await nav(/^فایل$/,/^پروژه‌ها$/);
  const row=content.locator('tr[data-row-key="'+model.activeWorkspaceId+'"]'), exp=row.locator('button.ant-table-row-expand-icon');
  await row.waitFor();if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await content.locator('button').filter({hasText:/^باز کردن$/}).filter({visible:true}).first().click();
  const firstPage=content.getByText('صفحه رویدادهای مرورگر',{exact:true}).filter({visible:true}).first();
  await editor.or(firstPage).first().waitFor();
  if(!await editor.isVisible())await firstPage.click();
  await editor.waitFor();
 }
 await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const dash=content.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
 await dash.or(editor).first().waitFor();
 if(attempt==='form'){
  const get=async()=>{const q=await fetch(origin+'/api/v1/workspace',{redirect:'error'});assert.equal(q.status,200);return q.json();};
  const definition=(m)=>m.portfolios.find(p=>p.id===m.activePortfolioId).pageNumberDefinition;
  const sql=()=>{const db=new DatabaseSync(dbFile,{readOnly:true});try{const row=db.prepare('SELECT Revision,Payload FROM PB_Workspace WHERE Id=1').get();return {revision:row.Revision,payloadSHA:sha(row.Payload),definition:definition(JSON.parse(row.Payload))??null}}finally{db.close();}};
  const open=async()=>{await page.getByRole('button',{name:'Configure Page Number',exact:true}).click();const d=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();await d.waitFor();await d.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});return d;};
  await toEditor();
  const beforeAPI=await get(),beforeSQL=sql(),n=r.network.length;
  assert.equal(beforeAPI.revision,beforeSQL.revision);assert.deepEqual(definition(JSON.parse(beforeAPI.payload))??null,beforeSQL.definition);
  let dialog=await open();await shot('01-page-number-form-initial');
  await page.evaluate(()=>{
   const shadow=document.querySelector('#portfolio-root').shadowRoot;const form=[...shadow.querySelectorAll('dialog form')].find(f=>f.querySelector('input[name="pageNumberMargin"]'));
   if(!form)throw Error('Actual retained native form is absent');
   globalThis.pbEventLog=[];for(const type of ['click','change','input','submit'])form.addEventListener(type,e=>{globalThis.pbEventLog.push({type,tag:e.target.tagName,name:e.target.name??'',trusted:e.isTrusted});},true);
  });
  const name=dialog.getByRole('textbox',{name:'Name',exact:true});
  await name.fill('RR117 V436 synthetic number');
  const toggle=dialog.getByRole('checkbox',{name:'Show on First Page',exact:true}),oldChecked=await toggle.isChecked();
  const label=dialog.getByText('Show on First Page',{exact:true}).filter({visible:true});assert.equal(await label.count(),1);
  const labelTag=await label.evaluate(x=>({tag:x.tagName,insideLabel:!!x.closest('label')}));await label.click();
  assert.equal(await toggle.isChecked(),!oldChecked);await shot('02-nested-label-checkbox');
  const fmt=dialog.getByRole('combobox',{name:/Number Format/});await fmt.press('ArrowDown');
  await page.locator('.ant-select-item-option-content:visible').filter({hasText:/Persian/}).click();
  const native=await page.evaluate(()=>{const f=[...document.querySelector('#portfolio-root').shadowRoot.querySelectorAll('dialog form')].find(f=>f.querySelector('input[name="pageNumberMargin"]'));return {name:f.elements.name.value,first:f.elements.showOnFirstPage.checked,digits:f.elements.pageNumberDigits.value};});
  assert.deepEqual(native,{name:'RR117 V436 synthetic number',first:!oldChecked,digits:'fa'});
  assert.equal((await get()).revision,beforeAPI.revision);assert.deepEqual(sql(),beforeSQL);assert.equal(r.network.length,n);
  await shot('03-text-checkbox-persian-select-before-submit');
  await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden'});
  await until(()=>sql().revision===beforeSQL.revision+1,'exact persisted revision missing');
  await until(()=>r.network.length>n,'form expected response missing');
  const afterAPI=await get(),afterSQL=sql(), def=definition(JSON.parse(afterAPI.payload));
  assert.deepEqual([def.name,def.showOnFirstPage,def.pageNumberDigits],[native.name,native.first,native.digits]);assert.deepEqual(def,afterSQL.definition);
  assert.equal(afterAPI.revision,beforeAPI.revision+1);assert.equal(afterAPI.revision,afterSQL.revision);
  const trace=await page.evaluate(()=>globalThis.pbEventLog);
  const eventCount=(type,name)=>trace.filter(x=>x.type===type&&x.name===name).length;
  r.results.form={status:'PREPARED',beforeSQL,afterSQL,apiRevisions:[beforeAPI.revision,afterAPI.revision],labelTag,native,trace,writes:r.network.slice(n),trustedUI:await events()};persist();
  assert.equal(eventCount('input','name'),1);assert.equal(eventCount('change','showOnFirstPage'),1);assert.equal(eventCount('change','pageNumberDigits'),1);assert.equal(trace.filter(x=>x.type==='submit'&&x.tag==='FORM').length,1);
  await shot('04-form-submitted');
  await page.reload({waitUntil:'domcontentloaded'});await dash.or(editor).first().waitFor();await toEditor();dialog=await open();
  assert.equal(await dialog.getByRole('textbox',{name:'Name',exact:true}).inputValue(),native.name);
  assert.equal(await dialog.getByRole('checkbox',{name:'Show on First Page',exact:true}).isChecked(),native.first);
  assert.match(await dialog.innerText(),/Persian/);assert.deepEqual(sql(),afterSQL);assert.equal((await get()).revision,afterSQL.revision);
  assert.deepEqual(r.network.slice(n),[{method:'PUT',path:'/api/v1/workspace',status:200}]);
  await shot('05-page-number-form-after-reload');r.results.form.status='PASS';persist();
 }
 if(attempt!=='dnd'&&attempt!=='form'){
  await toEditor();
  const obj=editor.locator('[data-v13-object-id="'+objectId+'"]').filter({visible:true}).first();
  await obj.waitFor();await obj.scrollIntoViewIfNeeded();
  if(attempt==='all'||attempt==='context'){
   await obj.click({position:{x:20,y:14}});
   const before=state(),n=r.network.length,e0=(await events()).length;
   await obj.click({button:'right',position:{x:20,y:14}});
   const menu=page.locator('.pb-context-menu,#v137-menu').filter({visible:true}).first();
   await menu.waitFor({timeout:4000});assert.match(await menu.innerText(),/کپی آبجکت/);
   await sleep(350);assert.equal(await menu.isVisible(),true);
   await shot('01-selected-object-trusted-context-menu');
   await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
   assert.deepEqual(state(),before);assert.equal(r.network.length,n);
   const context=(await events()).slice(e0).filter(e=>e.type==='contextmenu');assert.equal(context.length,1);assert.equal(context[0].s,objectId);
   r.results.contextMenu={status:'PASS',context,before,after:state(),writes:r.network.length-n};persist();
  }
  if(attempt==='all'||attempt==='radio'){
   await obj.click({position:{x:20,y:14}});
   const groups=page.getByRole('group',{name:'چینش افقی',exact:true}).filter({visible:true});
   if(await groups.count()===0){
    r.visibleInspectorCandidates=await page.locator('button,[role=button]').evaluateAll(a=>a.filter(x=>x.getClientRects().length).flatMap(x=>/ویژگی|Properties|ابزار/.test((x.textContent||'')+' '+x.title+' '+x.getAttribute('aria-label'))?[{text:x.textContent,title:x.title,aria:x.getAttribute('aria-label'),data:{...x.dataset}}]:[]));persist();
    const trigger=page.getByRole('button',{name:/ویژگی‌ها|Properties/}).filter({visible:true}).first();
    await trigger.click({timeout:4500});
   }
   const special=page.locator('button').filter({hasText:/^اختصاصی$/}).filter({visible:true}).first();
   if(await special.count()&&await groups.count()===0)await special.click();
   const radio=groups.first().getByRole('radio').filter({visible:true});
   await radio.first().waitFor();
   const radioValues=await radio.evaluateAll(a=>a.map(x=>({name:x.name,value:x.value,checked:x.checked})));
   assert(radioValues.some(x=>x.value==='right'&&x.checked));await shot('02-radio-original-state');
   const before=state(),n=r.network.length,e0=(await events()).length;
   const chosen=groups.first().locator('input[type=radio][value=center]').filter({visible:true}).first();
   await chosen.evaluate(el=>{
    window.__rr117Radio=[];
    const root=el.getRootNode();
    for(const type of ['click','input','change'])root.addEventListener(type,e=>{
     if(e.isTrusted&&e.target instanceof HTMLInputElement&&e.target.type==='radio')window.__rr117Radio.push({type,value:e.target.value,name:e.target.name});
    },true);
   });
   await chosen.click();
   await until(()=>state().target.textAlign==='center','native radio did not persist');
   const after=state(),ui=await radio.evaluateAll(a=>a.map(x=>({name:x.name,value:x.value,checked:x.checked})));
   assert.equal(after.revision,before.revision+1);assert.equal(ui.filter(x=>x.checked).map(x=>x.value).join(','),'center');
   assert.deepEqual(after.sibling,before.sibling);assert.equal(after.otherPageSHA,before.otherPageSHA);assert.deepEqual(after.objects,before.objects);
   await until(()=>r.network.length>n,'scoped page write response not delivered');assert.deepEqual(r.network.slice(n),[{method:'PUT',path:'/api/v1/pages',status:200}]);
   await shot('03-radio-visible-center-and-persisted');
   const authored=await page.locator('input[data-v13-property="textAlign"][name="v20-textAlign"]').evaluateAll(a=>a.map(x=>({value:x.value,checked:x.checked})));
   assert.deepEqual(authored.filter(x=>x.checked).map(x=>x.value),['center']);
   const nativeEvents=(await events()).slice(e0),radioEvents=await page.evaluate(()=>window.__rr117Radio);
   r.radioChangeWitness=radioEvents;persist();
   const changes=radioEvents.filter(e=>e.type==='change'&&e.value==='center');
   assert.equal(changes.filter(e=>e.name.startsWith('pb-visible-')).length,1);
   assert.equal(changes.filter(e=>e.name==='v20-textAlign').length,1);
   assert.equal(changes.length,2);
   r.results.radio={status:'PASS',before,after,radioValues,ui,authored,nativeEvents,radioEvents,writes:r.network.slice(n)};persist();
  }
  if(attempt==='all'||attempt==='pointer'){
   await obj.scrollIntoViewIfNeeded();const box=await obj.boundingBox();assert(box);
   const before=state(),n=r.network.length,e0=(await events()).length;
   await page.mouse.move(box.x+24,box.y+20);await page.mouse.down();await page.mouse.move(box.x+68,box.y+51,{steps:9});await page.mouse.up();
   await until(()=>state().target.x!==before.target.x||state().target.y!==before.target.y,'native pointer move did not persist');
   const after=state();assert.equal(after.revision,before.revision+1);assert.deepEqual(after.sibling,before.sibling);assert.equal(after.otherPageSHA,before.otherPageSHA);assert.deepEqual(after.objects,before.objects);
   await until(()=>r.network.length>n,'scoped page write response not delivered');assert.deepEqual(r.network.slice(n),[{method:'PUT',path:'/api/v1/pages',status:200}]);await shot('04-native-pointer-object-move-persisted');
   r.results.pointerMove={status:'PASS',before,after,events:(await events()).slice(e0),writes:r.network.slice(n)};persist();
  }
  const prior=state();await page.reload({waitUntil:'domcontentloaded'});await dash.or(editor).first().waitFor();await toEditor();await obj.waitFor();
  assert.deepEqual(state(),prior);await shot('05-editor-reload-same-persisted-state');
 }
 if(attempt==='all'||attempt==='dnd'){
  await nav(/^ساختار کاتالوگ$/,/^سکشن‌ها$/);
  await content.getByRole('heading',{name:'سکشن‌های کاتالوگ NSP',exact:true}).waitFor();
  let rows=content.locator('.nsp-es-row[draggable=true]').filter({visible:true});
  if(!await rows.count())rows=content.locator('section[draggable=true]').filter({visible:true});
  const ids=await rows.evaluateAll(a=>a.map(n=>n.querySelector('small')?.textContent?.split(' · ')[0].trim()).filter(Boolean));
  assert.equal(ids.length,10,'ten draggable canonical catalog rows expected');
  const above=process.env.PB_DIRECTION==='above',srcId=above?'COMPANY_INTRO':'IDENTITY_PAGES',targetId=above?'IDENTITY_PAGES':'COMPANY_INTRO';
  const rowWith=id=>rows.filter({has:page.locator('small').filter({hasText:new RegExp('^'+id+'(?: ·|$)')})});
  const f=rowWith(srcId),t=rowWith(targetId);
  assert.equal(await f.count(),1);assert.equal(await t.count(),1);
  await t.scrollIntoViewIfNeeded();await f.scrollIntoViewIfNeeded();
  const grip=f.getByText('⠿',{exact:true}),from=await grip.boundingBox(),target=await t.boundingBox();assert(from&&target);
  assert(from.y>0&&target.y>0&&target.y+target.height<1000);
  if(process.env.PB_DUPLICATE==='yes'){
   r.duplicateControl=await t.evaluate((real,id)=>{
    const root=real.getRootNode(),unrelated=document.createElement('section');
    unrelated.dataset.pbEditorialRow=id;
    unrelated.style.cssText='position:fixed;left:0;top:810px;width:45px;height:50px;background:#e55;color:#111;pointer-events:none;z-index:99999';
    unrelated.textContent='Test duplicate';
    root.prepend(unrelated);
    const realRect=real.getBoundingClientRect(),otherRect=unrelated.getBoundingClientRect();
    const matches=[...root.querySelectorAll('[data-pb-editorial-row]')].filter(x=>x.dataset.pbEditorialRow===id);
    return {shadow:root instanceof ShadowRoot,firstIsUnrelated:matches[0]===unrelated,count:matches.length,realMid:realRect.top+realRect.height/2,otherMid:otherRect.top+otherRect.height/2,unrelatedPainted:!!unrelated.getClientRects().length};
   },targetId);
   assert(r.duplicateControl.shadow&&r.duplicateControl.firstIsUnrelated&&r.duplicateControl.unrelatedPainted&&r.duplicateControl.count===2);
  }
  await shot('06-native-drag-before');
  const before=state(),n=r.network.length,e0=(await events()).length;
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(from.x-8,from.y+from.height/2,{steps:8});
  const dx=target.x+Math.min(80,target.width/2),dy=above?target.y+7:target.y+target.height-7;
  const authored=await page.locator('[data-nsp-es-row="'+targetId+'"]').evaluateAll(els=>els.map(el=>{
   const b=el.getBoundingClientRect();return {id:el.dataset.nspEsRow,y:b.y,height:b.height,mid:b.top+b.height/2,clientRects:el.getClientRects().length};
  }));
  if(r.duplicateControl)assert(dy>r.duplicateControl.realMid&&dy<r.duplicateControl.otherMid);
  r.dropGeometry={intended:above?'before':'after',srcId,targetId,visible:{y:target.y,height:target.height,mid:target.y+target.height/2},authored,dy,dx,oldSourceOrder:ids};persist();
  await page.mouse.move(dx,dy,{steps:15});await page.mouse.move(dx-3,dy,{steps:3});await page.mouse.up();
  const want=ids.filter(x=>x!==srcId);want.splice(want.indexOf(targetId)+(above?0:1),0,srcId);
  await until(()=>JSON.stringify(state().order)===JSON.stringify(want),'native drag/drop catalog order not persisted');
  const after=state(),drags=(await events()).slice(e0).filter(e=>['dragstart','drop','dragend'].includes(e.type));
  for(const t of ['dragstart','drop'])assert.equal(drags.filter(x=>x.type===t).length,1);
  assert.equal(drags.find(x=>x.type==='dragstart').dragRow,srcId);assert.equal(drags.find(x=>x.type==='drop').dragRow,targetId);
  assert.equal(after.revision,before.revision+1);await until(()=>r.network.length>n,'workspace response not delivered');assert.deepEqual(r.network.slice(n),[{method:'PUT',path:'/api/v1/workspace',status:200}]);assert.equal(after.pageSHA,before.pageSHA);assert.equal(after.otherPageSHA,before.otherPageSHA);
  await shot('07-native-trusted-drop-reordered');
  await page.reload({waitUntil:'domcontentloaded'});const label=content.getByRole('heading',{name:'سکشن‌های کاتالوگ NSP',exact:true});
  await dash.or(label).first().waitFor();if(!await label.isVisible())await nav(/^ساختار کاتالوگ$/,/^سکشن‌ها$/);await label.waitFor();
  assert.deepEqual(state(),after);await shot('08-native-drag-order-after-reload');
  r.results.nativeDragDrop={status:'PASS',before,after,drags,writes:r.network.slice(n),order:want};persist();
  if(process.env.PB_VERSION==='436.0.0'){
   const sourceAgain=rowWith(srcId),targetAgain=rowWith(targetId);await targetAgain.scrollIntoViewIfNeeded();await sourceAgain.scrollIntoViewIfNeeded();
   const sourceGrip=await sourceAgain.getByText('⠿',{exact:true}).boundingBox(),db=await targetAgain.boundingBox();assert(sourceGrip&&db);
   const start=(await events()).length,writes=r.network.length,prev=state();
   await page.mouse.move(sourceGrip.x+sourceGrip.width/2,sourceGrip.y+sourceGrip.height/2);await page.mouse.down();
   await page.mouse.move(sourceGrip.x-8,sourceGrip.y+sourceGrip.height/2,{steps:8});
   const x=db.x+Math.min(80,db.width/2),y=db.y+db.height-7;
   await page.mouse.move(x,y,{steps:15});await page.mouse.move(x-3,y,{steps:3});await page.mouse.up();await sleep(650);
   const repeated=(await events()).slice(start).filter(e=>e.type==='dragstart'||e.type==='drop');
   assert.deepEqual(repeated.map(e=>[e.type,e.dragRow]),[['dragstart',srcId],['drop',targetId]]);
   assert.deepEqual(state(),prev);assert.equal(r.network.length,writes);
   r.results.repeatedNoOp={status:'PASS',verifiedTrustedDragAndDrop:repeated,sqlUnchanged:true,noWrites:true};await shot('09-native-repeat-drop-no-mutation');
   await targetAgain.scrollIntoViewIfNeeded();await sourceAgain.scrollIntoViewIfNeeded();
   const g=await sourceAgain.getByText('⠿',{exact:true}).boundingBox(),u=await targetAgain.boundingBox();assert(g&&u);
   const upperX=u.x+Math.min(80,u.width/2),upperY=u.y+7;
   assert(upperY<u.y+u.height/2);
   const eventStart=(await events()).length,receiptStart=r.network.length,beforeAbove=state();
   await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();
   await page.mouse.move(g.x-8,g.y+g.height/2,{steps:8});
   await page.mouse.move(upperX,upperY,{steps:15});await page.mouse.move(upperX-3,upperY,{steps:3});await page.mouse.up();
   await until(()=>JSON.stringify(state().order)===JSON.stringify(ids),'trusted upper-half drop failed to put source before target');
   await until(()=>r.network.length>receiptStart,'upper-half native drop HTTP receipt absent');
   const afterAbove=state(),upper=(await events()).slice(eventStart).filter(e=>e.type==='dragstart'||e.type==='drop');
   assert.deepEqual(upper.map(e=>[e.type,e.dragRow]),[['dragstart',srcId],['drop',targetId]]);
   assert.equal(afterAbove.revision,beforeAbove.revision+1);
   assert.deepEqual(r.network.slice(receiptStart),[{method:'PUT',path:'/api/v1/workspace',status:200}]);
   assert.equal(afterAbove.pageSHA,beforeAbove.pageSHA);assert.equal(afterAbove.otherPageSHA,beforeAbove.otherPageSHA);
   await shot('10-native-upper-drop-reordered');
   await page.reload({waitUntil:'domcontentloaded'});await dash.or(label).first().waitFor();
   if(!await label.isVisible())await nav(/^ساختار کاتالوگ$/,/^سکشن‌ها$/);
   await label.waitFor();assert.deepEqual(state(),afterAbove);await shot('11-native-upper-drop-order-after-reload');
   r.results.nativeUpperDrop={status:'PASS',before:beforeAbove,after:afterAbove,events:upper,geometry:{upperY,visibleMid:u.y+u.height/2},writes:r.network.slice(receiptStart),reloadVerified:true};persist();

  }
 }
 assert.deepEqual(r.pageErrors,[]);assert.equal(state().integrity,'ok');assert.deepEqual(state().foreign,[]);r.status='OBSERVED';
})().catch(async e=>{r.error=String(e.stack||e);console.error(r.error);process.exitCode=1;if(page)try{r.finalEvents=await page.evaluate(()=>window.__rr117??[]);await shot('unexpected-state');}catch{}}).finally(async()=>{
 r.finalSqlite=state();r.utc=new Date().toISOString();persist();if(browser)await browser.close().catch(()=>{});
 if(app&&app.exitCode===null&&app.signalCode===null){const done=once(app,'exit');app.kill();await Promise.race([done,sleep(1700)]);}
 console.log(JSON.stringify({status:r.status,error:r.error,observed:Object.keys(r.results),screenshots:r.screenshots.length}));
});
