import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-visibility-evidence/project evolution');out=p('dqa-v817-dock-focus-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-048-v817-dock-focus';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='7633bf7cef487a5cd4ba252f9a95a9e31d78e82b';tree='7b907816f16afc1fd4cf8d34c2a23150977273ab';now=datetime.datetime.now(datetime.timezone.utc).isoformat();allrows=[]
for lane in ('keyboard-focus','popovers'):
 d=p('rerun-v817-dock-'+lane);proof=d/('dock-'+lane+'-proof.json');x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];rows=[r for r in x['rows']if r['state']!='drag'];assert len(rows)==(60 if lane=='keyboard-focus' else 8);allrows.extend(rows)
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png'))+sorted(d.glob('attempt*.log'))+sorted(d.glob('attempt*.py'))+sorted(d.glob('attempt*proof.json')):shutil.copyfile(f,E/(lane+'-'+f.name))
assert len(allrows)==68
s='Exact V817 actual Chromium: 60 keyboard/outside interactions (five panels x2 sides x2 locales; Tab below overlay, Escape with edge focus restore, outside close); eight real font picker Cancel and page context successive Escape in EN/FA and both sides. Protected pages and geometry within 2px, SQLite integrity ok, zero native dialogs/page errors. Keyboard attempt1 required real pointer leave. Popovers attempt1 immediate Escape did not close during transition/focus, attempt2 FA left canvas rect assertion failed without values; fresh FA left and final full matrix reproduced neither failure, final logs print exact rect and scroll before/after each Escape. Earlier failure retained and not classified as confirmed product defect. No OS font enumeration permission; DQA214 stays blocked. DQA048 scoped VERIFIED. DQA049 remains open broader hidden combinations.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=68));shutil.copyfile(__file__,E/'record-v817-dock-focus.py');T=r('TASKS');related=['DQA-048','DQA-049']
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-048':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA049 mixed hidden and pinned/auto-hide combinations',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-focus.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
