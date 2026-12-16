import csv,difflib,hashlib,json,pathlib,subprocess,sys
p,h,e,d=sys.argv[1:]
r=pathlib.Path(e); baseline=json.loads((r/'RR-271/pinned-source-and-exact-coverage.json').read_text())
def g(*a):return subprocess.check_output(['git','-C',p,*a])
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
rows=list(csv.DictReader((r/'RR-271/reviewed-line-ranges.tsv').open(),delimiter='\t'))
reg=json.loads(pathlib.Path('project evolution/Project-Evolution-V15.1.json').read_text())
def scan(v):
 if isinstance(v,dict):
  if v.get('id') in ('RR-091','RR-271','RR-391','RR-377','RR-379','RR-335','RR-333') and 'execution_status' in v: yield v
  for x in v.values():yield from scan(x)
 if isinstance(v,list):
  for x in v:yield from scan(x)
states={x['id']:x for x in scan(reg)}
assert states['RR-091']['execution_status']=='PASS'
assert states['RR-271']['source_paths']==[x['path']for x in baseline['entries']]
matrix=[]
for x in baseline['entries']:
 path=x['path']; old=g('show',baseline['productCommit']+':'+path); now=pathlib.Path('repo',path).read_bytes()
 assert blob(old)==x['git_blob'] and sha(old)==x['sha256'] and len(old.splitlines())==x['lines']
 assert [[int(a['first_line']),int(a['last_line'])]for a in rows if a['path']==path]==x['contiguous_reviewed_ranges']
 assert blob(now)==g('rev-parse',h+':'+path).decode().strip()
 ops=difflib.SequenceMatcher(None,old.splitlines(),now.splitlines(),autojunk=False).get_opcodes()
 assert [n for _,_,_,c,f in ops for n in range(c+1,f+1)]==list(range(1,len(now.splitlines())+1))
 matrix.append(dict(path=path,oldLines=x['lines'],currentLines=len(now.splitlines()),historicalGitBlob=blob(old),historicalSHA256=sha(old),gitBlob=blob(now),sha256=sha(now),currentRanges=[dict(kind=k,baseline=[a+1,b] if b>a else None,current=[c+1,f] if f>c else None) for k,a,b,c,f in ops]))
pathlib.Path('twenty-seven-path-matrix.json').write_text(json.dumps(matrix,indent=2)+'\n')
assert all(states[t]['execution_status']=='PASS' for t in ('RR-091','RR-377','RR-379','RR-391'))
print('registered',len(matrix),sum(x['oldLines']for x in matrix),sum(x['currentLines']for x in matrix),sum(y['current'][1]-y['current'][0]+1 for x in matrix for y in x['currentRanges'] if y['kind']!='equal' and y['current']))
old_pairs=json.loads((r/'RR-271/graphics-pair-and-text-check.json').read_text())['pairs']
pairs=[]
for a in old_pairs:
 c,m=[pathlib.Path('repo',a[k]).read_bytes()for k in ('canonical','mirrored')]
 for k,v in [('canonical',c),('mirrored',m)]:
  assert blob(v)==g('rev-parse',h+':'+a[k]).decode().strip()
 assert b'\n'+c==m or c==m
 pairs.append(dict(canonical=a['canonical'],deployed=a['mirrored'],canonicalSHA256=sha(c),deployedSHA256=sha(m),generatorOneLF=b'\n'+c==m))
pathlib.Path('pair-readback.json').write_text(json.dumps(pairs,indent=2)+'\n')
screens=[]
for task,files in [('RR-378',{'v426-unchanged-shipped':'V426-browser-unchanged-renderer-results.json'}),('RR-379',{})]:
 for row in csv.DictReader((r/task/'current-linked-screenshots.tsv').open(),delimiter='\t'):
  shot=pathlib.Path(d,'output',task,row['local_capture']); b=shot.read_bytes()
  assert b.startswith(b'\x89PNG\r\n\x1a\n') and sha(b)==row['sha256'] and len(b)==int(row['size'])
  rec=r/task/files.get(row['actual_attempt'],row['actual_attempt']+'-browser-results.json')
  assert sha(b) in rec.read_text(), (task,shot)
  screens.append({**row,'sourceTask':task,'committedReceiptSHA256':sha(rec.read_bytes())})
pathlib.Path('historical-check.json').write_text(json.dumps(screens,indent=2)+'\n')
print('parity',len(pairs),sum(x['generatorOneLF'] for x in pairs),'historical',len(screens))
