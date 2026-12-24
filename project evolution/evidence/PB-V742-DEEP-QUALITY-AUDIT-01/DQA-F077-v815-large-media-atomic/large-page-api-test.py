import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19244' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
names=['properties','layers','history','toolbox','pages']
key='nsp-portfolio-builder-dock-profiles'
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
rows=[];errors=[];natives=[]
def save():
 (out/'autolayout-columns-proof.json').write_text(json.dumps({'version':'V815','rows':rows,'pageErrors':errors,'nativeDialogs':natives},ensure_ascii=False,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1920,'height':1080},reduced_motion='no-preference')
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(10000);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.type),a.dismiss()))
 def nav(first=False):
  p.goto(origin+'/');expect(p.get_by_text('V815',exact=True).first).to_be_visible(timeout=15000)
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('dir')!='ltr':p.keyboard.press('Alt+Shift+L')
  # If previously top, restore side via public Appearance.
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')=='top':layout('en','side')
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  p.locator('[data-pb-storage-state=saved]').wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  p.locator('.pb-project-link').first.click()
  p.get_by_role('button',name='Open',exact=True).first.click()
  if first:p.get_by_role('button',name='Add page',exact=True).first.click()
  expect(p.locator('[data-v13-canvas-host] article:visible').first).to_be_visible(timeout=30000)
  expect(p.locator('[data-v16-panel]')).to_have_count(5)
 def layout(locale,val):
  if p.locator('.pb-app').get_attribute('data-pb-main-menu-layout')==val:return
  p.get_by_role('button',name='Appearance' if locale=='en' else 'ظاهر',exact=True).click()
  dlg=p.locator('.ant-modal:visible');expect(dlg).to_be_visible()
  dlg.locator(f'input[value={val}]').check();expect(p.locator('.pb-app')).to_have_attribute('data-pb-main-menu-layout',val)
  dlg.locator(f'input[value={val}]').press('Escape');expect(dlg).not_to_be_visible()

 def prefFixture(side,pinned):
  pref={'pinned':{i:i in pinned for i in names},'side':{i:side for i in names},'visible':{i:True for i in names},'activeBySide':{side:next((i for i in names if i in pinned),'properties'),'right' if side=='left' else 'left':'pages'}}
  p.evaluate("""([key,pref])=>{const s=JSON.parse(localStorage.getItem(key)||'{"version":4,"profiles":{}}');s.profiles.page=pref;localStorage.setItem(key,JSON.stringify(s));}""",[key,pref])
 def pref():
  return p.evaluate("()=>JSON.parse(localStorage.getItem('nsp-portfolio-builder-dock-profiles')).profiles.page")
 def switch(lang):
  host=p.locator('[data-pb-runtime-host]')
  if host.get_attribute('lang')!=lang:p.keyboard.press('Alt+Shift+L');expect(host).to_have_attribute('lang',lang)
 def frames():
  return p.locator('[data-v16-panel]').evaluate_all("""els=>els.map(e=>{let b=e.getBoundingClientRect();return {id:e.dataset.v16Panel,hidden:e.hidden,aria:e.getAttribute('aria-hidden'),inert:e.inert,pin:e.classList.contains('v16-is-pinned'),side:e.closest('[data-v218-side]').dataset.v218Side,x:b.x,y:b.y,w:b.width,h:b.height}})""")
 def active():
  return {x['id']:x for x in frames() if x['aria']=='false' and not x['inert'] and not x['hidden']}
 def canvasRect():
  return p.locator('[data-v13-canvas-host] article:visible').first.bounding_box()
 def stable(a,b,tol=1.5):
  return all(abs(a[k]-b[k])<=tol for k in ['x','y','width','height'])
 def state(expected):
  end=time.monotonic()+3
  while time.monotonic()<end:
   x=active()
   if set(x)==set(expected):return x
   p.wait_for_timeout(40)
  raise AssertionError(('visible',list(active()),expected,frames()))
 def edge(id):return p.locator(f'[data-v16-edge={id}]:visible')
 def panel(id):return p.locator(f'[data-v16-panel={id}]')
 def tab(id):return p.locator(f'[data-v16-tab={id}]:visible')
 def hover(id,expected):
  edge(id).hover()
  return state(expected)
 def leave(expected):
  c=canvasRect();p.mouse.move(c['x']+c['width']/2,c['y']+c['height']/2);return state(expected)
 def record(kind,side,lang,**data):
  rows.append({'kind':kind,'side':side,'lang':lang,**data,'sqliteExact':dbhash()==frozen});save();assert rows[-1]['sqliteExact']

 nav(True)
 p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 p.locator('[data-v13-type=block][data-v13-action=add]:visible').first.click()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 pid=p.locator('[data-v13-canvas-host] article:visible').first.get_attribute('data-v13-page-id')
 def page_at():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pid,)).fetchone()
   assert row and row[0];return json.loads(row[0])


 headers={'Origin':origin,'Referer':origin+'/','X-NSP-Write':'1'}
 def owner_rev():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   project,portfolio=q.execute('select ProjectId,PortfolioId from PB_Page where Id=?',(pid,)).fetchone()
   revision=q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]
   return project,portfolio,revision
 def send(scope,payload):
  project,portfolio,revision=owner_rev();body={'expectedRevision':revision,'payload':json.dumps(payload,ensure_ascii=False)}
  if scope=='page':body.update(projectId=project,portfolioId=portfolio,pageId=pid)
  r=p.request.put(origin+('/api/v1/pages' if scope=='page' else '/api/v1/workspace'),data=body,headers=headers,timeout=90000)
  return r.status,r.text()

 import base64
 p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 p.locator('[data-v13-type=image][data-v13-action=add]:visible').first.click();p.locator('[data-pb-storage-state=saved]').wait_for()
 good=page_at();image=next(o for o in good['visualObjects'] if o['type']=='image');oid=image['id']
 h=dbhash();rev=owner_rev()[2]
 raw=(out/'fixtures/qa-large-valid.png').read_bytes();digest=hashlib.sha256(raw).hexdigest()
 draft=json.loads(json.dumps(good));next(o for o in draft['visualObjects'] if o['id']==oid)['src']='data:image/png;base64,'+base64.b64encode(raw).decode('ascii')
 result=send('page',draft);assert result[0]==200,result
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  stored=q.execute('select PagePayload from PB_Page where Id=?',(pid,)).fetchone()[0]
  assert len(stored)<16_000_000 and digest in stored and '$nspStoredImageV3' in stored
  assert q.execute('select Bytes from PB_Asset where Sha256=?',(digest,)).fetchone()[0]==len(raw)
  assert q.execute('select Revision from PB_Workspace where Id=1').fetchone()[0]==rev+1
 info=p.request.get(origin+'/api/v1/workspace',timeout=90000).json()
 w=json.loads(info['payload']);project,portfolio,_=owner_rev()
 page=next(x for f in w['portfolios'] if f['id']==portfolio for x in f['pages'] if x['id']==pid)
 decoded=base64.b64decode(next(o for o in page['visualObjects'] if o['id']==oid)['src'].split(',',1)[1]);assert hashlib.sha256(decoded).hexdigest()==digest
 rows.append(dict(case='large-page-inline-api',bytes=len(raw),sha=digest,compactChars=len(stored),revisionDelta=1,expandedHashExact=True));print('LARGE PAGE',rows[-1],flush=True)
 # Bypass only the product's chooser with the documented authorized API,
 # exercising the independent server-side asset limit on the same real page.
 frozen=dbhash();revision=owner_rev()[2]
 fresh=json.loads(json.dumps(draft));oversized=(out/'fixtures/qa-over-limit.png').read_bytes()
 next(o for o in fresh['visualObjects'] if o['id']==oid)['src']='data:image/png;base64,'+base64.b64encode(oversized).decode('ascii')
 result=send('page',fresh);assert result[0]==400 and '24 MiB' in result[1],result
 assert dbhash()==frozen and owner_rev()[2]==revision
 rows.append(dict(case='oversize-page-api-rejected',bytes=len(oversized),http=result[0],message=result[1],sqliteExact=True));print('LARGE PAGE GUARD',rows[-1],flush=True)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()==('ok',)
 assert not errors and not natives
 (out/'large-page-api-proof.json').write_text(json.dumps(dict(version='V815',rows=rows,pageErrors=errors,nativeDialogs=natives),ensure_ascii=False,indent=2))
