"""Independent actual PDF raster test: detect the ellipse's fill and blank rectangular corners."""
import fitz,json,sys
from pathlib import Path
r=Path(sys.argv[1]);p=r/'ellipse-native.pdf';doc=fitz.open(p);assert len(doc)==4
pg=doc[-1];assert abs(pg.rect.width-595)<1 and abs(pg.rect.height-842)<1
pix=pg.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False)
pix.save(r/'ellipse-physical-last-page.png')
color=(139,36,128); pts={}
coords={'center':(146,149),'insideLeft':(82,148),'insideTop':(145,117),'firstCorner':(77,112),'oppositeCorner':(216,187),'outsideTop':(145,105)}
for name,(x,y) in coords.items():pts[name]=pix.pixel(x,y)
for k in ['center','insideLeft','insideTop']:assert all(abs(a-b)<4 for a,b in zip(pts[k],color)),(k,pts)
for k in ['firstCorner','oppositeCorner','outsideTop']:assert min(pts[k])>245,(k,pts)
print(json.dumps(dict(status='PASS',pdfPages=len(doc),size=[pg.rect.width,pg.rect.height],sampledColors=pts,logicalBounds=[75,110,145,80]),indent=2))
