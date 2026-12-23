import os,json,sqlite3,hashlib,time,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19228' and db.is_relative_to(Path(os.environ['HOME']).parent.resolve()) and (Path(os.environ['HOME']).parent/'.pb-disposable').is_file()
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  q.row_factory=sqlite3.Row
  names=[r[0] for r in q.execute("select name from sqlite_master where type='table' order by name")]
  tables={name:[dict(row) for row in q.execute('select * from "'+name+'" order by rowid')] for name in names}
  return {'rev':tables['PB_Workspace'][0]['Revision'],'tables':tables,'hash':hashlib.sha256(json.dumps(tables,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),'integrity':q.execute('pragma integrity_check').fetchone()[0],'fk':q.execute('pragma foreign_key_check').fetchall()}
def route_projects(p):
 r=p.locator('.pb-sidebar ul.ant-menu-root:visible');r.wait_for();p.locator('[data-pb-storage-state=saved]').wait_for()
 expect(p.locator('body')).to_contain_text('V745')
 for _ in range(r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible').count()):
  closed=r.locator('.ant-menu-submenu-title[aria-expanded=false]:visible')
  if closed.count():closed.first.click()
 r.locator('[role="menuitem"][data-menu-id$="-v76projects"]:visible').click()
 expect(p.get_by_role('button',name='+ Add project',exact=True)).to_be_visible()
def add(p,name):
 p.get_by_role('button',name='+ Add project',exact=True).click()
 dlg=p.get_by_role('dialog',name='Enter value',exact=True);expect(dlg).to_be_visible()
 dlg.get_by_role('textbox').fill(name);dlg.get_by_role('button',name='Confirm',exact=True).click()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.set_default_timeout(12000);errors=[];dialogs=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def native(d):
  dialogs.append(d.type)
  if d.type=='beforeunload':d.accept()
  else:d.dismiss()
 p.on('dialog',native)
 p.goto(origin+'/');route_projects(p)
 before=snapshot();assert before['integrity']=='ok' and not before['fk']
 name='DQA 101 rollback synthetic'
 # Genuine SQLite fault after workspace-row update, before index commit; only a disposable DB.
 with sqlite3.connect(db) as q:
  q.execute("CREATE TRIGGER dqa101_abort BEFORE INSERT ON PB_Project WHEN NEW.Name='DQA 101 rollback synthetic' BEGIN SELECT RAISE(ABORT,'DQA101_SYNTHETIC_ATOMIC_FAILURE'); END;")
  q.commit()
 with p.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/workspace')) as response:add(p,name)
 assert response.value.status==503,response.value.status
 expect(p.locator('[data-pb-storage-state=recovery]')).to_be_visible(timeout=15000)
 alerts=p.locator('[role=alert],.ant-notification-notice,.ant-message-notice').all_inner_texts()
 after=snapshot();assert after==before,'transaction left changes after index fault'
 assert any('WRITE_UNCERTAIN' in a for a in alerts) and not any(re.search(r'[\u0600-\u06ff]',a) for a in alerts),alerts
 p.screenshot(path=str(out/'sqlite-index-fault.png'))
 with sqlite3.connect(db) as q:
  q.execute('DROP TRIGGER dqa101_abort');q.commit()
 p.reload();route_projects(p);expect(p.get_by_role('button',name=name,exact=True)).to_have_count(0);assert snapshot()==before
 with p.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/api/v1/workspace')) as response:add(p,name)
 assert response.value.status==200,response.value.status
 expect(p.locator('[data-pb-storage-state=saved]')).to_be_visible()
 expect(p.get_by_role('button',name=name,exact=True)).to_be_visible()
 success=snapshot()
 assert success['rev']==before['rev']+1 and len(success['tables']['PB_Project'])==len(before['tables']['PB_Project'])+1
 assert sum(row['Name']==name for row in success['tables']['PB_Project'])==1 and success['integrity']=='ok' and not success['fk']
 p.screenshot(path=str(out/'retry-success.png'))
 assert not errors and all(x=='beforeunload' for x in dialogs)
 proof={'task':'DQA-101 partial','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','transactionSource':'server/PortfolioSqlStore.cs:266-304 updates workspace, relational projection, assets, receipt and then commit','fault':'SQLite BEFORE INSERT on synthetic targeted project; RAISE(ABORT) after workspace update and before relational index commits','baselineRevision':before['rev'],'failedRevision':after['rev'],'retryRevision':success['rev'],'baselineDigest':before['hash'],'failedDigest':after['hash'],'successDigest':success['hash'],'fullTableDataExactAfterFault':True,'sqliteIntegrity':success['integrity'],'foreignKeyViolations':0,'APIStatuses':[503,200],'alerts':alerts,'browser':b.version,'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa101-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));print(json.dumps(proof,ensure_ascii=False),flush=True);b.close()
