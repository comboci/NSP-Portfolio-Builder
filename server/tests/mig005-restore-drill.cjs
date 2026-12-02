'use strict';
const assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
function sql(db,q){
 return cp.execFileSync('docker',['exec',process.env.SQL_CI_CONTAINER,'/opt/mssql-tools18/bin/sqlcmd','-S','localhost','-U','sa','-P',process.env.SQL_CI_PASSWORD,'-C','-b','-d',db,'-h','-1','-W','-s','|','-Q','SET NOCOUNT ON; '+q],{encoding:'utf8'}).trim();
}
function hash(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'nsp-restore-ci-'));
try{
 const before=sql('NSPPortfolioCi',"SELECT Revision FROM dbo.PB_Workspace;");
 assert.equal(before,'4','MIG005 named restore test precondition');
 const bak='/var/opt/mssql/data/NSPPortfolioCi-verified.bak';
 sql('master',"BACKUP DATABASE [NSPPortfolioCi] TO DISK=N'"+bak+"' WITH COPY_ONLY,CHECKSUM,INIT;");
 sql('master',"RESTORE VERIFYONLY FROM DISK=N'"+bak+"' WITH CHECKSUM;");
 cp.execFileSync('docker',['cp',process.env.SQL_CI_CONTAINER+':'+bak,path.join(tmp,'NSPPortfolioCi.bak')]);
 assert.ok(fs.statSync(path.join(tmp,'NSPPortfolioCi.bak')).size>0);
 const src=path.join(process.env.Portfolio__DataRoot,'assets'),dest=path.join(tmp,'assets');
 fs.cpSync(src,dest,{recursive:true});
 const dbFiles=sql('NSPPortfolioCi',"SELECT name,type_desc FROM sys.database_files ORDER BY file_id;").split(/\r?\n/);
 assert.equal(dbFiles.length,2);
 const moves=dbFiles.map((line,i)=>{const [name,kind]=line.split('|');assert.ok(name&&['ROWS','LOG'].includes(kind));return "MOVE N'"+name.replaceAll("'","''")+"' TO N'/var/opt/mssql/data/NSPPortfolioCiRestore-"+i+(kind==='LOG'?'.ldf':'.mdf')+"'";});
 sql('master',"RESTORE DATABASE [NSPPortfolioCiRestore] FROM DISK=N'"+bak+"' WITH CHECKSUM,RECOVERY,"+moves.join(',')+";");
 sql('NSPPortfolioCiRestore','DBCC CHECKDB WITH NO_INFOMSGS;');
 assert.equal(sql('NSPPortfolioCiRestore','SELECT MAX([Version]) FROM dbo.PB_Schema;'),'3');
 assert.equal(sql('NSPPortfolioCiRestore','SELECT Revision FROM dbo.PB_Workspace;'),before);
 assert.equal(sql('NSPPortfolioCiRestore','SELECT COUNT(*) FROM dbo.PB_Backup;'),sql('NSPPortfolioCi','SELECT COUNT(*) FROM dbo.PB_Backup;'));
 const assets=sql('NSPPortfolioCiRestore','SELECT Sha256,MediaType,Bytes FROM dbo.PB_Asset;').split(/\r?\n/);
 const exts={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'};
 for(const line of assets){const [sha,mime,size]=line.split('|');assert.match(sha,/^[a-f0-9]{64}$/);assert.ok(exts[mime]);const f=path.join(dest,sha.slice(0,2),sha+'.'+exts[mime]);assert.equal(hash(f),sha);assert.equal(fs.statSync(f).size,Number(size));}
 assert.equal(sql('NSPPortfolioCi','SELECT Revision FROM dbo.PB_Workspace;'),before);
 console.log('PASS isolated SQL COPY_ONLY CHECKSUM backup, VERIFYONLY, restore into new database, CHECKDB, schema/revision/backup parity, asset hashes. Backup SHA256 '+hash(path.join(tmp,'NSPPortfolioCi.bak')));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
