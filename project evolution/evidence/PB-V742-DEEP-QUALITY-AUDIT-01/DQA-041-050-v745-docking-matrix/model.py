import itertools,json
from pathlib import Path
names=['properties','layers','history','toolbox','pages']
classes=['hidden','left-pinned','left-auto','right-pinned','right-auto']
def inventory(ids):
 for state in itertools.product(classes,repeat=len(ids)):
  p=dict(zip(ids,state));l=[i for i in ids if p[i]=='left-pinned'];r=[i for i in ids if p[i]=='right-pinned'];a=[i for i in ids if p[i].endswith('-auto')]
  for left,right,fly in itertools.product(l or [None],r or [None],[None]+a):
   yield {'panels':p,'leftActive':left,'rightActive':right,'flyout':fly}
models={k:list(inventory(ids)) for k,ids in [('populated',names),('base',names[:-1]),('empty',['pages'])]}
assert [len(x) for x in models.values()]==[14233,2117,7]
pairwise=[dict(zip(names,[classes[x] for x in [a,b,(a+b)%5,(a+2*b)%5,(a+3*b)%5]])) for a,b in itertools.product(range(5),repeat=2)]
assert all(len({(p[a],p[b]) for p in pairwise})==25 for a,b in itertools.combinations(names,2))
r={'sourceSha':'8f8b9d9522d45d8ab61d8f449c77f54409a587e8','states':models,'pairwise':pairwise,'excluded':['Second flyout globally unsupported; hidden panel retains pin/side preference but one visual state; only one active pinned pane per side; contexts without inspector have Pages only or four panels; stale active ID on empty side not visible.'],'scope':'Abstract candidate model, not proven reachable or executed.'}
Path(__file__).with_name('model.json').write_text(json.dumps(r,separators=(',',':'))+'\n')
print({k:len(v) for k,v in models.items()},'pairwise',len(pairwise))
