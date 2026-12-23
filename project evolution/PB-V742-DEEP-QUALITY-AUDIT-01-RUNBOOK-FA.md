# ران‌بوک ممیزی عمیق V742
## اصول
ممیزی معماری React/Legacy/Docking و سورس خط‌به‌خط؛ رفتار واقعی محصول از دید طراح، اپراتور، مدیر، کاربر خطاکار. حضور dictionary یا موفقیت آزمون نمونه‌ای کافی نیست. Test Harness و Product Bug جدا، هیچ assert حذف یا ضعیف نشود. نام، داده و هندسه سند و PDF تحت تغییر زبان مصون بماند. نسخه candidate صرفاً local تا اجرای واقعی همان source/version نهایی است. در صورت نبود browser/fixture/CI، BLOCKED با دلیل؛ PASS ادعایی ممنوع.

## ترتیب و بسته
بسته‌های ۵ ریزتسکی، شناسه و معیار و شاهد. اولویت داده و Critical/High، سپس معماری و مسیر مستقل؛ مانع فقط مسیر وابسته را متوقف کند. ابتدا هم‌زمانی کار/HEAD و وضعیت claim بررسی شود. کار قبلی فعال باقی بماند. هر اصلاح مستقل و قابل بازگشت commit؛ بعد از پنج commit اصلاحی CI رسمی روی main اجرا/بررسی و شکست اصلاح شود. مستقیم non-force روی main؛ قبل push remote read و تأیید مقصد. هیچ deployment عملیاتی، تغییر IIS، دیتابیس واقعی یا NSP Office Production بدون مجوز.

## سناریوهای واقعی و Invariant
- مسیر از پروژه جدید تا PDF؛ چندصفحه، همه Objectها، mock Office قراردادی؛ تغییر زبان/Docking وسط ویرایش؛ چند پروژه و چند تب، بازخوانی، قطع هنگام ذخیره، Undo/Redo طولانی، import/export قدیمی، تعامل Library/Query Builder/Designer.
- ۵۰۰ عملیات History و حداقل ۱۰۰۰ **توالی** تصادفی seedدار، هر توالی با چند عملیات واقعی و بررسی invariant بعد از هر عملیات؛ شمارش کلیک خام ممنوع. طولانی‌مدت/RAM و boundary/invalid.
- پس از عملیات: هدف و پروژه/ID، SQL integrity/foreign keys/JSON، revision، delta فقط intended fields، asset/reference integrity، state UI/selection/focus و هندسه/رندر، عدم exception و داده خارج از scope. مقایسه PDF پیکسلی در UI EN/FA و حفظ محتوا. Fail را بازتولید، اصلاح و regression.
- برای پنج پنل ماتریس از سمت فیزیکی × visibility × pinned/auto-hide × active group/flyout × منوی Side/Top × locale تولید و از قواعد واقعی مدل filter شود. ناسازگار (مثل چند flyout همزمان، active نامعتبر) با دلیل مستند. پوشش به ۲۴ گذشته محدود نشود.
- data loss/cross-project write/تغییر ناخواسته سند Release Blocker.
- mock Office مستقل؛ هیچ DB واقعی؛ سنجش input XSS فقط fixture ایزوله و بی‌ضرر. بررسی Disk قبل Build، حذف صرفاً فایل تمپ مأموریت؛ فایل اصلی کاربر یا پروژه حذف نشود.
- Chromium/Firefox/WebKit؛ 1920×1080، 1366×768، 2560×1440، 4K، tablet/mobile، Browser Zoom 50–200 واقعی و resize پیوسته. هر محیط در دسترس نبود BLOCKED.
- زمان startup/open/save، RAM soak و listener/DOM leak، خطاهای دسترسی و log redaction.

## فهرست اولیه بازبینی (نه محدوده نهایی)
server/Editor/v355-query.test.cjs؛ server/Editor/data-control-tray.test.cjs؛ server/Frontend/build/audit-language.mjs؛ server/Frontend/src/language.tsx، legacy-surface.tsx، runtime.ts، portfolio.css؛ server/Editor/parts/scripts/v16-docking-controller.js، v283-right-dock-runtime.js، v74-storage.js؛ server/PortfolioAccess.cs.

## Finding و شاهد
FINDINGS: شناسه یکتا، تسک، نسخه/SHA، فایل/خط، انتظار و مشاهده، مراحل، علت، شدت/اولویت، screenshot/log قبل، شرح اصلاح، تست جلوگیری از تکرار، نتیجه retest/regression، SHA اصلاح. هر مدرک جدید قبل/بعد، source tree یا SHA، محیط، fixture/seed، actual outcome و hash. تصاویر واقعی screenshot، لاگ و SQL/API لازم. گروه‌بندی محصول/تست/زیرساخت/محدودیت جدا. شواهد مشترک والد/مکمل یک بار به یافته پیوند بخورند؛ هر تسک معیار خودش را دارد.

## پذیرش
صفر Critical و High تأییدشده اصلاح‌نشده، صفر data loss/cross-project corruption، صفر تغییر ناخواسته سند با زبان، صفر unhandled exception در سناریوهای پذیرش؛ عدم تخریب قبلی؛ Build/CI/Regression موفق روی SHA دقیق؛ پوشش واقعی و محدودیت و شواهد کامل. Parent قبلی به دلیل تکمیل این Addendum بسته نشود. هیچ تسک unexecuted را VERIFIED نزن.
