# Native Build / Publish qualification — PFB-AUD-11

Source candidate V363 / persistence schema 3. Generic GWD compatibility reviewed against comboci/GWD main a13399fc94881dc56b191cd6420010af7d9f50fc. No GWD repository modification.

## Supported normal operation

From the repository ROOT, use the stable .NET 10 SDK selected by global.json and the root deployment.manifest.json. The application is server-hosted ASP.NET Core, not a Node SPA. The supported GWD standard publish is a framework-dependent, non-transformed folder publish with repository-local bin/obj, dedicated external DataRoot and the unchanged SQLite GwdStartupOnceV1 contract. Do not select single-file, trimmed, AOT, ReadyToRun or self-contained publish for this evidence contract. Do not claim GWD independent-static/SPA optimization for the composed Editor.

Example from a reviewed source checkout (choose a new separate output folder):

    dotnet publish server/NSP.Portfolio.Server.csproj -c Release -o D:\PfbQualification\publish

The normal operation is still one native dotnet publish. No npm, tsc, Vite, external assembler process, extra dotnet build/restore, IIS, SQL or application startup is added to native MSBuild targets. The SDK itself decides normal compilation and copy work. Node and PowerShell are explicit qualification/packaging tools, not publish dependencies.

## Evidence contract

- Editor assembly uses an ordinal inventory of declared input paths, lengths and SHA-256, including all editor fragments, aliases, template, target source and raw map files. Scope includes configuration, framework and RID. The generated index and adjacent proof in obj must match the current input identity and output hash. CACHE_HIT avoids composition, source decoding and output rewrite. Maps are streamed for hashing once in that preparation and descriptors reuse those digests. The cache is not timestamp-only, and corrupted/missing output is rebuilt on ordinary build. No-build refuses changed/missing editor evidence.
- Managed-input marker is separate from Editor content. A native generated AssemblyMetadata attribute binds the C# source inventory, reviewed project/target/SDK configuration, explicit embedded fonts/transport/schema, selected settings and resolved project.assets.json. On unchanged inputs the marker bytes and timestamp are retained; changed managed inputs update the compiler input even if a source timestamp was preserved. The post-build proof inspects actual PE metadata without running/loading the app; stale same-version managed output is rejected. This is a bounded current-project fingerprint, not a complete compiler, SDK or NuGet provenance attestation.
- Build and publish verify eleven mandatory artifacts: application DLL, deps/runtimeconfig, root descriptor, assembled editor, three catalogue files, two map files and the font licence. Build compares the linked immutable bytes to their actual inputs, not mtime. If the SDK leaves stale copied bytes, the operation fails and asks for fresh output; it does not silently accept them or delete unrelated files. No-build additionally rechecks the prior build receipt against current source/output before publication. Publish compares its immutable bytes to the verified build and records its own deps/runtimeconfig hashes.
- nsp-build-evidence.tsv is produced only by the native evidence targets after checks; it contains the release version, managed/editor identities and exact path/length/SHA-256 rows. It is not GWD's gwd-release-integrity.json, nor the legacy nsp-portfolio-release.json. It excludes appsettings.json/web.config because GWD deliberately changes those files. Runtime verifies its compiled marker and all fixed receipt bytes before consuming a GWD SQLite initialization authorization or creating a database. Explicit SqliteRecovery administrative commands remain separate.
- Offline check, without hosting or database initialization:

    dotnet D:\PfbQualification\publish\NSP.Portfolio.Server.dll --verify-artifact

  ARTIFACT_BYTES_VERIFIED means fixed artifact bytes and editor contract passed; runtime=NOT_RUN. It is not a health check, database or production acceptance result.
- Optional independent source comparison on the build machine:

    node scripts/verify-publish-artifacts.cjs --publish-dir D:\PfbQualification\publish

  This additionally checks Node/native editor byte parity, direct package pins, the selected portable runtime dependency graph (including transitive edges and asset declarations), graph closure, and SHA-256 byte parity of declared runtime assets, root DLL/native binaries, culture satellites and all files under runtimes/ versus the reference Build output. Missing, changed or unexpected runtime binaries in this inventory fail qualification. It checks exact editor payload and absence of known private/diagnostic output paths. It assumes default Release/net10.0 portable output and a current reference Build. Other RID-specific, transformed or selectively filtered publish profiles are not qualified by this check. It does not substitute for native PE evidence, trusted NuGet package verification, or proof against both reference and candidate being stale or altered together.
- New legacy PowerShell package creation requires the native receipt; it compares its rows with the existing full SHA inventory and checks DLL version. Historical rollback package validation still supports its existing compatible releases without the new receipt. SourceCommit remains operator-provided package identity; the receipt is not a signed Git commit provenance proof.

## Qualification matrix (manual, no deployment)

The manual Portfolio Server workflow now includes Node source/receipt tests, read-only SDK item evaluation, normal build/publish verification and a separate isolated native build fixture. Run with a disposable tracked-source copy and a fresh evidence output folder; never run it on a live installation:

    $env:NSP_NATIVE_BUILD_FIXTURE='isolated-ci'
    $env:NSP_NATIVE_BUILD_EVIDENCE_OUT='D:\PfbQualification\native-evidence'
    node scripts/qualify-native-build.cjs

The fixture requires a clean tracked checkout as reported by Git, records the source HEAD and stages two independent source copies with no bin/obj using canonical committed blob bytes from that HEAD, not working-tree bytes or checkout EOL conversions. Hidden working-tree modifications (assume-unchanged/skip-worktree) cannot change these staged native inputs. The qualification scripts themselves and local Git/SDK environment are trusted; this is not a full provenance attestation. In one it runs a standalone normal dotnet publish (no separate restore/build, no --no-build/--no-restore) and verifies its receipt and independent artifact comparison. The other logs cold/warm build, native CoreCompile skipping, no-build unchanged publish, timestamp-preserved CSS and C# changes, native editor-only publish retaining DLL, stale no-build rejection, linked content and tampered output rejection. Cold here means no project bin/obj; the SDK/NuGet caches may already be warm. The evidence output folder must be new, absolute and outside the checkout, including its resolved physical location through existing symlinks/junctions. Keep the checkout and destination path quiescent. Expected rejection requires a nonzero process exit and matching diagnostic, not termination by signal. Run `node --test scripts/native-build-fixture.test.cjs` for the separate Git/Node fixture regression. It does not start the app host or touch IIS/DB. Runtime qualification in the separate existing server/browser workflows remains required.

## Boundaries

Keep the source checkout quiescent during build/publish. Hashing reads the declared inputs and mandatory output files every operation; it does not eliminate all disk reads. Additional PE/receipt verification and runtime fixed-file hashing (including existing map verification) have a cost; actual cold/warm timings must be measured, not inferred. No full transitive NuGet lockfile has been generated or qualified; top-level package pins and resolved project.assets.json are checked, dependency binaries outside the fixed receipt are not all hashed by it. GWD full SHA inventory and separately approved dependency audit remain applicable. No signing/authenticity guarantee against a privileged actor who replaces both binaries and proof. This source candidate has not passed the native .NET, Windows PowerShell, GWD or runtime qualification.
