# PB-PERF-07 — ممیزی Build / Publish سرور Portfolio

Baseline main: bc3a59c1c62b5a2af00c1b2c63c26d230221f2e0
Source checkpoint: 2a120b39adef1975e3c1da381ebf3d22fe4a490b
GWD companion source: 42e4c1678a5026a3d10ae6a40e886fb2bdb79620 (V409).
Status: SOURCE_FIXED_PENDING_OWNER_RUNTIME. Browser 351 / Server 0.4.7 / database schema 3 unchanged.

## شواهد

Archive GWD-Diagnostic-Bundle-20261208-134435.zip: history/3dcf4d0815aac0d601d8.jsonl, iis-attempts/c47c614ab9db4dbbb8503841189470f3.json and iis-attempts/5ad691a95804450da140ed343671b102.json. Native Full IIS Deploy for .4.6 and .4.7 took 43.689613 and 97.704056 seconds. BUILD journal 18.049292 and 36.217413 s; Csc one call each, 8.353 and 22.791 s. RestoreTask 2.731 and 3.453 s, one call each. Other version .4.5 RestoreTask 27.367 s; .4.4 0.978 s. Old second preflight-to-STOP gap 7.209266 vs 24.274505 s. Both logs show SDK 11.0.100 (NuGet.targets in the SDK directory), not SDK 10 as documented. Actual source revisions/build inputs are different; this does not prove that SDK 11 caused the delay, or that the single Csc was unnecessary. Both completed records have HTTP/API/FRONTEND NOT_VERIFIED; hosted assembly match recorded, live revision not asserted. No binlog to establish exact native invalidation causes.

## اصلاح

- The repository previously had no global.json. Select stable installed SDK 10 feature bands using version 10.0.100, rollForward latestFeature and allowPrerelease false. This matches the target framework and existing documented .NET 10/manual CI setup; not an exact SDK patch pin or a new installer. If no eligible SDK is installed, fail with the SDK resolver rather than silently switching major version. Verify SDK selection from repository root before Build/Publish. The first SDK change can invalidate native inputs and legitimately require restore/recompile.
- Add project-local DefaultItemExcludes, preserving SDK defaults: tests/**, artifacts/**, outputs/**, TestResults/** and Editor/**/*.test.cjs. Prevent unrelated diagnostic C# and default content from entering application build/publish globs. No genuine tracked C# in these roots. This is preventive, not proof of prior slowdown. Do not copy production data into checkout.
- Keep the native single ASP.NET Core project, normal NuGet restore, Csc, reference/source metadata, and all explicit five embedded resources and five linked content entries, including SQLite schema, JS resources and editor source/catalogue. A changed embedded file or actual release may require Csc. No npm is needed by ordinary server Publish; no custom timestamp-based cache or forced compiler skip. No splitting embedded assets that would alter runtime behavior.
- Document one normal dotnet publish for folder output, rather than redundant separate restore/build first. Existing manual test/CI workflow stays unchanged. Add scripts/verify-native-build-policy.cjs for source and optional read-only native MSBuild item evaluation. GWD V409 independently removes repeated normalization of fixed protected directories in the current planning phase and rechecks protection before mutation, preserving all content hashes and data safeguards.

## اعتبارسنجی

22 exact source/whole-tree assertions passed against source candidate: only six intended paths including Project Evolution changed; 848 existing blobs unchanged; removing the added project property/comment restores the exact original csproj; version, manifest, manual CI, native compiler flags, embedded resources and linked content unchanged; all ten referenced assets present with identical Git blob hashes; no excluded tracked C#; new checker uses only version/evaluation commands. New checker execution and native evaluation NOT_RUN. .NET SDK unavailable in execution environment; application Build, NuGet restore, Csc, Publish, live IIS, SQL/SQLite, performance and runtime acceptance NOT_RUN. No automatic workflow dispatch. Database untouched.

## پذیرش مالک

From isolated stable checkout at candidate, use SDK 10 from repository root. Run:
```powershell
dotnet --version
node scripts/verify-native-build-policy.cjs
node scripts/verify-native-build-policy.cjs --evaluate
dotnet publish server/NSP.Portfolio.Server.csproj -c Release -o D:\PB-Benchmark\first --verbosity minimal "-clp:PerformanceSummary;DisableConsoleColor" "-bl:D:\PB-Benchmark\first.binlog;ProjectImports=None"
dotnet publish server/NSP.Portfolio.Server.csproj -c Release -o D:\PB-Benchmark\second --verbosity minimal "-clp:PerformanceSummary;DisableConsoleColor" "-bl:D:\PB-Benchmark\second.binlog;ProjectImports=None"
```
Use new folders outside source and operational IIS; create report parent first. Keep native caches between unchanged warm runs; compare actual hashes and compiled assembly, content, web.config, manifest and required embedded resources. First build after SDK/project change may legitimately restore/compile. Warm same-HEAD expected no unnecessary Csc; investigate a contrary result using the actual binlog. Test disposable diagnostic-root .cs/.json and legitimate source/embedded/linked content changes separately. Do not suppress legitimate Restore/Csc or assert speedup before comparing controlled runs. Preserve DB provider, connection, external data root and initialization authorization. No production deployment is authorized by the benchmark.
