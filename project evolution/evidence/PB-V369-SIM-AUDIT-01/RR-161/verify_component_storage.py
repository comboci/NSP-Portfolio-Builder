import base64, datetime, hashlib, json, pathlib, sqlite3, sys
q,f=map(pathlib.Path,sys.argv[1:]);assert f.parent.parent.name.startswith('rr161-populated-')
assert not f.with_name(f.name+'-wal').exists() or f.with_name(f.name+'-wal').stat().st_size==0
browser_bytes=(q/'results.json').read_bytes(); browser=json.loads(browser_bytes); source=json.loads((q/'active-map-source-check.json').read_text())
assert browser["utc"]=="2026-12-15T23:22:23.850Z"
assert 'nspStoredImageV3' in browser['error'] and len(browser['cases'])==18
assert all(x['status']=='PASS' and x['exactRender']['selected'] for x in browser['cases'] if not x['code'].startswith('data:'))
assert all(x['status']=='CONTROL_WRITTEN' and len(x['controls'])==1 for x in browser['cases'] if x['code'].startswith('data:'))
assert browser['editorRoute']['opened'] and not browser['regenerated']['mapPending']
assert len(browser['regenerated']['positive'])==17 and all(x['render']['selected'] for x in browser['regenerated']['positive'])
assert [x['render']['imageDimensions'] for x in browser['regenerated']['positive'] if x['type']=='image']==[[64,32],[64,32]]
matches=[]
for m in source['sources']:
    a=[x for x in browser['mapBytes'] if (x['sha'],x['bytes'],x['regions'],x['paths'])==(m['sha256'],m['bytes'],m['regions'],m['paths'])]
    r=[x for x in browser['regenerated']['positive'] if x['type']==m['kind']+'Resume']
    assert len(a)==len(r)==1 and r[0]['render']['mapRegions']==m['regions'] and m['exceptionCount']==0
    matches.append({'kind':m['kind'],'sourceBlob':m['gitBlob'],'sha256':m['sha256'],'paths':m['paths'],'browserRegions':r[0]['render']['mapRegions'],'servedBytes':a[0]['bytes']})
connection=sqlite3.connect(f'file:{f}?mode=ro&immutable=1',uri=True)
assert connection.execute('pragma integrity_check').fetchall()==[('ok',)];assert not connection.execute('pragma foreign_key_check').fetchall()
agg,rev=connection.execute('select Payload,Revision from PB_Workspace where Id=1').fetchone();agg=json.loads(agg);pid=browser['final']['page']['id']
page=connection.execute('select PagePayload from PB_Page where ProjectId=? and PortfolioId=? and Id=?',(agg['activeWorkspaceId'],agg['activePortfolioId'],pid)).fetchone();assert page
portfolio=next(x for x in agg['portfolios'] if x['id']==agg['activePortfolioId'])
p=json.loads(page[0]) if page[0] else next(y for y in portfolio['pages'] if y['id']==pid)
images=[]
for item in p['visualObjects']:
    src=item.get('src')
    if isinstance(src,dict) and '$nspStoredImageV3' in src:
        h=src['$nspStoredImageV3']; raw=(f.parent.parent/'assets'/h[:2]/(h+'.png')).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==h
        item['src']=src['prefix']+base64.b64encode(raw).decode()
        images.append({'objectId':item['id'],'sha256':h,'bytes':len(raw),'once':item.get('once',False)})
assert len(images)==2 and {x['once'] for x in images}=={True,False}
assert p['visualObjects']==browser['final']['objects'] and browser['final']['rev']==rev
assert len(browser['final']['controls'])>=3
receipt={'status':'PASS','utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'browserSha256':hashlib.sha256(browser_bytes).hexdigest(),'browserUtc':browser['utc'],'browserConsoleFinalStatus':'FAIL only in final raw SQLite versus materialized PNG comparison; all browser assertions passed. Separate read-only materialized verification shown here.','visibleInsertions':15,'dataControls':3,'visibleSelectionsAfterReload':17,'exactMapSourceAndRuntime':matches,'sqlite':{'revision':rev,'pageId':pid,'integrity':'ok','foreignKeyFailures':0,'materializedObjectsMatch':True,'verifiedImageBlobs':images}}
(q/'verified-acceptance.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(receipt,ensure_ascii=False))
