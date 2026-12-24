import os,json,sqlite3,hashlib,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19244' and db.is_relative_to(Path(os.environ['PB_LAB']).resolve())
readerPW=(Path(os.environ['HOME'])/'fixture-reader-password').read_text()
headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'}
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];dialogs=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 def context():
  c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(20000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(dialogs.append(a.type),a.dismiss()));return c,p
 def login(p,user,password):
  p.goto(origin+'/login');p.locator('input[autocomplete=username]').fill(user);p.locator('input[autocomplete=current-password]').fill(password)
  with p.expect_response(lambda r:r.url.endswith('/api/v1/auth/login') and r.request.method=='POST') as ri:p.locator('button[type=submit]').click()
  assert ri.value.status==200,ri.value.status
 m,mp=context()
 unauth=mp.request.get(origin+'/api/v1/workspace');assert unauth.status==401
 login(mp,'admin','1234');expect(mp.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000)
 mp.locator('[data-pb-storage-state=saved]').wait_for()
 assert mp.request.get(origin+'/api/v1/session').json()['role']=='manager'
 assert mp.request.get(origin+'/api/v1/workspace').status==200
 rows.append(dict(case='unauth-and-manager',anonymousStatus=unauth.status,managerStatus=200))
 mp.screenshot(path=str(out/'manager-workspace.png'))
 frozen=dbhash()
 rc,rp=context();login(rp,'qa-reader',readerPW)
 expect(rp.locator('#heading')).to_be_visible();expect(rp.locator('#status')).not_to_have_text('Loading projects…')
 assert rp.request.get(origin+'/api/v1/session').json()['role']=='reader' and rp.request.get(origin+'/api/v1/projects').status==200
 assert rp.locator('#projects tr').count()>0 and rp.locator('[data-pb-runtime-host]').count()==0
 rp.screenshot(path=str(out/'reader-en.png'))
 rp.locator('#language').click();expect(rp.locator('html')).to_have_attribute('dir','rtl');rp.screenshot(path=str(out/'reader-fa.png'))
 assert rp.locator('#heading').inner_text()=='NSP Portfolio — فهرست پروژه‌ها'
 paths=[('GET','/api/v1/workspace'),('GET','/api/v1/backups'),('GET','/api/v1/backups/1'),('GET','/workspace-client.js'),('GET','/portfolio-ui/portfolio-app.js'),('GET','/portfolio-ui/portfolio-module.js'),('PUT','/api/v1/workspace'),('PUT','/api/v1/pages'),('POST','/api/v1/projects/delete'),('POST','/api/v1/backups'),('POST','/api/v1/backups/1/restore')]
 for method,path in paths:
  ans=rp.request.fetch(origin+path,method=method,headers=headers,**({'data':{}} if method!='GET' else {}))
  print('READER',method,path,ans.status,flush=True)
  assert ans.status==403 and dbhash()==frozen
  rows.append(dict(case='reader-forbidden',method=method,path=path,http=ans.status,dbExact=True))
 cookie=rc.cookies();assert cookie
 logout=rp.request.post(origin+'/api/v1/auth/logout',headers=headers,data={});assert logout.status==200
 assert rp.request.get(origin+'/api/v1/session').status==401
 replay,pp=context();replay.add_cookies(cookie);assert pp.request.get(origin+'/api/v1/session').status==401
 assert dbhash()==frozen and mp.request.get(origin+'/api/v1/session').json()['role']=='manager'
 rows.append(dict(case='logout-session-revocation',logout=logout.status,replayedCookieRejected=True,managerUnchanged=True,dbExact=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not dialogs
 (out/'reader-permission-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs),ensure_ascii=False,indent=2))
 print('READER PERMISSION',rows,flush=True)
