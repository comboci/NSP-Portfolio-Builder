"""Verify true Chromium PDF MediaBoxes, nonblank foreground and exact synthetic object bounds."""
from pathlib import Path
import json,sys,fitz,hashlib
root=Path(sys.argv[1]);expected_color=(40,90,125);records=[]
for folder,custom in [(root,False),(root/'custom-scene',True)]:
  for orientation,mm,stock,custom_size in [('portrait',(210,297),(595,842),(713,1008)),('landscape',(297,210),(842,595),(1008,713))]:
    base='A4-'+orientation;p=folder/(base+'.pdf')
    info={'scene':'custom' if custom else 'standard','orientation':orientation}
    try:
      f=fitz.open(p);info['pageCount']=len(f);pg=f[0];info['mediaBoxPoints']=[round(pg.rect.width,3),round(pg.rect.height,3)]
      info['renderSHA256']=hashlib.sha256(p.read_bytes()).hexdigest()
      xy=tuple(v*72/25.4 for v in mm);assert len(f)==3 and all(abs(a-b)<1 for a,b in zip(info['mediaBoxPoints'],xy))
      assert all(abs(x.rect.width-210*72/25.4)<1 and abs(x.rect.height-297*72/25.4)<1 for x in [f[1],f[2]])
      pix=pg.get_pixmap(matrix=fitz.Matrix(1,1),alpha=False); pix.save(folder/(base+'-actual-print-page-1.png'))
      colored=[]
      for y in range(pix.height):
        line=pix.samples_mv[y*pix.stride:(y+1)*pix.stride]
        for x in range(pix.width):
          rgb=line[x*pix.n:x*pix.n+3]
          if all(abs(rgb[i]-c)<=3 for i,c in enumerate(expected_color)):colored.append((x,y))
      info['markedInkPixels']=len(colored);assert colored, 'No pixels of the application-measured object were found'
      bbox=[min(x for x,y in colored),min(y for x,y in colored),max(x for x,y in colored)+1,max(y for x,y in colored)+1]
      info['markedInkBoundingBoxPixelsAt72Dpi']=bbox
      scene=custom_size if custom else stock
      scale=min(xy[0]/scene[0],xy[1]/scene[1])
      target=[100*scale,125*scale,150*scale,170*scale]
      info['independentlyExpectedSceneProjection']=target
      assert all(abs(a-b)<4 for a,b in zip(bbox,target)),(bbox,target)
      info['status']='PASS'
    except Exception as err: info.update(status='FAIL',error=repr(err))
    records.append(info)
print(json.dumps(records,indent=2))
sys.exit(0 if all(x['status']=='PASS' for x in records) else 1)
