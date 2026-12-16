import sys, pathlib, hashlib, json, tarfile, tempfile, shutil
base, final, out = map(pathlib.Path, sys.argv[1:]); final=final.resolve(); out.mkdir(parents=True,exist_ok=True)
def manifest(root):
 return {str(p.relative_to(root)):hashlib.file_digest(p.open('rb'),'sha256').hexdigest() for p in sorted(root.rglob('*')) if p.is_file() and not p.is_symlink()}
b=manifest(base); f=manifest(final)
assert b and f and all('..' not in pathlib.Path(k).parts for k in (*b,*f))
removed=sorted(b.keys()-f.keys()); changed=sorted(k for k,v in f.items() if b.get(k)!=v)
assert changed and len(f)==len(b) and not removed
overlay=out/'verified-net10.0-overlay.tar.gz'
with tarfile.open(overlay,'w:gz',compresslevel=5) as a:
 for n in changed:a.add(final/n,arcname=n,recursive=False)
with tarfile.open(overlay,'r:gz') as a:
 assert a.getnames()==changed; a.extractall(base,filter='data')
assert manifest(base)==f
result={'kind':'verified delta archive','reconstruction':'Extract the exact retained local RR381 provisional V428 net10.0 archive, then apply this gzip over net10.0 (no removals). Verify every reconstructed file against this manifest.', 'changed':changed,'removed':removed,'file_count':len(f),'all_sha256':f,'overlay_size':overlay.stat().st_size,'overlay_sha256':hashlib.file_digest(overlay.open('rb'),'sha256').hexdigest()}
(out/'reconstruction-manifest.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps({k:v for k,v in result.items() if k!='all_sha256'},ensure_ascii=False,indent=2))
