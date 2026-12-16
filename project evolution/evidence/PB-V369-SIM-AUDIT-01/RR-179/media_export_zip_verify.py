"""Verify actual portable project ZIP has every applicable byte and no extra scope material."""
import hashlib
import json
import re
import sys
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

out=Path(sys.argv[1])
m=json.loads((out/'results.json').read_bytes())
want=m['expected']
f=out/'actual-exported-project.zip'
assert hashlib.sha256(f.read_bytes()).hexdigest()==m['export']['sha256']
with ZipFile(f) as z:
    assert z.testzip() is None
    names=z.namelist()
    assert len(names)==len(set(names))
    for name in names:
        p=PurePosixPath(name)
        assert not p.is_absolute() and '\\' not in name and '..' not in p.parts
    manifests=[x for x in names if x.startswith('project file/') and x.endswith('/project.json')]
    assert len(manifests)==1
    payload=json.loads(z.read(manifests[0]))
    assert payload['kind']=='NSP-Project-Backup' and payload['schemaVersion']==2
    assert payload['project']['workspaceId']==want['workspaceId']
    assert payload['manifest']['format']=='NSP-Repository-Project'
    assert payload['manifest']['relativeImageRoot']=='../../Image/'
    assert payload['manifest']['imageCount']==len(names)-1
    allImages=[*payload['project']['data']['imageLibrary'],*payload['publicImages']]
    assetIDs=sorted(x['id'] for x in allImages)
    assert assetIDs==want['expectedProjectAssetIds'] and not set(assetIDs)&set(want['unreferencedGlobalIds'])
    assert not payload['publicImages']
    entries={}
    for x in allImages:
        assert x['path'].startswith('../../Image/') and 'src' not in x and 'thumbnail' not in x
        k=x['path'][6:]
        assert k.startswith('Image/') and k in names
        raw=z.read(k)
        sha=hashlib.sha256(raw).hexdigest()
        assert 'nsp-'+sha+'.' in k and x['size']==len(raw)
        entries[x['id']]={'name':k,'sha256':sha,'bytes':len(raw)}
    assert {v['name'] for v in entries.values()}==set(names)-set(manifests)
    target=entries[want['assetId']]
    assert (target['sha256'],target['bytes'])==(want['sourceHash'],want['sourceBytes'])
    assert target['name'].endswith('.png') and want['sourceType']=='image/png'
    objects=[o for p in payload['project']['data']['portfolios'] for q in p['pages'] for o in q.get('visualObjects',[])]
    assert next(x for x in objects if x['id']==want['objectId'])['assetId']==want['assetId']
    def visit(value):
        if isinstance(value,dict):
            assert not (set(k.casefold() for k in value)&{'password','credential','credentials','connectionstring','secretkey','usersecret','authcookie','accesstoken'})
            return [x for k in value.values() for x in visit(k)]
        if isinstance(value,list): return [x for k in value for x in visit(k)]
        if isinstance(value,str): return [value]
        return []
    strings=visit(payload)
    assert not set(strings)&set(want['unrelatedWorkspaceIds'])
    proof={'ZIPCRC':'ok','allMembers':names,'manifest':payload['manifest'],'exactPrivateAssets':entries,'boundOriginal':target,'unrelatedProjects':0,'publicAssetsIncluded':0,'credentialKeys':0}
    if m.get('download'):
        original=(out/'downloaded-original.png').read_bytes()
        assert original==z.read(target['name'])
        proof['originalDownloadMatchesZIP']=True
    (out/'zip-verification.json').write_text(json.dumps(proof,indent=2)+'\n')
    print(json.dumps(proof))
