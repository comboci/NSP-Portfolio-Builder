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

## Verified release checkpoint — 2026-12-02

Code SHA `1d895ac88d7c891a686d0562903d4b799a331935`. [Build/SQL/HTTPS run 46850741709](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46850741709) completed SUCCESS.
- Release .NET Build 0 warnings / 0 errors; Publish IIS and 11/11 Node contract tests PASS; 34 access/readiness policy assertions PASS.
- 18 PowerShell/package assertions PASS, including syntax, 56-file SHA-256 manifest, non-overlapping paths, immutable copy, tamper rejection. This is not execution against live IIS.
- Real isolated SQL 2022: migration 001/002/003, independent page writes/CAS, asset/ZIP/delete, named restore/atomic protection checkpoint and rejected raw-only or stale restores PASS. SQL COPY_ONLY CHECKSUM backup, VERIFYONLY, actual restore to a separate database, CHECKDB, schema/revision/backup parity and copied asset hashes PASS. Windows SQL admin script execution remains NOT_RUN.
- Production HTTPS Kestrel smoke with a trusted CI CA and no certificate bypass: readiness 200, anonymous access and write denial, no plain HTTP access, security headers PASS. Development-only loopback HTTP exists solely in isolated prior CI tests; no HTTP production binding is permitted. Real IIS Windows identity/AD membership enforcement remains NOT_RUN.
- [Download CI deployment artifact](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46850741709/artifacts/15588282784): NSPPortfolio-HTTPS-Schema3, 27,135,875 bytes; release 0.4.1-1d895ac88d7c. Package is built and validated, not installed.

- Browser CI [46850741752](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46850741752): success; targeted regression 14/14; performance gate true. 5000 multi-select render p50 251.4 -> 33 ms. Owner hardware navigation tail and full V348 acceptance remain open.
- GWD live activation remains BLOCKED: current HTTP-only code must be upgraded before use on HTTPS :5088. No HTTP fallback; no GWD or NSPOffice source/settings altered. Real IIS/SQL host, certificate, users, full acceptance and rollback drill remain open. No owner machine touched.
