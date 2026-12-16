import os,sys,pathlib,subprocess,shutil,json,hashlib,re,math
root=pathlib.Path.cwd().resolve()
assert root.parent==pathlib.Path('/dev/shm') and root.name.startswith('pb-rr391-exact-')
assert (root/'.disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01-RR391-AUTHORING'
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
repo=root/'repo'; e=root/'evidence'; sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
iran='docs/map-sources/iran-provinces.vector.json'; world='docs/map-sources/world-countries.vector.json'
resume='server/Editor/parts/scripts/nsp-resume-map.js'; selected={iran,world,resume}
html='server/Editor/portfolio-editor.html.in'; website='server/Editor/parts/scripts/nsp-website.js'; pagination='server/Editor/parts/scripts/nsp-hotel-pagination.js'
tool='scripts/prepare-iran-map.cjs'
def snapshot(clone):
 return {str(p.relative_to(clone)):sha(p) for p in clone.rglob('*') if p.is_file()}
def append(p,s):
 with p.open('ab') as f:f.write(s)
def setup(label,version,marker=None,marker_form='missing',stale=True,authored=False):
 case=root/('verified-'+label); shutil.copytree(repo,case)
 shutil.copyfile(e/(version+'-prepare-iran-map.cjs'),case/tool)
 if stale:
  for p in (iran,world):append(case/p,b'\n')
  append(case/resume,b'\n// disposable stale map mirror\n')
 if authored:
  for p in (website,pagination):append(case/p,b'\n// independent disposable authored revision\n')
 if marker:
  text=(case/html).read_text(); token='<!-- NSP:include '+marker+' -->';assert text.count(token)==1
  (case/html).write_text(text.replace(token,token+token if marker_form=='duplicate' else '<!-- disposable omitted map include -->'))
 return case
def run(case,version,expected,changes=None,needle=None,injected=False):
 before=snapshot(case); times={p:(case/p).stat().st_mtime_ns for p in selected}; unrelated={p:(case/p).stat().st_ino for p in [website,pagination]}
 cmd=['node','--max-old-space-size=256']
 if injected:
  fault=root/'ordinary-rename-fixture.cjs'
  fault.write_text("""const fs=require('node:fs');const orig=fs.renameSync;let one=false;
fs.renameSync=(src,dest)=>{
 if(!one&&String(src).endsWith('/next')&&String(dest).endsWith('/docs/map-sources/iran-provinces.vector.json')){
  one=true;throw new Error('ordinary disposable rename failure after first target');
 }
 return orig(src,dest);
};
""")
  cmd+=['--require',str(fault)]
 cmd+=[tool]
 p=subprocess.run(cmd,cwd=case,capture_output=True,text=True,timeout=60)
 after=snapshot(case)
 changed={k for k in before.keys()|after.keys() if before.get(k)!=after.get(k)}
 assert p.returncode==expected,(case.name,p.stderr)
 if changes is not None:assert changed==set(changes),(case.name,changed)
 if needle:assert needle in p.stderr,p.stderr
 assert not list(case.rglob('*.nsp-authoring.tmp')) and not list(case.rglob('.nsp-map-authoring-*'))
 if not changed and expected==0:assert times=={p:(case/p).stat().st_mtime_ns for p in selected}
 result={'case':case.name,'version':version,'exit':p.returncode,'changedBytes':sorted(changed),'untouchedNonMapFiles':set(before).difference(selected).isdisjoint(changed),'beforeWatched':{k:before[k] for k in sorted(selected|{website,pagination})},'afterWatched':{k:after[k] for k in sorted(selected|{website,pagination})},'replacedUnrelatedInodes':[k for k,v in unrelated.items() if (case/k).stat().st_ino!=v],'stderr':p.stderr.replace(str(root),'<disposable-lab>')}
 if case.name not in {'verified-old-normal-authored-inputs','verified-candidate-pinned-map-success'}:shutil.rmtree(case)
 return result
r=[]
c=setup('old-omitted-map-include','baseline','@iran-map')
r.append(run(c,'as-committed',1,{iran,world},'Missing or ambiguous editor include: @iran-map'))
c=setup('old-normal-authored-inputs','baseline')
result=run(c,'as-committed',0)
assert result['untouchedNonMapFiles'] and set(result['replacedUnrelatedInodes'])=={website,pagination},result
r.append(result);old=c
c=setup('old-with-independent-ordinary-authored-mirror','baseline',authored=True)
result=run(c,'as-committed',0)
assert {website,pagination}<=set(result['changedBytes']),result
r.append(result)
c=setup('candidate-with-independent-ordinary-authored-mirror','candidate',authored=True)
r.append(run(c,'candidate',0,selected))
assert not r[-1]['replacedUnrelatedInodes']
for marker,form in [('@world-map','missing'),('@iran-map','duplicate'),('parts/scripts/nsp-resume-map.js','missing')]:
 c=setup('candidate-'+marker.split('/')[-1]+form,'candidate',marker,form)
 r.append(run(c,'candidate',1,set(),'Missing or ambiguous editor include: '+marker))
c=setup('candidate-ordinary-replacement-failure','candidate')
r.append(run(c,'candidate',1,set(),'ordinary disposable rename failure after first target',True))
c=setup('candidate-unrelated-missing-marker','candidate','parts/scripts/nsp-website.js')
r.append(run(c,'candidate',0,selected))
c=setup('candidate-pinned-map-success','candidate')
r.append(run(c,'candidate',0,selected)); success=c
r.append(run(c,'candidate-no-op-rerun',0,set()))
geometries=[]
for n,regions,cities in [(iran,31,69673),(world,177,0)]:
 p=success/n; data=json.loads(p.read_bytes()); assert p.read_bytes()==(old/n).read_bytes() and p.read_bytes()==(repo/n).read_bytes()
 rows=data['provinces']; assert len(rows)==len({x['id'] for x in rows})==regions and len(data['cities'])==cities
 assert all(x['en'] and x['fa'] and len(x['label'])==2 and all(math.isfinite(v) for v in x['label']) for x in rows)
 pattern=re.compile(r'(?:M-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?:L-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)+Z)+')
 paths=[path for row in rows for path in row['paths']]
 assert all(pattern.fullmatch(x) for x in paths)
 geometries.append({'path':n,'sha256':sha(p),'bytes':p.stat().st_size,'dimensions':[data['width'],data['height']],'regionCount':regions,'cityCount':cities,'pathCount':len(paths),'sameBytesAsPinnedAndBaseline':True})
expected_resume=b'\n'+(repo/'graphics-core/resume-map.js').read_bytes().replace(b'\r\n',b'\n')
assert (success/resume).read_bytes()==expected_resume==(repo/resume).read_bytes()
packet={'scope':'No app, browser, CI, deployment or repository generation. All execution is processes inside a disposable source clone; ordinary rename I/O interruption modeled at second replacement, not a process or disk crash.','main':'9d0f21a45e0f07e260530ad830d569cf24438667','tree':'cc2de369f1ecdc32615c832272ffb64387926469','baselineToolSha256':sha(e/'baseline-prepare-iran-map.cjs'),'candidateToolSha256':sha(e/'candidate-prepare-iran-map.cjs'),'node':subprocess.check_output(['node','--version'],text=True).strip(),'currentBaselineNote':'Pinned latest Website and Hotel Pagination data are currently identical to their canonical sources; the committed generator replaces both file inodes, not their content, on those exact bytes. Independent ordinary authored marker fixture shows actual bytes lost if there is a legitimate unrelated difference.','mapResults':geometries,'resumeMapMirror':{'path':resume,'sha256':sha(success/resume),'equalsExactCanonicalAndPinned':True},'cases':r}
(e/'RR-391-exact-rerun.json').write_text(json.dumps(packet,indent=2)+'\n')
print(f'{len(r)} exact node CLI executions; pinned map/geometry parity and cleanup verified.')
