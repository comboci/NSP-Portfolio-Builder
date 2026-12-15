'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require(process.env.PB_PLAYWRIGHT_MODULE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output','RR-108');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT,bin=path.join(repo,'server/bin/Release/net10.0'),dll=path.join(bin,'NSP.Portfolio.Server.dll');
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.equal(process.env.Portfolio__DatabaseProvider,'SQLite');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
fs.mkdirSync(out,{recursive:true});
const data=fs.mkdtempSync(path.join(lab,'data','rr108-local-account-'));
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'false'};
const secret=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/hasher\.HashPassword\("admin","([^"]+)"\)/)?.[1];assert(secret);
const ver=JSON.parse(fs.readFileSync(path.join(repo,'deployment.manifest.json'))).version;
const receipt={scope:'actual V371 release assets / protected synthetic image / localhost account',assets:[]};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
let browser,server,page;
function pg(){
 const w=160,h=96,header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
 const bytes=Buffer.alloc((3*w+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*(3*w+1)+1+x*3,on=(Math.floor(x/20)+Math.floor(y/16))%2;
  bytes.set(on?[38,124,186]:[236,166,45],p);
 }
 const chunk=(name,value)=>{const a=Buffer.from(name),len=Buffer.alloc(4),crc=Buffer.alloc(4);
  len.writeUInt32BE(value.length);crc.writeUInt32BE(zlib.crc32(Buffer.concat([a,value]))>>>0);
  return Buffer.concat([len,a,value,crc]);};
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}
async function stop() {
 if(!server||server.exitCode!==null||server.signalCode!==null)return;
 const exit=once(server,'exit');server.kill('SIGTERM');
 if(!await Promise.race([exit.then(()=>true),wait(2000).then(()=>false)])){server.kill('SIGKILL');await exit;}
}
(async()=>{try{
 const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
 assert.equal(init.status,0,init.stderr);
 const file=fs.openSync(path.join(out,'kestrel.log'),'w');server=spawn('dotnet',[dll],{env,stdio:['ignore',file,file],cwd:path.join(repo,'server')});fs.closeSync(file);
 for(let i=0;i<80;i++){try{const r=await fetch(app+'/api/health');if(r.ok){receipt.health=await r.json();break}}catch{}await wait(100);}
 assert.equal(receipt.health?.version,ver);assert.equal(receipt.health?.databaseProvider,'SQLite');
 const map=fs.readFileSync(path.join(bin,'EditorSource','maps','iran-provinces.vector.json')), mapRoute='/editor-static-'+sha(map)+'.json';
 const files=[['/portfolio-ui/portfolio-account.js','EditorSource/frontend/portfolio-account.js',true],
   ['/portfolio-ui/portfolio-app.js','EditorSource/frontend/portfolio-app.js',false],
   ['/portfolio-ui/portfolio-module.js','EditorSource/frontend/portfolio-module.js',false],
   [mapRoute,'EditorSource/maps/iran-provinces.vector.json',false]];
 function tag(hash){return 'W/"'+hash+'"';}
 for(const [route,pathRel,publicRelease] of files){
  const expected=sha(fs.readFileSync(path.join(bin,pathRel)));
  const before=await fetch(app+route);assert.equal(before.status,publicRelease?200:401);
  if(publicRelease){
   assert.equal(sha(Buffer.from(await before.arrayBuffer())),expected);
   assert.equal(before.headers.get('etag'),tag(expected));
  }
  receipt.assets.push({route,expected,publicRelease,unauthenticatedStatus:before.status});
 }
 assert.equal((await fetch(app+'/api/v1/workspace')).status,401);
 const image=pg(), imageSha=sha(image), imageUrl='/api/v1/assets/'+imageSha;
 assert.equal((await fetch(app+imageUrl)).status,401);
 browser=await chromium.launch({executablePath:path.join(lab,'tools','chrome-headless-shell-linux64','chrome-headless-shell'),headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const ctx=await browser.newContext({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page=await ctx.newPage();
 await page.goto(app+'/login',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'ورود به پورتفولیو',exact:true}).waitFor({state:'visible',timeout:10000});
 await page.screenshot({path:path.join(out,'RR-108-V371-public-login.png'),fullPage:true});
 await page.getByLabel('نام کاربری',{exact:true}).fill('admin');
 await page.getByLabel('رمز عبور',{exact:true}).fill(secret);
 await page.getByRole('button',{name:'ورود',exact:true}).click();
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor({state:'visible',timeout:10000});
 const w=await ctx.request.get(app+'/api/v1/workspace');assert.equal(w.status(),200);
 const ws=await w.json();const initial=JSON.parse(ws.payload);
 for(const a of receipt.assets){
  const response=await ctx.request.get(app+a.route);assert.equal(response.status(),200);
  assert.equal(sha(await response.body()),a.expected);assert.equal(response.headers().etag,tag(a.expected));
  const conditional=await ctx.request.get(app+a.route,{headers:{'If-None-Match':tag(a.expected)}});
  assert.equal(conditional.status(),304);
  if(!a.publicRelease){const noAuth=await fetch(app+a.route,{headers:{'If-None-Match':tag(a.expected)}});assert.equal(noAuth.status,401);a.conditionalUnauthorized=noAuth.status;}
  a.authenticatedStatus=response.status();a.conditionalAuthorized=conditional.status();
 }
 const up=await ctx.request.post(app+'/api/v1/assets',{headers:{'X-NSP-Write':'1','Origin':app},
  multipart:{projectId:initial.activeWorkspaceId,file:{name:'rr108-synthetic.png',mimeType:'image/png',buffer:image}}});
 assert.equal(up.status(),200);
 const registered=await up.json();assert(JSON.stringify(registered).includes(imageSha));
 const privateImage=await ctx.request.get(app+imageUrl);assert.equal(privateImage.status(),200);assert.equal(sha(await privateImage.body()),imageSha);
 const outside=await fetch(app+imageUrl);assert.equal(outside.status,401);
 receipt.syntheticImage={sha256:imageSha,registered:up.status(),authorized:privateImage.status(),unauthorizedExisting:outside.status};
 await page.goto(app+imageUrl,{waitUntil:'load'});
 const graphic=page.locator('img');assert.deepEqual(await graphic.evaluate(n=>[n.naturalWidth,n.naturalHeight]),[160,96]);
 await page.screenshot({path:path.join(out,'RR-108-V371-manager-authorized-synthetic-image.png'),fullPage:true});
 receipt.status='PASS';
}catch(error){
 receipt.status='FAIL';receipt.error=String(error).replaceAll(secret,'[redacted]');
 if(page)await page.screenshot({path:path.join(out,'RR-108-V371-visible-failure.png'),fullPage:true,timeout:6000}).catch(()=>{});
 process.exitCode=1;
}finally{
 if(browser)await browser.close().catch(()=>{});
 await stop();receipt.utc=new Date().toISOString();
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}})();
