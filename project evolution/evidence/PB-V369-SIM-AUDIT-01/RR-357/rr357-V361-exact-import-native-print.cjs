'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),ref=path.join(lab,'references/V361'),out=path.join(lab,'output/RR-357',process.argv[2]||'V361-print');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=process.env.Portfolio__DataRoot;assert(data.startsWith(path.join(lab,'data','rr357-')));
const original=path.join(lab,'downloads/Resume3-Office-Live.zip'),digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(digest(fs.readFileSync(original)),'ac97feef45d06394d1e6b3d08890a5d505fe23333e69c2ed486ce20492b98da1');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(ref,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll'), wait=ms=>new Promise(f=>setTimeout(f,ms));
const r={status:'FAIL',pages:[],errors:[]};let browser,page,server;fs.mkdirSync(out,{recursive:true});
(async()=>{try{
 const log=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{cwd:path.join(ref,'server'),env:process.env,stdio:['ignore',log,log]});fs.closeSync(log);
 let health;for(let i=0;i<80;i++){try{const res=await fetch(url+'/api/health');if(res.ok){health=await res.json();break;}}catch{}await wait(100);}
 assert.equal(health.databaseProvider,'SQLite');r.serverHealth={version:health.version,databaseProvider:health.databaseProvider};
 assert.equal(JSON.parse(fs.readFileSync(path.join(ref,'deployment.manifest.json'))).version,'361.0.0');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:2660,height:1450}});page.setDefaultTimeout(30000);
 let requested=0;await page.exposeFunction('rr357NativePrintBridge',()=>{requested++;});await page.addInitScript(()=>{window.print=()=>window.rr357NativePrintBridge();});page.on('pageerror',e=>r.errors.push(e.message));r.nativeDialogs=[];page.on('dialog',async d=>{const msg=d.message(),permit=d.type()==='confirm'&&/هشدار پیش‌بررسی چاپ شناسایی شد/.test(msg);r.nativeDialogs.push({type:d.type(),message:msg,ordinaryPrintWarningAcknowledged:permit});if(permit)await d.accept();else await d.dismiss();});
 await page.goto(url+'/',{waitUntil:'domcontentloaded'});
 const projectAction=page.locator('button[onclick="go(\'v76projects\')"]').filter({visible:true}).first();
 if(!await projectAction.isVisible()){
  const file=page.getByText('فایل',{exact:true}).filter({visible:true}).first();if(await file.count())await file.click({noWaitAfter:true});
 }
 await projectAction.click({noWaitAfter:true});
 const importer=page.locator('button[data-v268-import-zip]').filter({visible:true}).first(), shot=name=>page.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 await importer.waitFor();await shot('00-v361-native-before-import');
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),importer.click({noWaitAfter:true})]);
 const transport=page.waitForResponse(x=>x.request().method()==='POST'&&new URL(x.url()).pathname==='/api/v1/transport/zip/import');
 await chooser.setFiles(original);r.transport=(await transport).status();assert.equal(r.transport,200);
 const link=page.locator('.v223-project-entry').filter({has:page.getByText('NSP Resume 3 - Office Live',{exact:true})}).first();await link.waitFor();
 const opener=link.getByRole('button',{name:'باز کردن',exact:true}).first();
 if(!await opener.isVisible())await link.locator('.v223-project-arrow').click({noWaitAfter:true});
 await shot('01-v361-native-genuine-project-loaded');await opener.click({noWaitAfter:true});
 const editor=page.locator('[data-v13-editor]').filter({visible:true}).first();await editor.waitFor();
 for(const [i,id] of ['nsp-illustrator-page-01','nsp-illustrator-page-02','nsp-illustrator-page-03'].entries()){
  const sel='.v287-page-slot[data-v287-page="'+id+'"]',paper=editor.locator(sel+' > .v287-page-paper').first();
  await paper.waitFor();await paper.evaluate(x=>x.scrollIntoView({block:'center',inline:'center'}));
  await editor.locator(sel+':is([data-v287-active="true"],[data-v287-ready="true"])').first().waitFor();
  const witness=await paper.evaluate(n=>{
   const r=n.getBoundingClientRect(),points=[[8,8],[r.width-8,8],[8,r.height-8],[r.width-8,r.height-8],[r.width/2,r.height/2]];
   return {viewport:[innerWidth,innerHeight],rect:[r.left,r.top,r.right,r.bottom],width:n.style.width,height:n.style.height,text:n.textContent,
      hits:points.map(([x,y])=>{const f=document.elementFromPoint(r.left+x,r.top+y);return f===n||n.contains(f);})};
  });
  assert(witness.hits.every(Boolean));const filename='0'+(i+1)+'-v361-intro-full-frame.png';
  await paper.screenshot({path:path.join(out,filename),animations:'disabled',timeout:60000});
  r.pages.push({id,filename,...witness});
 }
 const menu=editor.locator('.v284-main > summary').first(),printLink=page.locator('[data-v222-print-preview]').filter({visible:true}).first();
 if(!await printLink.isVisible())await menu.click({noWaitAfter:true});
 await printLink.click({noWaitAfter:true});const dialog=page.locator('#v222-print-root');await dialog.waitFor();
 const articles=dialog.locator('article.v13-document[data-v13-page-id]'), ids=await articles.evaluateAll(a=>a.map(x=>x.dataset.v13PageId));
 assert.deepEqual(ids.slice(0,3),r.pages.map(x=>x.id));await shot('04-real-V361-product-print-preview');
 const print=dialog.locator('[data-v222-print-from-preview]');await print.click({noWaitAfter:true});
 const warned=[];for(let i=0;i<300&&requested===0;i++){
  const warn=page.getByText(/هشدار پیش‌بررسی چاپ شناسایی شد/).filter({visible:true}).first();
  if(await warn.count()){const confirm=page.getByRole('dialog',{name:'تأیید عملیات',exact:true});if(await confirm.count()){
    warned.push((await confirm.innerText()).slice(0,500));await shot('05-real-V361-print-preflight-warning');await confirm.getByRole('button',{name:'تأیید',exact:true}).click({noWaitAfter:true});
  }}
  if(!requested)await wait(100);
 }
 assert.equal(requested,1,'native print was reached only after real product preflight');
 const snap=page.locator('body.v37-print-active #v37-print-snapshot');await snap.waitFor({state:'attached'});
 assert.deepEqual(await snap.locator('article.v13-document[data-v13-page-id]').evaluateAll(a=>a.map(x=>x.dataset.v13PageId)),ids);
 await page.pdf({path:path.join(out,'V361-genuine-native-print.pdf'),preferCSSPageSize:true,printBackground:true});
 r.nativePrint={orderedIds:ids,warned};
 await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
 const db=new DatabaseSync(path.join(data,'database/Portfolio.db'),{readOnly:true});assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
 assert.deepEqual(r.errors,[]);r.status='PASS';
}catch(e){r.error=e.stack;process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'failure.png'),animations:'disabled'}).catch(()=>{});}
finally{if(browser)await Promise.race([browser.close(),wait(1500)]);if(server&&server.exitCode===null&&server.signalCode===null){const stop=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([stop.then(()=>true),wait(1500).then(()=>false)]))server.kill('SIGKILL');}
 r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,pages:r.pages.map(p=>p.id),error:r.error}));}})();
