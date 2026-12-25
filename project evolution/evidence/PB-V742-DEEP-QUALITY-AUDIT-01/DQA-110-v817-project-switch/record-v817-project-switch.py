import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-storage-media-regression/project evolution');out=p('dqa-v817-project-switch-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-110-v817-project-switch';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='6789cc81782274717a49ccdb68ac2b05de29c41a';tree='4b948309a9d18c01cad260b853208ce6210120fa';now=datetime.datetime.now(datetime.timezone.utc).isoformat();d=p('rerun-v817-project-switch');x=json.loads((d/'project-switch-proof.json').read_text());assert x['version']=='V817' and len(x['rows'])==20 and all(r['bothExact'] for r in x['rows']) and len(set(r['workspace'] for r in x['rows']))==2 and len(set(r['page'] for r in x['rows']))==2 and not x['pageErrors'] and not x['nativeDialogs'] and x['sqliteIntegrity']=='ok'
for f in [d/'project-switch-proof.json',d/'test.py',d/'run.sh',d/'run.log',d/'attempt1.py',d/'attempt1.log',*sorted(d.glob('switch-*.png'))]:shutil.copyfile(f,E/f.name)
s='Exact V817 actual Chromium 20 sequential A/B project switches, exact persisted page models with distinct authored bilingual markers and stable independent project/page IDs after each switch, zero page/native errors, SQLite integrity ok. Initial attempt failed because persisted Persian system portfolio name was incorrectly used as English rendered title; harness-only correction to stable project row and explicitly expanded sole portfolio, no assertion weakened. Combined with 1000 unique seeds/14969 recorded actions, eight storage/media lanes and all prerequisite DQA101/103/108/109 evidence, the DQA110 invariant/no-cross-corruption criterion is verified for these executed synthetic workflows. This is not a blanket claim for all future inputs or full release acceptance; DQA198/200 remain open, other browser/runtime limitations remain.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,rows=x['rows'],scope=s));shutil.copyfile(__file__,E/'record-v817-project-switch.py');T=r('TASKS');related=['DQA-098','DQA-100','DQA-110'];deps={q['id']:q['status']for q in T['tasks']}
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-110':
   assert all(deps[y]=='VERIFIED'for y in q['dependencies']);q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA031-040 Toolbox command inventory and behavioral regressions; remaining acceptance',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-project-switch.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
