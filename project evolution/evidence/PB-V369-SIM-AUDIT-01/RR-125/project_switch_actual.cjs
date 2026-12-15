'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto'),zlib=require('node:zlib');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-125');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let browser,server,page;
fs.mkdirSync(out,{recursive:true});
function pg(seed){
 const w=160,h=96,header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
 const bytes=Buffer.alloc((3*w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*(3*w+1)+1+x*3,on=(Math.floor(x/20)+Math.floor(y/16))%2;
  bytes.set(on?[38+seed,124,186]:[236,166+seed,45],p);
 }
 const chunk=(name,value)=>{const a=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);
  len.writeUInt32BE(value.length);crc.writeUInt32BE(zlib.crc32(Buffer.concat([a,value]))>>>0);
  return Buffer.concat([len,a,value,crc]);};
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr125-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));
  const file=path.join(data,'database','Portfolio.db');
  const src=new DatabaseSync(seed,{readOnly:true});src.prepare('VACUUM INTO ?').run(file);src.close();
  const db=new DatabaseSync(file);
  assert.equal(db.prepare("PRAGMA journal_mode=WAL").get().journal_mode,"wal");
  const old=JSON.parse(db.prepare('SELECT Payload FROM PB_Workspace WHERE Id=1').get().Payload);
  let expected;
  if(mode==='empty'){
   Object.assign(old,{projectRegistryEmpty:true,projectWorkspaces:[],portfolios:[],pages:[],templates:[],activePortfolioId:null});
   db.exec('PRAGMA foreign_keys=ON; BEGIN; DELETE FROM PB_Page; DELETE FROM PB_Portfolio; DELETE FROM PB_Project;');db.prepare('UPDATE PB_Workspace SET Payload=? WHERE Id=1').run(JSON.stringify(old));db.exec('COMMIT;');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);expected=[0,0,0,0];
  }else{
   assert.notEqual(old.projectRegistryEmpty,true);assert.equal(count(old.projectWorkspaces),1);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],2);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const [A,B]=projects;assert(A&&B&&A.id!==B.id);
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  const dataA=pg(13),dataB=pg(19),hashA=sha(dataA),hashB=sha(dataB);
  for(const [p,bytes] of [[A,dataA],[B,dataB]]){
   const f=new FormData();f.append('projectId',p.id);f.append('file',new Blob([bytes],{type:'image/png'}),'rr125-synthetic.png');
   const r=await fetch(url+'/api/v1/assets',{method:'POST',headers:{'X-NSP-Write':'1'},body:f});assert.equal(r.status,200);
  }
  const root=JSON.parse(initial.payload);
  const scope=(id,q)=>q.activeWorkspaceId===id?q:q.projectWorkspaces.find(p=>p.id===id)?.data;
  for(const [p,hash,k,bytes] of [[A,hashA,1,dataA],[B,hashB,2,dataB]]){
   const q=scope(p.id,root);const doc=q.portfolios[0].pages[0];assert(doc.id);
   const text={id:crypto.randomUUID(),type:'text',name:'RR125 layout '+k,text:'RR125 layout '+k,x:30*k,y:40*k,w:180,h:45,fontSize:24,color:k===1?'#135fca':'#9b321d',visible:true};
   const image={id:crypto.randomUUID(),type:'image',name:'RR125 image '+k,src:'data:image/png;base64,'+bytes.toString('base64'),x:45*k,y:160*k,w:160,h:96,visible:true};
   doc.title='RR125 page '+k;doc.image='/api/v1/assets/'+hash;doc.visualObjects=[text,image];if(Array.isArray(q.pages))q.pages=q.pages.map(x=>x.id===doc.id?doc:x);
  }
  const prepared=await fetch(url+'/api/v1/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify({expectedRevision:initial.revision,payload:JSON.stringify(root)})});
  if(!prepared.ok)throw Error('Fixture write '+prepared.status+' '+await prepared.text());
  await page.reload({waitUntil:'domcontentloaded'});
  const head=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});
  const goProjects=async()=>{
   if(await head.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});
   if(await dash.isVisible()){await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();}
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await head.waitFor();
  };
  await goProjects();
  const row=id=>page.locator('.pb-content tr[data-row-key="'+id+'"]');
  const openControl=async id=>{const project=row(id),exp=project.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();return project.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/});};
  const show=async(id,k,digest)=>{
   await goProjects();
   await (await openControl(id)).click();
   const canvas=page.locator('.pb-content [data-v13-editor] [data-v13-canvas-host]').first();await canvas.waitFor();
   await canvas.getByText('RR125 layout '+k,{exact:true}).waitFor();
   const png=canvas.locator('img[src^="data:image/png"]').first();await png.waitFor();assert(await png.evaluate(x=>x.complete&&x.naturalWidth===160));const uri=await png.getAttribute('src');assert.equal(sha(Buffer.from(uri.split(',')[1],'base64')),digest);
   const active=JSON.parse((await json('/api/v1/workspace')).payload);assert.equal(active.activeWorkspaceId,id);
   assert.equal(await canvas.getByText('RR125 layout '+(k===1?2:1),{exact:true}).count(),0);
   await page.screenshot({path:path.join(out,'active-project-'+k+'-'+(r.screens.length+1)+'.png')});
   r.screens.push({id,k,digest,active:active.activeWorkspaceId});
  };
  r.screens=[];await show(A.id,1,hashA);await goProjects();
  const nextButton=await openControl(B.id), box=await nextButton.boundingBox();assert(box);
  await row(A.id).locator('button').filter({hasText:/^نام$/}).click();
  const dialog=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await dialog.getByRole('textbox').fill('RR125 updated A only');
  let unlock,arrive;const pending=new Promise(r=>{unlock=r}),seen=new Promise(r=>{arrive=r});
  let matches=0;
  const intercept=async route=>{if(route.request().method()==='PUT'){matches++;arrive();await pending;}await route.continue();};
  await page.route('**/api/v1/workspace',intercept);
  const response=page.waitForResponse(re=>re.request().method()==='PUT'&&new URL(re.url()).pathname==='/api/v1/workspace');
  await dialog.getByRole('button',{name:'تأیید',exact:true}).click();await Promise.race([seen,wait(5000).then(()=>{throw Error('No delayed rename');})]);
  try{
   const held=await json('/api/v1/workspace'), active=JSON.parse(held.payload);assert.equal(active.activeWorkspaceId,A.id);
   await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
   const afterClick=await json('/api/v1/workspace');assert.deepEqual([afterClick.revision,afterClick.payload],[held.revision,held.payload]);
   assert.equal(matches,1);r.pendingSwitchRejected=true;
   await page.screenshot({path:path.join(out,'pending-save-blocked-cross-project.png')});
  }finally{unlock();}
  assert.equal((await response).status(),200);await page.unroute('**/api/v1/workspace',intercept);
  await show(B.id,2,hashB);await show(A.id,1,hashA);await show(B.id,2,hashB);
  const end=JSON.parse((await json('/api/v1/workspace')).payload);assert.equal(end.activeWorkspaceId,B.id);assert.equal(scope(A.id,end).portfolios[0].pages[0].image,'/api/v1/assets/'+hashA);assert.equal(scope(B.id,end).portfolios[0].pages[0].image,'/api/v1/assets/'+hashB);
  r.resolved=true;
  assert.deepEqual(errors,[]);await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
