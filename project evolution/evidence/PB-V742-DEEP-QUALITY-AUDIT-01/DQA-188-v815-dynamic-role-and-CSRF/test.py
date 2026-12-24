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

 def businesshash():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   tables=['PB_Workspace','PB_Project','PB_Portfolio','PB_Page','PB_Asset','PB_ProjectAsset','PB_Backup']
   return hashlib.sha256(json.dumps({t:q.execute('select * from '+t+' order by 1').fetchall() for t in tables},ensure_ascii=False,sort_keys=True).encode()).hexdigest()
 baseBusiness=businesshash()
 snap=mp.request.get(origin+'/api/v1/workspace').json();body={'expectedRevision':snap['revision'],'payload':snap['payload']}
 for label,h,expected in [('missing-marker',{'Origin':origin},400),('wrong-marker',{'Origin':origin,'X-NSP-Write':'0'},400),('foreign-origin',{'Origin':'http://untrusted.invalid','X-NSP-Write':'1'},403),('null-origin',{'Origin':'null','X-NSP-Write':'1'},403),('cross-site-fetch',{'Origin':origin,'Sec-Fetch-Site':'cross-site','X-NSP-Write':'1'},403),('different-port',{'Origin':'http://127.0.0.1:19246','X-NSP-Write':'1'},403)]:
  a=mp.request.put(origin+'/api/v1/workspace',headers=h,data=body);assert a.status==expected and businesshash()==baseBusiness
  rows.append(dict(case=label,http=a.status,expected=expected,dbExact=True))
 # Defensive check: forwarded headers cannot grant local admin authentication.
 for h in [{'X-Forwarded-For':'127.0.0.1'},{'Forwarded':'for=127.0.0.1'},{'X-Real-IP':'127.0.0.1'}]:
  a=mp.request.get(origin+'/api/v1/session',headers=h);assert a.status==403
  rows.append(dict(case='forwarded-local-denied',header=list(h)[0],http=a.status))
 rc,rp=context();login(rp,'qa-reader',readerPW)
 expect(rp.locator('#heading')).to_be_visible();assert rp.request.get(origin+'/api/v1/session').json()['role']=='reader'
 def fixture_change(sql,args):
  assert (Path(os.environ['PB_LAB'])/'.pb-disposable').read_text()=='PB-I18N-FULL-RECOVERY-01'
  with sqlite3.connect(db) as q:q.execute(sql,args)
 fixture_change('UPDATE PB_User SET Role=? WHERE UserName=?',('manager','qa-reader'))
 assert rp.request.get(origin+'/api/v1/session').json()['role']=='manager' and rp.request.get(origin+'/api/v1/workspace').status==200
 rp.reload();expect(rp.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000);rp.locator('[data-pb-storage-state=saved]').wait_for()
 assert businesshash()==baseBusiness
 rows.append(dict(case='role-promotion-next-request',role='manager',workspaceStatus=200,businessExact=True));rp.screenshot(path=str(out/'promoted-manager.png'))
 fixture_change('UPDATE PB_User SET Role=? WHERE UserName=?',('reader','qa-reader'))
 assert rp.request.get(origin+'/api/v1/session').json()['role']=='reader' and rp.request.get(origin+'/api/v1/workspace').status==403
 a=rp.request.put(origin+'/api/v1/workspace',headers=headers,data=body);assert a.status==403 and businesshash()==baseBusiness
 rp.reload();expect(rp.locator('#heading')).to_be_visible();assert rp.locator('[data-pb-runtime-host]').count()==0
 rp.screenshot(path=str(out/'downgraded-reader.png'));rows.append(dict(case='role-downgrade-next-request',role='reader',writeStatus=a.status,reloadSummaryOnly=True,businessExact=True))
 cookie=rc.cookies();fixture_change('UPDATE PB_User SET Enabled=0 WHERE UserName=?',('qa-reader',))
 assert rp.request.get(origin+'/api/v1/session').status==401 and rp.request.get(origin+'/api/v1/projects').status==401
 fixture_change('UPDATE PB_User SET Enabled=1 WHERE UserName=?',('qa-reader',))
 replay,pp=context();replay.add_cookies(cookie);assert pp.request.get(origin+'/api/v1/session').status==401
 assert mp.request.get(origin+'/api/v1/session').json()['role']=='manager' and businesshash()==baseBusiness
 rows.append(dict(case='account-disable-and-reenable',disabledDenied=True,oldCookieStillDenied=True,adminUnchanged=True,businessExact=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not dialogs
 (out/'role-revocation-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs),ensure_ascii=False,indent=2))
 print('ROLE REVOCATION',rows,flush=True)
