# MIG-004 — Engine & Performance (baseline protocol)

2026-12-02 — baseline `2b3e306671973b46b250c271be07894067d8a032` / Browser V348, Server 0.3.0, Schema 3.

MIG-003 CI PASS. This commit adds only a reproducible browser regression and A/B harness; no production optimization is applied until results support it. Baseline is served by real ASP.NET Core/SQL Server 2022 in CI; candidate is isolated HTML source substitution (selection Set once per render). Same Chromium runner, synthetic fixture, exact HTML hash and DOM count parity, sample render/layout p50/p95, JS heap and task CPU; 100/1,000/5,000 objects, single/multi selection. Separate Canvas, image-decode, Worker diagnostic probes do not establish production replacement performance. Browser PDF, thumbnail virtualization, page edit/undo/redo, persistence, backup and ZIP paths included. Native IIS/GWD and comprehensive existing acceptance matrix are NOT RUN. Results pending CI; no speedup claimed.

## Verified execution checkpoint — 2026-12-02

- Existing server CI [46844999927](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46844999927): Windows build/publish and live isolated SQL integration PASS. Production source unchanged from MIG-003.
- [46844999999](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46844999999): Playwright installation blocked by Ubuntu 26.04; fixed by pinning Ubuntu 24.04 in `e1677da`.
- [46845095170](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46845095170): .NET Release 0 warnings / 0 errors; real Chromium / SQL startup PASS. Image check initially looked only for HTML img although real viewport uses SVG image. Fixed in `ec3cdda` to verify actual source URI, not merely presence. Normalize known random clip identifiers preserving relationships for A/B.
- [46845397272](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46845397272): .NET Release 0 warnings / 0 errors; Chromium 145.0.7632.6, Ubuntu 24.04, AMD EPYC 7763, 4 logical CPUs, 15984 MiB. SQL-backed startup 350 ms, page open 193 ms (one observation, not an A/B or statistical result), fixture 81830 bytes. Five actual rendered objects, RTL Persian text, SVG path, verified image source PASS. Toolbar click timed out because the selected button was hidden by dock layout. This is a failed regression attempt, not acceptance. Harness `a156aa7` opens Toolbox and uses visible locator; independent scenario failures remain reported and benchmarking may collect evidence without hiding failed regression.
- Latest run [46845764705](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46845764705) started on `a156aa70168f3a5cc08215a0d3decf7d05f7fe0b`; final result pending at this checkpoint.
- No production renderer optimization approved. Full benchmark, baseline/candidate parity and regression acceptance remain gated. Do not mark MIG-004 complete or proceed to MIG-005 as accepted until evidence supports it. Native Windows/IIS, full V348 regression matrix, owner hardware timing and end-to-end feature coverage remain open. No user DB touched.

## Qualification result and production change

- Run [46845764705](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46845764705): PASS, 14/14 regression cases, 6/6 normalized markup and DOM-count comparisons, qualification gate true. Full machine-readable [report](MIG-004-QUALIFICATION-46845764705.json).
- Production: Server 0.4.0, editor V348, SQL Schema 3. Apply only the qualified one-Set-per-render hoist at the fail-closed EditorShell boundary. Standalone index.html remains unchanged. No schema, graphics, API, or feature removal.
- Final A/B harness verifies the actual served optimized marker and tests the production response unchanged; baseline reconstructs exactly the inverse renderer transformation. Final run must pass all 14 cases and the original numerical gate. Production qualification is pending final CI.

| Scenario | Render p50 before ms | After ms | Reduction % | Sampled JS heap peak before MiB | After MiB |
|---|---:|---:|---:|---:|---:|
| 100-single | 1 | 0.9 | 10 | 10.44 | 10.99 |
| 100-multi | 1 | 0.8 | 20 | 10.44 | 10.48 |
| 1000-single | 6.5 | 6.4 | 1.54 | 23.96 | 23.64 |
| 1000-multi | 13 | 5.6 | 56.92 | 35.61 | 23.66 |
| 5000-single | 32.7 | 27.1 | 17.13 | 84.95 | 83.63 |
| 5000-multi | 183.4 | 27.3 | 85.11 | 114.54 | 83.12 |

