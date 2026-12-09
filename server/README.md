# Current entry point — server only (MIG-006D3)

The repository root intentionally has **no index.html**. Run the ASP.NET Core application on the server and access its HTTP endpoint. The editor template is internal to the server project. For a fresh SQLite installation, use the generic GWD V391-or-later workflow candidate described in [GWD-GENERIC-SQLITE.md](../deployment/GWD-GENERIC-SQLITE.md). The root deployment manifest declares SQLite and the named connection PortfolioSqlite. Choose a new dedicated data root, its database/Portfolio.db child, and explicit first-install authorization. Do not select or fabricate a SQL Server connection for SQLite. SQL Server remains an optional provider through the existing explicit configuration. Build and actual IIS acceptance are pending; historical instructions below are retained for reference.

# NSP Portfolio Server 0.4.3 — HTTP only / GWD dedicated workflow

The HTTP package now captures its release manifest identity at startup; /api/health and /api/v1/health report the actual assembly version, releaseId and commit. GWD V302's dedicated workflow requires the verified 0.4.3+ package. Prior HTTP/HTTPS deployment instructions below are historical. See [current deployment guide](../deployment/README-FA.md).

# NSP Portfolio Server 0.4.2 — HTTP only

Owner corrected deployment protocol to HTTP only; see [current guide](../deployment/README-FA.md). Previous HTTPS guidance below is historical and must not be used. Browser V348 / Schema 3 remain. No certificate for web transport; SQL encryption is unchanged. No GWD or NSPOffice changes.

# NSP Portfolio Server 0.4.1 — MIG-005 HTTPS only

See [deployment guide](../deployment/README-FA.md). Production is HTTPS-only, requires authorized Windows manager/reader user or group, exact NSPPortfolio database, external asset path, and verified health. Schema remains 3 and Browser V348. Current GWD is HTTP-only and its activation/rollback must not be used until HTTPS support is verified. Standalone owner deployment and full acceptance remain open. Historical notes below are not current production instructions.

# NSP Portfolio Server 0.3.0 — MIG-003

**Source implementation; runtime acceptance pending.** Apply `Sql/001_baseline.sql`, `002_workspace_receipts.sql`, `003_page_assets.sql` in order to the dedicated NSPPortfolio database. Schema 3 required. Configure a separate non-web-accessible persistent asset directory, outside GWD/IIS rollback folders. Preserve SQL and files together on backup; do not roll back to the schema-2 application after page overlays or compact asset markers have been written without an explicit export/materialization plan.

- `PUT /api/v1/pages`: exact project/portfolio/page scope and global CAS, writes only the selected page overlay + title + workspace revision. Reads and named backups materialize overlays transactionally; a full save consolidates them. Appending a new component dependency uses full save. This is transitional page-level persistence, not fully normalized page reads or per-page concurrency.
- Canonical supported raster data URLs at `src` / `thumbnail` become SHA-256 immutable files before SQL commit; SQL records asset metadata transactionally; API rehydrates original data URLs. Noncanonical or unsupported representations are left inline; old MIG-002 snapshot compacts on next full write. A missing/corrupt asset fails closed. Files staged before rejected writes may be orphans; there is deliberately no physical GC or ownership-based file deletion until retained backups and references are audited. Direct upload endpoint remains unchanged.
- `POST /api/v1/projects/delete`: CAS and exact one-project set removal; cascading relational deletion; existing backups and all asset bytes retained. Server editor uses this without a browser folder picker. Existing explicit local file import/export and journal remain; SQL server path does not delete client files.
- `POST /api/v1/transport/zip/import` / `export`: server handles ZIP archive parse/build, bounded sizes, strict path and CRC validation; browser keeps V348's project dependency validation, image decoding and scoped import/merge logic. Compatible standard NSP Schema 2 projects. No extra arbitrary files in ZIP; no filesystem extraction. Archive preparation and download progress are phase-based, not time estimates. ZIP import commit is the existing validated full workspace transaction. Original SVG is available for current browser session as in V348; durable original SVG retention not included.
- The 16M UTF-16 workspace write and 64 MiB HTTP ZIP limits remain. IIS request-filtering limits must be set appropriately in GWD/IIS. The app is a single shared authorized LAN workspace; per-user authorization and full browser acceptance remain open. No legacy IndexedDB migration.
- Added live SQL integration workflow on an isolated ephemeral SQL container; actual status is in GitHub Actions, not implied by this document.

