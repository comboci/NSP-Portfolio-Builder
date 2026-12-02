# MIG-004 — Engine & Performance (baseline protocol)

2026-12-02 — baseline `2b3e306671973b46b250c271be07894067d8a032` / Browser V348, Server 0.3.0, Schema 3.

MIG-003 CI PASS. This commit adds only a reproducible browser regression and A/B harness; no production optimization is applied until results support it. Baseline is served by real ASP.NET Core/SQL Server 2022 in CI; candidate is isolated HTML source substitution (selection Set once per render). Same Chromium runner, synthetic fixture, exact HTML hash and DOM count parity, sample render/layout p50/p95, JS heap and task CPU; 100/1,000/5,000 objects, single/multi selection. Separate Canvas, image-decode, Worker diagnostic probes do not establish production replacement performance. Browser PDF, thumbnail virtualization, page edit/undo/redo, persistence, backup and ZIP paths included. Native IIS/GWD and comprehensive existing acceptance matrix are NOT RUN. Results pending CI; no speedup claimed.
