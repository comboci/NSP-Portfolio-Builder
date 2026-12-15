'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process'),{chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB), repo=path.join(lab,'repo'), out=path.join(lab,'output/RR-110');
const app='http://127.0.0.1:'+process.env.PB_APP_PORT, host='http://127.0.0.1:'+process.env.PB_OFFICE_PORT;
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
const data=fs.mkdtempSync(path.join(lab,'data','rr110-')), dll=path.join(repo,'server/bin/Release/net10.0/NSP.Portfolio.Server.dll');
const env={...process.env,Portfolio__DataRoot:data,Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const r={status:'FAIL',scope:'genuine native frontend module, synthetic host roles, actual private Kestrel and SQLite'};
let browser,page;const workers=[];
function child(bin,args,log){const f=fs.openSync(path.join(out,log),'w');workers.push(spawn(bin,args,{env,stdio:['ignore',f,f],cwd:path.join(repo,'server')}));fs.closeSync(f);}
async function ready(url){for(let i=0;i<80;i++){try{const p=await fetch(url);if(p.ok)return p;}catch{}await wait(100);}throw Error('Not ready '+url);}
const workspace=async()=>await (await ready(app+'/api/v1/workspace')).json();
(async()=>{try{
 const init=spawnSync('dotnet',[dll,'--initialize-sqlite'],{env,encoding:'utf8',timeout:12000});
 assert.equal(init.status,0,init.stderr);
 child('dotnet',[dll],'kestrel.log');await ready(app+'/api/health');
 child('python3',[path.join(__dirname,'embedded_boundary_proxy.py')],'proxy.log');await ready(host+'/');
 browser=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 page=await browser.newPage({locale:'fa-IR',viewport:{width:1440,height:950},serviceWorkers:'block'});page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();
 const obs=await page.evaluate(()=>globalThis.pbQa.observations.normal);
 assert.deepEqual(obs,{path:'/backend/api/v1/workspace',credentials:'same-origin',mode:'same-origin',redirect:'error'});r.normal=obs;
 const [sample]=await Promise.all([page.waitForResponse(re=>re.url()===host+'/sample.svg'),page.getByRole('button',{name:'Load public host sample'}).click()]);
 assert.equal(sample.status(),200);await page.getByText('Public image loaded',{exact:true}).waitFor();assert.equal(await page.getByRole('img',{name:'Synthetic host public sample'}).evaluate(el=>el.naturalWidth),72);
 r.localPublicHostSample=200; r.publicModuleExternalResource='NOT_RUN';r.runtimeMidBodyAbort='NOT_RUN';r.runtimeCrossOriginMalformedAndRedirect='NOT_RUN';r.staticBoundaryAudit='runtime.ts lines 110–135,260: prefix check, guarded external reads, credential stripping, redirect policy, cancellation through body, disposal';assert.deepEqual(errors,[]);
 await page.screenshot({path:path.join(out,'embedded-backend-and-host-sample.png')});r.status='PARTIAL';

}catch(e){r.error=String(e);process.exitCode=1;if(page)await page.screenshot({path:path.join(out,'embedded-failure.png')}).catch(()=>{});
}finally{if(browser)await Promise.race([browser.close().catch(()=>{}),wait(1500)]);for(const p of workers.reverse())p.kill('SIGTERM');r.utc=new Date().toISOString();fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r));}})();
