"""Measure the official native cold/warm/changed build in a detached local V400 test worktree."""
from pathlib import Path
import datetime, hashlib, json, os, re, subprocess, sys, time

lab = Path(sys.argv[1]).resolve(strict=True)
assert (lab / ".pb-disposable").read_text().strip() == "PB-V369-SIM-AUDIT-01"
assert lab.name.startswith("pb-v369-sim-audit-01.")
checkout = Path(sys.argv[2]).resolve(strict=True)
assert checkout.parent == lab / "references" and checkout.name.startswith("rr248-")
out = lab / "output/RR-248"
out.mkdir(exist_ok=True, parents=True)
env = {**os.environ, "HOME":str(lab/"home"),"DOTNET_CLI_HOME":str(lab/"home"),
       "NUGET_PACKAGES":str(lab/"cache/nuget"),"npm_config_cache":str(lab/"cache/npm"),"npm_config_offline":"true","TMPDIR":str(lab/"tmp"),
       "DOTNET_NOLOGO":"1","DOTNET_CLI_TELEMETRY_OPTOUT":"1","NUGET_AUDIT_MODE":"direct",
       "PATH":f"{lab}/tools/dotnet:/opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin:{os.environ['PATH']}"}
report = {"status":"FAIL","phases":{}}
server = checkout / "server"
project = "server/NSP.Portfolio.Server.csproj"
dll = server / "bin/Release/net10.0/NSP.Portfolio.Server.dll"
front = server / "Frontend"
source = front / "src/portfolio.css"
original = source.read_bytes()

def step(name, cmd, expect_pass=True, cwd=checkout):
    start=time.monotonic()
    proc=subprocess.run(cmd,cwd=cwd,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,encoding="utf-8",timeout=180)
    measured=round((time.monotonic()-start)*1000)
    (out/(name+".log")).write_text(proc.stdout)
    report["phases"][name]={"ms":measured,"exit":proc.returncode,
        "markers":[ln.strip() for ln in proc.stdout.splitlines() if re.search(r"\[PFB (UI|EDITOR|MANAGED|ARTIFACT)\]|transforming\.\.\.|added \d+ packages",ln)][:25]}
    assert (proc.returncode==0)==expect_pass, (name,proc.stdout[-3500:])
    return proc.stdout

def hash_file(p):
    with p.open("rb") as f: return hashlib.file_digest(f,"sha256").hexdigest()

def witness():
    p=front/"dist/frontend-proof.json"
    proof=json.loads(p.read_bytes())
    assert all(proof["files"][name]==hash_file(p.parent/name) for name in proof["files"])
    a=next((dll.parent/"nsp-build-evidence.tsv").open()).strip()
    assert a=="NSP-PFB-BUILD-1"
    return {"source":hash_file(source),"frontendInput":proof["inputIdentity"],"files":proof["files"],
            "binary":hash_file(dll),"proofTsv":hash_file(dll.parent/"nsp-build-evidence.tsv")}

try:
    assert not (front/"dist").exists() and not (front/"node_modules").exists() and not dll.exists()
    receipt=checkout/".rr248-source-commit"
    report["sourceCommit"]=receipt.read_text().strip() if receipt.exists() else subprocess.check_output(["git","rev-parse","HEAD"],cwd=checkout,text=True).strip()
    assert re.fullmatch("[a-f0-9]{40}",report["sourceCommit"])
    report["cacheNote"]="Cold checkout and absent outputs/node_modules; hosted package caches are allowed and were not cleared."
    step("00-restore", ["dotnet","restore",project,"--ignore-failed-sources","-p:NuGetAudit=false"])
    command=["dotnet","build",project,"-c","Release","--no-restore"]
    cold=step("01-cold",command)
    assert "transforming..." in cold and re.search(r"added \d+ packages",cold) and "[PFB ARTIFACT] BUILD_VERIFIED" in cold
    report["cold"]=witness()
    warm=step("02-warm-no-change",command)
    assert "[PFB UI] Exact source and assets unchanged." in warm and "[PFB MANAGED] INPUTS_UNCHANGED" in warm and "[PFB ARTIFACT] BUILD_VERIFIED" in warm
    assert "transforming..." not in warm and not re.search(r"added \d+ packages",warm)
    report["warm"]=witness();assert report["cold"]==report["warm"]
    source.write_bytes(original+b"\n.pb-app{--pb-rr248-local-proof:1}\n")
    deny=step("03-stale-verify-only",["node","build/build.mjs","--verify"],False,cwd=front)
    assert "source/assets differ" in deny and not re.search(r"added \d+ packages",deny)
    # The verify-only refusal must not replace the previously built proof.
    report["staleInputs"]=witness()
    assert report["staleInputs"]["frontendInput"]==report["warm"]["frontendInput"]
    assert report["staleInputs"]["source"]!=report["warm"]["source"]
    rebuilt=step("04-changed-rebuild",command)
    assert "transforming..." in rebuilt and "[PFB ARTIFACT] BUILD_VERIFIED" in rebuilt
    report["changed"]=witness()
    assert report["changed"]["frontendInput"]!=report["warm"]["frontendInput"]
    assert report["changed"]["files"]["portfolio-module.js"]!=report["warm"]["files"]["portfolio-module.js"]
    assert report["changed"]["proofTsv"]!=report["warm"]["proofTsv"]
    step("05-changed-source-verifies",["node","build/build.mjs","--verify"],cwd=front)
    report["status"]="PASS"
except Exception as e:
    report["error"]=repr(e)
    raise
finally:
    if source.read_bytes()!=original: source.write_bytes(original)
    report["restoredOriginalTrackedBytes"]=source.read_bytes()==original
    report["utc"]=datetime.datetime.now(datetime.timezone.utc).isoformat()
    (out/"results.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(report,ensure_ascii=False))
