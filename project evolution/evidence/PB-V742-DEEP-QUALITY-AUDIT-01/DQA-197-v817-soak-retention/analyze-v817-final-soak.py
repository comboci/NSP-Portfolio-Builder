import json,statistics,pathlib,collections
d=pathlib.Path('rerun-v817-continuous-soak-resume4')
rows=[json.loads(l) for l in (d/'mixed-simulation-sequences.jsonl').read_text().splitlines()]
metrics=json.loads((d/'mixed-simulation-metrics.json').read_text())
assert [r['seed'] for r in rows]==list(range(819109,819109+len(rows)))
assert all(r['version']=='V817' and r['invariant'] and r['protectedOtherPage'] and r['completedOperations']==len(r['actions']) for r in rows)
assert all(not m['forcedGC'] for m in metrics)
assert not any(a['action']=='reload' for r in rows for a in r['actions'])
summary_file=d/'mixed-simulation-summary.json'
summary=json.loads(summary_file.read_text()) if summary_file.exists() else None
if summary:
 assert summary['elapsedSeconds']>=3600 and summary['sequences']==len(rows) and summary['sqliteIntegrity']=='ok' and summary['forcedGC'] is False and summary['reloads']==0
 assert not summary['pageErrors'] and not summary['nativeDialogs']
 assert summary['operations']==sum(r['completedOperations'] for r in rows)
def series(f):
 raw=[(r['elapsedSeconds'],f(r)) for r in metrics];raw=[(t,x) for t,x in raw if x is not None]
 if not raw:return None
 early=[v for t,v in raw if 300<=t<=900]
 late=[v for t,v in raw if t>=raw[-1][0]-600 and t>=300]
 return dict(samples=len(raw),first=raw[0],last=raw[-1],min=min(v for _,v in raw),max=max(v for _,v in raw),earlyWindowMedian=statistics.median(early) if early else None,lateWindowMedian=statistics.median(late) if late else None,earlySamples=len(early),lateSamples=len(late))
def rss(m,kind):
 values=[p['rssKiB'] for p in m['processes'] if p['type']==kind and p.get('rssKiB') is not None]
 return sum(values) if values else None
report=dict(version='V817',sourceSHA='78fa456eac8cfb4350c1777a4aad46f5c69038e7',completed=bool(summary),sequences=len(rows),operations=sum(r['completedOperations'] for r in rows),elapsedSeconds=rows[-1]['elapsedSeconds'],forcedGC=False,reloads=0,sqliteIntegrity=summary['sqliteIntegrity'] if summary else 'NOT_RUN_FINAL',actionCounts=dict(collections.Counter(a['action'] for r in rows for a in r['actions'])),rawMetrics={k:series(f) for k,f in {'jsUsedBytes':lambda m:m['heapRaw']['usedSize'],'embedderUsedBytes':lambda m:m['heapRaw'].get('embedderHeapUsedSize'),'backingStorageBytes':lambda m:m['heapRaw'].get('backingStorageSize'),'nodes':lambda m:m['nodes'],'documents':lambda m:m['documents'],'listeners':lambda m:m['listeners'],'rendererRSSKiB':lambda m:rss(m,'renderer'),'browserRSSKiB':lambda m:rss(m,'browser')}.items()},scope='Raw samples at comparable saved checkpoints, ordinary GC. Warm-up excluded from early/late medians. If intervals overlap, no independent comparison. RSS growth is not proof of retained JS leak; use separate controlled retention investigation if trend significant. No physical or production test.')
print(json.dumps(report,indent=2))
