"""Listen on the original isolated simulator, no simulated faults in normal rounds.
Log receive/send witness metadata, not request bodies, credentials, or tokens."""
import json,os,time
from urllib.parse import urlsplit
import rr226_office_fixture as base
phase_route='/api/v1/portfolio/query/projects'
def log(event,route,**x):
 print(json.dumps(dict(event=event,route=route,monoNs=time.monotonic_ns(),pid=os.getpid(),**x)),flush=True)
class Audited(base.Handler):
 def do_POST(self):
  route=urlsplit(self.path).path
  if route==phase_route:log('query-request-start',route)
  try:super().do_POST()
  except (ConnectionResetError,BrokenPipeError) as e:
   log('query-incoming-connection-ended',route,errorType=type(e).__name__)
   raise
  except Exception as e:
   log('unexpected-handler-exception',route,errorType=type(e).__name__)
   raise
 def send(self,status,data,mime='application/json',headers=None):
  route=urlsplit(self.path).path
  if route==phase_route:log('query-response-start',route,status=status)
  ret=super().send(status,data,mime,headers)
  if route==phase_route:log('query-response-returned',route,status=status)
  return ret
if __name__=='__main__':
 assert not base.MODE.exists(),'unexpected simulator fault mode'
 class Server(base.ThreadingHTTPServer):
  allow_reuse_address=True
 with Server(('127.0.0.1',base.PORT),Audited) as s:
  log('ready','loopback',port=base.PORT)
  s.serve_forever()
