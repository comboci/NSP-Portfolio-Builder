'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const origin=new URL(process.env.PB_RR394_ORIGIN),out=fs.realpathSync(process.env.PB_RR394_OUTPUT),bin=fs.realpathSync(process.env.PB_RR394_CHROME);
assert(origin.protocol==='http:'&&origin.hostname==='127.0.0.1'&&origin.port&&origin.pathname==='/');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(x=>x.split(':')[0].trim()),['lo']);
assert.equal(fs.readFileSync(path.join(out,'.rr394-disposable'),'utf8').trim(),'RR-394-READONLY');
const version=process.env.PB_RR394_VERSION;assert(version);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const r={scope:'ordinary browser positive witness, no writes, not full RR-394 acceptance',version,network:[],captures:[],errors:[],views:[]};
(async()=>{let b,p;try{
 const before=await (await fetch(new URL('/api/v1/workspace',origin))).json();
 const health=await (await fetch(new URL('/api/health',origin))).json();
 assert.equal(health.version,version);assert.equal(health.databaseProvider,'SQLite');
 b=await chromium.launch({executablePath:bin,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--renderer-process-limit=1']});
 const ctx=await b.newContext({locale:'fa-IR',viewport:{width:1366,height:900},serviceWorkers:'block'});p=await ctx.newPage();p.setDefaultTimeout(16000);
 await ctx.route('**/*',q=>new URL(q.request().url()).origin===origin.origin&&['GET','HEAD'].includes(q.request().method())?q.continue():q.abort());
 p.on('request',q=>r.network.push([q.method(),new URL(q.url()).pathname,new URL(q.url()).origin===origin.origin]));
 p.on('pageerror',e=>r.errors.push(e.message));
 await p.goto(origin.href,{waitUntil:'domcontentloaded'});
 const side=p.locator('.pb-sidebar'), group=side.locator('.ant-menu-submenu-title').filter({hasText:/^عملیات$/});
 if(await group.getAttribute('aria-expanded')!=='true')await group.click();
 await side.locator('[role=menuitem]').filter({hasText:/کتابخانه تحقیق Work/}).click();
 const pane=p.locator('.pb-content .work-research:visible');await pane.getByRole('heading',{name:'کتابخانه تحقیق Work',exact:true}).waitFor();
 await pane.getByRole('button',{name:'ایده‌های طراحی صفحات',exact:true}).click();
 const layout=pane.locator('.work-feature-layout:visible');await layout.waitFor();
 if(!(await pane.locator('.work-feature-source-en:visible').count())){
   const cat=pane.locator('.work-feature-category .ant-collapse-header:visible').first();if(await cat.getAttribute('aria-expanded')!=='true')await cat.click();
   await pane.locator('button.work-feature-node:visible').first().click();
 }
 const en=pane.locator('.work-feature-source-en:visible'),fa=pane.locator('.work-feature-source-fa:visible');
 await en.waitFor();await fa.waitFor();
 for(const [label,width] of [['wide',1366],['narrow',860]]){
   await p.setViewportSize({width,height:900});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const g=await layout.evaluate(x=>{const style=n=>getComputedStyle(n), rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};const a=x.querySelector('.work-feature-tree-panel'),b=x.querySelector('.work-feature-detail-panel');const cols=s=>s.gridTemplateColumns.trim().split(/\s+/).length;return {display:style(x).display,direction:style(x).direction,tracks:cols(style(x)),parallelTracks:cols(style(x.querySelector('.work-feature-parallel'))),tree:rect(a),detail:rect(b),treeOverflow:style(a).overflow,panelPadding:style(a).paddingTop,panelBorder:style(a).borderTopWidth,enDirection:style(x.querySelector('.work-feature-source-en')).direction,faDirection:style(x.querySelector('.work-feature-source-fa')).direction};});
   assert.equal(g.display,'grid');assert.equal(g.direction,'rtl');assert.equal(g.enDirection,'ltr');assert.equal(g.faDirection,'rtl');assert.equal(g.tracks,label==='wide'?2:1);assert.equal(g.parallelTracks,label==='wide'?2:1);assert.equal(g.panelBorder,'1px');assert.equal(g.panelPadding,'14px');if(label==='wide')assert(g.tree.x>g.detail.x);else assert(g.tree.y<g.detail.y);
   r.views.push({label,width,...g});const f=path.join(out,'work-rtl-'+label+'.png');await p.screenshot({path:f,animations:'disabled'});r.captures.push({file:path.basename(f),sha256:sha(fs.readFileSync(f))});
 }
 const after=await (await fetch(new URL('/api/v1/workspace',origin))).json();
 assert.equal(after.revision,before.revision);assert.equal(after.payload,before.payload);r.readOnlyWorkspace={revision:after.revision,sha256:sha(after.payload)};assert.deepEqual(r.errors,[]);assert(r.network.every(x=>['GET','HEAD'].includes(x[0])&&x[2]));r.status='OBSERVED_POSITIVE_ONLY';
}catch(e){r.status='INCOMPLETE';r.error=String(e.stack||e);if(p){const f=path.join(out,'work-rtl-incomplete.png');await p.screenshot({path:f}).then(()=>r.captures.push({file:path.basename(f),sha256:sha(fs.readFileSync(f))})).catch(()=>{});}process.exitCode=1;}finally{fs.writeFileSync(path.join(out,'browser-result.json'),JSON.stringify(r,null,2)+'\n');if(b)await b.close();}})();