5,000 multi-select: p95 186.5 -> 28.8 ms, task duration 3923.26 -> 2326.30 ms, DOM layout p50 224.1 -> 241 ms. 100-page thumbnails: 4 hydrated initially / 3 after scroll in both versions. Page switching p95 238 -> 493 ms in five observations, not an accepted optimization of navigation. Real Chromium two-page A4 PDF, 18,924 bytes both, ZIP roundtrip 187,107 bytes both. Canvas/Worker diagnostic probes are not evidence to replace the renderer. Retain DOM/SVG, existing Canvas utilities and thumbnail virtualization. No new WebGL/Worker production rendering.

## Final production acceptance — 2026-12-02

Tested code commit `af095411346c5deeadeae923e4e04c9c61734413`; Server 0.4.0 / Browser V348 / SQL Schema 3.

- [Build/Publish and SQL CI 46847896972](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46847896972): PASS; 11/11 Node contract tests; Windows .NET Release 0 warnings / 0 errors; Publish IIS and fail-closed HTTP smoke PASS; isolated SQL Server 2022 and migration 001/002/003, independent page, stale CAS, owner isolation, dedup/roundtrip, backups, exact project deletion, ZIP CRC and corrupt input PASS.
- [Final real Chromium A/B 46847896963](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46847896963): PASS, 14/14 targeted regression cases, 6/6 normalized markup SHA-256 and DOM-count parity, numerical gate true, actual production HTTP response tested without modification. Chromium 145.0.7632.6, Ubuntu 24.04, AMD EPYC 9V45, 4 logical CPUs, 15984 MiB host RAM. Seven timed samples per rendering scenario. Evidence: [MIG-004-PRODUCTION-46847896963.json](MIG-004-PRODUCTION-46847896963.json); qualification evidence retained separately.
- Production change: selection Set hoist only, served V348; standalone index.html and DB schema unchanged. No functionality intentionally removed; no other graphics engine replacement.

| Scenario | Render p50 before ms | After ms | Reduction % | Sampled JS heap peak before MiB | After MiB |
|---|---:|---:|---:|---:|---:|
| 100-single | 1.2 | 0.8 | 33.33 | 11.05 | 10.97 |
| 100-multi | 0.9 | 1.2 | -33.33 | 10.77 | 10.49 |
| 1000-single | 6.3 | 6 | 4.76 | 23.98 | 23.63 |
| 1000-multi | 13.2 | 5.8 | 56.06 | 35.61 | 23.67 |
| 5000-single | 30.7 | 27.7 | 9.77 | 84.84 | 83.73 |
| 5000-multi | 188.3 | 27.8 | 85.24 | 114.44 | 82.8 |

5,000 multi-select: p95 224.1 -> 31.9 ms, DOM layout p50 247.4 -> 247.1 ms, sampled JS heap peak 114.44 -> 82.80 MiB, cumulative task duration 4083.11 -> 2481.93 ms. These are isolated headless CI measurements, not general application speed or total process memory. 100-object multi-select render p50 increased 0.9 -> 1.2 ms (+0.3 ms); 100-page navigation p50 219 -> 177 ms but p95 231 -> 497 ms (five observations, similar tail increase in qualification run). Navigation tail remains a follow-up; no claim of improvement across all workflows. A4 two-page Chromium PDF 18924 bytes both; ZIP 187107 bytes both; no visual pixel/PDF binary-equivalence claim based on byte length. Canvas, image decode and Worker probes are diagnostic only. Full V348 acceptance matrix, native print dialog/physical output, actual owner hardware, Windows IIS/GWD runtime and deployment/security/backup restore acceptance remain open.

**MIG-004 targeted CI gate accepted.** Proceed to MIG-005 deployment preparation and acceptance; do not mark full production deployment or every legacy feature accepted. No owner's database or IIS was touched.
