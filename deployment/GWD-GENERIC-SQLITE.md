# Fresh SQLite installation with generic GWD V390+

Source candidate; not a qualified production release. The root manifest selects server/NSP.Portfolio.Server.csproj, SQLite and PortfolioSqlite. No SQL Server, Node or dedicated Portfolio deployment mode is needed for this path.

1. Select the repository ROOT (not the nested server directory) in GWD Full IIS Deploy. Pull both repositories to matching V390+ and this source commit.
2. In Database / Connection Settings choose SQLite, connection key PortfolioSqlite. In Project Settings / Persistent data choose a new dedicated fixed local folder, for example D:\NSPPortfolioData. Create only the empty database subfolder beforehand. Select D:\NSPPortfolioData\database\Portfolio.db and explicitly enable "The application initializes its SQLite schema if this file is missing". Check database placement. Existing installations must keep their actual file and must not request fresh creation.
3. Choose a new exclusive IIS site NSPPortfolio, pool NSPPortfolioPool, HTTP port 5088 (or another free LAN port), a separate hosting folder e.g. D:\NSPPortfolioSite, Windows Authentication, health path /api/health. Never use the NSPOffice target/pool/database. .NET 10 Hosting Bundle and IIS Windows Authentication are required.
4. Set the actual authorized Windows account(s) in local deployment configuration, never commit identities/secrets from the server. Example server/appsettings.Production.json (before Publish):
   ```json
   {"Portfolio":{"Access":{"ManagerUsers":["MACHINE\\actual-user"],"ReaderUsers":[]}}}}
   ```
   Replace the placeholder with actual whoami result(s); Windows groups are supported too. Do not enable anonymous production access. HTTP is for a trusted isolated LAN, not public internet. The health endpoint must return 200 with databaseProvider SQLite and schema 3.
5. The ordinary GWD connection writer replaces the relative template with the selected absolute file. The server derives DataRoot from the selected file. GWD grants its selected IIS pool scoped data access and writes an authorization only when it creates a verified new target and explicit creation consent is present. The app claims the marker atomically and creates its own schema on startup. A missing file on an existing/retried site, existing assets, or a stale/claimed marker is not a request to create a blank database. Use reviewed explicit recovery instead.
6. Verify the app can be opened by each authorized account, create/save/reopen a disposable project and image, test restart, ZIP import/export and PDF. No build or IIS test was executed by this source change. GWD's SQLite online backup is database-only; back up the complete external data root including immutable assets in a consistent stopped application snapshot before relying on recovery.

SQL Server remains an optional explicitly configured provider, not a fallback. Existing SQLite CLI deployments still use Portfolio:DatabaseProvider=SQLite, absolute Portfolio:DataRoot and --initialize-sqlite for a clean first installation. Do not convert an existing database by changing the profile.
