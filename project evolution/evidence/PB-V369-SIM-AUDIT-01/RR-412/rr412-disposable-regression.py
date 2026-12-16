import os,pathlib,subprocess,re,json,sys,hashlib
root=pathlib.Path.cwd().resolve(); assert root.parent.name.startswith('pb-rr412-') and root.parent.parent==pathlib.Path('/dev/shm')
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
p=root/'server/NSP.Portfolio.Server.csproj'; old=p.read_bytes()
script=root/'scripts/verify-native-build-policy.cjs'; h=lambda s:hashlib.sha256(s).hexdigest()
xml=old.decode()
pat=r'<DefaultItemExcludes>([^<]+)</DefaultItemExcludes>'
body=re.search(pat,xml)[1]; tokens=body.split(';')
assert tokens==['$(DefaultItemExcludes)','tests/**','artifacts/**','outputs/**','TestResults/**','Editor/**/*.test.cjs','Editor/parts/**','Frontend/**']
def body_case(values):
 return re.sub(pat,lambda _: '<DefaultItemExcludes>'+';'.join(values)+'</DefaultItemExcludes>',xml,count=1)
cases=[('unchanged-original-project',xml,0,'PASS native SDK item evaluation')]
cases.extend(('missing '+tok,body_case([x for x in tokens if x!=tok]),1,'DefaultItemExcludes missing required token: '+tok) for tok in tokens)
cases.extend([
 ('lookalike substring',body_case([*tokens[:-1],'Frontend/**x']),1,'DefaultItemExcludes missing required token: Frontend/**'),
 ('unexpected token',body_case([*tokens,'Unrelated/**']),1,'must not contain unexpected or duplicate tokens'),
 ('duplicate token',body_case([*tokens,'Frontend/**']),1,'must not contain unexpected or duplicate tokens'),
 ('format or order only',body_case([tokens[0],*(f'  {x}  ' for x in reversed(tokens[1:]))]),0,'PASS native SDK item evaluation'),
 ('named XML comment ignored',xml.replace('<DefaultItemExcludes>','<!-- <DefaultItemExcludes>placeholder</DefaultItemExcludes> -->\n    <DefaultItemExcludes>',1),0,'PASS native SDK item evaluation'),
 ('two property entries rejected',xml.replace('</DefaultItemExcludes>','</DefaultItemExcludes>\n    <DefaultItemExcludes>Frontend/**</DefaultItemExcludes>',1),1,'expected one project DefaultItemExcludes property'),
 ('downstream embedded link still required',xml.replace('NSP.Portfolio.Server.sqlite-schema3.sql','NSP.Portfolio.Server.rr412-sqlite-schema3.sql',1),1,'EmbeddedResource Include'),
])
r=[]
try:
 for name,fixture,code,needle in cases:
  p.write_text(fixture)
  out=subprocess.run(['node',str(script),'--evaluate'],cwd=root,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=75)
  r.append(dict(case=name,expectedExit=code,actualExit=out.returncode,matched=needle in out.stdout,output=out.stdout.replace(str(root),'<disposable-rr412>')))
  assert out.returncode==code and needle in out.stdout,(name,out.stdout)
  if code==1:assert 'PASS native SDK item evaluation' not in out.stdout
finally:
 p.write_bytes(old)
 assert p.read_bytes()==old
 plist={'scope':'benign temporary project declaration variants in loopback-only disposable clone; complete verifier unchanged downstream','candidateSha256':h(script.read_bytes()),'projectRestoredSha256':h(p.read_bytes()),'cases':r}
 pathlib.Path(sys.argv[1]).write_text(json.dumps(plist,indent=2)+'\n')
print(f'{len(r)}/{len(cases)} expected complete verifier outcomes; original project bytes restored')
