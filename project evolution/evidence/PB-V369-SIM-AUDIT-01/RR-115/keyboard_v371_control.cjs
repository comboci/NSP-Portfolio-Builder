'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-115-V371-control');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr115-host-')), dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',scope:'genuine native frontend module, synthetic host roles, actual private Kestrel and SQLite'};
let browser,page;const workers=[];
function child(bin,args,log){const f=fs.openSync(path.join(out,log),'w');workers.push(spawn(bin,args,{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')}));fs.closeSync(f);}
async function ready(url){for(let i=0;i<80;i++){try{const p=await fetch(url);if(p.ok)return p;}catch{}await wait(100);}throw Error('Not ready '+url);}
const workspace=async()=>await (await ready(app+'/api/v1/workspace')).json();
(async()=>{try{
 const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
 const file=path.join(data,'database','Portfolio.db'), src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
 const db=new DatabaseSync(file);assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');db.close();
 child('dotnet',[dll],'embedded-kestrel.log');await ready(app+'/api/health');
 child('python3',[path.join(__dirname,'keyboard_baseline_proxy.py')],'embedded-proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const initial=await workspace();
 await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
 const ex=page.locator('button.ant-table-row-expand-icon:visible').first();await ex.waitFor();if((await ex.getAttribute('aria-expanded'))!=='true')await ex.click();
 await page.locator('.pb-content button').filter({hasText:/^باز کردن$/}).first().click();
 const editor=page.locator('.pb-content [data-v13-editor]').first();await editor.waitFor();
 const trigger=page.getByRole('button',{name:'Configure Page Number',exact:true});await trigger.focus();
 await page.keyboard.press('Enter');
 const dialog=page.getByRole('dialog',{name:'Portfolio Page Number',exact:true}).filter({visible:true}).last();await dialog.waitFor();
 const field=dialog.getByRole('textbox',{name:'Name',exact:true});await dialog.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished));});await field.focus();
 await field.evaluate(el=>{const root=el.getRootNode();globalThis.pbQaEntries=[];for(const name of ['keydown','keyup','beforeinput','input','focus','blur'])root.addEventListener(name,e=>{const target=e.target;if(!(target instanceof HTMLInputElement))return;const record={name,key:e.key,type:e.inputType,trusted:e.isTrusted,val:target.value,id:target.id,s:target.selectionStart,e:target.selectionEnd};queueMicrotask(()=>{record.prevented=e.defaultPrevented;record.after=target.value;globalThis.pbQaEntries.push(record);});},true);});

 const snapshots=async()=>await field.evaluate(el=>({value:el.value,start:el.selectionStart,end:el.selectionEnd}));
 r.keys={initial:await snapshots()};await field.press('Control+a');r.keys.afterSelect=await snapshots();await field.press('Backspace');r.keys.afterDelete=await snapshots();await field.pressSequentially('QA Keyboard');r.keys.afterType=await snapshots();
 if(r.keys.afterType.value!=='QA Keyboard'){r.clearAndTypeMismatch=true;await page.screenshot({path:path.join(out,'keyboard-clear-mismatch.png')});await field.fill('QA Keyboard');}
 await field.press('Control+a');await field.press('Control+c');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'QA Keyboard');
 await field.press('End');await field.press('Control+v');r.keys.afterPaste=await snapshots();assert.equal(await field.inputValue(),'QA KeyboardQA Keyboard');
 await field.press('Control+z');assert.equal(await field.inputValue(),'QA Keyboard');
 const focused=()=>page.evaluate(()=>{const el=document.querySelector('#portfolio-host').shadowRoot.activeElement;return {tag:el?.tagName,name:el?.getAttribute('name'),aria:el?.getAttribute('aria-label'),inside:!!el?.closest('[role=dialog]'),outer:document.activeElement?.id};});
 await field.press('Tab');const afterTab=await focused();assert(afterTab.inside);
 await page.keyboard.press('Shift+Tab');const afterShift=await focused();assert(afterShift.inside);assert(await field.evaluate(el=>el===el.getRootNode().activeElement));
 r.eventsBeforeEscape=await page.evaluate(()=>globalThis.pbQaEntries);await page.screenshot({path:path.join(out,'keyboard-modal.png')});
 await page.keyboard.press('Escape');
 const escaped=await dialog.waitFor({state:'hidden',timeout:900}).then(()=>true,()=>false);
 if(!escaped){const cancel=dialog.getByRole('button',{name:'Cancel',exact:true});if(await cancel.count())await cancel.click();else await page.keyboard.press('Escape');}
 const hostInput=page.locator('#host-typing');await hostInput.focus();await hostInput.pressSequentially('outside');await hostInput.press('Control+a');await hostInput.press('Control+c');await hostInput.press('End');await hostInput.press('Control+v');assert.equal(await hostInput.inputValue(),'outsideoutside');await hostInput.press('Control+z');assert.equal(await hostInput.inputValue(),'outside');
 const hostBtn=page.getByRole('button',{name:'Host-only counter',exact:true});await hostBtn.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#host-counter').textContent(),'1');
 const stateAfterInputs=await workspace();assert.deepEqual([stateAfterInputs.revision,stateAfterInputs.payload],[initial.revision,initial.payload]);
 const canvas=editor.locator('[data-v13-canvas-host] [data-v13-surface]').first();await canvas.waitFor();
 const tokens=()=>canvas.locator('[data-v13-object-token]').count();const baseCount=await tokens();
 await page.evaluate(()=>navigator.clipboard.writeText('RR115 Canvas QA'));
 await canvas.click({position:{x:30,y:30}});r.canvasFocus=await page.evaluate(()=>{const host=document.querySelector('#portfolio-host');const a=host.shadowRoot.activeElement;return {document:document.activeElement?.tagName,shadow:a?.tagName,role:a?.getAttribute('role'),canvas:!!a?.closest('[data-v13-canvas-host]')};});await page.keyboard.press('Control+v');
 const waitCount=async n=>{for(let i=0;i<20;i++){if(await tokens()===n)return;await wait(100);}assert.equal(await tokens(),n);};
 try{
  await waitCount(baseCount+1);
  const first=canvas.locator('[data-v13-object-token]').first();await first.click();await page.keyboard.press('Control+c');await page.keyboard.press('Control+v');await waitCount(baseCount+2);
  await page.keyboard.press('Control+z');await waitCount(baseCount+1);
  r.canvasObjectShortcuts={baseCount,afterTextPaste:baseCount+1,afterObjectCopyPaste:baseCount+2,afterUndo:baseCount+1};
  await page.screenshot({path:path.join(out,'keyboard-canvas.png')});
 }catch(e){r.canvasObjectShortcuts={baseCount,observed:await tokens(),error:String(e)};await page.screenshot({path:path.join(out,'keyboard-canvas-failure.png')});}

 await page.screenshot({path:path.join(out,'keyboard-host.png')});
 r.escapeClosedImmediately=escaped;r.focus={afterTab,afterShift};r.clipboardTextVerified=true;r.hostCounter=1;r.noDbWrite=true;r.errors=errors;assert.deepEqual(errors,[]);r.status=escaped&&!r.clearAndTypeMismatch&&!r.canvasObjectShortcuts.error?'PASS':'PARTIAL';

}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse())p.kill('SIGTERM');r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
