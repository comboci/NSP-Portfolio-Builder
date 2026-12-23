import os,json,sqlite3,hashlib,time,copy
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=Path(os.environ['base']);out=Path(__file__).parent
origin=os.environ['PB_LOOPBACK_ORIGIN'].rstrip('/');db=Path(os.environ['PB_TEST_SQLITE']).resolve()
assert origin=='http://127.0.0.1:19200' and db.is_relative_to(Path(os.environ["HOME"]).parent.resolve())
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
 p=c.new_page();p.goto(origin+'/');p.locator('[data-pb-storage-state=saved]').wait_for();expect(p.locator('body')).to_contain_text('V744')
 raw=c.request.get(origin+'/api/v1/workspace');assert raw.status==200
 data=raw.json();rev=data['revision'];payload=json.loads(data['payload']);before=snapshot();assert rev==before['rev']
 # All requests are to the real application API with correctly formed transport headers.
 headers={'Content-Type':'application/json','X-NSP-Write':'1'}
 scenarios=[('malformed_envelope','{',400),('non_json_content_type','not json',415),('null_envelope','null',400),('invalid_payload',{'expectedRevision':rev,'payload':'{'},400),('wrong_revision',{'expectedRevision':-1,'payload':data['payload']},400),('non_object_payload',{'expectedRevision':rev,'payload':'[]'},400),('duplicate_root_property',{'expectedRevision':rev,'payload':data['payload'][:-1]+',"activeWorkspaceId":"other"}'},400)]
 # Verify ID constraints and shape validation using current real workspace.
 bad=copy.deepcopy(payload);bad['activeWorkspaceId']='bad\x01id';scenarios.append(('control_character_id',{'expectedRevision':rev,'payload':json.dumps(bad)},400))
 bad=copy.deepcopy(payload);bad['portfolios']='not-an-array';scenarios.append(('wrong_portfolios_type',{'expectedRevision':rev,'payload':json.dumps(bad)},400))
 bad=copy.deepcopy(payload)
 if bad.get('portfolios'):
  bad['portfolios'].append(copy.deepcopy(bad['portfolios'][0]));scenarios.append(('duplicate_portfolio_id',{'expectedRevision':rev,'payload':json.dumps(bad)},400))
 cases=[]
 for name,body,want in scenarios:
  hdr=dict(headers)
  if name=='non_json_content_type':hdr['Content-Type']='text/plain'
  resp=c.request.put(origin+'/api/v1/workspace',data=body if isinstance(body,str) else json.dumps(body),headers=hdr)
  result={'case':name,'expected':want,'status':resp.status,'body':resp.text()[:400],'unchanged':snapshot()==before}
  print(json.dumps(result,ensure_ascii=False),flush=True);cases.append(result)
  assert result['status']==want and result['unchanged'],result
 # GET and real UI reload after rejected inputs; no hidden workspace write.
 p.reload();p.locator('[data-pb-storage-state=saved]').wait_for();assert snapshot()==before
 p.screenshot(path=str(out/'workspace-after-malformed.png'))
 proof={'task':'DQA-106 partial','version':'V744','sourceSha':'a1fc71701521ab7d338f9ab3e33c5ed0c01eb015','cases':cases,'sqliteExact':True,'sqliteIntegrity':before['integrity'],'foreignKeyViolations':len(before['fk']),'baselineRevision':rev,'digest':before['hash'],'photos':{x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('*.png')}}
 (out/'dqa106-proof.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2));b.close()
