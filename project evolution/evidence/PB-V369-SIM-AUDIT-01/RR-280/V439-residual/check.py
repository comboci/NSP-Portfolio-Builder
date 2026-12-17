import os,subprocess,pathlib,json,hashlib,re,collections,xml.etree.ElementTree as ET,posixpath,csv,io
R=os.environ['R']; P=pathlib.Path(os.environ['PUB']); head='5febf001036c7b9436106ba0fde45bc26a887bad'; product='bc6e99f4c6d474af5e7533bfa73d852614848e1b'; E='project evolution/evidence/PB-V369-SIM-AUDIT-01/'
def git(*a):return subprocess.check_output(['git','-C',R,*a])
def oid(f,v=head):return git('rev-parse',v+':'+f).decode().strip()
def at(f,v=head):return git('show',v+':'+f)
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(n,o):pathlib.Path(n).write_text(json.dumps(o,indent=2,ensure_ascii=False)+'\n')
def ref(f):return dict(path=f,git_blob=oid(f),sha256=sha(at(f)))
def parse(f):return json.loads(at(f))
def tasks(x):
 if isinstance(x,dict):
  if x.get('id') and x.get('mission')=='PB-V369-SIM-AUDIT-01':yield x
  x=x.values()
 elif not isinstance(x,list):return
 for a in x:yield from tasks(a)
ledger={x['id']:x for x in tasks(parse('project evolution/Project-Evolution-V15.1.json'))}
prior=parse(E+'RR-280/pinned-source-and-exact-coverage.json')
assert ledger['RR-280']['source_paths']==[x['path'] for x in prior['entries']]
notes=at(E+'RR-280/reviewed-line-ranges.tsv'); pathlib.Path('reviewed-line-ranges.tsv').write_bytes(notes)
rows=[]
def etree(t):return [t.tag,dict(sorted(t.attrib.items())),(t.text or '').strip(),[etree(x) for x in t]]
for x in prior['entries']:
 f=x['path']; current=at(f)
 assert current==at(f,product)==at(f,prior['productCommit']) and oid(f)==x['git_blob'] and sha(current)==x['sha256']
 assert len(current.splitlines())==x['lines']==sum(b-a+1 for a,b in x['contiguous_reviewed_ranges'])
 pub=(P/pathlib.Path(f).name).read_bytes()
 assert current==pub if f.endswith('.json') else etree(ET.fromstring(current))==etree(ET.fromstring(pub))
 rows.append(x|dict(nativeSha=sha(pub),nativeByteEqual=current==pub,semanticMatch=True))
j=parse('server/appsettings.json'); port=j['Portfolio']
assert j['ConnectionStrings']['Portfolio']=='' and port['DataRoot']=='' and not port['AllowAnonymousLoopback'] and port['DevelopmentLoopbackHosts']==[]
assert port['OfficeConnection']=={'AllowInsecureHttpLan':False,'AllowInsecureLanCredentials':False,'AllowedBaseUrls':[]} and set(port['HotelSource'].values())=={''}
assert not any(port['Access'].values())
wt=ET.fromstring(at('server/web.config'))
assert wt.find('location').attrib=={'path':'.','inheritInChildApplications':'false'}
assert wt.find('.//requestLimits').attrib=={'maxAllowedContentLength':'67108864'}
assert wt.find('.//aspNetCore').attrib['hostingModel']=='inprocess' and wt.find('.//aspNetCore').attrib['stdoutLogEnabled']=='false'

legacy='server/Editor/'; wrap=legacy+'portfolio-editor.html.in'
assembly=at(legacy+'assemble-editor.cjs').decode()
def grab(f):return at(f).decode().replace('\r\n','\n')
template=grab(wrap); assert template.count('@@NSP_BROWSER_VERSION@@')==3
version=parse('deployment.manifest.json')['version']; assert version=='439.0.0'
pattern=r'<!-- NSP:include ([^\r\n]+?) -->'
seen=re.findall(pattern,template); assert len(seen)==len(set(seen))
maps={'@world-map':'world-countries.vector.json','@iran-map':'iran-provinces.vector.json'}
aliases={'@sha256-http':'sha256-http.js','@storage-bridge':'storage-bridge.js'}
compose={'parts/scripts/app-bootstrap.js':['parts/fragments/workspace-model.js'],'parts/scripts/editor-engine.js':['parts/fragments/editor-inspector.js','parts/fragments/editor-pointer.js'],'parts/scripts/v265-repository-projects.js':['repository-bridge.js']}
for k,v in compose.items():assert "'"+k+"':Object.freeze(["+','.join("'"+s+"'" for s in v)+"])" in assembly
for k,v in (maps|aliases).items():assert "'"+k+"':'"+v+"'" in assembly
history=parse(E+'RR-291/active-map-source-check.json'); actual_maps=[]; paths=[]
def replacement(m):
 key=m[1]
 if key in maps:
  rel='docs/map-sources/'+maps[key]; b=at(rel); kind=key[1:-4]
  shipped=(P/'EditorSource/maps'/maps[key]).read_bytes()
  ts=parse(rel); old=next(s for s in history['sources'] if s['kind']==kind)
  assert b==shipped and sha(b)==old['sha256'] and oid(rel)==old['gitBlob']
  desc=dict(external=True,kind=kind,sha256=sha(b),bytes=len(b))
  actual_maps.append(dict(path=rel,descriptor=desc,keys=list(ts),reviewCarry=old,csproj_mapping_lines=[i for i,l in enumerate(grab('server/NSP.Portfolio.Server.csproj').splitlines(),1) if maps[key] in l]))
  assert actual_maps[-1]['csproj_mapping_lines']; paths.append(rel); return json.dumps(desc,separators=(',',':'))
 f=legacy+aliases.get(key,key); paths.append(f); body=grab(f); rx=r'^// NSP:compose ([^\r\n]+)\n'
 if key not in aliases:
  assert re.findall(rx,body,re.M)==compose.get(key,[])
  body=re.sub(rx,lambda x:grab(legacy+x[1]),body,flags=re.M)
 return body
