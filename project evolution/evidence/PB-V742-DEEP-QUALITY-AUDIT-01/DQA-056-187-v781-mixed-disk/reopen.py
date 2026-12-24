import os,json,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path(__file__).parent
base=Path(os.environ['base']);origin=os.environ['PB_LOOPBACK_ORIGIN'];db=Path(os.environ['PB_TEST_SQLITE'])
assert db.is_relative_to(out/'work') if out.is_absolute() else db.exists()
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  assert q.execute('pragma integrity_check').fetchone()==('ok',)
  w=json.loads(q.execute('select Payload from PB_Workspace').fetchone()[0])
  records={id:json.loads(p) for id,p in q.execute('select Id,PagePayload from PB_Page') if p}
  protected=[a for v in w.get('projectWorkspaces',[]) if v.get('data') for f in v['data'].get('portfolios',[]) for a in f['pages'] if any(o.get('text')=='QA Protected unrelated متن پورتفولیو دیگر' for o in a.get('visualObjects',[]))]
  return records,protected
before=snapshot(); pageid='69640943-a2aa-4096-a421-efc81f6277f0'
assert len(before[0][pageid]['visualObjects'])==3 and all(x['w']==260 for x in before[0][pageid]['visualObjects']) and before[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768});p=c.new_page();errs=[];native=[]
 p.on('pageerror',lambda e:errs.append(str(e)))
 p.on('dialog',lambda d:(native.append(d.message),d.dismiss()))
 p.goto(origin+'/',wait_until='domcontentloaded',timeout=90000)
 expect(p.get_by_text('V781',exact=True).first).to_be_visible(timeout=45000);expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible(timeout=45000)
 art=p.locator(f'article.v13-editor-document[data-v13-page-id="{pageid}"]:visible')
 if not art.count():
  root=p.locator('.pb-sidebar ul.ant-menu-root:visible');root.wait_for()
  closed=root.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  for _ in range(closed.count()):
   if closed.count():closed.first.click()
  root.locator('[role=menuitem][data-menu-id$="-v76projects"]:visible').press('Enter')
  main=p.locator('main.pb-content');expect(main.get_by_role('heading',name='Projects and portfolios',exact=True)).to_be_visible()
  row=main.get_by_text('QA Timeline portfolio شاخه',exact=True).first
  if not row.count():main.get_by_text('QA Timeline workspace فضای جدا',exact=True).first.click()
  row=main.get_by_text('QA Timeline portfolio شاخه',exact=True).first;expect(row).to_be_visible()
  tr=row.locator('xpath=ancestor::tr[1]')
  if tr.get_by_role('button',name='Open',exact=True).count():tr.get_by_role('button',name='Open',exact=True).first.press('Enter')
  else:main.get_by_role('button',name='Open',exact=True).first.press('Enter')
 expect(art).to_be_visible(timeout=60000)
 for o in before[0][pageid]['visualObjects']:expect(art.locator(f'[data-v13-object-id="{o["id"]}"]:visible').first).to_be_visible()
 assert snapshot()==before
 p.screenshot(path=str(out/'reopen.png'))
 assert not errs and not native
 (out/'reopen-proof.json').write_text(json.dumps({'version':'V781','pageId':pageid,'objectIds':[x['id'] for x in before[0][pageid]['visualObjects']],'exactSqlitePages':True,'protectedExact':True,'freshBrowserReopen':True,'errors':errs,'native':native},indent=2))
 print('FRESH BROWSER REOPEN EXACT',flush=True);b.close()
