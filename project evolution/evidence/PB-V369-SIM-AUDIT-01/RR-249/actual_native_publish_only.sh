#!/usr/bin/env bash
set -euo pipefail
lab="$(realpath "$1")"
src="$(realpath "$2")"
[[ "$(cat "$lab/.pb-disposable")" == PB-V369-SIM-AUDIT-01 ]]
[[ "$src" = "$lab"/references/rr248-* ]]
if [[ -f "$src/.rr248-source-commit" ]]; then
  cmp "$src/server/Frontend/src/portfolio.css" <(git -C "$lab/repo" show "$(cat "$src/.rr248-source-commit"):server/Frontend/src/portfolio.css")
else
  [[ -z "$(git -C "$src" status --short --untracked-files=no)" ]]
fi
export HOME="$lab/home" DOTNET_CLI_HOME="$lab/home" NUGET_PACKAGES="$lab/cache/nuget" npm_config_cache="$lab/cache/npm" TMPDIR="$lab/tmp"
export PATH="$lab/tools/dotnet:/opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin:$PATH" DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
out="$lab/output/RR-249"
mkdir -p "$out"
publish="$(mktemp -d "$lab/tmp/rr249-native-publish.XXXXXXXX")"
[[ "$publish" = "$lab/tmp/rr249-native-publish."* ]]
if [[ -f "$src/.rr248-source-commit" ]]; then cp "$src/.rr248-source-commit" "$out/actual-source-commit.txt"; else git -C "$src" rev-parse HEAD > "$out/actual-source-commit.txt"; fi
(
  cd "$src"
  dotnet publish server/NSP.Portfolio.Server.csproj -c Release --no-restore -o "$publish" > "$out/actual-publish.log" 2>&1
  grep -F '[PFB ARTIFACT] PUBLISH_VERIFIED' "$out/actual-publish.log"
  dotnet "$publish/NSP.Portfolio.Server.dll" --verify-artifact > "$out/official-offline-verification.json"
  node scripts/verify-publish-artifacts.cjs --publish-dir "$publish" > "$out/publish-reference-verification.json"
  find "$publish" -type f -print0 | sort -z | xargs -0 sha256sum | sed "s|  $publish/|  |" > "$out/runtime-byte-inventory.sha256"
  (
    cd "$publish"
    sha256sum --check "$out/runtime-byte-inventory.sha256" > "$out/runtime-byte-inventory-check.txt"
  )
)
jq -e '.status=="ARTIFACT_BYTES_VERIFIED" and .runtime=="NOT_RUN"' "$out/official-offline-verification.json"
jq -e '.status=="LINKED_CONTENT_AND_BUILT_DLL_MATCH"' "$out/publish-reference-verification.json"
test ! -e "$publish/database"
printf '%s\n' "${publish#"$lab/"}" > "$out/lab-relative-artifact.txt"
printf 'No host, no database initialization, no IIS or live publish.\n'
