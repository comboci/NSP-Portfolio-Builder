import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19204' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  q.row_factory=sqlite3.Row
  d=q.execute('select * from PB_Workspace').fetchone()
  return dict(d),[dict(r) for r in q.execute('select * from PB_Project order by Id')],hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest(),q.execute('pragma integrity_check').fetchone()[0]
def route_projects(p,locale):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.get_by_text('V760',exact=True).first).to_be_visible(timeout=30000)
 closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='+ Add project' if locale=='en' else '+ افزودن پروژه',exact=True)).to_be_visible()
def wait_until(p,pred):
 end=time.monotonic()+15
 while time.monotonic()<end:
  if pred():return
  p.wait_for_timeout(100)
 raise AssertionError('condition timeout')
def create_project(p,name,locale):
 p.get_by_role('button',name='+ Add project' if locale=='en' else '+ افزودن پروژه',exact=True).click()
 dlg=p.get_by_role('dialog').last;expect(dlg).to_be_visible()
 dlg.get_by_role('textbox').fill(name);dlg.get_by_role('button',name='Confirm' if locale=='en' else 'تأیید',exact=True).click()
rec=[]
with sync_playwright() as pw:
 def launch():
  b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
  c=b.new_context(viewport={'width':1366,'height':768})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.goto(origin+'/');route_projects(p,'en')
  return b,c,p
 for locale,scenario in [(l,f) for l in ['en','fa'] for f in ['pre_dispatch_browser_close','post_commit_browser_close']]:
  b,c,p=launch();
  if locale=='fa':p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  before=snapshot();calls=[];name='DQA 105 V760 '+locale+' '+scenario
  pending=[]
  def hold_write(r):
   if r.request.method!='PUT':r.fallback();return
   if scenario=='post_commit_browser_close':
    response=r.fetch();calls.append({'method':'PUT','upstream_status':response.status,'response':response.json()})
   else:calls.append({'method':'PUT','upstream_status':None,'response':None})
   pending.append(r) # Hold receipt deliberately until abrupt browser process close.
  p.route('**/api/v1/workspace',hold_write)
  create_project(p,name,locale)
  wait_until(p,lambda:len(calls)>0)
  expect(p.locator('[data-pb-storage-state=saving]')).to_be_visible(timeout=5000)
  p.screenshot(path=str(out/(locale+'-'+scenario+'-pending.png')))
  before_close=snapshot()
  assert len(calls)==1,calls
  # Scope: abrupt process shutdown (no beforeunload handshake).
  b.close()
  after=snapshot()
  assert after[2]==before_close[2] and after[3]=='ok'
  if scenario=='pre_dispatch_browser_close':assert after[2]==before[2]
  else:
   assert calls[0]['upstream_status']==200 and int(after[0]['Revision'])==int(before[0]['Revision'])+1
   assert len(after[1])==len(before[1])+1 and sum(1 for r in after[1] if name in json.dumps(r,ensure_ascii=False))==1
  b,c,p=launch()
  if scenario=='pre_dispatch_browser_close':expect(p.get_by_role('button',name=name,exact=True)).to_have_count(0)
  else:expect(p.get_by_role('button',name=name,exact=True)).to_be_visible()
  assert snapshot()[2]==after[2],'reopen mutated committed state'
  p.screenshot(path=str(out/(locale+'-'+scenario+'-reopened.png')))
  rec.append({'locale':locale,'scenario':scenario,'calls':calls,'beforeRevision':before[0]['Revision'],'afterRevision':after[0]['Revision'],'beforeProjectCount':len(before[1]),'afterProjectCount':len(after[1]),'abruptBrowserClose':True,'reopenExact':True,'sqliteIntegrity':after[3],'sqliteBeforeDigest':before[2],'sqliteAfterDigest':after[2]})
  print('PASS',rec[-1],flush=True);b.close()
 (out/'dqa105-proof.json').write_text(json.dumps({'task':'DQA-105 partial','version':'V760','sourceSha':'00144fda545f8e3c30332b0e9cccebc9cdd3b795','scope':'Abrupt browser process close while pending real project save before dispatch and after server commit before receipt; committed state protected. Unacknowledged pre-dispatch user draft not promised durable; recovery of unsaved drafts is separate and not tested.','observations':rec,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},indent=2))
