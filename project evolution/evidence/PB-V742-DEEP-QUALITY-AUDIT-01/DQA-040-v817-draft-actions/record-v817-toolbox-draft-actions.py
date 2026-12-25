import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-toolbox-context-evidence/project evolution');out=p('dqa-v817-toolbox-draft-actions-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-040-v817-draft-actions';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='7f0d2446e40b56563a2d50cb82514ed0c21c345e';tree='09c700098e4a387ef78e37028b66f15dd1b9b1bc';now=datetime.datetime.now(datetime.timezone.utc).isoformat();details={}
lanes=['template-actions','template-standard','component-standard','template-number']
for suffix in lanes:
 d=p('rerun-v817-toolbox-'+suffix);proofs=list(d.glob('*proof.json'))
 if not proofs:
  assert suffix=='template-number';continue
 proof=proofs[0];x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];details[suffix]=x
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png'))+sorted(d.glob('attempt*.log'))+sorted(d.glob('attempt*.py')):
  shutil.copyfile(f,E/(suffix+'-'+f.name))
x=details['template-actions'];assert len(x['rows'])==4 and len({r['id'] for r in x['rows']})==4 and all(x[k] for k in ['oncePersisted','reopenExact','protectedOtherPage'])
for lane in ('template-standard','component-standard'):
 x=details[lane];assert len(x['rows'])==12 and all(r['undoExact'] and r['protectedOtherPage'] for r in x['rows'])
s='Exact V817 actual Chromium: four Once objects inserted in English/Persian template draft, saved once flags and IDs, reopened 4 rendered objects and exact persisted definition; unrelated pages exact. Six standard tools each in template and Hotel Names component drafts x2 locales: 24 insert+undo rows, concrete object ID and protected pages/definitions exact. SQLite integrity ok, zero page/native errors. '
if 'template-number' in details:
 x=details['template-number'];assert len(x['rows'])==2 and all(r['undoExact'] and r['protectedOtherPage'] for r in x['rows']);s+='Template Page Number as local visual object succeeded EN/FA with exact undo; distinct from portfolio shared Page Number definition. All known available toolbar commands in normal page/template/component checked in current campaign; other permission contexts remain open, DQA040 remains IN_PROGRESS until bounded acceptance.'
else:s+='Template Page Number runtime still pending; DQA040 remains IN_PROGRESS.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,laneCounts={k:len(v['rows']) for k,v in details.items()}));shutil.copyfile(__file__,E/'record-v817-toolbox-draft-actions.py');T=r('TASKS');related=['DQA-037','DQA-040']
for q in T['tasks']:
 if q['id'] in related:q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA039/040 remaining context and permission evidence; continue independent DQA',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-toolbox-draft-actions.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