## Previous migration reference (historical)

# NSP Portfolio Server 0.2.0 — MIG-002

**Source integration, runtime acceptance pending.** Root now serves the unchanged Browser V348 editor with the SQL transport installed inside its storage closure. Standalone `index.html` remains IndexedDB-based and is not published as a raw public file. No legacy workspace data migration.

Apply `Sql/001_baseline.sql` then `Sql/002_workspace_receipts.sql` against a dedicated NSPPortfolio database. Health schema 2 is required. The server fails closed if SQL/API is unavailable or editor source anchors change. Authentication and HTTPS also protect the editor and its catalogue; no silent IndexedDB fallback. Client-side File System Access settings/journal remain local; its disk receipt is atomic with SQL workspace. CAS protects concurrent writers; an ambiguous write response blocks further saves and requires draft export and reload. Backup list is metadata only; payload fetched by ID; raw-only backups cannot be restored by the UI. No automatic retry of uncertain writes.

The workspace still uses a full JSON snapshot, 16 million UTF-16 characters maximum; independent server page writes, asset extraction and server ZIP/delete belong to MIG-003. The existing owner acceptance (live SQL, browser, IIS/GWD) is not implied by source changes. The original V348 editor and data on owner's computer are untouched.

## MIG-001 foundation and deployment reference (historical)

# NSP Portfolio Builder Server — Migration Foundation (MIG-001)

Status: **SOURCE FOUNDATION ONLY / NO LIVE IIS OR SQL ACCEPTANCE**.
This folder is additive. The production Browser V348 `index.html` is unchanged.

## Decision and scope

- Host: IIS, **a separate website and application pool** from NSPOffice.
- Planned port: **5088** (illustrative; verify a free binding on the host). Do not alter port 80.
- Backend: ASP.NET Core **net10.0** with Microsoft.Data.SqlClient 6.1.8.
- Database: new **NSPPortfolio** SQL Server database. Never reuse the NSPOffice database.
- Files: immutable SHA-256 assets under a separate, non-web-accessible directory.
- Current browser IndexedDB projects are deliberately **not migrated**. Do not copy their values to the server.
- Preserve the existing Page-First, graphics core, Hotel Text, Photo Layout planning, Undo/Redo, PDF/print, and ZIP export contracts during integration.

## What is actually implemented (MIG-001)

- `GET /api/health`: database and baseline table readiness, intended as GWD health path.
- `GET /api/v1/workspace`: canonical saved workspace snapshot + CAS revision.
- `PUT /api/v1/workspace`: compare-and-swap save, transactional projection of
  project / portfolio / page identities and ordering (not independent writable copies).
- `GET /api/v1/projects`: SQL-backed project index.
- `GET /api/v1/backups`, `POST /api/v1/backups`: named server backups.
- `POST /api/v1/assets`: multipart image upload, 24 MiB limit, signature checks,
  SHA-256 immutable storage, SQL ownership link.
- `GET /api/v1/assets/{digest}`: authenticated asset retrieval.
- Explicit authentication gate, same-origin write header and HTTPS gate for remote IPs.

**Not implemented:** Browser editor ↔ server persistence adapter; migration of its
project deletion and operations/progress UI; per-page server CAS; server ZIP export/import;
server-side image compaction from legacy Base64; thumbnail and PDF benchmarking;
multi-user editing; GWD end-to-end deployment tests. The `/` route intentionally shows
a **foundation-only notice**, not a deceptive working editor. Do not deploy as a
replacement for V348 yet.

