# NSP Portfolio Builder — Browser V354 / Server 0.4.10 (navigation and release identity; owner runtime pending)

Current local source includes Iran Resume and World Resume with offline vector data, Hotel Context with a server-side read-only NSPOffice adapter, Hotel Names/View/Grid bindings and record pagination, Our Website, structured SVG import and explicit-only Text Flow. The editor template is assembled from ordered includes in `server/Editor/portfolio-editor.html.in`, named modules in `server/Editor/parts/`, and the canonical map vector files. The authoring utility `node scripts/prepare-iran-map.cjs` regenerates the designated map data and modules; it does not start the app or run a build or tests. Native MSBuild assembles the identical `EditorSource/index.html` output. See [V354 source split](docs/V354-EDITOR-SOURCE-SPLIT.md).

The upstream HotelSource configuration is empty by default. See [Hotel Context contract](docs/HOTEL-CONTEXT-CONTRACT.md) for the actual endpoint and server-only configuration, [map data sources](docs/map-sources/README.md) for geometry/provenance, and [current handoff](project%20evolution/V352-INTEGRATED-SOURCE-HANDOFF-FA.md) for scope and remaining acceptance. The preceding V352 source delivery also described changes in the sibling NSPOffice PortfolioController; that repository is outside this V354 change.

V354 fixes the final Operations navigation declaration so My Components is not overwritten by the later menu reset, and aligns the served version, release manifest, health response and deployment scripts. The V352 package family remains eligible for verified rollback. See [V354 change report](project%20evolution/V354-UI-REVIEW-02-FA.md). The authored V352 template remains unchanged; the bounded server overlay supplies V354. No operational database change, build, live browser acceptance or deployment is claimed.

---

# NSP Portfolio Builder — Browser V351 (Data Controls: left-click Properties, right-click actions)

**Current browser source:** Version 351. A left click on an existing nonvisual control in the centered bottom tray selects that control and shows its fields directly in the left Properties pane; it never opens a floating action menu. Right click (or the keyboard context-menu key) selects the same control and opens the application menu containing Delete and Convert To, suppressing the browser's native context menu. Menu dismissal and rerender release handlers cleanly. The data-control creation tools remain in the NSP toolbox. Source changes have not been independently accepted in a browser runtime.

---

# NSP Portfolio Builder — Browser V350 (collapsible General/NSP toolbox and data-control creation)

**Current browser source:** Version 350. General and NSP toolbox sections can be independently expanded/collapsed; Hotel Text, Hotel View, Hotel Grid and Component Editor display as full-width entries. Hotel records, hotel logo and system logos are accessible from NSP. New Logo/System Logos controls are created from the toolbox (click or drag) and appear in the centered footer; the footer no longer offers "Add Control". The single existing Hotels data collection is selected rather than duplicated. Existing controls retain Properties and management actions in the footer. **Runtime visual acceptance and deployment are not implied by this source change.**

---

# NSP Portfolio Builder — Browser V349 (data-controls footer and consistent version labels)

**Previous source version:** Browser V349. The visible header, page title, application-version metadata, server release contract, and deployment checks all use V349. Server assembly version 0.4.7 and SQL schema 3 are separately versioned.

**Commit convention:** Every future source commit begins with the active browser version, for example `Version 349: <short change summary>`. When a new browser version is released, update the displayed version and the release checks in the same commit. A source commit or release-version change is not itself a deployment or browser acceptance test.

---

# NSP Portfolio Builder — Browser V343

[تصمیم Merge برای آزمون مالک](release/browser-v343/START-FA.md) · [ماتریس پوشش سورس](release/browser-v343/SOURCE-COVERAGE-FA.md) · [پذیرش مالک](release/browser-v343/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v343/OWNER-RESULTS-TEMPLATE.json)

---

# NSP Portfolio Builder — Browser V342 (Album kind / page ownership / structural receipt)

