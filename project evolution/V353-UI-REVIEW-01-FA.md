# Version 353 — Toolbox UI Review 01

Date: 2026-12-10
Repository: comboci/NSP-Portfolio-Builder
Baseline: 7dd2d60c7f8b19e0108da2c05c0d529e33c2011b
Scope: UI-only. No operational database, SQL schema, REST API or project-data migrations.

## Corrections
- Consistent General/NSP Toolbox rows: #eef7fc fill, border #c0d6e1, 38px row height, matching padding, icon size 19px, hover and focus styles.
- 'کامپوننت‌های من' moved out of left Toolbox into right-side Operations navigation, with a management page using the existing custom-component registry.
- Existing insert, edit, dependency and delete actions reused, including original safety protections and ID references.
- Component Editor stays in the NSP Toolbox. Creating components from page selection stays available from the existing context menu.

## Implementation note
The embedded editor HTML source is ~11MB and the connector rejected a whole-file blob upload. For this bounded UI change the server applies an anchor-validated UiV353 patch after its existing EditorShell transformations. The large V352 authored template stays unchanged, while actual server-served HTML advertises V353. Each missing/ambiguous anchor causes startup to fail closed, not serve partially modified UI. Template synchronization can absorb this patch once source workspace tooling is available.

## Release metadata
Browser served version: 353
Server assembly and deployment manifest: 0.4.9
SQL schema: 3 (unchanged)
Release/health/CI fixture expectations updated.

## Verification
- GitHub repository read and baseline SHA: PASS
- UiV353 JavaScript component-page and route syntax: PARSE PASS
- Source anchors: inspected in V352; runtime constructor execution NOT RUN
- dotnet build: NOT RUN
- Live browser, keyboard/drag, saved-project reopen, visual comparison: NOT RUN (owner runtime review)
- Deployment: NOT PERFORMED
- NSPOffice operational database: UNCHANGED
