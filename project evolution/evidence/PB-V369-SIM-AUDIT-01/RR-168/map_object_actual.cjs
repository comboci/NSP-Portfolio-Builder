'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-168',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr168-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const state=async()=>{const w=await json('/api/v1/workspace'),m=JSON.parse(w.payload),p=m.portfolios.find(x=>x.id===pfId);return {w,m,p,doc:p.pages.find(x=>x.id===pid)};};
  const until=async(fn,label)=>{for(let i=0;i<90;i++){const z=await fn();if(z)return z;await wait(100);}throw Error(label);};
  const toggle=editor.getByText('جعبه‌ابزار',{exact:true}).filter({visible:true}).first(), maps={};
  for(const [type,title] of [['iranResume','Iran Resume'],['worldResume','World Resume']]){
    const getButton=async()=> (await page.locator('.pb-content').evaluateHandle((root,code)=>[...root.querySelectorAll('[data-pb-visible-control]')].find(el=>{const d=el.__portfolioOriginal?.dataset;return d?.v13Action==='add'&&d.v13Type===code&&el.getClientRects().length&&!el.disabled;}),type)).asElement();
    await doc.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
    let b=await getButton();if(!b){await toggle.click();b=await until(getButton,'visible mapped toolbox button '+type);}
    await b.click({noWaitAfter:true});
    maps[type]=await until(async()=> (await state()).doc.visualObjects.find(o=>o.type===type),'persisted '+type);
    assert.equal(await doc.locator('[data-v13-object-id="'+maps[type].id+'"].v13-is-selected').count(),1);
    const node=doc.locator('[data-v13-object-id="'+maps[type].id+'"]:visible').first();
    await node.evaluate(x=>x.scrollIntoView({block:'center',inline:'center'}));await node.locator('svg[role="img"]').waitFor({timeout:24000});await shot('01-real-insert-'+type);
  }
  const begin=await state(),cid='rr168-context',cname='RR168 جغرافیای آزمایشی',profile='rr168-static';
  const record=(n,hotel,x)=>({recordId:'rr168-'+n,hotelId:hotel,projectId:'rr168-project-'+n,hotelNameEn:'Synthetic '+hotel,...x});
  const tehran={countryCode:'IR',provinceId:'IR-TEHRAN',cityGeonamesId:'112931',cityFa:'تهران',cityEn:'Tehran',latitude:35.6892,longitude:51.389};
  const recs=[record(1,'tehran-hotel',tehran),record(2,'tehran-hotel',tehran),record(3,'mashhad-hotel',{countryCode:'IR',provinceId:'IR-30',cityGeonamesId:'124665',cityFa:'مشهد',cityEn:'Mashhad',latitude:36.2972,longitude:59.6067}),record(4,'berlin-hotel',{countryCode:'DE',cityFa:'برلین',cityEn:'Berlin',latitude:52.52,longitude:13.405}),record(5,'unlocated-de',{countryCode:'DE',cityFa:'شهر بی‌مختصات',cityEn:'Missing city'}),record(6,'unlocated-any',{})];
  begin.p.nspDataControls=[...(begin.p.nspDataControls||[]),{id:cid,type:'hotelContext',name:cname,entries:[],sourceKind:'legacy',sourceProfileId:profile,dataMode:'static',snapshot:{schemaVersion:1,source:{provider:'NSPOffice',kind:'legacy',profileId:profile},loadedAt:'2026-12-15T00:00:00.000Z',records:recs}}];
  begin.doc.pageStyleOverrides={...(begin.doc.pageStyleOverrides||{}),paperSize:'A3',orientation:'landscape'};
  for(const o of begin.doc.visualObjects){Object.assign(o,{x:o.type==='iranResume'?40:635,y:120,w:510,h:440});}
  begin.m.pages=begin.p.pages;
  const seeded=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:begin.w.revision,payload:JSON.stringify(begin.m)})});
  assert.equal(seeded.status,200,await seeded.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const obj=t=>doc.locator('[data-v13-object-id="'+maps[t].id+'"]:visible').first();
  const svg=t=>obj(t).locator('svg[role="img"]').first();
  const get=async t=>(await state()).doc.visualObjects.find(o=>o.id===maps[t].id);
  async function select(t){
    const n=obj(t);await n.waitFor();await n.evaluate(x=>x.scrollIntoView({block:'center',inline:'nearest'}));
    if(!await n.evaluate(x=>x.classList.contains('v13-is-selected'))){
      const p=await n.evaluate(x=>{const b=x.getBoundingClientRect(),q={x:b.x+b.width/2,y:b.y+b.height/2};return {...q,id:x.getRootNode().elementFromPoint(q.x,q.y)?.closest('[data-v13-object-id]')?.dataset.v13ObjectId};});
      assert.equal(p.id,maps[t].id);await page.mouse.click(p.x,p.y);
    }
    const sub=editor.getByText('اختصاصی',{exact:true}).filter({visible:true}).first();
    if(!await sub.isVisible())await editor.getByText('ویژگی‌ها',{exact:true}).filter({visible:true}).first().click();
    const pin=page.getByRole('button',{name:/سنجاق‌کردن و بازماندن پنل.*ویژگی/}).filter({visible:true}).first();if(await pin.count())await pin.click();
    if(!await editor.locator('[data-nsp-map-section] summary').first().isVisible())await sub.click();
    await editor.locator('[data-nsp-map-section] summary').first().waitFor();
  }
  async function field(t,k,v,label){
    const a='[data-v13-property="map.'+k+'"]', original=editor.locator(a).first();
    const summary=editor.locator('details').filter({has:original}).locator(':scope > summary').last();
    if(!await original.isVisible()&&!await editor.locator(a+' + .pb-ant-island').first().isVisible())await summary.click();
    if(typeof v==='boolean'){
      if(await original.isChecked()!==v){
        const mirror=editor.locator(a+' + .pb-ant-island .ant-checkbox-wrapper').first();const l=await mirror.isVisible()?mirror:original;
        const read=()=>l.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {outer:n.outerHTML.slice(0,600),x,y,hit:n.getRootNode().elementFromPoint(x,y)?.outerHTML.slice(0,300)};});
        await l.scrollIntoViewIfNeeded();
        await original.evaluate(n=>{window.__rr168Events=[];for(const type of ['click','input','change'])n.getRootNode().addEventListener(type,e=>{const t=e.target;if(t.dataset?.v13Property?.startsWith('map.')||t.closest?.('.ant-checkbox-wrapper'))window.__rr168Events.push([type,t.dataset?.v13Property,t.checked,t.getAttribute('class')]);},true);});
        (r.controls??=[]).push({t,k,pre:await read(),original:await original.evaluate(n=>n.outerHTML)});
        await l.click();await wait(400);
        r.controls.at(-1).post=await read();r.controls.at(-1).events=await page.evaluate(()=>window.__rr168Events);r.controls.at(-1).stored=(await get(t)).mapOptions[k];
      }
    }else if(await original.inputValue()!==v){
      const ant=editor.locator(a+' + .pb-ant-island').getByRole('combobox').first();
      if(await ant.isVisible()){
        await ant.press('ArrowDown');const option=page.locator('.ant-select-dropdown:visible .ant-select-item-option[title='+JSON.stringify(label||v)+']').last();await option.waitFor();
        const b=await option.boundingBox();assert(b);await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
      } else await original.selectOption(v);
    }
    await until(async()=> (await get(t)).mapOptions?.[k]===v,'persisted setting '+t+'.'+k+'='+v);
  }
  async function sig(s){
    await s.waitFor({state:'attached',timeout:24000});
    return s.evaluate(n=>({view:n.getAttribute('viewBox'),regions:n.querySelectorAll('[data-province-id]').length,paths:n.querySelectorAll('[data-province-id] path').length,ids:[...n.querySelectorAll('[data-province-id]')].map(x=>x.dataset.provinceId),markers:[...n.querySelectorAll(':scope > g[opacity]')].map(x=>({coordinate:x.getAttribute('transform'),label:x.querySelector('title')?.textContent||null,count:Number(x.querySelector('text')?.textContent),color:x.querySelector('circle,path')?.getAttribute('fill')}))}));
  }
  async function check(t,expected,skipped,photo){
    await until(async()=>((await sig(svg(t))).markers.length===expected.length)&&await obj(t).locator('.no-print').first().innerText().then(x=>x.includes('Unmapped: '+skipped)),'actual map label/marker hydration '+t);
    const s=await sig(svg(t));assert.equal(s.regions,t==='iranResume'?31:177);assert.equal(s.paths,t==='iranResume'?73:288);assert.equal(new Set(s.ids).size,s.regions);
    assert.deepEqual(s.markers.map(x=>x.count).sort(),expected.map(x=>x[1]).sort());
    for(const [name,count] of expected)assert(s.markers.some(x=>x.label?.includes(name)&&x.count===count),JSON.stringify(s.markers));
    assert(s.markers.every(x=>x.color==='#f7931e'&&/^translate\([\d.]+ [\d.]+\)$/.test(x.coordinate)));
    r.cases.push({photo,skipped,...s});await obj(t).evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot(photo);return s;
  }
  for(const t of Object.keys(maps)){
    await select(t);await field(t,'groupBy','city');await field(t,'countMode','hotels');await field(t,'labelLanguage','en','English');await field(t,'hotelContext',cid,cname);await field(t,'clusterMarkers',false);
    await check(t,t==='iranResume'?[['Tehran',1],['Mashhad',1]]:[['Tehran',1],['Mashhad',1],['Berlin',1]],t==='iranResume'?3:2,'02-bound-hotels-'+t);
  }
  await select('worldResume');await field('worldResume','clusterMarkers',true);
  const clustered=await sig(svg('worldResume'));
  assert.equal(clustered.markers.length,2);assert(clustered.markers.some(x=>x.count===2&&x.label.includes('Tehran')&&x.label.includes('Mashhad')));r.clusterRoundTrip=clustered.markers;
  await obj('worldResume').evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));await shot('03-world-clustering-enabled');
  await field('worldResume','clusterMarkers',false);await field('worldResume','groupBy','country');
  await check('worldResume',[['Iran',2],['Germany',2]],1,'03-world-country-centroids');
  await field('worldResume','groupBy','city');
  await select('iranResume');await field('iranResume','countMode','projects');
  const expectedIran=await check('iranResume',[['Tehran',2],['Mashhad',1]],3,'04-iran-project-dedup');
  const expectedWorld=await check('worldResume',[['Tehran',1],['Mashhad',1],['Berlin',1]],2,'05-world-supplied-coordinate');
  const berlin=expectedWorld.markers.find(m=>m.label.includes('Berlin')).coordinate.match(/[\d.]+/g).map(Number), bm=await get('worldResume');
  const pad=bm.mapOptions.mapPadding??16, legend=bm.mapOptions.showLegend===false?0:(bm.mapOptions.legendFontSize??12)*1.5+10;
  const inner=bm.h-pad*2-legend,scale=Math.min((bm.w-pad*2)/1000,inner/500);
  const xy=[(bm.w-1000*scale)/2+(13.405+180)*1000/360*scale,pad+(inner-500*scale)/2+(90-52.52)*500/180*scale];
  r.berlin={supplied:[52.52,13.405],projected:xy,actual:berlin};assert(berlin.every((x,i)=>Math.abs(x-xy[i])<.1),JSON.stringify(r.berlin));
  const hash=require('node:crypto');r.boundAssets=[];
  for(const [expect,bytes] of [['228b628904c1fa726ce2dc8c90de6522a44ba8aa2f2c1e307f2e1e6fb98994ef',9615839],['44143a18e245f68903230236013ddbc11dc06c97e48f92891fd7060d251fe8c1',163691]]){
    const p='/editor-static-'+expect+'.json',reply=await fetch(url+p);assert.equal(reply.status,200);
    const b=Buffer.from(await reply.arrayBuffer()),sha=hash.createHash('sha256').update(b).digest('hex');assert.equal(sha,expect);assert.equal(b.length,bytes);assert(network.some(x=>x[1]===p&&x[2]===200),JSON.stringify(network.filter(x=>x[1].includes('editor-static'))));r.boundAssets.push({p,sha,bytes});
  }
  const expectedMaps={iranResume:expectedIran,worldResume:expectedWorld};
  const bare=s=>({...s,markers:s.markers.map(m=>({...m,label:null}))});
  await page.evaluate(()=>{window.__rr168Prints=0;window.print=()=>window.__rr168Prints++;});
  const preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).first();
  if(!await preview.isVisible())await page.locator('.pb-content summary[aria-label="منوی اصلی"]').first().click();
  await preview.click();const dialog=page.getByRole('dialog').filter({visible:true}).last();await dialog.waitFor();
  const routed=t=>dialog.locator('[data-v13-object-id="'+maps[t].id+'"] svg[role="img"]').first();
  await routed('iranResume').scrollIntoViewIfNeeded();
  r.preview={};for(const t of Object.keys(maps)){r.preview[t]=await sig(routed(t));assert.deepEqual(bare(r.preview[t]),bare(expectedMaps[t]));}
  await shot('06-real-pdf-preview-map-page');
  await dialog.getByRole('button',{name:/چاپ.*PDF/}).first().click();
  for(let i=0;i<75&&(await page.evaluate(()=>window.__rr168Prints))===0;i++){const ask=page.getByRole('dialog',{name:'تأیید عملیات',exact:true}).filter({visible:true});if(await ask.isVisible())await ask.getByRole('button',{name:'تأیید',exact:true}).click();await wait(100);}
  assert.equal(await page.evaluate(()=>window.__rr168Prints),1);
  const snapshot=page.locator('body.v37-print-active>#v37-print-snapshot.pb-standalone-print');await snapshot.waitFor({state:'attached'});
  r.print={};for(const t of Object.keys(maps)){const o=snapshot.locator('[data-v13-object-id="'+maps[t].id+'"]').first();r.print[t]=await sig(o.locator('svg[role="img"]').first());assert.deepEqual(r.print[t],bare(expectedMaps[t]));assert(!await o.getByText(/Unmapped:/).count());}
  await page.pdf({path:path.join(out,'actual-map-print.pdf'),preferCSSPageSize:true,printBackground:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  for(const t of Object.keys(maps))assert.deepEqual(await sig(svg(t)),expectedMaps[t]);
  await shot('07-reload-exact-bound-maps');
  const persisted=await state(), db2=new DatabaseSync(file,{readOnly:true});
  const row=db2.prepare('SELECT PagePayload FROM PB_Page WHERE ProjectId=? AND PortfolioId=? AND Id=?').get(id,pfId,pid);assert(row);
  const pg=row.PagePayload?JSON.parse(row.PagePayload):JSON.parse(db2.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload).portfolios.find(p=>p.id===pfId).pages.find(x=>x.id===pid);
  for(const t of Object.keys(maps)){const actual=pg.visualObjects.find(o=>o.id===maps[t].id);assert.deepEqual(actual.mapOptions,persisted.doc.visualObjects.find(o=>o.id===maps[t].id).mapOptions);}
  assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);db2.close();
  assert.deepEqual(errors,[]);r.sqlite={mode:row.PagePayload?'page-row':'scoped-workspace',integrity:'ok',foreignKeyViolations:0};
  r.active={id,pfId,pid,data,maps:Object.fromEntries(Object.entries(maps).map(([t,o])=>[t,o.id]))};r.status='PASS';
 }
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
 finally{if(browser)await browser.close();await stop();r.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,cases:r.cases.length}));}
})();
