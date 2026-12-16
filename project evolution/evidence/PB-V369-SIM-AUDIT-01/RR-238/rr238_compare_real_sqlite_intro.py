"""Prove persisted authored intro equivalence and verify any rebound photo hashes."""
import hashlib, json, pathlib, sqlite3, sys
pid='00d2d507-b184-526d-8a43-5cfede83264e'
def read(path):
    path=pathlib.Path(path).resolve()
    assert 'pb-v369-sim-audit-01.' in str(path) and '/data/rr238-' in str(path)
    cn=sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True);rev,payload=cn.execute('SELECT Revision,Payload FROM PB_Workspace').fetchone()
    assert cn.execute('PRAGMA integrity_check').fetchone()==('ok',);assert cn.execute('PRAGMA foreign_key_check').fetchall()==[]
    owner=json.loads(payload); cn.close()
    doc=next(p for x in [owner]+[w['data'] for w in owner['projectWorkspaces']] for p in x['portfolios'] if p['id']==pid)
    assets={x['id']:x for x in owner.get('globalImageLibrary',[])}
    return rev,doc,assets
v361,old,images0=read(sys.argv[1]);v399,new,images1=read(sys.argv[2])
result={'status':'PASS','actual_isolated_sqlite_revisions':[v361,v399],'pages':[],'photo_remaps':[]}
for a,b in zip(old['pages'][:3],new['pages'][:3],strict=True):
    assert {k:v for k,v in a.items() if k!='visualObjects'} == {k:v for k,v in b.items() if k!='visualObjects'}
    for x,y in zip(a['visualObjects'],b['visualObjects'],strict=True):
        if x != y:
            assert x['type']==y['type']=='image'
            assert {k:v for k,v in x.items() if k!='assetId'} == {k:v for k,v in y.items() if k!='assetId'}
            before=images0[x['assetId']]['repositorySource'];after=images1[y['assetId']]['repositorySource']
            assert before==after
            result['photo_remaps'].append({'object_id':x['id'],'original_media_sha256':before['sourceHash'],'served_sha256':before['runtimeHash'],'scope_only_reassigned_asset_identifier':True})
    result['pages'].append({'id':a['id'],'size':a['pageStyleOverrides']['coordinateSpace'],'objects':len(a['visualObjects']),'complete_authored_geometry_text_style_and_order_equal':True})
assert [x['objects'] for x in result['pages']]==[52,149,98] and len(result['photo_remaps'])==3
result['total_intro_objects']=sum(x['objects'] for x in result['pages'])
pathlib.Path(sys.argv[3]).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
