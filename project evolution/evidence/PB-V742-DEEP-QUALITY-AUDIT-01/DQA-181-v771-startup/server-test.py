import os,pathlib,subprocess,time,urllib.request,json,sqlite3,hashlib,statistics,platform
base=pathlib.Path(os.environ['base']);out=pathlib.Path(__file__).parent
dll=pathlib.Path(os.environ['dll']);origin=os.environ['PB_LOOPBACK_ORIGIN'];db=pathlib.Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18868' and db.is_relative_to(pathlib.Path(os.environ['HOME']).parent.resolve())
def digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
before=digest();records=[]
for i in range(5):
 path=out/f'server-{i+1}.log'
 with path.open('w') as logs:
  t=time.perf_counter();proc=subprocess.Popen([str(base/'vendors/dotnet/dotnet'),str(dll),'--urls',origin],cwd=dll.parent,stdout=logs,stderr=subprocess.STDOUT)
  try:
   deadline=t+30
   while time.perf_counter()<deadline:
    assert proc.poll() is None
    try:
     with urllib.request.urlopen(origin+'/api/v1/health',timeout=1) as response:
      assert response.status==200
      health=json.loads(response.read());ready=time.perf_counter();break
    except (OSError,ValueError):time.sleep(.025)
   else:raise RuntimeError('Health did not respond')
   pstatus=pathlib.Path(f'/proc/{proc.pid}/status').read_text();rss=next(x for x in pstatus.splitlines() if x.startswith('VmRSS:'))
   records.append({'trial':i+1,'readyMs':round((ready-t)*1000,3),'health':health,'processRss':rss})
  finally:
   proc.terminate()
   try:proc.wait(timeout=10)
   except subprocess.TimeoutExpired:proc.kill();proc.wait(timeout=5)
 assert digest()==before
with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
vals=[r['readyMs'] for r in records];summary={'n':len(vals),'medianMs':statistics.median(vals),'minMs':min(vals),'maxMs':max(vals)}
proof={'version':'V771','task':'DQA-181','scope':'Five fresh server process launches on previously initialized synthetic SQLite file, measured process spawn until first ordinary HTTP200 health. Poll resolution about 25ms; OS disk cache not flushed; no production extrapolation.','records':records,'summary':summary,'sqliteExact':True,'platform':platform.platform()}
(out/'server-startup-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('SERVER STARTUP MEASURED',summary,flush=True)
