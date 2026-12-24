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

 authored='QA <img data-qa-canary=1 src=/qa-inert-image onerror="window.__qaXss=1"> فارسی'
 canaryRequests=[]
 def record(req):
  if '/qa-inert-image' in req.url:canaryRequests.append(req.url.replace(origin,''))
 mp.on('request',record)
 root=mp.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.press('Enter')
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
 main=mp.locator('main.pb-content');main.get_by_role('button',name=re.compile('Add project',re.I)).click()
 dlg=mp.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New project name:',exact=True).fill(authored);dlg.get_by_role('button',name='Confirm',exact=True).click()
 mp.locator('[data-pb-storage-state=saved]').wait_for()
 def project():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('select Id,Name from PB_Project where Name=?',(authored,)).fetchone()
 end=__import__('time').monotonic()+15
 while not project() and __import__('time').monotonic()<end:mp.wait_for_timeout(100)
 assert project()
 expect(main.get_by_text(authored,exact=True).first).to_be_visible()
 assert not mp.locator('[data-qa-canary]').count() and not mp.evaluate('Boolean(window.__qaXss)') and not canaryRequests
 mp.screenshot(path=str(out/'manager-inert-project-name.png'))
 rows.append(dict(case='manager-authored-markup',projectId=project()[0],nameExact=True,noParsedElement=True,noCanaryExecution=True,noCanaryRequest=True))
 frozen=dbhash();rc,rp=context();rp.on('request',record);login(rp,'qa-reader',readerPW)
 expect(rp.locator('#projects bdi').get_by_text(authored,exact=True)).to_be_visible()
 rows.append(dict(case='reader-authored-markup-en',nameExact=True,dbExact=dbhash()==frozen,noParsedElement=not rp.locator('[data-qa-canary]').count(),noCanaryExecution=not rp.evaluate('Boolean(window.__qaXss)')))
 rp.screenshot(path=str(out/'reader-inert-project-en.png'))
 rp.locator('#language').click();expect(rp.locator('html')).to_have_attribute('dir','rtl');expect(rp.locator('#projects bdi').get_by_text(authored,exact=True)).to_be_visible()
 rows.append(dict(case='reader-authored-markup-fa',nameExact=True,dbExact=dbhash()==frozen,noParsedElement=not rp.locator('[data-qa-canary]').count(),noCanaryExecution=not rp.evaluate('Boolean(window.__qaXss)')))
 rp.screenshot(path=str(out/'reader-inert-project-fa.png'))
 assert dbhash()==frozen and not canaryRequests and all(x.get('noParsedElement',True) and x.get('noCanaryExecution',True) for x in rows)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not dialogs
 (out/'authored-markup-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,canaryRequests=canaryRequests),ensure_ascii=False,indent=2))
 print('AUTHORED MARKUP',rows,flush=True)
