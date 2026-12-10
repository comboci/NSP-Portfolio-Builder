# V352 handoff — پایان ممیزی، تسک‌های ۷ و ۸

تاریخ: ۲۰۲۶-۱۲-۰۹. این نوبت دو تسک باقی‌ماندهٔ بخش صفر را تکمیل می‌کند و پیش از تغییر کد مرحلهٔ Iran Resume متوقف می‌شود. هیچ تست، Build، اجرای برنامه، درخواست به API، Commit، Push یا Deploy انجام نشده است.

## ۷. مشکلات و وابستگی‌های اثبات‌شده

### دادهٔ جغرافیایی

در فهرست فایل‌های Portfolio Builder دادهٔ مرز استان‌ها با نام Iran/iran/province یا پسوند GeoJSON/TopoJSON پیدا نشد. در جست‌وجوی نام فایل‌های مرتبط در مخزن محلی NSP-Atlas نیز منبع مرز استان با provenance و مجوز احراز نشد. این یافته اثبات نمی‌کند که چنین داده‌ای در هیچ محل دیگری وجود ندارد.

پیش از پیاده‌سازی نقشهٔ واقعی باید مجموعهٔ معتبر مرز ۳۱ استان، شناسه و نگاشت فارسی/انگلیسی، نسخه و مجوز مشخص و در همین پروژه بسته‌بندی شود. هندسهٔ حدسی، تصویر ثابت یا دادهٔ online-only جایگزین این پیش‌نیاز نیست. تهیهٔ این منبع، اولین کار اجرایی مرحلهٔ ۱ است؛ نیازی به تغییر دیتابیس ندارد. شهرها منبع جداگانه و قابل انتساب لازم دارند؛ مرکز استان نباید مختصات دقیق هتل معرفی شود.

### منبع رزومهٔ واقعی در NSPOffice

مسیر خوانده‌شده، بدون تغییر فایل یا اجرای سرویس:

`G:/ChatGPT/outputs/NSPOffice/NSP Office 2/src/NSPOffice.Api/Controllers/PortfolioController.cs`

- Controller دارای `[Authorize]` و route پایهٔ `api/v1/portfolio` است.
- `GET projects` پارامتر `profileId` لازم دارد و از `ResumeProfileProjects` و پروژه‌های غیرآرشیوی، با `AsNoTracking` اطلاعات می‌خواند.
- خروجی شامل Id، ProjectCode، projectName، PropertyName، hotelStars، roomCount، portfolioYear، province، City، employerName، ownerName و systemNames است.
- `GET profiles` پروفایل‌ها را می‌خواند. وجود همین routeها در سورس، در دسترس بودن deployment یا مجوز سرویس Portfolio Builder را اثبات نمی‌کند.
- `ResumeTextProfile.cs` نشان می‌دهد ستاره، تعداد اتاق و سال اطلاعات پروفایل رزومه‌اند؛ نباید از Project master به‌صورت حدسی استخراج شوند.
- `NSPOffice.Domain/Projects/Project.cs` دارای Latitude و Longitude و شناسه‌های کشور/استان/شهر است، اما endpoint رزومهٔ بالا مختصات را برنمی‌گرداند.
- endpoint موجود همهٔ فیلدهای مدل هدف، نام‌های دوزبانه، تصاویر، توضیح و زمان آخرین تغییر را عرضه نمی‌کند. مقدار فیلد فاقد منبع باید خالی بماند.
- در محدودهٔ جست‌وجوی نام فایل و Controllerها، سرویس NSGraphQL احراز نشد. endpoint REST واقعی وجود دارد؛ عبارت «هیچ API رزومه‌ای وجود ندارد» صحیح نیست. نبود NSGraphQL در همهٔ سیستم‌ها نیز ادعا نمی‌شود.

اتصال بعدی باید با قرارداد احراز هویت و آدرس واقعی بررسی‌شده، از مرز server انجام شود؛ browser نباید credential داخلی یا connection string بگیرد. در این نوبت هیچ endpoint فراخوانی نشد و هیچ دادهٔ واقعی خوانده نشد.

### وابستگی‌های مدل و انتشار

