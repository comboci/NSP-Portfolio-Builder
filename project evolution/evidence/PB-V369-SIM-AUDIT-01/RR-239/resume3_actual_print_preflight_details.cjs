'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),root=path.join(lab,'output/RR-239/standalone-preflight-details');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const args=process.argv.slice(2);assert.equal(args.length,1);
const cases=['standard-43'].map((name,i)=>({name,seed:fs.realpathSync(args[i]),expected:i===0?43:15}));
for(const c of cases)assert(c.seed.startsWith(path.join(lab,'data')+path.sep)&&c.seed.endsWith('/database/Portfolio.db'));
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,oi='http://127.0.0.1:'+process.env.PB_OFFICE_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const f=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'))).office.oracle;
const wait=ms=>new Promise(r=>setTimeout(r,ms)),sha=b=>createHash('sha256').update(b).digest('hex');
const result={status:'FAIL',cases:[]};let server,office,browser,page;
const mode=path.join(lab,'data/office-fixture/mode.json'), backup=fs.existsSync(mode)?fs.readFileSync(mode):null;
fs.mkdirSync(root,{recursive:true});
async function close(child){if(!child||child.exitCode!==null||child.signalCode!==null)return;const exited=once(child,'exit');child.kill('SIGTERM');if(!await Promise.race([exited.then(()=>true),wait(2000).then(()=>false)])){child.kill('SIGKILL');await exited;}}
async function json(origin,p){for(let i=0;i<120;i++){try{const r=await fetch(origin+p);if(r.ok)return r.json();}catch{}await wait(100);}throw Error('No response from isolated '+p);}
function tool(cmd,args){const r=spawnSync(cmd,args,{encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});assert.equal(r.status,0,r.stderr||String(r.error));return r.stdout;}
(async()=>{try{
 fs.rmSync(mode,{force:true});const so=fs.openSync(path.join(root,'office-status.log'),'w');office=spawn('python3',[path.join(repo,'server/tests/PB-V369-SIM-AUDIT-01/office_fixture.py')],{stdio:['ignore',so,so],env:process.env});fs.closeSync(so);
 for(let i=0;i<100;i++){try{if((await fetch(oi+'/api/v1/auth/me')).status===401)break;}catch{}await wait(80);}
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const c of cases){
  const a=path.join(root,c.name), data=fs.mkdtempSync(path.join(lab,'data','rr239-'+c.name+'-'));fs.mkdirSync(a,{recursive:true});fs.mkdirSync(path.join(data,'database'));
  const seedRoot=path.dirname(path.dirname(c.seed));const db=path.join(data,'database/Portfolio.db');
  const originHash=sha(fs.readFileSync(c.seed));const s=new DatabaseSync(c.seed,{readOnly:true});s.prepare('VACUUM INTO ?').run(db);s.close();const prepared=new DatabaseSync(db);assert.equal(prepared.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');assert.equal(prepared.prepare('PRAGMA integrity_check').get().integrity_check,'ok');prepared.close();
  for(const sub of ['assets','office-connection']){
   const source=path.join(seedRoot,sub);assert(fs.realpathSync(source).startsWith(seedRoot+path.sep));fs.cpSync(source,path.join(data,sub),{recursive:true});
  }
  const receipt={case:c.name,expected:c.expected};result.cases.push(receipt);
  const log=fs.openSync(path.join(a,'kestrel.log'),'w');server=spawn('dotnet',[dll],{cwd:path.join(repo,'server'),env:{...process.env,Portfolio__DataRoot:data},stdio:['ignore',log,log]});fs.closeSync(log);
  const health=await json(url,'/api/health');assert.equal(health.databaseProvider,'SQLite');assert.equal(health.version,'399.0.0');
  const ack=await json(url,'/api/v1/workspace'), pre=JSON.parse(ack.payload), pf=pre.portfolios.find(p=>p.id===pre.activePortfolioId);
  assert.equal(pf.pages.length,c.expected);const ctx=pf.nspDataControls.find(x=>x.type==='hotelContext');
  const expected=f[c.name==='standard-43'?'eligible_ids':c.name==='five-star-15'?'five_star_ids':'three_star_ids'].map(String);assert.deepEqual(ctx.snapshot.records.map(x=>String(x.projectId)),expected);
  const bc=await browser.newContext({locale:'fa-IR',viewport:{width:2660,height:1450},serviceWorkers:'block'});page=await bc.newPage();page.setDefaultTimeout(90000);
  let requested=0;await page.exposeFunction('rr239NativePrintBridge',()=>{requested++;});await page.addInitScript(()=>{window.print=()=>window.rr239NativePrintBridge();});
  const shot=label=>page.screenshot({path:path.join(a,label+'.png'),animations:'disabled'});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
  const side=page.locator('.pb-sidebar'), g=side.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await g.getAttribute('aria-expanded')!=='true')await g.click();
  await side.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
  const row=page.locator('.pb-content tr[data-row-key="'+pre.activeWorkspaceId+'"]'),ex=row.locator('button.ant-table-row-expand-icon');if(await ex.getAttribute('aria-expanded')!=='true')await ex.click();
  await row.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click({noWaitAfter:true});
  const editor=page.locator('[data-v13-editor]').first();await editor.waitFor();
  let preview=page.getByRole('button',{name:'پیش‌نمایش PDF همهٔ صفحات',exact:true}).filter({visible:true}).first();
  if(!await preview.isVisible()){const summary=editor.locator('.v284-main > summary').first();await summary.click({noWaitAfter:true});}
  await preview.click({noWaitAfter:true});
  const dialog=page.getByRole('dialog').filter({visible:true}).last(), docs=dialog.locator('article.v13-document[data-v13-page-id]');
  await docs.first().waitFor();const docIds=await docs.evaluateAll(xs=>xs.map(x=>x.dataset.v13PageId));assert.deepEqual(docIds,pf.pages.map(p=>p.id));await shot('01-real-complete-print-preview');
  const preflight=dialog.getByRole('button',{name:'پیش‌بررسی',exact:true}).first();
  await preflight.click({noWaitAfter:true});
  const output=dialog.locator('[data-ge10-print-report]').first();await output.locator('strong').first().waitFor();
  const issues=await output.evaluate(n=>({summary:n.querySelector('strong')?.textContent,shown:[...n.querySelectorAll('li')].map(x=>x.textContent),help:[...n.querySelectorAll('p')].map(x=>x.textContent)}));
  assert(issues.summary);assert.equal(requested,0);await shot('02-real-native-preflight-detail-report');
  Object.assign(receipt,{issues, actualPreviewPages:docIds.length, noPrintInvoked:true});
  await bc.close();page=null;await close(server);server=null;
 }
 result.status='PASS';
}catch(e){result.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(root,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);await close(server);await close(office);if(backup)fs.writeFileSync(mode,backup);else fs.rmSync(mode,{force:true});result.utc=new Date().toISOString();fs.writeFileSync(path.join(root,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));}})();
