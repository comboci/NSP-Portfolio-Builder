import json,pathlib,zipfile,hashlib,sys
o=pathlib.Path(sys.argv[1]);r=json.loads((o/'results.json').read_text());assert r['status']=='PASS' and sum(c['pdfPages'] for c in r['cases'])==73
members=['results.json','poppler-physical-word-bounds.json']
for c in r['cases']:
    p=o/c['case']
    members.extend(sorted(x.relative_to(o).as_posix() for x in p.glob('*.png')))
    members.extend(sorted(x.relative_to(o).as_posix() for x in p.glob('poppler-*')))
details=o/'standalone-preflight-details'
if (details/'results.json').exists():
    additional=json.loads((details/'results.json').read_text());assert additional['status'] in ('PASS','FAIL')
    members.append('standalone-preflight-details/results.json')
    members.extend(sorted(x.relative_to(o).as_posix() for x in details.rglob('*.png')))
names=set(members);assert len(names)==len(members)
manifest='sha256\tbytes\tfilename\n'+''.join(hashlib.file_digest((o/n).open('rb'),'sha256').hexdigest()+'\t'+str((o/n).stat().st_size)+'\t'+n+'\n' for n in members)
(o/'picture-checksums.tsv').write_text(manifest)
target=o/'RR-239-Actual-Chromium-Print-and-Poppler-Evidence.zip'
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
    for n in members:z.write(o/n,n)
    z.writestr('picture-checksums.tsv',manifest)
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
    for row in manifest.strip().splitlines()[1:]:
        h,size,n=row.split('\t');b=z.read(n);assert len(b)==int(size) and hashlib.sha256(b).hexdigest()==h
print(target.name,target.stat().st_size,hashlib.file_digest(target.open('rb'),'sha256').hexdigest())
