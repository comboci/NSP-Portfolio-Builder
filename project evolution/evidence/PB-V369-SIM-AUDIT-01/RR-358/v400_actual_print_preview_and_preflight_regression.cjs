'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),root=path.join(lab,'output/RR-358-v400');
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
  const health=await json(url,'/api/health');assert.equal(health.databaseProvider,'SQLite');assert.equal(health.version,'400.0.0');
  const ack=await json(url,'/api/v1/workspace'), pre=JSON.parse(ack.payload), pf=pre.portfolios.find(p=>p.id===pre.activePortfolioId);
  assert.equal(pf.pages.length,c.expected);const ctx=pf.nspDataControls.find(x=>x.type==='hotelContext');
  const expected=f[c.name==='standard-43'?'eligible_ids':c.name==='five-star-15'?'five_star_ids':'three_star_ids'].map(String);assert.deepEqual(ctx.snapshot.records.map(x=>String(x.projectId)),expected);
  const bc=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:1050},serviceWorkers:'block'});page=await bc.newPage();page.setDefaultTimeout(90000);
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
  const scroll=dialog.locator('.pb-print-preview-pages').first();await scroll.waitFor();
  const measure=()=>scroll.evaluate(n=>{const p=n.querySelector('article'), a=n.getBoundingClientRect(),b=p.getBoundingClientRect();return {client:n.clientWidth,scroll:n.scrollWidth,x:n.scrollLeft,left:a.left,right:a.right,paperLeft:b.left,paperRight:b.right,paperWidth:b.width,trackWidth:n.firstElementChild?.getBoundingClientRect().width};});
  const desktop=await measure();receipt.desktop=desktop;assert(desktop.paperWidth>=1190&&desktop.paperLeft>=desktop.left-1&&desktop.paperRight<=desktop.right+1,JSON.stringify(desktop));
  await page.setViewportSize({width:520,height:950});
  const narrowStart=await measure();receipt.narrowStart=narrowStart;assert(narrowStart.scroll>narrowStart.client,JSON.stringify(narrowStart));await scroll.focus();assert.equal(await scroll.evaluate(n=>n===n.getRootNode().activeElement),true);
  const box=await scroll.boundingBox();assert(box);await page.mouse.move(box.x+box.width/2,box.y+80);await page.mouse.wheel(900,0);
  const endAt=Date.now()+5000;let narrowEnd;do{narrowEnd=await measure();if(narrowEnd.x>100)break;await wait(70);}while(Date.now()<endAt);
  receipt.narrowEnd=narrowEnd;assert(narrowEnd.x>100&&narrowEnd.paperRight<=narrowEnd.right+2,JSON.stringify(narrowEnd));await shot('02a-actual-narrow-preview-scroll-reaches-right-paper-edge');
  await page.setViewportSize({width:1440,height:1050});
  const preflight=dialog.getByRole('button',{name:'پیش‌بررسی',exact:true}).first(); await preflight.focus();await preflight.press('Enter');
  const visibleReport=dialog.getByText(/^\d+ خطا، \d+ هشدار$/).filter({visible:true}).last();await visibleReport.waitFor();
  const checked=(await visibleReport.innerText()).trim();assert.match(checked,/^0 خطا، 271 هشدار$/);receipt.standalonePreflightChecked=checked;
  receipt.responsivePreview={desktop,narrowStart,narrowEnd};assert.equal(requested,0);await shot('02b-real-standalone-preflight-no-mismatched-page-error');
  const print=dialog.getByRole('button',{name:/چاپ\s*\/\s*PDF/}).filter({visible:true}).first();
  try{await print.click({noWaitAfter:true,timeout:8000});}catch{await print.press('Enter');}
  const warns=[];for(let i=0;i<200&&requested===0;i++){
   const detail=page.locator('#v82-preflight-results').first();
   if(!receipt.visiblePreflightDetails&&await detail.count())receipt.visiblePreflightDetails=await detail.innerText().catch(()=>null);
   const warning=page.getByText(/هشدار پیش‌بررسی چاپ شناسایی شد/).filter({visible:true}).first();
   if(await warning.count()){const modal=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});if(await modal.count()){warns.push(await modal.innerText());await shot('02-real-print-preflight-warning');await modal.getByRole('button',{name:'تأیید',exact:true}).click({noWaitAfter:true});}}
   if(requested===0)await wait(100);
  }
  assert.equal(requested,1,'native printing only after actual product preflight');receipt.preflightWarnings=warns;assert(warns.some(w=>w.includes('271 هشدار')),'actual print and inspected snapshot warning counts agree');
  const snapshot=page.locator('body.v37-print-active .pb-standalone-print#v37-print-snapshot');
  await snapshot.waitFor({state:'attached'});assert.deepEqual(await snapshot.locator('article.v13-document[data-v13-page-id]').evaluateAll(xs=>xs.map(x=>x.dataset.v13PageId)),docIds);
  const pdf=path.join(a,'Resume3-'+c.name+'.pdf');await page.pdf({path:pdf,preferCSSPageSize:true,printBackground:true});await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
  const info=tool('pdfinfo',['-f','1','-l',String(c.expected),'-box',pdf]);
  fs.writeFileSync(path.join(a,'poppler-pages-and-metrics.txt'),info);assert.equal(Number(info.match(/^Pages:\s+(\d+)/m)?.[1]),c.expected);
  const sizes=[...info.matchAll(/^Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/gm)].map(m=>[Number(m[1]),Number(m[2])]);
  assert.equal(sizes.length,c.expected);for(const [w,h] of sizes){assert(Math.abs(w-841.89)<2&&Math.abs(h-595.28)<2,JSON.stringify([w,h]));}
  const text=tool('pdftotext',['-layout',pdf,'-']).split('\f');
  const matches=[];
  for(let i=0;i<expected.length;i++){const number=String(Number(expected[i])-1000).padStart(2,'0'), re=new RegExp('QA\\s+HOTEL\\s+'+number+'(?!\\d)','i');
   assert(re.test(text[3+i]||''),'exact printable hotel '+expected[i]);matches.push(expected[i]);}
  const tiny=path.join(a,'blank-probe');
  tool('pdftoppm',['-r','25',pdf,tiny]);
  const pnm=fs.readdirSync(a).filter(n=>/^blank-probe-[0-9]+\.ppm$/.test(n)).sort((a,b)=>Number(a.match(/[0-9]+/)[0])-Number(b.match(/[0-9]+/)[0]));
  assert.equal(pnm.length,c.expected);
  const visibleInk=pnm.map(name=>{
    const raw=fs.readFileSync(path.join(a,name)), m=raw.subarray(0,100).toString('latin1').match(/^P6\s+(\d+)\s+(\d+)\s+255\s/);assert(m);
    const w=Number(m[1]),h=Number(m[2]); assert.equal(raw.length-m[0].length,w*h*3);
    let count=0;for(let i=m[0].length;i<raw.length;i+=3)if(Math.min(raw[i],raw[i+1],raw[i+2])<238)count++;
    assert(count>w*h*0.003,name+' has nontrivial visible ink');return {page:Number(name.match(/[0-9]+/)[0]),inkPixels:count,width:w,height:h};
  });
  fs.writeFileSync(path.join(a,'poppler-all-page-ink-proof.json'),JSON.stringify(visibleInk,null,2)+'\n');
  const fonts=tool('pdffonts',[pdf]);fs.writeFileSync(path.join(a,'poppler-fonts.txt'),fonts);
  for(const i of [1,2,3,4,Math.min(6,c.expected),c.expected])tool('pdftoppm',['-f',String(i),'-l',String(i),'-r','90','-png','-singlefile',pdf,path.join(a,'pdf-page-'+String(i).padStart(2,'0'))]);
  assert.equal(sha(fs.readFileSync(c.seed)),originHash);
  Object.assign(receipt,{nativeBridgeConfirmed:true,pdfPages:c.expected,physicalPdfPoints:sizes,exactHotelOrder:matches,allPagesHaveVisibleInk:visibleInk.length,unchangedSourceDatabase:true,pdfSha256:sha(fs.readFileSync(pdf)),pdfBytes:fs.statSync(pdf).size});
  await bc.close();page=null;await close(server);server=null;
 }
 result.status='PASS';
}catch(e){result.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(root,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);await close(server);await close(office);if(backup)fs.writeFileSync(mode,backup);else fs.rmSync(mode,{force:true});result.utc=new Date().toISOString();fs.writeFileSync(path.join(root,'results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));}})();
