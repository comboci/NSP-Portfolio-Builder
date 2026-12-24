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
 images();saved();before=dbhash();beforeA=assetrows();beforeP=projectassets()
 upload(['qa-large-valid.png'],False);p.wait_for_timeout(600);saved()
 assert dbhash()==before and assetrows()==beforeA and projectassets()==beforeP and card('qa-large-valid.png').count()==0
 rows.append(dict(case='cancel-large-public',dbExact=True,nativeDialog=dialogs[-1] if dialogs else None))
 upload(['qa-large-valid.png'],True)
 try:expect(card('qa-large-valid.png')).to_be_visible(timeout=35000);saved()
 except Exception:
  print('LARGE FAILED',dialogs,responses,'state',p.locator('[data-pb-storage-state]').get_attribute('data-pb-storage-state'),flush=True)
  p.screenshot(path=str(out/'en-large-failed.png'));(out/'partial-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,responses=responses,assetRows=assetrows()),ensure_ascii=False,indent=2));raise
 a=assetrows();expected=manifest['qa-large-valid.png'];assert any(expected['sha256'] in str(row) and expected['size'] in row for row in a),a
 img=card('qa-large-valid.png').locator('img');expect(img).to_be_visible();p.wait_for_function("(name)=>{const find=(root)=>{let item=root.querySelector?.('[data-v222-image-name="'+name+'"] img');if(item)return item;for(const e of root.querySelectorAll?.('*')||[])if(e.shadowRoot){const a=find(e.shadowRoot);if(a)return a}return null}; const i=find(document);return i&&i.complete&&i.naturalWidth>0}",arg='qa-large-valid.png',timeout=20000)
 dims=img.evaluate("e=>[e.naturalWidth,e.naturalHeight]");assert dims==[192,192],dims
 with p.expect_download(timeout=60000) as di:card('qa-large-valid.png').locator('[data-v222-grant=download-original]').click()
 path=di.value.path();assert hashlib.sha256(Path(path).read_bytes()).hexdigest()==expected['sha256']
 p.screenshot(path=str(out/'en-large-original.png'));rows.append(dict(case='large-original',assetHash=expected['sha256'],size=expected['size'],thumbnail=dims,downloadExact=True,nativeDialog=dialogs[-1] if dialogs else None))
 switch('fa');expect(card('qa-large-valid.png')).to_be_visible()
 frozen=dbhash();frozenA=assetrows();frozenP=projectassets()
 upload(['qa-batch-small.png','qa-over-limit.png'],True)
 # Observe actual save/failure; take evidence before any reload.
 p.locator('[data-pb-storage-state]').wait_for(timeout=20000)
 error=p.get_by_text('حجم تصویر باید بیشتر از صفر و حداکثر ۲۴ مگابایت دودویی باشد.',exact=True).last
 expect(error).to_be_visible(timeout=20000);saved()
 p.screenshot(path=str(out/'fa-mixed-batch-result.png'))
 rows.append(dict(case='mixed-large-batch',dbExact=dbhash()==frozen,assetsExact=assetrows()==frozenA,projectAssetsExact=projectassets()==frozenP,smallVisible=card('qa-batch-small.png').count()>0,oversizedVisible=card('qa-over-limit.png').count()>0,storageState=p.locator('[data-pb-storage-state]').get_attribute('data-pb-storage-state'),lastWrites=responses[-10:]))
 assert dbhash()==frozen and assetrows()==frozenA and projectassets()==frozenP
 assert rows[-1]['storageState']=='saved'
 assert not card('qa-batch-small.png').count() and not card('qa-over-limit.png').count()
 p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000)
 images();expect(card('qa-large-valid.png')).to_be_visible(timeout=30000);saved()
 assert dbhash()==frozen and assetrows()==frozenA and projectassets()==frozenP
 rows.append(dict(case='reload-after-rejection',dbExact=True,assetHash=expected['sha256']))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'media-large-atomic-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,responses=responses),ensure_ascii=False,indent=2))
 print('MEDIA LARGE ATOMIC',rows,dialogs,flush=True)
