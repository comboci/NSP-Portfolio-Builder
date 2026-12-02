# GWD — Profile specification (not an importable or authorized live deployment profile)

Repository: comboci/GWD @ 6c51368a87e3d72434591a9f9dcdb3c1325df7d7.
- Read-only inspection: current DeploymentProfile has HttpPort, HostHeader and HealthPath, no HTTPS scheme/certificate binding fields.
- DeploymentService.cs preflight calls RequireSelectedHttpBindingAsync; health and release verification URLs are HTTP. HTTP redirect is not accepted. Existing GWD release **cannot activate a TLS-only Portfolio site safely**.
- Do not use current GWD deploy/fast/rollback with this target, or create HTTP bindings/disable TLS checks. No change to GWD was made in the Portfolio repository.

Proposed dedicated profile after GWD HTTPS support is implemented and validated:

| Field | Value |
|---|---|
| ApplicationName | NSPPortfolio |
| TargetMode | Local Server |
| SourceFolder | owner-selected clean Git checkout |
| ApiProjectPath | server/NSP.Portfolio.Server.csproj |
| TargetFrameworkMajor | 10 |
| RequiresNode | false |
| BuildMode | Prepared IIS Publish |
| ReadyPublishFolder | verified artifact publish directory |
| HostingRoot | D:\NSPPortfolio (release layout must match GWD versioned path contract) |
| DeploymentRoot | D:\NSPPortfolioDeployment |
| BackupRoot | D:\NSPPortfolioBackups\GWD (separate from SQL/Asset backups) |
| UseDefaultIisWebsite | false |
| SiteName | NSPPortfolio |
| AppPoolName | NSPPortfolioPool |
| Port | 5088 |
| Scheme | HTTPS only (new GWD feature needed) |
| HostHeader | real trusted TLS SAN hostname or IP |
| HealthPath | /api/health |
| DatabaseName | NSPPortfolio |
| UseWindowsAuthentication | true |
| CreateBackupBeforeDeployment | true |
| KeepPreviousDeploymentForRollback | true |
| CleanupPreviousDeployments | false |
| GitSourceVerificationMode | Strict when GWD supports this package flow |

Required GWD engineering gates: preserve existing HTTP profiles unchanged; per-profile HTTPS endpoint construction across preflight, health, background monitor, identity/version checks and rollback; exact certificate/port/site verification; no HTTP fallback, no TLS validation bypass, no global certificate changes; HTTPS release identity verification compatible with Windows auth (authenticated probe or explicit anonymous release metadata route; not arbitrary unauthenticated access); prepared publish and retained-release rollback validation. No shared production DB operations. Test on independent sandbox IIS site before using this profile. Until then use deployment/Install-NSPPortfolioIis.ps1 and Activate-NSPPortfolioRelease.ps1 for activation.
