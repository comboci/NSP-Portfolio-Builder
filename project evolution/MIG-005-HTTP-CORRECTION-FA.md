# MIG-005 — owner correction: HTTP only

2026-12-02 — Owner explicitly reversed the prior HTTPS requirement. Baseline 1fee731892be03cb2572dab1a922aacf36f4a0bd. Server 0.4.2 / Browser V348 / SQL Schema 3. The former HTTPS package and procedure are superseded.

- One HTTP binding at dedicated port 5088, no HTTPS/certificate/redirect, health aliases /api/health and /api/v1/health. Production authentication and access policy remain; SQL encryption is independent of web HTTP.
- HTTP non-secure origin: SHA-256 fallback for text-flow signatures and repository ZIP/image hashes; standalone index.html unchanged. Real Chromium non-secure hostname regression and Node SHA-256 reference tests added. Native local filesystem/clipboard APIs remain subject to browser restrictions.
- HTTP-only manifest contract 2, fail-closed IIS target validation, separate data/backups; reject rollback to HTTPS-only 0.4.1. No modification of NSPOffice/port 80, no actual installation.
- GWD V299 main c8ddea6e32a9fab92fa5c7303b95d0106b43bc76 read-only audited; no HTTPS development or profile change. It supports HTTP; independent prepared-package marker and least-privilege SQL integration remain open. Direct HTTPS work cancelled. Dedicated HTTP install/activate scripts provided.
- HTTP unencrypted LAN-only; production user identities and site acceptance remain unverified. New CI results pending.

See [deployment guide](../deployment/README-FA.md).
