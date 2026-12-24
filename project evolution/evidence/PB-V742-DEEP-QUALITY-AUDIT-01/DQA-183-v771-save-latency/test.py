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
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V771',exact=True).first).to_be_visible(timeout=30000)
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
 p.get_by_role('button',name='Add page',exact=True).first.click()
 canvas=p.locator('[data-v13-canvas-host]');art=canvas.locator('article:visible').first
 pg=art.get_attribute('data-v13-page-id')
 def page():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
   assert row
   if row[0]:return json.loads(row[0])
   return next(x for x in json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])['pages'] if x['id']==pg)
 def snap(test):
  end=time.monotonic()+8
  while time.monotonic()<end:
   a=page()
   if test(a):return a
   time.sleep(.05)
  raise AssertionError(a)
 def dock(n):
  p.locator(f'[data-v16-tab={n}]:visible,[data-v16-edge={n}]:visible').first.click()




 errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))


 import fitz
 def catalog():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
 def page_at(pid):
  with sqlite3.connect(db.as_uri()+"?mode=ro",uri=True) as q:
   row=q.execute("SELECT PagePayload FROM PB_Page WHERE Id=?",(pid,)).fetchone()
   if row and row[0]:return json.loads(row[0])
   return next((page for w in [json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0])]+[x['data'] for x in json.loads(q.execute("SELECT Payload FROM PB_Workspace").fetchone()[0]).get('projectWorkspaces',[]) if x.get('data')] for pf in w.get('portfolios',[]) for page in pf['pages'] if page['id']==pid),None)
 def models_now():
  return {f["id"]:[page_at(pg["id"]) for pg in f["pages"]] for f in catalog()["portfolios"]}
 def wait(pred):
  end=time.monotonic()+15
  while time.monotonic()<end:
   v=pred()
   if v:return v
   p.wait_for_timeout(80)
  raise AssertionError('wait failed')
 def add_text(marker):
  tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
  if not tool.count():dock('toolbox')
  tool.first.click()
  article=canvas.locator('article[data-v13-page-id]:visible').first
  obj=article.locator('[data-v13-object-id].v13-is-selected').first
  expect(obj).to_be_visible();p.mouse.move(1050,600);p.wait_for_timeout(650);obj.dblclick()
  edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker);edit.press('Control+Enter')
  pid=article.get_attribute('data-v13-page-id')
  return wait(lambda:next((obj for obj in (page_at(pid) or {}).get('visualObjects',[]) if obj.get('text')==marker),None))
 def save_return():
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
  save=p.get_by_role('dialog',name='Save page changes',exact=True);expect(save).to_be_visible();save.get_by_role('button',name='Save and return',exact=True).click();expect(save).not_to_be_visible();p.locator('[data-pb-storage-state=saved]').wait_for();p.wait_for_timeout(300)


 def revisions():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   w=q.execute('SELECT Revision FROM PB_Workspace').fetchone()[0]
   r=q.execute('SELECT PageRevision FROM PB_Page WHERE Id=?',(pg,)).fetchone()
   return [w,r[0] if r else None]

 import statistics
 obj=add_text('QA latency baseline');oid=obj['id'];p.locator('[data-pb-storage-state=saved]').wait_for();records=[];replies=[]
 def response(r):
  if r.request.method in ('PUT','POST','PATCH') and r.url.startswith(origin+'/api/v1/'):
   replies.append({'at':time.perf_counter(),'path':r.url.replace(origin,''),'status':r.status,'method':r.request.method,'payloadBytes':len((r.request.post_data or '').encode())})
 p.on('response',response)
 for i,n in enumerate([20,80,200,20,80,200,20,80,200,20]):
  if i==5:p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
  marker=f'QA {i+1} ' + ('متن ' if i>=5 else 'text ')*n
  article=canvas.locator(f'article[data-v13-page-id="{pg}"]:visible')
  target=article.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible')
  p.mouse.move(1050,600);target.dblclick();edit=article.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(marker)
  old=revisions();idx=len(replies);t=time.perf_counter();edit.press('Control+Enter')
  wait(lambda:next((o for o in (page_at(pg) or {}).get('visualObjects',[]) if o.get('id')==oid and o.get('text')==marker),None))
  p.locator('[data-pb-storage-state=saved]').wait_for(timeout=30000)
  new=revisions();elapsed=round((time.perf_counter()-t)*1000,3)
  assert new[0]>old[0] and any(x['status']==200 for x in replies[idx:])
  relevant=[{**r,'at':round((r['at']-t)*1000,3)} for r in replies[idx:]]
  m=page_at(pg);records.append({'trial':i+1,'language':'en' if i<5 else 'fa','textLength':len(marker),'pagePayloadBytes':len(json.dumps(m,ensure_ascii=False).encode()),'beforeRevision':old,'afterRevision':new,'elapsedMs':elapsed,'responses':relevant})
  print('SAVE LATENCY',records[-1],flush=True)
  if i in (0,5):p.screenshot(path=str(out/f'save-{i}.png'))
 assert not natives and not errors
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 saved=page_at(pg);p.reload();expect(p.get_by_text('V771',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at(pg)==saved
 vals=[m['elapsedMs'] for m in records];proof={'task':'DQA-183','version':'V771','scope':'Ten real inline edits through visible UI, measured commit activation to persisted exact page and Saved status, response bytes and revisions, SQLite integrity and reopen. Synthetic only, not a production benchmark.','records':records,'summary':{'n':len(vals),'medianMs':statistics.median(vals),'minMs':min(vals),'maxMs':max(vals)},'sqliteExact':True,'sourceExact':True,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'save-latency-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('SAVE LATENCY VERIFIED',proof['summary'],flush=True);b.close()
