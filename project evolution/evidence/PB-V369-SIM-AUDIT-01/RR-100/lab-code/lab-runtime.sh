#!/bin/bash
set -euo pipefail
lab=$(realpath "$(dirname "$0")")
data="$(realpath -m "$1")"
appport="$2"; officeport="$3"; shift 3
[[ "$(<"$lab/.pb-disposable")" == PB-V369-SIM-AUDIT-01 && "$lab" = /workspace/scratch/*/pb-v369-sim-audit-01.* ]] || exit 73
if [[ "$data" != "$lab"/data/* ]]; then echo 'REFUSED: DataRoot must resolve inside dedicated LAB/data' >&2; exit 64; fi
if [[ ! "$appport" =~ ^[0-9]+$ || ! "$officeport" =~ ^[0-9]+$ ]] || ((appport<1024 || appport>65535 || officeport<1024 || officeport>65535 || appport==officeport)); then
  echo 'REFUSED: ports must be separate non-privileged TCP ports' >&2; exit 64
fi
[[ "$#" -gt 0 ]] || exit 64
[[ -d "$data" ]] || mkdir -- "$data"
[[ "$(realpath "$data")" == "$data" ]] || exit 64
for p in home tmp logs output downloads cache; do [[ -d "$lab/$p" && "$(realpath "$lab/$p")" == "$lab/$p" ]] || exit 64; done
exec unshare -Urn /bin/bash -c '
set -euo pipefail
/usr/bin/python3 -c '"'"'
import fcntl,socket,struct
s=socket.socket()
fcntl.ioctl(s,0x8914,struct.pack("16sH22x",b"lo",1))
assert [l.split(":")[0].strip() for l in open("/proc/net/dev").read().splitlines()[2:]]==["lo"]
'"'"'
lab="$1"; data="$2"; appport="$3"; officeport="$4"; shift 4
exec bwrap --die-with-parent --unshare-pid --ro-bind /usr /usr --ro-bind /opt /opt --symlink usr/bin /bin --symlink usr/sbin /sbin --symlink usr/lib /lib --symlink usr/lib64 /lib64 --ro-bind /etc /etc --dev /dev --proc /proc --bind "$lab/tmp" /tmp --bind "$lab" "$lab" --chdir "$lab/repo/server" --clearenv \
 --setenv HOME "$lab/home" --setenv XDG_CACHE_HOME "$lab/cache" --setenv TMPDIR "$lab/tmp" --setenv DOTNET_CLI_HOME "$lab/home" --setenv DOTNET_NOLOGO 1 --setenv DOTNET_CLI_TELEMETRY_OPTOUT 1 \
 --setenv PATH "$lab/tools/dotnet:/opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin:/usr/bin:/bin" --setenv LANG C.UTF-8 \
 --setenv Portfolio__DatabaseProvider SQLite --setenv Portfolio__DataRoot "$data" --setenv Portfolio__AllowAnonymousLoopback true \
 --setenv ASPNETCORE_ENVIRONMENT Development --setenv DOTNET_ENVIRONMENT Development --setenv ASPNETCORE_URLS "http://127.0.0.1:$appport" \
 --setenv PB_LAB "$lab" --setenv PB_APP_PORT "$appport" --setenv PB_OFFICE_PORT "$officeport" -- "$@"
' lab "$lab" "$data" "$appport" "$officeport" "$@"
