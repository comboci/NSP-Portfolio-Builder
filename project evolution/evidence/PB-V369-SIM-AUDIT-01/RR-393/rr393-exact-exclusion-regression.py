import os,pathlib,subprocess,re,json,sys,hashlib
root=pathlib.Path.cwd().parent
assert root.parent==pathlib.Path('/dev/shm') and root.name.startswith('pb-rr393-mappings-')
assert (root/'.disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01-RR393-MAPPING-SDK'
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
e=root/'evidence'; p=pathlib.Path('server/NSP.Portfolio.Server.csproj'); tool=pathlib.Path('scripts/verify-native-build-policy.cjs')
authored=p.read_bytes(); current=tool.read_bytes(); historical=(e/'historic-verifier.cjs').read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
xml=authored.decode(); pat=r'<DefaultItemExcludes>([^<]+)</DefaultItemExcludes>'; original=re.search(pat,xml)[0]; tokens=re.search(pat,xml)[1].split(';')
assert tokens==['$(DefaultItemExcludes)','tests/**','artifacts/**','outputs/**','TestResults/**','Editor/**/*.test.cjs','Editor/parts/**','Frontend/**']
def changed(xs):return xml.replace(original,'<DefaultItemExcludes>'+';'.join(xs)+'</DefaultItemExcludes>',1)
r=[]
def run(label,body,script,exitcode,needle):
 p.write_text(body);tool.write_bytes(script)
 q=subprocess.run(['node',str(tool),'--evaluate'],text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45)
 assert q.returncode==exitcode and needle in q.stdout,(label,q.returncode,q.stdout)
 r.append(dict(case=label,expectedExit=exitcode,actualExit=q.returncode,output=q.stdout.replace(str(root),'<disposable-lab>')))
try:
 run('historical verifier on exact current XML',xml,historical,1,'verify-native-build-policy.cjs:17:')
 run('exact current verifier on exact current XML',xml,current,0,'PASS native SDK item evaluation')
 for token in tokens:run('omit required '+token,changed([x for x in tokens if x!=token]),current,1,'DefaultItemExcludes missing required token: '+token)
 run('order and surrounding whitespace are not policy changes',changed([tokens[0],*(f'  {x}  ' for x in reversed(tokens[1:]))]),current,0,'PASS native SDK item evaluation')
finally:
 p.write_bytes(authored);tool.write_bytes(current)
 assert p.read_bytes()==authored and tool.read_bytes()==current
(e/'exact-exclusion-regressions.json').write_text(json.dumps({'historicalVerifierSha256':sha(historical),'currentVerifierSha256':sha(current),'unchangedProjectSha256':sha(authored),'controls':r},indent=2)+'\n')
print(f'{len(r)} actual exclusion verifier outcomes on exact current CI tooling')
