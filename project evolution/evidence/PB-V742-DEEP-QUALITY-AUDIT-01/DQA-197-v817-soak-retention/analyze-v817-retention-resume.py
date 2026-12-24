"""Analyze the separate controlled post-GC lane; this is not an uninterrupted soak."""
from pathlib import Path
import json,statistics,collections
d=Path('rerun-v817-retention-resume')
rows=[json.loads(l) for l in (d/'mixed-simulation-sequences.jsonl').read_text().splitlines()]
metrics=json.loads((d/'mixed-simulation-metrics.json').read_text())
assert [r['seed'] for r in rows]==list(range(820002,820002+len(rows)))
assert all(r['version']=='V817' and r['invariant'] and r['protectedOtherPage'] and r['completedOperations']==len(r['actions']) for r in rows)
assert not any(a['action']=='reload' for r in rows for a in r['actions'])
assert all('heapRetained' in m and 'heapRaw' in m and 'locale' in m for m in metrics)
summary_file=d/'mixed-simulation-summary.json'
summary=json.loads(summary_file.read_text()) if summary_file.exists() else None
if summary:
 assert summary['version']=='V817' and summary['start']==820002 and summary['sequences']==24 and len(rows)==24
 assert not summary['pageErrors'] and not summary['nativeDialogs'] and summary['sqliteIntegrity']=='ok' and summary['forcedGC'] is True and summary['reloads']==0
 assert summary['operations']==sum(r['completedOperations'] for r in rows)
 assert len(metrics)==7
def distribution(v):
 return dict(count=len(v),values=v,min=min(v),max=max(v),first=v[0],last=v[-1],median=statistics.median(v),postWarmupFirst=v[1] if len(v)>1 else None)
groups=collections.defaultdict(list)
for m in metrics:groups[(m['locale'],tuple(sorted(m['visiblePanels'])),m['objectCount'],m['protectedObjectCount'])].append(m['seed'])
report=dict(version='V817',sourceSHA='78fa456eac8cfb4350c1777a4aad46f5c69038e7',completed=bool(summary),sequences=len(rows),operations=sum(r['completedOperations'] for r in rows),elapsedSeconds=rows[-1]['elapsedSeconds'],sampleContextGroups=[{'locale':k[0],'visiblePanels':k[1],'objects':k[2],'protectedObjects':k[3],'seeds':v} for k,v in groups.items()],retained={k:distribution([f(m) for m in metrics]) for k,f in {'nodes':lambda m:m['nodes'],'documents':lambda m:m['documents'],'listeners':lambda m:m['listeners'],'jsUsedBytes':lambda m:m['heapRetained']['usedSize'],'embedderUsedBytes':lambda m:m['heapRetained']['embedderHeapUsedSize'],'backingStorageBytes':lambda m:m['heapRetained']['backingStorageSize']}.items()},scope='Two forced GC requests per sample; compare only comparable context or explain differences. Do not equate retained memory growth with proof of leak; normal GC soak separate. No final release assertion.')
print(json.dumps(report,indent=2))
