# MIG-005 — HTTPS deployment preparation and acceptance

2026-12-02 — baseline `52700095a15c6ebdee19cc75cebf757a8d73c08c`; MIG-004 targeted CI accepted.

## Scope / decision
- HTTPS-only exact local IPv4 binding port 5088, site NSPPortfolio, pool NSPPortfolioPool; NSPOffice/80 untouched. Separate SQL NSPPortfolio and asset/backup/release directories.
- Server 0.4.1, V348, Schema 3 unchanged. Windows allowlist/AD groups manager + summary-only reader, explicit denial otherwise; development loopback bypass not effective in Production. Health checks SQL readiness and writable asset root; no host-wide HSTS. Exact per-project isolation is not implemented.
- Named backup CAS restore with atomic pre-restore checkpoint, raw-only rejection; independent SQL copy-only/checksum backup and asset inventory; restore drill only into new isolated DB, no production overwrite. Verified release manifest and dedicated IIS release activation/rollback scripts. Physical data persists across code rollback.
- GWD audited at 6c51368a87e3d72434591a9f9dcdb3c1325df7d7: HTTP-only preflight and health. Current GWD activation/rollback for TLS-only site BLOCKED; no HTTP fallback and no modification to GWD. Dedicated HTTPS deployment scripts are the alternative; actual IIS and GWD support/owner hardware acceptance NOT_RUN.
- Build/publish, targeted regression and isolated SQL tests including full restore and trusted HTTPS smoke, manifest tests and artifact packaging added to CI. Results not yet verified.
- User input required only at real installation: actual server IPv4/DNS SAN, trusted certificate thumbprint, local SQL instance/certificate and authorized Windows identities, server access. No real IIS site, SQL DB, user membership, firewall or data changed.

See [deployment guide](../deployment/README-FA.md) and [GWD compatibility](../deployment/GWD-HTTPS-PROFILE.md). Full V348 acceptance and navigation tail benchmark remain follow-ups.
