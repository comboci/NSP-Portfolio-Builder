import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base'])
out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/')
db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19016' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.add_init_script("window.__pbTestPrintInvocations=0; window.print=()=>{window.__pbTestPrintInvocations++};")
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(30000);p.goto(origin+'/');expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000)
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
 replies=[]
 p.on('response',lambda r:replies.append({'path':r.url.replace(origin,''),'status':r.status,'method':r.request.method}) if r.request.method in ('PUT','POST','PATCH') and r.url.startswith(origin+'/api/v1/') else None)
 project=catalog()['activeWorkspaceId'];recorded=[]
 def reopen(lang):
  row=p.locator(f'tr[data-row-key="{project}"]');card=row.locator('xpath=following-sibling::tr[1]').locator('.v223-pf-item:visible')
  if not card.count():row.locator('.pb-project-link').click()
  button=card.get_by_role('button',name='Open' if lang=='en' else 'بازکردن',exact=True)
  if lang=='fa' and not button.count():button=card.get_by_role('button',name='باز کردن',exact=True)
  expect(button).to_be_visible();button.press('Enter')
  expect(canvas.locator(f'article[data-v13-page-id="{pg}"]:visible')).to_be_visible()
 def save(lang):
  root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').press('Enter')
  dlg=p.get_by_role('dialog').filter(has=p.get_by_role('button',name='Save and return' if lang=='en' else 'ذخیره و بازگشت',exact=True))
  expect(dlg).to_be_visible()
  dlg.get_by_role('button',name='Save and return' if lang=='en' else 'ذخیره و بازگشت',exact=True).press('Enter')
  expect(dlg).not_to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for()
 import threading
 samples=[];observer_errors=[];stop=threading.Event()
 def observe():
  while not stop.is_set():
   try:
    with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True,timeout=2) as q:
     q.execute('BEGIN')
     wrev,wraw=q.execute('SELECT Revision, Payload FROM PB_Workspace').fetchone()
     row=q.execute('SELECT PageRevision,PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
     assert row
     pr,raw=row;w=json.loads(wraw)
     if raw:model=json.loads(raw)
     else:model=next(x for pf in w['portfolios'] for x in pf['pages'] if x['id']==pg)
     assert model['id']==pg and isinstance(model.get('visualObjects'),list)
     ids=[o['id'] for o in model['visualObjects']]
     assert len(ids)==len(set(ids))
     samples.append({'wrev':wrev,'prev':pr,'sha':hashlib.sha256(json.dumps(model,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),'count':len(ids)})
     q.rollback()
   except Exception as e:observer_errors.append(str(e));break
   stop.wait(.018)
 thr=threading.Thread(target=observe,daemon=True);thr.start()
 r0=revisions();idx=len(replies);first='QA saved English متن مرحله یک';obj=add_text(first);oid=obj['id'];p.locator('[data-pb-storage-state=saved]').wait_for();save('en');r1=revisions();model1=page_at(pg);assert r1[0]>r0[0] and any(x['id']==oid and x['text']==first for x in model1['visualObjects']);assert any(x['status']==200 for x in replies[idx:]);recorded.append({'language':'en','beforeRevision':r0,'afterRevision':r1,'replies':replies[idx:]})
 print('EN SAVED',r0,r1,flush=True);reopen('en');expect(canvas.locator(f'[data-v13-object-id="{oid}"]:visible')).to_contain_text(first);assert page_at(pg)==model1
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 r2=revisions();idx=len(replies);second='متن ذخیره فارسی QA revised';target=art.locator(f'[data-v13-object-id="{oid}"].v13-editable:visible');target.dblclick();edit=art.locator('textarea[data-v18-inline-editor]:visible');expect(edit).to_be_focused();edit.fill(second);edit.press('Control+Enter');expect(target).to_contain_text(second);p.locator('[data-pb-storage-state=saved]').wait_for();save('fa');r3=revisions();model2=page_at(pg);assert r3[0]>r2[0] and any(x['id']==oid and x['text']==second for x in model2['visualObjects']);assert any(x['status']==200 for x in replies[idx:]);recorded.append({'language':'fa','beforeRevision':r2,'afterRevision':r3,'replies':replies[idx:]})
 print('FA SAVED',r2,r3,flush=True);reopen('fa');expect(canvas.locator(f'[data-v13-object-id="{oid}"]:visible')).to_contain_text(second);assert page_at(pg)==model2;p.screenshot(path=str(out/'saved-fa.png'))
 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','ltr');assert page_at(pg)==model2;p.screenshot(path=str(out/'saved-en.png'));frozen=dbhash();p.reload();expect(p.get_by_text('V767',exact=True).first).to_be_visible(timeout=30000);p.locator('[data-pb-storage-state=saved]').wait_for();assert page_at(pg)==model2 and dbhash()==frozen
 stop.set();thr.join(timeout=3)
 assert len(samples)>5 and not observer_errors and not thr.is_alive()
 assert all(x['wrev']<=y['wrev'] for x,y in zip(samples,samples[1:]))
 assert all(x['prev']<=y['prev'] for x,y in zip(samples,samples[1:]) if x['prev'] is not None and y['prev'] is not None)
 assert len(set(x['sha'] for x in samples))>=2
 print('CONSISTENT TRANSACTION SNAPSHOTS',len(samples),flush=True)
 assert not errors and not natives
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('PRAGMA integrity_check').fetchone()==('ok',)
 (out/'save-proof.json').write_text(json.dumps({'version':'V767','projectId':project,'pageId':pg,'objectId':oid,'records':recorded,'model1':model1,'model2':model2,'reloadExact':True,'observerSamples':samples,'observerErrors':observer_errors,'scope':'Read-only SQLite transaction snapshots during normal valid browser saves; fault rollback and crash separately pending','sqliteIntegrity':'ok','nativeDialogs':natives,'pageErrors':errors},ensure_ascii=False,indent=2)+'\n');print('PASS ATOMIC SAVE OBSERVER EN FA',flush=True);b.close()
