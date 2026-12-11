# V363 — Integrated Audit Recovery / Batch 01 (source candidate)

- Baseline: `12eb265b225192e813d28755b003dc98f27d8b23` (V362).
- Scope: PB-AUD-01 and PB-AUD-09 only. Other eight audit findings remain open pending reproduction against current main.
- PB-AUD-01: Relationship / related-party logic and nested draft controls are locked during asynchronous Query Builder operations. Changes cannot increment the request epoch while busy; a replacement view is released after the previous host's request settles.
- PB-AUD-09: Preview response is checked against the captured draft signature. Editing completed preview inputs, output fields, sorting or conditions invalidates the displayed result. No API or operational database modifications.
- Evidence: source and regression test JavaScript parsed; all three deferred transport/DOM-double regressions failed on baseline and passed on candidate in an isolated JavaScript execution. The tests are appended to the existing v355-query.test.cjs suite.
- Not run: full Node suite, build, real Chromium, NSPOffice operational connection, SQL/SQLite, PDF, IIS, GitHub Actions. Release identifiers intentionally remain 362 until all recovery batches are integrated and verified. Do not mark the entire recovery accepted.