- `cleanHotel` در template فعلی فقط hotelName، projectName، city، stars، year، تصاویر role-based و systems را نرمال می‌کند؛ صرف افزودن مختصات به پاسخ API کافی نیست و مسیر نرمال‌سازی/اعتبارسنجی/ذخیره/کپی باید هماهنگ شود.
- `nspBase` در چند validator و قرارداد revision به hotelText/hotelView/hotelGrid محدود است؛ افزودن یک نام جدید فقط در Toolbox برای save/reopen کافی نیست.
- Hotel Context هنوز یک منبع چندنمونه‌ای با ID نیست. مرحلهٔ ۱ صریحاً باید حالت بدون اتصال را پشتیبانی کند؛ نبود Context کامل مانع نمایش هندسهٔ نقشه نیست و مجوز ساخت marker ساختگی هم نیست.
- افزایش Browser به 352 علاوه بر meta و UI، anchor دقیق `EditorShell.cs`، `PortfolioRelease.cs`، `deployment/New-NSPPortfolioManifest.ps1` و قرارداد `deployment/Test-NSPPortfolioPackage.ps1` را درگیر می‌کند. قرارداد release، server version و inventory باید سازگار بمانند؛ هیچ‌کدام در این نوبت تغییر نکردند.
- FA-04 موجود است، اما محتوا و پذیرش آن هنوز بررسی نشده است. همین‌طور مقایسهٔ دقیق Properties با Room Designer باقی است. این دو مانع مرحلهٔ نقشهٔ ایران نیستند.

## ۸. مرز تغییرات و معیارهای پذیرش

این معیارها برای بررسی آیندهٔ مالک ثبت شده‌اند؛ هیچ‌یک نتیجهٔ اجرای این نوبت نیستند. تا دستور جدید، اجرای تست، Build و runtime بر عهدهٔ مالک باقی می‌ماند.

| مرحله | مرز تغییر مجاز | معیار تحویل برای پذیرش مالک |
|---|---|---|
| ۱ — Iran Resume | دادهٔ جغرافیایی محلی با منبع/مجوز، ورودی اجرایی editor، validatorها و قرارداد نسخهٔ مرتبط؛ اتصال به renderer و تاریخچهٔ موجود | ۳۱ استان با ID پایدار و نام فارسی؛ درج کلیک/drag، انتخاب/حرکت/Resize، Properties، copy/delete و Undo/Redo؛ حفظ ظاهر پس از reopen؛ هندسه در Preview/PDF؛ بدون اتصال، نقشه با وضعیت Not Connected در Designer و بدون شمارش یا marker ساختگی |
| ۲ — موتور نقشه | همان موتور مرحلهٔ ۱؛ marker/label layout و legend | collision با اولویت مشخص، cluster قابل تنظیم، tooltip فقط تعاملی، لیبل و badge خوانا در ابعاد A4/A3؛ یک خروجی برداری مشترک |
| ۳ — Hotel Context | مدل data control و snapshot، adapter سرور فقط‌خواندنی و قرارداد احراز هویت؛ بدون تغییر DB عملیاتی یا مخزن NSPOffice | انتخاب Context با ID؛ Load/Refresh و وضعیت‌های مشخص؛ refresh بدون تکرار، حفظ آخرین snapshot معتبر هنگام failure؛ ID خودکار؛ عدم ارسال رازهای سرور به مرورگر |
| ۴ — Hotel Names/View/Grid | عنوان‌های UI با حفظ IDهای قدیمی، binding و planner صفحات در مسیر موجود | Names به‌جای عنوان Text؛ Context مستقل؛ ترتیب پایدار و فیلتر؛ صفحه‌بندی بدون تکثیر و منع دو مالک روی یک صفحه؛ placeholder بدون چاپ؛ حفظ قابلیت Grid |
| ۵ — World Resume | بستهٔ معتبر مرز کشورها و adapter داده به همان موتور نقشه | نام کشور دوزبانه، marker/count از دادهٔ معتبر، عدم معرفی موقعیت حدسی به‌عنوان مختصات دقیق؛ کیفیت برداری در PDF |
| ۶ — Resize متن | pointer/geometry و شرط اجرای Text Flow؛ حفظ transaction تاریخچه | هر هشت دستگیره، Zoom و rotation و Region؛ Resize عادی بدون تقسیم خودکار و صفحهٔ ناخواسته؛ overflow غیرمزاحم؛ یک Undo برای عملیات |
| ۷ — Our Website | تعریف یک آبجکت واحد، renderer و Properties و validator مرتبط | متن و globe یک آبجکت، Calibri پیش‌فرض، WWW و icon مستقل، هندسه/opacity/rotation قابل تنظیم و چاپ نهایی؛ URL معتبر در خروجی وب در صورت پشتیبانی |
| ۸ — Import SVG | ورودی فایل و sanitizer/parser به vectorPath موجود؛ حفظ viewBox و دادهٔ برداری | path و شکل‌های پایه/گروه، حذف script و ارجاع ناامن، گزارش روشن قابلیت unsupported، reopen و چاپ بدون افت کیفیت |
| ۹ — UI | فاصله‌های اثبات‌شدهٔ Properties، Toolbox و tray؛ حفظ رفتار مشترک موجود | دو ستون فشرده، نبود property انتخاب لایه، multi-edit فقط ویژگی مشترک با حفاظت lock/inheritance؛ font preview قابل لغو و یک commit؛ حذف Convert To و افزودن Refresh مناسب؛ tray در پایین و وسط |
| ۱۰ — قالب | ابتدا مقایسهٔ نسخهٔ اصلی و FA-04؛ فقط کپی خروجی قالب موردنظر | ادغام معنایی متن با حفظ رنگ و مکان، Calibri، حفظ فیلد مستقل، تصاویر اصلی بدون تغییر، import/save/reopen توسط مالک |
| ۱۱ — پذیرش | ثبت نتایج واقعی سناریوهای یکپارچهٔ هندآف | PASS/FAIL/NOT RUN همراه شاهد؛ عدم ثبت PASS برای موارد اجرا‌نشده |
| ۱۲ — نسخه و تحویل | فقط metadata مرتبط و گزارش Evolution؛ Git با مالک | نسخه‌های UI و قرارداد سازگار؛ بدون Commit/Push/Deploy توسط عامل طبق دستور فعلی |

