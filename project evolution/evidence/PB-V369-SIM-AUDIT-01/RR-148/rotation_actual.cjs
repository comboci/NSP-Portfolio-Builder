'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const focus=process.argv[3]==='--controls';
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-148',focus?'controls-only':'');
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
  const data=fs.mkdtempSync(path.join(lab,'data','rr148-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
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
  const model=await json('/api/v1/workspace'),state=JSON.parse(model.payload),token=state.portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid);
  const defs=[
   {id:'rr148-text',type:'text',name:'RR147 Text',text:'Trusted gesture text',x:76,y:115,w:115,h:66,fontSize:17,color:'#11306b'},
   {id:'rr148-shape',type:'shape',shape:'rectangle',name:'RR147 Rectangle',x:260,y:118,w:96,h:80,background:'#5c448a',borderColor:'#1c2843',borderWidth:2},
   {id:'rr148-image',type:'image',name:'RR147 Image',x:408,y:115,w:110,h:72,src:'data:image/png;base64,'+fs.readFileSync(path.join(lab,'output/RR-146/rr146-checker-blue.png')).toString('base64'),objectFit:'contain'}
  ];
  token.visualObjects=defs.map(o=>({visible:true,locked:false,rotation:0,layerId:'default',layerOwnerId:pid,layerOrigin:'page',...o}));
  state.pages=state.pages.map(p=>p.id===pid?token:p);
  const seedReply=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:model.revision,payload:JSON.stringify(state)})});
  assert.equal(seedReply.status,200,await seedReply.text());
  await page.reload({waitUntil:'domcontentloaded'});await doc.waitFor();
  const current=async id=>{const ws=await json('/api/v1/workspace');return JSON.parse(ws.payload).portfolios.find(p=>p.id===pfId).pages.find(p=>p.id===pid).visualObjects.find(o=>o.id===id);};
  const live=id=>doc.locator('[data-v13-object-id="'+id+'"]:visible').first();
  function near(x,y,len=.9){return Math.abs(x-y)<=len;}
  const geos=o=>[o.x,o.y,o.w,o.h];

  const o=defs[1],object=live(o.id);
  const nearB=(a,b,tol=1.4)=>{assert.equal(a.length,b.length);assert(a.every((x,i)=>near(x,b[i],tol)),JSON.stringify({a,b,tol}));};
  const centered=async()=>{await object.waitFor();await object.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));};
  await centered();const q=await object.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};});await page.mouse.click(q.x,q.y);await centered();
  const rot=doc.locator('[data-ge03-mode="rotate"]:visible').first();await rot.waitFor();
  const rpos=await rot.evaluate(n=>{const b=n.getBoundingClientRect(),p=n.parentElement.querySelector('[data-ge03-pivot]').getBoundingClientRect(),root=n.getRootNode();const x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,px:p.x+p.width/2,py:p.y+p.height/2,hit:root.elementFromPoint(x,y)?.closest('[data-ge03-mode]')===n};});
  assert(rpos.hit);await shot('rotation-control-before');
  const a=Math.PI/6,dx=rpos.x-rpos.px,dy=rpos.y-rpos.py;
  const [res]=await Promise.all([put(),(async()=>{await page.mouse.move(rpos.x,rpos.y);await page.mouse.down();await page.keyboard.down('Shift');await page.mouse.move(rpos.px+dx*Math.cos(a)-dy*Math.sin(a),rpos.py+dx*Math.sin(a)+dy*Math.cos(a),{steps:10});await page.mouse.up();await page.keyboard.up('Shift');})()]);assert.equal(res.status(),200);
  const rotated=await current(o.id);assert.equal(rotated.rotation,30);nearB(geos(rotated),geos(o),.1);
  r.rotated=rotated;
  const frame=async()=>{
    await centered();
    return object.evaluate(n=>{
     const b=n.getBoundingClientRect(),surf=n.closest('[data-v13-surface]'),s=surf.getBoundingClientRect(),cs=getComputedStyle(n),m=new DOMMatrix(cs.transform);
     const center=x=>{const r=x.getBoundingClientRect();return [r.x+r.width/2-s.x,r.y+r.height/2-s.y];};
     return {bounds:[b.x-s.x,b.y-s.y,b.width,b.height],angle:Math.atan2(m.b,m.a)*180/Math.PI,handles:Object.fromEntries([...n.querySelectorAll('[data-v13-resize]')].map(el=>[el.dataset.v13Resize,center(el)]))};
    });
  };
  const c=Math.cos(a),si=Math.sin(a);
  const oracle=q=>{
    const center=[q.x+q.w/2,q.y+q.h/2],P=(u,v)=>[center[0]+u*c-v*si,center[1]+u*si+v*c],loc={nw:[-1,-1],n:[0,-1],ne:[1,-1],e:[1,0],se:[1,1],s:[0,1],sw:[-1,1],w:[-1,0]};
    const outer=Object.fromEntries(Object.entries(loc).map(([name,[u,v]])=>[name,P(q.w*u/2,q.h*v/2)])),x=[outer.nw[0],outer.ne[0],outer.se[0],outer.sw[0]],y=[outer.nw[1],outer.ne[1],outer.se[1],outer.sw[1]];
    const border=q.borderWidth||0,h=Object.fromEntries(Object.entries(loc).map(([name,[u,v]])=>[name,P((q.w/2-border)*u,(q.h/2-border)*v)]));
    return {bounds:[Math.min(...x),Math.min(...y),Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)],handles:h,outer};
  };
  const verify=async q=>{const actual=await frame(),exp=oracle(q);nearB(actual.bounds,exp.bounds,1.6);assert(near(actual.angle,q.rotation,.01));for(const [key,v] of Object.entries(exp.handles))nearB(actual.handles[key],v,2.1);return {actual,expected:exp};};
  r.firstOracle=await verify(rotated);await shot('rotation-30-bounds-and-handles');
  async function drive(start,dx,dy){
    const [res]=await Promise.all([put(),(async()=>{await page.mouse.move(start.x,start.y);await page.mouse.down();await page.keyboard.down('Alt');await page.mouse.move(start.x+dx,start.y+dy,{steps:8});await page.mouse.up();await page.keyboard.up('Alt');})()]);assert.equal(res.status(),200);
  }
  await centered();const center=await object.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};});await drive(center,26,35);
  const moved=await current(o.id);nearB(geos(moved),[rotated.x+26,rotated.y+35,rotated.w,rotated.h]);assert.equal(moved.rotation,30);
  await centered();await shot('rotation-translated');
  const h=object.locator('[data-v13-resize=e]');await h.waitFor();const hpos=await h.evaluate(n=>{const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {x,y,hit:n.getRootNode().elementFromPoint(x,y)?.closest('[data-v13-resize]')===n};});assert(hpos.hit);
  await drive(hpos,30*c,30*si);
  const end=await current(o.id);assert.equal(end.rotation,30);nearB(geos(end),[moved.x+15*(c-1),moved.y+15*si,moved.w+30,moved.h]);
  const oldAnchor=oracle(moved).outer.w,newAnchor=oracle(end).outer.w;nearB(oldAnchor,newAnchor,.9);
  r.combined={moved,after:end,oldAnchor,newAnchor,oracle:await verify(end)};await shot('rotation-translated-resized');
  await page.reload({waitUntil:'domcontentloaded'});await centered();assert.deepEqual(await current(o.id),end);
  const center2=await object.evaluate(n=>{const b=n.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};});await page.mouse.click(center2.x,center2.y);await centered();r.reloaded=await verify(end);await shot('rotation-reloaded');
  await ctx.close();page=null;await stop();const db2=new DatabaseSync(file,{readOnly:true});assert.equal(db2.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(db2.prepare('PRAGMA foreign_key_check').all(),[]);const rec=JSON.parse(db2.prepare('SELECT PagePayload FROM PB_Page WHERE Id=?').get(pid).PagePayload);assert.deepEqual(geos(rec.visualObjects.find(x=>x.id===o.id)),geos(end));db2.close();
 }r.status='PASS';
}catch(e){r.error=String(e);r.stack=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'rotation-failure.png'),animations:'disabled'}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,utc:r.utc}));}})();
