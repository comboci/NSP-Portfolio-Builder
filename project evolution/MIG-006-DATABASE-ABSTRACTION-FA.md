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
