"""Actual Portfolio/SQLite paired with isolated synthetic Office, no real Office IO."""
import hashlib,http.cookiejar,json,os,pathlib,sqlite3,subprocess,sys,tempfile,time,urllib.error,urllib.request
lab=pathlib.Path(os.environ['PB_LAB']).resolve(); repo=lab/'repo'; out=lab/'output/RR-191';out.mkdir(parents=True,exist_ok=True)
assert (lab/'.pb-disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01'
assert [z.split(':')[0].strip() for z in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
seed=pathlib.Path(sys.argv[1]).resolve();assert seed.is_relative_to(lab/'data'); data=pathlib.Path(tempfile.mkdtemp(prefix='rr191-auth-',dir=lab/'data'));(data/'database').mkdir();(data/'assets').mkdir()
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
  initial=None; outcomes=[]
  for case,expected,expected_detail in [('normal',200,None),('login-different',503,'Office login returned a different account.'),('me-different',503,'Office session identity differs from login.'),('missing-cookie',503,'Office did not issue its authentication cookie.'),('wrong-password',503,'HTTP 401')]:
   mode.write_text(json.dumps({'authFixtureCase':case}))
   with (out/(case+'-kestrel.log')).open('w') as server_log:
    pb=subprocess.Popen(args,cwd=repo/'server',env=env,stdout=server_log,stderr=subprocess.STDOUT)
    try:
     health=ready(app+'/api/health',200)[1]; assert health['databaseProvider']=='SQLite'
     config=request(app+'/api/v1/office-connection')[1]
     before=request(app+'/api/v1/workspace')[1];initial=initial or before;assert before==initial
     inp={'baseUrl':origin,'userName':auth['username'],'password':auth['password'] if case!='wrong-password' else 'deliberately-wrong-local-fixture'}
     result=request(app+'/api/v1/office-connection/test',inp)
     assert result[0]==expected,(case,result)
     if expected_detail: assert expected_detail in result[1]['message'],(case,result)
     else: assert result[1]['authenticated'] and not result[1]['saved'] and all(result[1][k] for k in ('projects','persons','companies'))
     assert request(app+'/api/v1/office-connection')[1]==config
     assert request(app+'/api/v1/workspace')[1]==initial
     outcomes.append({'case':case,'status':result[0],'detail':result[1].get('message'),'authenticated':result[1].get('authenticated',False),'configurationUnchanged':True,'workspaceUnchanged':True})
    finally: stop(pb)
  with sqlite3.connect(dbfile.as_uri()+'?mode=ro',uri=True) as db:
   v,payload=db.execute('SELECT Revision,Payload FROM PB_Workspace').fetchone();assert v==initial['revision'];assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok';assert not db.execute('PRAGMA foreign_key_check').fetchall()
  report={'status':'PASS','officeReference':{'path':'src/NSPOffice.Api/Controllers/AuthController.cs','blob':'3d7b12e33be104cb93d1f95691a47176e2b7e66d','routes':['POST /api/v1/auth/login','GET /api/v1/auth/me'],'sourceLines':[[17,29],[113,137],[149,155]]},'directSimulator':{'loginStatus':200,'cookieNames':exact[2],'meStatus':200,'noCookieStatus':401,'wrongPasswordStatus':401,'identityExact':True},'portfolioActual':outcomes,'localOnly':True,'sqlite':{'revision':v,'payloadSHA':hashlib.sha256(payload.encode()).hexdigest(),'integrity':'ok','foreignKeys':[]}}
  (out/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
  print(json.dumps(report,ensure_ascii=False))
 finally:
  stop(sim)
  if orig is None:mode.unlink(missing_ok=True)
  else:mode.write_bytes(orig)
