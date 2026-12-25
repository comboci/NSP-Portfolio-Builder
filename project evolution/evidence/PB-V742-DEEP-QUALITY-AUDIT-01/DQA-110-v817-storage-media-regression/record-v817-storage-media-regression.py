import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-thousand-seeds-evidence/project evolution');out=p('dqa-v817-storage-media-regression');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-110-v817-storage-media-regression';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='0c0982049743f21f9cb07b158aacf082cd75c31d';tree='e06ad4b6d1e12b88818f59691fcf524924203961';now=datetime.datetime.now(datetime.timezone.utc).isoformat();rows=[]
for suffix in ['save-interrupt','save-lost-ack','save-interrupt-fa','save-lost-ack-fa','media-backup','media-concurrency','media-large-atomic','media-ownership']:
 d=p('rerun-v817-'+suffix);proof=next(d.glob('*proof.json'));x=json.loads(proof.read_text());assert x['version']=='V817' and not x['pageErrors'];assert all(z['type']=='beforeunload' for z in x['nativeDialogs']);assert x['rows'];rows.extend([dict(testLane=suffix,**r)for r in x['rows']]);
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log',*sorted(d.glob('*.png'))]:shutil.copyfile(f,E/(suffix+'-'+f.name))
 if (d/'fixtures/fixture-manifest.json').exists():shutil.copyfile(d/'fixtures/fixture-manifest.json',E/(suffix+'-fixture-manifest.json'))
 assert all(z.get('dbExact',True) and z.get('dbExactDuringFailure',True) and z.get('revisionExactlyOne',True) and z.get('reopenCommittedExact',True) and z.get('reopenOriginalExact',True) and z.get('AExact',True) and z.get('BExact',True) and z.get('CEmpty',True) and z.get('reloadExact',True) for z in x['rows'])
assert len(rows)==18
s='Exact V817 eight independent isolated browser/API lanes and 18 result rows: four English/Persian interrupted save and committed-lost-response cases, preserved draft and exact persisted page, revision once after commit, four Persian cancellation branches, genuine beforeunload expected. Media: named backup/restore preserving 12,598,425-byte PNG SHA and image identity, unconfirmed/stale restore blocked, three ordinary concurrent CAS races each 200/409 with winner persisted and loser absent, large/mixed upload cancel and atomic rejection, original bytes verified after reload; three-project public image grants separately identified, duplicate grant leaves DB unchanged, independent workspace JSON ownership A/B preserved and C empty after reload. Relational PB_ProjectAsset was empty in this test, so no relational grant-row proof is claimed. SQLite integrity checked in completed lanes, no unhandled page errors. Scope supports DQA110 but does not close every remaining cross-project and whole-product acceptance; no source changes.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,rows=rows,scope=s));shutil.copyfile(__file__,E/'record-v817-storage-media-regression.py')
related=['DQA-101','DQA-103','DQA-108','DQA-110','DQA-135','DQA-136','DQA-139','DQA-140'];T=r('TASKS')
for q in T['tasks']:
 if q['id'] in related:q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_REVALIDATED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');R.update(last_checkpoint_utc=now,current_task='DQA110 remaining cross-project and integrity acceptance; DQA198 full regression',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-storage-media-regression.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),len(rows))
