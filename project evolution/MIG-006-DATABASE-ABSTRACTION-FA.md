# MIG-006 — Server-only architecture and database abstraction

Baseline: a578545d3362a0f5448027162e020670e226b5cf (Server 0.4.3 / Browser V348 / schema 3).
Decision: two active users, SQLite target default, SQL Server retained as optional provider. Server-only runtime; no removal of designer/print/ZIP/graphics features.

## Phase A: API persistence boundary
- IPortfolioWorkspaceStore and IPortfolioAssetStore define the existing API-facing contracts.
- Dependency injection selects the existing SQL implementation. Existing production behavior and manifest remain unchanged in this phase.
- Preserve CAS, scoped page writes, asset integrity, named backups, explicit restore, access control, and HTTP 5088.
- No production database, IIS or user data touched. No release version increment until a complete release qualifies.
- Build/runtime acceptance: pending CI; local .NET SDK not available.

## Remaining gates
B: implement SQLite using local server-only database path, WAL, foreign keys, short serialized write transactions, schema and provider-specific tests.
C: explicit checked migration SQLite -> SQL Server, including workspace revision, page overlays, backup history, project/asset ownership and all asset hashes; no destructive cutover, no silent fallback. Preserve SQL Server installation for NSPOffice.
D: migrate/export legacy browser data only with owner approval; remove standalone entry, IndexedDB project storage, browser folder permissions and local persistence paths. Preserve portable import/export.
E: provider-aware GWD manifests/install/update/rollback/health/backup; SQL stage skipped only for SQLite; no HTTPS web binding.
F: run both provider suites, concurrent save and restore tests, crash/restart, IIS isolated deployment, browser design/print/PDF regression. No production rollout before acceptance.
G: benchmark modular UI/renderer and server export improvements separately after parity.

Provider change is a controlled migration, not merely a connection string change. No untested stage is marked PASS.

## Phase B: SQLite qualification candidate
- One shared relational workspace implementation, explicit SQL dialects, common API interfaces; no duplicated business logic.
- SQLite ADO.NET (Microsoft.Data.Sqlite 10.0.15), same logical schema 3, foreign keys, WAL, FULL synchronous, bounded busy timeout, non-deferred writer transactions for CAS.
- Fixed server-local database path under DataRoot/database/Portfolio.db; no creation or provider fallback on startup.
- Initialization is explicit and requires an empty, dedicated DataRoot; SQLite is gated to Development pending deployment and migration qualification.
- Existing SQL Server provider remains default and its statements/locking are preserved. No new release number or install package approval.
- Common live contract suite runs against both providers; SQLite additionally checks initialization/refusal, concurrent writes, restart and integrity.
- The legacy editor shell still displays SQL-oriented labels and retains its local feature paths; phase D will remove these. Do not deploy the candidate as production.
- Run after Release build (PowerShell example, dedicated empty directory):
  `$env:ASPNETCORE_ENVIRONMENT='Development'; $env:Portfolio__DatabaseProvider='SQLite'; $env:Portfolio__DataRoot='D:\\NSPPortfolio-Qualification'; Remove-Item Env:ConnectionStrings__Portfolio -ErrorAction SilentlyContinue; dotnet .\\server\\bin\\Release\\net10.0\\NSP.Portfolio.Server.dll --initialize-sqlite`
  This initializes a NEW empty test DB only. Never point at a live root.
- Build and runtime results must be taken from CI on this exact commit.

## MIG-006C revised scope — 2026-12-02 (owner decision)
- Existing Portfolio data is test data. Defer cross-provider data migration tooling; no live-data conversion or deletion. Keep both provider implementations and the provider-neutral API boundary.
- Permit explicitly configured SQLite in Production, including explicit one-time initialization of a new empty dedicated DataRoot. Normal startup never creates a missing database. SQL Server remains the implicit compatibility default until the new GWD profile explicitly selects SQLite for fresh installs.
- Add CI Production-mode SQLite tests for missing-file readiness, explicit initialization, overwrite refusal, HTTP health, anonymous access denial (even when the loopback flag is true), and an untouched empty workspace. Development contract and SQL Server tests remain.
- This is a branch qualification commit, not production release acceptance. Provider-aware IIS/GWD provisioning, consistent backup/restore, server-only editor cleanup, and actual IIS acceptance remain required before rollout. No change to NSPOffice, production databases, or host.

