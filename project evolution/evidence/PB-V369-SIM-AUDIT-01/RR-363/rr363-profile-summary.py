import collections,json,math,pathlib,statistics,sys
o=pathlib.Path(sys.argv[1])
names=['small-verified-1','large-verified-1','small-profile-2','large-profile-2']
rs=[json.loads((o/n/'results.json').read_bytes()) for n in names]
assert all(x['status']=='PASS' and x['httpReceived']==200 and x['allUneditedSqlitePageRowsExact'] and x['editedPageObjectsExact'] for x in rs)
for k in ('productAssemblySha256','chromiumSha256','version','saveTestPageId'):
 assert len({x[k] for x in rs})==1
groups={43:[x for x in rs if x['target']==43],120:[x for x in rs if x['target']==120]}
for group in groups.values():
 assert len(group)==2 and group[0]['fixtureSha256']==group[1]['fixtureSha256']
 assert [bool(x['cpuProfile']) for x in group]==[False,True]
assert groups[43][0]['fixtureSha256']!=groups[120][0]['fixtureSha256']
summary=[]
for n,x in zip(names,rs,strict=True):
 d=x['durationsMs'];assert all(k in d and d[k]>=0 for k in ('firstUsefulEditor','lastActionable','clickToPut','putToAck','ackToVisible','visibleToSqlite'))
 metrics=x['metrics']['editorLast']; after=x['metrics']['afterSave']
 stages=x['stepEpochMs']; long=x['longTasks']
 def classify(t0,t1):
  xs=[ms for time,ms in long if t0<=time<=t1]
  return {'samples':len(xs),'over50msTotalMs':round(sum(xs),2),'maxMs':max(xs) if xs else None}
 summary.append(dict(run=n,target=x['target'],instrumented=x['cpuProfile'],version=x['version'],browserFirstPage=x['firstUsefulEditorWitness']['id'],savePage=x['saveTestPageId'],sizes=dict(rawPayloadChars=x['nativePayloadLength'],objects=x['authoredObjectCount'],ordinarySavePutBytes=x['putBodyBytes']),host=[x['hostBegin']['load'],x['hostEnd']['load']],durationsMs=d,chromium=dict(editorNodes=metrics['Nodes'],editorListeners=metrics['JSEventListeners'],editorHeapBytes=metrics['JSHeapUsedSize'],afterSaveNodes=after['Nodes'],afterSaveHeapBytes=after['JSHeapUsedSize']),longTasks={'editorToLast':classify(stages['editorOpenDispatch'],stages['lastPageActiveAndActionableObserved']),'clickToVisible':classify(stages['actualBrowserClick'],stages['visibleSavedReceiptObserved'])},receipt=x['httpReceived'],sqliteRevision=x['durableRevision']))
results=dict(status='PASS',commit='3920df07af12b16a0040f3ab676c95d7ebfcad6d',tree='f0fc5410fca99365076403d865a7920cb4b3da53',productAssemblySha256=rs[0]['productAssemblySha256'],chromiumSha256=rs[0]['chromiumSha256'],realFixtureHashes={k:g[0]['fixtureSha256'] for k,g in groups.items()},repeats=summary,limitation='One unprofiled and one sampled profile run per size are evidence, not distributions, SLA, or production causation; observation by browser locator/checkpoint is not an instrumented pixel-level first paint.')
print(json.dumps(results,indent=2))
