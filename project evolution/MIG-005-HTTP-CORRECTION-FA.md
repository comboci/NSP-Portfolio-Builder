# MIG-005 — owner correction: HTTP only

2026-12-02 — Owner explicitly reversed the prior HTTPS requirement. Baseline 1fee731892be03cb2572dab1a922aacf36f4a0bd. Server 0.4.2 / Browser V348 / SQL Schema 3. The former HTTPS package and procedure are superseded.

- One HTTP binding at dedicated port 5088, no HTTPS/certificate/redirect, health aliases /api/health and /api/v1/health. Production authentication and access policy remain; SQL encryption is independent of web HTTP.
- HTTP non-secure origin: SHA-256 fallback for text-flow signatures and repository ZIP/image hashes; standalone index.html unchanged. Real Chromium non-secure hostname regression and Node SHA-256 reference tests added. Native local filesystem/clipboard APIs remain subject to browser restrictions.
- HTTP-only manifest contract 2, fail-closed IIS target validation, separate data/backups; reject rollback to HTTPS-only 0.4.1. No modification of NSPOffice/port 80, no actual installation.
- GWD V299 main c8ddea6e32a9fab92fa5c7303b95d0106b43bc76 read-only audited; no HTTPS development or profile change. It supports HTTP; independent prepared-package marker and least-privilege SQL integration remain open. Direct HTTPS work cancelled. Dedicated HTTP install/activate scripts provided.
- HTTP unencrypted LAN-only; production user identities and site acceptance remain unverified. New CI results pending.

See [deployment guide](../deployment/README-FA.md).

## Verified checkpoint

- Code commit `57a617cc6a2dffc0e6e2a0ba4a60374472136079`. [CI 46852295992](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46852295992): SUCCESS, 0 build warnings/errors, 12/12 Node tests including SHA-256 reference test, 34 access policy and 18 deployment package assertions; SQL integration, isolated restore/CHECKDB/assets and production HTTP-only no-redirect/authorization smoke PASS.
- [HTTP artifact](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46852295992/artifacts/15589601671): NSPPortfolio-HTTP-Schema3, 27,136,489 bytes; verified 56-file manifest. The prior HTTPS artifact is superseded.
- [Browser run 46852295913](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46852295913): in_progress at checkpoint; no final result claimed.
- Owner IIS and GWD deployment/rollback remain untested; GWD V299 and NSPOffice profiles unchanged. HTTP LAN-only requirement confirmed; no live installation.

## GWD integration correction — 0.4.3

Previous 46852295913 timeout diagnosed by run 46855570921: synthetic route.fulfill baseline navigation in insecure origin lost the actual response address space; Chromium blocked same-origin subresources as loopback private network requests. Separate actual unmodified HTTP nonsecure regression and synthetic A/B on loopback; no browser policy override. GWD V302 dedicated menu uses fixed embedded scripts and a new running release identity gate; no generic db_owner provisioning. Server 0.4.3 requires HTTP manifest releaseId/commit to match active path and Health during activation/rollback. CI and owner acceptance tracked separately.
