import os,json,re,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');name=os.environ['PB_BROWSER'];db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19264' and name in ['firefox','webkit','chromium'] and os.environ['Portfolio__AllowAnonymousLoopback']=='false' and (Path(os.environ['HOME']).parent/'.pb-disposable').read_text()=='PB-I18N-FULL-RECOVERY-01'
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
 b=getattr(pw,name).launch(**kw);ctx=b.new_context(viewport={'width':1366,'height':768},reduced_motion=os.environ.get('PB_MOTION','reduce'));p=ctx.new_page();p.set_default_timeout(20000)
 rows=[];errs=[];natives=[];tracked=[]
 p.expose_binding('pbRecordExit',lambda _,event:tracked.append(event))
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
  expect(p).to_have_url(origin+'/');expect(p.get_by_text('V748',exact=True).first).to_be_visible(timeout=30000)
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

 # Replicate original security-negative requests ahead of the account transition.
 negative=[]
 for headers,expected in [({'Origin':'null','X-NSP-Write':'1'},403),({'Origin':'http://127.0.0.1:19265','X-NSP-Write':'1'},403),({'Origin':origin},400),({'Origin':origin,'X-NSP-Write':'1','Sec-Fetch-Site':'cross-site'},403)]:
  r=ctx.request.post(origin+'/api/v1/auth/logout',headers=headers,data='{}');assert r.status==expected;negative.append(r.status)
 assert dbhash()==frozen
 lang=os.environ.get('PB_LANG','en')
 if lang=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 button=p.get_by_role('button',name='Account' if lang=='en' else 'حساب کاربری',exact=True)
 button.press('Enter')
 dlg=p.locator('.ant-modal:visible').filter(has=p.get_by_role('button',name='Save and return' if lang=='en' else 'ذخیره و بازگشت',exact=True))
 expect(dlg).to_be_visible(timeout=15000)
 original=p.locator('dialog.v275-leave-dialog[open]')
 expect(original).to_have_count(1)
 # Read-only event witness on original form plus projected command. No product
 # state change or synthetic completion; actual user pointer click follows.
 original.evaluate('''d=>{for(const type of ['click','submit','close','cancel','invalid'])d.addEventListener(type,e=>void window.pbRecordExit({type:e.type,target:e.target.tagName,value:e.target.value??null,submitter:e.submitter?.value??null,defaultPrevented:e.defaultPrevented,open:d.open,returnValue:d.returnValue}),true)}''')
 decision=os.environ.get('PB_DECISION','save')
 label={'save':('Save and return','ذخیره و بازگشت'),'discard':('Return without saving','بازگشت بدون ذخیره'),'cancel':('Continue editing','ادامه ویرایش')}[decision][0 if lang=='en' else 1]
 action=dlg.get_by_role('button',name=label,exact=True)
 expect(action).to_be_visible()
 action.click()
 # Browser may navigate on success; capture event witness before that.
 try:
  if decision=='cancel':
   expect(dlg).not_to_be_visible(timeout=8000);expect(art).to_be_visible();outcome='cancel-kept-designer'
  else:expect(p).to_have_url(origin+'/account',timeout=8000);outcome='account-opened'
 except Exception:outcome='action-not-completed'
 events=tracked
 after={'url':p.url,'visibleDialog':dlg.is_visible(),'originalCount':original.count(),'events':events,'sqliteSameObject':any(o['id']==objectid for o in page_data().get('visualObjects',[])),'sqliteObjectCount':len(page_data().get('visualObjects',[])),'decision':decision,'motion':os.environ.get('PB_MOTION','reduce'),'integrity':integrity(),'requests':rows,'errors':errs,'nativeDialogs':natives}
 if original.count():after['original']=original.evaluate('''d=>({open:d.open,returnValue:d.returnValue,formMethod:d.querySelector('form').method,button:d.querySelector('button[value=save]').outerHTML})''')
 p.screenshot(path=str(out/f'{name}-{lang}-fast-{os.environ["PB_SEQ"]}-after.png'))
 rec={'negativeGateStatuses':negative,'browser':name,'browserVersion':b.version,'lang':lang,'version':'V748','outcome':outcome,**after}
 (out/f'{name}-{lang}-fast-{os.environ["PB_SEQ"]}-proof.json').write_text(json.dumps(rec,ensure_ascii=False,indent=2)+'\n');print(rec,flush=True);b.close()
 assert rec['integrity'] and not rec['errors'] and not rec['nativeDialogs']
 assert outcome==('cancel-kept-designer' if decision=='cancel' else 'account-opened'),rec
 assert rec['sqliteSameObject']==(decision!='discard'),rec
 assert rec['sqliteObjectCount']==(0 if decision=='discard' else 1),rec
 assert any(e['type']=='close' and e['returnValue']==decision for e in events),rec
