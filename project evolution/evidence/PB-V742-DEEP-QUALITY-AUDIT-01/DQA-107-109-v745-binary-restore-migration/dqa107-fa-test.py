import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19244' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve())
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
 p.on('pageerror',lambda e:errors.append(str(e)));native_handler=lambda a:(natives.append(a.message),a.dismiss());p.on('dialog',native_handler)
 p.goto(origin+'/');expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000);root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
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
 # Capture a verified portable backup through the actual UI, prior to the other session's new project.
 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 portable=p.get_by_role('button',name='Portable backup (JSON + images)',exact=True)
 expect(portable).to_be_visible()
 with p.expect_download(timeout=20000) as dl:portable.click()
 portableFile=out/'actual-portable.json';dl.value.save_as(portableFile)
 assert json.loads(portableFile.read_text())['schemaVersion']==2
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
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
 assert all(not re.search(r'[\u0600-\u06ff]',x) for x in notices) if 'fa'=='en' else all('The server revision changed' not in x and 'Export the draft and reload' not in x for x in notices)

 p.screenshot(path=str(out/'stale-rejected.png'));q.screenshot(path=str(out/'concurrent-project.png'))

 # Backup through the exposed settings route before explicitly reloading the stale tab.
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 export=p.get_by_role('button',name=re.compile(r'خروجی پیش‌نویس JSON'))
 expect(export).to_be_visible();print('DRAFT BUTTON',export.inner_text(),flush=True)
 with p.expect_download(timeout=15000) as dl:export.click()
 file=out/'actual-synthetic-draft.json';dl.value.save_as(file)
 draft=json.loads(file.read_text());assert draft['exportKind']=='UNSAVED_DRAFT_NOT_RECOVERY' and draft['savedRevision'] is None
 assert draft['state']['activeWorkspaceId']==expected['project']['workspaceId']
 assert dbhash()==after
 p.screenshot(path=str(out/'draft-exported.png'))
 # This isolated synthetic stale state has been explicitly backed up.
 # Accept only a genuine browser beforeunload for this deliberate reload.
 prompts=[]
 p.remove_listener('dialog',native_handler)
 def allowed_dialog(x):
  prompts.append(x.type)
  if x.type=='beforeunload':x.accept()
  else:x.dismiss()
 p.on('dialog',allowed_dialog)
 p.reload(timeout=30000)
 expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 p.locator('[data-pb-storage-state=saved]').wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='QA concurrent independent project',exact=True)).to_be_visible()
 expect(p.get_by_role('button',name=name,exact=True)).to_be_visible()
 assert dbhash()==after and page()['title']==original['title']
 assert all(x=='beforeunload' for x in prompts)
 p.screenshot(path=str(out/'reloaded-current.png'))
 # The draft is intentionally importable, not a verified recovery backup.
 # Exercise actual import and explicitly cancel the replacement of all workspace data.
 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 restore=p.get_by_role('button',name='بازیابی کل فضای کاری از JSON',exact=True)
 expect(restore).to_be_visible()
 with p.expect_file_chooser() as fc:restore.click()
 fc.value.set_files(file)
 dlg=p.locator('[role=dialog]:visible')
 expect(dlg).to_be_visible()
 body=dlg.inner_text();print("DRAFT RESTORE WARNING",body,flush=True)
 assert 'QA concurrent independent project' in body and 'کل فضای کاری' in body
 assert 'در پیش‌نویس نیست و کنار گذاشته می‌شود' in body and 'پشتیبان بازیابی تأییدشده نیست' in body and 'در نسخه پشتیبان نیست' not in body and dbhash()==after
 dlg.screenshot(path=str(out/'draft-restore-warning.png'))
 dlg.get_by_role('button',name='انصراف',exact=True).click();expect(dlg).not_to_be_visible()
 assert dbhash()==after and page()['title']==original['title']
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='QA concurrent independent project',exact=True)).to_be_visible()
 p.screenshot(path=str(out/'draft-restore-cancelled.png'))
 # Normal portable backup must retain its explicit backup identity (not draft).
 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 restore=p.get_by_role('button',name='بازیابی کل فضای کاری از JSON',exact=True)
 with p.expect_file_chooser() as fc:restore.click()
 fc.value.set_files(portableFile)
 dlg=p.locator('[role=dialog]:visible');expect(dlg).to_be_visible()
 ordinary=dlg.inner_text();print("ORDINARY BACKUP WARNING",ordinary,flush=True)
 assert 'در نسخه پشتیبان نیست' in ordinary and 'پشتیبان بازیابی تأییدشده نیست' not in ordinary and dbhash()==after
 dlg.screenshot(path=str(out/'ordinary-backup-warning.png'))
 dlg.get_by_role('button',name='انصراف',exact=True).click();expect(dlg).not_to_be_visible()
 assert dbhash()==after
 # Actual confirmed restore of synthetic draft in independent lab. Prior current workspace must be backed up.
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  prev=conn.execute("select count(*) from PB_Backup").fetchone()[0]
  oldpayload=conn.execute("select Payload from PB_Workspace").fetchone()[0]
 with p.expect_file_chooser() as fc:restore.click()
 fc.value.set_files(file);dlg=p.locator('[role=dialog]:visible');expect(dlg).to_be_visible()
 assert 'پشتیبان بازیابی تأییدشده نیست' in dlg.inner_text()
 assert dbhash()==after
 dlg.get_by_role('button',name='تأیید',exact=True).click();expect(dlg).not_to_be_visible()
 p.locator('[data-pb-storage-state=saved]').wait_for(timeout=30000)
 end=time.monotonic()+20
 while time.monotonic()<end:
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
   projects=conn.execute("select count(*) from PB_Project").fetchone()[0]
   backups=conn.execute("select count(*) from PB_Backup").fetchone()[0]
   if projects==2 and backups>prev:break
  p.wait_for_timeout(100)
 assert projects==2 and backups>prev
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  latest=conn.execute("select Name,Payload,RawOnly from PB_Backup order by Id desc limit 1").fetchone()
  assert latest[0].startswith("Before restore ") and latest[2]==0
  pre=json.loads(latest[1]);assert any(x.get('name')=='QA concurrent independent project' for x in pre['projectWorkspaces']) or pre.get('activeWorkspaceName')=='QA concurrent independent project'
  assert conn.execute("pragma integrity_check").fetchone()[0]=='ok' and not conn.execute("pragma foreign_key_check").fetchall()
 assert page()['title']==original['title']
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='QA concurrent independent project',exact=True)).not_to_be_visible()
 expect(p.get_by_role('button',name=name,exact=True)).to_be_visible()
 p.screenshot(path=str(out/'draft-confirmed.png'))
 # Restore the exact automatically-created safety snapshot to recover the third project.
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  originalBackup=conn.execute("select Id,Name,Payload,RawOnly from PB_Backup").fetchone()
 root.locator('[role="menuitem"][data-menu-id$="-settings"]:visible').click()
 p.get_by_role('button',name='بازیابی پشتیبان',exact=True).click()
 listed=p.get_by_role('dialog').last
 expect(listed.get_by_text(re.compile(re.escape(originalBackup[1])))).to_be_visible()
 listed.get_by_role('textbox').fill('1')
 listed.get_by_role('button',name='تأیید',exact=True).press('Enter')
 action=p.get_by_role('dialog').last
 expect(action.get_by_text(re.compile('دریافت دادهٔ خام'))).to_be_visible()
 action.get_by_role('textbox').fill('۲')
 action.get_by_role('button',name='تأیید',exact=True).press('Enter')
 final=p.get_by_role('dialog').last;expect(final.get_by_role('button',name='انصراف',exact=True)).to_be_visible()
 warn=final.inner_text();print("SAFETY BACKUP CONFIRMATION",warn,flush=True)
 assert 'QA concurrent independent project' in warn and 'افزوده از پشتیبان:' in warn and 'پیش‌نویس ذخیره‌نشده' not in warn
 final.screenshot(path=str(out/'restore-safety-warning.png'))
 final.get_by_role('button',name='تأیید',exact=True).press('Enter');expect(final).not_to_be_visible()
 end=time.monotonic()+25
 while time.monotonic()<end:
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
   projects=conn.execute("select count(*) from PB_Project").fetchone()[0]
   backups=conn.execute("select count(*) from PB_Backup").fetchone()[0]
  if projects==3 and backups==2:break
  p.wait_for_timeout(100)
 assert projects==3 and backups==2
 p.locator('[data-pb-storage-state=saved]').wait_for(timeout=15000)
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
  assert conn.execute("select Id,Name,Payload,RawOnly from PB_Backup where Id=?",(originalBackup[0],)).fetchone()==originalBackup
  assert conn.execute("pragma integrity_check").fetchone()[0]=='ok' and not conn.execute("pragma foreign_key_check").fetchall()
 assert page()['title']==original['title']
 exact=dbhash();p.reload();p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.locator('[data-pb-runtime-host]')).to_have_attribute('dir','rtl')
 root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
 closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 root.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='QA concurrent independent project',exact=True)).to_be_visible()
 assert dbhash()==exact
 p.screenshot(path=str(out/'safety-backup-restored.png'))
 proof={'version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','DQA':['DQA-107','DQA-108','DQA-110'],'task':'I18N-FR-112/060','locale':'fa','actualSafetyBackupRestored':True,'projectsBefore':2,'projectsAfter':3,'backupCountAfter':2,'originalBackupPreserved':True,'sqliteAfterReloadExact':True,'integrityAndFk':True,'browser':b.version,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'safety-backup-restore-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n');print('SAFETY BACKUP RECOVERY VERIFIED',flush=True);b.close()
