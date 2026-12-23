from pathlib import Path
import subprocess,json,shutil,hashlib,sqlite3,os
out=Path(__file__).parent.resolve();base=out.parent;src=out/'source'
assert src.is_relative_to(base/'pb-release744-dqa107-offline') and (src/'database/Portfolio.db').is_file()
pkg=out/'package';rest=out/'restored';badpkg=out/'tampered-package';badrest=out/'tampered-restore'
def digest(path):
 with sqlite3.connect((path/'database/Portfolio.db').as_uri()+'?mode=ro',uri=True) as db:
  return hashlib.sha256('\n'.join(db.iterdump()).encode()).hexdigest(),db.execute('pragma integrity_check').fetchone()[0],db.execute('pragma foreign_key_check').fetchall(),db.execute('select Revision from PB_Workspace').fetchone()[0],db.execute('select count(*) from PB_Backup').fetchone()[0]
def command(*args):
 r=subprocess.run([str(base/'vendors/dotnet/dotnet'),str(base/'bin/NSP.Portfolio.Server.dll'),*map(str,args)],capture_output=True,text=True,cwd=out,env={**os.environ,'DOTNET_CLI_HOME':str(out/'home'),'HOME':str(out/'home'),'DOTNET_CLI_TELEMETRY_OPTOUT':'1'})
 return {'exit':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
before=digest(src)
r=command('--sqlite-backup',src,pkg,'--confirm-quiescent');assert r['exit']==0,r
q=command('--sqlite-restore-test',pkg,rest);assert q['exit']==0,q
after=digest(rest);assert after==before and digest(src)==before,(after,before)
overwrite=command('--sqlite-restore-test',pkg,rest);assert overwrite['exit']==3 and digest(rest)==after,overwrite
shutil.copytree(pkg,badpkg)
f=badpkg/'database/Portfolio.db';d=bytearray(f.read_bytes());d[-1]^=1;f.write_bytes(d)
tamper=command('--sqlite-restore-test',badpkg,badrest);assert tamper['exit']==4 and not badrest.exists() and digest(src)==before,tamper
proof={'version':'V744','sourceSha':'a1fc71701521ab7d338f9ab3e33c5ed0c01eb015','scope':'Real offline CLI on copied isolated synthetic DataRoot, server stopped; fixture with 3 projects and 2 named backups, no binary assets.','before':before,'restored':after,'backup_result':r,'restore_result':q,'overwrite_refused':overwrite,'tamper_refused':tamper,'manifest_sha256':hashlib.sha256((pkg/'backup-manifest.json').read_bytes()).hexdigest()}
(out/'offline-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True)
