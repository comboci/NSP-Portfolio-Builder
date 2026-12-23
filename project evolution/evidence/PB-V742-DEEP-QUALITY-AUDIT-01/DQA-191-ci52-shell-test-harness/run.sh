#!/bin/bash
set -euo pipefail
export base="$(cd "$(dirname "$0")/.." && pwd)"
export PB_LOOPBACK_ORIGIN=http://127.0.0.1:5098
export TMPDIR="$base/pb-release746-ci52-smoke/work"
root="$(mktemp -d "$TMPDIR/lab.XXXXXX")";mkdir -p "$root/home" "$root/data" "$root/runtime";chmod 700 "$root/runtime";export HOME="$root/home" DOTNET_CLI_HOME="$root/home" XDG_RUNTIME_DIR="$root/runtime" ASPNETCORE_ENVIRONMENT=Development Portfolio__DataRoot="$root/data" Portfolio__AllowAnonymousLoopback=true
export dll="$base/bin/NSP.Portfolio.Server.dll"
unshare -Urn bash -euo pipefail -c '
python -c "import socket,struct,fcntl;s=socket.socket();cfg=fcntl.ioctl(s,0x8913,struct.pack(\"16sh14x\",b\"lo\",0));flags=struct.unpack_from(\"h\",cfg,16)[0];fcntl.ioctl(s,0x8914,struct.pack(\"16sh14x\",b\"lo\",flags|1))"
test "$(wc -l </proc/net/route)" = 1
cd "$(dirname "$dll")"
"$base/vendors/dotnet/dotnet" "$dll" --urls "$PB_LOOPBACK_ORIGIN" >"$HOME/server.log" 2>&1 & app=$!
trap "kill $app 2>/dev/null || true" EXIT
for n in {1..100}; do if curl -fsS "$PB_LOOPBACK_ORIGIN/" >"$HOME/shell.html" 2>/dev/null; then break; fi; sleep .2; done
export NSP_PORTFOLIO_SMOKE_PUBLISH_DIR="$base/bin"
cd "$base/repo"
node server/tests/v354-ui-shell.cjs
node server/tests/mig009-zip.cjs
'
