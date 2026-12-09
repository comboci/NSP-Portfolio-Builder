# GWD-PERF-08 — Portfolio Builder — ممیزی نهایی

Baseline 9a8de9bcd6725743e1d2f56a8566c8b0278835b3; source checkpoint e46492dea3b3b9099f3e97da631e8661bfaacac3. Browser 351 / Server 0.4.7 unchanged; SOURCE_FIXED_PENDING_OWNER_RUNTIME.

PERF-07 SDK 10 selection, native NuGet/Csc, explicit embedded and linked assets and diagnostic exclusions remain unchanged. No unnecessary second build or restore is introduced. A new standalone read-only artifact verifier is provided for the default isolated Release/net10.0 folder publish. It compares the real current manifest, HTML and three catalogue files with published SHA-256, and the compiled application DLL in bin with the published DLL. It checks runtimeconfig TFM, deps project version, regular nonempty web.config, diagnostic roots and link entries. No app startup, SDK invocation, file writes or DB access. It verifies these specified bytes, not independent compiler provenance; compare real clean vs incremental results and embedded resources in native acceptance.

Executed 4/4 Node v22.16.0 Linux temporary-file tests PASS, exact two blobs verified. Cases: matching bytes, same-size timestamp-preserved edit, stale DLL fixture, missing file, wrong deps/TFM, diagnostic leakage, path overlap/link. 10 source anchors and exact whole-tree allowed changes PASS, 854 old blobs and 8 specifically protected files unchanged. SDK and real app publish/runtime NOT_RUN.

From the stable isolated repo root after the normal dotnet publish, outside timed interval:

    node --test scripts/verify-publish-artifacts.test.cjs
    node scripts/verify-native-build-policy.cjs --evaluate
    node scripts/verify-publish-artifacts.cjs --publish-dir "D:\PB-Benchmark\second"

Run fixed-HEAD cold and repeated warm native Publish with different empty output dirs, then real changes in C#, embedded JS/SQL, linked editor/catalogue and missing/corrupt output. Compare exact bytes and native Csc/Restore evidence, and separately validate GWD's isolated target and health. Do not use operational IIS or database. Report cross-repo evidence in GWD Report/V410-GWD-PERF-08-FINAL-FA.md. No production changes; native acceptance remains open.
