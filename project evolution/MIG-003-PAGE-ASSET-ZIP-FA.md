# MIG-003 — ذخیره مستقل صفحه، Asset، حذف و ZIP

تاریخ 2026-12-02 — مبنا 7e12b4036e45372504d1ea093a927ec9ace78dd1 (MIG-002 GitHub Actions PASS).

## پیاده‌سازی
- Server 0.3.0 / Schema 3؛ Browser V348 مستقل بدون تغییر. مسیر مستقل PUT pages با CAS سراسری و مالکیت دقیق؛ ثبت PagePayload و PageRevision مستقل بدون بازنویسی Payload Workspace. Read و backup بازسازی تراکنشی؛ ذخیره کامل بعدی overlay را تجمیع می‌کند. در صورت افزودن dependency کامپوننت، ذخیره کامل همچنان لازم است.
- فایل‌های raster src/thumbnail معتبر با SHA-256 روی سرور، metadata SQL در همان تراکنش؛ بازسازی داده URL برای حفظ منطق V348. حذف فیزیکی فایل‌ها/GC عمداً انجام نمی‌شود تا بکاپ‌ها و منابع مشترک محفوظ بمانند. تصاویر غیر canonical یا غیرپشتیبانی‌شده همچنان inline هستند. داده‌های V2 با full save بعدی compact می‌شوند؛ مهاجرت داده مرورگر انجام نمی‌شود.
- API حذف پروژه با CAS و کنترل حذف دقیق یک شناسه، پاک‌سازی تراکنشی رکوردهای فرزند؛ فایل و بکاپ باقی می‌ماند. مسیر UI سرور بدون انتخاب پوشه؛ عملیات فایل محلی صریح قبلی حفظ شده.
- سرور استخراج/ساخت ZIP با محدودیت حجم و مسیر و CRC؛ مرورگر منطق validate/hydrate/merge موجود V348 را حفظ می‌کند. فقط فایل‌های استاندارد NSP؛ حفظ SVG اصلی در نشست مشابه V348، نه ذخیره دائمی فایل SVG. پیشرفت مرحله‌ای واقعی، موفقیت فقط پس از receipt؛ دانلود یعنی آغاز دریافت نه تضمین ذخیره کاربر.

## تست و گیت
- CI مرحله MIG-002: PASS (run 46840921215).
- MIG-003: هشت بررسی mock scoped transport و Syntax ترکیب 56 اسکریپت PASS.
- **CI نهایی PASS**؛ [Run 46843300465](https://github.com/comboci/NSP-Portfolio-Builder/actions/runs/46843300465)، commit `2ccfdc7eca046c87802d72277156d10ebd6cb149`، پایان 2026-12-02 08:40:22 UTC.
- Windows: Browser source checks V348 PASS؛ Node.js 11/11، 0 fail؛ .NET 10 Release Build 0 warnings / 0 errors؛ Publish IIS و smoke HTTP بدون SQL PASS.
- Ubuntu: SQL Server 2022 ایزوله واقعی؛ اجرای Migration 001/002/003، Build 0 warnings / 0 errors؛ آزمون HTTP و بررسی مستقیم SQL برای ذخیره مستقل صفحه بدون بازنویسی payload اصلی، تعارض CAS، مالکیت، dedup تصویر و roundtrip، backup، حذف دقیق پروژه، ZIP رفت‌وبرگشت، CRC و فایل نامعتبر PASS. SQL ایزوله پس از تست متوقف شد.
- این نتیجه پذیرش Browser E2E، دیتابیس مالک، GWD و IIS واقعی را اثبات نمی‌کند؛ هیچ سناریوی اجرا نشده PASS اعلام نشده است.
- پذیرش مرورگر واقعی (همه امکانات، Undo/Redo، RTL، PDF، ZIP و تصاویر) و IIS/GWD مالک باز است. هیچ دیتابیس واقعی مالک تغییر داده نشده. محدودیت Snapshot و CAS مشترک باقی است؛ GC، مالکیت کاربران، نگهداری SVG اصلی و بهینه‌سازی کامل خواندن صفحات باز هستند. پس از نوشتن schema 3 بازگشت مستقیم به باینری MIG-002 ایمن نیست.
