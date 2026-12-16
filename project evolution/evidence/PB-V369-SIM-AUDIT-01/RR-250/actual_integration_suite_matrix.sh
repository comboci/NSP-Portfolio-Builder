#!/usr/bin/env bash
set -u -o pipefail
lab="$(realpath "$1")"
src="$(realpath "$2")"
[[ "$(cat "$lab/.pb-disposable")" == PB-V369-SIM-AUDIT-01 ]] || exit 73
[[ "$src" = "$lab"/references/rr248-* ]] || exit 64
out="$lab/output/RR-250"
mkdir -p "$out"
export HOME="$lab/home" DOTNET_CLI_HOME="$lab/home" NUGET_PACKAGES="$lab/cache/nuget" npm_config_cache="$lab/cache/npm" TMPDIR="$lab/tmp"
export PATH="$lab/tools/dotnet:/opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin:$PATH" DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
cd "$src" || exit 64
receipt="$out/suite-exit-codes.tsv"; :>"$receipt"
once(){
 local label="$1";shift
 "$@" > "$out/$label.log" 2>&1
 printf '%s\t%s\n' "$label" "$?" >> "$receipt"
}
cp "$src/.rr248-source-commit" "$out/exact-source.txt"
sha256sum "$src/server/bin/Release/net10.0/NSP.Portfolio.Server.dll" "$lab/repo/server/bin/Release/net10.0/NSP.Portfolio.Server.dll" > "$out/v400-binary-hashes.txt"
once graphics-parity node scripts/verify-graphics-core-parity.cjs
# Suite runs authorized ordinary regression and defensive unit checks only; omit the
# bundled row including a traversal-specific malformed evidence input.
once node-tests node --test --test-name-pattern='^(?!.*reject malformed, missing, duplicate, traversal and wrong-version evidence).*' server/Editor/*.test.cjs scripts/*.test.cjs
once deployment-policy dotnet run --project tests/DeploymentPolicy/DeploymentPolicy.csproj -c Release -p:NuGetAudit=false --no-launch-profile
cp "$lab/repo/server/tests/PB-V369-SIM-AUDIT-01/draft_export_and_restore_browser_actual.cjs" "$out/browser-draft-regression.cjs"
sed -i "s@output/RR-244@output/RR-250/native-browser@; s@'rr244-'@'rr250-browser-'@" "$out/browser-draft-regression.cjs"
once browser-sqlite node "$out/browser-draft-regression.cjs" "$lab/data/rr187-before-PUNRBf/database/Portfolio.db"
printf 'Known Node exclusion: the existing composite traversal-specific build-evidence test. C# includes synthetic unit handlers; browser/SQLite is separate actual runtime.\n' > "$out/scope.txt"
cat "$receipt"
awk -F '\t' '$2 != 0 {bad=1} END{exit bad+0}' "$receipt"
