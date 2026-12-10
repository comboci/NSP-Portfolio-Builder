# V352 handoff — نوبت اول ممیزی

تاریخ: ۲۰۲۶-۱۲-۰۹

## محدوده و دستور مالک

این نوبت فقط سه تسک اول بخش صفر هندآف را پوشش می‌دهد. دستور مستقیم مالک بر دستورهای عمومی متن تحویل مقدم است: کار روی سورس محلی، توقف پس از سه تسک، بدون تست، Build، runtime review، Commit، Push یا Deploy. هیچ قابلیت V352 در این نوبت پیاده‌سازی نشده است.

## ۱. وضعیت محلی و SHA

- شاخهٔ محلی: `main`.
- HEAD محلی: `b164ed852503abf6bfb70b234cc14faa92d32e73`.
- خروجی `git status --short` پیش از نوشتن این گزارش خالی بود.
- Fetch/Pull اجرا نشده؛ انطباق با آخرین main روی سرور ادعا نمی‌شود. مبنا، آخرین سورس موجود روی هارد طبق دستور مالک است.
- برای خواندن وضعیت، safe.directory فقط در همان فرمان Git تنظیم شد؛ تنظیم سراسری Git تغییر نکرد.

## ۲. نسخه و قرارداد انتشار در سورس

- Browser: `351`؛ سرور: `0.4.7`؛ schema داده: `3`.
- نسخهٔ سرور در `server/NSP.Portfolio.Server.csproj` و `deployment.manifest.json` برابر `0.4.7` است.
- `server/PortfolioRelease.cs` قرارداد release با شمارهٔ `2`، Browser `351`، schema `3` و protocol برابر `http` را اعتبارسنجی می‌کند؛ commit باید ۴۰ نویسهٔ hex و releaseId برابر نسخهٔ سرور به‌علاوهٔ ۱۲ نویسهٔ اول commit باشد.
- manifest استقرار SQLite را مشخص می‌کند. نسخهٔ واقعاً نصب‌شده روی IIS در این نوبت بررسی نشده است؛ اعداد بالا مربوط به سورس هستند.
- ورودی واقعی editor در csproj فایل `server/Editor/portfolio-editor.html.in` است که به `EditorSource/index.html` منتقل می‌شود. `EditorShell.cs` آن را همراه منابع embedded آماده می‌کند. فایل `native-ui/index.html` ورودی این مسیر نیست.
- هنگام افزایش نسخهٔ Browser باید anchor دقیق نسخه در `EditorShell.cs` و کنترل قرارداد در `PortfolioRelease.cs` نیز هماهنگ شوند؛ تغییر تنها عنوان UI کافی نیست. در این نوبت نسخه تغییر نکرد.

## ۳. Evolution و تصمیم‌های معماری

منابع مطالعه: `START-HERE-V15.1.md`، ساختار و مدخل‌های مرتبط `Project-Evolution-V15.1.json`، سند `MIG-006-DATABASE-ABSTRACTION-FA.md` و گزارش‌های `PB-PERF-07-BUILD-PUBLISH-FA.md` و `GWD-PERF-08-INTEGRATED-FA.md`.

- معماری جاری server-only است؛ SQLite مسیر هدف پیش‌فرض و SQL Server provider اختیاری باقی می‌ماند. تغییر provider نباید با fallback خاموش یا تغییر بی‌برنامهٔ داده انجام شود.
- مرز persistence مشترک، CAS، ذخیرهٔ scoped صفحه، سلامت asset، backup و restore صریح باید حفظ شوند.
- گزارش‌های PERF-07/08 وضعیت `SOURCE_FIXED_PENDING_OWNER_RUNTIME` دارند؛ پذیرش runtime مالک همچنان باز است. شواهد تست تاریخی این اسناد نتیجهٔ اجرای این نوبت محسوب نمی‌شوند.
- انتشار معمول سرور به npm وابسته نیست. تنظیم SDK 10 و منابع embedded/linked موجود باید در توسعهٔ بعدی حفظ شوند.
- سابقهٔ V228 اجرای Text Flow پس از تغییر ابعاد/قالب‌بندی را توصیف می‌کند؛ این سابقه برای بررسی آیندهٔ مشکل Resize مرتبط است، ولی علت خطای فعلی هنوز اثبات نشده است.

## وضعیت تحویل

تغییر فایل: فقط همین گزارش. تغییر دیتابیس، تصاویر، سورس اجرایی و تنظیم انتشار: ندارد.

Tests / Build / Runtime: **NOT RUN** طبق دستور مالک. Commit / Push / Deployment: انجام نشده.

توقف پس از تسک سوم ممیزی. نوبت بعد، پس از دستور ادامهٔ مالک، از تسک ۴ بخش صفر (شناسایی موتورهای مشترک) آغاز می‌شود؛ Iran Resume هنوز آغاز نشده است.