## MIG-006D — Server-only entry and removal of local project persistence
- Owner observed that root index.html still launched V348 after MIG-006C. Root cause: source editor remained an executable standalone page; the server additionally retained a browser file-handle journal.
- Replace repository root index.html with a script-free server-only notice; canonical editor source moved to server/Editor/portfolio-editor.html.in. Publish retains the existing EditorSource/index.html contract for deployment compatibility.
- Remove IndexedDB open/transaction implementations, browser project-folder selection, persisted directory handles and local journal, disk deletion and physical ZIP import. The existing server transport performs all project storage operations, with CAS and backup APIs preserved. Direct portable JSON/ZIP uploads/downloads and explicit PDF file selection remain; UI-only local preferences and research review preferences are not converted in this stage.
- Keep both database providers. Display SQLite status when explicitly configured; existing SQL compatibility default and deployment manifest remain unchanged pending GWD changes.
- Static check now validates the non-executable root and server template. Browser regression rejects any attempted IndexedDB open, directory picker or save-file picker on startup and during saves. Real browser and IIS acceptance remain pending until reported for this commit.
- Historical native/archive versions remain in repository for reference; no legacy user data is deleted. This commit is not GWD production deployment approval.

## MIG-006D2 — remove remaining browser database fallback and misleading labels
- Server template has no browser-database identifiers or active calls; diagnostics use the selected server provider. Root launcher is a static notice.
- Historical Tauri source native-ui now requires native SQLite IPC and fails closed if opened directly. Removed its browser database fallback and alternative localStorage workspace writer; native SQLite IPC retained. No new standalone release is approved.
- Static guard checks active server and native HTML. Existing release/backups/deliverables/history are historical evidence, not current runtime; no history rewrite or deletion of user/browser data. Tests intentionally retain forbidden-API probes.
- JavaScript inline syntax checked; real native and browser runtime acceptance pending.
## MIG-006D3 — remove root HTML entry point entirely
- Delete the repository-root index.html, including the previous inert notice. The ASP.NET Core server is the sole supported entry point for the current release. The internal editor template remains under server/Editor and the published package retains its internal EditorSource/index.html; that file is a server resource, not a supported standalone launch path.
- Static source tests now require the root entry point to be absent.
- Companion GWD V313 source adapter distinguishes required repository inputs from required published files, and asks for a new SQLite storage location during the fresh Install plan. Existing database or SQL connection is not required for fresh SQLite provisioning. Both server providers remain supported.
- No database or host changes performed by this commit; historical archive/native files retained. Runtime and GWD IIS acceptance pending.

## MIG-006E — generic GWD SQLite installation candidate
- GWD V390 generic contract (GWD commit 8cc601c49233d8bbc2c91ab8df64f2ac757853ad). Root and published deployment.manifest.json declare startup project, SQLite and PortfolioSqlite; the relative connection template is inactive at runtime.
- An absolute named SQLite connection selects SQLite explicitly and resolves the exact existing DataRoot/database/Portfolio.db contract. Conflicting SQL and DataRoot settings fail closed. Existing SQL and explicitly configured SQLite installations retain their behavior.
- GWD first-install marker is consumed atomically before creating the database under the IIS app identity; a durable claimed receipt prevents automatic recreation. Normal missing-file startup remains not-ready. The explicit CLI initializer remains available on clean dedicated storage.
- HTTP 5088 remains a recommended distinct binding, Windows allowlist remains mandatory, request filtering is scoped to the app (64 MiB). No custom Portfolio route in GWD. No production data or host changes. Coordinated external asset backup/restore and real Windows acceptance remain pending. Assembly version 0.4.3 and Schema 3 unchanged; no release acceptance implied.

- MIG-006E follow-up: GWD V391 commit b2d7a6ecfd8af533570004f6778b975bc28bd049, with declared /api/health, strict first-install completion, and consumed authorization attestation. V391+ is the recommended paired candidate. Windows/IIS runtime acceptance remains NOT_RUN.
