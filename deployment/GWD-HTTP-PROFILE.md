# GWD — HTTP target profile (planning only)

Owner corrected the requirement: HTTP only, no HTTPS. GWD V299 already uses HTTP. No GWD source or existing profile has been modified.

| Field | Target |
|---|---|
| Site | NSPPortfolio |
| Pool | NSPPortfolioPool |
| Port | 5088 |
| Scheme | HTTP |
| HealthPath | /api/health |
| Database | NSPPortfolio |
| Browser | V348 |
| Framework | .NET 10 |

Do not import an NSPOffice profile or deploy with current GWD until the Portfolio-specific prepared package/release-marker contract and externally provisioned least-privilege SQL path have been validated. GWD V299's ordinary SQL preparation grants db_owner to the app-pool principal and its prepared publish requires wwwroot; it expects live GWD-specific release markers. No automatic workaround or privilege expansion. Use the independent HTTP package/scripts documented in README-FA.md.