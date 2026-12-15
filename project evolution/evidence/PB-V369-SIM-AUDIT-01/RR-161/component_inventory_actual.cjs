'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-161',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr161-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const [newPage]=await Promise.all([page.waitForResponse(x=>x.request().method()==='PUT'&&new URL(x.url()).pathname==='/api/v1/workspace'),addPage.click()]);
  assert.equal(newPage.status(),200);
  const canvas=editor.locator('.v287-page-slot[data-v287-active="true"] [data-v13-page-id]').first();await canvas.waitFor();
  const pid=await canvas.getAttribute('data-v13-page-id');assert(pid&&!original.pages.some(x=>x.id===pid));
  const fixture=await json('/api/v1/workspace'),model=JSON.parse(fixture.payload),fixturePf=model.portfolios.find(q=>q.id===pfId);
  const defs=['published','draft'].map(status=>({id:'rr161-nsp-'+status,name:'RR161 '+status+' hotel definition',nspBase:'hotelText',nspVersion:1,nspStatus:status,width:350,height:118,objects:[{id:'rr161-slot-'+status,name:'Hotel Names',nspField:'hotelText',type:'text',text:'RR161 fixed layout slot',x:8,y:8,w:334,h:102,fontSize:20,visible:true,locked:false,color:'#152638',background:'transparent'}]}));
  model.customComponents=[...(model.customComponents||[]),...defs,{id:'rr161-common-component',name:'RR161 common definition',width:140,height:72,geRevision:1,objects:[{id:'rr161-common-child',name:'RR161 child',type:'text',text:'RR161 nested visible text',x:5,y:5,w:130,h:58,fontSize:17,visible:true,locked:false,color:'#152638',background:'transparent'}]}];
  fixturePf.nspHotels=[...(fixturePf.nspHotels||[]),{id:'rr161-hotel',hotelName:'هتل ساختگی نمونه ۱۶۱',projectName:'RR161 synthetic NSPOffice hotel',city:'مشهد',stars:'5',year:'2026',images:{},systems:[]}];
  const seeded=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:fixture.revision,payload:JSON.stringify(model)})});assert.equal(seeded.status,200,await seeded.text());
  await page.reload({waitUntil:'domcontentloaded'});await canvas.waitFor();
  const shellImage=async name=>{await page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});};
  const liveObject=id=>canvas.locator('[data-v13-surface] [data-v13-object-id="'+id+'"]:visible').first();
  const trace=async(o,trySelect)=>{
   const target=liveObject(o.id);await target.waitFor();
   const sample=()=>target.evaluate(n=>{const b=n.getBoundingClientRect();const p=n.getRootNode().elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {id:n.dataset.v13ObjectId,cls:n.className,visible:b.width>0&&b.height>0,x:b.x+b.width/2,y:b.y+b.height/2,centerHit:p?.closest('[data-v13-object-id]')?.dataset.v13ObjectId||null,selected:n.classList.contains('v13-is-selected'),color:getComputedStyle(n).backgroundColor,round:getComputedStyle(n).borderRadius,svg:n.querySelector('svg')?.getAttribute('aria-label')||null,hasSvg:!!n.querySelector('svg'),pendingMap:!!n.querySelector('[data-nsp-map-pending]'),mapRegions:n.querySelectorAll('[data-province-id]').length,mapNotice:n.querySelector('[data-nsp-map-pending],[data-nsp-map-error]')?.textContent||null,image:!!n.querySelector('img,svg image'),hasText:!!n.querySelector('.v13-object-text'),hotel:!!n.querySelector('.nsp-component-content'),website:!!n.querySelector('[data-nsp-website]'),line:!!n.querySelector('.v20-line-stroke'),region:!!n.querySelector('.v89-block-title'),nested:!!n.querySelector('[aria-label="RR161 common definition"]'),text:n.textContent?.trim().slice(0,280)||'',issue:n.querySelector('[data-nsp-layout-issue]')?.getAttribute('data-nsp-layout-issue')||null};});
   await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
   let row=await sample();
   if(trySelect&&!row.selected&&row.centerHit===o.id){await page.mouse.click(row.x,row.y);await wait(200);await target.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));row=await sample();}
   return row;
  };
  const supportedSource=Object.freeze({'nsp-hotel-text':'hotelText','nsp-hotel-view':'hotelView','nsp-hotel-grid':'hotelGrid','rr161-nsp-published':'hotelText'});
  r.sourceInventory={publishedNsp:supportedSource,hiddenDraft:'rr161-nsp-draft',nspBaseFamilies:['hotelText','hotelView','hotelGrid'],specialVisual:['ourWebsite','iranResume','worldResume'],nonVisual:['hotels','logo','systems'],legacySpecial:['circle','pageNumber','custom']};
  const dataState=async()=>{const ws=await json('/api/v1/workspace');const m=JSON.parse(ws.payload);const pf=m.portfolios.find(x=>x.id===pfId),p=pf.pages.find(x=>x.id===pid);return {rev:ws.revision,objects:p.visualObjects||[],page:p,controls:pf.nspDataControls||[],number:pf.pageNumberDefinition||null};};
  assert.deepEqual((await dataState()).objects,[]);
  const toggle=page.locator('.pb-content').getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first();
  async function scrollActive(){await canvas.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));}
  await scrollActive();await toggle.click();
  const content=page.locator('.pb-content');
  const inventory=()=>content.evaluate(root=>{
   const out=[];
   for(const el of root.querySelectorAll('[data-pb-visible-control]')){
    const source=el.__portfolioOriginal;if(!source||!source.closest('[data-v220-toolbox-slot]'))continue;
    const ds=source.dataset, group=source.closest('[data-nsp-general],[data-nsp-tools],[data-nsp-data-tools]');
    const code=ds.nspInsert?'nsp:'+ds.nspInsert:ds.nspAddControl?'data:'+ds.nspAddControl:ds.v137Action==='insert-component'?'custom:'+ds.v137Id:ds.v13Type?ds.v13Action+':'+ds.v13Type:source.hasAttribute('data-nsp-component-editor')?'route:component-editor':null;
    if(code)out.push({code,disabled:!!el.disabled,visible:el.getClientRects().length>0,group:group?.hasAttribute('data-nsp-general')?'General':group?.hasAttribute('data-nsp-tools')?'NSP':group?.hasAttribute('data-nsp-data-tools')?'Data Context':null,label:el.getAttribute('aria-label')||el.title||el.textContent?.trim(),schemaSource:source.dataset.v13Type||null});
   }
   return out;
  });
  for(let i=0;i<40&&!(await inventory()).some(x=>x.visible);i++)await wait(100);
  r.inventory=await inventory();assert(r.inventory.some(x=>x.visible&&x.code==='add:text'),JSON.stringify(r.inventory));
  assert.deepEqual(r.inventory.filter(x=>x.visible&&x.code.startsWith('nsp:')).map(x=>x.code.slice(4)).sort(),Object.keys(supportedSource).sort());assert(!r.inventory.some(x=>x.code==='nsp:rr161-nsp-draft'&&x.visible));
  r.duplicateVisiblePairs=await content.evaluate(root=>[...root.querySelectorAll('[data-pb-visible-control]')].filter(el=>{
   const o=el.__portfolioOriginal;return o?.closest('[data-v220-toolbox-slot]')&&el.getClientRects().length>0&&o.getClientRects().length>0;
  }).map(el=>{const o=el.__portfolioOriginal;return {title:el.getAttribute('aria-label')||el.textContent,originalDisplay:getComputedStyle(o).display,mirrorDisplay:getComputedStyle(el).display};}));

  await page.screenshot({path:path.join(out,'fresh-page-toolbox-inventory.png'),animations:'disabled'});
  const order=x=>x.code==='add:block'?80:x.code.startsWith('data:')?90:x.code.startsWith('route:')?120:x.code.startsWith('nsp:')?50:0;
  for(const item of r.inventory.filter(x=>!x.disabled&&x.visible&&!x.code.startsWith('route:')).sort((a,b)=>order(a)-order(b))){
   await scrollActive();
   if(!(await inventory()).some(x=>x.visible))await toggle.click();
   const b=await content.evaluateHandle((root,code)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{
    const s=el.__portfolioOriginal;if(!s||!el.getClientRects().length||el.disabled||!s.closest('[data-v220-toolbox-slot]'))return false;
    const d=s.dataset;return (d.nspInsert?'nsp:'+d.nspInsert:d.nspAddControl?'data:'+d.nspAddControl:d.v137Action==='insert-component'?'custom:'+d.v137Id:d.v13Type?d.v13Action+':'+d.v13Type:s.hasAttribute('data-nsp-component-editor')?'route:component-editor':'')===code;
   }),item.code);
   const el=b.asElement();const start=await dataState(),startNetwork=network.length;
   try{
    if(!el)throw Error('Visible control no longer found');await el.click({timeout:10000,noWaitAfter:true});
    if(item.code==='route:component-editor'){
     const heading=page.getByRole('heading',{name:/Component Editor|ویرایشگر کامپوننت/}).first();
     await heading.waitFor({timeout:6000});
     const after=await dataState();assert.equal(after.rev,start.rev);
     r.cases.push({...item,status:'ROUTE_ONLY',screen:await heading.textContent()});
     await page.screenshot({path:path.join(out,'component-editor-route-result.png'),animations:'disabled'});continue;
    }
    let after=await dataState(),dialogs=[];
    for(let i=0;i<20;i++){
     after=await dataState();dialogs=await page.getByRole('dialog').filter({visible:true}).allTextContents();
     if(after.rev!==start.rev||dialogs.length)break;await wait(100);
    }
    const known=new Set(start.objects.map(o=>o.id)),created=after.objects.filter(o=>!known.has(o.id)),changedFields=Object.keys(after.page).filter(k=>JSON.stringify(after.page[k])!==JSON.stringify(start.page[k]));
    const previousControls=new Set(start.controls.map(c=>c.id));
    const freshControls=after.controls.filter(c=>!previousControls.has(c.id));
    const receipt={...item,status:created.length?'PASS':freshControls.length||changedFields.length?'CONTROL_WRITTEN':dialogs.length?'INTERACTION_REQUIRED':'NO_WRITE',controls:freshControls.map(c=>({id:c.id,type:c.type||c.kind,keys:Object.keys(c).sort()})),
      revision:[start.rev,after.rev],created:created.map(o=>({id:o.id,type:o.type,nspBinding:o.nspBinding||null,once:!!o.once,keys:Object.keys(o).sort()})),changedFields,dialogs:dialogs.map(s=>s.slice(0,350)),network:network.slice(startNetwork),alerts:await page.locator('.ant-message-notice-content').allTextContents()};
    if(created.length){
      assert.equal(created.length,1);const o=created[0];assert.equal(typeof o.id,'string');
      if(item.schemaSource)assert.equal(o.type,item.schemaSource);
      if(item.code.startsWith('add-once:'))assert.equal(o.once,true);
      if(item.code.startsWith('nsp:')){assert.equal(o.type,'nspComponent');assert.equal(o.nspDefinitionId,item.code.slice(4));assert.equal(o.nspBase,supportedSource[o.nspDefinitionId]);assert.equal(o.nspVersion,1);}
      if(item.code.startsWith('custom:')){assert.equal(o.type,'custom');assert.equal(o.componentId,item.code.slice(7));}
      receipt.exactRender=await trace(o,true);
      assert.equal(receipt.exactRender.id,o.id);assert(receipt.exactRender.visible&&receipt.exactRender.cls.includes('v13-object')&&receipt.exactRender.cls.includes('v13-editable'));
      if(o.type==='nspComponent')assert(receipt.exactRender.hotel);
      if(o.type==='ourWebsite')assert(receipt.exactRender.website);
      if(o.type==='line')assert(receipt.exactRender.line);if(o.type==='text')assert(receipt.exactRender.hasText);
      if(o.type==='block')assert(receipt.exactRender.region);
      if(['iranResume','worldResume'].includes(o.type)&&!receipt.exactRender.mapRegions){receipt.status='MAP_ASSET_PENDING';}
    }
    if(item.code.startsWith('data:'))assert.equal(freshControls.length,1);
    r.cases.push(receipt);
    await page.screenshot({path:path.join(out,item.code.replace(/[^A-Za-z0-9_-]/g,'-')+'-result.png'),animations:'disabled'});
    if(dialogs.length){
     const dlg=page.getByRole('dialog').filter({visible:true}).last(),dismiss=dlg.getByRole('button',{name:/انصراف|بستن|Cancel|Close/}).first();
     if(await dismiss.count())await dismiss.click();else await page.keyboard.press('Escape');
     await dlg.waitFor({state:'hidden',timeout:2200}).catch(()=>{});
    }
   }catch(e){r.cases.push({...item,status:'UNQUALIFIED',error:String(e)});await page.screenshot({path:path.join(out,item.code.replace(/[^A-Za-z0-9_-]/g,'-')+'-failure.png'),animations:'disabled'}).catch(()=>{});}
   await b.dispose();
  }
  const inserted=await dataState();
  const withHotels=await json('/api/v1/workspace'),revised=JSON.parse(withHotels.payload),rp=revised.portfolios.find(q=>q.id===pfId),pg=rp.pages.find(q=>q.id===pid);
  const base=new Set(Object.keys(supportedSource));for(const o of pg.visualObjects)if(o.type==='nspComponent'&&base.has(o.nspDefinitionId)){
    o.hotelIds=['rr161-hotel'];
    if(o.nspBase==='hotelGrid')Object.assign(o.nspOptions,{cols:1,cardW:244,cardH:120,showImage:false});
  }
  const demoPng='data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-red.png')).toString('base64');
  for(const o of pg.visualObjects)if(o.type==='image')o.src=demoPng;
  const rawOrbit={id:'rr161-legacy-circle',type:'circle',name:'Legacy analytic ellipse witness',x:75,y:700,w:94,h:50,visible:true,locked:false,color:'#152638',background:'#3e896b',fontSize:20};
  const rawLinked={id:'rr161-common-instance',type:'custom',componentId:'rr161-common-component',name:'RR161 common linked',x:225,y:700,w:140,h:72,visible:true,locked:false,color:'#152638',background:'transparent',fontSize:20};
  pg.visualObjects.push(rawOrbit,rawLinked);
  pg.pageStyleOverrides={...(pg.pageStyleOverrides||{}),paperSize:'A3',orientation:'landscape'};
  for(const [i,o] of pg.visualObjects.entries())Object.assign(o,{x:26+288*(i%4),y:34+154*Math.floor(i/4),w:o.type==='circle'?94:o.type==='custom'?140:252,h:o.type==='line'?4:o.type==='circle'?50:o.type==='custom'?72:133});
  revised.pages=revised.pages.map(q=>q.id===pid?pg:q);
  const update=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:withHotels.revision,payload:JSON.stringify(revised)})});assert.equal(update.status,200,await update.text());
  await page.reload({waitUntil:'domcontentloaded'});await canvas.waitFor();
  const refreshed=await dataState();r.regenerated={positive:[],mapPending:[]};
  for(const q of refreshed.objects){
   const t=await trace(q,true);assert(t.selected,'actual visible object selection '+q.type+' '+q.id+' '+JSON.stringify(t));
   if(q.type==='nspComponent'){assert.deepEqual(q.hotelIds,['rr161-hotel']);assert(t.hotel);assert(t.text.includes('هتل ساختگی نمونه ۱۶۱'),JSON.stringify(t));}
   if(q.type==='circle')assert.equal(t.round,'50%');
   if(q.type==='image'){
     const img=liveObject(q.id).locator('img,svg image').first();await img.waitFor();
     const decoded=await img.evaluate(async e=>{const n=new Image();n.src=e.getAttribute('src')||e.getAttribute('href');await n.decode();return [n.naturalWidth,n.naturalHeight];});
     assert.deepEqual(decoded,[64,32]);t.imageDimensions=decoded;
   }
   if(q.type==='custom')assert(t.nested&&t.text.includes('RR161 nested visible text')&&!t.issue);
   if(['iranResume','worldResume'].includes(q.type)&&!t.mapRegions)r.regenerated.mapPending.push(q.type);
   r.regenerated.positive.push({id:q.id,type:q.type,base:q.nspBase||null,definition:q.nspDefinitionId||null,render:t});
   await shellImage('reopened-'+(q.nspDefinitionId||(q.once?q.type+'-once':q.type)));
  }
  const rbtn=await content.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>el.__portfolioOriginal?.hasAttribute('data-nsp-component-editor')&&el.getClientRects().length));
  r.editorRoute={'controlVisible':false};
  if(!rbtn.asElement()){await toggle.click();await wait(200);}
  const component=await content.evaluateHandle(root=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>el.__portfolioOriginal?.hasAttribute('data-nsp-component-editor')&&el.getClientRects().length));
  const btn=component.asElement();
  if(btn){
    r.editorRoute.controlVisible=true;await btn.click();
    const heading=page.getByRole('heading',{name:/Component Editor|ویرایشگر کامپوننت/}).first();
    r.editorRoute.opened=await heading.waitFor({timeout:6500}).then(()=>true,()=>false);
    if(!r.editorRoute.opened){
      const save=page.getByRole('dialog',{name:'ذخیره تغییرات صفحه',exact:true}).filter({visible:true}).first();
      if(await save.isVisible()){await shellImage('component-editor-save-prompt');await save.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).click();await heading.waitFor();r.editorRoute.opened=true;}
    }
    await shellImage('component-editor-visible-result');
    if(r.editorRoute.opened)r.editorRoute.heading=await heading.textContent();
  }
  r.final=await dataState();const expectedObjects=r.final.objects;
  r.renderErrors=errors;r.mapNetwork=network.filter(x=>/editor-static-[a-f0-9]{64}\.json$/.test(x[1]));
  r.mapBytes=[];
  for(const uri of [...new Set(r.mapNetwork.filter(x=>x[2]===200).map(x=>x[1]))]){
    const http=await fetch(url+uri),bytes=Buffer.from(await http.arrayBuffer()),sha=require('node:crypto').createHash('sha256').update(bytes).digest('hex');
    const jsonMap=JSON.parse(bytes.toString('utf8'));assert(uri.endsWith(sha+'.json'));assert.equal(http.status,200);
    r.mapBytes.push({uri,sha,bytes:bytes.length,regions:jsonMap.provinces?.length||0,paths:jsonMap.provinces?.reduce((acc,p)=>acc+(p.paths?.length||0),0)||0});
  }
  await ctx.close();page=null;await stop();
  const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);
  const q=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(q);
  const aggregate=JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  const sq=q.PagePayload?JSON.parse(q.PagePayload):aggregate.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);
  assert.deepEqual(sq.visualObjects,expectedObjects);db2.close();r.sqliteExact=true;
 }r.status=r.cases.every(e=>['PASS','CONTROL_WRITTEN'].includes(e.status))&&!r.regenerated.mapPending.length&&r.editorRoute.opened?'PASS':'PARTIAL';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'component-inventory-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,inventory:r.inventory,count:r.cases.length,error:r.error}));}})();