actual=re.sub(pattern,replacement,template.replace('@@NSP_BROWSER_VERSION@@','439')).encode()
published=(P/'EditorSource/index.html').read_bytes(); assert actual==published
assert not re.search(b'<!-- NSP:include |// NSP:compose |@@NSP_BROWSER_VERSION@@',published)
known={'RR-394','RR-395'}
original_paths=set().union(*(set(v.get('source_paths',[])) for k,v in ledger.items() if re.fullmatch(r'RR-2(?:4[89]|[5-7][0-9]|80)',k)))
known_evidence_for=collections.defaultdict(list)
for x in ledger.values():
 for f in x.get('source_paths',[]):known_evidence_for[f].append((x['id'],x.get('execution_status')))
known3={'server/Editor/parts/styles/work-feature.css',*(x['path'] for x in actual_maps)}
assert known3 <= set(paths)
css='server/Editor/parts/styles/work-feature.css'; css_body=grab(css)
match=re.search(r'<style id="work-feature-css">(.*?)</style>',published.decode(),re.S)
assert match and match[1]==css_body
idx=grab('server/Frontend/src/index.tsx')
assert "../../Editor/parts/styles/work-feature.css?inline" in idx and '+workFeatureStyles+' in idx
frontdir=P/'EditorSource/frontend'; front=json.loads((frontdir/'frontend-proof.json').read_bytes())
assert len(front['files'])==3 and all(sha((frontdir/k).read_bytes())==v for k,v in front['files'].items())
prefix='server/Frontend/src/'
tree=set(git('ls-tree','-r','--name-only',product,'server/Frontend/src','server/Editor','graphics-core').decode().splitlines())
entries=[f for f in tree if f in [prefix+'index.tsx',prefix+'standalone.tsx',prefix+'account.tsx']]
# Structured relative static import scan; external package internals and dynamic nonliteral forms are out of scope.
rx=re.compile(r'''(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]([^'"\n]+)['"]''')
stack=list(entries); imported=set(); edges={}
while stack:
 f=stack.pop()
 if f in imported:continue
 imported.add(f)
 source=grab(f); e=set()
 for target in rx.findall(source):
  if not target.startswith('.'):continue
  raw=posixpath.normpath(posixpath.join(posixpath.dirname(f),target.split('?')[0]))
  dest=next((s for s in [raw,*(raw+k for k in ('.ts','.tsx','.js','.jsx','.css','.json')),*(raw+'/index'+k for k in ('.ts','.tsx','.js','.jsx'))] if s in tree),None)
  e.add(dest or 'unresolved:'+target)
  if dest and dest.startswith(prefix):stack.append(dest)
 edges[f]=sorted(e)
assert css in edges[prefix+'index.tsx']
resolved={x for v in edges.values() for x in v if not x.startswith('unresolved:')}
gaps=sorted((set(paths)|resolved|imported|{legacy+x for ls in compose.values() for x in ls})-original_paths)
print('parts',len(seen),'published bytes',len(published),'entries',entries,'static reachable',len(imported),'coverage',len(original_paths),'source gaps',gaps)
dump('current-exact-receipt.json',dict(main=head,tree=git('rev-parse',head+'^{tree}').decode().strip(),product=product,config=rows,configControls='neutral default and published parity pass; no runtime',assembler=dict(template=ref(wrap),implementation=ref(legacy+'assemble-editor.cjs'),partCount=len(seen),sourceParts=paths,compositions=compose,publishedSha=sha(published),publishedBytes=len(published),reconstructedExact=True),frontend=dict(entries=sorted(entries),edges=edges,proof=front),workCSS=dict(**ref(css),lines=len(css_body.splitlines()),assembledExact=True,reactIndex=ref(prefix+'index.tsx')),maps=actual_maps,inventory=sorted(str(x.relative_to(P/'EditorSource')) for x in (P/'EditorSource').rglob('*') if x.is_file()),scopeCoverage=dict(count=len(original_paths),rawDifferences=gaps,listedEvidence={k:known_evidence_for[k] for k in sorted(set(gaps)|known3)}),linked={k:dict(status=ledger[k]['execution_status'],dependencies=ledger[k]['prerequisites']) for k in ('RR-280','RR-394','RR-395','RR-291','RR-411')},historical=[ref(E+f) for f in ('RR-280/pinned-source-and-exact-coverage.json','RR-280/reachability-and-publish-controls.json','RR-291/active-map-source-check.json','RR-411/V435-readonly-work-rtl-observed.json')]))
