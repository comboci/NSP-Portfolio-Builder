"""Actual Portfolio/SQLite paired with isolated synthetic Office, no real Office IO."""
import hashlib,http.cookiejar,json,os,pathlib,sqlite3,subprocess,sys,tempfile,time,urllib.error,urllib.request
lab=pathlib.Path(os.environ['PB_LAB']).resolve(); repo=lab/'repo'; out=lab/'output/RR-199';out.mkdir(parents=True,exist_ok=True)
assert (lab/'.pb-disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01'
assert [z.split(':')[0].strip() for z in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
seed=pathlib.Path(sys.argv[1]).resolve();assert seed.is_relative_to(lab/'data'); data=pathlib.Path(tempfile.mkdtemp(prefix='rr199-parity-',dir=lab/'data'));(data/'database').mkdir();(data/'assets').mkdir()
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
    # Actual relation projection through the tested product, not only mock assertions.
    rel={'logic':'and','persons':{'filter':field('id','eq',2001),'fields':['id','displayName']},'companies':{'filter':field('id','eq',3001),'fields':['id','displayName']}}
    both=preview(related=rel);assert both[0]==200 and [x['id'] for x in both[1]['items']]==['1001'],both
    row=both[1]['items'][0]
    assert [(x['party']['id'],x['roles']) for x in row['relatedPersons']]==[('2001',['designer'])]
    assert [(x['party']['id'],x['roles']) for x in row['relatedCompanies']]==[('3001',['supplier'])]
    alternate=preview(related={**rel,'logic':'or'});assert alternate[0]==200 and [x['id'] for x in alternate[1]['items']]==['1001','1002','1003']
    historical=preview(related={'logic':'and','persons':{'filter':field('id','eq',2002)}})
    assert historical[0]==200 and '1001' not in [x['id'] for x in historical[1]['items']]
    def images(project):
     return request(app+f'/api/v1/office-query/project-images?projectId={project}&connectionId={cid}')
    def image(project,file):
     url=app+f'/api/v1/office-query/project-image?projectId={project}&fileId={file}&connectionId={cid}'
     try:
      with urllib.request.urlopen(url,timeout=12) as h:return h.status,h.headers.get_content_type(),h.read()
     except urllib.error.HTTPError as h:
      with h:return h.status,h.headers.get_content_type(),h.read()
    m=images(1001); assert m[0]==200 and [x['role'] for x in m[1]]==['large','small','square','rectangle'],m
    outdigests={}
    direct=request(origin+'/api/v1/projects/1001/images',opener=opener);assert direct[0]==200
    for row in m[1]:
     st,mime,b=image(1001,row['fileId']);assert st==200 and mime=='image/png' and len(b)==row['sizeBytes'];assert b.startswith(bytes.fromhex('89504e470d0a1a0a'))
     with opener.open(f"{origin}/api/v1/projects/1001/images/files/{row['fileId']}",timeout=8) as raw: assert raw.read()==b
     outdigests[row['role']]=hashlib.sha256(b).hexdigest()
    assert len(set(outdigests.values()))==4
    large=m[1][0]['fileId'];wrong_project=image(1002,large);wrong_file=image(1001,999999);assert wrong_project[0]==502 and wrong_file[0]==502
    mode.write_text(json.dumps({'badRole':True}));invalid=images(1001);assert invalid[0]==502 and 'metadata' in invalid[1]['message'],invalid
    mode.write_text(json.dumps({'reassignAfterFile':True}));mid=image(1001,large)
    assert mid[0]==502 and 'assignment changed' in json.loads(mid[2])['message'];assert image(1001,large)[0]==502
    mode.unlink()
    # Explicitly negative test of the lab's synthetic read account; never
    # attempt a real Office mutation and never allow the mock to assign a role.
    req=urllib.request.Request(origin+'/api/v1/projects/1001/images/large',method='PUT',data=b'{"managedFileId":999999}',headers={'Content-Type':'application/json','Origin':origin})
    try: opener.open(req,timeout=8);raise AssertionError('read-only simulator accepted mutation')
    except urllib.error.HTTPError as err:assert err.code==403
    assert images(1001)==m and request(app+'/api/v1/workspace')[1]==before
    report={'status':'PASS','relations':{'andIds':[x['id'] for x in both[1]['items']],'orIds':[x['id'] for x in alternate[1]['items']],'currentRoles':{'person':'designer','company':'supplier'},'historicalAssociationExcludedFor1001':True},'images':{'exactSHA256PerRole':outdigests,'foreignProjectHTTP':wrong_project[0],'wrongFileHTTP':wrong_file[0],'unknownRoleHTTP':invalid[0],'duringTransferReassignmentHTTP':mid[0],'syntheticReadOnlyAssignmentHTTP':403},'workspaceRevision':before['revision'],'localOnly':True,'officeImageController':{'blob':'859ee17801e2b2c677a87eef35b5d5944e63ff2f','routeLines':[18,37,50,82]}}
    (out/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
   finally:stop(pb)
 finally:
  stop(sim)
  if orig is None:mode.unlink(missing_ok=True)
  else:mode.write_bytes(orig)
