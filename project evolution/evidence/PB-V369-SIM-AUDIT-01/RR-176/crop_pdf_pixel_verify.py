"""Independent genuine PDF raster evidence for rectangle/circle crop and replacement."""
import hashlib
import json
import sys
from pathlib import Path
import fitz

out=Path(sys.argv[1])
m=json.loads((out/'results.json').read_bytes())
assert all(m.get(k) for k in ('printRectangle','printCircle','printReplacement'))
labels=[('04-rectangle-red','red'),('06-circle-red','red'),('08-circle-blue','blue')]
seen={}
for name,wanted in labels:
    f=out/(name+'.pdf')
    with fitz.open(f) as pdf:
        assert len(pdf)>=4
        target=pdf[-1]; pix=target.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False,colorspace=fitz.csRGB)
        assert pix.n==3
        rgb=pix.samples
        found={c:[] for c in ['red','blue']}
        for k in range(0,len(rgb),3):
            r,g,b=rgb[k:k+3]
            if r>140 and g<100 and b<135 and r-g>70: found['red'].append(k//3)
            if b>140 and r<100 and 52<g<170 and b-r>80: found['blue'].append(k//3)
        indices=found[wanted]; opposite=len(found['blue' if wanted=='red' else 'red'])
        assert len(indices)>5000 and opposite<80,(name,len(indices),opposite)
        x=[i%pix.width for i in indices]
        y=[i//pix.width for i in indices]
        dims=[min(x),min(y),max(x),max(y)]
        assert dims[0]>0 and dims[1]>0 and dims[2]<pix.width-1 and dims[3]<pix.height-1
        pix.save(out/(name+'-actual-PDF-raster.png'))
        seen[name]={'pages':len(pdf),'presentColor':wanted,'pixels':len(indices),'unwantedPixels':opposite,'boundingBox':dims,
            'documentSHA256':hashlib.sha256(f.read_bytes()).hexdigest()}
a,b,c=[seen[x] for x,y in labels]
assert a['pages']==b['pages']==c['pages']
assert .25 < b['pixels']/a['pixels'] < .89,(a,b)
assert .8 < c['pixels']/b['pixels'] < 1.15,(b,c)
assert all(abs(p-q) < 5 for p,q in zip(b['boundingBox'],c['boundingBox'])),(b,c)
(out/'pdf-pixel-verification.json').write_text(json.dumps(seen,indent=2)+'\n')
print(json.dumps(seen))
