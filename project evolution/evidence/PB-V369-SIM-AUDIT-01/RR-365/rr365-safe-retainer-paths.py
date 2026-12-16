"""Produce only structural class/edge witnesses from a private synthetic V8 heap."""
import collections,gzip,json,re,sys
from array import array
from pathlib import Path
p=Path(sys.argv[1]); data=json.load(gzip.open(p,'rt')); meta=data['snapshot']['meta'];nf=meta['node_fields'];ef=meta['edge_fields'];nodes=data['nodes'];edges=data['edges'];strings=data['strings']; ns=len(nf);es=len(ef);n=len(nodes)//ns
ofs={k:nf.index(k) for k in nf}; off={k:ef.index(k) for k in ef}
nt=meta['node_types'][ofs['type']];et=meta['edge_types'][off['type']]
def node(i):
 b=i*ns; return nt[nodes[b+ofs['type']]],strings[nodes[b+ofs['name']]]
def skin(s):
 if s.startswith('Detached '):
  s=s[len('Detached '):]
 m=re.match(r'<([A-Za-z0-9-]+)',s)
 if m:return '<'+m[1]+'>'
 if s.startswith('system / '):return s[:45]
 if re.fullmatch(r'[A-Za-z][A-Za-z0-9_ ]{0,75}',s):return s
 if s.startswith('(') and s.endswith(')') and len(s)<42:return s
 return '<value omitted>'
def ekey(j):
 t=et[edges[j+off['type']]];s=edges[j+off['name_or_index']]
 return t,s if t in ('element','hidden') else skin(strings[s])
# Backward adjacency without Python per-edge object copies.
head=array('i',[-1])*n; nxt=array('i'); parent=array('i'); ed=array('i'); pos=0
for i in range(n):
 c=nodes[i*ns+ofs['edge_count']]
 for j in range(pos,pos+c*es,es):
  t=et[edges[j+off['type']]]
  if t=='weak':continue
  to=edges[j+off['to_node']]//ns
  parent.append(i);ed.append(j);nxt.append(head[to]);head[to]=len(parent)-1
 pos+=c*es
detached=[];byType=collections.Counter();byName=collections.Counter();interesting=[]
for i in range(n):
 t,name=node(i)
 det=(nodes[i*ns+ofs['detachedness']]==2) if 'detachedness' in ofs else False
 if name.startswith('Detached '):det=True
 if det:
  detached.append(i);byType[t]+=1;byName[skin(name)]+=1
 if det and ('HTMLDivElement' in name or '<div' in name or 'HTMLSpanElement' in name or '<section' in name or 'HTMLButtonElement' in name):
  interesting.append(i)
# Keep shortest strong-edge paths into GC/scope roots; do not treat WeakMap
# bindings as ownership. Structural names only are eligible for reporting.
def parents(i):
 j=head[i];i0=0
 while j!=-1 and i0<220:
  start=parent[j]; e=ekey(ed[j]);typ,name=node(start)
  if typ=='object' and name in ('WeakMap','WeakSet','WeakRef','FinalizationRegistry'):
   j=nxt[j];i0+=1;continue
  yield start,e,typ,name
  j=nxt[j];i0+=1
def roots(target):
 q=collections.deque([(target,[])]);seen={target};chains=[]; owners=[]; ownerKeys=set()
 direct=[(t,skin(n),e[0],e[1]) for _,e,t,n in parents(target)]
 while q and len(seen)<30000 and len(chains)<3:
  v,path=q.popleft()
  if len(path)>=34:continue
  for parent,e,t,nm in parents(v):
   if parent in seen:continue
   seen.add(parent);new=path+[(t,skin(nm),e[0],e[1])]
   if t in ('closure','object','array') and (t,nm) not in ownerKeys and len(owners)<11:
    ownerKeys.add((t,nm));owners.append(new)
   if t=='synthetic' or (t=='object' and nm.startswith('Window ')):
    chains.append(new)
   else:q.append((parent,new))
 return dict(roots=chains,intermediateJsPaths=owners,directNativeEdges=direct[:12],visited=len(seen))
stride=max(1,len(interesting)//34)
chosen=interesting[::stride][:34]
if not chosen:chosen=detached[::max(1,len(detached)//30)][:30]
samples=[]
for i in chosen:
 typ,name=node(i);chains=roots(i)
 samples.append({'nodeType':typ,'nodeName':skin(name),**chains})
out=dict(status='MEASURED',heapNodeCount=n,edgeCount=len(edges)//es,includesDetachedness='detachedness' in ofs,detachedCount=len(detached),detachedNodeTypes=dict(byType),detachedNodeNames=byName.most_common(32),samples=samples,caveat='Structural paths exclude weak edges and explicitly exclude WeakMap/WeakRef/weak ownership objects; some native ephemeron and debugger semantics may still narrow confidence. Raw heap stayed on isolated computer and is not uploaded or committed.')
print(json.dumps(out,indent=2))
