# V354 — UI Review 02 / Release Identity
تاریخ: 2026-12-10
مخزن: comboci/NSP-Portfolio-Builder
Baseline: 22fb46a81fde65239e6141e24f53ad022d08ca3b
نسخه مرورگر: 354؛ Server: 0.4.10؛ Schema: 3 (بدون تغییر)

## یافته‌های قطعی
1. V353 گزینه «کامپوننت‌های من» را در v220 به Operations اضافه می‌کرد، اما v222-navigation-print بعد از آن menuGroups را به طور کامل بازنویسی می‌کرد. پس گزینه در منوی نهایی وجود نداشت. اصلاح: همان شناسه مسیر v353components در اعلان نهایی Operations درج شد؛ منوهای دیگر، Component Editor و handlerهای موجود حفظ شدند.
2. V353 در PortfolioRelease مقدار 353 را می‌پذیرفت، اما API Health و PowerShell manifest/package/health همچنان 352 بودند. این اختلاف باعث ناسازگاری بسته انتشار و هویت اجرای سرور می‌شد. اصلاح: ثابت BrowserVersion در C# برای صفحه، manifest validation و health؛ هم‌ترازی workflow، manifest و کنترل PowerShell با V354/0.4.10؛ کنترل صریح جفت نسخه و استفاده از نسخه مرورگر manifest در پذیرش و rollback. بسته‌های قبلی سازگار V352/0.4.3 تا پیش از 0.4.9 در مسیر rollback معتبر باقی ماندند. جفت ناسازگار V353/0.4.9 پذیرفته نمی‌شود.
3. تست رگرسیون HTTP shell برای اعلان نهایی منو، نبود panel قبلی، نسخه، Component Editor و CSS افزوده شد؛ تست Health نیز browserVersion را می‌سنجد.

## محدودیت اجرایی
فایل بزرگ authored V352 همانند V353 دست‌نخورده باقی مانده و overlay محدود و anchor-validated به UiV354 منتقل شده است. این کار یک اصلاح مستقیم سورس است، نه پذیرش Runtime. صحت یکتایی 12 anchor در سورس پایه بررسی شد. Build، Publish، GitHub Actions، تست زنده مرورگر و دیتابیس اجرا نشده‌اند. نسخه، صحت رابط، درج/ویرایش کامپوننت، بازگشایی پروژه، تولید بسته و بازیابی نسخه قبلی باید با محیط تست مالک تأیید شوند. هیچ دیتابیس عملیاتی یا مخزن NSPOffice تغییر نکرد.

## معیار پذیرش مالک
- نسخه 354 در header، title، health و بسته انتشار؛ Server 0.4.10؛ Schema 3.
- «کامپوننت‌های من» یک بار در Operations سمت راست؛ غایب در Toolbox.
- ظاهر ابزارهای NSP مطابق General و Component Editor قابل استفاده.
- درج و ویرایش و وابستگی و جلوگیری از حذف کامپوننت دارای مرجع؛ ذخیره/بازگشایی پروژه آزمایشی.
- پذیرش بسته و صحت هویت health؛ rollback به بسته معتبر قبلی فقط در محیط تست.
