'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const status=p=>fs.readFileSync('/proc/'+p+'/stat','utf8').trim().split(') ').at(-1).split(' ');
const namespace=p=>fs.readlinkSync('/proc/'+p+'/ns/net');
const isIsolated=()=>{
 assert.equal(process.platform,'linux','This mission launcher needs Linux loopback isolation');
 const interfaces=fs.readFileSync('/proc/net/dev','utf8').trimEnd().split('\n').slice(2).map(l=>l.split(':')[0].trim());
 assert.deepEqual(interfaces,['lo'],'Non-loopback network is not allowed');
 assert.equal(fs.readFileSync('/proc/net/route','utf8').trimEnd().split('\n').length,1,'Unexpected outside route');
};
function portOf(origin){
 const u=new URL(origin);
 assert.equal(u.origin,origin);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');
 assert.ok(Number(u.port)>1023,'Explicit unprivileged loopback port required');
 return Number(u.port);
}
function fileIdentity(root){
 assert.equal(fs.realpathSync(root),root);
 const dir=fs.lstatSync(root);
 assert.ok(dir.isDirectory()&&(dir.mode&0o077)===0&&dir.uid===process.getuid(),'Expected private runner workspace');
 const file=path.join(root,'database','Portfolio.db');assert.equal(fs.realpathSync(file),file);
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const row=fs.fstatSync(fd,{bigint:true}), head=Buffer.alloc(16);
  assert.ok(row.isFile()&&row.nlink===1n&&row.uid===BigInt(process.getuid()));
  assert.equal(fs.readSync(fd,head,0,16,0),16);assert.equal(head.toString('ascii'),'SQLite format 3\0');
  return {file,dev:String(row.dev),ino:String(row.ino)};
 }finally{fs.closeSync(fd);}
}
function listenerOwned(pid,port){
 const local='0100007F:'+port.toString(16).toUpperCase().padStart(4,'0');
 const listen=fs.readFileSync('/proc/net/tcp','utf8').trim().split('\n').slice(1)
  .map(x=>x.trim().split(/\s+/)).filter(x=>x[1]===local&&x[3]==='0A');
 assert.equal(listen.length,1,'No exact unique IPv4 loopback listener');
 const socket='socket:['+listen[0][9]+']';
 const descriptors=fs.readdirSync('/proc/'+pid+'/fd').map(n=>{try{return fs.readlinkSync('/proc/'+pid+'/fd/'+n);}catch(e){if(e.code==='ENOENT')return '';throw e;}});
 assert.ok(descriptors.includes(socket),'Loopback listener is not owned by the selected application child');
}
function verify(w,parent,origin,root){
 isIsolated();
 assert.equal(w.parent,parent);assert.equal(w.origin,origin);assert.equal(w.root,root);
 const pid=w.appPid;
 assert.ok(Number.isSafeInteger(pid)&&pid>1);const proc=status(pid);
 assert.equal(proc[0]==='Z',false,'Application is no longer live');
 assert.equal(Number(proc[1]),parent,'Application is not a direct child of the launcher');
 assert.equal(proc[19],w.appStart,'Application process identity changed');
 assert.equal(namespace(pid),namespace(parent));assert.equal(namespace(pid),namespace('self'));
 assert.equal(fs.readFileSync(path.join(root,'.pb-disposable'),'utf8'),w.nonce,'Disposable root marker changed');
 assert.deepEqual(fileIdentity(root),w.database,'SQLite identity changed');
 const environment=new Map(fs.readFileSync('/proc/'+pid+'/environ','utf8').split('\0').filter(Boolean).map(x=>{const i=x.indexOf('=');return [x.slice(0,i),x.slice(i+1)];}));
 assert.equal(environment.get('Portfolio__DataRoot'),root);
 assert.equal(environment.get('Portfolio__DatabaseProvider'),'SQLite');
 assert.equal(environment.get('ConnectionStrings__Portfolio'),'');
 assert.equal(environment.get('ConnectionStrings__PortfolioSqlite'),'');
 assert.equal(environment.get('ASPNETCORE_URLS'),origin);
 listenerOwned(pid,portOf(origin));
 return true;
}
function witness(app,origin,root,nonce){
 return {parent:process.pid,appPid:app.pid,appStart:status(app.pid)[19],origin,root,nonce,database:fileIdentity(root)};
}
function receive(){
 assert.ok(process.connected&&process.send,'Expected launcher IPC confirmation before any request');
 const challenge=randomUUID(), origin=new URL(process.env.NSP_QA_URL).origin,root=process.env.Portfolio__DataRoot;
 return new Promise((resolve,reject)=>{
  const finish=(error,w)=>{clearTimeout(timer);process.removeListener('message',on);process.removeListener('disconnect',closed);if(error)reject(error);else resolve(w);};
  const closed=()=>finish(new Error('Owned launcher disconnected'));
  const on=x=>{
   if(x?.challenge!==challenge)return;
   try{assert.equal(x.kind,'pb-owned-fixture');verify(x.value,process.ppid,origin,root);finish(null,x.value);}
   catch(e){finish(e);}
  };
  const timer=setTimeout(()=>finish(new Error('Owned fixture confirmation timed out')),3500);
  process.on('message',on);process.once('disconnect',closed);process.send({kind:'pb-fixture-proof',challenge});
 });
}
function pinFetch(w){
 const native=globalThis.fetch;
 globalThis.fetch=(input,init={})=>{
  verify(w,process.ppid,w.origin,w.root);
  const url=new URL(typeof input==='object'&&input.url?input.url:input);
  assert.equal(url.origin,w.origin,'Outside-origin fetch refused before networking');
  return native(input,{...init,redirect:'error'});
 };
}
module.exports={isIsolated,portOf,verify,witness,receive,pinFetch};
