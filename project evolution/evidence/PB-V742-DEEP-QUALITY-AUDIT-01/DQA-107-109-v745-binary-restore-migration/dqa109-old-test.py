import os,json,sqlite3,hashlib,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19236' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  return {'schema':q.execute('pragma user_version').fetchone()[0],'rev':q.execute('select Revision from PB_Workspace').fetchone()[0],'digest':hashlib.sha256('\n'.join(q.iterdump()).encode()).hexdigest(),'integrity':q.execute('pragma integrity_check').fetchone()[0]}
before=snapshot();assert before['schema']==2
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 health=c.request.get(origin+'/api/v1/health');read=c.request.get(origin+'/api/v1/workspace')
 assert health.status==503 and read.status==503,(health.status,read.status)
 p=c.new_page();p.goto(origin+'/');expect(p.get_by_text('V745',exact=True).first).to_be_visible(timeout=15000)
 expect(p.locator('[data-pb-storage-state=recovery]')).to_be_visible(timeout=15000)
 assert snapshot()==before
 p.screenshot(path=str(out/'unsupported-schema-recovery.png'))
 proof={'task':'DQA-109 unsupported older identity guard','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','scope':'Synthetic copy of schema3 content with schema version flag deliberately changed to 2, unsupported version must fail closed; not an original historical schema2 migration fixture.','healthStatus':health.status,'workspaceReadStatus':read.status,'noMutation':True,'before':before,'after':snapshot(),'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'unsupported-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True);b.close()
