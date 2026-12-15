"""Independent PDF raster endpoint, rotation, color and stroke check for the actual printed line."""
import collections,fitz,math,json,sys
from pathlib import Path
r=Path(sys.argv[1]); doc=fitz.open(r/'line-native.pdf');assert len(doc)==4
pg=doc[-1];assert abs(pg.rect.width-595)<1 and abs(pg.rect.height-842)<1
pix=pg.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False)
pix.save(r/'line-physical-last-page.png')
pts=[]
for x in range(114,288):
 for y in range(98,189):
  c=pix.pixel(x,y)
  if all(abs(a-b)<=4 for a,b in zip(c,(166,40,69))):pts.append((x+.5,y+.5))
assert len(pts)>500,len(pts)
mx=sum(x for x,y in pts)/len(pts); my=sum(y for x,y in pts)/len(pts)
vx=sum((x-mx)**2 for x,y in pts);vy=sum((y-my)**2 for x,y in pts)
vxy=sum((x-mx)*(y-my) for x,y in pts)
ang=math.atan2(2*vxy,vx-vy)/2
cos,sin=math.cos(ang),math.sin(ang)
p=[((x-mx)*cos+(y-my)*sin,-(x-mx)*sin+(y-my)*cos) for x,y in pts]
along=max(a for a,b in p)-min(a for a,b in p)
across=max(b for a,b in p)-min(b for a,b in p)
assert abs(math.degrees(ang)-24)<1.5,math.degrees(ang)
assert abs(along-165)<4,along
assert 4<across<7.5,across
assert abs(mx-200.5)<3 and abs(my-142.5)<5,(mx,my)
print(json.dumps(dict(status='PASS',pages=len(doc),pagePoints=[pg.rect.width,pg.rect.height],center=[mx,my],projectedEndpoints=[[mx-along/2*cos,my-along/2*sin],[mx+along/2*cos,my+along/2*sin]],rotation=math.degrees(ang),length=along,stroke=across,paintedPixels=len(pts)),indent=2))
