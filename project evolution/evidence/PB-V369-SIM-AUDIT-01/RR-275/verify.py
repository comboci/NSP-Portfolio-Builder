import pathlib as p,json,hashlib,difflib
j=json.load(open('matrix.json'))
def h(b):return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
result=[]; tot=0
for x in j:
 name=x['path'].split('/')[-1]; old,new=x['git_blob'],x['current']
 if old==new:
  result.append({**x,'mode':'exact carried baseline','currentLines':x['lines'],'deltaLines':0}); continue
 a,b=[p.Path(k+'-'+name).read_bytes() for k in ('old','new')]
 assert h(a)==old and h(b)==new and hashlib.sha256(a).hexdigest()==x['sha256'],name
 oldL,newL=a.splitlines(),b.splitlines(); assert len(oldL)==x['lines']
 ops=difflib.SequenceMatcher(None,oldL,newL,autojunk=False).get_opcodes()
 assert [i for _,_,_,s,e in ops for i in range(s,e)]==list(range(len(newL)))
 tot+=sum(e-s for k,_,_,s,e in ops if k!='equal')
 result.append({**x,'currentLines':len(newL),'mode':'exact diffs','deltaLines':sum(e-s for k,_,_,s,e in ops if k!='equal'),'newSHA256':hashlib.sha256(b).hexdigest(),'zeroBasedReviewRanges':ops})
 with open('delta-'+name+'.patch','w') as f:f.writelines(difflib.unified_diff(a.decode().splitlines(True),b.decode().splitlines(True)))
p.Path('verified-ranges.json').write_text(json.dumps(result,indent=2)+'\n'); print(len(result),sum(x['lines']for x in result),sum(x['currentLines']for x in result),tot)
