import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19196' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  q.row_factory=sqlite3.Row
  d=q.execute('select * from PB_Workspace').fetchone()
  return dict(d),[dict(r) for r in q.execute('select * from PB_Project order by Id')],hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest(),q.execute('pragma integrity_check').fetchone()[0]
def route_projects(p,locale):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.locator('body')).to_contain_text('V744')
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
 dlg=p.get_by_role('dialog',name='Enter value' if locale=='en' else 'ورود مقدار',exact=True);expect(dlg).to_be_visible()
 dlg.get_by_role('textbox').fill(name);dlg.get_by_role('button',name='Confirm' if locale=='en' else 'تأیید',exact=True).click()
rec=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 errors=[];natives=[]
 for locale,scenario in [(l,s) for l in ['en','fa'] for s in ['pre_commit_abort','post_commit_lost_response']]:
  c=b.new_context(viewport={'width':1366,'height':768})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.on('pageerror',lambda e:errors.append(str(e)))
  def dialog(d):
   natives.append(d.type)
   if d.type=='beforeunload':d.accept()
   else:d.dismiss()
  p.on('dialog',dialog)
  p.goto(origin+'/');host=p.locator('[data-pb-runtime-host]');host.wait_for()
  want='ltr' if locale=='en' else 'rtl'
  if host.get_attribute('dir')!=want:p.keyboard.press('Alt+Shift+L')
  expect(host).to_have_attribute('dir',want);route_projects(p,locale)
  before=snapshot();calls=[];name='DQA 104 '+locale+' '+scenario
  def fail_write(r):
   if r.request.method!='PUT':r.fallback();return
   if scenario=='post_commit_lost_response':
    response=r.fetch();calls.append({'method':'PUT','upstream_status':response.status,'response':response.json()})
   else:calls.append({'method':'PUT','upstream_status':None,'response':None})
   r.abort('failed')
  p.route('**/api/v1/workspace',fail_write)
  create_project(p,name,locale)
  wait_until(p,lambda:len(calls)>0)
  wait_until(p,lambda:p.locator('[data-pb-storage-state=recovery]').count()>0)
  alerts=p.locator('[role=alert],.ant-notification-notice,.ant-message-notice').all_inner_texts()
  print('ACTUAL RECOVERY ALERTS',alerts,flush=True)
  assert any('WRITE_UNCERTAIN' in a for a in alerts),alerts
  if locale=='en':
   assert all(not re.search(r'[\u0600-\u06ff]',a) for a in alerts),alerts
   assert any('The save outcome is uncertain; no speculative rollback was performed.' in a for a in alerts),alerts
  else:
   assert any('نتیجهٔ ثبت قطعی نیست؛ بازگردانی حدسی انجام نشد.' in a for a in alerts),alerts
   assert all('No definitive server acknowledgement' not in a and 'The save outcome is uncertain' not in a for a in alerts),alerts
  p.screenshot(path=str(out/(locale+'-'+scenario+'-uncertain.png')))
  p.wait_for_timeout(400);after=snapshot()
  assert len(calls)==1,calls
  assert after[3]=='ok'
  if scenario=='pre_commit_abort':assert after[2]==before[2], 'unexpected commit before abort'
  else:
   assert calls[0]['upstream_status']==200
   assert int(after[0]['Revision'])==int(before[0]['Revision'])+1
   assert len(after[1])==len(before[1])+1
   assert sum(1 for r in after[1] if name in json.dumps(r,ensure_ascii=False))==1
  p.unroute('**/api/v1/workspace',fail_write)
  p.reload();route_projects(p,locale)
  if scenario=='pre_commit_abort':expect(p.get_by_role('button',name=name,exact=True)).to_have_count(0)
  else:expect(p.get_by_role('button',name=name,exact=True)).to_be_visible()
  assert snapshot()[2]==after[2],'reload altered committed state'
  p.screenshot(path=str(out/(locale+'-'+scenario+'-reconciled.png')))
  rec.append({'locale':locale,'scenario':scenario,'calls':calls,'beforeRevision':before[0]['Revision'],'afterRevision':after[0]['Revision'],'beforeProjectCount':len(before[1]),'afterProjectCount':len(after[1]),'alerts':alerts,'reloadExact':True,'sqliteIntegrity':after[3],'sqliteBeforeDigest':before[2],'sqliteAfterDigest':after[2]})
  print('PASS',rec[-1],flush=True);c.close()
 assert not errors and all(x=='beforeunload' for x in natives),(errors,natives)
 (out/'dqa104-proof.json').write_text(json.dumps({'version':'V744','candidateTree':'374b700f3fa2cab44907f19045bec88d25158ca8','observations':rec,'browser':b.version,'nativeDialogs':natives,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}},indent=2))
 b.close()
