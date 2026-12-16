"""Actual offline backup-restore drill for the disposable Portfolio Builder lab."""
from pathlib import Path
import datetime, hashlib, json, os, resource, sqlite3, subprocess, sys, tempfile
resource.setrlimit(resource.RLIMIT_CORE,(0,0))
os.environ["DOTNET_DbgEnableMiniDump"]="0"

lab = Path(os.environ["PB_LAB"]).resolve()
assert (lab / ".pb-disposable").read_text().strip() == "PB-V369-SIM-AUDIT-01"
assert [row.split(":")[0].strip() for row in Path("/proc/net/dev").read_text().splitlines()[2:]] == ["lo"]
data = lab / "data"
source = Path(sys.argv[1]).resolve(strict=True)
assert source.is_relative_to(data)
sandbox = Path(tempfile.mkdtemp(prefix="rr362-offline-", dir=data))
repo = lab / "repo"
out = lab / "output/RR-362" / sys.argv[3]
out.mkdir(parents=True, exist_ok=True)
package, restored = sandbox / "backup", sandbox / "restored"
dll = Path(sys.argv[2]).resolve(strict=True)
assert dll.is_relative_to(lab/"references")
db = Path("database/Portfolio.db")

def sha(path):
    with path.open("rb") as fd:
        return hashlib.file_digest(fd, "sha256").hexdigest()

def fingerprint(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in root.rglob("*") if p.is_file() and not p.name.endswith("-shm")}

def dump(path):
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as conn:
        assert conn.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
        assert conn.execute("PRAGMA application_id").fetchone() == (1314082896,)
        assert conn.execute("PRAGMA user_version").fetchone() == (3,)
        names = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
        schema = conn.execute("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name").fetchall()
        def canonical(row):
            return json.dumps(row, ensure_ascii=False, separators=(",",":"), default=lambda v: {"bytes": v.hex()})
        def table(name):
            quoted = '"' + name.replace('"','""') + '"'
            lines = sorted(canonical(row) for row in conn.execute(f"SELECT * FROM {quoted}"))
            return {"rows": len(lines), "sha256": hashlib.sha256("\n".join(lines).encode()).hexdigest()}
        return {"schema": hashlib.sha256(canonical(schema).encode()).hexdigest(), "tables": {n: table(n) for n in names}}

def dotnet(*args):
    r = subprocess.run(["dotnet", str(dll), *map(str, args)], cwd=repo/"server", capture_output=True, text=True, timeout=60)
    return {"exitCode":r.returncode, "stdout":r.stdout.strip(), "stderr":r.stderr.strip()}

report = {"status":"FAIL"}
try:
    # Read one seeded, stopped database. Independent fingerprint is compared after the drill.
    before = fingerprint(source)
    initial = dump(source / db)
    assert initial["tables"]["PB_Project"]["rows"] >= 3
    report["backup"] = dotnet("--sqlite-backup", source, package, "--confirm-quiescent")
    assert report["backup"]["exitCode"] == 0 and json.loads(report["backup"]["stdout"])["status"] == "BACKUP_VERIFIED"
    manifest = json.loads((package / "backup-manifest.json").read_text())
    manifest_files = {row["relativePath"]: row["sha256"] for row in manifest["files"]}
    assert manifest_files == {k:v for k,v in fingerprint(package).items() if k != "backup-manifest.json"}
    assert initial == dump(package / db)
    after_package = fingerprint(package)
    report["restore"] = dotnet("--sqlite-restore-test", package, restored)
    assert report["restore"]["exitCode"] == 0 and json.loads(report["restore"]["stdout"])["status"] == "RESTORE_DRILL_VERIFIED"
    assert initial == dump(restored / db)
    actual_assets = {k:v for k,v in fingerprint(restored).items() if k.startswith("assets/")}
    assert actual_assets and actual_assets == {k:v for k,v in manifest_files.items() if k.startswith("assets/")}
    assert all(before[k] == v for k,v in actual_assets.items())
    stable = fingerprint(restored)
    report["repeatRestoreToExistingTarget"] = dotnet("--sqlite-restore-test", package, restored)
    assert report["repeatRestoreToExistingTarget"]["exitCode"] != 0 and "overwrite is forbidden" in report["repeatRestoreToExistingTarget"]["stderr"]
    assert stable == fingerprint(restored)
    report["sameNameBackupRefusesExistingPackage"] = dotnet("--sqlite-backup", source, package, "--confirm-quiescent")
    assert "overwrite is forbidden" in report["sameNameBackupRefusesExistingPackage"]["stderr"]
    report["missingOrdinaryArgument"] = dotnet("--sqlite-restore-test", package)
    assert report["missingOrdinaryArgument"]["exitCode"] != 0
    report["ordinaryMissingInputFolder"] = dotnet("--sqlite-restore-test", sandbox / "absent-input", sandbox / "unused-output")
    assert report["ordinaryMissingInputFolder"]["exitCode"] != 0
    assert not (sandbox / "unused-output").exists()
    for result in (report["repeatRestoreToExistingTarget"],report["sameNameBackupRefusesExistingPackage"],report["missingOrdinaryArgument"]):
        assert result["stdout"] == ""
    if sys.argv[3].endswith("baseline"):
        assert report["repeatRestoreToExistingTarget"]["exitCode"] == -6
        assert "Unhandled exception" in report["repeatRestoreToExistingTarget"]["stderr"]
    else:
        for key,code in (("repeatRestoreToExistingTarget",3),("sameNameBackupRefusesExistingPackage",3),("missingOrdinaryArgument",2),("ordinaryMissingInputFolder",4)):
            result=report[key];assert result["exitCode"]==code
            assert len(result["stderr"].splitlines())==1 and "Unhandled exception" not in result["stderr"]
            assert str(lab) not in result["stderr"] and str(sandbox) not in result["stderr"]
    assert not any(p.name=="core" or p.name.startswith("core.") for p in sandbox.rglob("*"))
    assert not list(sandbox.glob("*.partial-*"))
    assert after_package == fingerprint(package)
    assert before == fingerprint(source)
    report.update(status="PASS", logicalTableEvidence=initial, exactMediaFiles=len(actual_assets), matchedAssetHashes=actual_assets, originalUntouched=True, backupPackageUntouched=True, restoredLabRelative=str(restored.relative_to(lab)))
except Exception as error:
    report["error"] = repr(error)
    raise
finally:
    report["utc"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    (out / "results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n")
    print({k:v for k,v in report.items() if k not in ("logicalTableEvidence","matchedAssetHashes")})
