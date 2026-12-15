"""Check independently rendered chromium PDF page dimensions and closed orange pin vectors."""
import json
import math
import sys
from pathlib import Path
import fitz

dest = Path(sys.argv[1])
result = json.loads((dest / 'results.json').read_text())
assert len(result['print']) == 2
doc = fitz.open(dest / 'actual-map-print.pdf')
assert len(doc) == 4, len(doc)
shape = [round(x, 2) for x in (doc[-1].rect.width, doc[-1].rect.height)]
assert all(abs(a - b) < 1 for a, b in zip(shape, (420/25.4*72, 297/25.4*72))), shape
p = doc[-1]
pins = []
for drawing in p.get_drawings():
    fill = drawing['fill']
    rect = drawing['rect']
    if (fill and all(abs(a-b) < .02 for a,b in zip(fill,(247/255,147/255,30/255))) and
            3 < rect.width < 24 and 3 < rect.height < 24 and
            len(drawing['items']) <= 8 and any(x[0]=='c' for x in drawing['items'])):
        pins.append([round(rect.x0,3),round(rect.y0,3),round(rect.x1,3),round(rect.y1,3)])
expected = sum(len(x['markers']) for x in result['print'].values())
assert len(pins) == expected == 5, pins
assert len([x for x in pins if x[0] < p.rect.width/2]) == 2, pins
assert len([x for x in pins if x[0] >= p.rect.width/2]) == 3, pins
p.get_pixmap(matrix=fitz.Matrix(1.05,1.05),alpha=False).save(dest/'08-actual-pdf-page-4-raster.png')
evidence={'actualPdfPages':len(doc),'A3LandscapePoints':shape,
          'actualOrangePinVectors':pins,'expectedPrintDomPinCount':expected,
          'page4png':'08-actual-pdf-page-4-raster.png'}
(dest/'pdf-vector-results.json').write_text(json.dumps(evidence,indent=2)+'\n')
print(json.dumps(evidence))
