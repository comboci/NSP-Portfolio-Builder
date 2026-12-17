'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {DatabaseSync}=require('node:sqlite');
const dll=path.resolve(__dirname,'../bin/Release/net10.0/NSP.Portfolio.Server.dll');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-sqlite-qualification-'));
const env={...process.env,Portfolio__DatabaseProvider:'SQLite',Portfolio__DataRoot:tmp,ASPNETCORE_ENVIRONMENT:'Development',DOTNET_ENVIRONMENT:'Development',Portfolio__AllowAnonymousLoopback:'true',ASPNETCORE_URLS:'http://127.0.0.1:5108',NSP_TEST_API_ROOT:'http://127.0.0.1:5108/api/'};
delete env.ConnectionStrings__Portfolio;
const root=env.NSP_TEST_API_ROOT;
const dbFile=path.join(tmp,'database','Portfolio.db');
let server;
function start(){server=spawn('dotnet',[dll],{env,stdio:'inherit'});}
async function stop(){if(!server)return;const p=server;server=undefined;if(p.exitCode!==null||p.signalCode!==null)return;const exited=once(p,'exit');p.kill('SIGTERM');await exited;}
async function ready(expected=200){
 for(let i=0;i<60;i++){try{const r=await fetch(root+'health');if(r.status===expected)return;}catch{}if(server?.exitCode!==null)throw Error('SQLite server exited');await new Promise(r=>setTimeout(r,500));}
 throw Error('SQLite readiness did not reach '+expected);
}
(async()=>{
 // Missing database must not be silently recreated or reported healthy.
 start();await ready(503);assert.equal(fs.existsSync(dbFile),false);await stop();
 execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'inherit'});
 assert.ok(fs.existsSync(dbFile));
 assert.throws(()=>execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'pipe'}));
 start();await ready();
 execFileSync(process.execPath,[path.join(__dirname,'mig003-sql.cjs')],{env,stdio:'inherit'});
 let snapshot=await (await fetch(root+'v1/workspace')).json();assert.equal(snapshot.revision,4);
 const payload=id=>({expectedRevision:snapshot.revision,projectId:'p1',portfolioId:'f1',pageId:id,payload:JSON.stringify({id,title:'concurrent '+id,visualObjects:[]})});
 const put=id=>fetch(root+'v1/pages',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:JSON.stringify(payload(id))});
 const results=await Promise.all([put('g1'),put('g2')]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 snapshot=await (await fetch(root+'v1/workspace')).json();assert.equal(snapshot.revision,5);
 const before=snapshot.payload;await stop();start();await ready();
 const after=await (await fetch(root+'v1/workspace')).json();assert.equal(after.revision,5);assert.equal(after.payload,before);
 const db=new DatabaseSync(dbFile,{readOnly:true});
 try {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{db.close();}
 console.log('PASS MIG-006B SQLite explicit initialization, missing-file fail-closed, shared API contract, concurrent CAS, restart and integrity checks.');
 await stop();
 execFileSync(process.execPath,[path.join(__dirname,'sqlite-recovery.cjs')],{env:{...env,NSP_RECOVERY_FIXTURE_ROOT:tmp,NSP_RECOVERY_FIXTURE_KIND:'workspace'},stdio:'inherit'});
 start();await ready();
 execFileSync(process.execPath,[path.join(__dirname,'identity-parity.cjs')],{env:{...env,NSP_IDENTITY_FIXTURE:'binary'},stdio:'inherit'});
 execFileSync(process.execPath,[path.join(__dirname,'save-performance.cjs')],{env:{...env,NSP_SAVE_PERF_FIXTURE:'isolated-ci'},stdio:'inherit'});
 // MIG-006C revised scope: fresh SQLite production installation, not data conversion.
 await stop();
 env.ASPNETCORE_ENVIRONMENT='Production';env.DOTNET_ENVIRONMENT='Production';
 env.Portfolio__Access__ManagerUsers__0='CI\\Manager';
 env.Portfolio__AllowAnonymousLoopback='true'; // must NOT grant Production access.
 env.Portfolio__DataRoot=path.join(tmp,'production-init');
 const productionFile=path.join(env.Portfolio__DataRoot,'database','Portfolio.db');
 start();await ready(503);assert.equal(fs.existsSync(productionFile),false);await stop();
 execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'inherit'});
 assert.ok(fs.existsSync(productionFile));
 assert.throws(()=>execFileSync('dotnet',[dll,'--initialize-sqlite'],{env,stdio:'pipe'}));
 start();await ready();
 const health=await fetch(root+'health',{redirect:'manual'});
 const identity=await health.json();assert.equal(identity.schema,3);assert.equal(identity.databaseProvider,'SQLite');assert.equal(identity.protocol,'http');
 assert.equal(health.headers.get('strict-transport-security'),null);assert.equal(health.headers.get('location'),null);
 for(const route of ['v1/session','v1/workspace','v1/projects','v1/backups']){
  assert.equal((await fetch(root+route)).status,401);
 }
 assert.equal((await fetch(root+'v1/workspace',{method:'PUT',headers:{'X-NSP-Write':'1','Content-Type':'application/json'},body:'{}'})).status,401);
 await stop();
 const fresh=new DatabaseSync(productionFile,{readOnly:true});
 try{assert.equal(fresh.prepare('SELECT count(*) AS n FROM PB_Workspace').get().n,0);assert.equal(fresh.prepare('PRAGMA integrity_check').get().integrity_check,'ok');}finally{fresh.close();}
 console.log('PASS MIG-006C explicit Production SQLite initialization, no implicit database creation, health and Windows-auth fail-closed behavior.');

 // Generic GWD placement: a named absolute SQLite connection, no explicit
 // provider or DataRoot override. The app itself consumes the one-time marker.
 delete env.Portfolio__DatabaseProvider;delete env.Portfolio__DataRoot;
 const gwdRoot=path.join(tmp,'generic-gwd');
 const gwdFile=path.join(gwdRoot,'database','Portfolio.db');
 const marker=gwdFile+'.gwd-initialize',claimed=marker+'.claimed';
 fs.mkdirSync(path.dirname(gwdFile),{recursive:true});
 env.ConnectionStrings__PortfolioSqlite='Data Source="'+gwdFile+'";Mode=ReadWriteCreate';
 start();await ready(503);assert.equal(fs.existsSync(gwdFile),false);await stop();
 fs.writeFileSync(marker,'GWD-SQLITE-INITIALIZE-V1\n',{flag:'wx'});
 start();await ready();assert.equal(fs.existsSync(marker),false);assert.ok(fs.existsSync(claimed));assert.ok(fs.existsSync(gwdFile));
 const genericIdentity=await(await fetch(root+'health')).json();
 assert.equal(genericIdentity.databaseProvider,'SQLite');assert.equal(genericIdentity.schema,3);
 assert.equal((await fetch(root+'v1/workspace')).status,401);
 await stop();start();await ready();await stop();
 fs.renameSync(gwdFile,gwdFile+'.retained');
 start();await ready(503);assert.equal(fs.existsSync(gwdFile),false);assert.ok(fs.existsSync(claimed));await stop();
 fs.renameSync(gwdFile+'.retained',gwdFile);
 // Refuse to consume another authorization beside existing data.
 fs.writeFileSync(marker,'GWD-SQLITE-INITIALIZE-V1\n',{flag:'wx'});
 start();await once(server,'exit');assert.notEqual(server.exitCode,0);server=undefined;
 assert.ok(fs.existsSync(gwdFile));assert.ok(fs.existsSync(marker));assert.ok(fs.existsSync(claimed));
 fs.unlinkSync(marker);
 console.log('PASS generic GWD connection binding, one-time authorization, restart and missing-file refusal.');

 // Local-account first-install path: no Windows manager, clean SQLite only.
 delete env.Portfolio__Access__ManagerUsers__0;
 env.Portfolio__AllowAnonymousLoopback='false';
 const accountRoot=path.join(tmp,'local-accounts');
 const accountFile=path.join(accountRoot,'database','Portfolio.db');
 fs.mkdirSync(path.dirname(accountFile),{recursive:true});
 env.ConnectionStrings__PortfolioSqlite='Data Source="'+accountFile+'";Mode=ReadWriteCreate';
 fs.writeFileSync(accountFile+'.gwd-initialize','GWD-SQLITE-INITIALIZE-V1\n',{flag:'wx'});
 start();await ready();
 const baseUrl=root.replace(/api\/$/,'');
 const post=(route,body,cookie,extra={})=>fetch(root+'v1/auth/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-NSP-Write':'1',...(cookie?{Cookie:cookie}:{}),...extra},body:JSON.stringify(body)});
 assert.equal((await fetch(baseUrl,{redirect:'manual'})).status,302);
 assert.equal((await fetch(root+'v1/workspace')).status,401);
 const loginPage=await fetch(baseUrl+'login');
 const loginHtml=await loginPage.text(),loginCsp=loginPage.headers.get('content-security-policy');
 assert.equal(loginPage.status,200);
 const directives=new Map(loginCsp.split(';').map(d=>{const [key,...values]=d.trim().split(/\s+/);return [key,values];}));
 assert.deepEqual(directives.get('default-src'),["'none'"]);
 assert.deepEqual(directives.get('form-action'),["'self'"]);
 assert.deepEqual(directives.get('frame-ancestors'),["'none'"]);
 assert.deepEqual(directives.get('object-src'),["'none'"]);
 const script=directives.get('script-src');
 assert.ok(script&&script.length===2&&script.includes("'self'")&&script.some(x=>/^'nonce-[A-Za-z0-9+/]+=*'$/.test(x)));
 const scripts=[...loginHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
 assert.equal(scripts.length,1);
 assert.match(scripts[0][1],/\btype="module"/);
 assert.match(scripts[0][1],/\bsrc="\.\/portfolio-ui\/portfolio-account\.js"/);
 assert.equal(scripts[0][2].trim(),'');
 assert.equal((await post('login',{userName:'admin',password:'1234'},null,{Origin:'http://unrelated.invalid'})).status,403);
 assert.equal((await post('login',{userName:'admin',password:'wrong'})).status,401);
 assert.equal((await post('login',{userName:'missing-test-account',password:'wrong'})).status,401);
 const login=await post('login',{userName:'admin',password:'1234'});
 assert.equal(login.status,200);assert.equal((await login.json()).mustChange,false);
 const initialSetCookie=login.headers.get('set-cookie'),initialCookie=initialSetCookie.split(';')[0];
 assert.match(initialCookie,/^NSP\.Portfolio\.Account\.[a-f0-9]{24}=/);
 assert.match(initialSetCookie,/httponly/i);assert.match(initialSetCookie,/samesite=strict/i);
 assert.equal((await fetch(baseUrl,{headers:{Cookie:initialCookie},redirect:'manual'})).status,200);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:initialCookie}})).status,200);
 assert.equal((await fetch(baseUrl+'account',{headers:{Cookie:initialCookie}})).status,200);
 // Simulate a database created by 0.4.4: legacy flags on both roles.
 await stop();
 const legacy=new DatabaseSync(accountFile);
 try {
  const row=legacy.prepare('SELECT * FROM PB_User WHERE UserName=?').get('admin');
  assert.equal(row.MustChangePassword,0);
  legacy.prepare('UPDATE PB_User SET MustChangePassword=1 WHERE UserName=?').run('admin');
  legacy.prepare("INSERT INTO PB_User(UserName,PasswordHash,Role,MustChangePassword,SessionStamp,Enabled) VALUES(?,?,'reader',1,?,1)").run('reader-test',row.PasswordHash,'reader-test-stamp');
 }finally{legacy.close();}
 start();await ready();
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:initialCookie}})).status,401,'restart invalidates old local session');
 const again=await post('login',{userName:'admin',password:'1234'});
 assert.equal(again.status,200);assert.equal((await again.json()).mustChange,false);
 const legacyCookie=again.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(baseUrl,{headers:{Cookie:legacyCookie},redirect:'manual'})).status,200);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:legacyCookie}})).status,200);
 const reader=await post('login',{userName:'reader-test',password:'1234'});
 assert.equal(reader.status,200);assert.equal((await reader.json()).mustChange,false);
 const readerCookie=reader.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(baseUrl,{headers:{Cookie:readerCookie},redirect:'manual'})).status,200);
 const readerSession=await(await fetch(root+'v1/session',{headers:{Cookie:readerCookie}})).json();
 assert.equal(readerSession.role,'reader');
 assert.equal((await fetch(root+'v1/projects',{headers:{Cookie:readerCookie}})).status,200);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:readerCookie}})).status,403);
 assert.equal((await fetch(baseUrl+'account',{headers:{Cookie:readerCookie}})).status,200);
 // Revoking one session must reject its copied cookie without terminating
 // the other manager/reader sessions.
 const separate=await post('login',{userName:'admin',password:'1234'});
 assert.equal(separate.status,200);const separateCookie=separate.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:separateCookie}})).status,200);
 assert.equal((await post('logout',{},separateCookie,{Origin:'http://unrelated.invalid'})).status,403);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:separateCookie}})).status,200);
 assert.equal((await post('logout',{},separateCookie)).status,200);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:separateCookie}})).status,401,'copied cookie rejected after logout');
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:legacyCookie}})).status,200);
 assert.equal((await fetch(root+'v1/projects',{headers:{Cookie:readerCookie}})).status,200);
 const newSession=await post('login',{userName:'admin',password:'1234'});
 assert.equal(newSession.status,200);const otherCookie=newSession.headers.get('set-cookie').split(';')[0];
 const password='Local-test-Password-2026';
 const changed=await post('password',{currentPassword:'1234',newPassword:password},legacyCookie);
 assert.equal(changed.status,200);
 const cookie=changed.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:legacyCookie}})).status,401);
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:otherCookie}})).status,401,'password change invalidates every session of the account');
 assert.equal((await fetch(root+'v1/projects',{headers:{Cookie:readerCookie}})).status,200,'other account unaffected');
 const session=await(await fetch(root+'v1/session',{headers:{Cookie:cookie}})).json();
 assert.equal(session.user,'admin');assert.equal(session.role,'manager');
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:cookie}})).status,200);
 const accountDb=new DatabaseSync(accountFile,{readOnly:true});
 try{const row=accountDb.prepare('SELECT * FROM PB_User WHERE UserName=?').get('admin');assert.equal(row.UserName,'admin');assert.equal(row.Role,'manager');assert.equal(row.MustChangePassword,0);assert.notEqual(row.PasswordHash,'1234');assert.notEqual(row.PasswordHash,password);}finally{accountDb.close();}
 await stop();start();await ready();
 assert.equal((await fetch(root+'v1/workspace',{headers:{Cookie:cookie}})).status,401,'restart revokes password-change session');
 assert.equal((await post('login',{userName:'admin',password:'1234'})).status,401);
 assert.equal((await post('login',{userName:'admin',password})).status,200);
 await stop();
 console.log('PASS optional password change for new and legacy manager/reader, role isolation, voluntary password change, session invalidation and restart.');
 execFileSync(process.execPath,[path.join(__dirname,'sqlite-recovery.cjs')],{env:{...env,NSP_RECOVERY_FIXTURE_ROOT:accountRoot,NSP_RECOVERY_FIXTURE_KIND:'accounts'},stdio:'inherit'});

})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await stop();fs.rmSync(tmp,{recursive:true,force:true});});
