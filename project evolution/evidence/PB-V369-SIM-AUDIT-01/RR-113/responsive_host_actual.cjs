'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-113');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr113-host-')), dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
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
 child('python3',[path.join(__dirname,'responsive_host_proxy.py')],'embedded-proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const hostBox=await page.locator('#portfolio-host').boundingBox();assert.equal(hostBox.width,360);
 const initial=await workspace(), dataInitial=JSON.parse(initial.payload);assert(dataInitial.pages?.length);
 const mobile=page.getByRole('button',{name:'نمایش منو',exact:true});assert(await mobile.isVisible());assert.equal(await page.locator('.pb-sidebar').isVisible(),false);
 await mobile.click();const drawer=page.getByRole('dialog',{name:'پورتفولیو',exact:true});await drawer.waitFor();
 const groups=drawer.locator('.ant-menu-submenu-title');for(let i=0;i<await groups.count();i++){const g=groups.nth(i);if(await g.getAttribute('aria-expanded')!=='true')await g.click();}
 const projects=drawer.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/});await projects.click();
 await page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true}).waitFor();
 const editor=page.locator('.pb-content [data-v13-editor]').first();
 const ex=page.locator('button.ant-table-row-expand-icon:visible').first();await ex.waitFor();if((await ex.getAttribute('aria-expanded'))!=='true')await ex.click();
 await page.locator('.pb-content button').filter({hasText:/^باز کردن$/}).first().click();await editor.waitFor();
 const canvas=await editor.evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,scrollbars:el.querySelector('.v13-canvas-scroll')?.getBoundingClientRect().toJSON()}));assert(canvas.width>0);await page.screenshot({path:path.join(out,'embedded-narrow-editor.png')});
 const scrollbox=editor.locator('.v13-canvas-scroll');await scrollbox.scrollIntoViewIfNeeded();const afterScroll=await scrollbox.boundingBox();assert(afterScroll&&afterScroll.y<canvas.scrollbars.y&&afterScroll.y<950);r.scrolledCanvasY=afterScroll.y;await page.screenshot({path:path.join(out,'embedded-narrow-scrolled.png')});
 await page.locator('#portfolio-host').evaluate(el=>el.style.width='890px');
 await page.locator('.pb-sidebar').waitFor();
 const wide=await editor.boundingBox();assert(wide&&wide.width>canvas.width);
 const final=await workspace();assert.deepEqual(JSON.parse(final.payload).pages,dataInitial.pages);
 r.widths=[360,890];r.canvas=canvas;r.wide=wide;r.physicalPagesMatch=true;r.revisionAfter=final.revision;r.errors=errors;assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(out,'embedded-wide-editor.png')});r.status='PASS';

}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse())p.kill('SIGTERM');r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'embedded-results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
