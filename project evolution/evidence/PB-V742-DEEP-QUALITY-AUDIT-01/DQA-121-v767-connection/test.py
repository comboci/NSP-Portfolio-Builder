import os,json,sqlite3,hashlib,re,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19030' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=json.loads((base/'repo/project evolution/PB-V369-SIM-AUDIT-01-FIXTURE.json').read_text())['office']['projects']
eligible=sorted([r for r in fixture if r['useInPortfolio'] and not r['isArchived'] and not r['isPartyOnly'] and not r['mergedIntoProjectId']],key=lambda r:r['id'])
def cat():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
def registry():return cat().get('globalQueries',[])
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[];records=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:(natives.append(d.type),d.dismiss()))
 p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()

 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 host=p
 expect(host.get_by_role('heading',name='NSPOffice Connection',exact=True)).to_be_visible()
 url=host.get_by_role('textbox',name='Server URL',exact=True);username=host.get_by_role('textbox',name='User Name',exact=True);password=host.get_by_role('textbox',name='Password',exact=True)
 test=host.get_by_role('button',name='Test Connection',exact=True);expect(test).to_be_enabled(timeout=30000)
 status=host.get_by_role('alert').filter(has_text=re.compile('Configured|Connected|Testing'));before=dbhash();records=[]

 # Ordinary missing required URL/password validation only; no alternate hosts.
 url.fill('');username.fill('qa-portfolio')
 expect(password).to_have_value('')
 responses=[]
 p.on('response',lambda r:responses.append(r.status) if r.url.endswith('/api/v1/office-connection/test') else None)
 test.click()
 expect(host.get_by_role('alert').filter(has_text=re.compile('password|URL|required|server',re.I)).first).to_be_visible(timeout=15000)
 assert dbhash()==before
 expect(password).to_have_value('')
 p.screenshot(path=str(out/'validation-en.png'))
 records.append({'action':'missing required input','sqliteExact':True,'observedTestResponses':responses[:],'passwordFieldEmpty':True})
 # Restore normal synthetic settings and continue through successful test and save.
 # Populate only synthetic credentials for the authorized mock.
 url.fill('http://127.0.0.1:19031');username.fill('qa-portfolio');password.fill('synthetic-fixture-only')
 with p.expect_response(lambda r:r.url.endswith('/api/v1/office-connection/test') and r.request.method=='POST',timeout=45000) as got:test.click()
 response=got.value;data=response.json();assert response.status==200 and data['status']=='Connected' and data['saved'] is False
 expect(status).to_contain_text('Connected');assert dbhash()==before
 records.append({'action':'test-only','httpStatus':response.status,'saved':False,'checks':[{k:v for k,v in c.items() if k in ('entity','ok')} for c in data.get('checks',[])]})
 expect(host.get_by_role('button',name='Save',exact=True)).to_be_enabled()
 with p.expect_response(lambda r:r.url.endswith('/api/v1/office-connection') and r.request.method=='PUT',timeout=45000) as got:host.get_by_role('button',name='Save',exact=True).click()
 response=got.value;data=response.json();assert response.status==200 and data['status']=='Connected' and data['saved'] is True
 expect(status).to_contain_text('Connected');expect(password).to_have_value('');records.append({'action':'save','httpStatus':response.status,'saved':True,'checks':[{k:v for k,v in c.items() if k in ('entity','ok')} for c in data.get('checks',[])]})
 p.screenshot(path=str(out/'connection-en.png'))
 host.get_by_role('button',name='Reload Settings',exact=True).click();expect(test).to_be_enabled(timeout=30000)
 assert url.input_value().rstrip('/')=='http://127.0.0.1:19031' and username.input_value()=='qa-portfolio' and password.input_value()==''
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');expect(host.get_by_role('heading',name='اتصال به آفیس',exact=True)).to_be_visible()
 assert p.locator('input[type=password]:visible').input_value()=='';p.screenshot(path=str(out/'connection-fa.png'))
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'connection-proof.json').write_text(json.dumps({'version':'V767','records':records,'reloadExact':True,'passwordFieldEmpty':True,'sqliteIntegrity':'ok','pageErrors':errors,'nativeDialogs':natives,'scope':'Ordinary missing input validation then test-only and save synthetic mock connection; no production Office.'},ensure_ascii=False,indent=2)+'\n')
 print('PASS MOCK CONNECTION VALIDATION CONFIGURATION',flush=True);b.close()
