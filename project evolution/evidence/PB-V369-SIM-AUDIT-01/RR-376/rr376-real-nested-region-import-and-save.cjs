'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-376',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),url='http://127.0.0.1:'+process.env.PB_APP_PORT;
assert(dll.startsWith('/tmp/pb-v425-'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'NOT_FINISHED',assemblySHA256:hash(fs.readFileSync(dll)),screenshots:[],network:[]};
fs.mkdirSync(o,{recursive:true});const data=fs.mkdtempSync(path.join(lab,'data','rr376-nested-regions-')),dbPath=path.join(data,'database/Portfolio.db');
fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});const source=new DatabaseSync(seed,{readOnly:true}),seedHash=hash(fs.readFileSync(seed));
source.prepare('VACUUM INTO ?').run(dbPath);source.close();const init=new DatabaseSync(dbPath);assert.equal(init.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');init.close();
const component='rr376-owned-region-definition', outer='rr376-outer-region',inner='rr376-inner-region',label='rr376-label-in-inner-region',instance='rr376-nested-component-instance';
const oldName='RR376 ordinary nested Region component',newName='RR376 edited nested Region component';
const linkSummary=def=>def.objects.map(x=>[x.id,x.type,x.blockId??null]);
const expected=[[outer,'block',null],[inner,'block',outer],[label,'text',inner]];
const baseShape=(id,type,x,y,w,h)=>({id,type,x,y,w,h,name:id,visible:true,locked:false,color:'#152638',background:'transparent'});
const testDef=()=>({id:component,name:oldName,width:151,height:110,geRevision:1,objects:[
 {...baseShape(outer,'block',3,5,145,101),background:'#e9f4ff'},
 {...baseShape(inner,'block',12,14,105,65),blockId:outer,background:'#e6f0e9'},
 {...baseShape(label,'text',21,21,75,20),blockId:inner,text:'RR376 visible nested label',fontFamily:'Arial',fontSize:16}
]});
let b,app,page;
function persist(){fs.writeFileSync(path.join(o,'results.json'),JSON.stringify(r,null,2)+'\n');}
async function shot(label){const f=path.join(o,label+'.png');await page.screenshot({path:f,animations:'disabled',timeout:10000});r.screenshots.push({label,sha256:hash(fs.readFileSync(f))});persist();}
async function get(p){const x=await fetch(url+p,{signal:AbortSignal.timeout(5000)});assert.equal(x.status,200);return x.json();}
async function until(f,n){for(let i=0;i<150;i++){if(await f())return;await wait(75);}throw Error(n);}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;const e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1700).then(()=>false)])){app.kill('SIGKILL');await e;}}
async function nav(name){
 const side=page.locator('.pb-sidebar'),target=side.getByText(name,{exact:true}).filter({visible:true}).first(),groups=side.locator('.ant-menu-submenu-title');
 for(let i=0;i<await groups.count()&&!await target.isVisible();i++)if(await groups.nth(i).getAttribute('aria-expanded')!=='true')await groups.nth(i).click();
 await target.click();
}
(async()=>{try{
 const log=fs.openSync(path.join(o,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 let h;await until(async()=>{try{h=await get('/api/health');return h.version==='425.0.0'&&h.databaseProvider==='SQLite';}catch{return false;}},'actual V425 not available');
 const read=async()=>{const w=await get('/api/v1/workspace');return {w,d:JSON.parse(w.payload)};};
 const before=await read(),d=structuredClone(before.d),owner=d.activeWorkspaceId,pfId=d.activePortfolioId,pf=d.portfolios.find(x=>x.id===pfId),pg=pf.pages[0];assert(pg);r.beforeRevision=before.w.revision;
 d.customComponents.push(testDef());pg.visualObjects=[...pg.visualObjects,{...baseShape(instance,'custom',25,45,151,110),componentId:component}];d.pages=pf.pages;
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1480,height:1200},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(16000);
 page.on('response',x=>{const p=new URL(x.url()).pathname,m=x.request().method();if((p==='/api/v1/workspace'&&m==='PUT')||(p==='/api/v1/backups'&&m==='POST'))r.network.push({route:p,method:m,status:x.status()});});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const controls=await page.evaluate(({workspace,component,inner,outer,label})=>{
  const el=[...document.querySelectorAll('*')].map(v=>v.shadowRoot).filter(Boolean).map(sh=>sh.querySelector('.pb-content')).find(Boolean);
  const fk=Object.keys(el).find(x=>x.startsWith('__reactFiber$'));let f=el[fk],rt;
  for(let i=0;f&&i<25;i++,f=f.return){const o=f.memoizedProps?.runtime??f.pendingProps?.runtime;if(o?.engine?.bindings?.v13NormalizeProject){rt=o;break;}}
  if(!rt)throw Error('Genuine compiled model binding unavailable');
  const normalize=rt.engine.bindings.v13NormalizeProject,plans=[
   {label:'valid nested ordinary tree'},
   {label:'ordinary missing parent',set:def=>{def.objects.find(x=>x.id===label).blockId='rr376-absent-parent';}},
   {label:'ordinary wrong parent type',set:def=>{def.objects.find(x=>x.id===inner).blockId=label;}},
   {label:'ordinary circular parent',set:def=>{def.objects.find(x=>x.id===outer).blockId=inner;}},
   {label:'ordinary self parent',set:def=>{def.objects.find(x=>x.id===outer).blockId=outer;}},
   {label:'valid archived tree',pin:(objects)=>objects},
   {label:'archived circular parent',pin:objects=>{objects.find(x=>x.id===outer).blockId=inner;return objects;}}
  ];
  return plans.map(p=>{
   const c=structuredClone(workspace), def=c.customComponents.find(x=>x.id===component);p.set?.(def);
   if(p.pin){def.geRevision=2;def.geCommonRevisions=[{revision:1,capturedAt:'2025-01-01T00:00:00.000Z',pin:{root:component,ownerId:component,definitions:[{id:component,name:def.name,width:def.width,height:def.height,geRevision:1,objects:p.pin(structuredClone(def.objects))}]}}];}
   try{const checked=normalize(c),z=checked.customComponents.find(x=>x.id===component);return {name:p.label,accepted:true,exactLinks:z.objects.map(y=>[y.id,y.type,y.blockId??null])};}
   catch(e){return {name:p.label,accepted:false,error:String(e.message??e)};}
  });
 },{workspace:d,component,inner,outer,label});
 r.pureActualCompiledModel=controls;
 assert.deepEqual(controls.map(x=>x.accepted),[true,false,false,false,false,true,false]);assert.deepEqual(controls[0].exactLinks,expected);
 assert.match(controls[1].error,/والد Region Block/);assert.match(controls[3].error,/چرخه/);assert.match(controls[6].error,/رابطهٔ Region/);
 assert.equal((await read()).w.revision,before.w.revision);persist();
 await nav('تنظیمات و داده‌ها');
 const importBtn=page.getByRole('button',{name:'بازیابی کل Workspace از JSON',exact:true});await importBtn.waitFor();
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),importBtn.click()]);
 await chooser.setFiles({name:'RR376-historical-nested-regions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'NSP Portfolio Builder',schemaVersion:2,state:d}))});
 const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});await confirm.waitFor();await shot('01-actual-valid-nested-workspace-import-confirmation');
 const done=page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/workspace'&&x.request().method()==='PUT'&&String(x.request().postData()).includes(component));
 await confirm.getByRole('button',{name:'تأیید',exact:true}).click();const reply=await done;assert.equal(reply.status(),200);const importRev=(await reply.json()).revision;
 await until(async()=>{const x=await read();return x.d.customComponents.some(y=>y.id===component)&&x.w.revision>=importRev;},'valid nested component import durable receipt');
 let current=await read();assert.deepEqual(linkSummary(current.d.customComponents.find(x=>x.id===component)),expected);
 r.initialImport={status:reply.status(),revision:importRev,linkedTree:expected};
 await nav('کامپوننت‌های من');
 const card=page.getByText(new RegExp(oldName)).filter({visible:true}).last();await card.waitFor();await shot('02-imported-nested-component-in-real-library');
 await page.getByRole('button',{name:'ویرایش',exact:true}).filter({visible:true}).first().click();
 const name=page.locator('.pb-content input[value='+JSON.stringify(oldName)+']:visible').first();await name.waitFor();
 const child=page.locator('.pb-content [data-v13-object-id="'+label+'"]').filter({visible:true}).first();await child.waitFor();
 assert.match(await child.innerText(),/RR376 visible nested label/);await shot('03-valid-nested-region-editor-open');
 await name.fill(newName);await page.keyboard.press('Tab');await shot('04-component-editor-name-change-before-save');
 const saveBtn=page.getByRole('button',{name:'ذخیره و بازگشت',exact:true}).filter({visible:true}).first();await saveBtn.waitFor();
 const submit=page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/workspace'&&['PUT','POST'].includes(x.request().method())&&String(x.request().postData()).includes(newName),{timeout:15000});submit.catch(()=>{});
 await saveBtn.click();const written=await submit;assert.equal(written.status(),200);
 await until(async()=>{const x=await read();return x.d.customComponents.find(y=>y.id===component)?.name===newName;},'edited nested name did not reach durable storage');
 current=await read();const stored=current.d.customComponents.find(y=>y.id===component);assert.deepEqual(linkSummary(stored),expected);
 const sql=new DatabaseSync(dbPath,{readOnly:true});const row=sql.prepare('SELECT Revision,Payload FROM PB_Workspace').get(),local=JSON.parse(row.Payload).customComponents.find(y=>y.id===component);
 assert.equal(row.Revision,current.w.revision);assert.equal(local.name,newName);assert.deepEqual(linkSummary(local),expected);assert.equal(sql.prepare('PRAGMA quick_check').get().quick_check,'ok');sql.close();
 r.saved={http:written.status(),sqliteRevision:row.Revision,name:local.name,version:local.geRevision,exactLinks:linkSummary(local)};
 await nav('کامپوننت‌های من');const newCard=page.getByText(new RegExp(newName)).filter({visible:true}).last();await newCard.waitFor();await shot('05-reopened-real-library-shows-saved-nested-component'); 
 assert.equal(seedHash,hash(fs.readFileSync(seed)));r.status='OBSERVED';await ctx.close();
}catch(e){r.error=e.stack;console.error(r.error);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,error:r.error,initialImport:r.initialImport,saved:r.saved}));}})();
