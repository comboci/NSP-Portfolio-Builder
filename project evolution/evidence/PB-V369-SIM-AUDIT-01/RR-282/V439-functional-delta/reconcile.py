import os,subprocess,json,pathlib,re,hashlib,collections
r=os.environ['R']; h='bedca3bc4f5e100417893c5772fde659eadfc6e4'; p='bc6e99f4c6d474af5e7533bfa73d852614848e1b'; ev='project evolution/evidence/PB-V369-SIM-AUDIT-01/'; lf='project evolution/Project-Evolution-V15.1.json'; pf=ev+'RR-282/functional-coverage-matrix.json'
def git(*a):return subprocess.check_output(['git','-C',r,*a])
def src(f,v=h):return git('show',v+':'+f)
def sha(b):return hashlib.sha256(b).hexdigest()
def ref(f):return dict(path=f,git_blob=git('rev-parse',h+':'+f).decode().strip(),sha256=sha(src(f)))
l=src(lf); assert l==pathlib.Path('/workspace/shared/pb-rr281-closure-3461174/RR281-final-ledger.json').read_bytes()
m=json.loads(l); assert m['pb_v369_sim_audit_01']['candidate_commit']==p
ledger={x['id']:x for x in m['active_tasks']}
old=json.loads(src(pf)); found={}
def annotate(v,ch):
 if isinstance(v,list):return [annotate(x,ch) for x in v]
 if not isinstance(v,dict):return v
 k=v.get('task') or v.get('id')
 if 'status' in v and k in ledger:
  s=ledger[k]['execution_status']
  if v['status']!=s:ch[k]={'then':v['status'],'now':s,'latestObserved':ledger[k]['observed'],'latestEvidence':ledger[k]['evidence']}
  return dict(v,ledgerCurrentStatus=s,replayedByThisIndex=False)
 return {k:annotate(x,ch) for k,x in v.items()}
changed={}; assessed=annotate(old,changed)
for f in ['server/Program.cs','server/LocalPortfolioAccounts.cs','server/Editor/parts/scripts/editor-engine.js']:assert src(f)==src(f,p)
text=src('server/Program.cs').decode(); raw={(a.upper(),b):text[:m.start()].count('\n')+1 for m in re.finditer(r'\bapp\.Map(Get|Post|Put|Delete|Methods|Patch|Head)\("([^"]+)"',text) for a,b in [m.groups()]}
prev={(v['method'],v['route']) for v in old['registeredRoutes']}; assert prev<=raw.keys()
account=src('server/LocalPortfolioAccounts.cs').decode(); aa={k:[i for i,line in enumerate(account.splitlines(),1) if f'"{k}"' in line] for k in old['accountMiddlewareRoutes']}; assert all(aa.values())
assert len(old['menus'])==12 and len(old['objects'])==18
extra=[dict(method=a,route=b,line=raw[(a,b)]) for a,b in sorted(raw.keys()-prev)]
ready=['RR-110','RR-119','RR-120','RR-134','RR-151','RR-242','RR-247','RR-282','RR-396','RR-399','RR-417','RR-418','RR-419']
output=dict(main=h,tree=git('rev-parse',h+'^{tree}').decode().strip(),release=p,prior_matrix=ref(pf),current_source=[ref(f) for f in ['server/Program.cs','server/LocalPortfolioAccounts.cs','server/Editor/parts/scripts/editor-engine.js']],historically_visited_menu_families=len(old['menus']),historical_toolbox_control_entries=len(old['objects']),program_old_declarations=len(prev),program_current_declarations=len(raw),additional_program_declarations_source_only=extra,current_matched_methods=[dict(method=a,route=b,line=raw[(a,b)]) for a,b in sorted(prev)],historical_account_actions=aa,changed_linked_task_statuses=changed,unfinished_selected={k:{'status':ledger[k]['execution_status'],'prerequisites':ledger[k]['prerequisites']} for k in ready},family_matrix=assessed)
print('referenced statuses updated',len(changed),{k:(v['then'],v['now']) for k,v in changed.items()}); print('source route totals',len(prev),len(raw),'extra',extra)
pathlib.Path('functional-current-delta.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
