from pathlib import Path
import re,json,hashlib,pypdf
d=Path(__file__).resolve().parent
f=max(d.glob('work/*/home/resume3-private-en.pdf'),key=lambda p:p.stat().st_mtime)
g=f.with_name('resume3-private-fa.pdf');a,b=f.read_bytes(),g.read_bytes()
p,q=pypdf.PdfReader(f),pypdf.PdfReader(g)
assert len(p.pages)==len(q.pages)==43
assert set(p.metadata)==set(q.metadata)
keys=sorted(k for k in p.metadata if p.metadata[k]!=q.metadata.get(k));assert keys==['/CreationDate','/ModDate']
streams=sum(x.get_contents().get_data()==y.get_contents().get_data() for x,y in zip(p.pages,q.pages))
boxes=sum(str(x.mediabox)==str(y.mediabox) for x,y in zip(p.pages,q.pages));assert streams==boxes==43
pattern=rb'/(CreationDate|ModDate)\s*\((D:[^)]*)\)'
for x in (a,b):assert sorted(m.group(1) for m in re.finditer(pattern,x))==[b'CreationDate',b'ModDate']
norm=lambda x:re.sub(pattern,lambda m:b'/'+m.group(1)+b' ('+b'X'*len(m.group(2))+b')',x)
assert len(a)==len(b) and norm(a)==norm(b)
proof={'task':'I18N-FR-177','scope':'Compare actual two Chromium-generated PDFs. Only CreationDate and ModDate normalized; no document bytes changed or published.','originalPdfSHA256':[hashlib.sha256(x).hexdigest() for x in (a,b)],'metadataDifferences':keys,'contentStreamsEqual':streams,'mediaBoxesEqual':boxes,'normalizedByteIdentical':True,'normalizedSHA256':hashlib.sha256(norm(a)).hexdigest(),'bytesEach':len(a)}
(d/'pdf-byte-proof.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps(proof))
