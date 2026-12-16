import json,hashlib,struct,zlib
out={}
for pid in [1001,1002,1003]:
 result={}
 for i,(role,w,h,r,g,b) in enumerate([('large',640,420,205,27,38),('small',100,80,20,167,61),('square',128,128,39,73,208),('rectangle',320,100,217,152,15)],1):
  color=bytes(((r+pid)%256,g,b));scan=b'\0'+color*w
  def chunk(n,v):return len(v).to_bytes(4,'big')+n+v+(zlib.crc32(n+v)&0xffffffff).to_bytes(4,'big')
  img=bytes.fromhex('89504e470d0a1a0a')+chunk(b'IHDR',struct.pack('>2I5B',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(scan*h))+chunk(b'IEND',b'')
  result[role]=dict(width=w,height=h,file=str(10*pid+i),size=len(img),sha=hashlib.sha256(img).hexdigest())
 out[pid]=result
print(json.dumps(out))
