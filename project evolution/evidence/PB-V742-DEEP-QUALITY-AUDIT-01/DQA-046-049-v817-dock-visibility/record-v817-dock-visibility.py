import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-placement-evidence/project evolution');out=p('dqa-v817-dock-visibility-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-046-049-v817-dock-visibility';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='aab2c5af9adcef23f24373ca9597fdfcdf9030e3';tree='51157b3511b7233b17a3c90e5e8d4962bfdc52f3';now=datetime.datetime.now(datetime.timezone.utc).isoformat();allrows=[]
for lane in ('left','right','split'):
 d=p('rerun-v817-dock-visibility'+('' if lane=='left' else '-'+lane));proof=d/'dock-visibility-proof.json';x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];rows=[r for r in x['rows']if 'mask'in r];assert len(rows)==64 and {(r['locale'],r['mask'])for r in rows}=={(l,m)for l in ['en','fa']for m in range(32)} and all(r['protectedOtherPage']for r in rows);allrows.extend(dict(placement=lane,**r)for r in rows)
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png'))+sorted(d.glob('attempt*.log'))+sorted(d.glob('attempt*.py')):shutil.copyfile(f,E/(lane+'-'+f.name))
assert len(allrows)==192
s='Exact V817 actual Chromium: all 32 visibility masks x2 locales for all-pinned panels at three placements (all left, all right and split 3/2), 192 distinct real close/header and menu restore states. Actual active pane count per side and visibility preference exact, closed tabs not exposed, two independent pages exact, SQLite ok, zero native dialogs/page errors. First harness click toggled closed because pointerenter had already opened Menus; corrected real hover and click, raw attempt retained. Together with 2048 real visible pin/placement states and 160 ordered hover pair rows, five-panel Pin/Unpin DQA046 verified in its stated scope. Full cross-product of hidden+unpinned+active focus and other layouts still open under DQA049, keyboard/popover under DQA048.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=192));shutil.copyfile(__file__,E/'record-v817-dock-visibility.py');T=r('TASKS');related=['DQA-046','DQA-049']
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-046':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA048 focus/popover, DQA049 remaining mixed hidden combinations',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-visibility.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
