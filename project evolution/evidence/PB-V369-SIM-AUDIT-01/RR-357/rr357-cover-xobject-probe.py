import hashlib,json,sys
from PIL import Image
import fitz
import numpy as np
h=lambda b:hashlib.sha256(b).hexdigest()
a,b=map(fitz.open,sys.argv[1:3])
def assets(doc):
 p=doc[0]; metadata={int(r[0]):int(r[1]) for r in p.get_images(full=True)}
 out=[]
 for info in p.get_image_info(hashes=True,xrefs=True):
  x=info['xref']; smask=metadata[x]; pix=fitz.Pixmap(doc,x); m=fitz.Pixmap(doc,smask) if smask else None
  arr=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,pix.n)
  mask=None if m is None else np.frombuffer(m.samples,dtype=np.uint8).reshape(m.height,m.width,m.n)
  out.append((info,arr,mask,doc.xref_get_key(x,'Filter')[1]))
 return out
rows=[]
for (aa,ai,am,af),(ba,bi,bm,bf) in zip(assets(a),assets(b),strict=True):
 assert aa['bbox']==ba['bbox'] and ai.shape==bi.shape
 identical=np.all(ai==bi,axis=2); strong=np.max(np.abs(ai.astype(np.int16)-bi.astype(np.int16)),axis=2)>=24
 same_mask=(am is None and bm is None) or (am is not None and bm is not None and np.array_equal(am,bm))
 probe={'matrixUnchanged':aa['transform']==ba['transform'],'placementUnchanged': True,'nativePixels':list(ai.shape[:2][::-1]),'channelFilters':[af,bf],
 'decodedRgbSha256':[h(ai.tobytes()),h(bi.tobytes())],'sameAlphaPlane':same_mask,'alphaSha256':[None if m is None else h(m.tobytes()) for m in (am,bm)],
 'differentRgbPixels':int((~identical).sum()),'substantialRgbPixels':int(strong.sum())}
 for ix,m in enumerate([am,bm]):
  if m is not None:
   probe['opaquePixelsV'+['361','399'][ix]]=int((m[:,:,0]==255).sum())
   probe['strongInsideOpaqueV'+['361','399'][ix]]=int(np.sum(strong&(m[:,:,0]==255)))
 rows.append(probe)
print(json.dumps({'status':'MEASURED','coverDrawingObjects':[len(a[0].get_drawings()),len(b[0].get_drawings())],'pairs':rows},indent=2))