## SQL provisioning (manual, once, on a dedicated database)

A privileged database administrator provisions the database and applies `Sql/001_baseline.sql`:

```sql
CREATE DATABASE NSPPortfolio;
GO
USE NSPPortfolio;
GO
-- Execute the contents of server/Sql/001_baseline.sql.
```

The schema script only creates missing tables and is additive. It does not wipe
old content or execute against NSPOffice. In a clean install there is no data
transfer from IndexedDB. Provision a separate least-privilege application identity
with SELECT, INSERT, UPDATE, DELETE rights on `dbo.PB_*` tables; **no** schema
owner or db_owner permissions for the runtime identity.

The `PB_Workspace` row holds the canonical snapshot during this phase;
`PB_Project`, `PB_Portfolio`, and `PB_Page` are indexes updated within the
same SQL transaction and MUST NOT be modified independently. This is a safe
transitional design, not the long-term page-level persistence engine.

## Build & publish

Build machine prerequisites: stable .NET **10 SDK** and NuGet restore access. From the repository root, `global.json` selects an installed .NET 10 feature band (latestFeature), not an unrelated installed SDK 11. Keep the existing bin/obj for warm incremental work. The server project excludes local tests/diagnostic-output roots from default SDK items, without changing its embedded scripts, schema, or linked EditorSource content.

For an ordinary folder publish, use exactly one native command. MSBuild owns restore and compilation; do not prepend restore/build or force a compiler skip. Choose a new isolated output folder, outside source and IIS:

```powershell
dotnet --version
dotnet publish .\server\NSP.Portfolio.Server.csproj -c Release -o D:\Build\NSPPortfolioPublish --verbosity minimal "-clp:PerformanceSummary;DisableConsoleColor"
```

For isolated incremental acceptance, repeat at a fixed HEAD with the same SDK/configuration/cache and a different empty output path. Add a binlog outside the checkout when diagnosing unexpected Csc/Restore. Use `node scripts/verify-native-build-policy.cjs` for static checks and `--evaluate` for actual read-only SDK item evaluation. Neither verifier starts the application, accesses a database or deploys.

GWD: add a **new project profile** pointed at the `server` folder, or select
the prepared publish folder. Configure a separate IIS website `NSPPortfolio`,
app pool `NSPPortfolioPool` with **No Managed Code** and one HTTPS binding on
the selected port 5088. Supply `/api/health` as the health path. Do not target
an NSPOffice IIS root, app pool, site or rollback history. Install the .NET 10
**ASP.NET Core Hosting Bundle** on the IIS machine. Do not overwrite
`server/appsettings.json` with secrets in source control.

Environment (via IIS / secured deployment configuration, not GitHub):

```text
ConnectionStrings__Portfolio=Server=localhost;Database=NSPPortfolio;Integrated Security=True;Encrypt=True;TrustServerCertificate=False
Portfolio__DataRoot=D:\NSPPortfolioData
Portfolio__AllowAnonymousLoopback=false
Portfolio__RequireHttpsForRemote=true
```

Grant the dedicated IIS app pool/service identity filesystem write access to
`D:\NSPPortfolioData\assets`, and a SQL login with least privilege.
Only the application's published files go into IIS. SQL files, originals,
backups and data must not reside in the GWD deployment/rollback folders.
On Windows with IIS in-process, `HttpContext.User` is populated by Windows
Authentication when IIS is configured with Windows Authentication enabled.
This initial server **denies** unauthenticated LAN API requests.

For IP-only access via HTTPS, a valid certificate needs the actual server IP
in its **IP SAN**, trusted by clients. Prefer an internal DNS name with a trusted
certificate when possible. HTTP to remote IPs is denied by default; changing
`RequireHttpsForRemote` is a conscious lab-only security exception.

## Clean-start acceptance gates

