import os,json,sqlite3,hashlib,time,re
import io
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19468' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=15000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 errors=[];natives=[];answers=[];approvedReload={'value':False}
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value});print('BROWSER DIALOG',natives[-1],flush=True)
  if d.type=='beforeunload' and approvedReload['value']:d.accept();return
  if not answers:d.dismiss();return
  reply=answers.pop(0)
  if reply is None:d.dismiss()
  else:d.accept(reply)
 p.on('dialog',onDialog)
 main=p.locator('main.pb-content')
 requests=[];writes=[];c.on('request',lambda r:requests.append(r.url));c.on('response',lambda r:writes.append({'url':r.url.replace(origin,''),'status':r.status,'method':r.request.method}) if r.request.method=='PUT' and '/api/v1/' in r.url else None)
 def nav(tab):
  button=root.locator(f'[role="menuitem"][data-menu-id$="-{tab}"]:visible')
  if not button.count():
   closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
   for _ in range(closed.count()):
    if closed.count():closed.first.click()
  button.press('Enter')
 def workspace():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def check(pred):
  end=time.monotonic()+14
  while time.monotonic()<end:
   x=workspace();found=pred(x)
   if found:return found
   p.wait_for_timeout(80)
  raise AssertionError((x.get('activePortfolioId'),[(k.get('name'),len(k.get('pages',[]))) for k in x.get('portfolios',[])]))
 def models():
  return {x['id']:x for x in workspace().get('portfolios',[])}
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   x=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   return next((p for w in [x]+[q['data'] for q in x.get('projectWorkspaces',[]) if q.get('data')] for pf in w.get('portfolios',[]) for p in pf['pages'] if p['id']==pid),None)
 def openPortfolio(index):
  nav('v76projects')
  expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
  buttons=main.get_by_role('button',name='Open',exact=True)
  if not buttons.count():main.locator('.pb-project-link').first.click()
  buttons.nth(index).press('Enter')
 def addText(value):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
  tool.first.click()
  r=p.locator('[data-v13-canvas-host]:visible [data-v13-object-id].v13-editable:visible').first
  r.dblclick(no_wait_after=True);e=p.locator('textarea[data-v18-inline-editor]:visible')
  expect(e).to_be_focused()
  e.fill(value);e.press('Control+Enter');expect(r).to_contain_text(value)
  expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()


 import secrets
 private='QA_PRIVATE_'+secrets.token_hex(8)
 canaries=['QA_TOKEN_'+secrets.token_hex(8),'QA_PASSWORD_'+secrets.token_hex(8),'QA_PATH_'+secrets.token_hex(8)]
 nav('v76projects');openPortfolio(0)
 main.get_by_role('button',name='Add page',exact=True).first.press('Enter')
 canvas=p.locator('[data-v13-canvas-host]:visible');art=canvas.locator('article[data-v13-page-id]:visible').first
 pid=art.get_attribute('data-v13-page-id');addText(private);before=dbhash();model=page_at(pid)
 assert model['visualObjects'][0]['text']==private
 rows=[];console=[];p.on('console',lambda m:console.append(m.text))
 for lang,statusCode in [('en',503),('fa',400)]:
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
  faultSeen=[]
  def reject(r):
   if r.request.method=='GET':
    faultSeen.append(r.request.url.replace(origin,''))
    r.fulfill(status=statusCode,headers={'Content-Type':'application/json'},body=json.dumps({'error':'INVALID_WORKSPACE','message':' '.join(canaries),'detail':private}))
   else:r.continue_()
  p.route('**/api/v1/workspace',reject);p.reload();dialog=p.locator('main.pb-content');expect(dialog.get_by_role('heading',name='Storage recovery' if lang=='en' else 'بازیابی منبع ذخیره‌سازی',exact=True)).to_be_visible(timeout=30000)
  txt=dialog.inner_text();assert faultSeen and all(x not in txt for x in [private]+canaries) and dbhash()==before
  btn=dialog.get_by_role('button',name='Export error report without private data (not a backup)' if lang=='en' else 'خروجی گزارش خطای بدون اطلاعات خصوصی (نه بکاپ)',exact=True)
  expect(btn).to_be_visible()
  with p.expect_download(timeout=20000) as di:btn.click()
  dest=out/(lang+'-redacted-diagnostic.json');di.value.save_as(str(dest));raw=dest.read_text();data=json.loads(raw)
  assert data['kind']=='NSP_REDACTED_DIAGNOSTICS_NOT_BACKUP' and data['incidents'] and all(x not in raw for x in [private]+canaries)
  assert all(set(i)<=set(['at','backend','operation','scope','revision','code','outcome','sourceVersion']) for i in data['incidents'])
  assert all(x not in '\n'.join(console) for x in canaries)
  p.screenshot(path=str(out/(lang+'-redacted-recovery.png')))
  rows.append(dict(case='startup-diagnostic-redaction',lang=lang,status=statusCode,diagnosticFields=list(data['incidents'][0]),canariesAbsent=True,privateTextAbsent=True,dbExact=True))
  p.unroute('**/api/v1/workspace',reject);approvedReload['value']=True;p.reload();approvedReload['value']=False;expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
  assert dbhash()==before and page_at(pid)==model
  rows.append(dict(case='recover-genuine-read',lang=lang,dbExact=True,originalPageExact=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and all(x['type']=='beforeunload' for x in natives)
 (out/'redacted-diagnostic-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
 print('REDACTED DIAGNOSTIC',rows,flush=True)
