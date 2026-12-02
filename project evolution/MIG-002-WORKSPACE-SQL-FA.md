# MIG-002 — اتصال Editor V348 به SQL Server

تاریخ: 2026-12-02
شاخه هدف: main؛ مبنای کد 07a056d6873ecfcb4d8bff17424d6b19cf6187e0.

## پیاده‌سازی
- Browser V348 مستقل بدون تغییر باقی می‌ماند. نسخه Server 0.2.0 همان HTML و کتابخانه‌ها را از Publish اختصاصی تحویل می‌دهد؛ اتصال فقط در closure ذخیره‌سازی v74 و قبل از startup نصب می‌شود. در صورت تغییر anchor، سرور به‌جای fallback به IndexedDB متوقف می‌شود.
- GET/PUT Workspace با CAS، حفظ صف موجود و merge صفحه با Snapshot قبلی؛ هیچ داده پروژه یا backup از IndexedDB قدیمی خوانده یا مهاجرت نمی‌شود.
- SQL canonical snapshot، فهرست تراکنشی Page-First، backup نام‌دار، خواندن payload بکاپ با ID و raw-only، رسید اتمیک disk-operation، قفل تعارض و نتیجه نامطمئن write. در پاسخ نامطمئن rollback خودکار مجاز نیست.
- SQL migration 002 پس از 001 در دیتابیس مستقل الزامی است. /api/health schema=2. احراز هویت و HTTPS به shell و فایل‌های همراه نیز اعمال می‌شود.
- IndexedDB تنظیمات File System Access و Journal فایل اختیاری همچنان محلی است؛ داده اصلی و بکاپ SQL است. عملیات ZIP/فایل از منطق قبلی استفاده می‌کند و هنوز به سرور منتقل نشده است.
- تصویرهای inline/base64 فعلاً در Snapshot حفظ می‌شوند؛ استخراج asset و ذخیره مستقل صفحه مرحله MIG-003 است. سقف Snapshot همان 16M UTF-16، سقف فهرست بکاپ 100 رکورد؛ این راهکار موقت برای یک Workspace مشترک LAN است، نه استقلال کاربران/پروژه‌ها.

## اعتبارسنجی
- تست mock transport در محیط JS همین اجرا: PASS؛ بررسی یکتایی anchorهای HTML: PASS. تست‌های Node و source-check در CI اضافه شده‌اند.
- Build / Publish .NET و smoke HTTP: وضعیت نهایی فقط از GitHub Actions؛ محیط فعلی SDK .NET ندارد.
- SQL Server واقعی، IIS/GWD، مرورگر واقعی و مجموعه پذیرش V348: NOT RUN؛ پذیرش MIG-002 باز است. هیچ دیتابیس یا داده مالک تغییر داده نشده.

## بعدی
پس از موفقیت Build و آزمون runtime اتصال، MIG-003: page-level persistence، مدیریت asset و ZIP/delete روی سرور، تراکنش و گزارش پیشرفت. در صورت fail CI ابتدا رفع همان خطا.
