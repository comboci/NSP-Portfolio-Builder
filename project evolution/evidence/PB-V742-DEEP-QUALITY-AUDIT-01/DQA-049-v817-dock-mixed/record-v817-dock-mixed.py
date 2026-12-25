import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-focus-evidence/project evolution');out=p('dqa-v817-dock-mixed-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-049-v817-dock-mixed';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='27d38903d6738ca10ac39b16fb544d44a790b491';tree='ebfd4d2fe43fe79c42285d6354a94a0d84b663b1';now=datetime.datetime.now(datetime.timezone.utc).isoformat();allrows=[]
import gzip,itertools
d=p('rerun-v817-dock-mixed-matrix');proof=d/'dock-mixed-proof.json';x=json.loads(proof.read_text())
assert x['version']=='V817' and x['count']==1458 and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs']
allrows=[json.loads(l)for l in (d/'mixed-rows.jsonl').read_text().splitlines()]
assert len(allrows)==1458 and {(r['locale'],r['placement'],tuple(r['states'])) for r in allrows}=={(l,m,s)for l in ('en','fa')for m in (0,31,21)for s in itertools.product(range(3),repeat=5)} and all(r['protectedOtherPage']for r in allrows)
for f in [proof,d/'test.py',d/'run.sh']+sorted(d.glob('*.png'))+sorted(d.glob('attempt*.log'))+sorted(d.glob('attempt*.py')):shutil.copyfile(f,E/f.name)
raw={}
for n in ('mixed-rows.jsonl','run.log'):
 b=(d/n).read_bytes();g=gzip.compress(b,mtime=0);(E/(n+'.gz')).write_bytes(g);assert gzip.decompress(g)==b;raw[n]=dict(bytes=len(b),sha256=hashlib.sha256(b).hexdigest(),compressedBytes=len(g))
(E/'raw-checksums.json').write_text(json.dumps(raw,indent=2))
s='Exact V817 actual Chromium: 1458 distinct hidden/unpinned/pinned combinations, 243 per placement for all-left, all-right and split mask21, EN/FA. Actual Close, show, pin and unpin controls, one active pinned pane per side, hidden rails absent, unpinned rail present, correct active header, two independent pages exact per row, SQLite integrity ok, zero page errors/native dialogs. First harness preference null corrected by real pin initialization, retained. DQA049 remains in progress: 29 remaining placements x243 x2, and hidden saved pin preference not independently enumerated. Existing 2048 visible-only matrix is overlapping subset, do not add as unique mixed states.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=1458));shutil.copyfile(__file__,E/'record-v817-dock-mixed.py');T=r('TASKS');related=['DQA-049']
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  q.update(status='IN_PROGRESS')
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='PARTIAL_VERIFIED_SCOPE',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA049 remaining 29 placements; mixed hidden and pinned/auto-hide combinations',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-mixed.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
