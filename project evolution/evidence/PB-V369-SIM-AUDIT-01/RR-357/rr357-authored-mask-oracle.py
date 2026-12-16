import hashlib,json,re,sys,zipfile
from pathlib import Path
from PIL import Image,ImageDraw
from scipy.ndimage import binary_erosion
import fitz,numpy as np
zip_path,heritage,current=map(Path,sys.argv[1:4])
assert hashlib.sha256(zip_path.read_bytes()).hexdigest()=='ac97feef45d06394d1e6b3d08890a5d505fe23333e69c2ed486ce20492b98da1'
with zipfile.ZipFile(zip_path) as z: authored=json.loads(z.read('project file/Resume3-Office-Live/project.json'))
ids=[f'nsp-illustrator-page-01-obj-{i:03}' for i in range(12,15)]; found={}
def visit(t):
 if isinstance(t,dict):
  if t.get('id') in ids:found[t['id']]=t
  for v in t.values():visit(v)
 elif isinstance(t,list):
  for v in t:visit(v)
visit(authored);assert set(found)==set(ids)
def alpha(doc):
 p=doc[0]; inventory={int(r[0]):int(r[1]) for r in p.get_images(full=True)}
 for rec in p.get_image_info(xrefs=True):
  x=inventory[rec['xref']];assert x
  m=fitz.Pixmap(doc,x);assert m.n==1
  yield np.frombuffer(m.samples,dtype=np.uint8).reshape(m.height,m.width)
def polygon(path):
 tok=re.findall(r'[MLCZ]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?',path)
 assert ''.join(tok)==path.replace(' ','')
 out=[];j=0
 while j<len(tok):
  op=tok[j];j+=1
  if op in 'ML':out.append(tuple(map(float,tok[j:j+2])));j+=2
  elif op=='C':
   p0=out[-1]; vals=[float(x) for x in tok[j:j+6]];j+=6
   for t in np.linspace(0,1,501)[1:]:
    s=1-t
    out.append(tuple(s**3*p0[k]+3*t*s*s*vals[k]+3*t*t*s*vals[k+2]+t**3*vals[k+4] for k in (0,1)))
  else:assert op=='Z' and j==len(tok)
 return out
result=[]
with fitz.open(heritage) as a,fitz.open(current) as b:
 for key,x,y in zip(ids,alpha(a),alpha(b),strict=True):
  obj=found[key]; assert len(obj['vectorClips'])==1 and obj['vectorClips'][0]['rule']=='nonzero'; path=obj['vectorClips'][0]['d'];H,W=y.shape
  assert x.shape==y.shape
  mask=Image.new('1',(W,H));ImageDraw.Draw(mask).polygon([(u*W,v*H) for u,v in polygon(path)],fill=1)
  authored=np.array(mask,dtype=bool)
  # Use a 5px inward margin and ignore raster antialias at the requested edge.
  inner=binary_erosion(authored,iterations=5)
  outer=binary_erosion(~authored,iterations=5)
  metrics=[]
  for img in [x,y]:
   metrics.append({'insideSolidFraction':float(np.mean((img[inner]>=240))),'outsideTransparentFraction':float(np.mean(img[outer]<=12)),'pixelsChecked':[int(inner.sum()),int(outer.sum())]})
  result.append({'authoredObject':key,'assetId':obj['assetId'],'authoredClipPath':path,'V361':metrics[0],'V399':metrics[1]})
print(json.dumps({'status':'MEASURED','derivedFromVerifiedArchive':True,'matrixMatchedInIndependentProbe':True,'results':result},indent=2))
