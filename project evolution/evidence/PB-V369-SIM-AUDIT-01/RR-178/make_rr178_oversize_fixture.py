"""Write the deterministic, genuinely valid 5120x1280 RGBA PNG used to check the designed upload cap."""
import hashlib
from pathlib import Path
import struct
import sys
import zlib

w,h=5120,1280
row=b'\0'+bytes([61,135,203,255])*w
def chunk(t,p):
    return struct.pack('>I',len(p))+t+p+struct.pack('>I',zlib.crc32(p,zlib.crc32(t)))
raw=zlib.compress(row*h,0)
path=Path(sys.argv[1])
data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+chunk(b'IDAT',raw)+chunk(b'IEND',b'')
path.write_bytes(data)
print(len(data),hashlib.sha256(data).hexdigest())
