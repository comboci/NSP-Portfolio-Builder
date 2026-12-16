import csv,hashlib,json,pathlib,re,subprocess,sys,yaml
root=pathlib.Path(sys.argv[1]); evidence=root/'project evolution/evidence/PB-V369-SIM-AUDIT-01/RR-278'
prev=json.loads((evidence/'pinned-source-and-exact-coverage.json').read_text())
ranges=list(csv.DictReader((evidence/'reviewed-line-ranges.tsv').open(),delimiter='\t'))
def file(p):return (root/p).read_text()
def git(*args):return subprocess.check_output(['git','-C',str(root),*args],text=True).strip()
rows=[]
for x in prev['entries']:
 path=x['path']; contents=(root/path).read_bytes()
 gitHash=hashlib.sha1(b'blob '+str(len(contents)).encode()+b'\0'+contents).hexdigest()
 assert gitHash==git('rev-parse','HEAD:'+path)==x['git_blob']
 assert hashlib.sha256(contents).hexdigest()==x['sha256']
 assert len(contents.splitlines())==x['lines']
 notes=[r for r in ranges if r['path']==path]
 assert [(int(r['first_line']),int(r['last_line'])) for r in notes]==[tuple(r) for r in x['contiguous_reviewed_ranges']]
 assert [i for r in notes for i in range(int(r['first_line']),int(r['last_line'])+1)]==list(range(1,x['lines']+1))
 rows.append({**x,'exactByteCarry':True,'notes':notes})
workflows={}
for rel in [x['path'] for x in rows if x['path'].endswith('.yml')]:
 w=yaml.load(file(rel),Loader=yaml.BaseLoader)
 assert set(w['on'])=={'workflow_dispatch'} and w['permissions']=={'contents':'read'}
 assert 'deploy' not in w['jobs'] and 'workflow_call' not in w['on']
 workflows[rel]={'trigger':list(w['on']),'permissions':w['permissions'],'jobs':list(w['jobs'])}
def line(p,needle):
 return [i for i,l in enumerate(file(p).splitlines(),1) if needle in l]
activate='deployment/Activate-NSPPortfolioRelease.ps1';common='deployment/NSPPortfolio.Common.ps1';install='deployment/Install-NSPPortfolioIis.ps1';package='deployment/Test-NSPPortfolioPackage.ps1'
rc=line(activate,"Set-Content -LiteralPath ($journal+'.result')"); assert len(rc)==2
guard=line(common,"Test-Path -LiteralPath ($journal.FullName+'.result')");assert len(guard)==1
empty=line(package,"-Value '{}'");assert 46 in empty
iis=line(install,'$sm.CommitChanges()');acl=line(install,'IIS AppPool\\NSPPortfolioPool:(OI)(CI)');assert len(iis)==1 and len(acl)==2 and iis[0]<min(acl)
stage=line(common,"New-Item -ItemType Directory -Path $dest");copy=line(common,"Copy-Item -LiteralPath");assert len(stage)==1 and len(copy)==1 and stage[0]<copy[0]
block=file(common).split('$expected=@(',1)[1].split(')',1)[0]
powershell=set(re.findall(r"'([^']+)'",block));assert len(powershell)==11
node=set(json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./scripts/build-evidence.cjs').required))"],cwd=root,text=True)))
actual=json.loads((evidence/'published-v400-proof-powershell-parity.json').read_text())
assert len(node)==16 and sorted(node-powershell)==actual['missing'] and not powershell-node
out={'head':git('rev-parse','HEAD'),'tree':git('rev-parse','HEAD^{tree}'),'historicalSourceCommit':prev['productCommit'],
 'files':rows,'unchangedLines':sum(x['lines'] for x in rows),'changedLines':0,'workflows':workflows,
 'RR-388':{'resultDirectWrites':rc,'presenceOnlyGuard':guard,'testUsesEmptyResult':empty},
 'RR-389':{'iisCommit':iis[0],'laterRequiredAcls':acl,'createFinalDirectory':stage[0],'thenCopy':copy[0]},
 'RR-390':{'powerShellRows':len(powershell),'nodeRows':len(node),'missingInPowerShell':sorted(node-powershell),'historicalArtifactReceipt':actual}}
print(json.dumps(out,indent=2))