### ترتیب وابستگی‌ها

۱. نخست دادهٔ معتبر نقشهٔ ایران و بسته‌بندی آفلاین آن؛ سپس کنترل و Properties و حالت disconnected در مسیر مشترک.

۲. مرحلهٔ ۲ پس از پذیرش مرحلهٔ ۱. موتور مشترک از همان ابتدا مرز جغرافیا و ظاهر و داده را جدا نگه دارد تا World Resume مصرف‌کنندهٔ همان موتور شود.

۳. اتصال واقعی marker/count پس از آماده‌شدن Hotel Context معتبر؛ در نبود اتصال، نمایش هندسه و ویرایش ظاهر همچنان ممکن باشد. شروع نقشه به ساخت اتصال جعلی وابسته نشود.

۴. Names/View/Grid پس از قرارداد Context؛ تغییر نام UI با حفظ شناسهٔ ذخیره‌شده انجام شود. Text Flow متن عمومی جایگزین planner رکوردهای هتل نیست.

### قواعد حفاظت

هیچ migration/reset، تغییر DB، دست‌کاری تصاویر اصلی، بازنویسی سورس مخازن همسایه یا نصب/انتشار انجام نمی‌شود. برای تغییرات graphics-core، همگام‌بودن ماژول و inline block حفظ می‌شود. هیچ renderer یا persistence موازی ساخته نمی‌شود.

## تحویل

تسک‌های ۷ و ۸ تکمیل شدند؛ بخش صفر ممیزی پایان یافت. مرحلهٔ ۱ هنوز پیاده‌سازی نشده است. فقط همین گزارش به workspace افزوده شد؛ نسخه همچنان Browser 351 / Server 0.4.7 است. Tests / Build / Runtime: **NOT RUN**. توقف در پایان ممیزی، پس از دو تسک طبق بازهٔ دو یا سه تسک در دستور اولیهٔ مالک. ادامهٔ بعدی: تهیهٔ منبع هندسی معتبر و آغاز Iran Resume.
