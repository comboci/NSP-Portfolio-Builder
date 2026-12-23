import os,json,sqlite3,hashlib,time,copy
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19210' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
def snapshot():
 with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as q:
  q.row_factory=sqlite3.Row
  names=[r[0] for r in q.execute("select name from sqlite_master where type='table' order by name")]
  tables={name:[dict(row) for row in q.execute('select * from "'+name+'" order by rowid')] for name in names}
  return {'rev':tables['PB_Workspace'][0]['Revision'],'tables':tables,'hash':hashlib.sha256(json.dumps(tables,sort_keys=True,ensure_ascii=False).encode()).hexdigest(),'integrity':q.execute('pragma integrity_check').fetchone()[0],'fk':q.execute('pragma foreign_key_check').fetchall(),'schema':q.execute('pragma user_version').fetchone()[0]}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=str(base/'vendors/chromium/usr/lib/chromium/chromium-headless-shell'),args=['--disable-background-networking'])
 c=b.new_context(viewport={'width':1366,'height':768})
 c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
 p=c.new_page();p.goto(origin+'/');p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.locator('body')).to_contain_text('V744')
 raw=c.request.get(origin+'/api/v1/workspace');assert raw.status==200;data=raw.json();rev=data['revision'];before=snapshot()
 assert before['schema']==3 and 'PB_OperationReceipt' not in before['tables']
 req={'expectedRevision':rev,'payload':data['payload'],'diskOperation':'DQA109-synthetic-receipt'}
 headers={'Content-Type':'application/json','X-NSP-Write':'1'}
 def send(d):return c.request.put(origin+'/api/v1/workspace',data=json.dumps(d),headers=headers)
 # Existing schema 3 without additive receipts: real storage endpoint creates receipt under transaction.
 resp=send(req);assert resp.status==200 and resp.json()['revision']==rev+1,(resp.status,resp.text())
 after=snapshot();assert after['schema']==3 and after['rev']==rev+1 and after['integrity']=='ok' and not after['fk']
 receipts=after['tables']['PB_OperationReceipt'];assert len(receipts)==1 and receipts[0]['OperationId']==req['diskOperation'] and receipts[0]['BaseRevision']==rev and receipts[0]['CommittedRevision']==rev+1
 # Exact authored document content, asset associations, backups and relational keys preserved.
 assert json.loads(before['tables']['PB_Workspace'][0]['Payload'])==json.loads(after['tables']['PB_Workspace'][0]['Payload'])
 for name in ['PB_Portfolio','PB_Page','PB_Asset','PB_ProjectAsset','PB_Backup','PB_Schema']:
  assert before['tables'][name]==after['tables'][name],name
 assert [{k:v for k,v in x.items() if k!='UpdatedAtUtc'} for x in before['tables']['PB_Project']]==[{k:v for k,v in x.items() if k!='UpdatedAtUtc'} for x in after['tables']['PB_Project']]
 replay=send(req);assert replay.status==200 and replay.json()['revision']==rev+1 and snapshot()==after
 conflict=send({**req,'expectedRevision':rev+1});assert conflict.status==409 and snapshot()==after
 p.reload();p.locator('[data-pb-storage-state=saved]').wait_for();assert snapshot()==after
 p.screenshot(path=str(out/'schema3-additive-receipt.png'))
 proof={'task':'DQA-109 partial','version':'V744','sourceSha':'a1fc71701521ab7d338f9ab3e33c5ed0c01eb015','scope':'Existing synthetic schema3 from offline recovery with no receipt table. Actual application API adds receipt transactionally, exact replay is idempotent and changed request conflicts. No cross-version unsupported schema migration claim.','beforeRevision':rev,'newRevision':rev+1,'schemaBefore':3,'schemaAfter':3,'receiptTableBefore':False,'receiptTableAfter':True,'exactReplayStatus':replay.status,'conflictingReuseStatus':conflict.status,'samePageAndPortfolioAndAssetAndBackupRows':True,'sqliteIntegrity':after['integrity'],'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa109-proof.json').write_text(json.dumps(proof,indent=2));print(json.dumps(proof),flush=True);b.close()
