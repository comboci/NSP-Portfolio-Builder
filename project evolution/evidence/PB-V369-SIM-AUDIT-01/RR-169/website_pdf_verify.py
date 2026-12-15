"""Independently verify the genuine PDF carries only the tested website annotation."""
import hashlib
import json
import sys
from pathlib import Path
import fitz

out = Path(sys.argv[1])
manifest = json.loads((out/'results.json').read_text())
file = out/'actual-website-print.pdf'
pdf = fitz.open(file)
assert len(pdf)==4
text = [page.get_text() for page in pdf]
assert not any('RR169_CAPTURE_SENTINEL' in t for t in text)
assert text[-1].count('RR169 Portfolio Link') == 1, text[-1]
links = [link for page in pdf for link in page.get_links() if link.get('uri') == manifest['fixture']['url']]
assert len(links) == 1
link = links[0]
assert link['kind'] == fitz.LINK_URI and len(pdf[-1].get_links()) == 1, link
pdf[-1].get_pixmap(matrix=fitz.Matrix(1,1),alpha=False).save(out/'06-actual-website-pdf-page-raster.png')
evidence = {'pages':len(pdf),'page4Text':text[-1],'expectedTestLink':link['uri'],
 'linkRect':list(link['from']),'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
(out/'pdf-link-results.json').write_text(json.dumps(evidence,indent=2)+'\n')
print(json.dumps(evidence))
