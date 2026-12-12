# SQLite backup and isolated restore drill (V363 source candidate)

The native administrative recovery tool is separate from GWD's database-only SQLite backup and the SQL Server PowerShell scripts. Run it from a reviewed published application with the same .NET runtime. Neither command starts an HTTP host, changes IIS, migrates a schema or replaces production data.

## Backup

1. Stop only the dedicated Portfolio Builder application/site/pool, wait for its process to exit and prevent external writers or asset cleanup. Do not stop or change NSPOffice or other applications. The quiescence flag is an operator confirmation, not automated process detection.
2. Select the actual external DataRoot (containing database/Portfolio.db and assets/). Use an existing access-restricted parent folder for a new backup destination on a fixed local drive, separate from DataRoot and application files. The backup contains account password hashes and project data; protect its ACL, encryption at rest and offsite retention.
3. Example (replace binary and paths with the actual installation):

    dotnet "D:\NSPPortfolio\releases\<release>\NSP.Portfolio.Server.dll" --sqlite-backup "D:\NSPPortfolioData" "E:\PortfolioBackups\2026-12-12-001" --confirm-quiescent

The native SQLite backup API copies committed database/WAL data into new staging. It verifies schema/application identity, integrity, foreign keys, page overlays, stored-image references and registered assets (including assets retained for old named backups). Only registered immutable files are copied. The manifest records revision, asset/backup/account counts and exact SHA-256/length inventory. Successful staging is renamed to the new destination and reports BACKUP_VERIFIED. Failed partial directories are evidence, not valid backups; review before removing them.

## Isolated restore

    dotnet "D:\NSPPortfolio\releases\<release>\NSP.Portfolio.Server.dll" --sqlite-restore-test "E:\PortfolioBackups\2026-12-12-001" "D:\PortfolioRestoreDrills\2026-12-12-001"

The destination must not exist; its parent must exist and be access-restricted. The tool verifies the package, copies it into new staging, verifies database and assets again, enables WAL on the copy, then publishes the new DataRoot. The original package is never opened as a writable database. RESTORE_DRILL_VERIFIED means the isolated database and registered assets passed these checks, not that production has been restored or the runtime accepted. Test a separate instance with the restored root and an unused local port; verify authorized access, workspace, images, backups, ZIP and PDF before any owner-approved cutover. No automatic cutover, overwrite or deletion is available.

## Scope and limitations

- Includes the SQLite database (named backups, page overlays and local account rows) and registered immutable image bytes. Unregistered/orphan files, transient files, initialization markers, IIS settings, binary releases, Office connection configuration and protection keys, and ASP.NET cookie keys are deliberately excluded. Reconfigure Office explicitly after recovery, preserve required server authentication/configuration separately, and sign in again. A complete server-disaster plan also needs the reviewed release and independent secure configuration/key backups.
- Named workspace backups inside the database are not a substitute for this external package. Raw-only backup rows are forensic data, not restorable workspaces; a package with broken registered references or assets is rejected, even if a historical raw row is the only reference. Use a separate forensic capture for damaged source files.
- SHA-256 inventory detects corruption and inconsistent content, not deliberate replacement of both content and manifest by a privileged attacker. Protect backup storage; keep an independent trusted copy. The tool does not prove that the application was stopped, perform cryptographic signing, guarantee power-loss durability of directory metadata, or qualify disaster recovery on the owner server.
- Do not use SQL Server backup/restore scripts for SQLite. SQL Server backup/restore remains separate.
