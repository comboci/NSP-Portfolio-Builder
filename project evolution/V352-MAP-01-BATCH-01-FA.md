# V352-MAP-01 — نخستین نوبت تغییر سورس

تاریخ: ۲۰۲۶-۱۲-۰۹. Baseline محلی: `b164ed852503abf6bfb70b234cc14faa92d32e73`. Browser source: 352. Server: 0.4.7؛ schema: بدون تغییر.

## سه محور این نوبت

۱. **کنترل واقعی Iran Resume:** نوع `iranResume` در مسیر آبجکت‌های Designer اضافه شد، با دکمهٔ NSP و درج کلیکی یا drag. هندسه، انتخاب، دستگیره‌ها، حرکت، کپی/تکثیر، حذف و تاریخچه از موتور موجود استفاده می‌کنند. تنظیمات در `mapOptions` ذخیره و در validator مشترک نرمال می‌شوند. renderer مشترک همان SVG را در Designer و مسیر Preview/Print تولید می‌کند. این اتصال در سورس انجام شده؛ رفتار عملی save/reopen، Undo/Redo و PDF هنوز تأیید نشده است.

۲. **نقشهٔ برداری آفلاین استان‌ها:** snapshot واقعی geoBoundaries با metadata و مجوز دریافت شد؛ قطعات استان‌های هم‌نام تجمیع شدند و ۳۱ نام استان به شناسهٔ پایدار و نام فارسی متصل شدند. هندسهٔ projected داخل template اجرایی embed شده است؛ شبکه برای رندر لازم نیست. attribution در SVG باقی می‌ماند. منبع، نسخه، محدودیت‌ها و دستور آماده‌سازی در `docs/map-sources/README.md` ثبت شده‌اند. منبع مربوط به سال 2017 است و اعتبار cadastral امروز ادعا نمی‌شود. منبع شهرها هنوز تهیه نشده؛ بخش ۱.۲ هندآف از نظر شهرها کامل نیست.

۳. **Properties پایه:** گروه‌های Map، Labels، Markers و Data اضافه شدند. رنگ زمینه/سطح/مرز، ضخامت و نمایش مرز، نمایش نام استان، زبان فارسی/انگلیسی، فونت و اندازه و رنگ و offset، Fit Map، Padding و legend ساده به renderer وصل‌اند. برخورد اولیهٔ labels با تخمین کادر و اولویت ثابت مساحت مدیریت می‌شود؛ جایگزین موتور حرفه‌ای مرحلهٔ ۲ نیست.

## موارد صریحاً باقی‌مانده

- Hotel Context و اتصال واقعی، Refresh و Last Loaded، شمارش و marker هنوز پیاده‌سازی نشده‌اند. گروه‌های وابسته در Properties با وضعیت Not Connected غیرفعال‌اند. هیچ دادهٔ ساختگی نمایش داده نمی‌شود.
- City names و اندازهٔ لیبل شهر و رنگ ناحیهٔ منتخب تا تکمیل داده/انتخاب ناحیه غیرفعال‌اند. این Properties به‌عنوان قابلیت عملیاتی گزارش نمی‌شوند.
- معیارهای runtime بخش‌های ۱.۱ تا ۱.۳، دیتاست شهر، نقشهٔ جاری مورد تأیید مالک، و ادامهٔ رفتار دادهٔ ۱.۴ بازند. کل مرحلهٔ ۱ کامل یا پذیرفته‌شده نیست.
- هیچ منطق حرفه‌ای cluster/tooltip مرحلهٔ ۲ یا تغییر Hotel Context مرحلهٔ ۳ انجام نشده است.

## فایل‌های تغییرکرده

- `server/Editor/portfolio-editor.html.in`: داده و renderer inline، hookهای Designer، Properties و validation، Browser 352.
- `graphics-core/resume-map.js`: renderer و schema و Properties نقشه؛ منبع قابل ویرایش inline block.
- `scripts/prepare-iran-map.cjs`: تبدیل snapshot محلی به هندسهٔ projected و embed؛ فقط ابزار تألیف.
- `docs/map-sources/`: metadata، snapshot، هندسهٔ مشتق، متن مجوز و توضیح منبع.
- `server/EditorShell.cs`، `server/PortfolioRelease.cs`، `server/Program.cs`: هماهنگی Browser 352 در shell، release contract و health response.
- `deployment/New-NSPPortfolioManifest.ps1`، `deployment/NSPPortfolio.Common.ps1`، `deployment/Test-NSPPortfolioPackage.ps1`: هماهنگی نسخهٔ Browser؛ فایل آخر فقط ویرایش شده و اجرا نشده است. شرط‌های stale نسخهٔ 348 در Common نیز با نسخهٔ همین سورس هماهنگ شدند.

## اجرا و حفاظت

فرمان تألیف `node scripts/prepare-iran-map.cjs` برای ساخت asset و embed اجرا شد؛ این کار Build، تست یا اجرای برنامه نیست. تلاش اولیه با Python به‌علت نبود Python اجرا نشد و ابزار تألیف به Node تبدیل شد؛ ابزار Python در خروجی باقی نماند.

Tests: **NOT RUN**. Build: **NOT RUN**. Runtime review / Print / PDF / Save-reopen: **NOT RUN، با مالک**. فقط diff سورس خوانده شد؛ هیچ PASS ثبت نمی‌شود.

Database changes: None. تصاویر و داده‌های عملیاتی: بدون تغییر. Commit / Push / Deployment: انجام نشده. توقف در پایان این نوبت؛ ادامه فقط با دستور مالک.
