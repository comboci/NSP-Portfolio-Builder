import os,json,subprocess,pathlib,hashlib,re,csv,io,yaml
r=os.environ['R']; c='96c07d218bf183344a15131c410bf654eb942e57'; rel='bc6e99f4c6d474af5e7533bfa73d852614848e1b'; old='4f7a7b306db35063f848b058916fb7d57e7fd38b'; p='project evolution/evidence/PB-V369-SIM-AUDIT-01/'
def git(*a):return subprocess.check_output(['git','-C',r,*a])
def at(f,v=c):return git('show',v+':'+f)
def oid(f,v=c):return git('rev-parse',v+':'+f).decode().strip()
def sha(b):return hashlib.sha256(b).hexdigest()
def out(f,x):pathlib.Path('RR278-final/'+f).write_text(json.dumps(x,indent=2)+'\n')
prior=json.loads(at(p+'RR-278/pinned-source-and-exact-coverage.json')); ledger=json.loads(at('project evolution/Project-Evolution-V15.1.json'))
def task(x,k):
 if isinstance(x,dict):
  if x.get('id')==k:return x
  x=x.values()
 elif not isinstance(x,list):return
 for a in x:
  y=task(a,k)
  if y:return y
assert task(ledger,'RR-278')['source_paths']==[x['path'] for x in prior['entries']]
rows=[]; w={}
tsv=at(p+'RR-278/reviewed-line-ranges.tsv')
notes=list(csv.DictReader(io.StringIO(tsv.decode()),delimiter='\t'))
for x in prior['entries']:
 f=x['path']; b=at(f); assert b==at(f,old)==at(f,rel)==at(f,prior['productCommit'])
 assert oid(f)==x['git_blob'] and sha(b)==x['sha256'] and len(b.splitlines())==x['lines']
 ranges=[n for n in notes if n['path']==f]
 assert [[int(n['first_line']),int(n['last_line'])] for n in ranges]==x['contiguous_reviewed_ranges']
 assert [i for n in ranges for i in range(int(n['first_line']),int(n['last_line'])+1)]==list(range(1,x['lines']+1))
 rows.append(x|dict(v435_exact=True,v439_exact=True,mode='complete byte-equal carry',notes=ranges))
 if f.endswith('.yml'):
  y=yaml.load(b,Loader=yaml.BaseLoader)
  assert set(y['on'])=={'workflow_dispatch'} and y['permissions']=={'contents':'read'} and 'deploy' not in y['jobs']
  w[f]={'on':list(y['on']),'permissions':y['permissions'],'jobs':list(y['jobs'])}
def nl(f,n):return [i for i,l in enumerate(at('deployment/'+f).decode().splitlines(),1) if n in l]
a='Activate-NSPPortfolioRelease.ps1'; co='NSPPortfolio.Common.ps1'; i='Install-NSPPortfolioIis.ps1'; test='Test-NSPPortfolioPackage.ps1'
a388={'activate_direct_result_writes':nl(a,"Set-Content -LiteralPath ($journal+'.result')"),'presence_only_guard':nl(co,"Test-Path -LiteralPath ($journal.FullName+'.result')"),'package_test_empty_json':nl(test,"-Value '{}'")}
a389={'iis_commit':nl(i,'$sm.CommitChanges()'),'later_specific_acls':nl(i,'NSPPortfolioPool:(OI)(CI)'),'release_dir_create':nl(co,'New-Item -ItemType Directory -Path $dest'),'copy_after_create':nl(co,'Copy-Item -LiteralPath')}
print(len(rows),sum(x['lines'] for x in rows),w,a388,a389)
assert len(a388['activate_direct_result_writes'])==2 and a388['presence_only_guard']==[316] and a388['package_test_empty_json']==[44,46]
assert a389['iis_commit']==[100] and a389['later_specific_acls']==[102,104] and a389['release_dir_create'][0]<a389['copy_after_create'][0]
linked={}
for k in ['RR-278/pinned-source-and-exact-coverage.json','RR-278/reviewed-line-ranges.tsv','RR-278/recheck/static-audit.json','RR-388/file-only-candidate/assessment.md','RR-388/file-only-candidate/results/file-only-powershell.json']:
 linked[p+k]={'git_blob':oid(p+k),'sha256':sha(at(p+k))}
out('source-matrix.json',dict(main=c,tree=git('rev-parse',c+'^{tree}').decode().strip(),product=rel,v435=old,pinned=prior['productCommit'],unchangedLines=sum(x['lines'] for x in rows),changedLines=0,files=rows,workflow=w,RR388=a388,RR389=a389,prior=linked))
pathlib.Path('RR278-final/reviewed-line-ranges.tsv').write_bytes(tsv)
