'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),crypto=require('node:crypto'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-238/V399');
const url='http://127.0.0.1:'+process.env.PB_APP_PORT,dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const seed=fs.realpathSync(process.argv[2]);assert(seed.startsWith(path.join(lab,'data')+path.sep));
const wait=ms=>new Promise(r=>setTimeout(r,ms));const r={status:'FAIL',cases:[]};let exported,sourceInfo;let browser,server,page;
fs.mkdirSync(out,{recursive:true});
async function stop(){if(!server||server.exitCode!==null||server.signalCode!==null)return;const x=once(server,'exit');server.kill('SIGTERM');if(!await Promise.race([x.then(()=>true),wait(1500).then(()=>false)])){server.kill('SIGKILL');await x;}}
async function json(route){for(let i=0;i<80;i++){try{const p=await fetch(url+route);if(p.ok)return p.json();}catch{}await wait(100);}throw Error('Not ready '+route);}
const count=q=>Array.isArray(q)?q.length:0;
(async()=>{try{
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['populated']){
  const data=fs.mkdtempSync(path.join(lab,'data','rr238-current-'+mode+'-'));fs.mkdirSync(path.join(data,'database'));fs.mkdirSync(path.join(data,'assets'));fs.cpSync(path.join(path.dirname(path.dirname(seed)),'assets'),path.join(data,'assets'),{recursive:true});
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
   assert.equal(old.projectRegistryEmpty,false);assert.equal(count(old.projectWorkspaces),3);
   const p=[old,...old.projectWorkspaces.map(x=>x.data)];const portfolios=p.flatMap(x=>x?.portfolios||[]);
   expected=[p.length,portfolios.length,portfolios.reduce((n,x)=>n+count(x.pages),0),count(old.templates)];assert.equal(expected[0],4);
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
  const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
  const f=fs.openSync(path.join(out,mode+'-kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')});fs.closeSync(f);
  const health=await json('/api/health');assert.equal(health.databaseProvider,'SQLite');
  const projects=await json('/api/v1/projects');const initial=await json('/api/v1/workspace');
  assert.equal(projects.length,expected[0]);
  const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:2660,height:1450},serviceWorkers:'block',acceptDownloads:true});page=await ctx.newPage();page.setDefaultTimeout(30000);
  const errors=[],network=[];r.network=network;r.browserErrors=errors;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',x=>{const p=new URL(x.url());if(p.origin===url)network.push([x.request().method(),p.pathname,x.status()]);});
  await page.goto(url+'/',{waitUntil:'domcontentloaded'});
  await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await page.locator('.pb-statistics .ant-statistic-content-value').first().waitFor();
  const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
  const parseZip=file=>{
   const cmd=spawnSync('python3',['-c',"import sys,zipfile,json,hashlib; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; n=z.namelist(); p=next(x for x in n if x.lower().endswith('.json') and not x.startswith('Image/')); j=json.loads(z.read(p)); print(json.dumps({'entries':n,'project':j,'images':{x:hashlib.sha256(z.read(x)).hexdigest() for x in n if x.startswith('Image/') and not x.endswith('/') }},ensure_ascii=False))",file],{encoding:'utf8',timeout:8000,maxBuffer:8*1024*1024});
   assert.equal(cmd.status,0,String(cmd.error||cmd.stderr));return JSON.parse(cmd.stdout);
  };
  const go=async()=>{
   const h=page.getByRole('heading',{name:'پروژه‌ها و پورتفولیوها',exact:true});if(await h.isVisible())return;
   const dash=page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true});if(await dash.isVisible())await page.locator('.pb-content button').filter({hasText:'پروژه‌ها و پورتفولیوها'}).click();
   else{const sidebar=page.locator('.pb-sidebar');const group=sidebar.locator('.ant-menu-submenu-title').filter({hasText:/^فایل$/});if(await group.getAttribute('aria-expanded')!=='true')await group.click();await sidebar.locator('[role=menuitem]:not(.ant-menu-submenu-title)').filter({hasText:/^پروژه‌ها$/}).click();}
   await h.waitFor();
  };
  await go();
  const original=path.join(lab,'downloads/Resume3-Office-Live.zip');
  assert.equal(fs.statSync(original).size,662600);
  const checksum=sha(fs.readFileSync(original));assert.equal(checksum,'ac97feef45d06394d1e6b3d08890a5d505fe23333e69c2ed486ce20492b98da1');
  const portable=parseZip(original), sourceProject=portable.project.project;
  assert.equal(portable.project.appVersion,361);assert.equal(portable.project.kind,'NSP-Project-Backup');
  const oldPF=sourceProject.data.portfolios.find(p=>p.nspDataProfiles?.length), [profile]=oldPF.nspDataProfiles;
  const oldControl=oldPF.nspDataControls.find(c=>c.sourceProfileId===profile.id);assert(oldControl);
  const shot=async label=>page.screenshot({path:path.join(out,label+'.png'),animations:'disabled'});
  const raw=new DatabaseSync(file,{readOnly:true}), stored=raw.prepare('SELECT Revision,Payload FROM PB_Workspace').get(), m=JSON.parse(stored.Payload);
  const p=[m,...m.projectWorkspaces.map(x=>x.data)].flatMap(x=>x.portfolios).find(p=>p.id===oldPF.id), wid=raw.prepare('SELECT ProjectId FROM PB_Portfolio WHERE Id=?').get(oldPF.id)?.ProjectId;
  assert(p);assert.equal(p.pages.length,4);
  const registered=JSON.parse(fs.readFileSync(path.join(repo,'project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json'))).real_resume3;
  assert.deepEqual(registered.authored_pages,p.pages.map(pg=>({title:pg.title,object_count:pg.visualObjects.length})));
  const hasView=pg=>pg.visualObjects.some(o=>o.nspBase==='hotelView');
  assert.deepEqual(p.pages.map(hasView),[false,false,false,true]);assert(p.pages[3].visualObjects.some(o=>o.nspBase==='hotelView'&&o.hotelContextId===oldControl.id&&o.nspOptions.paginate));
  const mf=new Map(m.globalImageLibrary.map(a=>[a.id,a]));
  function verify(originalId,newId){
    const orig=portable.project.publicImages.find(a=>a.id===originalId),dest=mf.get(newId);assert(orig&&dest);
    const member='Image/'+path.basename(orig.path),wanted=portable.images[member];assert.equal(dest.src?.['$nspStoredImageV3'],wanted,member+' exact SQLite link');assert.equal(dest.repositorySource?.sourceHash,wanted);assert.equal(dest.repositorySource?.runtimeHash,wanted);
    assert.deepEqual([dest.width,dest.height,dest.type],[orig.width,orig.height,orig.type]);
    const sql=raw.prepare('SELECT Bytes,MediaType FROM PB_Asset WHERE Sha256=?').get(wanted);assert(sql);
    assert.equal(sql.Bytes,orig.size);assert.equal(sql.MediaType,orig.type);return {member,sha256:wanted,newId,width:dest.width,height:dest.height};
  }
  const geo=['id','type','x','y','w','h','rotation'];r.pages=[];r.photos=[];r.logos=[];
  for(let i=0;i<4;i++){
    const before=oldPF.pages[i],after=p.pages[i];assert.equal(after.id,before.id);
    assert.deepEqual(after.pageStyleOverrides,before.pageStyleOverrides);assert.deepEqual(after.objectOrder,before.objectOrder);assert.deepEqual(after.layerOrder,before.layerOrder);
    const metrics=pg=>pg.visualObjects.map(o=>geo.map(k=>o[k]??null));assert.deepEqual(metrics(after),metrics(before));
    r.pages.push({id:after.id,title:after.title,count:after.visualObjects.length,geometry:after.pageStyleOverrides,metricSha256:sha(JSON.stringify(metrics(after)))});
    before.visualObjects.forEach((o,k)=>{if(o.type==='image'&&o.assetId)r.photos.push(verify(o.assetId,after.visualObjects[k].assetId));});
  }
  const oldSystems=oldPF.nspDataControls.find(c=>c.type==='systems'),newSystems=p.nspDataControls.find(c=>c.type==='systems');assert.equal(oldSystems.id,newSystems.id);
  for(let i=0;i<2;i++){const a=oldSystems.entries[i],b=newSystems.entries[i];assert.deepEqual([a.id,a.name,a.nameFa,a.nameEn],[b.id,b.name,b.nameFa,b.nameEn]);r.logos.push({role:b.name,...verify(a.assetId,b.assetId)});}
  assert.equal(r.photos.length,3);assert.equal(r.logos.length,2);assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(raw.prepare('PRAGMA integrity_check').get().integrity_check,'ok');raw.close();r.physicalRevision=stored.Revision;
  const pr=page.locator('.pb-content tr[data-row-key="'+wid+'"]'),exp=pr.locator('button.ant-table-row-expand-icon');if(await exp.getAttribute('aria-expanded')!=='true')await exp.click();
  await pr.locator('xpath=following-sibling::tr[1]').locator('button').filter({hasText:/^باز کردن$/}).first().click({noWaitAfter:true});
  const editor=page.locator('.pb-content [data-v13-editor]').first();await editor.waitFor({timeout:30000});
  for(const [i,s] of r.pages.slice(0,3).entries()){
    const sel='.v287-page-slot[data-v287-page="'+s.id+'"]',slot=editor.locator(sel).first();
    const paper=slot.locator(':scope>.v287-page-paper');await paper.waitFor();await paper.evaluate(n=>n.scrollIntoView({block:'center',inline:'center'}));
    await editor.locator(sel+':is([data-v287-active="true"],[data-v287-ready="true"])').first().waitFor();
    s.render=await paper.evaluate(n=>({cssWidth:n.style.width,cssHeight:n.style.height,display:getComputedStyle(n).display,active:n.parentElement.dataset.v287Active,ready:n.parentElement.dataset.v287Ready,renderedObjects:n.querySelectorAll('[data-v13-object-id]').length,htmlImages:[...n.querySelectorAll('img')].map(i=>[i.naturalWidth,i.naturalHeight])}));
    assert(parseFloat(s.render.cssWidth)>0&&parseFloat(s.render.cssHeight)>0);assert(s.render.renderedObjects>0);
    const layout=await paper.evaluate(n=>{
      const r=n.getBoundingClientRect(),rt=n.getRootNode(), pts=[[8,8],[r.width-8,8],[8,r.height-8],[r.width-8,r.height-8],[r.width/2,r.height/2]];
      return {text:n.textContent,rect:[r.left,r.top,r.right,r.bottom],viewport:[innerWidth,innerHeight],hits:pts.map(([x,y])=>{const e=rt.elementFromPoint(r.left+x,r.top+y);return e===n||n.contains(e);})};
    });
    assert(layout.hits.every(Boolean));s.render.layout=layout;
    const file='0'+(i+1)+'-v399-intro-full-frame.png';await paper.screenshot({path:path.join(out,file),animations:'disabled',timeout:60000});s.filename=file;
  }
  r.browserErrors=errors;assert(!errors.some(e=>/uncaught|TypeError|ReferenceError/i.test(e)));
  await ctx.close();page=null;await stop();

 }r.status='PASS';
}catch(e){r.error=e.stack.slice(0,1200);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'dashboard-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);await stop();r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
