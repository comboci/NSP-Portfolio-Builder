import csv,difflib,hashlib,json,pathlib,subprocess,sys
p,h,e,d=sys.argv[1:]
r=pathlib.Path(e); baseline=json.loads((r/'RR-272/pinned-source-and-exact-coverage.json').read_text())
def g(*a):return subprocess.check_output(['git','-C',p,*a])
def sha(b):return hashlib.sha256(b).hexdigest()
def blob(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
rows=list(csv.DictReader((r/'RR-272/reviewed-line-ranges.tsv').open(),delimiter='\t'))
reg=json.loads(pathlib.Path('project evolution/Project-Evolution-V15.1.json').read_text())
def scan(v):
 if isinstance(v,dict):
  if v.get('id') in ('RR-091','RR-272','RR-391','RR-377','RR-380','RR-335','RR-333') and 'execution_status' in v: yield v
  for x in v.values():yield from scan(x)
 if isinstance(v,list):
  for x in v:yield from scan(x)
states={x['id']:x for x in scan(reg)}
assert states['RR-091']['execution_status']=='PASS'
assert states['RR-272']['source_paths']==[x['path']for x in baseline['entries']]
matrix=[]
for x in baseline['entries']:
 path=x['path']; old=g('show',baseline['productCommit']+':'+path); now=pathlib.Path('repo',path).read_bytes()
 assert blob(old)==x['git_blob'] and sha(old)==x['sha256'] and len(old.splitlines())==x['lines']
 assert [[int(a['first_line']),int(a['last_line'])]for a in rows if a['path']==path]==x['contiguous_reviewed_ranges']
 assert blob(now)==g('rev-parse',h+':'+path).decode().strip()
 ops=difflib.SequenceMatcher(None,old.splitlines(),now.splitlines(),autojunk=False).get_opcodes()
 assert [n for _,_,_,c,f in ops for n in range(c+1,f+1)]==list(range(1,len(now.splitlines())+1))
 matrix.append(dict(path=path,oldLines=x['lines'],currentLines=len(now.splitlines()),historicalGitBlob=blob(old),historicalSHA256=sha(old),gitBlob=blob(now),sha256=sha(now),currentRanges=[dict(kind=k,baseline=[a+1,b] if b>a else None,current=[c+1,f] if f>c else None) for k,a,b,c,f in ops]))
pathlib.Path('nine-path-matrix.json').write_text(json.dumps(matrix,indent=2)+'\n')
assert all(states[t]['execution_status']=='PASS' for t in ('RR-091','RR-380'))
print('registered',len(matrix),sum(x['oldLines']for x in matrix),sum(x['currentLines']for x in matrix),sum(y['current'][1]-y['current'][0]+1 for x in matrix for y in x['currentRanges'] if y['kind']!='equal' and y['current']))
for c,m in [('hotel-context.js','nsp-hotel-context-ui.js'),('hotel-pagination.js','nsp-hotel-pagination.js')]:
 a,b=[pathlib.Path('repo/server/Editor',x).read_bytes() for x in (c,'parts/scripts/'+m)]
 assert b==b'\n'+a
 print(c,sha(a),m,sha(b))
screens=[]
for x in csv.DictReader((r/'RR-380/current-linked-screenshots.tsv').open(),delimiter='\t'):
 f=pathlib.Path(d,'output/RR-380',x['local_capture']);b=f.read_bytes(); assert len(b)==int(x['size']) and sha(b)==x['sha256'] and b.startswith(b'\x89PNG\r\n\x1a\n')
 rec=r/'RR-380'/(x['actual_attempt']+'-browser-results.json');assert sha(b) in rec.read_text()
 screens.append({**x,'committedReceiptSHA256':sha(rec.read_bytes())})
pathlib.Path('historical-check.json').write_text(json.dumps(screens,indent=2)+'\n')
print('historical PNGs',len(screens))
