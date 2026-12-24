import json,io
from PIL import Image
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from urllib.parse import urlsplit,parse_qs
identity={"id":1,"username":"qa-portfolio","surface":"desktop","mustChangePassword":False,"projectPartyMigrationBlocking":False}
profiles=[{"id":71,"name":"QA Map Profile"}]
rows=[
 {"id":101,"hotelId":201,"propertyName":"QA A","projectName":"QA P1","countryCode":"IR","city":"تهران","cityEn":"Tehran","province":"تهران","provinceEn":"Tehran","latitude":35.69,"longitude":51.39,"hotelStars":3,"portfolioYear":2025},
 {"id":102,"hotelId":201,"propertyName":"QA A","projectName":"QA P2","countryCode":"IR","city":"تهران","cityEn":"Tehran","province":"تهران","provinceEn":"Tehran","latitude":35.69,"longitude":51.39,"hotelStars":3,"portfolioYear":2025},
 {"id":103,"hotelId":202,"propertyName":"QA B","projectName":"QA P3","countryCode":"IR","city":"شیراز","cityEn":"Shiraz","province":"فارس","provinceEn":"Fars","latitude":29.59,"longitude":52.58,"hotelStars":4,"portfolioYear":2025},
 {"id":104,"hotelId":203,"propertyName":"QA C","projectName":"QA P4","countryCode":"TR","cityEn":"Istanbul","latitude":41.01,"longitude":28.97,"hotelStars":5,"portfolioYear":2025},
 {"id":105,"hotelId":204,"propertyName":"QA D","projectName":"QA P5","countryCode":"ZZ","hotelStars":4,"portfolioYear":2025}
]
png=io.BytesIO()
pic=Image.new('RGB',(41,29),(98,142,70));pic.putpixel((0,0),(22,91,180));pic.save(png,format='PNG')
raw_image=png.getvalue()
small=io.BytesIO(); Image.new("RGB",(19,13),(150,70,182)).save(small,format="PNG"); small_image=small.getvalue()
class H(BaseHTTPRequestHandler):
 def emit(self,status,payload,cookie=False):
  raw=json.dumps(payload,ensure_ascii=False).encode();self.send_response(status);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)))
  if cookie:self.send_header("Set-Cookie","NSPOffice.Auth=synthetic-test; Path=/; HttpOnly; SameSite=Strict")
  self.end_headers();self.wfile.write(raw)
 def do_POST(self):
  if self.headers.get('Transfer-Encoding','').lower()=='chunked':
   blocks=[];size=0
   while True:
    n=int(self.rfile.readline(64).split(b';',1)[0].strip(),16)
    if n==0:self.rfile.readline(4096);break
    size+=n
    if size>32768: self.emit(400,{'error':'fixture request too large'});return
    blocks.append(self.rfile.read(n));assert self.rfile.read(2)==b'\r\n'
   raw=b''.join(blocks)
  else:
   n=int(self.headers.get('Content-Length','0'))
   if n>32768:self.emit(400,{'error':'fixture request too large'});return
   raw=self.rfile.read(n)
  if self.path=='/api/v1/auth/login' and json.loads(raw)=={"username":"qa-portfolio","password":"synthetic-fixture-only","surface":"desktop"}:self.emit(200,identity,True)
  else:self.emit(404,{"error":"unsupported synthetic route"})
 def do_GET(self):
  url=urlsplit(self.path)
  if 'NSPOffice.Auth=synthetic-test' not in self.headers.get('Cookie',''):self.emit(401,{"error":"synthetic session required"});return
  if url.path=='/api/v1/auth/me':self.emit(200,identity)
  elif url.path=='/api/v1/portfolio/profiles':self.emit(200,profiles)
  elif url.path=='/api/v1/portfolio/projects' and parse_qs(url.query).get('profileId')==['71']:self.emit(200,rows)
  elif url.path=='/api/v1/projects/101/images':
   self.emit(200,{'items':[{'role':'large','managedFileId':901,'name':'QA mock hotel.png','contentType':'image/png','width':41,'height':29,'sizeBytes':len(raw_image)},{'role':'small','managedFileId':911,'name':'QA small.png','contentType':'image/png','width':19,'height':13,'sizeBytes':len(small_image)}]})
  elif url.path=='/api/v1/projects/101/images/files/901':
   self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(len(raw_image)));self.end_headers();self.wfile.write(raw_image)
  elif url.path=='/api/v1/projects/101/images/files/911':
   self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(len(small_image)));self.end_headers();self.wfile.write(small_image)
  elif url.path in ['/api/v1/projects/'+str(i)+'/images' for i in (102,103,104,105)]:
   self.emit(200,{'items':[]})
  else:self.emit(404,{"error":"unsupported synthetic route"})
ThreadingHTTPServer(('127.0.0.1',18987),H).serve_forever()
