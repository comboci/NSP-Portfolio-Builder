import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-pinned-evidence/project evolution');out=p('dqa-v817-dock-all-five-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-041-049-v817-dock-all-five-pairs';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='b858532dfcc320363cd4a9373a8bd7ae7c31b58c';tree='155de4ed0aa53e2ca4a6957e12a077088700a488';now=datetime.datetime.now(datetime.timezone.utc).isoformat();d=p('rerun-v817-dock-all-five-pairs');proof=d/'dock-all-five-pairs-proof.json';x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];rows=x['rows'];assert len(rows)==176 and Counter(r['state']for r in rows)=={'both-unpinned':80,'pinned-overlay':80,'drag':16};pairs=[r for r in rows if r['state']!='drag'];assert len({(r['locale'],r['side'],r['first'],r['second'],r['state']) for r in pairs})==160 and all(r['geometryExact'] for r in pairs)
for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png')):shutil.copyfile(f,E/f.name)
s='Exact V817 Chromium: all 20 ordered pairs of five panels x2 unpinned/overlay states x2 physical sides x2 locales =160 real pair rows and 16 further genuine pointer drag movements. Each observed flyout replacement and mouse leave returned prior pane; actual canvas host rectangle stable within 2 CSS px during overlays and protected independent pages exact, SQLite integrity ok, zero native dialogs/page errors. Together with 97 pinned group/drag cases on exact V817 and prior acceptance of real docking mission, DQA041-044 panel behavior and geometry on both sides/languages verified. Pages common-column, mixed pin/side/hidden state matrix, focus/popover and final gate remain open; historical same-side 48 rows overlap and not counted as new unique pairs.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=176));shutil.copyfile(__file__,E/'record-v817-dock-all-five.py');T=r('TASKS');related=[f'DQA-{i:03d}'for i in range(41,50)]
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id'] in ['DQA-041','DQA-042','DQA-043','DQA-044']:q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA045-049 mixed placement/pin/visibility and focus matrix',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-all-five.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
