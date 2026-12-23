import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19032' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
fixture=out/'fixture-unmarked-legacy.json';expected=json.loads(fixture.read_text());name=expected['project']['name'];original=expected['project']['data']['portfolios'][0]['pages'][0];pg=original['id']
def dbhash():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def workspace():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return json.loads(q.execute('SELECT Payload FROM PB_Workspace').fetchone()[0])
def page():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  row=q.execute('SELECT PagePayload FROM PB_Page WHERE Id=?',(pg,)).fetchone()
  if row and row[0]:return json.loads(row[0])
 w=workspace();return next(x for x in (w.get('pages',[])+[p for pr in w.get('projectWorkspaces',[]) for pf in pr['data'].get('portfolios',[]) for p in pf.get('pages',[])]) if x['id']==pg)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];natives=[]
 p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 p.goto(origin+'/');root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 opener=p.get_by_role('button',name='Open a JSON or ZIP project file',exact=True)
 expect(opener).to_be_visible()
 with p.expect_file_chooser() as fc:opener.click()
 fc.value.set_files(fixture)
 end=time.monotonic()+15
 while time.monotonic()<end:
  w=workspace()
  if w.get('activeWorkspaceName')==name:break
  p.wait_for_timeout(80)
 assert w.get('activeWorkspaceName')==name

 p.locator('[data-pb-storage-state=saved]').wait_for()
 frozen=dbhash(); assert not errors and not natives


 protected=workspace()['projectWorkspaces']
 replacement=json.loads(fixture.read_text())
 change=replacement['project']['data']['portfolios'][0]['pages'][0]
 change['title']='QA replacement تغییر آزمایشی'
 changed=out/'fixture-replacement.json';changed.write_text(json.dumps(replacement,ensure_ascii=False))
 rec=[]
 def open_duplicate(lang):
  opener=p.get_by_role('button',name='Open a JSON or ZIP project file' if lang=='en' else 'باز کردن پروژه',exact=True)
  if not opener.count():
   opener=p.locator('button[title*="JSON"]:visible').first
  expect(opener).to_be_visible()
  with p.expect_file_chooser() as fc:opener.click()
  fc.value.set_files(changed)
  modal=p.get_by_role('dialog',name='Confirm action' if lang=='en' else 'تأیید عملیات',exact=True)
  if lang=='fa':modal=p.locator('[role=dialog]:visible')
  expect(modal).to_be_visible()
  assert dbhash()==frozen and not natives
  assert modal.get_by_role("img", name="close",exact=True).count()==0
  return modal

 p.keyboard.press('Alt+Shift+L');expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl');assert dbhash()==frozen
 modal=open_duplicate('fa')
 expect(modal.get_by_role('button',name='انصراف',exact=True)).to_be_focused()
 modal.screenshot(path=str(out/'stale-before.png'))
 # A second actual browser context uses the same isolated application/SQLite.
 c2=b.new_context(viewport={'width':1366,'height':768})
 c2.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 q=c2.new_page();q.set_default_timeout(15000)
 q.on('pageerror',lambda e:errors.append(str(e)));q.on('dialog',lambda a:(natives.append(a.message),a.dismiss()))
 q.goto(origin+'/');r2=q.locator('.pb-sidebar ul.ant-menu-root:visible');r2.wait_for()
 q.locator('[data-pb-storage-state=saved]').wait_for()
 closed2=r2.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed2.count()):
  if closed2.count():closed2.first.click()
 r2.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 add=q.get_by_role('button',name='+ Add project',exact=True)
 expect(add).to_be_visible();add.click()
 dlg=q.get_by_role('dialog',name='Enter value',exact=True)
 if not dlg.count():dlg=q.locator('[role=dialog]:visible')
 expect(dlg).to_be_visible();field=dlg.get_by_role('textbox')
 field.fill('QA concurrent independent project')
 dlg.get_by_role('button',name='Confirm',exact=True).click();expect(dlg).not_to_be_visible()
 expect(q.get_by_role('button',name='QA concurrent independent project',exact=True)).to_be_visible(timeout=15000)
 q.locator('[data-pb-storage-state=saved]').wait_for()
 after=dbhash();assert after!=frozen
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  assert conn.execute("select count(*) from PB_Project").fetchone()[0]==3
 modal.get_by_role('button',name='تأیید',exact=True).click()
 expect(modal).not_to_be_visible()
 # Stale owner/revision is expected to either reject or safely recover without any replacement.
 p.wait_for_timeout(1800)
 assert dbhash()==after,'stale confirm mutated SQLite'
 assert page()['title']==original['title']
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  assert conn.execute("select count(*) from PB_Project").fetchone()[0]==3
  assert conn.execute("pragma integrity_check").fetchone()[0]=='ok'
 assert not natives and not errors
 notices=p.locator('[role=alert],.ant-notification-notice,.ant-message-notice').all_inner_texts()
 print('STALE CONFIRM SAFE',notices,flush=True)
 assert any('WRITE_CONFLICT' in x for x in notices)
 assert all('Scope' not in x for x in notices) and any('دامنهٔ ذخیره' in x for x in notices)
 assert all(not re.search(r'[\u0600-\u06ff]',x) for x in notices) if 'fa'=='en' else all('The server revision changed' not in x and 'Export the draft and reload' not in x for x in notices)

 p.screenshot(path=str(out/'stale-rejected.png'));q.screenshot(path=str(out/'concurrent-project.png'))
 proof={'task':'DQA-159','version':'V770','scope':'Two real browser contexts, one isolated SQLite; second creates independent project while first duplicate replacement modal open. Stale Confirm cannot overwrite second commit or first project. No native dialogs.','sourceExact':True,'sqliteExact':True,'concurrentProjectPreserved':True,'projectCount':3,'locale':'fa','notices':notices,'localizedNoticesExact':True,'browser':b.version,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'stale-json-confirm-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');b.close()
