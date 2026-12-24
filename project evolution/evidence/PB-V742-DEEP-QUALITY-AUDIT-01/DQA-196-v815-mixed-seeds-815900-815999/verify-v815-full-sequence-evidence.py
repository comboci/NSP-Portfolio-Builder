import json,pathlib as P,sys,collections,hashlib
expected_batches=int(sys.argv[1]) if len(sys.argv)>1 else 10
scope=P.Path('.'); rows=[]; reports=[]
for n in range(1,expected_batches+1):
 root=scope/f'dqa-v815-mixed-simulation-batch{n}-evidence'
 files=list(root.rglob('mixed-simulation-all-completed.jsonl'))
 if not files: files=sorted(root.rglob('*mixed-simulation-sequences.jsonl'))
 assert files,root
 batch=[json.loads(line) for p in files for line in p.read_text().splitlines()]
 seeds=sorted(x['seed'] for x in batch)
 assert seeds==list(range(815000+100*(n-1),815000+100*n)),(n,seeds)
 assert all(x['version']=='V815' and x['invariant'] and x['protectedOtherPage'] and x['completedOperations']==len(x['actions']) for x in batch),n
 rows+=batch
 reports.append(dict(batch=n,sequences=len(batch),operations=sum(x['completedOperations'] for x in batch),files={str(p.relative_to(root)):hashlib.sha256(p.read_bytes()).hexdigest() for p in files}))
assert sorted(x['seed'] for x in rows)==list(range(815000,815000+100*expected_batches))
print(json.dumps(dict(batches=reports,unique_sequences=len(rows),cycles=sum(x['completedOperations'] for x in rows),action_counts=dict(collections.Counter(y['action'] for x in rows for y in x['actions']))),indent=2))
