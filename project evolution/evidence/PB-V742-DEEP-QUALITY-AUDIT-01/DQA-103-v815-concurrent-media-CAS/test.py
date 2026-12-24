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


 import urllib.request,urllib.error,concurrent.futures,threading,base64,copy,uuid,io
 from PIL import Image
 images();saved()
 def snapshot():
  return p.request.get(origin+'/api/v1/workspace').json()
 def request(payload,revision):
  data=json.dumps(dict(expectedRevision=revision,payload=json.dumps(payload,ensure_ascii=False))).encode()
  req=urllib.request.Request(origin+'/api/v1/workspace',data=data,headers={'Content-Type':'application/json','Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'},method='PUT')
  try:
   with urllib.request.urlopen(req,timeout=60) as r:return r.status,r.read().decode()
  except urllib.error.HTTPError as e:return e.code,e.read().decode()
 for lane in range(3):
  reply=snapshot();rev=reply['revision'];ws=json.loads(reply['payload']);barrier=threading.Barrier(2)
  candidates=[]
  for i in range(2):
   img=Image.new('RGB',(16+lane,16),((lane*74+i*99+1)%256,90+i,150-lane));buf=io.BytesIO();img.save(buf,format='PNG');raw=buf.getvalue();digest=hashlib.sha256(raw).hexdigest()
   name=f'QA race {lane}-{i}.png';srcData='data:image/png;base64,'+base64.b64encode(raw).decode();item=dict(id='public-'+str(uuid.uuid4()),name=name,src=srcData,width=16+lane,height=16,type='image/png',size=len(raw),hash=digest,public=True)
   draft=copy.deepcopy(ws);draft.setdefault('globalImageLibrary',[]).append(item)
   candidates.append((draft,item))
  def compete(pair):
   barrier.wait(timeout=10);return request(pair[0],rev)
  with concurrent.futures.ThreadPoolExecutor(2) as pool: results=list(pool.map(compete,candidates))
  print('RACE',lane,results,flush=True)
  assert sorted(x[0] for x in results)==[200,409],results
  win=results.index(next(x for x in results if x[0]==200));lose=1-win
  z=snapshot();v=json.loads(z['payload']);names=[q['name'] for q in v['globalImageLibrary']]
  chosen=candidates[win][1];rejected=candidates[lose][1]
  assert z['revision']==rev+1 and chosen['name'] in names and rejected['name'] not in names
  assert any(r[0]==chosen['hash'] for r in assetrows()) and all(r[0]!=rejected['hash'] for r in assetrows())
  after=dbhash();retry=request(candidates[lose][0],rev)
  assert retry[0]==409 and dbhash()==after
  p.reload();expect(p.get_by_text('V815',exact=True).first).to_be_visible();images();saved();expect(card(chosen['name'])).to_be_visible()
  assert card(rejected['name']).count()==0 and dbhash()==after
  p.screenshot(path=str(out/f'race-{lane}-winner.png'))
  rows.append(dict(case='concurrent-workspace-asset-CAS',lane=lane,revisionBefore=rev,revisionAfter=z['revision'],status=[x[0] for x in results],winningHash=chosen['hash'],losingHash=rejected['hash'],noLosingAsset=True,retryStatus=retry[0],reloadExact=True))
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 (out/'media-concurrency-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=dialogs,responses=responses),ensure_ascii=False,indent=2))
 print('MEDIA CONCURRENCY',rows,flush=True)
