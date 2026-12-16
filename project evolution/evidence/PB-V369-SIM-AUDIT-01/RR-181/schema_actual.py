"""Inventory schema created by the actual server provisioning path, not by the harness."""
import hashlib, json, os, pathlib, re, sqlite3, subprocess, tempfile, time, urllib.request
lab=pathlib.Path(os.environ["PB_LAB"]).resolve()
assert (lab/".pb-disposable").read_text().strip()=="PB-V369-SIM-AUDIT-01"
assert [row.split(":")[0].strip() for row in pathlib.Path("/proc/net/dev").read_text().splitlines()[2:]]==["lo"]
repo=lab/"repo"; server=repo/"server"; out=lab/"output/RR-181"; out.mkdir(parents=True,exist_ok=True)
data=pathlib.Path(tempfile.mkdtemp(prefix="rr181-real-provisioned-",dir=lab/"data"))
dbfile=data/"database/Portfolio.db"
env={**os.environ,"Portfolio__DataRoot":str(data),"Portfolio__AllowAnonymousLoopback":"true","ASPNETCORE_ENVIRONMENT":"Development","DOTNET_ENVIRONMENT":"Development"}
args=["dotnet",str(server/"bin/Release/net10.0/NSP.Portfolio.Server.dll")]
with (out/"actual-initialize.log").open("w") as log:
 subprocess.run([*args,"--initialize-sqlite"],cwd=server,env=env,stdout=log,stderr=subprocess.STDOUT,check=True,timeout=30)
assert dbfile.is_file()
schema=(server/"Sqlite/schema3.sql").read_text()
source=(server/"PortfolioDatabase.cs").read_text()
assert "NSP.Portfolio.Server.sqlite-schema3.sql" in source
expected={(k.lower(),n):" ".join(sql.rstrip(";").split()) for k,n,sql in [(k,n,m.group(0)) for m in re.finditer(r"^CREATE\s+(TABLE|INDEX|TRIGGER|VIEW)\s+(\w+).+;$",schema,re.M) for k,n in [m.groups()]]}
with (out/"actual-kestrel.log").open("w") as log:
 proc=subprocess.Popen(args,cwd=server,env=env,stdout=log,stderr=subprocess.STDOUT)
 try:
  url="http://127.0.0.1:"+os.environ["PB_APP_PORT"]+"/api/health"
  for _ in range(100):
   try:
    with urllib.request.urlopen(url,timeout=1) as r: status=r.status; health=json.load(r)
    break
   except OSError: time.sleep(.1)
  else: raise RuntimeError("Actual app did not become healthy")
  assert status==200 and health["databaseProvider"]=="SQLite",health
  db=sqlite3.connect(dbfile.as_uri()+"?mode=ro",uri=True);db.row_factory=sqlite3.Row
  rows=lambda s:[dict(r) for r in db.execute(s)]
  def scalar(s): return db.execute(s).fetchone()[0]
  def quoted(x): return "'"+x.replace("'","''")+"'"
  master=rows("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name")
  found={(o["type"],o["name"]):" ".join(o["sql"].split()) for o in master if not o["name"].startswith("sqlite_")}
  assert found==expected,(sorted(set(expected)-set(found)), sorted(set(found)-set(expected)),[k for k,v in found.items() if k in expected and expected[k]!=v])
  tables=[o["name"] for o in master if o["type"]=="table"]
  indices=[o["name"] for o in master if o["type"]=="index"]
  report={"status":"PASS","health":health,"httpStatus":status,"sqliteInspectorVersion":sqlite3.sqlite_version,
   "schemaReference":"server/Sqlite/schema3.sql","schemaSha256":hashlib.sha256(schema.encode()).hexdigest(),"actualMasterSqlExactAfterWhitespaceNormalization":True,
   "databaseFileName":dbfile.name,"applicationId":scalar("PRAGMA application_id"),"userVersion":scalar("PRAGMA user_version"),
   "schemaVersionRows":[r["Version"] for r in rows("SELECT Version FROM PB_Schema ORDER BY Version")],"journalMode":scalar("PRAGMA journal_mode"),
   "integrity":scalar("PRAGMA integrity_check"),"foreignKeyCheck":rows("PRAGMA foreign_key_check"),
   "tableDetails":{n:{"columns":rows(f"PRAGMA table_xinfo({quoted(n)})"),"foreignKeys":rows(f"PRAGMA foreign_key_list({quoted(n)})"),"indexes":rows(f"PRAGMA index_list({quoted(n)})")} for n in tables},
   "indexDetails":{n:rows(f"PRAGMA index_xinfo({quoted(n)})") for n in indices},
   "triggers":[o for o in master if o["type"]=="trigger"],"sqliteMaster":master,
   "connectionPolicySource":["ForeignKeys=true", "PRAGMA foreign_keys", "PRAGMA synchronous=FULL", 'Mode=SqliteOpenMode.ReadWrite']}
  assert all(x in source for x in report["connectionPolicySource"])
  assert (report["applicationId"],report["userVersion"],report["schemaVersionRows"],report["journalMode"],report["integrity"],report["foreignKeyCheck"])==(1314082896,3,[1,2,3],"wal","ok",[])
  assert sum(len(t["foreignKeys"]) for t in report["tableDetails"].values())==5
  db.close()
  (out/"results.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
  print("PASS",len(found),"declared schema objects,",len(master),"including SQLite internals; all table/index/FK definitions inventoried;",report["journalMode"],report["integrity"])
 finally:
  proc.terminate()
  try: proc.wait(timeout=5)
  except subprocess.TimeoutExpired: proc.kill();proc.wait()
