"""Independently sample the actual Chromium-produced A4 PDF colors with the same source/destination layers."""
from pathlib import Path
import fitz,json,sys
out=Path(sys.argv[1]); samples={}
blue=(18,97,180);red=(201,41,63);white=(255,255,255)
for name,target in [('hidden-layer',(blue,white,blue)),('visible-layer',(red,red,blue))]:
 doc=fitz.open(out/(name+'.pdf'));assert len(doc)==4
 pg=doc[-1];assert abs(pg.rect.width-595)<1 and abs(pg.rect.height-842)<1
 pix=pg.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False);pix.save(out/(name+'-physical-last-page.png'))
 data={k:pix.pixel(x,y) for k,x,y in [('overlap',233,193),('red-only',170,150),('blue-only',325,220)]}
 for measured,expected in zip(data.values(),target):assert all(abs(a-b)<=4 for a,b in zip(measured,expected)),(name,data,expected)
 samples[name]={'pageCount':len(doc),'pagePoints':[pg.rect.width,pg.rect.height],'actualRGB':data}
print(json.dumps({'status':'PASS','samples':samples},indent=2))
