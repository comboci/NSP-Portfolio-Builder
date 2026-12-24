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

 import base64
 headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'}
 def snapshot():return p.request.get(origin+'/api/v1/workspace',timeout=90000).json()
 def manifest_img(data,name):
  v=next(x for x in data['globalImageLibrary'] if x['name']==name)
  assert isinstance(v['src'],str)
  return v['id'],hashlib.sha256(base64.b64decode(v['src'].split(',',1)[1])).hexdigest()
 images();saved();upload(['qa-large-valid.png'],True);expect(card('qa-large-valid.png')).to_be_visible(timeout=60000);saved()
 first=snapshot();pre=json.loads(first['payload']);ident=manifest_img(pre,'qa-large-valid.png');assert ident[1]==manifest['qa-large-valid.png']['sha256']
 bk=p.request.post(origin+'/api/v1/backups',headers=headers,data={'name':'QA V815 media original backup','expectedRevision':first['revision']},timeout=90000);assert bk.status==200,bk.text();bid=bk.json()['id']
 readback=p.request.get(origin+f'/api/v1/backups/{bid}',timeout=90000);assert readback.status==200;rb=readback.json();assert not rb['rawOnly'];bmodel=json.loads(rb['payload']);assert manifest_img(bmodel,'qa-large-valid.png')==ident
 rows.append(dict(case='large-image-named-backup',id=bid,exactOriginalHash=ident[1],sameId=True,backupRevision=first['revision']))
 upload(['qa-batch-small.png'],True);expect(card('qa-batch-small.png')).to_be_visible(timeout=30000);saved()
 second=snapshot();secondModel=json.loads(second['payload']);assert manifest_img(secondModel,'qa-batch-small.png')[1]==manifest['qa-batch-small.png']['sha256']
 def restore(revision,confirm):return p.request.post(origin+f'/api/v1/backups/{bid}/restore',headers=headers,data={'expectedRevision':revision,'confirm':confirm},timeout=90000)
 frozen=dbhash();bad=restore(second['revision'],False);print('UNCONFIRMED',bad.status,bad.text()[:300],flush=True);assert bad.status==400 and dbhash()==frozen
 stale=restore(first['revision'],True);print('STALE',stale.status,stale.text()[:300],flush=True);assert stale.status==409 and dbhash()==frozen
 rows.append(dict(case='restore-protected',unconfirmed=bad.status,stale=stale.status,exactDB=True))
 result=restore(second['revision'],True);print('RESTORE',result.status,result.text()[:300],flush=True);assert result.status==200
 after=snapshot();model=json.loads(after['payload']);assert manifest_img(model,'qa-large-valid.png')==ident and not any(a['name']=='qa-batch-small.png' for a in model['globalImageLibrary'])
 assert after['revision']==second['revision']+1
 p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=30000);images();saved();expect(card('qa-large-valid.png')).to_be_visible(timeout=30000);assert card('qa-batch-small.png').count()==0
 with p.expect_download(timeout=60000) as di:card('qa-large-valid.png').locator('[data-v222-grant=download-original]').click()
 assert hashlib.sha256(Path(di.value.path()).read_bytes()).hexdigest()==ident[1]
 p.screenshot(path=str(out/'restored-large-original.png'))
 rows.append(dict(case='large-image-restore-reopen',revisionDelta=1,exactOriginalHash=ident[1],sameId=True,secondNotInCatalog=True,downloadExact=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'media-backup-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,responses=responses),ensure_ascii=False,indent=2))
 print('MEDIA BACKUP',rows,flush=True)
