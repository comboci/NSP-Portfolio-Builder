import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-hover-evidence/project evolution');out=p('dqa-v817-dock-pinned-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-041-049-v817-dock-pinned-groups';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='74195ab3ca59dc50955453ca6d9b95f1bad0c38d';tree='a736a474ff5e95dd11f302321835cad28dd27b23';now=datetime.datetime.now(datetime.timezone.utc).isoformat();d=p('rerun-v817-dock-pinned-groups');proof=d/'dock-pinned-groups-proof.json';x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];rows=x['rows'];assert len(rows)==97 and Counter(r['state']for r in rows)=={'pinned-group':76,'drag':21}
for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png')):shutil.copyfile(f,E/f.name)
s='Exact V817 actual Chromium: 21 pointer-driven HTML5 panel drag movements across left/right (all five panels, Pages included), 76 pinned group active-tab selections in groups 2–5, EN/FA and both sides. Active tab fully inside scroll strip to 2px tolerance, only active pane visible per side, single title with one Pin control, active page and independent page exact after operations. Reload retained complete page profile exactly in both locales. SQLite healthy, no native or page errors. This verifies actual physical drag DQA047 in exact V817 with both directions and all panels. Other all-panel hover combinations, mixed placement/pin/visibility matrix and full final gate remain open.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=97));shutil.copyfile(__file__,E/'record-v817-dock-pinned-groups.py');T=r('TASKS');related=[f'DQA-{i:03d}'for i in range(41,50)]
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-047':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA041-049 five-panel hover pair matrix; mixed state coverage',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-pinned.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
