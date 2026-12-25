import json,pathlib as P,hashlib,datetime,shutil,subprocess,gzip
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-dock-all-five-evidence/project evolution');out=p('dqa-v817-dock-placement-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-045-049-v817-dock-pin-placement';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='e10a3447e7ab297d557f7a7e4281f1b340d0990c';tree='e673f33049be6027c36d53af0023345047207cae';now=datetime.datetime.now(datetime.timezone.utc).isoformat();d=p('rerun-v817-dock-pin-placement-matrix');proof=d/'dock-pin-placement-proof.json';x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'] and x['count']==2048
raw=(d/'matrix-rows.jsonl').read_bytes();rows=[json.loads(l)for l in raw.splitlines()];assert len(rows)==2048 and {(r['locale'],r['placement'],r['pinnedMask'])for r in rows}=={(l,s,m)for l in ['en','fa']for s in range(32)for m in range(32)} and all(r['protectedOtherPage'] for r in rows)
for r in rows:
 assert len(r['states'])==5 and {a['id'] for a in r['states']}=={'toolbox','properties','layers','history','pages'}
 for side in ['left','right']:
  ps=[a for a in r['states'] if a['side']==side and a['pinned']];vs=[a for a in r['states'] if a['side']==side and a['visible']];assert len(vs)==bool(ps)
  for a in vs:assert a['pinned'] and abs(a['y']-a['wellTop'])<=2 and abs(a['y']+a['h']-(a['wellBottom'] if a['tabsHidden'] else a['tabsTop']))<=2 and a['h']>0
(E/'matrix-rows.jsonl.gz').write_bytes(gzip.compress(raw,mtime=0));assert gzip.decompress((E/'matrix-rows.jsonl.gz').read_bytes())==raw
for f in [proof,d/'test.py',d/'run.sh',d/'run.log',d/'attempt1.py',d/'attempt1.log']+sorted(d.glob('*.png')):shutil.copyfile(f,E/f.name)
s='Exact V817 actual Chromium: exhaustive visible-panel position and pinned-state subspace, 32 side assignments x32 pinned masks x2 locales =2048 unique real UI states through Gray-code transitions; genuine pin/drag operations (no injected document state), each state captures five frame registry entries, active pinned member count per side, strip count, top and bottom alignment within 2 CSS px, exact two independent pages and canvas rectangle. SQLite ok, zero native dialogs/page errors. Raw rows stored losslessly gzip, verified decompression and SHA. First oracle assumed top tab strip; v224-tabbed-dock.css order:2 and observed geometry show intentional bottom tab strip, fixed harness only. Pages shares v16 panel registry, both sides, no separate Pages slot (v16-docking-controller.js mounts Pages then removes old slot and marks v16-pages-integrated); DQA045 scoped verified in exact V817 together with real Pages drag and group evidence. Hidden/active focus variants, full mixed 3-state combinations and release gate not claimed; DQA046/049 remain open pending additional coverage.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,rows=2048,rawSHA256=hashlib.sha256(raw).hexdigest(),rawBytes=len(raw),unique=2048));shutil.copyfile(__file__,E/'record-v817-dock-pin-placement.py');T=r('TASKS');related=[f'DQA-{i:03d}'for i in [45,46,49]]
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-045':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA046/048/049 hidden and focus variants; remaining gates',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-dock-placement.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts, len(raw),(E/'matrix-rows.jsonl.gz').stat().st_size)
