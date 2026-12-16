'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn,execFileSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),o=path.join(lab,'output/RR-382',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),version=process.argv[5],action=process.argv[6];
assert(['428.0.0','429.0.0','430.0.0'].includes(version));assert(['plain-fit','circle-overflow','rounded-missing','corner-both','rounded-fit','capsule-fit','capsule-both','outline-fit','outline-both','underline-fit','underline-both','resume-tab-fit','resume-tab-both'].includes(action));assert(dll.startsWith('/tmp/pb-v42')||dll.startsWith('/pb-release/'));assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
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

 const probe=action.slice(action.lastIndexOf('-')+1),shape=action.slice(0,-probe.length-1),small=probe==='overflow'||probe==='both',missing=probe==='missing'||probe==='both';
 const attached={id:textId,type:'pageNumber',name:'RR382 diagnostic page number',text:'',x:20,y:20,w:small?14:108,h:small?14:48,color:'#152638',background:'transparent',fontFamily:missing?'RR382 Verified Absent Experimental Font':'DejaVu Sans',fontSize:small?44:19,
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
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1450,height:1130},serviceWorkers:'block'});await ctx.addInitScript(()=>{
 window.__rr382DiagnosticsReads=[];
 for(const k of ['scrollWidth','scrollHeight','clientWidth','clientHeight']){
  const d=Object.getOwnPropertyDescriptor(Element.prototype,k);
  if(!d?.get||!d.configurable)continue;
  Object.defineProperty(Element.prototype,k,{...d,get:function(){
   const value=d.get.call(this);
   if(this.hasAttribute?.('data-nsp-page-number-text')&&this.closest?.('.ge09-measure')){
    const rec=window.__rr382DiagnosticsReads,cs=getComputedStyle(this),outer=this.parentElement;
    if(rec.length<50)rec.push({k,value,text:this.textContent,font:cs.fontFamily,fontSize:cs.fontSize,lineHeight:cs.lineHeight,overflow:cs.overflow,targetSize:[outer.style.width,outer.style.height],outerRect:outer.getBoundingClientRect().toJSON(),innerRect:this.getBoundingClientRect().toJSON()});
   }
   return value;
  }});
 }
});page=await ctx.newPage();page.setDefaultTimeout(35000);
 page.on('response',x=>{const m=x.request().method(),route=new URL(x.url()).pathname;if(reqRoutes(route)&&m!=='GET')r.writes.push({method:m,route,status:x.status()});});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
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
 const navigateCenter=async()=>{
  const actions=side.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});if(await actions.getAttribute('aria-expanded')!=='true')await actions.click();
  await side.locator('[role=menuitem]').filter({hasText:/^عیب‌یابی گرافیک$/}).click();
  await content.getByRole('heading',{name:'مرکز عیب‌یابی گرافیک',exact:true}).waitFor();
 };
 await navigateCenter();
 const combo=content.getByRole('combobox').filter({visible:true}).first();
 await combo.press('ArrowDown');const dropdown=page.locator('.ant-select-dropdown:visible').first();await dropdown.waitFor();
 const choice=total+' · RR382 numbered fixture '+total; const chosen=dropdown.locator('.ant-select-item-option[title='+JSON.stringify(choice)+']').first();
 if(!await chosen.isVisible()){
  const scroller=dropdown.locator('.rc-virtual-list-holder').first();
  await scroller.waitFor();
  await scroller.evaluate(n=>{n.scrollTop=n.scrollHeight;n.dispatchEvent(new Event('scroll',{bubbles:true}));});
 }
 await chosen.click();
 const selectedCopy=content.getByText(choice,{exact:true}).filter({visible:true}).first();
 await selectedCopy.waitFor();
 const scan=content.getByRole('button',{name:'بررسی',exact:true});
 await scan.click();
 await content.getByText(/بررسی 1 صفحه:/).filter({visible:true}).first().waitFor({timeout:45000});
 await shot('01-actual-graphics-review-selected-page-'+total);
 const exportButton=content.getByRole('button',{name:'خروجی گزارش JSON',exact:true});
 const [download]=await Promise.all([page.waitForEvent('download'),exportButton.click()]);
 const report=path.join(o,'actual-graphics-review.json');await download.saveAs(report);assert.equal(await download.failure(),null);
 const rawReport=JSON.parse(fs.readFileSync(report));assert.equal(rawReport.scope.scannedPageCount,1);assert.equal(rawReport.scope.pages[0].pageId,last);
 const issues=rawReport.issues.filter(x=>x.objectId===resolvedId);
 const hits={font:issues.some(x=>/^font(?:Unverified|Fallback|LoadFailed)$/.test(x.type)),overflow:issues.some(x=>/^textOverflow[XY]$/.test(x.type))};
 r.report={summary:rawReport.summary,select:await selectedCopy.innerText(),issues,sha256:sha(fs.readFileSync(report)),hits};
 r.readOnlyLayoutWitness=await page.evaluate(()=>window.__rr382DiagnosticsReads);persist();
 const modern=version==='430.0.0';
 assert.equal(hits.font,modern&&missing,JSON.stringify(issues));
 assert.equal(hits.overflow,Boolean(modern&&small),JSON.stringify(issues));persist();

 assert.deepEqual(sql(),before);assert.equal(seedHash,sha(fs.readFileSync(seed)));r.status='OBSERVED';persist();await ctx.close();
}catch(e){r.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('unexpected-state').catch(()=>{});}
finally{r.utc=new Date().toISOString();persist();if(b)await Promise.race([b.close().catch(()=>{}),wait(1700)]);await stop();console.log(JSON.stringify({status:r.status,action,error:r.error,report:r.report?.hits}));}})();
