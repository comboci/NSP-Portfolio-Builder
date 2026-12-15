"""Private loopback fixture host. Forward fixed backend paths to actual Portfolio Kestrel."""
import http.client
import json
import os
import pathlib
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit
L=pathlib.Path(os.environ['PB_LAB']).resolve()
assert (L/'.pb-disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01'
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
root=L/'output/RR-110/host'
app_port=int(os.environ['PB_APP_PORT']); host_port=int(os.environ['PB_OFFICE_PORT'])
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle_route(self):
        p=urlsplit(self.path)
        if p.path=='/sample.svg' and self.command=='GET':
            data=b'<svg xmlns="http://www.w3.org/2000/svg" width="72" height="32"><rect width="72" height="32" fill="#287767"/></svg>'
            self.send_response(200);self.send_header('Content-Type','image/svg+xml');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
        if p.path in ('/','/host.js') and self.command=='GET':
            data=(root/('index.html' if p.path=='/' else 'host.js')).read_bytes()
            types={'/':'text/html; charset=utf-8','/host.js':'text/javascript; charset=utf-8'}
            self.send_response(200);self.send_header('Content-Type',types[p.path]);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
        if not p.path.startswith('/backend/') or not p.path[8:].startswith(('/api/','/editor-static-','/fonts/','/portfolio-ui/','/Portfolio%20Instruction/')):
            self.send_error(404);return
        body_size=int(self.headers.get('Content-Length','0'))
        if not 0<=body_size<=16777216: self.send_error(400);return
        headers=dict(self.headers.items())
        headers={k:v for k,v in headers.items() if k.lower() not in ('connection','transfer-encoding','accept-encoding')}
        headers['Host']=f'127.0.0.1:{host_port}'
        endpoint=p.path[8:]+('?' + p.query if p.query else '')
        conn=http.client.HTTPConnection('127.0.0.1',app_port,timeout=12)
        try:
            conn.request(self.command,endpoint,self.rfile.read(body_size) if body_size else None,headers)
            res=conn.getresponse();data=res.read();self.send_response(res.status)
            for k,v in res.getheaders():
                if k.lower() not in ('connection','transfer-encoding','content-length','server','date'):
                    self.send_header(k,v)
            self.send_header('Content-Length',str(len(data)));self.end_headers()
            if self.command!='HEAD':self.wfile.write(data)
            print(json.dumps({'method':self.command,'route':p.path,'status':res.status}),flush=True)
        finally: conn.close()
    do_GET=do_POST=do_PUT=do_HEAD=handle_route
with ThreadingHTTPServer(('127.0.0.1',host_port),H) as httpd: httpd.serve_forever()
