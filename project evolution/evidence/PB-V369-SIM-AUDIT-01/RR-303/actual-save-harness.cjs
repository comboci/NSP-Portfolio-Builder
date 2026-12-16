'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-303',process.argv[3]||'baseline');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr303-host-')), dll=process.argv[4]||'/workspace/scratch/00df90d88790/pb-v369-sim-audit-01.aBHDcgnQ/references/rr284-current-NusVv7/server/bin/Release/net10.0/NSP.Portfolio.Server.dll';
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
 child('python3',[path.join(lab,process.argv[3]==='V401-baseline'?'output/RR-302/keyboard_baseline_proxy.py':'output/RR-303/modal_candidate_proxy.py')],'embedded-proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:Number(process.argv[5]||900),height:830},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});page.setDefaultTimeout(12000);
 const errors=[];page.on('console',m=>{if(m.type()==='error')(r.consoleErrors??=[]).push(m.text());});page.on('pageerror',e=>(errors.push(e.message),r.browserErrors=errors));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const initial=await workspace();
 await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
 const ex=page.locator('button.ant-table-row-expand-icon:visible').first();await ex.waitFor();if((await ex.getAttribute('aria-expanded'))!=='true')await ex.click();
 await page.locator('.pb-content button').filter({hasText:/^باز کردن$/}).first().click();
 const editor=page.locator('.pb-content [data-v13-editor]').first();await editor.waitFor();


 await page.evaluate(()=>{
  const root=document.querySelector('#portfolio-host').shadowRoot;
  globalThis.rr303=[];
  for(const type of ['keydown','beforeinput','input','focusin','focusout']){
   root.addEventListener(type,e=>{
    const t=e.composedPath()[0]; if(!(t instanceof HTMLInputElement)||!t.closest('[role=dialog]'))return;
    const x={type,key:e.key??null,inputType:e.inputType??null,value:t.value,selection:[t.selectionStart,t.selectionEnd],trusted:e.isTrusted,animation:t.closest('[role=dialog]').getAnimations({subtree:true}).map(a=>a.playState),time:performance.now()};
    queueMicrotask(()=>{x.current=t.value;x.nodeConnected=t.isConnected;x.prevented=e.defaultPrevented;globalThis.rr303.push(x);});
   },true);
  }
 });
 const trigger=page.getByRole('button',{name:'Configure Page Number',exact:true});
 const dialog=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();
 const field=dialog.getByRole('textbox',{name:'Name',exact:true});
 const snap=()=>field.evaluate(el=>({value:el.value,selection:[el.selectionStart,el.selectionEnd],disabled:el.disabled,readOnly:el.readOnly,focused:el.getRootNode().activeElement===el,time:performance.now()}));

 await trigger.focus();await page.keyboard.press('Enter');
 await field.focus();await page.keyboard.press('Control+a');await page.keyboard.press('Backspace');await page.keyboard.type('RR303 durable title');
 assert.equal(await field.inputValue(),'RR303 durable title');
 await page.screenshot({path:path.join(out,'V402-first-edit-before-save.png')});
 const receipt=page.waitForResponse(res=>/\/api\/v1\/workspace(?:\?|$)/.test(res.url())&&res.request().method()==='PUT');
 await dialog.getByRole('button',{name:'Save',exact:true}).click();
 const res=await receipt; r.http=res.status();assert.equal(r.http,200); await dialog.waitFor({state:'hidden'});
 const after=await workspace(), payload=typeof after.payload==='string'?JSON.parse(after.payload):after.payload;
 const numberDefinitions=[];function visit(x){if(!x||typeof x!=='object')return;if(x.pageNumberDefinition)numberDefinitions.push(x.pageNumberDefinition);for(const v of Object.values(x))visit(v);}
 visit(payload);const exact=numberDefinitions.filter(x=>x.name==='RR303 durable title');assert.equal(exact.length,1);assert.equal(after.revision,initial.revision+1);r.db={before:initial.revision,after:after.revision,storedName:exact[0].name};
 await trigger.focus();await page.keyboard.press('Enter');assert.equal(await field.inputValue(),'RR303 durable title');await page.screenshot({path:path.join(out,'V402-saved-reopened-title.png')});
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal((await workspace()).revision,after.revision);
 const dbCheck=new DatabaseSync(file,{readOnly:true});r.sqlite={integrity:dbCheck.prepare('PRAGMA integrity_check').get().integrity_check,foreignKeys:dbCheck.prepare('PRAGMA foreign_key_check').all().length};dbCheck.close();assert.equal(r.sqlite.integrity,'ok');assert.equal(r.sqlite.foreignKeys,0);
 r.status='PASS';r.browserErrors=errors;assert.deepEqual(errors,[]);
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse()){if(p.exitCode!==null||p.signalCode!==null)continue;const stop=new Promise(resolve=>p.once('exit',resolve));p.kill('SIGTERM');if(!await Promise.race([stop.then(()=>true),wait(1600).then(()=>false)])){p.kill('SIGKILL');await stop;}}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