[گزارش V342](release/browser-v342/START-FA.md) · [پذیرش مالک](release/browser-v342/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v342/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V341 (Legacy album scope / print receipt)

[گزارش V341](release/browser-v341/START-FA.md) · [پذیرش مالک](release/browser-v341/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v341/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V340 (Page lifecycle / deferred cut)

[گزارش V340](release/browser-v340/START-FA.md) · [پذیرش مالک](release/browser-v340/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v340/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V339 (Image identity / explicit ownership)

[گزارش V339](release/browser-v339/START-FA.md) · [پذیرش مالک](release/browser-v339/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v339/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V338 (Template publication receipt / album scope)

[گزارش V338](release/browser-v338/START-FA.md) · [پذیرش مالک](release/browser-v338/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v338/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V337 (Public media persistence receipt)

[گزارش V337](release/browser-v337/START-FA.md) · [پذیرش مالک](release/browser-v337/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v337/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V336 (Restore / startup UI isolation)

[گزارش V336](release/browser-v336/START-FA.md) · [پذیرش مالک](release/browser-v336/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v336/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V335 (Private library / structural page receipts)

[گزارش V335](release/browser-v335/START-FA.md) · [پذیرش مالک](release/browser-v335/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v335/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V334 (Tile dependency fail-closed)

[گزارش V334](release/browser-v334/START-FA.md) · [پذیرش مالک](release/browser-v334/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v334/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V333 (Hotel Text dispatch and Custom Slot scope)

[گزارش V333](release/browser-v333/START-FA.md) · [پذیرش مالک](release/browser-v333/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v333/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V332 (V331-RT-002 measured Hotel Text rows)

[گزارش V332](release/browser-v332/START-FA.md) · [پذیرش مالک](release/browser-v332/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v332/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V331 (V330-RT-001 hotel card text fitting)

[گزارش V331](release/browser-v331/START-FA.md) · [پذیرش مالک](release/browser-v331/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v331/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V330 (A14 scoped source gate)

[گزارش V330](release/browser-v330/START-FA.md) · [پذیرش مالک](release/browser-v330/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v330/OWNER-RESULTS-TEMPLATE.json). **CONDITIONAL_SOURCE_GO / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V329 (A14 receipt and journal follow-up)

[گزارش V329](release/browser-v329/START-FA.md) · [پذیرش مالک](release/browser-v329/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v329/OWNER-RESULTS-TEMPLATE.json). **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V328 (A14 persistence receipt and import ownership)

[گزارش V328](release/browser-v328/START-FA.md) · [پذیرش مالک](release/browser-v328/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v328/OWNER-RESULTS-TEMPLATE.json). **CONDITIONAL_SOURCE_GO / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V327 (A14 owner handoff reviewed)

[گزارش V327](release/browser-v327/START-FA.md) · [پذیرش مالک](release/browser-v327/OWNER-ACCEPTANCE-FA.md) · [فرم شواهد](release/browser-v327/OWNER-RESULTS-TEMPLATE.json). **CONDITIONAL_SOURCE_GO / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V326 (A14 gate follow-up / owner acceptance prepared)

[گزارش V326](release/browser-v326/START-FA.md) · [پذیرش مالک](release/browser-v326/OWNER-ACCEPTANCE-FA.md). **CONDITIONAL_SOURCE_GO / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V325 (A14 final source gate)

[گزارش Gate مرحله A14](release/browser-v325/START-FA.md) — Restore، حفاظت کتابخانه و تاریخچه. **CONDITIONAL_SOURCE_GO / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V324 (A14 resource and persistence follow-up)

[گزارش ممیزی A14](release/browser-v324/START-FA.md) — حفاظت منابع، Import/Export و ثبت صفحه. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V323 (A14 independent source audit)

[گزارش ممیزی A14](release/browser-v323/START-FA.md) — هویت Pin، اعتبارسنجی آرشیو و حفاظت Detach. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V322 (A14 revision selection)

[گزارش تکمیل اولیه A14](release/browser-v322/START-FA.md) — انتخاب نسخهٔ آرشیوی و Pin تودرتو. **RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V321 (A14 Component Revision source candidate)

[گزارش A14](release/browser-v321/START-FA.md) — آرشیو نسخه‌ها و وابستگی‌ها. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V320 (A13 gate follow-up)

[گزارش کنترل A13](release/browser-v320/START-FA.md) — CONDITIONAL_SOURCE_GO_A14. **RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V319 (A13 final source follow-up)

[گزارش V319](release/browser-v319/START-FA.md) — Clipboard، Component، هندسه صفحه، انتقال پورتفولیو و حفاظت ذخیره. **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V318 (A13 independent source candidate)

[گزارش ممیزی مستقل A13](release/browser-v318/START-FA.md) — هشت یافته و اصلاح سورس. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V317 (A13 follow-up source candidate)

[گزارش A13 تکمیلی](release/browser-v317/START-FA.md) — Region تودرتو، قیود هندسی و بازآرایی صریح استایل. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V316 (Graphics A13 partial source candidate)

[گزارش A13](release/browser-v316/START-FA.md) — Auto Layout اختیاری متن و Region موجود؛ **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V315 (Graphics A12 source candidate)

[گزارش A12](release/browser-v315/START-FA.md) — حفاظت و تعیین تکلیف صریح صفحات ادامهٔ قدیمی. **SOURCE_CHANGED / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V314 (Graphics A11 source candidate)

[گزارش مرحله A11](release/browser-v314/START-FA.md) — بازآرایی محدود استایل در پورتفولیوی فعال و عیب‌یابی نسخه‌های کامپوننت. **PARTIAL / RUNTIME_PENDING**.

---

# NSP Portfolio Builder — Browser V303 (Graphics G12 source audit)

جمع‌بندی مهندسی و اصلاح دو ریسک بررسی نهایی. [پذیرش نهایی و محدودیت‌ها](release/browser-v303/START-FA.md). **PARTIAL / RUNTIME_PENDING؛ آمادهٔ انتشار نیست.**

# NSP Portfolio Builder — Browser V302 (Graphics G11 source candidate)

تاریخچه با اشتراک داده‌های تغییرنکرده؛ پیش‌نمایش Drag بدون دستکاری مدل تا رهاکردن. [گزارش G11](release/browser-v302/START-FA.md). کارایی اندازه‌گیری نشده است.

# NSP Portfolio Builder — Browser V301 (Graphics G10 source candidate)

پیش‌بررسی فیزیکی چاپ، پانچ درون خط برش، اضافه‌برش اختیاری برای رنگ تخت و بررسی کیفیت مشترک. [گزارش G10](release/browser-v301/START-FA.md). Runtime و PDF اجرا نشده‌اند.

# NSP Portfolio Builder — Browser V300 (Graphics G09 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش مرکز عیب‌یابی گرافیک](release/browser-v300/START-FA.md). بررسی فقط خواندنی و پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V299 (Graphics G08 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش و پذیرش Image Editor](release/browser-v299/START-FA.md). اصل تصویر و مالکیت دست‌نخورده‌اند. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V298 (Graphics G07 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش Typography و نمونهٔ پذیرش](release/browser-v298/START-FA.md). متن پایه و Schema محفوظ‌اند. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V297 (Graphics G06 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش Auto Layout](release/browser-v297/START-FA.md). چیدمان با پیش‌نمایش و اعمال صریح، بدون بازچینش خودکار صفحه‌های موجود. پذیرش `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V296 (Graphics G05 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش و پذیرش Component Editor](release/browser-v296/START-FA.md). Variant، مقایسهٔ Revision و Nest ایمن بدون تغییر Native یا نسخهٔ Schema. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V295 (Graphics G04 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش و پذیرش Smart Guides](release/browser-v295/START-FA.md). Grid و اندازه‌گیری فاصله به بوم محدودند. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V294 (Graphics G03 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش Selection و Transform](release/browser-v294/START-FA.md). ذخیرهٔ Project JSON و Native تغییر نکرده‌اند. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V293 (Graphics G02 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش معماری و پذیرش G02](release/browser-v293/START-FA.md). Graphics Core ماژولار و داخل همان HTML مستقل است. Native و Schema تغییر نکرده‌اند. پذیرش اجرایی `NOT_RUN`.

---

# NSP Portfolio Builder — Browser V292 (Graphics G01 source candidate)

شاخهٔ `engineering/graphics-engine-evolution`؛ [گزارش G01 و ماتریس پذیرش](release/browser-v292/START-FA.md). Native و داده/Schema پروژه تغییر نکرده‌اند. این نسخه فقط کاندید سورس است؛ Browser، PDF، IndexedDB و پذیرش مالک `NOT_RUN` هستند.

---

# NSP Portfolio Builder — Browser V291 (integrated source candidate)

شاخه `audit/v290-integrated-components`؛ گزارش و وضعیت پذیرش در `release/browser-v291/START-FA.md`. Native تغییر نکرده است. نسخهٔ نهایی عملیاتی نیست؛ Browser/PDF/IndexedDB روی این کاندیدا هنوز NOT_RUN.

---

# NSP Portfolio Builder — Browser V164 / Native V138 (۱۸ مرحله ممیزی‌شده، بدون Runtime)

**Browser:** نسخه ۱۶۴، تک‌فایل `index.html`، مدل Page-First و `IndexedDB` مستقل. **Native:** نسخه ۱۳۸ در `native-ui/`، Tauri/SQLite schema 13 فعلاً فاز جدا. از V145 تا V164 تعداد ۱۹ Commit واقعی ثبت شده است؛ مرحله‌های ۰۱–۱۷ شواهد پیاده‌سازی سورس دارند ولی تأیید عملیاتی نشده‌اند؛ مرحله ۱۸ پاک‌سازی Legacy هنوز ناقص است.

گزارش ممیزی یک‌به‌یک و تطبیق Project Evolution: `project evolution/V164-18-STAGE-SOURCE-AUDIT-FA.md`. تسک‌های ۰۷۲–۰۷۶ باز، ۰۷۷ موکول‌شده به تصمیم اختیاری استایل. داده‌های تاریخی آزمایشی الزاماً مهاجرت داده نمی‌شوند (DEC-007)، اما هیچ Reset انجام نشده و Native/Source history حفظ شده است. بدون Build/Test/Static Checker/Runtime.

---

# NSP Portfolio Builder — Browser V145, Native V138 (Architecture audit)

The browser-first HTML source is V145; native Tauri package remains 138.0.0 with SQLite schema 13. **SQLite has not been removed**. Browser Page-First, categorized templates, Custom Components and page workflows are source candidates; some legacy Master/Section paths, import/export and storage behavior still require remediation. The V145 review and refreshed task crosswalk are in `project evolution/V145-ARCHITECTURE-FOLLOWUP-AUDIT-FA.md`. Build/Test/Static Checker/Runtime have not been executed by the assistant; owner acceptance is outstanding.

---

# NSP Portfolio Builder — V138: توسعه مرورگرمحور و ایمنی ذخیره کاتالوگ

توسعه موتور طراحی فعلاً با فایل مستقل HTML و IndexedDB انجام می‌شود؛ کد و Schema 13 SQLite تغییر نکرد. فاز محدود TASK-076: حذف آخرین گروه مسدود است، تغییر نام تکراری گروه رد می‌شود، اعمال قالب از کتابخانه مقصد را صریحاً تأیید می‌کند، و خطاهای شروع ثبت باعث بازگردانی تغییرات همان عملیات می‌شوند. خطای تأیید ناهمگام به‌عنوان ذخیره قطعی نمایش داده نمی‌شود. مستندات در `project evolution/BROWSER-FIRST-DEV-V138-FA.md`. بدون Build/Test/Static Checker/Runtime، پذیرش مالک در انتظار.

---

# NSP Portfolio Builder — Version 137 (page-first migration phase 1; source-only)

V137 introduces independent blank-page creation, a **system-wide page-template library with categories used only for finding templates**, and **project-local linked Custom Components inside the shared designer Toolbox**. The existing template records remain in SQLite `shared_templates`; category metadata lives in `shared_template_context`. Component definitions are stored in each project's canonical JSON payload. SQLite schema stays at revision 13, and image originals/backups are not reset by this commit.

A page created through the new flow has `masterTemplateId='none'` and `sectionId='CUSTOM'` as **internal compatibility sentinels**, not user-facing design concepts. Applying a template instantiates its elements onto a page; it does not maintain a live link back to the page template. Existing non-template elements on the page are retained. **Custom Components are different:** their instances store `componentId`, and the renderer resolves the current definition for every instance; per-instance geometry remains editable. Selecting ordinary local elements creates a named component, and Detach expands an instance into local objects. Private image ownership is project-scoped; publishing templates with private asset IDs is blocked.

**Not yet complete:** the legacy Master/Section data, normalization requirements, relational projections, some older screen handlers and backward-compatibility paths still exist internally. Removing them safely, validating nested image refs, designing scoped style defaults, and owner runtime acceptance remain tracked in Project Evolution. This release is **not** a claim of full legacy-model removal, successful execution or data reset. No Build, Test, static checker or Runtime was run by the assistant (DEC-006).

## Owner runtime acceptance for V137
Check a new project and multiple portfolios; create a blank page without selecting Master/Section; save/reopen; add and reapply categorized templates (including images, groups and blocks); verify independent page objects are retained; create a custom component containing text, image and dynamic page number; place multiple instances, edit its definition, verify linked changes across pages, Detach one instance, and inspect print/PDF consistency. Verify project switches and shared template metadata after SQLite reopening. Only reset test data through the program's approved recovery/reset flow if necessary; this commit does not delete user data automatically.

---

# NSP Portfolio Builder — Version 136 (TASK-044: truthful startup recovery and redacted diagnostics, source-only)

Native SQLite startup-load failures now **lock editing/persistence** and visibly state that the pre-loaded UI state can be default or stale localStorage, not recovered SQLite. The old generic "JSON of current state" backup button is replaced with a clearly named **UNVERIFIED_UI_MEMORY_NOT_DATABASE_RECOVERY** export; it is never labeled as a reliable SQLite backup. On-screen instructions explain how to **close the app** and preserve the entire actual Tauri app_local_data_dir/storage folder, including `portfolio.sqlite3`, `portfolio.sqlite3-wal`, `portfolio.sqlite3-shm` (if present), and all `assets/`. No automatic file copying or database repair occurs. If Tauri fails before the frontend loads, this manual closed-app preservation procedure is still required.

An opt-in **NSP_REDACTED_DIAGNOSTICS_NOT_BACKUP** JSON export is available in startup recovery and settings. It collects a bounded, in-memory incident history for storage writes, retries and startup errors with safe error categories, operation, generic scope, backend, revision and timestamp. It excludes payloads, project names/IDs, private file paths, secrets and image bytes. Browser IndexedDB startup errors keep their existing fail-closed and independent read-only localStorage RAW export flow. A diagnostic report is **not** an importable recovery file or a DB backup.

**Owner review:** on an offline copy, simulate native SQLite load failure after Tauri setup, inspect read-only overlay, confirm Save/Page/Project are blocked, distinguish unverified UI memory from canonical originals, compare the whole copied closed-app SQLite/WAL/SHM/assets folder, inspect diagnostics for sensitive fields, exercise browser storage failure and retry/conflict logs. An earlier Tauri setup/migration failure may prevent any frontend overlay, requiring manual file preservation. No assistant Build/Test/static checker/runtime or owner acceptance; TASK-044 remains in progress. SQLite schema stays 13 with no migration.

---

# NSP Portfolio Builder — Version 135 (TASK-043: canonical named checkpoints, source-only)

Named SQLite recovery checkpoints now select the **committed relational workspace + public catalog** within an immediate transaction, enforce the caller's expected workspace Revision, verify immutable assets, and atomically store snapshot, source Revision and FK-backed asset references. Migration 013 adds nullable `workspace_revision` to named backups: old snapshots remain intact with *unknown* provenance, not invented Revision 0. Automatic backups, files and pruning policy remain unchanged.

Browser IndexedDB now atomically reads committed workspace payload and revision and inserts each named/Before Restore backup in a combined projects/backups transaction, rejecting stale tabs. Unsaved editor drafts are explicitly exported as separate **non-Recovery Draft JSON**, not silently included in named checkpoints; they block restore until saved or dealt with. Legacy named backup read/restore remains supported.

**Owner review:** upgrade SQLite 12→13 and old backups, named backup revision and integrity, two simultaneous native windows racing save/backup, missing assets, SQLite and IndexedDB Backup Before Restore, browser two tabs and archived backups, unsaved drafts and JSON export. No Build/Test/static checker/runtime or owner acceptance by assistant; TASK-043 remains open.

---

# NSP Portfolio Builder — Version 134 (TASK-071: virtual page thumbnails, source-only)

Portfolio Pages no longer resolves and renders every thumbnail on each global view rebuild. Each page first gets a lightweight, stable 145×190 preview shell and its existing page actions. An IntersectionObserver rooted in the scrollable page list hydrates only visible/nearby pages, and releases offscreen rendered image DOM; older hosts use a scroll/resize visibility fallback. Each visible preview reuses a single resolved page document. Editor-only page changes invalidate the affected thumbnail, while ordinary view reconstruction picks up changed master templates, central styles, image libraries, page order and numbering. The list attempts to preserve scroll position and keyboard focus after render. The read-only `V13.thumbnails.stats()` exposes current row/hydration counts for owner inspection.

**Owner review:** use 10, 100 and 500-page portfolios with image tiles; measure CPU/RAM and scrolling, preview appearance, hidden/nearby hydration, selected page/focus, dragging and keyboard reorder, page edits, shared template/style edits, project switches and reopened documents. Confirm Print/PDF and original image ownership are unchanged. No assistant Build/Test/static checker/runtime/benchmark; TASK-071 remains in progress pending owner acceptance. SQLite schema stays 12.

---

# NSP Portfolio Builder — Version 133 (TASK-042: safe Browser recovery, source-only)

If Browser IndexedDB cannot open, upgrade, or load, the application no longer silently writes to localStorage. Instead, the startup recovery overlay locks all editing and persistence. It labels IndexedDB unavailable and presents separately labeled current/legacy localStorage only as **read-only summaries and RAW exports**. Neither source is automatically selected as canonical, rewritten or merged. RAW exports may not be directly importable. Recover IndexedDB accessibility, reload, and compare any other snapshots manually before reconciliation. Native SQLite schema 12 and originals remain untouched.

**Owner review:** blocked IndexedDB upgrade, denied access, invalid revision, corrupt JSON, raw localStorage export, retry after restoring browser storage, and preservation of both sources. No assistant Build/Test/static checker/browser/Tauri runtime or owner approval. TASK-042 remains in progress.

---

# NSP Portfolio Builder — Version 132 (TASK-041: recovery for unavailable images, source-only)

Native SQLite normal-workspace loading can show a labeled SVG placeholder when an immutable original is missing, corrupt, has missing metadata or has unsupported stored MIME. Healthy projects, portfolios and pages still open. Malformed hashes, unsafe stored paths and SQL errors remain fatal. Missing immutable hashes are reported without changing SQLite records, original bytes or backups.

The frontend opens a **read-only recovery preview**, visibly blocks all Page/Project/autosave operations, and warns that exported JSON contains placeholders and **is not a complete original backup**. Restore the original storage/assets files and reopen before resuming saves. Named/automatic backup inspection and read/restore still require full integrity and are not degraded.

Owner review: with an offline copy of SQLite storage, make one private image and one public/Tile image unavailable or corrupt; verify other project content remains accessible, placeholders render, no partial data is saved, backup inspection remains strict, and restoring originals followed by reload clears recovery. No Build/Test/static checker/migration/browser/Tauri execution or owner acceptance by assistant. TASK-041 remains open; SQLite schema stays 12.

---

# NSP Portfolio Builder — Version 131 (TASK-039: Browser IndexedDB revision guard, source-only)

Browser IndexedDB now upgrades from version 1 to version 2 **without deleting existing project or named-backup records**. Each payload is read with its revision; Save Page and Save Project compare the expected revision and atomically store the new JSON and next revision in one readwrite IndexedDB transaction. A second stale tab gets `WRITE_CONFLICT` and cannot overwrite the first tab's committed data. The recovery button exports local unsaved changes to JSON before the user confirms a reload. Version-change events block editing until reload. Legacy data without a revision starts at revision 0.

**Scope boundary:** Browser `localStorage` fallback has **no cross-tab CAS** and is explicitly identified; its fail-closed redesign is still TASK-042. SQLite CAS and schema 12 were not changed.

**Owner review:** first load of an older IndexedDB v1 workspace, simultaneous edits from two tabs, Save Page vs Save Project, stale-tab conflict, canceled/repeated export/reload, backup restore and fallback behavior. No assistant Build/Test/static checker/browser/Tauri runtime or owner acceptance; TASK-039 remains in progress.

---

# NSP Portfolio Builder — Version 130 (TASK-061: immutable image originals, source-only)

The previous gallery action that overwrote a private library image in place now **imports a separate image identity** (or reuses an exact existing private duplicate). The original image ID, source, hash, ownership, page references and backups remain untouched. The button is renamed «ورود نسخهٔ مستقل» in both gallery entry points.

In a page designer with an explicitly selected image or Tile bound to the original, the user can separately **confirm rebinding only that one selected image/Tile**. No mass relinking occurs. The change retains frame geometry, crop, masks, filters, object membership and provenance; its from/to asset IDs, target token, tile and confirmation metadata are recorded on that image/Tile as `assetRebindHistory` so the serialized page makes the mapping reviewable. The existing editor Undo/Redo applies to the binding. Gallery imports outside an editable selected page do not change any binding. Library changes request **full-project persistence**, not a page-only save, and the selective binding prompt waits for the durable import acknowledgement.

**Owner review:** compare the original image ID/hash/source before/after import, import duplicate files, use the gallery and editor, verify single selected Tile vs other Tiles/pages/projects, public/shared images, locked objects and templates, Undo/Redo, Save/Reload and backup/JSON/PDF. Unverified source candidate; **no assistant Build, Test, static checker, browser/Tauri runtime, or owner acceptance**. TASK-061 remains in progress; the completeness of persistent rebinding history and cross-workspace restore requires owner review. SQLite schema is unchanged at 12.

---

# NSP Portfolio Builder — Version 129 (TASK-046: privacy-scoped portfolio export, source-only)

V129 routes the legacy v28/v29 **single-portfolio JSON export** through the same scoped V111 serializer used by project/portfolio cards. The envelope includes one whitelisted portfolio with its pages and only referenced project-private and global-public image originals; no other workspaces, portfolios, image catalogs, global templates or backup records are serialized. Referenced images with the same ID in both local and global catalogs resolve locally without exposing an extra global original.

A manifest embedded in the versioned `NSP-Portfolio-Backup` file provides page, private-image and public-image counts. Its privacy/content summary is shown for confirmation before download. The distinct **full backup of all projects** remains available under an explicit disclosure warning; no existing project-backup feature was removed. SQLite schema remains **12**, with no migration or stored data modification.

**Owner review:** in a multi-project, multi-portfolio fixture, export through both old and new portfolio actions; inspect top-level JSON keys and confirm no unrelated project/title/asset bytes. Check exports from active and inactive projects, public/private images, missing referenced images, cancellation, import of the scoped envelope, and the separate full-backup path. No assistant Build, Test, static checker, browser/Tauri run or owner acceptance; TASK-046 remains in progress.

---

# NSP Portfolio Builder — Version 128 (TASK-060: media bootstrap initialization repair, source-only)

V128 removes the duplicated **orphan top-level** image placement statements that followed the completed `M.place(id, forceNew)` method. That unreachable block referenced its former method parameters `id`, `a`, and `forceNew` outside their scope, causing script evaluation to abort before the Tile, picker, Crop/Mask, and image gallery APIs could be registered.

The single retained `M.place` still enforces the explicit public-image requirement in global templates, protects locked/non-editable selections, and preserves the image frame, effects, Crop and mask during element/Tile binding replacement. No image files, private/public owners, SQLite schema (12), migrations, or backup data changed.

**Owner verification:** launch in Browser and Windows/Tauri and check there is no startup ReferenceError, `V13.media.grid`, `markup`, `openPicker`, Crop/Mask and Tile operations are accessible, global/public vs project/private pickers enforce access, replacement preserves frame and Undo/Redo, and save/reopen/PDF retain images. **No assistant Build, Test, static checker or runtime review** under DEC-006. TASK-060 remains open for owner acceptance.

---

# NSP Portfolio Builder — Version 127 (TASK-038: fail-safe queued saves, source-only)

V127 tracks each queued Save Page, Save Project, and public-image rename by durable-write scope. A failed page remains an unresolved error even after another page or project write succeeds; no global **Saved** indication or successful flush is permitted until that failed scope receives an acknowledged recovery write. Native `WRITE_CONFLICT` continues to block writes without automatic stale replay.

The **Retry** action re-serializes the latest in-memory version of each failed page (or current project) under the existing SQLite CAS revision, never blindly replays an outdated payload, and refuses recovery when the owner project/page context is unavailable. Failed public-image renames require an explicit new rename action; unrelated page/project saves cannot conceal them. Confirmed restore resets the in-memory failure ledger. No SQLite migration or changes to original images, ownership, backup policies, or Browser IndexedDB format.

Owner runtime review: enqueue failing page A followed by successful page B and verify ERROR, blocked Save/Leave/Backup and truthful retry status; retry page A with a newer edit and confirm both pages after reload; verify a failed global project save is not cleared by a page save; simulate `WRITE_CONFLICT` in two Tauri windows and check no stale overwrite; retry a rejected public-image rename manually. **No assistant Build/Test/static checker/runtime/acceptance** (DEC-006); this is a source candidate.

---

# NSP Portfolio Builder — Version 126 (TASK-040: CAS-safe public-image rename, source-only)

An independent source review of N-06/N-07 found that `rename_public_image` could update the canonical SQLite public-image catalog without checking or advancing the shared `workspace_write_revision`. Concurrent windows could silently overwrite the same public image's label even though Page/Project saves used CAS.

V126 fixes only TASK-040: the native metadata rename takes `expectedRevision`, executes `require_workspace_revision`, canonical name update and `advance_workspace_revision` in one transaction, and returns the committed revision. The frontend routes this operation through the existing sequential storage queue and propagates the revision before later Page/Project writes. A stale rename returns `WRITE_CONFLICT` and does not overwrite a newer label; the UI displays failure and retains the older local name until the user reloads.

No changes to public image ID, content hash, byte files, immutable asset storage, private project ownership, named/automatic backups, SQLite schema 12, N-07 default no-pruning policy, or Browser/IndexedDB persistence. This is a source-only correction; **DEC-006: no assistant Build, Test, static checker, Windows/Tauri runtime, real restore or owner acceptance**.

Owner verification: two native windows attempting conflicting public image rename; rename during queued Save Page/Project; subsequent saves and reopening; retained image content hashes and public/private permissions; existing N-07 named and automatic backup/read/restore behavior. Any failure must leave the canonical name unchanged.

---

# NSP Portfolio Builder — Version 125 (TASK-023: guarded global sidebar; source-only)

Main-sidebar navigation now awaits the active design page's scoped Save Page acknowledgement. On a database failure or concurrent page switch, the editor remains open. For a modified Master or Section draft, the existing Save / Discard / Cancel dialog is invoked before navigating away. Repeated sidebar requests while awaiting a save or dialog are ignored.

**Partial task:** Autosave checkbox, manual page dirty/three-way exit and native window-close handling remain open. All N-07 V124 backup retention, image integrity and SQLite migration 012 changes are preserved; schema remains **12**. No Build, Test, static checker, migration, Windows/Tauri or browser runtime and no owner acceptance were performed (DEC-006).

**Owner review:** click global Dashboard/Templates/Library/Projects while page writes are pending or failing; verify failure blocks exit. Check dirty Master and Section template Save, Discard and Cancel via the sidebar; rapid repeated clicks; Ctrl+S; existing editor Back; and save/reopen on both backends.

---

# NSP Portfolio Builder — Version 124 (N-07 backup retention and asset integrity, source-only)

V124 adds SQLite Migration 012 (additive retention policy). Automatic backup deletion is OFF by default until the owner successfully verifies restoration from a named backup and a future explicit policy approval is recorded. Existing automatic and named snapshots and immutable physical assets are preserved. Backup listing is cursor-paginated so old snapshots stay reachable; named backup creation checks referenced asset bytes before commit; read-only inspection reports file integrity and FK index coverage. There is no physical asset garbage collector or delete call. Until pruning is approved, SQLite backups can grow beyond 30 records; monitor disk use and retain an offline full `storage/` copy (DB/WAL/SHM plus `assets/`).

**Source only:** No Build, Test, static checker, SQLite migration or actual Restore has been executed by the assistant (DEC-006). Owner must verify V124 on a copy of the Windows database, including backup pagination, old reference mismatches, missing/corrupt image files, named/automatic recovery, WAL recovery, multiple windows, and PRAGMA foreign_key_check. A successful read-only integrity check is not owner acceptance of a restored workspace.

# NSP Portfolio Builder — Version 123 (N-06 scope hardening, source-only)

Following the concurrent V122 implementation of N-06, V123 closes two source-level scope leaks. Generic editor `save()` now dispatches to the page-scoped transactional queue when the active design editor is a page, rather than writing the entire workspace snapshot. The explicit `V.saveProject()` bypasses this dispatch for full-workspace commits; structural page duplication/deletion uses this explicit project operation and waits for its backend acknowledgement. The page editor shows a separate Save Project action.

The SQLite `save_page` command refreshes **only its own N-05 derived scene projection**, while keeping the existing per-page style/template/image/legacy projection writes and the workspace revision CAS guard. It also rejects page JSON missing core normalized fields before replacing the canonical page. All N-01..N-05 data relationships, automatic/named backup behavior and the V122 revision-11 migration remain unchanged. **Native SQLite Schema stays at 11.**

**Status:** SOURCE ONLY. DEC-006 prohibits assistant Build/Test/static-check execution; none was performed. Owner should verify page edits do not touch another page or a shared template, project-level changes are committed only through the project path, competing windows reject stale writes, and SQLite foreign-key integrity, backups, reopening, browser fallback and Tauri editor behaviors. Browser IndexedDB still physically stores one JSON document (unlike the native SQLite scoped transaction).

---

# NSP Portfolio Builder — Version 122 (N-06, source-only)

N-06 implements DEC-009 on the native Tauri/SQLite path: separate atomic `save_page` and `save_project` transactions, and an atomic `load_project_state` returning the relational workspace with its revision. Migration 011 (schema 11) introduces singleton `workspace_write_revision` and a per-page `revision` column. Each page/project write uses optimistic compare-and-swap; stale writers return `WRITE_CONFLICT` rather than overwriting newer data.

Native Save Page and Ctrl+S persist only the selected page and its scoped template/style/image/scene references. A separate Save Project button commits the full workspace. Assets not yet registered with a project require Save Project first. Automatic backup snapshots at full-project save and named-backup fallback now prefer the relational workspace rather than potentially stale legacy `projects` JSON. Page-only writes do not create automatic backups; existing backups remain intact.

The JS write queue advances the backend revision only after a successful transaction. Conflicts block further saves until the user exports the unsaved JSON and reloads. Browser IndexedDB and localStorage still store a whole compatible JSON document; isolated SQL page transactions are native-only. New/deleted/reordered pages are structural Save Project operations.

**Verification:** SOURCE ONLY. DEC-006 prohibits assistant-run Build/Test/static checker/runtime. Owner must verify two-window conflicting writes, Save Page not changing another page, global Save Project, media ownership, style/template/scene FKs, page editing/undo/redo, save/reopen and backup/restore.

---

# NSP Portfolio Builder — Version 121 (TASK-023, source-only)

This release continues TASK-023 without changing SQLite schema 10, canonical page JSON, image ownership, or the N-05 derived scene graph. The shared editor now routes Ctrl+S / Command+S and its generic Save action through the existing durable page-save acknowledgement; Master and Section template manual saves use their existing draft-confirmation path. The legacy page-selection dropdown and the Page Content exit action also await backend acknowledgement before switching views, retaining the current page if persistence fails. The existing explicit Save Page button remains available.

**Limitations:** The current global storage bridge still writes project snapshots; Save Page and Save Project are **not** independently atomic (DEC-009 / planned N-06). An Autosave on/off checkbox and full page Save / Discard / Cancel experience are still outstanding. No assertion that a failed save was recovered, no owner acceptance and no native/browser runtime validation are made.

**Owner review:** Make a page edit, press Ctrl+S in the canvas and with focus in a property input; try Command+S where supported. Check the generic Save button, legacy page-select dropdown, Page Content navigation, delayed/failed storage writes, rapid repeated saves, master/section drafts, Undo/Redo, and save/reopen. Confirm an unsuccessful write prevents navigation and leaves the unsaved data visible. **No Build, Test, static-check script or runtime was executed by the assistant.**

---

# NSP Portfolio Builder — Version 120 (N-05, source-only)

N-05 adds SQLite schema 10 with a relational **derived** scene graph: design_scenes, design_scene_layers, design_scene_groups, design_scene_elements, design_scene_template_links, and an append-only historical projection issue ledger. Scene keys are deterministic, owner-scoped JSON tuples; elements/layers/groups have stable composite identities. Project pages and global templates are real FK parents. Layer membership, group membership, optional Region Block linkage, style IDs, and direct image-file hashes are FK-constrained in the graph.

**No competing source of truth:** workspace_pages.payload and shared_templates.payload remain the only editable design records. The scene graph carries identities, order and references ONLY (no editable scene JSON copy). Loading/rendering/exports still read canonical page/template JSON. The native scene_store module regenerates a changed owner's projection in the same SQL transaction after existing image ownership reconciliation; unchanged scenes are skipped using the canonical JSON digest plus directly referenced asset content hashes. Deleted page/template scenes cascade through FKs. Invalid historical element links are recorded in design_scene_projection_issues during migration backfill; the source JSON and assets are retained.

Existing N-04 central-style lifecycle is adjusted: obsolete shared style IDs are finalized **after** scene graph reconciliation so newly added design_element style FK constraints cannot block legitimate cleanup. The old JSON-pointer style index remains to capture inherited object override bindings. Image tiles and hidden cells remain represented by canonical JSON and the existing N-02/N-03 image-use indexes; direct element asset hashes are an additional derived lookup, not a replacement.

**Status:** SOURCE ONLY. DEC-006 forbids assistant-run Build/Test/runtime. Static checker, SQLite migration, Windows/Tauri and browser/PDF operations have NOT been executed. Owner review: close application and back up storage/ including SQLite/WAL and assets, then run V120 on a copy; check PRAGMA user_version=10, PRAGMA foreign_key_check, scene owner counts, group/layer/Region Block links, inherited templates and overrides, private/public images, undo/redo, page copy, save/reopen, JSON import/export and backup recovery.

---

# NSP Portfolio Builder — Version 119 (N-04 database architecture, source-only)

Central `shared_styles` is updated by conditional UPSERT instead of delete-all/insert-all. Stable style IDs and unchanged rows remain untouched. A staged rename inside the save transaction prevents temporary NOCASE name collisions. SQLite migration `009.sql` introduces FK-backed style references for JSON text objects in project pages and system-wide templates. The owner page/template keys and style ID are guarded by real foreign keys; the object's JSON pointer path and optional `element_id` identify the binding until N-05 creates relational element rows.

The migration backfills valid existing styles and logs missing/invalid historical references in `style_reference_issues` without discarding old project data. New saves reject unresolved style IDs and deleted styles are removed only after dependency reconciliation; FK violations roll back the whole transaction. Existing image assets, backups and SQLite migrations 001–008 are preserved. The native schema is **9**.

**Validation:** SOURCE ONLY. Under DEC-006 no static checker, Rust Build, automated Test, SQLite migration execution, browser/Tauri Runtime or PDF verification was performed. The owner should verify simultaneous style renames, deletion safety, inherited styles/overrides, template/page style propagation, file reopen and backup recovery.

---

# NSP Portfolio Builder — Version 118 (N-03 database architecture, source-only)

N-03 reconciles immutable-image ownership and typed/legacy image usage indexes using set differences and FK-ordered updates. Unchanged rows are preserved. Only newly inserted automatic backups have their asset references indexed; deleting old automatic backups cascades typed FK rows and prunes the legacy compatibility index. Named backups are no longer rescanned on every save. SQLite schema is unchanged at **8** (no new migration); no reset or physical asset deletion. V117 TASK-023 page-save source changes are retained.

**Verification:** SOURCE ONLY. Under DEC-006 no tests, builds, static checker execution, runtime, migration execution or PDF comparison have been performed. Owner must verify image replacement under stable ID, private/public page/template references, copy/share operations, Tile/stash, backup creation/pruning/restoration and `PRAGMA foreign_key_check`.

---

# NSP Portfolio Builder — Version 117 (TASK-023, source-only)

Partial continuation of TASK-023: Page Save/Return, page-editor Back to Projects/table, new/edit-page entry and project thumbnail switching now wait for database persistence acknowledgement before navigating. If a write fails or the edited page changes during the wait, the page remains open. Page save status reflects pending/failed/acknowledged storage instead of assuming autosave success. No autosave-off checkbox or page-level Save/Discard/Cancel yet, and Save Page/Save Project are not isolated. V116 N-02 SQLite schema 008 and prior data remain unchanged. No Build, Test, static-check script, browser/Tauri runtime or PDF review was executed; owner acceptance remains pending.

---

## NSP Portfolio Builder — Version 114 (TASK-030, source-only)

Updated `scripts/static-check.cjs` to derive the release version from Tauri, require the matching Cargo package version, HTML title/header/meta and every inline JavaScript `appVersion` marker, and check that all SQLite migrations are consecutive and registered in Rust with matching `PRAGMA user_version` declarations. Existing source-parse, IPC, backup and immutable-media consistency checks are retained. A stale V112 main-header label and two V112 JS version overrides were aligned to V114, alongside the Tauri/Cargo release markers.

`STATIC_VALIDATION.json` is intentionally marked **not_executed** with a V114 plan rather than incorrectly claiming that the stale V74 report or the new checker passed. An owner may explicitly invoke `node scripts/static-check.cjs` in a checkout to produce a dated static-only result. That command does not build Tauri or run the application, and it cannot substitute for runtime/PDF acceptance.

**Review required by owner:** inspect version consistency; explicitly run the static checker if desired; separately perform browser/Tauri functionality and SQLite migration reviews. No Build, Test, browser/Tauri execution, PDF verification or owner acceptance was performed by the assistant.

---

# NSP Portfolio Builder — Version 113 (TASK-029, source-only)

The shared image Properties inspector now provides non-destructive grayscale, sepia, blur (0–12 px) and sharpen (0–100%) alongside brightness/contrast/saturation, with independent **Reset Filters** preserving source image, Crop, mask, position, zoom and frame. Per-image and per-Tile settings persist in existing imageEdit JSON, without changing immutable library bytes, project ownership or SQLite schema (6). Canvas/preview/print use the shared image pipeline, with CSS filters and a per-image local SVG convolution kernel for sharpening.

Print preflight reports a non-blocking warning for image/visible Tile assets whose estimated effective DPI drops below 200 after crop/zoom at the selected A4/A3 page geometry. This estimate uses known original pixel dimensions, not printer data; missing assets and geometry overflow remain errors. Missing pixel dimensions do not generate ungrounded quality warnings.

**Review required by owner:** grayscale/sepia/blur/sharpen in browser/Tauri, Crop/Zoom/mask and per-Tile independence, Reset Filters vs Reset All, Undo/Redo, save/reopen, A4/A3 DPI warnings and PDF export/office print parity. No Build, Test, browser/Tauri execution, PDF verification or owner acceptance performed. TASK-029 remains in progress.

---

# NSP Portfolio Builder — Version 109 (TASK-023 partial, source-only)

V109 adds a three-option **Save / Discard / Cancel** confirmation when leaving a dirty Master Template for the master list/another master, or switching from a dirty Section Template to another section. Save uses the V108 durable SQLite/IndexedDB acknowledgement before leaving. Failure or new edits retain the draft and stay in the editor; Discard explicitly drops the draft; Cancel leaves it untouched. The existing two-button dialog API remains backward-compatible.

**Still pending:** A visible autosave checkbox, true page-scoped Save Page / Save Project separation, page dirty snapshots, unsaved page navigation/window-exit handling, and confirmation for other navigation paths. This change does not disable automatic page saves. No Build/Test or runtime/PDF/owner verification. Owner should review each choice for both template types, force a database-save failure to confirm the editor remains open, and check existing two-button dialogs.

---

# NSP Portfolio Builder — Version 108 (TASK-023 partial, source-only)

V108 delays clearing Master Template and Section Template drafts until SQLite/IndexedDB persistence is acknowledged (V13.flushStorage). Previously save() merely queued the asynchronous write and Save-and-Return could leave prematurely. A failed write restores the previous in-memory template, retains the editable unsaved draft and displays an error. Changes made while a save is pending stay in the unsaved draft; duplicate in-flight template-save requests are ignored. The editor now gives storage errors priority over the pending draft label.

**Still pending:** Autosave on/off checkbox, independent Save Page / Save Project, manual dirty-page snapshots and Save / Discard / Cancel on navigation and exit. The global queue is not yet atomic across unrelated edits; this is a partial TASK-023 source candidate. No Build/Test, browser/Tauri, runtime, PDF or owner verification. Owner should review master/section save success/failure/retry, Save-and-Return and editing while a write is pending.

---

# NSP Portfolio Builder — Version 107 (TASK-023 partial, source-only)

V107 begins TASK-023 by making persistence feedback in the shared page/template editor truthful: **saving**, **durably saved**, **error** and **recovery required** now reflect the SQLite/IndexedDB/localStorage write pipeline, instead of labeling a queued write as saved. A retry button invokes the existing global database retry mechanism; it does not pretend to be a separate Save Page command. A failed write remains visible until a subsequent successful write is acknowledged.

**Still outstanding:** the autosave on/off checkbox; independent Save Page / Save Project; manual-mode dirty page snapshots; and Save / Discard / Cancel navigation and close flows. These require an atomic state/persistence boundary under DEC-009. TASK-023 remains in progress. No Build/Test/browser/Tauri/runtime/PDF evaluation was performed. Owner should review editor statuses under save latency, simulated storage failure, retry, page switch, and reopen.

---

# NSP Portfolio Builder — Version 106 (TASK-021, source-only)

V106 improves image replacement through the existing contextual project/public library picker. Replacing a selected image or Tile updates only its immutable asset reference, descriptive filename and legacy inline-source fallbacks, leaving object identity, x/y/w/h, Crop/mask metadata, rounded corners, border, shadow, opacity and other effects unchanged. If the new image aspect ratio differs from the selected frame or Tile by more than 1%, the default Fit view switches to non-distorting **Fill (cover)**; explicitly selected Cover, Stretch or Original modes remain unchanged. The user can change the fit afterwards, including independently per Tile. The image-status label now recognizes SQLite/library asset IDs and the currently selected Tile. Existing editor snapshots provide a single Undo/Redo operation per replacement. No original library bytes or SQLite schema are modified (schema 6).

**Validation:** SOURCE ONLY. No Build/Test, browser/Tauri execution, print/PDF parity check or owner acceptance. TASK-021 remains in_progress. Review regular-image and Tile replacement from private/public libraries, frame and effects preservation with different aspect ratios, Fit adjustments, history, save/reopen, inherited/locked restrictions and PDF preview.

---

# NSP Portfolio Builder — Version 105 (TASK-020, source-only)

V105 exposes the previously hidden Image Crop/Zoom/Position controls directly in the shared Properties panel for image objects, including a per-Tile selector. It adds rectangle/circle/ellipse and editable custom polygon masks (up to 24 vertices), an interactive polygon editor (add, drag, undo vertex, clear), bounded coordinate validation for imported imageEdit metadata, and separate crop-only vs full image-edit reset. Source assets are not rewritten: edits are stored per image/tile and rendered by the existing shared canvas/preview/print renderer. SQLite schema remains revision 6. V104 transactional storage changes are preserved.

**Validation:** SOURCE ONLY. No Build/Test, browser/Tauri execution, PDF parity check or owner acceptance. TASK-020 remains in_progress. Review rectangle/circle/polygon masks, polygon editing in portrait/landscape and non-square frames, Crop drag/resize, Zoom/Position, Tile-specific editing, Undo/Redo, project save/reopen, output PDF and preservation of original library bytes.

---

# NSP Portfolio Builder — Version 103 (TASK-019, source-only)

V103 introduces per-object opacity (0–100% user input, persisted as existing 0–1 fraction), shadow X/Y offset (±100 px), blur (0–100 px), shadow strength (0–100%), border width (0–30px) and color, and rounded corners (0–200 px) for image and rectangle objects. Circles remain circular. Image, Rectangle and Circle use common Properties controls; the editor, page previews and print/PDF use a shared effect renderer. Edits use existing Undo/Redo snapshots and storage; inherited properties remain read-only. No SQLite migration is needed.

**Validation:** SOURCE ONLY; no Build/Test, browser/Tauri runtime, PDF comparison or owner acceptance. TASK-019 stays in progress. Review zero/100% opacity, negative shadow offsets, image cropping under rounded corners, border defaults, changes near page edges, repeated edits/Undo, save/reopen, inherited objects and PDF parity.

---

# NSP Portfolio Builder — Version 98 (TASK-018, source-only)

V98 adds the Transform panel to shared Properties: numeric X/Y/W/H, rotation (-360° to +360°), horizontal/vertical mirroring, nine pivot choices and an aspect-ratio lock. The source renderer shares CSS transforms in editor, preview and print/PDF. Bounds checks consider transformed corners and Region Block containment; ordinary pointer resize honors aspect lock while Ctrl/Command independently resizes around the center. Locked and inherited geometry stays read-only.

**Known limit:** canvas resize handles for rotated/flipped objects are deliberately hidden because those handles require local-axis pointer geometry. Use numeric width/height. TASK-018 remains **in_progress**. **Validation: SOURCE ONLY.** No Build/Test, browser/Tauri runtime review, PDF check or owner acceptance. Review 90° rotations, origin pivots, mirrored text/images, numeric and pointer aspect lock, Ctrl-center, Region Block and Group constraints, Undo/Redo, save/reopen and print output.

---

# NSP Portfolio Builder — Version 97 (TASK-017, source-only)

V97 implements Smart Duplicate in the shared page, section-template and master-template designer. The **Smart Duplicate** toolbar menu keeps signed X/Y offsets (mm) per editing context; the existing Duplicate action and **Ctrl+D** duplicate selected local objects, then select the copies so that repeated Ctrl+D reuses the same displacement vector. Group members and Region Block descendants are duplicated together with fresh IDs and remapped membership; separately duplicated child objects remain inside their original Region Block. Image and Block labels are assigned new sequential names. Inherited/locked selections and offsets that cross page or Block boundaries are refused before mutation. Each duplicate is one Undo/Redo history operation.

**Validation status:** SOURCE ONLY. No Build, Test, browser/Tauri runtime, PDF check or owner acceptance has been executed. TASK-017 remains in progress. Owner review should cover: repeated Ctrl+D (including negative/zero mm offsets), single image/text/shape, linked Group, Region Block with children, individually selected Block child, locked Group member, inherited master object, edges/overflow, undo/redo, saved/reopened objects and PDF layout.

---

# NSP Portfolio Builder — Version 94 (TASK-015, source-only)

V94 refines Group/Ungroup as a membership relation distinct from Region Blocks. Local ordinary elements in the same local layer and outside Region Blocks may join a Group even if some are individually locked. Ungroup removes membership only and preserves each child lock. The Layers group folder exposes chain, selection and direct Ungroup controls. Canvas drag expands all group peers before transformations and refuses to move/resize a linked selection when any member is locked. Inherited master objects cannot be re-owned by grouping, and Region Block parent links are unchanged.

**Validation:** source-only review; no Build, Test, Windows/Tauri/browser runtime or PDF confirmation. TASK-015 remains in progress. Owner review: group locked and unlocked local text/image; attempt group movement while locked; Ungroup and confirm locks unchanged; undo/redo; repeat group movement after unlocking; reject mixed-layer, Region Block and inherited selections; save/reopen and compare PDF geometry.

---

# NSP Portfolio Builder — Version 93 (TASK-014, source-only)

V93 adds a single system-wide Style Library of named text styles (font, size, color and weight). Editable text objects can link to a style from Properties; the shared renderer resolves linked styles for canvas/preview/printing and inherited objects without changing geometry or local inheritance rules. Style creation, editing, and referenced-style deletion protection are accessible under Templates. Central styles follow the V78 global catalog across project switches and are excluded from project-local snapshots; old projects start with an empty catalog. This is additive to the existing schema-2 JSON and requires no SQLite reset.

**Validation:** no Build/Test, Windows/Tauri/browser runtime or PDF review performed. TASK-014 remains in progress pending owner review: cross-project propagation, save/reopen, import/export, inherited text, print parity and deletion safeguards.

---

# NSP Portfolio Builder — Version 92 (TASK-013 canvas view controls, source candidate)

V92 adds contextual editor Zoom (35–250%), Pan (hand-drag), Fit Page and portfolio Print/PDF controls in the top design toolbar, and places the existing page-only Show/Hide Guides action beside them. Canvas view state is session-only and per editor context, so zooming or panning does not change object geometry, page data, Project Evolution history or printed output. Existing object drag/resize calculations use the canvas bounding rectangle and should account for view zoom; this must be checked at runtime.

**Scope/remaining TASK-013:** This is a coherent partial source implementation, not completion of the whole task. Separate Save Page (Ctrl+S) and Save Project semantics, clipboard Cut/Copy/Paste and reliable dirty-page feedback are not yet implemented. The current persistence API saves an entire workspace and asynchronously queues SQLite writes, so a button claiming page-only durable save would be misleading until DEC-009 and TASK-023 are addressed explicitly. Print opens the existing portfolio print/preflight workflow rather than printing the editor canvas.

**Validation:** source review only; no Build, Test, browser/Tauri runtime, PDF comparison or owner acceptance. TASK-013 remains in_progress. Runtime review should check zoomed drag/resize and guide positioning, scrollbar/pan behavior, Fit Page across portrait/landscape, switching pages/templates and print/PDF scale independence.

---

# NSP Portfolio Builder — Version 91 (TASK-012 History source candidate)

V91 adds an editor History tab to the existing Visual Studio-style dock alongside Properties and Layers. Per-page/template history remains in memory only, retaining up to 100 atomic scene snapshots (including group/block and layer mutations), with descriptive operation labels, clickable timeline navigation and Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z outside text inputs. History survives changing pages during the current editing session, but is discarded on application restart/project reset. Zoom and pan are excluded.

The session history itself is never persisted in SQLite or the portable export. Jumping across multiple steps restores the scene and attempts a single page save; a failed save rolls back the scene and the history cursor.

**Validation:** source implementation only. No build, static-test execution, browser/Tauri runtime test, PDF comparison or owner acceptance performed; TASK-012 stays in progress pending owner runtime review. Existing TASK-005 through TASK-011 acceptance remains outstanding.

---

# NSP Portfolio Builder — Version 81 (source-only runtime review correction)

V81 introduces physical-left Add buttons in Master Templates and Page Designs, a live cross-project inherited-page count per master template, and deletion of all actual objects attached to a deleted local layer (the previous implementation mistakenly checked a computed layerKey on raw objects). No build, runtime tests, or owner acceptance performed.

Other V80 review requests (library selector redesign and configurable page autosave) remain to be incorporated before complete V81 runtime review. TASK-005/006/007 remain in progress pending owner runtime acceptance.

---

# NSP Portfolio Builder — Version 80 (source candidate)

## V80 — TASK-005 editor and numbering implementation

- New image objects receive sequential editor-only labels `Image 1`, `Image 2`, etc. Labels are metadata for Layers/Properties only; no automatic image captions print.
- A **Page Number** object can be added to templates or pages. It displays the actual 1-based position in the current portfolio, updating on reorder/delete. **Show on First Page** defaults to off and does not renumber later pages. Legacy footer numbers follow the same rule unless superseded by an explicit Page Number object.
- **Text Once** and **Image Once** are available only within the individual page editor, persisted in that page's visualObjects with an explicit once marker, and removed automatically when that page is deleted.
- No SQLite migration is required for this additive frontend metadata; native schema stays revision 5. Tauri/Cargo product version is 80.0.0.

**Validation:** source changes have not been built, functionally tested, run in Tauri or reviewed in PDF. User video/runtime acceptance is pending. TASK-005 stays in progress until the user verifies behavior.

---

# NSP Portfolio Builder — Version 79 (source candidate)

## V79 — TASK-007: private/public image ownership

- Projects can independently own the same immutable asset without duplicating physical bytes. Explicit sharing grants another project a durable logical image record; a source project cannot remove the recipient's copy.
- Users can explicitly publish an image into a permanent public catalog, browse it from the library/editor, and optionally add it to a private project library. Merely viewing or using a public image does not grant private ownership.
- New SQLite migration `005.sql` introduces image ownership, irreversible public catalog, image usage edges and backup asset-reference indexes. The original image bytes remain in Tauri's writable `storage/assets/` folder, content-addressed by SHA-256. The public program-install directory is **not** used as a writable image root.
- New and edited global templates may only bind public image resources. Physical asset garbage collection remains **disabled**, including after project deletion, to avoid breaking shared owners or historical backups.
- Image edits, thumbnails, tiles and their hidden/stashed cells remain tied to the original immutable asset.

**Validation status:** SOURCE ONLY. GitHub commit does not mean build, migration, browser/Tauri runtime review, restore test, or owner acceptance. Per Project Evolution's PES-14 startup policy, the owner will run build/runtime checks. TASK-007 remains `in_progress` until those results are recorded.

**Runtime-review scenarios when owner starts:** (1) publish from project A, view in Global Library and project B; (2) explicitly grant B ownership; (3) remove unused A-side record and verify B/public copies still work; (4) add public image to B, save/reopen; (5) confirm global templates use public images; (6) test backups and tiles with hidden cells; (7) inspect SQLite ownership, catalog and reference rows.

**Known limit:** The `image_project_owners`, `image_public_catalog` and image-usage tables are a new source implementation; no native build or functional test has been executed. V78 global-template and relational-workspace changes also await owner review. Garbage collection remains intentionally absent.

---

# Historical V78 source handoff

## V78: TASK-006 implementation scope

- The HTML interface uses one shared master/page-template catalog for all project workspaces. Each project still owns its portfolios, pages and private image library.
- The Tauri/SQLite layer introduces independent relational records for projects, portfolios and pages; a separate global template catalog and page-to-template dependency index are stored transactionally.
- An additive `004.sql` migration preserves the V74 legacy `workspace` snapshot and all named/automatic backups; existing saved workspaces can be read before their first V78 save. **No existing database was reset by this change.**
- Inherited objects permit per-child visibility and stacking order only; their geometry, content and style are read from the source template.
- Native package and UI versions are `78.0.0` and `V78`. The immutable image reference format remains `nsp-asset-v74:` for compatibility.

**Validation:** this is a source handoff only. No build, test, browser runtime, Windows Tauri runtime, migration execution, or owner acceptance has been performed. Run owner runtime review before trusting the new storage model.

**Outstanding:** TASK-007 (global/private image ownership and safe shared deletion) and TASK-005 (Once elements and numbering) remain open. Shared-template image resources that belong to a different project's private image library require TASK-007; until then, cross-project image binding is not guaranteed. Legacy assets/backups are deliberately retained.

---

## V74 storage background (historical)

Version 74 preserves the Version 72 HTML editor, image library, crop/tiles, and browser IndexedDB storage, while changing **native Tauri/SQLite asset persistence**. The branch also retains the separate Project Evolution commits.

## Desktop storage

The Tauri app saves the project's complete editable *metadata and references* in SQLite. The binary original images and thumbnails are stored **once** in the application-local `storage/assets/` folder, identified by SHA-256. SQLite JSON records use `nsp-asset-v74:<sha256>` instead of Base64 image bodies. This also applies to automatic and named backup records. Files referenced by any backup are retained; asset garbage collection is intentionally **not** performed.

When loading a project or restoring a backup, the native backend verifies the image file and rebuilds the previous compatible data-URL representation for the existing editor. The portable JSON export generated in the editor still embeds images and is self-contained. The standalone HTML browser build **continues to use IndexedDB** and has no access to native SQLite.

### Non-destructive SQLite migration

The first native startup upgrades schema version 2 to 3 in a transaction, converting legacy Base64 payloads in projects, image metadata, templates, pages and automatic/named backups to immutable asset references. The old database tables are retained. If the conversion fails, SQLite rolls back; any content-addressed files already created remain safe. Because the new format is not recognized by V72, **do not downgrade the desktop app with an already migrated database**.

**Before first desktop launch:** make an independent backup of the whole `storage/` folder **including** `portfolio.sqlite3`, any WAL/SHM companion files, and `assets/` (close the application before copying). Keeping only the SQLite file will not preserve the images in V74. Exporting JSON from inside the app provides an independent portable backup.

### Running

Browser: open `index.html` with Edge/Chrome. Desktop (on a Windows host with Rust, MSVC C++ and WebView2):

```powershell
cargo install tauri-cli --version '^2' --locked
cargo tauri dev --no-dev-server
```

Static check from repository root:

```powershell
node scripts/static-check.cjs
```

**Validation status:** No Rust build, Tauri runtime test, or browser functional test has been executed by this handoff. A static source check cannot establish that the application works at runtime. See `V74_STORAGE_HANDOFF.md` for change scope, risks and the user-run acceptance checklist.

