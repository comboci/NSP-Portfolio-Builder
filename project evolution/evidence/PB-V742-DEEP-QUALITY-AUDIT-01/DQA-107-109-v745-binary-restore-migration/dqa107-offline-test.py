from pathlib import Path
import subprocess,json,shutil,hashlib,sqlite3,os
out=Path(__file__).parent.resolve();base=out.parent;src=out/'source'
assert src.is_relative_to(base/'pb-release745-dqa107-offline') and (src/'database/Portfolio.db').is_file()
pkg=out/'package';rest=out/'restored';badpkg=out/'tampered-package';badrest=out/'tampered-restore'
def digest(path):
 with sqlite3.connect((path/'database/Portfolio.db').as_uri()+'?mode=ro',uri=True) as db:
  return hashlib.sha256('\n'.join(db.iterdump()).encode()).hexdigest(),db.execute('pragma integrity_check').fetchone()[0],db.execute('pragma foreign_key_check').fetchall(),db.execute('select Revision from PB_Workspace').fetchone()[0],db.execute('select count(*) from PB_Backup').fetchone()[0]
def command(*args):
 r=subprocess.run([str(base/'vendors/dotnet/dotnet'),str(base/'bin/NSP.Portfolio.Server.dll'),*map(str,args)],capture_output=True,text=True,cwd=out,env={**os.environ,'DOTNET_CLI_HOME':str(out/'home'),'HOME':str(out/'home'),'DOTNET_CLI_TELEMETRY_OPTOUT':'1'})
 return {'exit':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
before=digest(src)
assets=lambda root:{str(x.relative_to(root)):hashlib.sha256(x.read_bytes()).hexdigest() for x in (root/'assets').rglob('*') if x.is_file()}
original_assets=assets(src);assert original_assets
r=command('--sqlite-backup',src,pkg,'--confirm-quiescent');assert r['exit']==0,r
q=command('--sqlite-restore-test',pkg,rest);assert q['exit']==0,q
after=digest(rest);assert after==before and digest(src)==before,(after,before)
assert assets(rest)==original_assets and assets(pkg)==original_assets
overwrite=command('--sqlite-restore-test',pkg,rest);assert overwrite['exit']==3 and digest(rest)==after,overwrite
shutil.copytree(pkg,badpkg)
f=badpkg/'database/Portfolio.db';d=bytearray(f.read_bytes());d[-1]^=1;f.write_bytes(d)
tamper=command('--sqlite-restore-test',badpkg,badrest);assert tamper['exit']==4 and not badrest.exists() and digest(src)==before,tamper
badasset=out/'tampered-asset-package';badassetrest=out/'tampered-asset-restore';shutil.copytree(pkg,badasset)
f=badasset/next(iter(original_assets));d=bytearray(f.read_bytes());d[-1]^=1;f.write_bytes(d)
asset_tamper=command('--sqlite-restore-test',badasset,badassetrest);assert asset_tamper['exit']==4 and not badassetrest.exists() and assets(src)==original_assets,asset_tamper
proof={'assetSha256':original_assets,'assetTamperRefused':asset_tamper,'version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','scope':'Real offline CLI on copied isolated synthetic DataRoot, server stopped; fixture with actual UI-created public/private image and real page reference. Binary data byte-identical after restore, tamper refused.','before':before,'restored':after,'backup_result':r,'restore_result':q,'overwrite_refused':overwrite,'tamper_refused':tamper,'manifest_sha256':hashlib.sha256((pkg/'backup-manifest.json').read_bytes()).hexdigest()}
(out/'offline-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True)
