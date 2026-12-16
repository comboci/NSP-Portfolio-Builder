'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-374',process.argv[2]),dll=fs.realpathSync(process.argv[3]),seed=fs.realpathSync(process.argv[4]),expected=process.argv[5];
assert(/^42[23]\.0\.0$/.test(expected));assert(dll.startsWith('/tmp/pb-v42'));
assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});const result={status:'NOT_FINISHED',expected,confirmedWrites:[],screenshots:[]},wait=ms=>new Promise(r=>setTimeout(r,ms)),url='http://127.0.0.1:'+process.env.PB_APP_PORT;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex'),putRoute='/api/v1/workspace';
const data=fs.mkdtempSync(path.join(lab,'data','rr374-click-ordinary-')),file=path.join(data,'database/Portfolio.db');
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
 result.before=sql();const g=gate(),writeGate=gate(),writeSeen=gate();let held=0,armWrite=false,attemptAborted=false;const observedVersion=expected.split('.')[0];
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
 if(process.argv.includes('write-success')){
   await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).first().click();
   await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
   await page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
   const good=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await good.waitFor();
   const labTitle='RR374 normal authored click persistence control';await good.getByRole('textbox').fill(labTitle);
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
