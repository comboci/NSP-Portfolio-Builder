import json,pathlib as P,hashlib,datetime,shutil,subprocess
from collections import Counter
p=P.Path;prefix='PB-V742-DEEP-QUALITY-AUDIT-01';old=p('dqa-v817-project-switch-evidence/project evolution');out=p('dqa-v817-toolbox-campaign-evidence');dest=out/'project evolution';E=dest/'evidence'/prefix/'DQA-031-035-v817-toolbox';E.mkdir(parents=True,exist_ok=True)
source='78fa456eac8cfb4350c1777a4aad46f5c69038e7';parent='a15e70307900bd1616b8c9023ac0094e9dc74cfa';tree='0284594eab23f6ed1f8ca07d0897668a5db05e08';now=datetime.datetime.now(datetime.timezone.utc).isoformat();rows=[];details={}
lanes=['standard-commands','vectorPath','ourWebsite','iranResume','worldResume','pageNumber','hotel-components','data-controls','component-editor-en','component-editor-fa','inventory','layout-context','layout-label-range']
for suffix in lanes:
 d=p('rerun-v817-toolbox-'+suffix);proof=next(d.glob('*proof.json'));x=json.loads(proof.read_text());assert x['version']=='V817' and x['sqliteIntegrity']=='ok' and not x['pageErrors'] and not x['nativeDialogs'];details[suffix]=len(x['rows']);
 if suffix not in ['inventory','layout-context','layout-label-range']:rows.extend([dict(testLane=suffix,**r)for r in x['rows']])
 for f in [proof,d/'test.py',d/'run.sh',d/'run.log']:
  shutil.copyfile(f,E/(suffix+'-'+f.name))
 shots=sorted(d.glob('*.png'))
 for f in [s for s in shots if s.name.startswith(('en-','fa-','toolbox-2-','toolbox-1-','component-editor'))][:2]:shutil.copyfile(f,E/(suffix+'-'+f.name))
assert len(rows)==38
layout=json.loads((p('rerun-v817-toolbox-layout-label-range')/'toolbox-layout-proof.json').read_text());assert [r['locale']for r in layout['rows']]==['en','fa']
for r in layout['rows']:
 assert [len(g['commands'])for g in r['groups']]==[9,7,3]
 for g in r['groups']:
  for c in g['commands']:
   assert c['dir']==('ltr' if r['locale']=='en' else 'rtl') and c['iconW']>0 and c['textW']>0
   assert (c['iconX']+c['iconW']<=c['textX']+1) if r['locale']=='en' else (c['textX']+c['textW']<=c['iconX']+1)
inv=json.loads((p('rerun-v817-toolbox-inventory')/'toolbox-inventory-proof.json').read_text())
for r in inv['rows']:
 cmds=r['commands'][2:];assert len(cmds)==19 and all(c['label'] and c['title'] and c['icons']==1 for c in cmds)
s='Exact V817 actual Chromium: normal portfolio toolbox registry 19 visible functional commands in EN/FA (General 9, NSP 7, Data Context 3), no duplicate in inventory. Source contract audited nsp-tray.js lines 21-33, 130-179 (groups, dynamic published components, draft visibility, page lock flags, dispatch), nsp-hotels.js 310-319 (built-in definitions and insertion), nsp-view.js 109-114, editor-engine.js 2079-2080 and 3747+ (Page Number inspector), nsp-editor.js 410 (Component Editor navigation). 38 normal-context functional rows measured: 14 standard, 8 special, 2 Page Number cancel/save with exact reference, 6 built-in component insert/undo, 6 portfolio data controls, 2 Component Editor navigation with actual visible definitions. Every lane SQLite ok, zero page/native errors; both protected and intended models validated. All 19 titles and SVG icons in both languages; real text-node-range and SVG geometry verified 38 directional cases with 1px tolerance including Once badge exclusion. Full normal portfolio registry/function/direction/icon/group criteria verified. Other draft/locked/template states (DQA039/040) and deeper Once repeat/storage semantics DQA037 stay open; no global release claim or source change.'
def w(f,x): f.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def r(n):return json.loads((old/(prefix+'-'+n+'.json')).read_text())
def ev(n):return str((E/n).relative_to(out))
w(E/'summary.json',dict(version='V817',sourceSHA=source,previousSHA=parent,rows=rows,laneCounts=details,scope=s));shutil.copyfile(__file__,E/'record-v817-toolbox-campaign.py');T=r('TASKS');related=[f'DQA-{i:03d}'for i in range(31,41)];close={f'DQA-{i:03d}'for i in range(31,36)}
for q in T['tasks']:
 if q['id'] in related:
  q['evidence'].append(ev('summary.json'));q['notes']+=' '+s
  if q['id'] in close:q.update(status='VERIFIED',verification_sha=source)
w(dest/(prefix+'-TASKS.json'),T);I=r('EVIDENCE-INDEX');I['records'].append(dict(task_ids=related,outcome='SCOPED_VERIFIED',version='V817',audited_main=source,at_utc=now,summary=ev('summary.json'),file_sha256={f.name:hashlib.sha256(f.read_bytes()).hexdigest()for f in E.iterdir()}));w(dest/(prefix+'-EVIDENCE-INDEX.json'),I);R=r('PROGRESS');counts=Counter(a['status']for a in T['tasks']);R['counts'].update({k:counts[k]for k in ['PENDING','IN_PROGRESS','REPRODUCED','FIXED','VERIFIED','BLOCKED','REGRESSION_FAILED','NOT_APPLICABLE']});R.update(last_checkpoint_utc=now,current_task='DQA037/039/040 Once, locked and draft context; remaining acceptance',notes=s,disk={'free_bytes':shutil.disk_usage('.').free});w(dest/(prefix+'-PROGRESS.json'),R)
entries=[]
for f in sorted(dest.rglob('*')):
 if f.is_file():entries.append(dict(path=str(f.relative_to(out)),mode='100644',type='blob',sha=subprocess.check_output(['git','hash-object',str(f)],text=True).strip(),local=str(f.resolve()),size=f.stat().st_size))
w(p('dqa-v817-toolbox-campaign.entries.json'),dict(base_tree=tree,entries=entries));print(len(entries),len(rows),counts)
