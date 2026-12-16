"""Check the actual Chromium PDF contains the seven painted vector primitives."""
from pathlib import Path
import json
import hashlib
import sys
import fitz

out=Path(sys.argv[1])
proof=json.loads((out/'results.json').read_bytes())
assert proof['status']=='PASS'
f=out/'actual-editable-svg-vector.pdf'
wanted={'rect':'d91d3b','circle':'136cc8','ellipse':'14a849','line':'202020','polyline':'823ac6','polygon':'d79333','path':'184b61'}
with fitz.open(f) as pdf:
    assert len(pdf)==4
    page=pdf[-1]
    assert page.get_images(full=True)==[]
    draws=page.get_drawings()
    outShapes={}
    for name,color in wanted.items():
        expected=tuple(int(color[i:i+2],16)/255 for i in range(0,6,2))
        field='color' if name in ('line','polyline') else 'fill'
        matches=[r for r in draws if r[field] and all(abs(x-y)<.02 for x,y in zip(r[field],expected))]
        assert len(matches)==1,(name,len(matches))
        r=matches[0]
        forms=[x[0] for x in r['items']]
        if name in ('circle','ellipse','rect'): assert 'c' in forms,(name,forms)
        if name in ('line','polyline','polygon','path'): assert all(x=='l' for x in forms),(name,forms)
        outShapes[name]={'paint':'#'+color, 'drawingVerbs':forms, 'boundingBox':[round(x,3) for x in r['rect']]}
    page.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False).save(out/'07-real-pdf-vector-page-raster.png')
    result={'pageCount':len(pdf),'rasterImageObjectsOnVectorPage':0,'vectorPaints':outShapes,'pdfSHA256':hashlib.sha256(f.read_bytes()).hexdigest()}
    (out/'pdf-vector-verification.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result))
