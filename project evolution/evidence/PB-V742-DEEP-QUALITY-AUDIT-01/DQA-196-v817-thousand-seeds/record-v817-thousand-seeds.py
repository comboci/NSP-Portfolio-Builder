import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01'
old=p('dqa-v817-matched-resource-evidence/project evolution');out=p('dqa-v817-thousand-seeds-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-196-v817-thousand-seeds'
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='78f53ab60924ac14f54390424dbc4717652c8a1d';tree='3641aeec9bae8138e093f18855d1ac494e067e7c';now=datetime.datetime.now(datetime.timezone.utc).isoformat()
lanes=[('rerun-v817-continuous-soak',819000,819043),('rerun-v817-continuous-soak-resume3',819044,819108),('rerun-v817-continuous-soak-resume4',819109,819341)]+[(f'rerun-v817-final-seeds-{k}',k,k+99)for k in range(819342,819942,100)]+[('rerun-v817-final-seeds-819942',819942,819973),('rerun-v817-retention-check',820000,820001),('rerun-v817-retention-resume',820002,820025)]
records=[];details=[];actions=Counter()
for folder,start,end in lanes:
 d=p(folder);f=d/'mixed-simulation-sequences.jsonl';rows=[json.loads(l)for l in f.read_text().splitlines()];assert [a['seed']for a in rows]==list(range(start,end+1))
 assert all(a['version']=='V817' and a['invariant'] and a['protectedOtherPage'] and a['completedOperations']==len(a['actions']) for a in rows)
 for r in rows:actions.update(a['action']for a in r['actions'])
 ops=sum(x['completedOperations']for x in rows);records+=rows
 entry=dict(lane=folder,start=start,end=end,sequences=len(rows),operations=ops,sha256=hashlib.sha256(f.read_bytes()).hexdigest(),completedLane=False)
 s=d/'mixed-simulation-summary.json'
 if s.exists():
  x=json.loads(s.read_text());assert x['version']=='V817' and x['sequences']==len(rows) and x['operations']==ops and not x['pageErrors'] and not x['nativeDialogs'] and x['sqliteIntegrity']=='ok';entry.update(completedLane=True,sqliteIntegrity='ok',elapsedSeconds=x['elapsedSeconds'])
 else:entry.update(note='Interrupted; only fully recorded invariant-checked sequences counted. No terminal lane PASS claimed.')
 details.append(entry)
assert len(records)==1000 and set(a['seed']for a in records)==set(range(819000,819974))|set(range(820000,820026));total=sum(actions.values());assert total==sum(a['completedOperations']for a in records)
E.mkdir(parents=True,exist_ok=True)
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n): return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
for folder,start,end in lanes:
 d=p(folder);tag=f'{start}-{end}'
 for n in ('mixed-simulation-sequences.jsonl','mixed-simulation-summary.json','run.log','test.py','run.sh','mock.py'):
  if (d/n).exists():shutil.copyfile(d/n,E/(tag+'-'+n))
 for f in d.glob('owner-pause-*.json'):shutil.copyfile(f,E/(tag+'-'+f.name))
 shots=sorted(d.glob('seed-*.png')); 
 if shots:shutil.copyfile(shots[-1],E/(tag+'-'+shots[-1].name))
shutil.copyfile(__file__,E/'record-v817-thousand-seeds.py')
s=f'Exact V817 bounded mixed-user simulation: {len(records)} unique seeds, {total} executed recorded actions, per-operation invariant checks and protection of independent page; all completed lanes SQLite integrity ok, zero recorded page/native errors. Interrupted lanes contribute only fsynced complete sequences, no terminal-lane success claim. Historical V815, duplicate resource-control seeds and incomplete operations excluded. Chromium synthetic isolated runtime and mock Office only; not a claim of full application/other browser/production coverage. DQA-110 broader scenarios remain open; DQA-198/200 remain open.'
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,uniqueSequences=len(records),operations=total,actionCounts=dict(actions),lanes=details,scope=s))
T=r('TASKS');related=['DQA-196','DQA-110'];
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-196':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T)
I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I)
R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA-110 critical cross-project invariants; DQA-198 full regression and remaining acceptance',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-thousand-seeds.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),len(records),total,counts)
