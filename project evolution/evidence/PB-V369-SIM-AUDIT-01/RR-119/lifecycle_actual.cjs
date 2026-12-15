'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-119');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr119-')), dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',scope:'genuine native frontend module, synthetic host roles, actual private Kestrel and SQLite'};
let browser,page;const workers=[];
function child(bin,args,log){const f=fs.openSync(path.join(out,log),'w');workers.push(spawn(bin,args,{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')}));fs.closeSync(f);}
async function ready(url){for(let i=0;i<80;i++){try{const p=await fetch(url);if(p.ok)return p;}catch{}await wait(100);}throw Error('Not ready '+url);}
const workspace=async()=>await (await ready(app+'/api/v1/workspace')).json();
(async()=>{try{
 const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
 assert.equal(init.status,0,init.stderr);
 child('dotnet',[dll],'kestrel.log');await ready(app+'/api/health');
 child('python3',[path.join(__dirname,'lifecycle_host_proxy.py')],'proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>globalThis.mountQa);
 const call=(name,id,pending=false)=>page.evaluate(([n,i,p])=>globalThis.mountQa[n](i,p),[name,id,pending]);
 const heading=id=>page.locator('#'+id).getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
 const count=id=>page.evaluate(id=>document.querySelector('#'+id).shadowRoot?.childNodes.length??0,id);
 const beforeSeed=await workspace();assert.equal(await call('start','slotA'),true);await heading('slotA').waitFor();
 assert.equal(await call('stop','slotA'),true);assert.equal(await count('slotA'),0);
 const baseline=await workspace();assert(baseline.revision>beforeSeed.revision);assert(baseline.payload);
 r.initialSeedRevision=[beforeSeed.revision,baseline.revision];const originalStyles=await page.locator('#host-caption').evaluate(el=>({display:getComputedStyle(el).display,font:getComputedStyle(el).fontFamily,margin:getComputedStyle(el).margin,styles:document.head.querySelectorAll('style').length}));const receipts=[];r.receipts=receipts;
 for(let i=1;i<=20;i++){
  assert.equal(await call('start','slotA'),true);await heading('slotA').waitFor();assert(await count('slotA')>0);
  const image='lifecycle-cycle-'+String(i).padStart(2,'0')+'.png';await page.screenshot({path:path.join(out,image)});
  assert.equal(await call('stop','slotA'),true);assert.equal(await count('slotA'),0);receipts.push({cycle:i,image,cleanSlot:true});
 }
 r.startupFailureClean=await call('fault','slotA');assert.equal(r.startupFailureClean,true);assert.equal(await count('slotA'),0);
 await page.screenshot({path:path.join(out,'lifecycle-startup-failure-clean.png')});
 assert.equal(await call('start','slotA'),true);assert.equal(await call('start','slotB'),true);await heading('slotA').waitFor();await heading('slotB').waitFor();
 await page.screenshot({path:path.join(out,'lifecycle-parallel.png')});
 assert.equal(await call('stop','slotA'),true);assert.equal(await count('slotA'),0);await heading('slotB').waitFor();assert.equal(await call('stop','slotB'),true);assert.equal(await count('slotB'),0);
 assert.equal(await call('start','slotA'),true);await heading('slotA').waitFor();
 await page.locator('#slotA .pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
 await page.locator('#slotA .pb-content button').filter({hasText:/افزودن پروژه/}).first().click();
 const prompt=page.locator('#slotA').getByRole('dialog',{name:'ورود مقدار',exact:true});await prompt.waitFor();const draft=prompt.getByRole('textbox');await draft.fill('RR119 discard only with explicit Cancel');
 const blocked=await call('stop','slotA');r.promptUnmountBlocked=blocked===false;r.unconfirmedDraftIntact=await prompt.isVisible()&&await draft.inputValue()==='RR119 discard only with explicit Cancel';
 await page.screenshot({path:path.join(out,'lifecycle-unconfirmed.png')});
 if(await prompt.isVisible())await prompt.getByRole('button',{name:'انصراف',exact:true}).click();
 if(!blocked)await call('stop','slotA');
 assert.equal(await count('slotA'),0);
 assert.equal(await call('start','slotA',true),true);
 await page.waitForFunction(()=>globalThis.mountQa.events.some(x=>x.kind==='pending'&&x.path.endsWith('/api/v1/workspace')));
 r.pendingStop=await call('stop','slotA');
 r.pendingAborted=await page.evaluate(()=>globalThis.mountQa.events.some(x=>x.kind==='abort'));
 r.pendingClean=await count('slotA')===0;
 await page.screenshot({path:path.join(out,'lifecycle-pending-close.png')});
 const hostButton=page.getByRole('button',{name:'Host-only counter',exact:true});await hostButton.click();assert.equal(await page.locator('#host-counter').textContent(),'1');
 assert.equal(await page.locator('#host-caption').textContent(),'Unchanged synthetic host');
 const final=await workspace();assert.deepEqual([final.revision,final.payload],[baseline.revision,baseline.payload]);
 const finalStyles=await page.locator('#host-caption').evaluate(el=>({display:getComputedStyle(el).display,font:getComputedStyle(el).fontFamily,margin:getComputedStyle(el).margin,styles:document.head.querySelectorAll('style').length}));assert.deepEqual(finalStyles,originalStyles);r.hostUnchanged=true;r.sqliteUnchanged=true;r.errors=errors;r.hostLeakageChecked='DOM children only; counts for low level observers and object URLs NOT_RUN';
 r.status='PARTIAL';

}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse())p.kill('SIGTERM');r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
