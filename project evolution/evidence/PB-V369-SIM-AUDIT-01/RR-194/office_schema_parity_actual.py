"""Actual Portfolio/SQLite paired with isolated synthetic Office, no real Office IO."""
import hashlib,http.cookiejar,json,os,pathlib,sqlite3,subprocess,sys,tempfile,time,urllib.error,urllib.request
lab=pathlib.Path(os.environ['PB_LAB']).resolve(); repo=lab/'repo'; out=lab/'output/RR-194';out.mkdir(parents=True,exist_ok=True)
assert (lab/'.pb-disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01'
assert [z.split(':')[0].strip() for z in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
seed=pathlib.Path(sys.argv[1]).resolve();assert seed.is_relative_to(lab/'data'); data=pathlib.Path(tempfile.mkdtemp(prefix='rr194-schema-',dir=lab/'data'));(data/'database').mkdir();(data/'assets').mkdir()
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
    ms,modern,_=schema();assert ms==200 and modern['supportsRelated'] and modern['options']['systemId']['items'] and not modern['missingOptionalFields']
    relation={'logic':'and','persons':{'filter':field('id','eq',2001)},'includeRows':True}
    modern_rel=preview(related=relation);assert modern_rel[0]==200 and [x['id'] for x in modern_rel[1]['items']]==['1001','1002'],modern_rel
    assert all([m['party']['id'] for m in row['relatedPersons']]==['2001'] for row in modern_rel[1]['items'])
    modern_all=preview();assert modern_all[0]==200 and len(modern_all[1]['items'])>=4
    mode.write_text(json.dumps({'legacy':True}))
    ls,legacy,_=schema()
    assert ls==200 and legacy['supportsRelated'] is False and set(legacy['missingOptionalFields'])=={'description','portfolioExportName'}
    assert legacy['systemOptions'] and not legacy['options'] and not legacy.get('optionsWarning')
    standard=preview(filter=field('id','eq',1001));assert standard[0]==200 and len(standard[1]['items'])==1
    row=standard[1]['items'][0];assert row['id']=='1001' and row['portfolioExportName']==(row['propertyName'] or row['projectName']) and row['description']=='',row
    count=queries(); badfield=preview(filter=field('description','contains','ordinary synthetic text'))
    relation_error=preview(related=relation)
    assert badfield[0]==400 and 'unavailable filter field: description' in badfield[1]['message']
    assert relation_error[0]==400 and 'related filters and joins are unsupported' in relation_error[1]['message']
    assert queries()==count,'unsupported filters must never issue upstream unfiltered query'
    mode.write_text(json.dumps({'legacy':True,'faultRoute':'/api/v1/base/systems','faultStatus':503}))
    fs,fallback,_=schema();assert fs==200 and not fallback['systemOptions'] and fallback['optionsWarning']
    manual=preview(filter=field('systemId','eq',modern['options']['systemId']['items'][0]['value']));assert manual[0]==200
    assert request(app+'/api/v1/workspace')[1]==before
    report={'status':'PASS','modern':{'related':modern['supportsRelated'],'systemChoiceCount':len(modern['options']['systemId']['items']),'relatedIds':[x['id'] for x in modern_rel[1]['items']]},'legacy':{'related':legacy['supportsRelated'],'missingOptional':legacy['missingOptionalFields'],'dictionaryFallbackCount':len(legacy['systemOptions']),'row':row,'explicitUnsupportedFilter':badfield[1],'explicitUnsupportedJoin':relation_error[1],'unsupportedNeverDispatched':True,'withDictionaryFault':{'warning':fallback['optionsWarning'],'manualIdQueryStatus':manual[0]}},'workspaceRevision':before['revision'],'localOnly':True}
    (out/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False))
   finally:stop(pb)
 finally:
  stop(sim)
  if orig is None:mode.unlink(missing_ok=True)
  else:mode.write_bytes(orig)
