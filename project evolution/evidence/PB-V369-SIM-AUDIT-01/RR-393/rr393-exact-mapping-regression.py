import os,re,sys,pathlib,subprocess,json,hashlib
stage=pathlib.Path.cwd().parent
assert stage.parent==pathlib.Path('/dev/shm') and stage.name.startswith('pb-rr393-mappings-')
assert (stage/'.disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01-RR393-MAPPING-SDK'
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
e=stage/'evidence'; tool=pathlib.Path('scripts/verify-native-build-policy.cjs')
frontend=pathlib.Path('server/Frontend/Frontend.targets'); orig=frontend.read_bytes(); xml=orig.decode()
baseline=(e/'baseline-verifier.cjs').read_bytes(); candidate=(e/'candidate-verifier.cjs').read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
raw=pathlib.Path('server/Frontend/src/Rr393OrdinaryFixture.txt')
assert not raw.exists()
raw.write_text('ordinary disposable MSBuild item membership fixture\n')
files=['portfolio-app.js','portfolio-module.js','portfolio-account.js','frontend-proof.json']
def item(el):
 return xml.replace('<ItemGroup>','<ItemGroup>\n    '+el,1)
def mod(old,new):
 assert old in xml;return xml.replace(old,new,1)
cases=[('ordinary full V435',xml,0,'PASS native SDK item evaluation')]
cases.extend((f'missing explicit {f}',xml.replace('Frontend/dist/'+f+(';' if f!=files[-1] else ''),'',1).replace(';" Link=', '" Link=',1),1,'missing explicit Frontend content item: frontend/dist/'+f) for f in files)
cases.extend([
 ('wrong TargetPath',mod('TargetPath="EditorSource/frontend/%(Filename)%(Extension)"','TargetPath="EditorSource/testing-copy/%(Filename)%(Extension)"'),1,'Frontend TargetPath mismatch'),
 ('wrong Link',mod('Link="EditorSource/frontend/%(Filename)%(Extension)"','Link="EditorSource/testing-copy/%(Filename)%(Extension)"'),1,'Frontend Link mismatch'),
 ('wrong output copy',mod('CopyToOutputDirectory="PreserveNewest"','CopyToOutputDirectory="Never"'),1,'Frontend output copy mismatch'),
 ('wrong publish copy',mod('CopyToPublishDirectory="PreserveNewest"','CopyToPublishDirectory="Never"'),1,'Frontend publish copy mismatch'),
 ('duplicate frontend Content',item('<Content Include="Frontend/dist/portfolio-app.js" Link="EditorSource/frontend/portfolio-app.js" TargetPath="EditorSource/frontend/portfolio-app.js" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />'),1,'duplicate Frontend content item'),
 ('unrelated alias to frontend output',item('<Content Include="../global.json" Link="EditorSource/frontend/frontend-proof.json" TargetPath="EditorSource/frontend/frontend-proof.json" />'),1,'unexpected Frontend content item'),
])
cases.extend((f'raw Frontend in {kind}',item(f'<{kind} Include="Frontend/src/Rr393OrdinaryFixture.txt" />'),1,'unexpected Frontend content item' if kind=='Content' else kind+' must not include Frontend inputs') for kind in ['Compile','Content','EmbeddedResource'])
results=[]
cmd=['node',str(tool),'--evaluate']
def run(version,name,text,expected,expected_msg):
 tool.write_bytes(version);frontend.write_text(text)
 proc=subprocess.run(cmd,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45)
 results.append(dict(version='candidate' if version==candidate else 'as-committed',case=name,exit=proc.returncode,output=proc.stdout.replace(str(stage),'<disposable-lab>')))
 assert proc.returncode==expected and expected_msg in proc.stdout,(name,proc.stdout)
try:
 for name,text,expected,msg in cases:
  if name in ['ordinary full V435','missing explicit frontend-proof.json','wrong TargetPath','raw Frontend in Compile','raw Frontend in Content','raw Frontend in EmbeddedResource']:
   run(baseline,name,text,0,'PASS native SDK item evaluation')
  run(candidate,name,text,expected,msg)
finally:
 frontend.write_bytes(orig);tool.write_bytes(candidate);raw.unlink()
 assert frontend.read_bytes()==orig
receipt={'scope':'real read-only .NET SDK evaluation of benign temporary MSBuild declarations; no restore, target builds, runtime, browser, CI, or deployment','baselineSha256':sha(baseline),'candidateSha256':sha(candidate),'restoredFrontendTargetsSha256':sha(orig),'candidateControls':len(cases),'results':results}
(e/'regression-results.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(f'{len(results)} actual tool runs; {len(cases)} candidate controls, {len(results)-len(cases)} baseline contrasts.')
