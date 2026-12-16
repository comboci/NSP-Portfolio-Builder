'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-305',process.argv[3]||'baseline');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr305-host-')), dll=process.argv[4]||'/workspace/scratch/00df90d88790/pb-v369-sim-audit-01.aBHDcgnQ/references/rr284-current-NusVv7/server/bin/Release/net10.0/NSP.Portfolio.Server.dll';
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',scope:'genuine native frontend module, synthetic host roles, actual private Kestrel and SQLite'};
let browser,page;const workers=[];fs.mkdirSync(out,{recursive:true});
function child(bin,args,log){const f=fs.openSync(path.join(out,log),'w');workers.push(spawn(bin,args,{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')}));fs.closeSync(f);}
async function ready(url){for(let i=0;i<80;i++){try{const p=await fetch(url);if(p.ok)return p;}catch{}await wait(100);}throw Error('Not ready '+url);}
const workspace=async()=>await (await ready(app+'/api/v1/workspace')).json();
(async()=>{try{
 const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
 const file=path.join(data,'database','Portfolio.db'), src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
 const db=new DatabaseSync(file);assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');db.close();
 child('dotnet',[dll],'embedded-kestrel.log');await ready(app+'/api/health');
 child('python3',[path.join(lab,process.argv[3]==='V402-baseline'?'output/RR-303/modal_candidate_proxy.py':'output/RR-305/focus_candidate_proxy.py')],'embedded-proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:Number(process.argv[5]||900),height:830},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});page.setDefaultTimeout(12000);
 const errors=[];page.on('console',m=>{if(m.type()==='error')(r.consoleErrors??=[]).push(m.text());});page.on('pageerror',e=>(errors.push(e.message),r.browserErrors=errors));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const initial=await workspace();
 await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();

 await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
 const add=page.locator('.pb-content button').filter({hasText:/افزودن پروژه/}).first();
 const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});const field=dialog.getByRole('textbox');
 const active=()=>page.evaluate(()=>{const root=document.querySelector('#portfolio-host').shadowRoot;const el=root.activeElement;return {outer:document.activeElement?.id,inner:el?.id??null,tag:el?.tagName??null,text:el?.textContent?.trim().slice(0,110)??null,inside:!!el?.closest('[role=dialog]')};});
 r.cases=[];r.trigger=await add.getAttribute('id');assert(r.trigger);
 for(const mode of ['pointer-cancel','keyboard-escape','keyboard-cancel']){
  if(mode.startsWith('pointer'))await add.click();else{await add.focus();await page.keyboard.press('Enter');}
  await dialog.waitFor();await dialog.evaluate(async el=>await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));await field.focus();await field.press('Control+a');await field.pressSequentially('RR305 cancelled draft');assert.equal(await field.inputValue(),'RR305 cancelled draft');
  await page.screenshot({path:path.join(out,mode+'-before-close.png')});const closeStart=performance.now();
  if(mode.endsWith('escape'))await page.keyboard.press('Escape');
  else if(mode.startsWith('pointer'))await dialog.getByRole('button',{name:'انصراف',exact:true}).click();
  else{await dialog.getByRole('button',{name:'انصراف',exact:true}).focus();await page.keyboard.press('Enter');}
  await dialog.waitFor({state:'hidden'});const result=await page.waitForFunction(id=>document.querySelector('#portfolio-host').shadowRoot.activeElement?.id===id,r.trigger,{timeout:500}).then(()=>true,()=>false);
  const after=await active();r.cases.push({mode,restored:result,after,afterCloseObservationMs:Math.round(performance.now()-closeStart)});await page.screenshot({path:path.join(out,mode+'-after-close.png')});
 }

 if(process.argv[3]!=='V402-baseline'){
  const hostInput=page.locator('#host-typing');
  await add.focus();await page.keyboard.press('Enter');await dialog.waitFor();
  await dialog.evaluate(async el=>await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
  await field.focus();await field.pressSequentially('ordinary draft');
  await field.evaluate(el=>el.addEventListener('keydown',e=>{
    if(e.key==='Escape')queueMicrotask(()=>document.querySelector('#host-typing').focus());
  },{once:true}));
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert(await hostInput.evaluate(el=>document.activeElement===el));
  await hostInput.pressSequentially('host owns focus');
  assert.equal(await hostInput.inputValue(),'host owns focus');r.newHostFocusPreserved=true;
  await page.screenshot({path:path.join(out,'external-host-focus-preserved.png')});
 }
 const after=await workspace();assert.equal(after.revision,initial.revision);assert.equal(after.payload,initial.payload);r.workspaceUnchanged=true;
 const dbCheck=new DatabaseSync(file,{readOnly:true});r.sqlite={revisionBefore:initial.revision,revisionAfter:dbCheck.prepare('select Revision from PB_Workspace where Id=1').get().Revision,integrity:dbCheck.prepare('PRAGMA integrity_check').get().integrity_check,foreignKeys:dbCheck.prepare('PRAGMA foreign_key_check').all().length};dbCheck.close();assert.equal(r.sqlite.revisionAfter,initial.revision);assert.deepEqual(errors,[]);
 r.status=r.cases.every(x=>x.restored)?'PASS':'DEFECT_REPRODUCED';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse()){if(p.exitCode!==null||p.signalCode!==null)continue;const stop=new Promise(resolve=>p.once('exit',resolve));p.kill('SIGTERM');if(!await Promise.race([stop.then(()=>true),wait(1600).then(()=>false)])){p.kill('SIGKILL');await stop;}}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
