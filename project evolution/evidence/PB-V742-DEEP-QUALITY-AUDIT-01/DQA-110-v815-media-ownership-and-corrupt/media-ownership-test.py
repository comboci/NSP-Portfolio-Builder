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


 def ws():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace WHERE Id=1').fetchone()[0])
 def active():return ws()['activeWorkspaceId']
 def projects():
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible')
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  expect(p.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
 def new_project(name):
  old=active();projects();p.get_by_role('button',name=re.compile('Add project',re.I)).click()
  dlg=p.get_by_role('dialog').last;dlg.get_by_role('textbox',name='New project name:',exact=True).fill(name);dlg.get_by_role('button',name='Confirm',exact=True).click()
  end=time.monotonic()+15
  while time.monotonic()<end:
   saved()
   if active()!=old:return active()
   p.wait_for_timeout(100)
  raise AssertionError('New project not activated')
 def grant():
  p.locator('[data-v222-image-name="qa-batch-small.png"] [data-v222-grant="addPublicToProject"]').click()
  saved()
 def ownership():
  w=ws();return {x['id']:x.get('data',{}).get('imageLibrary',[]) for x in w.get('projectWorkspaces',[]) } | {w['activeWorkspaceId']:w.get('imageLibrary',[])}
 images();saved();A=active();upload(['qa-batch-small.png'],True);expect(card('qa-batch-small.png')).to_be_visible();saved()
 h=manifest['qa-batch-small.png']['sha256'];public=ws()['globalImageLibrary'];assert len(public)==1
 before=projectassets();assert not ownership()[A]
 grant();aown=ownership()[A];assert len(aown)==1 and aown[0]['id']!=public[0]['id'] and aown[0]['hash']==h and aown[0]['addedFromPublic']==public[0]['id']
 rows.append(dict(case='public-grant-A',A=A,publicId=public[0]['id'],ownedId=aown[0]['id'],hash=h,ownership=projectassets()))
 p.screenshot(path=str(out/'en-grant-A.png'))
 prev=dbhash();grant();notice=p.locator('.ant-modal:visible,.ant-message-notice:visible,.ant-notification-notice:visible').last;expect(notice).to_be_visible();txt=notice.inner_text()
 if notice.locator('button').count():notice.locator('button').last.click()
 saved();assert dbhash()==prev
 rows.append(dict(case='duplicate-grant-A',notice=txt,dbExact=True))
 B=new_project('QA Media B مستقل');images();saved();assert not ownership()[B] and ownership()[A]==aown
 switch('fa');grant();assert ownership()[A]==aown
 bown=ownership()[B];assert len(bown)==1 and bown[0]['id']!=public[0]['id'] and bown[0]['id']!=aown[0]['id'] and bown[0]['hash']==h and bown[0]['addedFromPublic']==public[0]['id']
 rows.append(dict(case='separate-grant-B',B=B,ownedId=bown[0]['id'],ownership=projectassets(),AExact=ownership()[A]==aown))
 p.screenshot(path=str(out/'fa-grant-B.png'))
 switch('en');C=new_project('QA Media C بدون مالکیت');images();saved();assert not ownership()[C] and ownership()[A]==aown and ownership()[B]==bown
 assert not ownership()[C];assert ownership()[A]==aown and ownership()[B]==bown
 p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible();images();saved();assert active()==C and not ownership()[C] and ownership()[A]==aown and ownership()[B]==bown
 rows.append(dict(case='third-project-reload-isolation',C=C,ownership=projectassets(),AExact=ownership()[A]==aown,BExact=ownership()[B]==bown,CEmpty=not ownership()[C]))
 p.screenshot(path=str(out/'en-C-isolated.png'))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'media-ownership-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,responses=responses),ensure_ascii=False,indent=2))
 print('MEDIA OWNERSHIP',rows,dialogs,flush=True)
