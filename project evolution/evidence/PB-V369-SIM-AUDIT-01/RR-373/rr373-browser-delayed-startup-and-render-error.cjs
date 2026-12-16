'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-373',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),expected=process.argv[5];
assert(/^42[12]\.0\.0$/.test(expected));assert(dll.startsWith('/tmp/pb-v42'));
assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});const result={status:'NOT_FINISHED',expected,confirmedWrites:[],screenshots:[]},wait=ms=>new Promise(r=>setTimeout(r,ms)),url='http://127.0.0.1:'+process.env.PB_APP_PORT;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),putRoute='/api/v1/workspace';
const data=fs.mkdtempSync(path.join(lab,'data','rr373-verified-storage-')),file=path.join(data,'database/Portfolio.db');
fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();const c=new DatabaseSync(file);assert.equal(c.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');c.close();
function sql(){
 const d=new DatabaseSync(file,{readOnly:true});const x=d.prepare('SELECT Revision,Payload,LastDiskOperation FROM PB_Workspace').get();
 assert.equal(d.prepare('PRAGMA quick_check').get().quick_check,'ok');d.close();
 return {revision:x.Revision,payloadSha256:hash(x.Payload),lastOperation:x.LastDiskOperation??null};
}
function durable(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');}
let app,b,page;
async function shot(label){const p=path.join(out,label+'.png');await page.screenshot({path:p,animations:'disabled',timeout:9000});result.screenshots.push({label,sha256:hash(fs.readFileSync(p))});durable();}
async function stop(){if(!app||app.exitCode!==null||app.signalCode!==null)return;const e=once(app,'exit');app.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),wait(1900).then(()=>false)])){app.kill('SIGKILL');await e;}}
async function get(p){const r=await fetch(url+p,{signal:AbortSignal.timeout(4500)});assert(r.ok);return r.json();}
function gate(){let release;const signal=new Promise(r=>release=r);return {signal,release};}
(async()=>{try{
 const fd=fs.openSync(path.join(out,'actual-kestrel.log'),'w');app=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'},cwd:path.join(repo,'server'),stdio:['ignore',fd,fd]});fs.closeSync(fd);
 let health;for(let i=0;i<160;i++){try{health=await get('/api/health');break;}catch{}await wait(100);}assert(health);assert.equal(health.version,expected);assert.equal(health.databaseProvider,'SQLite');
 result.before=sql();const g=gate(),writeGate=gate(),writeSeen=gate();let held=0,armWrite=false,attemptAborted=false;const observedVersion=expected==='421.0.0'?'421':'422';
 result.assemblySha256=hash(fs.readFileSync(dll));
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1440,height:1060},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
 await page.route(u=>u.pathname===putRoute,async r=>{if(r.request().method()==='GET'&&held===0){held++;await g.signal;}if(r.request().method()==='PUT'&&armWrite&&!attemptAborted){attemptAborted=true;writeSeen.release();await writeGate.signal;await r.abort('connectionfailed');return;}await r.continue();});
 page.on('response',r=>{if(new URL(r.url()).pathname===putRoute&&r.request().method()==='PUT')result.confirmedWrites.push(r.status());});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});
 const header=page.locator('.pb-header'),tag=header.locator('.ant-tag').last(),load=page.getByText('در حال بازیابی Workspace…',{exact:true});
 await load.waitFor();await header.getByText('V'+observedVersion,{exact:true}).waitFor();assert.equal(held,1);
 result.duringStartup={tag:await tag.innerText(),showsLoadingPanel:await load.isVisible(),realWorkspaceHttpHeld:held,sqlite:sql()};
 assert.deepEqual(result.duringStartup.sqlite,result.before);
 await shot('01-visible-while-real-workspace-receipt-held');
 const receipt=page.waitForResponse(r=>new URL(r.url()).pathname===putRoute&&r.request().method()==='GET');
 g.release();const response=await receipt;assert.equal(response.status(),200);const body=await response.json();assert.equal(body.revision,result.before.revision);
 const dashboard=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});await dashboard.waitFor();
 result.afterStartup={tag:await tag.innerText(),http:response.status(),revision:body.revision,sqlite:sql()};await shot('02-visible-after-real-workspace-receipt');
 assert.equal(result.afterStartup.tag,'ذخیره‌شده');
 if(expected==='421.0.0')assert.equal(result.duringStartup.tag,'ذخیره‌شده');
 if(expected==='422.0.0')assert.notEqual(result.duringStartup.tag,'ذخیره‌شده');
 if(process.argv.includes('render-fault')){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).first().click();
   await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
   await page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
   const form=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await form.waitFor();
   await form.getByRole('textbox').fill('RR373 isolated ordinary interrupted title');
   armWrite=true;
   const failed=page.waitForEvent('requestfailed',{predicate:r=>new URL(r.url()).pathname===putRoute&&r.method()==='PUT',timeout:25000});failed.catch(()=>{});
   await form.getByRole('button',{name:'تأیید',exact:true}).click({noWaitAfter:true});
   await Promise.race([writeSeen.signal,wait(8000).then(()=>{throw Error('No genuine ordinary save request observed');})]);
   await page.getByText('در حال ذخیره',{exact:true}).filter({visible:true}).first().waitFor();
   const state=await page.evaluate(()=>{
    const el=[...document.querySelectorAll('*')].map(x=>x.shadowRoot).filter(Boolean).map(x=>x.querySelector('.pb-content')).find(Boolean);
    if(!el)throw Error('Test requires the genuine mounted React content');
    const fk=Object.keys(el).find(x=>x.startsWith('__reactFiber$'));
    let f=el[fk];let rt;
    for(let i=0;f&&i<25;i++,f=f.return){const r=f.memoizedProps?.runtime??f.pendingProps?.runtime;if(r?.engine&&r?.changed){rt=r;break;}}
    if(!rt)throw Error('No isolated React runtime for synthetic render interruption');
    const store=rt.engine.storage;if(!store.persistencePending)throw Error('Actual engine does not report a pending save');
    const original=rt.engine, key='v76ListProjects';
    if(typeof original.bindings[key]!=='function')throw Error('Original render binding not available');
    const faultBinding=Object.create(original.bindings,{[key]:{value:()=>{throw Error('RR373 synthetic isolated render interruption');}}});
    rt.engine=Object.create(original,{bindings:{value:faultBinding}});
    if(rt.engine.storage!==store)throw Error('Local test wrapper must not replace actual persistence');
    window.__rr373Revert=()=>{rt.engine=original;delete window.__rr373Revert;};
    rt.changed();return {persistencePending:store.persistencePending,verifiedPriorRevision:store.workspaceRevision};
   });
   const boundary=page.getByText('RR373 synthetic isolated render interruption',{exact:true});await boundary.waitFor({timeout:7000});
   const alert=boundary.locator('xpath=ancestor::*[contains(@class,"ant-alert")][1]');
   const text=await alert.locator('.ant-alert-message').innerText();
   result.renderDuringSave={actualState:state,label:await tag.innerText(),message:text,sqlite:sql()};
   assert.deepEqual(result.renderDuringSave.sqlite,result.before);
   if(expected==='421.0.0')assert.match(text,/دادهٔ پروژه در موتور ذخیره محفوظ است/);else assert.match(text,/ذخیرهٔ تغییرات فعلی تأیید نشده است/);
   await shot('03-visible-render-failure-while-real-save-held');
   await page.evaluate(()=>window.__rr373Revert());
   writeGate.release();await failed;
   await page.getByText(/ذخیره ناموفق|نیازمند بازیابی|ذخیره‌شده/).filter({visible:true}).first().waitFor({timeout:10000});
   result.afterInterruption={header:await tag.innerText(),sqlite:sql(),abortedBeforeBackend:attemptAborted};
   assert.deepEqual(result.afterInterruption.sqlite,result.before);
   await shot('04-visible-after-ordinary-save-interruption');
   assert.equal(result.confirmedWrites.length,0);
 }
 if(process.argv.includes('write-success')){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).first().click();
   await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
   await page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
   const good=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await good.waitFor();
   const labTitle='RR373 isolated confirmed receipt control';await good.getByRole('textbox').fill(labTitle);
   const [answer]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===putRoute&&r.request().method()==='PUT'),good.getByRole('button',{name:'تأیید',exact:true}).click()]);
   assert.equal(answer.status(),200);const accepted=await answer.json();
   await page.getByRole('cell',{name:labTitle,exact:true}).waitFor();
   await page.getByText('ذخیره‌شده',{exact:true}).filter({visible:true}).first().waitFor();
   const actual=sql();assert.equal(actual.revision,result.before.revision+1);assert.equal(accepted.revision,actual.revision);
   assert.notEqual(actual.payloadSha256,result.before.payloadSha256);
   result.goodWrite={http:answer.status(),visibleTitle:labTitle,header:await tag.innerText(),sqlite:actual};await shot('03-visible-positive-real-save-confirmed');
 }
 result.status='OBSERVED';durable();
 await ctx.close();
}catch(e){result.error=e.stack;console.error(result.error);process.exitCode=1;if(page)await shot('failure-visible').catch(()=>{});}
finally{result.utc=new Date().toISOString();durable();if(b)await Promise.race([b.close().catch(()=>{}),wait(1500)]);await stop();console.log(JSON.stringify({status:result.status,error:result.error,initial:result.duringStartup?.tag,final:result.afterStartup?.tag}));}})();
