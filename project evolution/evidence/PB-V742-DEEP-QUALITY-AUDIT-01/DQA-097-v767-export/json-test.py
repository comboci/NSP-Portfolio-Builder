import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:18986' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/')
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 errors=[];natives=[];answers=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 def onDialog(d):
  natives.append({'type':d.type,'message':d.message,'default':d.default_value})
  if not answers:d.dismiss();return
  reply=answers.pop(0)
  if reply is None:d.dismiss()
  else:d.accept(reply)
 p.on('dialog',onDialog)
 def nav(tab):
  btn=root.locator(f'[role="menuitem"][data-menu-id$="-{tab}"]:visible')
  if not btn.count():
   closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
   for _ in range(closed.count()):
    if closed.count():closed.first.click()
  btn.press('Enter')
 def routes():
  return root.locator('[role="menuitem"][data-menu-id]:visible').evaluate_all("aa=>aa.map(x=>[x.getAttribute('data-menu-id'),x.innerText.replace(/\\s+/g,' ').trim()])")
 initialRoutes=routes()
 nav('v76projects')
 row=p.locator('.pb-project-link').first;expect(row).to_be_visible()
 if not p.get_by_role('button',name='Open',exact=True).count():row.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 canvas=p.locator('[data-v13-canvas-host]:visible')
 pg=canvas.locator('article[data-v13-page-id]:visible').first.get_attribute('data-v13-page-id')
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.click()
 text=canvas.locator('[data-v13-object-id].v13-editable:visible').first
 text.dblclick();editor=canvas.locator('textarea[data-v18-inline-editor]:visible');expect(editor).to_be_visible()
 authored='QA Diagnostic sample متن آزمایشی'
 editor.fill(authored);editor.press('Control+Enter')
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=14000)
 main=p.locator('main.pb-content')
 oid=text.get_attribute('data-v13-object-id');assert oid
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.click()
 second=canvas.locator('[data-v13-object-id].v13-editable:visible').last
 oid2=second.get_attribute('data-v13-object-id');assert oid2!=oid
 second.dblclick();editor=canvas.locator('textarea[data-v18-inline-editor]:visible')
 neighbor='QA Protected متن دوم'
 editor.fill(neighbor);editor.press('Control+Enter')
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=14000)
 nav('v76projects')
 leave=p.get_by_role('dialog',name='Save page changes',exact=True)
 if leave.count():leave.get_by_role('button',name='Save and return').click()
 expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible(timeout=14000)
 if not p.locator('[data-pb-portfolio-more]:visible').count():main.locator('.pb-project-link').first.click()
 trigger=p.locator('[data-pb-portfolio-more]:visible').first
 frozen=dbhash()
 def persisted():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   wp=json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
   r=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
   return json.loads(r[0]) if r and r[0] else next(a for a in wp['pages'] if a['id']==pg)
 data=persisted()
 assert {x['id']:x['text'] for x in data['visualObjects']}=={oid:authored,oid2:neighbor}
 en=p.get_by_role('button',name='Export project JSON',exact=True).first
 expect(en).to_be_visible()
 p.screenshot(path=str(out/'export-json-en.png'))
 with p.expect_download(timeout=15000) as dl:en.click()
 e=dl.value;e.save_as(str(out/'project-en.json'))
 payload=json.loads((out/'project-en.json').read_text())
 assert payload['kind']=='NSP-Project-Backup' and payload['manifest']['pageCount']==1
 page=next(x for pf in payload['project']['data']['portfolios'] for x in pf['pages'] if x['id']==pg)
 assert {x['id']:x['text'] for x in page['visualObjects']}=={oid:authored,oid2:neighbor}
 assert dbhash()==frozen and persisted()==data
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 fa=p.get_by_role('button',name='خروجی JSON پروژه',exact=True).first
 expect(fa).to_be_visible();p.screenshot(path=str(out/'export-json-fa.png'))
 with p.expect_download(timeout=15000) as dl:fa.click()
 f=dl.value;f.save_as(str(out/'project-fa.json'))
 assert e.suggested_filename==f.suggested_filename=='project.json'
 assert (out/'project-en.json').read_bytes()==(out/'project-fa.json').read_bytes()
 assert dbhash()==frozen and persisted()==data and not errors and not natives
 proof={'task':'I18N-FR-155','scope':'Actual project JSON export in EN and FA, embedded project schema manifest and authored texts exact, downloaded bytes identical and SQLite unchanged.','sourceExact':True,'sqliteExact':True,'browser':b.version,'filename':e.suggested_filename,'exportSha256':hashlib.sha256((out/'project-en.json').read_bytes()).hexdigest(),'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'json-export-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n')
 print('JSON EXPORT VERIFIED',proof['exportSha256'],flush=True);b.close()
