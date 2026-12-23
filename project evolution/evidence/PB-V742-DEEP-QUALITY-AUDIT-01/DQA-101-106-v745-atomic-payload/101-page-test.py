import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19226' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def sql_digest():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest()
def revision():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:return q.execute('select Revision from PB_Workspace').fetchone()[0]
def page(pid):
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  row=q.execute('select PagePayload from PB_Page where Id=?',(pid,)).fetchone()
  assert row and row[0];return json.loads(row[0])
def route_projects(p):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000)
 closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
 for _ in range(closed.count()):
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click();p.locator('.pb-project-link').first.click()
 p.get_by_role('button',name='Open',exact=True).first.click()
def edit(p,oid,value):
 obj=p.locator(f'[data-v13-canvas-host] [data-v13-object-id="{oid}"].v13-editable:visible').first
 p.bring_to_front();p.mouse.move(1050,850);p.wait_for_timeout(650);obj.dblclick(position={'x':170,'y':15});e=p.locator('textarea[data-v18-inline-editor]:visible');expect(e).to_be_focused();e.fill(value);e.press('Control+Enter')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 errors=[];natives=[]
 def browser():
  c=b.new_context(viewport={'width':1920,'height':1080})
  c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  p=c.new_page();p.set_default_timeout(12000);p.on('pageerror',lambda e:errors.append(str(e)))
  def dialog(d):
   natives.append(d.type)
   if d.type=='beforeunload':d.accept()
   else:d.dismiss()
  p.on('dialog',dialog);p.goto(origin+'/');route_projects(p)
  return c,p
 c,p=browser();p.get_by_role('button',name='Add page',exact=True).first.click()
 art=p.locator('[data-v13-canvas-host] article:visible').first;pid=art.get_attribute('data-v13-page-id')
 tool=p.locator('[data-v13-type=text][data-v13-action=add]:visible')
 if not tool.count():p.locator('[data-v16-tab=toolbox]:visible,[data-v16-edge=toolbox]:visible').first.click()
 tool.first.press('Enter');sel=art.locator('[data-v13-object-id].v13-is-selected').first;expect(sel).to_be_visible();oid=sel.get_attribute('data-v13-object-id')
 edit(p,oid,'QA baseline text');expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 assert next(x for x in page(pid)['visualObjects'] if x['id']==oid)['text']=='QA baseline text'
 before=revision();frozen=sql_digest();original=page(pid)
 assert (Path(os.environ['HOME']).parent/'.pb-disposable').is_file()
 with sqlite3.connect(db) as q:
  q.execute("CREATE TRIGGER dqa101_page_abort BEFORE UPDATE OF Revision ON PB_Workspace WHEN NEW.Revision=OLD.Revision+1 BEGIN SELECT RAISE(ABORT,'DQA101_SYNTHETIC_PAGE_REVISION_FAILURE'); END;");q.commit()
 def tabledata():
  with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
   tables=[x[0] for x in q.execute("select name from sqlite_master where type='table' order by name")]
   return hashlib.sha256(json.dumps({t:list(q.execute('select * from "'+t+'" order by rowid')) for t in tables},ensure_ascii=False,sort_keys=True).encode()).hexdigest()
 baseline_tables=tabledata()
 with p.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/pages')) as response:edit(p,oid,'QA injected failure')
 assert response.value.status==503
 expect(p.locator('[data-pb-storage-state=recovery]')).to_be_visible(timeout=15000)
 assert tabledata()==baseline_tables and revision()==before and page(pid)==original
 p.screenshot(path=str(out/'page-transaction-fault.png'))
 with sqlite3.connect(db) as q:q.execute('DROP TRIGGER dqa101_page_abort');q.commit()
 assert sql_digest()==frozen
 p.reload();expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 if p.locator('[data-v13-canvas-host] article:visible').count()==0:route_projects(p)
 assert page(pid)==original and sql_digest()==frozen
 with p.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/pages')) as good:edit(p,oid,'QA recovered valid page')
 assert good.value.status==200;expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 assert revision()==before+1 and next(x for x in page(pid)['visualObjects'] if x['id']==oid)['text']=='QA recovered valid page'
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:assert q.execute('pragma integrity_check').fetchone()[0]=='ok' and not q.execute('pragma foreign_key_check').fetchall()
 p.screenshot(path=str(out/'page-transaction-recovered.png'))
 assert not errors and all(x=='beforeunload' for x in natives)
 proof={'task':'DQA-101 page-scoped atomic rollback','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','fault':'SQLite trigger rejects workspace revision update after page row update in SavePageAsync transaction; synthetic only.','API':[response.value.status,good.value.status],'revision':[before,before,revision()],'allTableDataUnchangedOnFailure':True,'exactOriginalPageAfterFailure':True,'integrity':'ok','foreignKeyViolations':0,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa101-page-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True);b.close()
