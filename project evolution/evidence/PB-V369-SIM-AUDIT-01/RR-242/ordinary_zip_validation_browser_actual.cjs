'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),out=path.join(lab,'output/RR-242'),seed=fs.realpathSync(process.argv[2]);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');assert(seed.startsWith(path.join(lab,'data')+path.sep));assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const wait=ms=>new Promise(r=>setTimeout(r,ms)), sha=b=>createHash('sha256').update(b).digest('hex');
const r={status:'FAIL',cases:[],notRun:['No attack payloads, security traversal reproducers, or endpoint-exhaustion tests performed.']};let browser,server,page;fs.mkdirSync(out,{recursive:true});
async function get(p){for(let i=0;i<100;i++){try{const r=await fetch(url+p);if(r.ok)return await r.json();}catch{}await wait(100);}throw Error('isolated service not ready '+p);}
const files=walk=>fs.readdirSync(walk,{recursive:true,withFileTypes:true}).filter(i=>i.isFile()).map(i=>{const p=path.join(i.parentPath,i.name);return [path.relative(walk,p),sha(fs.readFileSync(p))];}).sort();
(async()=>{try{
 const data=fs.mkdtempSync(path.join(lab,'data','rr242-ordinary-'));const source=path.dirname(path.dirname(seed));fs.mkdirSync(path.join(data,'database'));fs.cpSync(path.join(source,'assets'),path.join(data,'assets'),{recursive:true});
 const db=path.join(data,'database/Portfolio.db'), copy=new DatabaseSync(seed,{readOnly:true});copy.prepare('VACUUM INTO ?').run(db);copy.close();
 const loc=new DatabaseSync(db);assert.equal(loc.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');loc.close();
 const safeDir=path.join(out,'ordinary-controls');fs.mkdirSync(safeDir,{recursive:true});
 const create=spawnSync('python3',['-c',"from pathlib import Path;import sys,zipfile;p=Path(sys.argv[1]);(p/'ordinary-nonarchive.zip').write_bytes(b'ordinary text');a=zipfile.ZipFile(p/'ordinary-no-project.zip','w');a.writestr('README.txt','A normal archive with no portfolio document.');a.close();a=zipfile.ZipFile(p/'ordinary-invalid-json.zip','w');a.writestr('project.json','{');a.close()",safeDir],{encoding:'utf8',timeout:10000});assert.equal(create.status,0,create.stderr);
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{env:{...process.env,Portfolio__DataRoot:data},cwd:path.join(repo,'server'),stdio:['ignore',log,log]});fs.closeSync(log);
 const health=await get('/api/health');assert.equal(health.databaseProvider,'SQLite');const baseline=await get('/api/v1/workspace'), baselineAssets=files(path.join(data,'assets')), baselineProjects=await get('/api/v1/projects');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1680,height:1050}});page.setDefaultTimeout(45000);
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
  const sidebar=page.locator('.pb-sidebar'), group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();
  await sidebar.locator('[role=menuitem]').filter({hasText:/^پروژه‌ها$/}).click();
 for(const [i,name] of ['ordinary-nonarchive.zip','ordinary-no-project.zip','ordinary-invalid-json.zip'].entries()){
  const input=page.locator('.pb-content button').filter({hasText:/ورود پروژه ZIP/}).first();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),input.click({noWaitAfter:true})]);
  const report=page.waitForResponse(x=>x.request().method()==='POST'&&new URL(x.url()).pathname==='/api/v1/transport/zip/import');
  await chooser.setFiles(path.join(safeDir,name));const ack=await report;assert.equal(ack.status(),400);
  const alert=page.getByRole('dialog',{name:'ورود ZIP تأیید نشد',exact:true});
  await alert.waitFor({timeout:5000});const message=await alert.innerText();
  const now=await get('/api/v1/workspace');assert.deepEqual(now,baseline);assert.deepEqual(await get('/api/v1/projects'),baselineProjects);assert.deepEqual(files(path.join(data,'assets')),baselineAssets);
  const photo='0'+(i+1)+'-actual-ordinary-invalid-archive-result.png';await page.screenshot({path:path.join(out,photo),animations:'disabled'});
  await alert.getByRole('button',{name:'تأیید',exact:true}).click();
  r.cases.push({name,actualHttp:ack.status(),message,workspaceRevisionUnchanged:now.revision,assetBytesUnchanged:true,actualScreenshot:photo});
 }
 const read=new DatabaseSync(db,{readOnly:true});assert.equal(read.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(read.prepare('PRAGMA foreign_key_check').all(),[]);read.close();
 r.status='PASS_ORDINARY_VALIDATION_ONLY';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'current-failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);if(server&&server.exitCode===null&&server.signalCode===null){const x=once(server,'exit');server.kill('SIGTERM');await Promise.race([x,wait(2000)]);}r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
