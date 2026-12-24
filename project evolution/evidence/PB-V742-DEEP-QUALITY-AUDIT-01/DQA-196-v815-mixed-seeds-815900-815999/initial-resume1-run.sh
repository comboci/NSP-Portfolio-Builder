#!/bin/bash
set -euo pipefail
export base="$(cd "$(dirname "$0")/.." && pwd)"
export PB_LOOPBACK_ORIGIN=http://127.0.0.1:19468
export TMPDIR="$base/rerun-v815-mixed-simulation-batch10-resume1/work"
export PLAYWRIGHT_BROWSERS_PATH="$base/vendors/playwright"
root="$(mktemp -d "$TMPDIR/pb-recovery-smoke.XXXXXX")"
mkdir -p "$root/home" "$root/data" "$root/runtime"
printf %s PB-I18N-FULL-RECOVERY-01 >"$root/.pb-disposable"
chmod 700 "$root/runtime"; export XDG_RUNTIME_DIR="$root/runtime" HOME="$root/home" DOTNET_CLI_HOME="$root/home" ASPNETCORE_ENVIRONMENT=Development Portfolio__DatabaseProvider=SQLite Portfolio__DataRoot="$root/data" Portfolio__AllowAnonymousLoopback=true
export Portfolio__OfficeConnection__BaseUrl=http://127.0.0.1:19469 Portfolio__OfficeConnection__UserName=qa-portfolio Portfolio__OfficeConnection__Password=synthetic-fixture-only
export PB_TEST_SQLITE="$root/data/database/Portfolio.db"
export ConnectionStrings__PortfolioSqlite="Data Source=$PB_TEST_SQLITE;Mode=ReadWriteCreate"
export dll="$base/bin815/NSP.Portfolio.Server.dll"
unshare -Urn bash -euo pipefail -c '
python -c "import socket,struct,fcntl;s=socket.socket();cfg=fcntl.ioctl(s,0x8913,struct.pack(\"16sh14x\",b\"lo\",0));flags=struct.unpack_from(\"h\",cfg,16)[0];fcntl.ioctl(s,0x8914,struct.pack(\"16sh14x\",b\"lo\",flags|1))"
test "$(wc -l </proc/net/route)" = 1
export PB_LAB="$(dirname "$HOME")" PB_OFFICE_PORT=19469
python "$base/rerun-v815-mixed-simulation-batch10-resume1/mock.py" >"$HOME/mock.log" 2>&1 & mock=$!
cd "$(dirname "$dll")"
"$base/vendors/dotnet/dotnet" "$dll" --initialize-sqlite
"$base/vendors/dotnet/dotnet" "$dll" --urls "$PB_LOOPBACK_ORIGIN" >"$HOME/server.log" 2>&1 & app=$!
trap "kill $app $mock 2>/dev/null || true" EXIT
for n in {1..100}; do if curl -fsS "$PB_LOOPBACK_ORIGIN/api/v1/health" >"$HOME/health.json" 2>/dev/null; then break; fi; sleep .2; done
python "$base/rerun-v815-mixed-simulation-batch10-resume1/test.py"
'
