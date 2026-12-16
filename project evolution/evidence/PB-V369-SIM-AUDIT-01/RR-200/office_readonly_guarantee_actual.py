"""Actual Portfolio/SQLite paired with isolated synthetic Office, no real Office IO."""
import hashlib,http.cookiejar,json,os,pathlib,sqlite3,subprocess,sys,tempfile,time,urllib.error,urllib.request
lab=pathlib.Path(os.environ['PB_LAB']).resolve(); repo=lab/'repo'; out=lab/'output/RR-200';out.mkdir(parents=True,exist_ok=True)
assert (lab/'.pb-disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01'
assert [z.split(':')[0].strip() for z in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
seed=pathlib.Path(sys.argv[1]).resolve();assert seed.is_relative_to(lab/'data'); data=pathlib.Path(tempfile.mkdtemp(prefix='rr200-readonly-',dir=lab/'data'));(data/'database').mkdir();(data/'assets').mkdir()
dbfile=data/'database/Portfolio.db'
with sqlite3.connect(seed.as_uri()+'?mode=ro',uri=True) as db: db.execute('VACUUM INTO ?',(str(dbfile),))
with sqlite3.connect(dbfile) as cloned: assert cloned.execute("PRAGMA journal_mode=WAL").fetchone()[0]=="wal"
origin='http://127.0.0.1:'+os.environ['PB_OFFICE_PORT']; app='http://127.0.0.1:'+os.environ['PB_APP_PORT']
mode=lab/'data/office-fixture/mode.json'; secrets=mode.with_name('secrets.json'); orig=mode.read_bytes() if mode.exists() else None
mode.unlink(missing_ok=True)
env={**os.environ,'Portfolio__DataRoot':str(data)}
args=['dotnet',str(repo/'server/bin/Release/net10.0/NSP.Portfolio.Server.dll')]
def stop(proc):
 if proc.poll() is None:
  proc.terminate()
  try:proc.wait(4)
  except subprocess.TimeoutExpired:proc.kill();proc.wait()
def request(url,body=None,opener=None,headers=None):
 h={'Accept':'application/json',**(headers or {})}
 x=None if body is None else json.dumps(body).encode()
 if x is not None:h.update({'Content-Type':'application/json','X-NSP-Write':'1'})
 q=urllib.request.Request(url,data=x,headers=h)
 try:r=(opener or urllib.request.build_opener(urllib.request.ProxyHandler({}))).open(q,timeout=15)
 except urllib.error.HTTPError as e:r=e
 with r:
  bs=r.read()
  return r.status,json.loads(bs) if bs else {},[k.split('=',1)[0] for k in r.headers.get_all('Set-Cookie',[])]
def ready(url,status):
 for _ in range(120):
  try:
   r=request(url)
   if r[0]==status:return r
  except (OSError,ValueError):pass
  time.sleep(.06)
 raise RuntimeError('Not ready: '+url)
with (out/'isolated-simulator.log').open('w') as log:
 sim=subprocess.Popen([sys.executable,str(pathlib.Path(__file__).with_name('office_fixture.py'))],env=os.environ,stdout=log,stderr=subprocess.STDOUT)
 try:
  assert ready(origin+'/api/v1/auth/me',401)[0]==401
  auth=json.loads(secrets.read_bytes()); jar=http.cookiejar.CookieJar()
  opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(jar))
  exact=request(origin+'/api/v1/auth/login',{**auth,'surface':'desktop'},opener,{'Origin':origin})
  me=request(origin+'/api/v1/auth/me',opener=opener)
  wrong=request(origin+'/api/v1/auth/login',{**auth,'password':'deliberately-wrong-local-fixture','surface':'desktop'},headers={'Origin':origin})
  assert exact[0]==200 and exact[2]==['NSPOffice.Auth'] and me[0]==200 and exact[1]==me[1] and wrong[0]==401
  assert me[1]['username']==auth['username'] and me[1]['id']==9001
  with (out/'actual-portfolio.log').open('w') as server_log:
   pb=subprocess.Popen(args,cwd=repo/'server',env=env,stdout=server_log,stderr=subprocess.STDOUT)
   try:
    h=ready(app+'/api/health',200)[1];assert h['databaseProvider']=='SQLite'
    cfg=request(app+'/api/v1/office-connection')[1];before=request(app+'/api/v1/workspace')[1]
    # Use actual tested route then actual configured Save route.
    inp={'baseUrl':origin,'userName':auth['username'],'password':auth['password']}
    wr=urllib.request.Request(app+'/api/v1/office-connection',method='PUT',data=json.dumps(inp).encode(),headers={'X-NSP-Write':'1','Content-Type':'application/json'})
    with urllib.request.urlopen(wr,timeout=15) as reply:saved=json.load(reply)
    cid=saved['connectionId'];assert saved['saved'] and len(cid)==64
    def schema():return request(app+'/api/v1/office-query/projects/schema?connectionId='+cid)
    def preview(**x):return request(app+'/api/v1/office-query/preview',{'entity':'projects','connectionId':cid,'sort':'id','page':1,'fields':['id','projectName','propertyName','portfolioExportName','description'],**x})
    def field(n,op,v):return {'field':n,'operator':op,'value':v}
    def queries():return sum(1 for row in map(json.loads,(out/'isolated-simulator.log').read_text().splitlines()) if row.get('method')=='POST' and row.get('route')=='/api/v1/portfolio/query/projects')
    assert schema()[0]==200; normal=preview();assert normal[0]==200
    image_list=request(app+'/api/v1/office-query/project-images?projectId=1001&connectionId='+cid);assert image_list[0]==200 and image_list[1]
    first=image_list[1][0]
    with urllib.request.urlopen(app+'/api/v1/office-query/project-image?projectId=1001&fileId='+first['fileId']+'&connectionId='+cid,timeout=10) as img:
     assert img.status==200 and img.headers.get_content_type()=='image/png'
     content=img.read();assert len(content)==first['sizeBytes']
    def parse(f):return [json.loads(x) for x in f.read_text().splitlines() if x.startswith('{')]
    log_file=out/'isolated-simulator.log'
    trace_before=parse(log_file)
    # Ask through the local Builder for a nonexistent mutation-looking
    # operation and ensure it does not reach the upstream connector at all.
    for verb,path in [('POST','/api/v1/office-query/projects/transfer'),('PUT','/api/v1/office-query/project-image')]:
     r=urllib.request.Request(app+path,method=verb,data=b'{}',headers={'Content-Type':'application/json','X-NSP-Write':'1'})
     try:
      response=urllib.request.urlopen(r,timeout=8)
      actual=response.status
     except urllib.error.HTTPError as err:actual=err.code
     assert actual in (404,405),(verb,path,actual)
    assert parse(log_file)==trace_before
    allowed_post={'/api/v1/auth/login',*[f'/api/v1/portfolio/query/{e}' for e in ('projects','persons','companies')]}
    import re,collections
    allowed_get=re.compile(r'^/api/v1/(auth/me|base/systems|portfolio/(query/(projects|persons|companies)/schema|profiles|projects)|projects/[0-9]+/images(?:/files/[0-9]+)?)$')
    accountable=collections.Counter();fixture_only=[]
    traces=[f for task in range(191,200) for f in sorted((lab/'output'/f'RR-{task}').glob('*simulator*.log'))]
    for f in [*traces,log_file]:
     for event in parse(f):
      if 'method' not in event:continue
      verb,path=event['method'],event['route']
      if verb=='PUT' and event.get('status')==403 and f.parent.name=='RR-199' and path=='/api/v1/projects/1001/images/large':
       fixture_only.append({'source':f.parent.name,'method':verb,'path':path,'status':403,'origin':'explicit direct negative fixture probe; not Builder-generated'});continue
      assert (verb=='GET' and allowed_get.fullmatch(path)) or (verb=='POST' and path in allowed_post),(f,verb,path)
      accountable[(verb,path)]+=1
    assert len(fixture_only)==1 and len(trace_before)>10
    after=request(app+'/api/v1/workspace')[1];assert after==before
    report={'status':'PASS','actualCurrentOfficeRequests':[z for z in trace_before if 'method'in z],'currentRejectedMutationLookalikes':[{'method':'POST','path':'/api/v1/office-query/projects/transfer'},{'method':'PUT','path':'/api/v1/office-query/project-image'}],'noUpstreamCallsForBoth':True,'crossWorkflowAccounting':[{'method':m,'path':p,'count':n} for (m,p),n in sorted(accountable.items())],'fixtureOnlyNegatives':fixture_only,'workspaceRevision':before['revision'],'localOnly':True}
    (out/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'status':'PASS','actualAllowedRequests':sum(accountable.values()),'explicitDeniedDirectNegative':len(fixture_only),'verifiedNoForwardMutationLookalikes':2}))
   finally:stop(pb)
 finally:
  stop(sim)
  if orig is None:mode.unlink(missing_ok=True)
  else:mode.write_bytes(orig)
