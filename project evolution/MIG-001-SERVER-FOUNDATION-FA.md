# MIG-001 — آغاز معماری سروری Portfolio Builder

تاریخ: 2026-12-02
مخزن: `comboci/NSP-Portfolio-Builder`
شاخه: `main`
مبنای رابط: Browser V348؛ در این مرحله **تغییر نکرده است**.
زیرساخت جدید: `server/`، ASP.NET Core net10.0 و SQL Server.

## تصمیم مالک
- پروژه‌های موجود در IndexedDB اهمیتی ندارند و انتقال داده (Data Migration) انجام نمی‌شود.
- هدف اجرایی: استقرار با GWD روی IIS و IP داخلی، در پورت مستقل پیشنهادی 5088.
- پورت 80 و سایت NSPOffice تغییر نمی‌کنند.
- بررسی فنی دیتابیس، رندر، خروجی PDF و مدیریت تصاویر لازم است.
- مسیر پروژه Page-First و امکانات جاری باید حفظ شود.

## انجام‌شده در MIG-001
- ایجاد اسکلت مستقل `server/NSP.Portfolio.Server.csproj`.
- ایجاد SQL Schema افزایشی برای Snapshot، Project، Portfolio، Page، Asset، ProjectAsset و Backup.
- API اولیه سلامت، Workspace/CAS، Project Index، Backup و Asset.
- ذخیره فایل‌های آپلودی با نام هش SHA-256 در پوشه بیرون سایت IIS.
- احراز هویت Windows/IIS به‌عنوان مسیر استقرار LAN، جلوگیری از درخواست نوشتن Cross-Origin و لزوم HTTPS برای دسترسی غیرمحلی.
- CI روی Windows برای Build، Publish IIS و smoke test HTTP بدون SQL.

## تأیید اجرایی
- کامپایل و Publish Windows در GitHub Actions: **PASS (CI build)**.
- SQL Server واقعی و صحت Migration روی دیتابیس: **NOT RUN**.
- IIS/GWD روی دستگاه مالک: **NOT RUN**.
- اتصال UI ویرایشگر Browser V348 به API: **NOT IMPLEMENTED**.
- تست دقیق عملکرد رندر، RTL، Undo/Redo، PDF و تصویر: **NOT RUN**.
- داده مرورگر یا فایل‌های روی سیستم مالک: **UNCHANGED**.

## مسیر تکمیل
1. MIG-002: اتصال رابط موجود به Workspace API و انتقال عملیات ذخیره از IndexedDB به SQL.
2. MIG-003: Save Page مستقل و مدیریت تراکنشی حذف/ZIP/تصاویر با گزارش پیشرفت واقعی.
3. MIG-004: تست عملکرد رندر و بهینه‌سازی هدفمند بدون جایگزینی عجولانه موتور؛ بررسی تطابق PDF و چاپ.
4. MIG-005: پذیرش یکپارچه Windows/IIS/GWD با پورت مستقل، HTTPS، ورود کاربران، بکاپ/بازگشت نسخه.

مستندات فنی و محدودیت‌ها: `server/README.md`.
