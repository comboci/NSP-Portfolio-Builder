import hashlib,json,sys
from pathlib import Path
import fitz
import numpy as np
from PIL import Image
from scipy import ndimage
heritage,current,out=map(Path,sys.argv[1:4]);out.mkdir(exist_ok=True)
digest=lambda b:hashlib.sha256(b).hexdigest()
def page_check(doc,p):
 def box(a):return [round(v,4) for v in list(a)]
 items=[]
 for block in p.get_text('dict',flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)['blocks']:
  for line in block.get('lines',[]):
   for span in line['spans']:
    items.append(dict(text=span['text'],font=span['font'],size=round(span['size'],4),box=box(span['bbox'])))
 images=[]
 for info in p.get_image_info(hashes=True, xrefs=True):
  images.append(dict(width=info['width'],height=info['height'],box=box(info['bbox']),digest=info['digest'].hex()))
 return dict(box=box(p.rect),media=box(p.mediabox),crop=box(p.cropbox),text=items,images=images)
files=[]
with fitz.open(heritage) as a, fitz.open(current) as b:
 count=[a.page_count,b.page_count];res=[]
 for i in range(3):
  pa,pb=a[i],b[i]; ca,cb=page_check(a,pa),page_check(b,pb)
  pfx=f'intro-{i+1:02d}'
  assert pa.rotation==pb.rotation==0
  results=[]
  for dpi in [144,288]:
   x=pa.get_pixmap(dpi=dpi,colorspace=fitz.csRGB,alpha=False);y=pb.get_pixmap(dpi=dpi,colorspace=fitz.csRGB,alpha=False)
   first=np.frombuffer(x.samples,dtype=np.uint8).reshape(x.height,x.width,3)
   second=np.frombuffer(y.samples,dtype=np.uint8).reshape(y.height,y.width,3)
   H,W=min(x.height,y.height),min(x.width,y.width)
   first=first[:H,:W];second=second[:H,:W]
   delta=np.abs(first.astype(np.int16)-second.astype(np.int16)).max(axis=2)
   flat=np.ones((H,W),dtype=bool)
   # Any local high contrast transition marks an edge in either native raster; a narrow
   # tolerance approximates raster/antialias fringes, never relabels remaining interior.
   for arr in [first,second]:
    edge=np.zeros((H,W),bool)
    for k in range(3):
     ch=arr[:,:,k]
     edge|=ndimage.maximum_filter(ch,3).astype(int)-ndimage.minimum_filter(ch,3).astype(int)>12
    flat&=~ndimage.binary_dilation(edge,iterations=max(1,round(dpi/144)))
   changed=delta>0;strong=delta>=24; interior=strong&flat
   # Maintain actual top-left page origin for primary evidence; report pure integer
   # shifts only as diagnostic controls, not used to certify exact rendering.
   off=[]
   for dy in [-1,0,1]:
    for dx in [-1,0,1]:
     aa=first[2:H-2,2:W-2];bb=second[2+dy:H-2+dy,2+dx:W-2+dx]
     d2=np.abs(aa.astype(np.int16)-bb.astype(np.int16)).max(axis=2)
     off.append((int((d2>=24).sum()),dx,dy))
   best=min(off)
   yy,xx=np.where(strong); bb=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)] if len(yy) else None
   results.append(dict(dpi=dpi,shapes=[[x.width,x.height],[y.width,y.height]],matchedTopLeft=True,changed=int(changed.sum()),strong=int(strong.sum()),strongInterior=int(interior.sum()),interiorEdgeClassApproximate=True,strongBBox=bb,bestIntegerPhaseTrial=dict(strong=best[0],dx=best[1],dy=best[2]),pixels=W*H))
   if dpi==144:
    for name,pix in [('V361',x),('V399',y)]:
     fn=f'{pfx}-{name}-genuine-pdf-raster.png'; pix.save(out/fn);files.append(fn)
    vis=np.round(first.astype(np.float32)*.47+255*.53).astype(np.uint8)
    vis[strong]=[238,139,31];vis[interior]=[198,29,51]
    fn=f'{pfx}-measured-raster-overlay.png';Image.fromarray(vis,'RGB').save(out/fn);files.append(fn)
  res.append(dict(page=i+1,physicalPageMetrics=[{k:ca[k] for k in ['box','media','crop']},{k:cb[k] for k in ['box','media','crop']}],exactBox=all(ca[k]==cb[k] for k in ['box','media','crop']),nativeText=[ca['text'],cb['text']],exactTextStringOrder=[x['text'] for x in ca['text']]==[x['text'] for x in cb['text']],exactTextGeometry=ca['text']==cb['text'],images=[ca['images'],cb['images']],exactImagePixelsAndPlacement=ca['images']==cb['images'],rasters=results))
result=dict(status='MEASURED',engine=fitz.VersionBind,profile='same MuPDF DeviceRGB no alpha, true page top-left at same DPI, intrinsic PDF page boxes; phase trials diagnostic only',documents=[dict(pages=n,sha256=digest(p.read_bytes())) for n,p in zip(count,[heritage,current])],results=res,pictures=[dict(path=f,sha256=digest((out/f).read_bytes())) for f in files])
(out/'native-origin-comparison.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
print(json.dumps([dict(page=x['page'],exactBox=x['exactBox'],exactTextStringOrder=x['exactTextStringOrder'],exactTextGeometry=x['exactTextGeometry'],exactImagePixelsAndPlacement=x['exactImagePixelsAndPlacement'],rasters=x['rasters']) for x in res],indent=2))
