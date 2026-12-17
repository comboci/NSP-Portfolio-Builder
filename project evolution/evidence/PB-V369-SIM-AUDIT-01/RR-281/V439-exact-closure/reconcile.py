import os,subprocess,pathlib,collections,hashlib,json,re,csv,io
r=os.environ['R']; h='346117408e07d9854d801f5ebfdf04b4eb4a507b'; p='bc6e99f4c6d474af5e7533bfa73d852614848e1b'; old='938276969aa045509593f443e5b13cac64dd96c0'; ev='project evolution/evidence/PB-V369-SIM-AUDIT-01/'; L='project evolution/Project-Evolution-V15.1.json'
def git(*x):return subprocess.check_output(['git','-C',r,*x])
def src(f,v=h):return git('show',v+':'+f)
def sha(b):return hashlib.sha256(b).hexdigest()
def j(f):return json.loads(src(f))
def dump(f,d):pathlib.Path(f).write_text(json.dumps(d,indent=2)+'\n')
def refs(v):
 return {k.split('\t',1)[1]:k.split()[2] for k in git('ls-tree','-r',v).decode().splitlines()}
a,b,o=[refs(v) for v in [h,p,old]]
l=src(L)
assert l==pathlib.Path('/workspace/shared/pb-rr280-v439-5febf00/RR280-final-ledger.json').read_bytes()
ledger=json.loads(l); m=ledger['pb_v369_sim_audit_01']; assert m['candidate_commit']==p
T=[x for x in ledger['active_tasks'] if x.get('mission')==m['mission']]
V={t['id']:t for t in T}; original=[f'RR-{i:03}' for i in range(91,291)]; follow=[f'RR-{i:03}' for i in range(291,420)]
assert len(T)==len(V)==329 and set(V)==set(original+follow) and m['ordered_ids']==original+follow and m['follow_up_ids']==follow
states=lambda ids:dict(collections.Counter(V[k]['execution_status'] for k in ids))
edges={k:t['prerequisites'] for k,t in V.items()}
assert all(q in V for targets in edges.values() for q in targets)
def walk(k, path):
 assert k not in path,(k,path)
 return all(walk(x,path|{k}) for x in edges[k])
assert all(walk(k,set()) for k in V)
notpass={k:[q for q in edges[k] if V[q]['execution_status']!='PASS'] for k in V if V[k]['execution_status']!='PASS'}
missing_evidence={k:[x for x in t['evidence'] if x.startswith('project evolution/') and x not in a and not (x.endswith('/') and any(f.startswith(x) for f in a))] for k,t in V.items() if t['execution_status']=='PASS'}
missing_evidence={k:v for k,v in missing_evidence.items() if v}
historical_pre={k:[q for q in edges[k] if V[q]['execution_status']!='PASS'] for k,t in V.items() if t['execution_status']=='PASS'}
historical_pre={k:v for k,v in historical_pre.items() if v}
registered={k:{'status':t['execution_status'],'prerequisites':edges[k],'title':t['title'],'nonpass_prerequisites':notpass.get(k,[]),'evidence_count':len(t['evidence'])} for k,t in V.items() if k in notpass}
dump('ledger-and-gates.json',dict(main=h,tree=git('rev-parse',h+'^{tree}').decode().strip(),ledger_blob=a[L],ledger_sha256=sha(l),native_product=p,ledger_counts=m['execution_summary'],all_counts=states(V),original_counts=states(original),followup_counts=states(follow),no_dependency_cycles=True,gate_clear_but_notpass=[k for k,v in notpass.items() if not v],unfinished=registered,pass_missing_exact_repo_evidence=missing_evidence,pass_no_evidence=[k for k,t in V.items() if t['execution_status']=='PASS' and not t['evidence']],pass_current_parent_notpass=historical_pre))
hist=j(ev+'RR-281/source-closure-matrix.json')
scope=sorted(set().union(*(set(V[f'RR-{i}'].get('source_paths',[])) for i in range(251,281))))
assert len(scope)==hist['distinctDeclaredPaths']==307
from_old={f for f in scope if a[f]!=o[f]}
sources={}
hashes={}
# Matching exact artifact candidate is not itself full range or runtime evidence; distinguish.
names=re.compile(r'(?:matrix|exact-coverage|static-audit|source-reconciliation|source-parity|line|scope|assessment|proof|release|recheck)')
candidates=[f for f in a if f.startswith(ev) and f.endswith(('.json','.md','.tsv','.txt')) and names.search(f.split('/')[-1])]
for f in candidates:
 # Search only text evidence and only literal exact object identity, never execute any asset.
 blob=src(f)
 if len(blob)>350000:continue
 for path in from_old:
  if path.encode() in blob:
   if path not in sources:sources[path]=[]
   if a[path].encode() in blob: sources[path].append((f,'exact-blob'))
   elif f.endswith(('.json','.tsv')) and len(blob)<250000:
    if path not in hashes:hashes[path]=sha(src(path))
    if hashes[path].encode() in blob:sources[path].append((f,'exact-sha256'))
rows=[dict(path=f,prior_checkpoint_blob=o[f],current_blob=a[f],product_blob=b[f],unchanged_since_exact_prior=a[f]==o[f],candidate_records=sources.get(f,[])) for f in scope]
delta=[x for x in rows if not x['unchanged_since_exact_prior']]
mapped=[x for x in delta if x['candidate_records']]
unmapped=[x['path'] for x in delta if not x['candidate_records']]
print('scope',len(rows),'unchanged',len(rows)-len(delta),'changed',len(delta),'linked',len(mapped),'unmapped',len(unmapped))
print('unmapped',unmapped); print('counts',states(V),states(original),states(follow),'dangling evidence',missing_evidence,'regressed prereq',historical_pre)
new=j(ev+'RR-280/V439-residual/current-exact-receipt.json')
gaps=new['scopeCoverage']['rawDifferences']; assert len(gaps)==5
for f in gaps:assert a[f]==b[f]
stages={x:registered[x] for x in ['RR-277','RR-278','RR-280','RR-281','RR-282','RR-283','RR-284','RR-285','RR-286','RR-287','RR-394','RR-395','RR-417','RR-418','RR-419']}
dump('source-delta.json',dict(prior_checkpoint=old,pinned_historical_matrix_path=ev+'RR-281/source-closure-matrix.json',historic_rows=hist['lineLedgerFolders'],historic_observations=hist['lineReadsIncludingAnyDuplicatePaths'],source_registered=len(scope),unchanged=len(rows)-len(delta),changed=len(delta),exact_delta_references=len(mapped),unmatched_current_digest=unmapped,rows=rows,graph_status_5_active_gaps={f:new['scopeCoverage']['listedEvidence'][f] for f in gaps},graph_reference=ev+'RR-280/V439-residual/current-exact-receipt.json',gates=stages,classification='byte-identical carry; exact digest hits are candidate source revision witnesses, not proof of full range or product runtime'))
