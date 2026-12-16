'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const d=process.env.PB_LAB,o=path.join(d,'output/RR-384/ant-focus-contrast'),url='http://127.0.0.1:'+process.env.PB_APP_PORT;
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(l=>l.split(':')[0].trim()),['lo']);
const service=spawn('python3',['-m','http.server',process.env.PB_APP_PORT,'--bind','127.0.0.1','--directory',o],{stdio:['ignore','ignore','ignore']});
const r={scope:'Same pinned Ant Modal local package, actual Chromium; light DOM versus shadow, separate from PB workflows.',versions:JSON.parse(fs.readFileSync(path.join(o,'pinned-versions.json'))),cases:[]};
const wait=ms=>new Promise(f=>setTimeout(f,ms));
let b;
(async()=>{try{
 for(let i=0;i<120;i++){try{if((await fetch(url)).ok)break;}catch{}await wait(75);}
 b=await chromium.launch({executablePath:path.join(d,'tools/chrome-headless-shell-linux64','chrome-headless-shell'),args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 for(const mode of ['light','shadow']){
 const ctx=await b.newContext({viewport:{width:1040,height:760},reducedMotion:'no-preference'});const p=await ctx.newPage();p.setDefaultTimeout(14000);
 await p.goto(url+'/?mode='+mode,{waitUntil:'domcontentloaded'});
 const trigger=p.getByRole('button',{name:'Open vendor comparison'});await trigger.focus();await trigger.click();
 const modal=p.getByRole('dialog');await modal.waitFor();
 const read=()=>modal.evaluate(async n=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const root=n.getRootNode(),active=root.activeElement||document.activeElement;return {inside:n.contains(active)||!!n.closest('.ant-modal-wrap')?.contains(active),label:active?.getAttribute('aria-label')||active?.textContent?.trim().slice(0,50)||active?.tagName,outer:document.activeElement?.tagName,host:document.activeElement===root.host};});
 const c={mode,entry:await read(),positive:[],negative:[],captures:[]};r.cases.push(c);
 const snap=async label=>{const f=path.join(o,mode+'-'+label+'.png');await p.screenshot({path:f,animations:'disabled'});c.captures.push({file:path.basename(f),sha256:crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')});};
 await p.getByRole('textbox',{name:'Vendor search'}).focus();
 for(let i=0;i<10;i++){await p.keyboard.press('Tab');c.positive.push(await read());}
 await snap('after-forward-cycle');
 await p.getByRole('textbox',{name:'Vendor search'}).focus();
 for(let i=0;i<10;i++){await p.keyboard.press('Shift+Tab');c.negative.push(await read());}
 await snap('after-reverse-cycle');
 await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'});c.restored=await trigger.evaluate(n=>n.getRootNode().activeElement===n);
 await snap('after-close');
 await ctx.close();
 }
}catch(e){r.error=e.stack;process.exitCode=1;}
finally{r.utc=new Date().toISOString();fs.writeFileSync(path.join(o,'observed.json'),JSON.stringify(r,null,2)+'\n');if(b)await b.close();if(service.exitCode===null){let e=once(service,'exit');service.kill();await e;}console.log(JSON.stringify(r.cases.map(x=>({mode:x.mode,entry:x.entry,forward:x.positive.filter(k=>!k.inside).length,reverse:x.negative.filter(k=>!k.inside).length,restored:x.restored,error:r.error}))));}})();
