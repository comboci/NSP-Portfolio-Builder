import json,pathlib,collections
p=pathlib.Path('rerun-v817-retention-mixed-controlled')
def read_heap(f):
 data=json.load(open(f));meta=data['snapshot']['meta'];fields=meta['node_fields'];stride=len(fields);ni=fields.index('name');si=fields.index('self_size');ti=fields.index('type');types=meta['node_types'][ti];strings=data['strings'];nodes=data['nodes'];counts=collections.Counter();sizes=collections.Counter()
 for i in range(0,len(nodes),stride):
  key=types[nodes[i+ti]]+':'+strings[nodes[i+ni]];counts[key]+=1;sizes[key]+=nodes[i+si]
 return counts,sizes
a,b=read_heap(p/'heap-4.heapsnapshot');c,d=read_heap(p/'heap-16.heapsnapshot')
delta=[{'node':k,'countDelta':c.get(k,0)-a.get(k,0),'sizeDelta':d.get(k,0)-b.get(k,0)} for k in set(a)|set(c)];delta.sort(key=lambda x:x['sizeDelta'],reverse=True)
result={'scope':'Shallow heap snapshot deltas; not a dominator graph or proof of root cause. Matched context post-GC.','topSize':delta[:100],'topCount':sorted(delta,key=lambda x:x['countDelta'],reverse=True)[:100]}
(p/'heap-delta.json').write_text(json.dumps(result,indent=2));print(json.dumps(result['topSize'][:20],indent=2))
