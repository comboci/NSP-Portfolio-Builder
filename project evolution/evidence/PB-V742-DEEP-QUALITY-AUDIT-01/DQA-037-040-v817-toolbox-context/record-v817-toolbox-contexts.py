import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-toolbox-campaign-evidence/project evolution');out=p('dqa-v817-toolbox-context-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-037-040-v817-toolbox-context';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='e97d3e83a4462a6061a7c4a6808545fc651085c3';tree='2b5f170b5cfe61035e322507cbe8cab81b584304';now=datetime.datetime.now(datetime.timezone.utc).isoformat();details={}
lanes=['once-repeat','component-draft','locked-page','template-draft']
for suffix in lanes:
 d=p('rerun-v817-toolbox-'+suffix);proofs=list(d.glob('*proof.json'))
 if not proofs:
  assert suffix=='template-draft';continue
 proof=proofs[0];x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];details[suffix]=x
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log']+sorted(d.glob('*.png'))+sorted(d.glob('attempt*.log'))+sorted(d.glob('attempt*.py')):
  shutil.copyfile(f,E/(suffix+'-'+f.name))
x=details['once-repeat'];assert len(x['rows'])==4 and len({r['id'] for r in x['rows']})==4 and all(r['once'] for r in x['rows']) and all(x[k] for k in ['newPageNoOnce','sourceExact','reloadExact','protectedOtherPage'])
x=details['locked-page'];assert len(x['rows'])==2 and x['protectedOtherPage'];assert all(len(r['blocked'])==15 and len(r['allowed'])==4 and all(v['disabled'] and not v['draggable'] and v['reason'] for v in r['blocked']) and all(not v['disabled'] for v in r['allowed']) for r in x['rows'])
x=details['component-draft'];assert len(x['rows'])==2 and all(all(not c['data'] and c['action']!='add-once' for c in r['commands']) for r in x['rows'])
s='Exact V817 actual Chromium: repeated Text Once/Image Once across EN/FA produced four unique objects with once=true, new page unaffected, original and protected other page exact after reload; DQA037 verified for repeat/page/storage. Two localized component-draft rows excluded unsupported Once and portfolio data tools. Two locked page rows show 15 disabled insertion tools per locale with no drag and localized reason, 4 independent controls allowed, protected page exact. DQA039 broader read-only/permission modes remain open; DQA040 full functional context checks remain open. '
if 'template-draft' in details:s+='Actual template created via Cover group in UI, automatic navigation to template editor; two locale inventories with 7 standard and 2 supported Once tools, no portfolio data/NSP insertion, protected portfolio pages and definitions exact. Failed administrative harness attempts retained: empty fixture, scoped locator, menu portal, automatic editor navigation, incorrect initial expectation of template Once exclusion. Source supportsOnce() and historical V774 confirm valid template Once support; no product defect claimed.'
else:s+='Template context still NOT_RUN to completion; attempts retained locally.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,scope=s,laneCounts={k:len(v['rows']) for k,v in details.items()}));shutil.copyfile(__file__,E/'record-v817-toolbox-contexts.py');T=r('TASKS');related=['DQA-037','DQA-039','DQA-040']
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id']=='DQA-037':q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA039/040 remaining context and permission evidence; continue independent DQA',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-toolbox-context.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),counts)
