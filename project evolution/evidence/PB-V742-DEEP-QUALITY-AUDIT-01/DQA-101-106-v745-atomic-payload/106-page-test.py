import os,json,sqlite3,hashlib,time,copy
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19230' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  q.row_factory=sqlite3.Row
  names=[r[0] for r in q.execute("select name from sqlite_master where type='table' order by name")]
  tables={name:[dict(row) for row in q.execute('select * from "'+name+'" order by rowid')] for name in names}
  return {'rev':tables['PB_Workspace'][0]['Revision'],'tables':tables,'hash':hashlib.sha256(json.dumps(tables,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),'integrity':q.execute('pragma integrity_check').fetchone()[0],'fk':q.execute('pragma foreign_key_check').fetchall()}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.goto(origin+'/');p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.locator('body')).to_contain_text('V745')
 before=snapshot();row=next(r for r in before['tables']['PB_Page'] if r['PagePayload']);page=json.loads(row['PagePayload']);rev=before['rev']
 base={'projectId':row['ProjectId'],'portfolioId':row['PortfolioId'],'pageId':row['Id'],'expectedRevision':rev,'payload':row['PagePayload']}
 def changed(**kw):return {**base,**kw}
 bad=copy.deepcopy(page);bad['id']='other'
 cases=[('malformed_json',changed(payload='{'),400),('non_object',changed(payload='[]'),400),('empty_payload',changed(payload=''),400),('mismatched_page_identity',changed(payload=json.dumps(bad)),400),('wrong_project',changed(projectId='wrong-project'),400),('wrong_portfolio',changed(portfolioId='wrong-portfolio'),400),('invalid_scoped_id',changed(pageId='bad\x01page'),400),('invalid_revision',changed(expectedRevision=0),400),('stale_revision',changed(expectedRevision=rev-1),409),('duplicate_page_property',changed(payload=base['payload'][:-1]+',"id":"other"}'),400)]
 if page.get('visualObjects'):
  bad=copy.deepcopy(page);bad['visualObjects'].append(copy.deepcopy(bad['visualObjects'][0]));cases.append(('duplicate_object_id',changed(payload=json.dumps(bad)),400))
  bad=copy.deepcopy(page);bad['visualObjects']='bad';cases.append(('wrong_objects_collection',changed(payload=json.dumps(bad)),400))
 results=[]
 for name,payload,wanted in cases:
  resp=c.request.put(origin+'/api/v1/pages',data=json.dumps(payload),headers={'X-NSP-Write':'1','Content-Type':'application/json'})
  actual={'case':name,'expected':wanted,'status':resp.status,'body':resp.text()[:400],'allTablesExact':snapshot()==before}
  print(json.dumps(actual,ensure_ascii=False),flush=True);results.append(actual);assert actual['status']==wanted and actual['allTablesExact'],actual
 p.reload();p.locator('[data-pb-storage-state=saved]').wait_for();assert snapshot()==before
 p.screenshot(path=str(out/'page-after-rejected-payloads.png'))
 proof={'task':'DQA-106 page-scoped malformed data','version':'V745','sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','results':results,'revision':rev,'allTableDataUnchanged':True,'integrity':before['integrity'],'foreignKeyViolations':len(before['fk']),'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa106-page-proof.json').write_text(json.dumps(proof,indent=2));b.close()
