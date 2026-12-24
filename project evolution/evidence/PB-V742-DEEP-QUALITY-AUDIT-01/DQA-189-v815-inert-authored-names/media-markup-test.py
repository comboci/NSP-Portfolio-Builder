import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent;fixtures=out/'fixtures'
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19244' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
manifest=json.loads((fixtures/'fixture-manifest.json').read_text())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def assetrows():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return [list(r) for r in q.execute('SELECT * FROM PB_Asset ORDER BY 1')]
def projectassets():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return [list(r) for r in q.execute('SELECT * FROM PB_ProjectAsset ORDER BY 1,2')]
rows=[];errors=[];dialogs=[];responses=[];decision={'accept':False}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},accept_downloads=True)
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(20000);p.on('pageerror',lambda e:errors.append(str(e)))
 def native(d):
  dialogs.append(dict(kind=d.type,message=d.message,accepted=decision['accept']));print('NATIVE DIALOG',dialogs[-1],flush=True)
  if d.type=='confirm' and decision['accept']:d.accept()
  else:d.dismiss()
 p.on('dialog',native)
 def response(r):
  if r.url.startswith(origin+'/api/') and r.request.method!='GET':
   row=(r.request.method,r.url.replace(origin,''),r.status);responses.append(row);print('HTTP',row,flush=True)
   if r.status>=400:
    try:print('HTTP BODY',r.text()[:1000],flush=True)
    except Exception:pass
 p.on('response',response)
 p.on('console',lambda m:print('CONSOLE',m.type,m.text[:300],flush=True) if m.type in ['error','warning'] else None)
 p.goto(origin+'/');expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=20000)
 def switch(lang):
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
 def images():
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-image-library"]:visible').click()
  expect(p.locator('[data-v222-explorer]')).to_be_visible()
 def upload(names,accept):
  decision['accept']=accept;print('UPLOAD',names,accept,flush=True)
  p.locator('[data-v222-more=""]:visible').click()
  menu=p.locator('[data-v222-context] [data-v222-menu-action=upload]:visible');expect(menu).to_be_visible()
  with p.expect_file_chooser() as info:menu.click()
  info.value.set_files([str(fixtures/n) for n in names])
  # Legacy native or actual Ant confirmation are independently observed.
  modal=p.locator('.ant-modal:visible')
  try:modal.wait_for(timeout=1000)
  except Exception:pass
  if modal.is_visible():
   print('ANT MODAL',modal.inner_text(),flush=True);p.screenshot(path=str(out/('modal-'+str(len(rows))+'-'+str(accept)+'.png')))
   btn=modal.get_by_role('button',name=re.compile(r'^(OK|Continue|Confirm|تأیید|ادامه|Yes)$' if accept else r'^(Cancel|لغو|انصراف)$'))
   expect(btn).to_have_count(1);btn.click()
  print('UPLOAD SELECTED',names,accept,'dialogs',dialogs,flush=True)
 def card(n):return p.locator(f'[data-v222-image-name="{n}"]')
 def saved():p.locator('[data-pb-storage-state=saved]').wait_for(timeout=60000)

 name='QA <img data-qa-canary=1 src=x onerror=window.__qaXss=1> فارسی.png'
 raw=(fixtures/'qa-batch-small.png').read_bytes();canaryRequests=[]
 p.on('request',lambda r:canaryRequests.append(r.url) if r.url.endswith('/x') else None)
 images();saved()
 p.locator('[data-v222-more=""]:visible').click();menu=p.locator('[data-v222-context] [data-v222-menu-action=upload]:visible');expect(menu).to_be_visible()
 with p.expect_file_chooser() as info:menu.click()
 info.value.set_files({'name':name,'mimeType':'image/png','buffer':raw})
 dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible();dlg.get_by_role('button',name='Confirm',exact=True).click()
 userCard= p.locator('[data-v222-image-name]').filter(has_text=name);expect(userCard).to_be_visible(timeout=30000);saved()
 assert userCard.get_attribute('data-v222-image-name')==name and not p.locator('[data-qa-canary]').count() and not p.evaluate('Boolean(window.__qaXss)') and not canaryRequests
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  w=json.loads(q.execute('select Payload from PB_Workspace').fetchone()[0]);assert any(x['name']==name for x in w['globalImageLibrary'])
 p.screenshot(path=str(out/'media-markup-en.png'));rows.append(dict(case='media-authored-name-en',nameExact=True,noParsedElement=True,noCanaryExecution=True,noCanaryRequest=True))
 frozen=dbhash();switch('fa');expect(userCard).to_be_visible();assert dbhash()==frozen and userCard.get_attribute('data-v222-image-name')==name and not p.locator('[data-qa-canary]').count()
 p.screenshot(path=str(out/'media-markup-fa.png'));rows.append(dict(case='media-authored-name-fa',nameExact=True,dbExact=True,noParsedElement=True))
 with p.expect_download(timeout=20000) as di:userCard.locator('[data-v222-grant=download-original]').click()
 assert hashlib.sha256(Path(di.value.path()).read_bytes()).hexdigest()==hashlib.sha256(raw).hexdigest()
 p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000);images();saved();expect(userCard).to_be_visible();assert userCard.get_attribute('data-v222-image-name')==name and dbhash()==frozen and not p.locator('[data-qa-canary]').count() and not p.evaluate('Boolean(window.__qaXss)') and not canaryRequests
 rows.append(dict(case='media-authored-name-reload',nameExact=True,dbExact=True,downloadExact=True,noCanaryExecution=True,noCanaryRequest=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not dialogs
 (out/'media-markup-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,canaryRequests=canaryRequests),ensure_ascii=False,indent=2))
 print('MEDIA MARKUP',rows,flush=True)
