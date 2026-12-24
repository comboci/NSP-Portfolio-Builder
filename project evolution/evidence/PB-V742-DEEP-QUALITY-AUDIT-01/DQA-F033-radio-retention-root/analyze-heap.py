import gzip,json,collections,array,sys
from pathlib import Path
path=Path(sys.argv[1])
with gzip.open(path,'rt') as f: d=json.load(f)
meta=d['snapshot']['meta']; nf=meta['node_fields']; nt=meta['node_types'][0]; ef=meta['edge_fields']; et=meta['edge_types'][0]; nodes=d['nodes'];edges=d['edges']; strings=d['strings']; stride=len(nf); step=len(ef); count=len(nodes)//stride
nidx={x:i for i,x in enumerate(nf)};eidx={x:i for i,x in enumerate(ef)}
def value(i,k):return nodes[i*stride+nidx[k]]
def name(i):return strings[value(i,'name')]
def kind(i):return nt[value(i,'type')]
def edge_label(e):
 typ=et[edges[e+eidx['type']]];val=edges[e+eidx['name_or_index']]
 return (typ,str(val) if typ in ['element','hidden'] else strings[val])
offsets=array.array('I',[0]);acc=0
for i in range(count):
 acc+=value(i,'edge_count')*step;offsets.append(acc)
assert acc==len(edges)
# Shortest forward paths from synthetic roots, omitting weak links.
prev=array.array('i',[-1])*count; via=array.array('i',[-1])*count;queue=collections.deque([0]);prev[0]=0
while queue:
 i=queue.popleft()
 for e in range(offsets[i],offsets[i+1],step):
  if et[edges[e+eidx['type']]]=='weak':continue
  to=edges[e+eidx['to_node']]//stride
  if prev[to]!=-1:continue
  prev[to]=i;via[to]=e;queue.append(to)
def safe(i):
 n=name(i);k=kind(i)
 if k in ['string','concatenated string','sliced string','number','bigint','symbol']:return k
 return (n[:120],k)
def getpath(i):
 out=[]
 for _ in range(45):
  if i<0 or prev[i]<0:break
  if i==0:out.append({'node':safe(i)});break
  out.append({'node':safe(i),'incoming':edge_label(via[i])});i=prev[i]
 return list(reversed(out))
print('node fields',nf,'graph nodes',count,'edges',len(edges)//step)
if 'detachedness' not in nidx:raise SystemExit('No detachedness metadata')
groups=collections.defaultdict(list)
for i in range(count):
 if value(i,'detachedness')==2:groups[(kind(i),name(i)[:100])].append(i)
print('detached',sum(len(xs) for xs in groups.values()),'types',len(groups))
for k,x in sorted(groups.items(), key=lambda y:-len(y[1]))[:20]:print(k,len(x))
for k,x in sorted(groups.items(),key=lambda y:-len(y[1]))[:8]:
 print('GROUP',k)
 for i in [x[0],x[len(x)//2],x[-1]]:print(json.dumps(getpath(i),ensure_ascii=False))
