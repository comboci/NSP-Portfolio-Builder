import collections,json,pathlib,statistics,sys
o=pathlib.Path(sys.argv[1])
names=['exact-v400-clean-1','exact-v400-instrumented-2','exact-v400-retainers-3','exact-v400-locators-4','exact-v400-locators-heap','current-v419-locators','current-v419-owner-counters','candidate-v420-focus-weak','candidate-v420-focus-weak-recheck']
rows=[]
for n in names:
 d=json.loads((o/n/'results.json').read_text())
 assert d['status']=='OBSERVED' and d['sameRouteSnapshotUntouched'] and not d['browserWrites'] and not d['browserOfficeReceipts']
 assert d['positiveControl']['refreshStatus']==200 and d['positiveControl']['retainedRoleCount']==4
 ss=[x for x in d['samples'] if x['name'] in ('dashboardBaseline','dashboardReturn')];assert len(ss)==6
 assert {x['connected']['attachedExcludingDocument'] for x in ss}=={220} and all(x['onWire']==0 for x in ss)
 vals=[v['dom']['nodes'] for v in ss];l=[v['dom']['jsEventListeners'] for v in ss]
 detached=[(x.get('detached') or {}).get('rootCount') for x in ss]
 counters=[v['connected'].get('runtimeOwnership') for v in ss]
 rows.append({'run':n,'version':d['version'],'archiveAssemblySha256':d['productAssemblySha256'],'fixtureSha256':d['inputSeedSha256'],'noExplicitHandles':d.get('noRetainedPlaywrightHandles',False),'onReturnDom':vals,'onReturnListeners':l,'onReturnHeapBytes':[v['heapBytes'] for v in ss],'domIncrease':vals[-1]-vals[0],'listenerIncrease':l[-1]-l[0],'cdpDetachedEntryCounts':detached,'attachedDashboardElements':220,'readOnlyRoutePhase':True,'manualPositiveControl':d['positiveControl'],'directRuntimeCountersStable':len({json.dumps(x,sort_keys=True) for x in counters})==1,'directRuntimeCounters':counters[-1]})
base=[x for x in rows if x['version']=='419.0.0']; cand=[x for x in rows if x['version']=='420.0.0'];assert len(base)==len(cand)==2
assert all(x['noExplicitHandles'] for x in base+cand)
assert len({x['fixtureSha256'] for x in rows})==1
assert len({x['archiveAssemblySha256'] for x in base})==len({x['archiveAssemblySha256'] for x in cand})==1
B=statistics.mean(x['domIncrease'] for x in base);C=statistics.mean(x['domIncrease'] for x in cand)
bl=statistics.mean(x['listenerIncrease'] for x in base);cl=statistics.mean(x['listenerIncrease'] for x in cand)
assert C<B and cl<bl and C>0
assert cand[-1]['manualPositiveControl']['explicitImageLoad']['firstHotelRoles']==4
assert cand[-1]['manualPositiveControl']['visibleLoadActionFocus']
print(json.dumps({'status':'PASS_FOR_REPEATED_PARTIAL_EFFECT_ONLY','scope':'Five route-only round trips, forced CDP GC outside time metrics, exact independent historical .NET/Chromium/SQLite and synthetic Office; current A/B uses no retained explicit Playwright ElementHandles','measuredChange':{'V419MeanDOMIncrease':B,'V420MeanDOMIncrease':C,'meanDOMReductionPct':round(100*(B-C)/B,2),'V419MeanListenerIncrease':bl,'V420MeanListenerIncrease':cl,'meanListenerReductionPct':round(100*(bl-cl)/bl,2),'residualUnattributedDOMIncrease':C},'runs':rows},indent=2))
