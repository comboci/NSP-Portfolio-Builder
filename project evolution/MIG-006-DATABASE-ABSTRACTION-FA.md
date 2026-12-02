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
