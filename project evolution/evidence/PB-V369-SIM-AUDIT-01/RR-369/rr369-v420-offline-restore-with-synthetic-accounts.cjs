'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const lab=fs.realpathSync(process.env.PB_LAB),repo=path.join(lab,'repo'),dll=fs.realpathSync(process.argv[2]),origin='http://127.0.0.1:'+process.env.PB_APP_PORT,out=path.join(lab,'output/RR-369',process.argv[4]);
const seed=fs.realpathSync(process.argv[3]);assert(seed.startsWith(path.join(lab,'data')+path.sep));assert(dll.startsWith('/tmp/pb-v420-'));assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(v=>v.split(':')[0].trim()),['lo']);
assert.equal(fs.readFileSync(path.join(lab,'.pb-disposable'),'utf8').trim(),'PB-V369-SIM-AUDIT-01');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),shaFile=p=>sha(fs.readFileSync(p)),delay=ms=>new Promise(z=>setTimeout(z,ms));
const dir=fs.mkdtempSync(path.join(lab,'data/rr369-restore-')),source=path.join(dir,'source'),dest=path.join(dir,'restored'),pack=path.join(dir,'package');
const dbp=x=>path.join(x,'database/Portfolio.db'), makeEnv=x=>({...process.env,Portfolio__DataRoot:x,Portfolio__AllowAnonymousLoopback:'false'});
const result={status:'FAIL',actualAssemblySHA256:shaFile(dll),sourceFixtureSHA256:shaFile(dbp(seed)),controls:[]};
const write=()=>fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2)+'\n');fs.mkdirSync(out,{recursive:true});
function makeHash(password){const salt=crypto.randomBytes(16),data=Buffer.alloc(13+16+32);data[0]=1;data.writeUInt32BE(2,1);data.writeUInt32BE(210000,5);data.writeUInt32BE(16,9);salt.copy(data,13);crypto.pbkdf2Sync(password,salt,210000,32,'sha512').copy(data,29);return data.toString('base64');}
const knownAccounts=[{name:'rr369-lab-manager',role:'manager',enabled:1},{name:'rr369-lab-reader',role:'reader',enabled:1},{name:'rr369-lab-retired',role:'reader',enabled:0}].map(a=>({...a,pass:crypto.randomBytes(33).toString('base64url')}));
function assets(root){
 const tree=new Map();function walk(p){for(const ent of fs.readdirSync(p,{withFileTypes:true})){const f=path.join(p,ent.name);if(ent.isDirectory())walk(f);else {assert(ent.isFile());tree.set(path.relative(root,f),shaFile(f));}}}
 walk(path.join(root,'assets'));return Object.fromEntries([...tree.entries()].sort());
}
const digest=x=>sha(JSON.stringify(x,(_,v)=>v instanceof Uint8Array?Buffer.from(v).toString('base64'):v));
function dbEvidence(root){
 const d=new DatabaseSync(dbp(root),{readOnly:true}),id=d.prepare('PRAGMA application_id').get().application_id,v=d.prepare('PRAGMA user_version').get().user_version;
 assert.equal(id,1314082896);assert.equal(v,3);assert.equal(d.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(d.prepare('PRAGMA foreign_key_check').all(),[]);
 const schema=d.prepare('SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name').all();
 const table={};for(const row of schema.filter(x=>x.type==='table')){const name=row.name.replaceAll('"','""');const all=d.prepare('SELECT * FROM "'+name+'"').all();const mapped=all.map(x=>digest(x)).sort();table[row.name]={rows:all.length,hash:digest(mapped)};}
 const users=d.prepare('SELECT UserName, Role, Enabled FROM PB_User ORDER BY UserName').all();
 const backups=d.prepare('SELECT Id,Name FROM PB_Backup ORDER BY Id').all();
 const workspace=d.prepare('SELECT Revision FROM PB_Workspace').get().Revision;d.close();
 return {id,v,schemaDigest:digest(schema),table,users,backups,workspace,media:assets(root)};
}
function offline(args){const t=spawnSync('dotnet',[dll,...args],{env:makeEnv(source),cwd:path.join(repo,'server'),encoding:'utf8',timeout:45000});assert.equal(t.status,0,t.stderr);return JSON.parse(t.stdout);}
async function stop(p){if(!p||p.exitCode!==null||p.signalCode!==null)return;const e=once(p,'exit');p.kill('SIGTERM');if(!await Promise.race([e.then(()=>true),delay(2000).then(()=>false)])){p.kill('SIGKILL');await e;}}
async function launch(root,label){
 const f=fs.openSync(path.join(out,label+'-server.log'),'w'),p=spawn('dotnet',[dll],{env:makeEnv(root),cwd:path.join(repo,'server'),stdio:['ignore',f,f]});fs.closeSync(f);
 for(let i=0;i<150;i++){if(p.exitCode!==null)break;try{const r=await fetch(origin+'/api/health');if(r.ok){const h=await r.json();assert.equal(h.version,'420.0.0');assert.equal(h.databaseProvider,'SQLite');return p;}}catch{}await delay(100);}
 await stop(p);throw Error('No V420 SQLite readiness for '+label);
}
let b,app,page;
const shots=[];
async function shot(name){const capture=path.join(out,name+'.png');await page.screenshot({path:capture,timeout:10000,animations:'disabled'});shots.push({name,sha256:shaFile(capture)});write();}
async function login(context,user){
 const p=await context.newPage();page=p;p.setDefaultTimeout(10000);await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const pw=p.locator('input[type=password]').first();await pw.waitFor();const name=p.locator('input:not([type=password]):visible').first();
 await name.fill(user.name);await pw.fill(user.pass);
 const [r]=await Promise.all([p.waitForResponse(v=>v.request().method()==='POST'&&new URL(v.url()).pathname==='/api/v1/auth/login'),p.getByRole('button',{name:'ورود',exact:true}).click()]);
 assert.equal(r.status(),200);const who=await context.request.get(origin+'/api/v1/session');assert.equal(who.status(),200);assert.equal((await who.json()).role,user.role);return p;
}
async function backupPane(){
 const side=page.locator('.pb-sidebar');const action=side.getByText(/^(تنظیمات و داده‌ها|تنظیمات و پشتیبان‌گیری)$/).filter({visible:true}).first();const groups=side.locator('.ant-menu-submenu-title');
 for(let i=0;i<await groups.count()&&!await action.isVisible();i++)if(await groups.nth(i).getAttribute('aria-expanded')!=='true')await groups.nth(i).click();
 await action.click();await page.getByRole('button',{name:'پشتیبان نام‌گذاری‌شده',exact:true}).waitFor();
}
(async()=>{try{
 fs.mkdirSync(path.join(source,'database'),{recursive:true});
 fs.cpSync(path.join(seed,'assets'),path.join(source,'assets'),{recursive:true});const originalMedia=assets(seed);
 const os=new DatabaseSync(dbp(seed),{readOnly:true});os.prepare('VACUUM INTO ?').run(dbp(source));os.close();
 const db=new DatabaseSync(dbp(source));db.prepare('PRAGMA journal_mode=WAL').get();
 const ddl=fs.readFileSync(path.join(repo,'server/LocalPortfolioAccounts.cs'),'utf8').match(/CREATE TABLE PB_User\([\s\S]*?\n\s*\)/)[0];
 assert(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='PB_User'").get());db.exec(ddl);
 const add=db.prepare('INSERT INTO PB_User (UserName,PasswordHash,Role,MustChangePassword,SessionStamp,Enabled) VALUES(?,?,?,0,?,?)');
 for(const a of knownAccounts)add.run(a.name,makeHash(a.pass),a.role,crypto.randomUUID(),a.enabled);db.close();
 app=await launch(source,'source');
 b=await chromium.launch({executablePath:path.join(lab,'tools/chrome-headless-shell-linux64/chrome-headless-shell'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking']});
 const fresh=()=>b.newContext({locale:'fa-IR',viewport:{width:1440,height:1050},serviceWorkers:'block'});
 const c=await fresh();await login(c,knownAccounts[0]);await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await backupPane();
 for(const name of ['RR369 isolated retain one','RR369 isolated retain two']){
  const dialogs=[];
  await page.getByRole('button',{name:'پشتیبان نام‌گذاری‌شده',exact:true}).click();
  const prompt=page.getByRole('dialog',{name:'ورود مقدار',exact:true});await prompt.waitFor();
  await prompt.getByRole('textbox').fill(name);
  await shot('named-backup-input-'+(result.controls.length+1));
  const [post]=await Promise.all([page.waitForResponse(x=>new URL(x.url()).pathname==='/api/v1/backups'&&x.request().method()==='POST',{timeout:12000}),prompt.getByRole('button',{name:'تأیید',exact:true}).click()]);
  assert.equal(post.status(),200);const stored=(await (await c.request.get(origin+'/api/v1/backups')).json()).find(x=>x.name===name);assert(stored);
  const msg=page.getByText('پشتیبان نام‌دار از وضعیت تأییدشدهٔ پایگاه داده ساخته شد.',{exact:true});await msg.waitFor();dialogs.push({kind:'react-prompt-and-receipt',success:await msg.innerText(),hasAntErrorClass:await msg.evaluate(n=>!!n.closest('.ant-message-error')),hasAntSuccessClass:await msg.evaluate(n=>!!n.closest('.ant-message-success'))});
  result.controls.push({name,status:post.status(),id:stored.id,dialogs});await shot('before-quiesce-named-'+stored.id);write();
  await msg.waitFor({state:'hidden',timeout:10000});

 }
 await c.close();await stop(app);app=null;
 const before=dbEvidence(source);assert.deepEqual(before.media,originalMedia);assert.equal(before.users.length,3);assert.equal(before.backups.length,2);assert(before.table.PB_Project.rows>0);assert(Object.keys(before.media).length>0);result.source=before;write();
 const saved=offline(['--sqlite-backup',source,pack,'--confirm-quiescent']);assert.equal(saved.status,'BACKUP_VERIFIED');
 const restored=offline(['--sqlite-restore-test',pack,dest]);assert.equal(restored.status,'RESTORE_DRILL_VERIFIED');
 const after=dbEvidence(dest);assert.deepEqual(after,before);assert.deepEqual(dbEvidence(source),before);
 result.offline={backup:saved.status,restore:restored.status,allLogicalTablesIdentical:true,mediaMatched:Object.keys(after.media).length,independentSqliteQuick:true};write();
 app=await launch(dest,'restored');
 const cm=await fresh();await login(cm,knownAccounts[0]);await page.getByRole('heading',{name:'داشبورد پورتفولیو',exact:true}).waitFor();await backupPane();
 for(const row of before.backups){const x=await cm.request.get(origin+'/api/v1/backups/'+row.Id);assert.equal(x.status(),200);assert.equal((await x.json()).name,row.Name);}
 result.restoredManager={status:200,backupRows:before.backups.length};await shot('restored-manager-backup-pane');
 const cr=await fresh();await login(cr,knownAccounts[1]);await page.getByRole('heading',{name:'NSP Portfolio — فهرست پروژه‌ها',exact:true}).waitFor();const normal=await cr.request.get(origin+'/api/v1/projects');assert.equal(normal.status(),200);
 result.restoredReader={status:200,projectCount:(await normal.json()).length,role:'reader'};await shot('restored-reader-projects');
 const logo=await cm.request.post(origin+'/api/v1/auth/logout',{headers:{'X-NSP-Write':'1',Origin:origin},data:{}});assert.equal(logo.status(),200);
 assert.equal((await cm.request.get(origin+'/api/v1/session')).status(),401);
 result.restoredLogout={status:200,subsequentSession:401};await cm.close();await cr.close();
 assert.equal(result.sourceFixtureSHA256,shaFile(dbp(seed)));result.status='OBSERVED';
}catch(e){result.error=e.stack;console.error(e.stack);process.exitCode=1;if(page)await shot('failure-real-browser').catch(()=>{});}
finally{result.screenshots=shots;result.actualUtc=new Date().toISOString();write();await Promise.race([b?.close().catch(()=>{}),delay(1500)]);await stop(app);console.log(JSON.stringify({status:result.status,error:result.error,offline:result.offline,controls:result.controls.length}));}})();