1. Confirm existing V348 remains usable and unchanged.
2. Provision empty `NSPPortfolio`, install `001_baseline.sql`; health = 200.
3. Verify an anonymous LAN API request receives 401 (or 403 without TLS).
4. With authorized credentials: GET workspace = exists:false, revision:0.
5. PUT a **new** valid Page-First workspace with expectedRevision:0; GET revision=1.
6. Repeating expectedRevision:0 must return 409 and must not change the stored data.
7. Create two isolated projects and pages; validate the SQL project index.
8. Upload a test image; validate SHA-256, server-side asset read, and ownership.
9. Create a named backup and verify revision and saved contents.
10. Publish/rollback via GWD and verify SQL+assets are unchanged by rollback.
11. **Only after** the renderer binds to this backend: test designer, history,
    images, Hotel Text, ZIP, print/PDF and project deletion with progress.
12. **Do not erase IndexedDB/browser V348 yet**, even though its current data
    is disposable; leave it for rollback until the new server editor is accepted.

## Render-engine assessment

Current Browser V348 renders graphics through `V.renderObjects` DOM/HTML
with CSS transforms and a shared graphics-core. Before replacing it, record:
first usable render, project open/page switch, 100 / 1,000 / 5,000 elements,
drag latency p50/p95, zoom/pan, image memory, RTL text, vector clip, and
PDF output parity. Keep the existing Page-First scene data as the contract.

Candidate steps, in decreasing migration risk:
1. Separate static assets from the 1.4 MB inline HTML; cache JS/CSS, defer
   inactive library panels, virtualize offscreen element lists and thumbnails.
2. Render only dirty scene elements; cache image thumbnails and text metrics;
   batch geometry/reflow into animation frames; isolate parsing/export in workers.
3. Trial Canvas2D/OffscreenCanvas for thumbnails and previews only; verify RTL,
   font fallback, vector clipping, hit tests and print parity.
4. Benchmark WebGL (PixiJS) for image-heavy interactive canvases **only** if
   real measurements justify it. Do not replace editable text or PDF rendering
   merely to gain nominal GPU acceleration.

The IIS/server move improves persistence, indexing and I/O control, but **does
not itself accelerate client-side painting**.

## Risks and rollback

- The entire workspace JSON is currently written in one CAS operation; the
  relational index is derived on every save. This is correct for initial
  bootstrapping but can be costly for large documents. Next milestone: scoped
  page saves with explicit revision and atomic ownership checks.
- Asset files are immutable and can outlive SQL metadata after interrupted
  uploads; background orphan collection must be introduced **only after**
  reference checks and backup retention rules are implemented.
- Do not expose port 5088 to the public Internet until authentication, HTTPS,
  backups, upload limits and penetration testing are accepted.
- No .NET compiler, SQL Server, IIS, GWD or Windows G: drive were available
  in this assistant runtime; source commits alone do NOT prove build/runtime.

## Next implementation milestones

- **MIG-002**: Server-mode adapter of the existing V348 editor with
  workspace reads/writes through the SQL API, no IndexedDB primary data,
  protected reconciliation, and no browser File System Access requirement.
- **MIG-003**: Page-specific transactions, server-managed project deletion and
  true progress/events, Project ZIP upload/export with server assets.
- **MIG-004**: Performance profile and low-risk render optimizations; PDF and
  graphics parity suite; LAN and GWD owner acceptance.


## MIG-004 renderer performance (Server 0.4.0)

The deployed editor keeps V348 and Schema 3. EditorShell hoists the existing selection Set outside the per-object loop, exactly as qualified in Actions run 46845764705. The standalone V348 file is untouched; the server fails closed if the source anchors change. The production response carries the nsp-renderer-revision meta marker. See [MIG-004 report](../project%20evolution/MIG-004-ENGINE-PERFORMANCE-FA.md) for numerical qualification, regression and limitations. No alternate Canvas/WebGL/Worker rendering engine is enabled.
