import os,json,re,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');name=os.environ['PB_BROWSER'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19262' and name in ['firefox','webkit','chromium'] and os.environ['Portfolio__AllowAnonymousLoopback']=='false' and (Path(os.environ['HOME']).parent/'.pb-disposable').read_text()=='PB-I18N-FULL-RECOVERY-01'
assert db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
source=(base/'repo/server/LocalPortfolioAccounts.cs').read_text();seed=re.search(r'hasher.HashPassword\("([A-Za-z]+)","([0-9]+)"\)',source);assert seed
fixture_name,fixture_password=seed.groups()
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def integrity():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('PRAGMA integrity_check').fetchone()==('ok',)
with sync_playwright() as pw:
 kw={'headless':True,'timeout':30000}
 if name=='chromium':kw.update(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 b=getattr(pw,name).launch(**kw);ctx=b.new_context(viewport={'width':1366,'height':768},reduced_motion='reduce');p=ctx.new_page();p.set_default_timeout(20000)
 rows=[];errs=[];natives=[]
 def response(r):
  if not r.url.startswith(origin+'/api/v1/'):return
  req=r.request;h=req.all_headers()
  rows.append({'method':req.method,'path':r.url.removeprefix(origin),'status':r.status,'origin':h.get('origin'),'fetchSite':h.get('sec-fetch-site'),'referrer':h.get('referer'),'writeMarker':h.get('x-nsp-write'),'body':r.text()[:150] if r.status>=400 else None})
 p.on('response',response);p.on('pageerror',lambda e:errs.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def login(lang):
  expect(p).to_have_url(origin+'/login');expect(p.locator('html')).to_have_attribute('dir','ltr' if lang=='en' else 'rtl')
  inputs=('Username','Password','Sign in') if lang=='en' else ('نام کاربری','رمز عبور','ورود')
  p.get_by_role('textbox',name=re.compile(re.escape(inputs[0])+'$')).fill(fixture_name)
  p.locator('input[autocomplete=current-password]:visible').fill(fixture_password)
  with p.expect_response(lambda r:r.url==origin+'/api/v1/auth/login') as result:p.get_by_role('button',name=inputs[2],exact=True).press('Enter')
  assert result.value.status==200
  expect(p).to_have_url(origin+'/');expect(p.get_by_text('V747',exact=True).first).to_be_visible(timeout=30000)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=30000)
 p.goto(origin+'/');login('en')
 p.screenshot(path=str(out/f'{name}-startup.png'))
 # Create new page and shape through real UI.
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for();closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click();p.get_by_role('button',name='Open',exact=True).first.click();p.get_by_role('button',name='Add page',exact=True).first.click()
 art=p.locator('[data-v13-canvas-host] article:visible').first;expect(art).to_be_visible();pageid=art.get_attribute('data-v13-page-id')
 p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click();p.locator('[data-v13-type=shape][data-v13-action=add]:visible').first.click()
 def page_data():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pageid,)).fetchone()
   if not row:return None
   if row[0]:return json.loads(row[0])
   return next((x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pageid),None)
 end=time.monotonic()+15
 while time.monotonic()<end:
  data=page_data()
  if data and len(data.get('visualObjects',[]))==1:break
  time.sleep(.1)
 else:raise AssertionError('shape not persisted')
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=30000);p.screenshot(path=str(out/f'{name}-shape-saved.png'))
 frozen=dbhash();objectid=data['visualObjects'][0]['id'];assert integrity()
 # Explicit hostile or malformed metadata is still rejected by the unchanged server gate,
 # never sending real user data: body is empty, isolated same test account/session.
 negative=[]
 for headers,expected,message in [({'Origin':'null','X-NSP-Write':'1'},403,'Cross-origin writes are blocked.'),({'Origin':'http://127.0.0.1:19263','X-NSP-Write':'1'},403,'Cross-origin writes are blocked.'),({'Origin':origin},400,'Missing anti-CSRF header.'),({'Origin':origin,'X-NSP-Write':'1','Sec-Fetch-Site':'cross-site'},403,'Cross-origin writes are blocked.')]:
  r=ctx.request.post(origin+'/api/v1/auth/logout',headers=headers,data='{}');negative.append({'headers':headers,'status':r.status,'body':r.text()});assert r.status==expected and r.text()==message
 assert dbhash()==frozen
 # Reload after the confirmed SQLite write to test current durable storage,
 # then sign out via the public account path from dashboard. The WebKit editor
 # exit-dialog behavior is an independent follow-up, not hidden by this scenario.
 p.reload();expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=30000)
 assert dbhash()==frozen and page_data()['visualObjects'][0]['id']==objectid and integrity()
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 p.get_by_role('button',name='حساب کاربری',exact=True).press('Enter')
 expect(p).to_have_url(origin+'/account',timeout=20000)
 assert page_data()['visualObjects'][0]['id']==objectid and integrity()
 frozen=dbhash()
 p.get_by_role('button',name='خروج',exact=True).press('Enter');dlg=p.get_by_role('dialog',name='از حساب کاربری خارج شوید؟',exact=True)
 with p.expect_response(lambda r:r.url==origin+'/api/v1/auth/logout') as result:dlg.get_by_role('button',name='خروج',exact=True).press('Enter')
 assert result.value.status==200;expect(p).to_have_url(origin+'/login');login('fa')
 assert dbhash()==frozen and page_data()['visualObjects'][0]['id']==objectid
 p.screenshot(path=str(out/f'{name}-fa-relogin.png'))
 writes=[r for r in rows if r['method'] not in ['GET','HEAD','OPTIONS']]
 reads=[r for r in rows if r['method']=='GET']
 assert len(writes)>=5 and all(r['status']==200 and r['origin']==origin and r['writeMarker']=='1' and r['referrer'] in [None,origin+'/'] for r in writes),writes
 assert all(r['referrer'] is None for r in reads),reads
 assert not errs and not natives and integrity()
 rec={'browser':name,'browserVersion':b.version,'version':'V747','freshSqlite':True,'pageId':pageid,'objectId':objectid,'requests':rows,'negativeGateTests':negative,'sqliteUnchangedAfterLogoutRelogin':True,'integrity':True,'pageErrors':errs,'nativeDialogs':natives}
 (out/f'{name}-proof.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2)+'\n');print(name,'PASS',len(writes),'writes',len(negative),'security negatives',flush=True);b.close()
