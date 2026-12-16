'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-312',process.argv[3]||'baseline');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr312-host-')), dll=process.argv[4]||'/workspace/scratch/00df90d88790/pb-v369-sim-audit-01.aBHDcgnQ/references/rr284-current-NusVv7/server/bin/Release/net10.0/NSP.Portfolio.Server.dll';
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
 child('python3',[path.join(__dirname,'keyboard_baseline_proxy.py')],'embedded-proxy.log');await ready(host+'/');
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

 const active=()=>page.evaluate(()=>{const shadow=document.querySelector('#portfolio-host').shadowRoot,a=shadow.activeElement,b=document.activeElement;return {outerId:b?.id||null,shadowTag:a?.tagName||null,focusCanvas:!!a?.closest('[data-v13-canvas-host],.v13-canvas-scroll'),innerId:a?.id||null,role:a?.getAttribute('role')||null,tabIndex:a?.tabIndex??null};});
 const hostInput=page.locator('#host-typing');await hostInput.focus();await hostInput.pressSequentially('host unchanged');r.hostBefore=await active();
 const canvas=editor.locator('[data-v13-canvas-host] [data-v13-surface]').first();await canvas.waitFor();await canvas.scrollIntoViewIfNeeded();
 const body=await canvas.evaluate(surface=>{const b=surface.getBoundingClientRect(),root=surface.getRootNode();for(const y of [36,60,90])for(const x of [30,55,95,140]){const xx=b.x+x,yy=b.y+y,e=root.elementFromPoint(xx,yy);if(e?.closest('[data-v13-surface]')===surface&&!e?.closest('[data-v13-object-token],button,input,select,textarea,[data-v83-guide]'))return {x:xx,y:yy,w:b.width,h:b.height};}return null;});
 assert(body,'No actual blank canvas hit in candidate bounds');r.actualHit=body;
 const targetId=await canvas.evaluate(el=>el.closest('[data-v13-page-id]')?.dataset.v13PageId||el.dataset.v13PageId||null);r.actualPageId=targetId;
 await page.evaluate(()=>{const root=document.querySelector('#portfolio-host').shadowRoot;globalThis.rr302Keys=[];for(const type of ['keydown','paste','focusin'])root.addEventListener(type,e=>globalThis.rr302Keys.push({type,key:e.key??null,tag:e.target.tagName,trusted:e.isTrusted}),true);});
 const before=await workspace();const parsePages=payload=>JSON.parse(payload).portfolios.flatMap(p=>p.pages);
 const count=w=>parsePages(w.payload).flatMap(p=>p.visualObjects).filter(o=>o.type==='text'&&o.text==='RR302 native canvas clipboard proof').length;
 assert.equal(count(before),0);
 await page.evaluate(()=>navigator.clipboard.writeText('RR302 native canvas clipboard proof'));
 const pointer=performance.now();await page.mouse.click(body.x,body.y);
 const canvasFocused=()=>page.waitForFunction(()=>!!document.querySelector('#portfolio-host').shadowRoot.activeElement?.closest('[data-v13-canvas-host],.v13-canvas-scroll'),undefined,{timeout:850}).then(()=>true,()=>false);
 r.focusWithinOrdinaryUiResponse=await canvasFocused();r.pointerToFocusObservationMs=Math.round(performance.now()-pointer);r.canvasFocus=await active();
 await page.screenshot({path:path.join(out,'canvas-pointer-focus.png'),animations:'disabled'});
 await page.keyboard.press('Control+v');let after=await workspace();
 const deadline=Date.now()+5000;while(count(after)===0&&Date.now()<deadline){await wait(120);after=await workspace();}
 r.pasteWrites={before:before.revision,after:after.revision,matchingTextObjects:count(after)};
 r.keyEvents=await page.evaluate(()=>globalThis.rr302Keys);
 await page.screenshot({path:path.join(out,'canvas-after-native-paste.png'),animations:'disabled'});
 const singlePasteMatched=r.canvasFocus.focusCanvas&&count(after)===1&&after.revision===before.revision+1;
 if(singlePasteMatched){
  const inserted=parsePages(after.payload).flatMap(p=>p.visualObjects).find(o=>o.type==='text'&&o.text==='RR302 native canvas clipboard proof');
  assert(inserted?.id);const obj=canvas.locator('[data-v13-object-id="'+inserted.id+'"]').first();await obj.scrollIntoViewIfNeeded();await obj.click();
  assert(await canvasFocused());r.selectedObjectFocus=await active();assert(r.selectedObjectFocus.focusCanvas);
  await page.keyboard.press('Control+c');await page.keyboard.press('Control+v');
  let duplicated=await workspace(),until=Date.now()+6000;while(count(duplicated)<2&&Date.now()<until){await wait(80);duplicated=await workspace();}
  assert.equal(count(duplicated),2);assert.equal(duplicated.revision,after.revision+1);
  await page.screenshot({path:path.join(out,'canvas-after-native-copy-paste.png'),animations:'disabled'});
  // A fresh check of page focus after the prior UI update, then genuine undo.
  const selected=canvas.locator('.v13-is-selected[data-v13-object-id]').first();await selected.scrollIntoViewIfNeeded();await selected.click();
  await page.waitForFunction(()=>document.querySelector('#portfolio-host').shadowRoot.activeElement?.matches('.v13-canvas-scroll'),null,{timeout:5000});assert(await canvasFocused());await page.keyboard.press('Control+z');
  let undone=await workspace();until=Date.now()+6000;while(count(undone)>1&&Date.now()<until){await wait(80);undone=await workspace();}
  assert.equal(count(undone),1);assert.equal(undone.revision,duplicated.revision+1);r.followUpShortcuts={copyPasteRevision:duplicated.revision,undoRevision:undone.revision,exactCounts:[1,2,1]};after=undone;
  await page.screenshot({path:path.join(out,'canvas-after-native-undo.png'),animations:'disabled'});
 }
 await hostInput.focus();await hostInput.press('End');await hostInput.pressSequentially(' after');assert.equal(await hostInput.inputValue(),'host unchanged after');
 assert.equal((await workspace()).revision,after.revision);
 const dbCheck=new DatabaseSync(file,{readOnly:true});r.sqlite={integrity:dbCheck.prepare('PRAGMA integrity_check').get().integrity_check,foreignKeys:dbCheck.prepare('PRAGMA foreign_key_check').all().length};dbCheck.close();
 r.browserErrors=errors;assert.deepEqual(errors,[]);assert.equal(r.sqlite.integrity,'ok');assert.equal(r.sqlite.foreignKeys,0);
 r.status=singlePasteMatched&&r.followUpShortcuts?'PASS':'DEFECT_REPRODUCED';
 if(r.status!=='PASS')process.exitCode=1;

}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse()){if(p.exitCode!==null||p.signalCode!==null)continue;const stop=new Promise(resolve=>p.once('exit',resolve));p.kill('SIGTERM');if(!await Promise.race([stop.then(()=>true),wait(1600).then(()=>false)])){p.kill('SIGKILL');await stop;}}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
