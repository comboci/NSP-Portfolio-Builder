import hashlib,json,os,pathlib,shutil,sqlite3,subprocess,sys
stage=pathlib.Path.cwd().parent
assert stage.parent==pathlib.Path('/dev/shm') and stage.name.startswith('pb-rr414-')
assert (stage/'.disposable').read_text().strip()=='PB-V369-SIM-AUDIT-01-RR414-SQLITE'
assert [l.split(':')[0].strip() for l in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]]==['lo']
fo=stage/'fixtures'; e=stage/'evidence'
candidate=pathlib.Path('scripts/sqlite-audit.py').resolve(); baseline=e/'baseline-sqlite-audit.py'
digest=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
schema=pathlib.Path('server/Sqlite/schema3.sql').read_text()
def prepare(name,commands,source=schema):
 p=fo/(name+'.db')
 assert not p.exists()
 with sqlite3.connect(p) as db:
  if source:db.executescript(source)
  if commands:db.executescript(commands)
 return p
genuine=fo/'server-actual-app-snapshot.db'; legacy=fo/'legacy-migrated.db'
empty=prepare('canonical-schema3','')
wrongid=prepare('wrong-application-id','PRAGMA application_id=0;')
wrongversion=prepare('wrong-user-version','PRAGMA user_version=2;')
missing=prepare('missing-workspace','DROP TABLE PB_Workspace;')
bad_columns=prepare('missing-project-column','ALTER TABLE PB_Project RENAME COLUMN Name TO ProjectDisplayName;')
bad_pk=prepare('missing-primary-key','',schema.replace('PRIMARY KEY(ProjectId,AssetSha256), ', '',1))
bad_relationship=prepare('missing-declared-foreign-key','',schema.replace(', FOREIGN KEY(ProjectId) REFERENCES PB_Project(Id) ON DELETE CASCADE', '',1))
bad_ledger=prepare('incomplete-schema-ledger','DELETE FROM PB_Schema WHERE Version=2;')
bad_rows=prepare('foreign-key-integrity-failure',"INSERT INTO PB_Portfolio(ProjectId,Id,Name,Position) VALUES('missing','disposable','example',0);")
unknown=prepare('unrecognized-ordinary-sqlite','CREATE TABLE Notes(Id INTEGER PRIMARY KEY, Note TEXT);',None)
corrupt=fo/'invalid-ordinary-file.db';corrupt.write_bytes(b'Not a SQLite database. Ordinary local text fixture.\n')
def facts(p):
 with sqlite3.connect(p.resolve().as_uri()+'?mode=ro',uri=True) as db:
  return {k:db.execute('PRAGMA '+k).fetchall() for k in ('application_id','user_version','integrity_check','foreign_key_check')}
def capture(tool,fixture,code):
 before=digest(fixture); stat=fixture.stat(); assert fresh(fixture)
 proc=subprocess.run([sys.executable,str(tool),str(fixture)],capture_output=True,text=True,timeout=40)
 assert proc.returncode==code,(fixture.name,proc.stderr,proc.stdout)
 assert digest(fixture)==before and fixture.stat().st_mtime_ns==stat.st_mtime_ns and fresh(fixture),fixture
 return dict(case=fixture.name,tool='candidate' if tool==candidate else 'as-committed',exit=proc.returncode,dbSha256Unchanged=before,dbMtimeUnchanged=True,noSidecarsCreated=True,report=json.loads(proc.stdout) if proc.stdout else None,stderr=proc.stderr)
def fresh(p):return not any(pathlib.Path(str(p)+ext).exists() for ext in ('-wal','-shm','-journal'))
for p in fo.glob('*.db'):p.chmod(0o444)
all_results=[]
old=capture(baseline,genuine,1); all_results.append(old); assert len(old['report']['missing_tables'])==40 and old['report']['integrity_check']=='ok' and old['report']['foreign_key_violations']==[]
prior_legacy=capture(baseline,legacy,0);new_legacy=capture(candidate,legacy,0);all_results.extend([prior_legacy,new_legacy]);assert prior_legacy['report']==new_legacy['report']
for p in [genuine,empty,wrongid,wrongversion,missing,bad_columns,bad_pk,bad_relationship,bad_ledger,bad_rows,unknown,corrupt]:
 result=capture(candidate,p,0 if p in [genuine,empty] else 2 if p==corrupt else 1);all_results.append(result);doc=result['report']
 if p in [genuine,empty]:
  assert doc['database_kind']=='portfolio_server_sqlite' and doc['schema_migrations']==[1,2,3] and doc['integrity_check']=='ok' and doc['foreign_key_violations']==[]
  assert facts(p)=={'application_id':[(1314082896,)],'user_version':[(3,)],'integrity_check':[('ok',)],'foreign_key_check':[]}
 if p==wrongid: assert 'Unexpected server application_id' in doc['schema_errors']
 if p==wrongversion: assert 'Unsupported server user_version' in doc['schema_errors']
 if p==missing: assert doc['missing_tables']==['PB_Workspace']
 if p==bad_columns: assert doc['missing_columns']=={'PB_Project':['Name']}
 if p==bad_pk: assert doc['tables_missing_required_primary_keys']==['PB_ProjectAsset']
 if p==bad_relationship: assert doc['tables_missing_required_foreign_keys']==['PB_Portfolio']
 if p==bad_ledger: assert 'Unexpected server schema migration ledger' in doc['schema_errors']
 if p==bad_rows: assert len(doc['foreign_key_violations'])==1 and doc['integrity_check']=='ok'
 if p==unknown: assert doc['database_kind']=='unrecognized_sqlite'
 if p==corrupt: assert 'not a database' in result['stderr']
receipt=dict(scope='Disposable actual Portfolio-generated database cloned via sqlite backup; independent official schema-3 and actual native migrations 001–013; ordinary invalid fixture controls; CLI only; every audited file opened read-only and remained exact.',main='1db5ebc2d0de32bbdfa65a4dec7679d61b3334ab',tree='dc7acf7349cd912f9c060593d423fee40dd7b3d7',sqlite=sqlite3.sqlite_version,python=sys.version.split()[0],schemaSha256=digest(pathlib.Path('server/Sqlite/schema3.sql')),migrations=[{'file':p.name,'sha256':digest(p)} for p in sorted(pathlib.Path('src-tauri/migrations').glob('*.sql'))],oldToolSha256=digest(baseline),candidateToolSha256=digest(candidate),verifiedLegacyReportUnchanged=True,priorFixtureNote='First PK-negative declaration removed a referenced parent key and SQLite correctly returned foreign key mismatch exit 2; chose a leaf key so structured missing-PK result could be independently witnessed.',actualServerIndependentFacts=facts(genuine),auditedInputMode='0444 file, sqlite mode=ro and candidate PRAGMA query_only=ON; no DB writes/migrations by auditor',results=all_results)
(e/'V435-readonly-sqlite-audit-candidate.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(f'{len(all_results)} exact CLI executions; digest, mtime and no sidecars witnessed; legacy reports identical.')
