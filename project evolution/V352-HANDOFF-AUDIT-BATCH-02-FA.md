# V352 handoff — نوبت دوم ممیزی (تسک‌های ۴ تا ۶)

تاریخ: ۲۰۲۶-۱۲-۰۹. مبنا: سورس محلی؛ گزارش نوبت اول در `V352-HANDOFF-AUDIT-BATCH-01-FA.md` است. این سند حاصل مطالعهٔ سورس است؛ هیچ ادعای پذیرش runtime یا PASS ندارد.

## ۴. موتورهای مشترک و نقاط اتصال

شمارهٔ خطوط زیر مربوط به `server/Editor/portfolio-editor.html.in` در زمان ممیزی است.

| بخش | نقطهٔ اتصال موجود | کاربرد در توسعهٔ بعدی |
|---|---|---|
| Renderer | `V.renderObjects`، خط 4603؛ `V.renderDocument`، پس از آن | هندسه، transform، انتخاب، دستگیره‌ها و نمایش آبجکت‌ها؛ مسیر مشترک را توسعه دهید |
| گرافیک | `V.graphicsCore` و inline scriptهای هم‌نام با ماژول‌های `graphics-core/` | affine، scene، selection geometry، smart guides، rich text و سیاست چاپ؛ طبق README، تغییر ماژول باید در inline block متناظر هم منعکس شود |
| Designer | `pointerDown` 9346، `pointerMove` 9410، `pointerEnd` 9495 | انتخاب، حرکت و Resize؛ هشت handle در renderer وجود دارد |
| تاریخچه | `objectSnapshot` 6235، `commit` 6939، `undo` 8750 | تغییر آبجکت و Undo/Redo؛ کنترل جدید نباید تاریخچهٔ موازی بسازد |
| Properties | `propertyPanel` 7345، `multiPropertyPanel` 6179، `applyCommonProperty` 8313 | ویژگی تکی و مشترک؛ `V.nsp.propPanel` برای آبجکت‌های تخصصی |
| Toolbox | `group` 18257، `patch` حوالی 18336، `N.toolDefinitions` | دو گروه General/NSP؛ درج کلیکی و drag با تعریف کنترل |
| کنترل‌های داده | `nspDataControls`، `addControl` 18290، `change`، `nspSelectDataTarget` 9786 | کنترل‌های غیرچاپی و inspector؛ `nspHotels` در حال حاضر مجموعهٔ جداگانه است |
| کنترل‌های هتل | `createInstance` 18775، `validateInstances` 18777، `renderScene` و `renderContent`، `nspInsert` 9843، `nspPatch` 9844 | تعریف و نسخهٔ کامپوننت، slotها، اتصال به رکورد و درج روی صفحه |
| Preview و Print/PDF | `printAll` 4708، `createPrintSnapshot` 11316، `printCurrent` 15489 | خروجی از renderer و snapshot موجود؛ PDF در مسیر چاپ مرورگر است |
| ذخیره و Import/Export | `v329PersistChange` 2497، `workspace-client.js`، bridgeها و routeهای workspace/assets/transport در `server/Program.cs` | حفظ مرز server-only، revision و اعتبارسنجی import؛ ثبت نوع جدید فقط در Toolbox کافی نیست |

`graphics-core/README.md` هنوز از standalone index نام می‌برد؛ ورودی اجرایی سرور همان template شناسایی‌شده در نوبت اول است. این تفاوت مستندات، مجوز تغییر فایل‌های قدیمی به‌جای ورودی واقعی نیست.

## ۵. مقایسهٔ درخواست‌های هندآف با وضعیت موجود

«موجود» در جدول یعنی مسیر پیاده‌سازی در سورس دیده شده است، نه تأیید عملکرد عملی.

| مرحله / درخواست | شواهد موجود | فاصله تا درخواست هندآف |
|---|---|---|
| ۱ — Iran Resume | موتور vectorPath، transform و کامپوننت تخصصی موجود است | کنترل Iran Resume، دادهٔ معتبر ۳۱ استان، نام‌ها و Properties نقشه در مسیر بررسی‌شده پیدا نشد؛ باید افزوده شوند |
| ۲ — موتور نقشه | renderer و primitiveهای مشترک قابل استفاده‌اند | موتور اختصاصی geographic projection، marker collision/cluster و legend در مسیر بررسی‌شده شناسایی نشد |
| ۳ — Hotel Context | اطلاعات محلی در `nspHotels`، نوار غیرچاپی و inspector موجود است | hotels فعلاً انتخاب section موجود است، نه ساخت چند Context مستقل با ID؛ اتصال، snapshot sync و وضعیت Load/Refresh موجود احراز نشد. Database در Properties صریحاً «آینده» و غیرفعال است |
| ۳ — NSGraphQL | routeهای workspace، assets، backup و ZIP در Program.cs وجود دارند | endpoint هتل/GraphQL در Program.cs دیده نشد؛ قرارداد سرویس خارجی یا مخزن NSPOffice در این نوبت احراز نشده و API واقعی فرض نمی‌شود |
| ۳ — شناسهٔ خودکار | خود کنترل داده با `uid()` ساخته می‌شود | `addEntry` برای ورودی Logo/System شناسهٔ معتبر ورودی می‌خواهد؛ فرم رکورد هتل نیز Hotel/Project ID دستی می‌خواهد؛ این بخش با تولید ID کنترل متفاوت است |
| ۴ — Hotel Names | Hotel Text با field selection، font/color/lineHeight، RTL و متن دستی یا hotelIds موجود است | تغییر نام کاربری هنوز انجام نشده؛ Context ID، pagination بر اساس رکورد و مدیریت تعارض مالک صفحه نیازمند توسعه‌اند |
| ۴ — Hotel View/Grid | built-inهای View/Grid، layout کارت، عکس، سیستم‌ها و تنظیم ستون/gap/sort وجود دارند | اتصال فعلی به `hotelIds` است؛ Hotel View به یک ID محدود است؛ تکرار صفحات از Context و جلوگیری از تولید تکراری احراز نشده |
| ۴ — آبجکت خالی | Hotel Text در Designer placeholder نمونه دارد و از چاپ حذف می‌شود | فقط در حالت unselected و با متن نمونه؛ معادل وضعیت صریح No Data/Not Connected برای هر دو Names/View نیست |
| ۵ — World Resume | زیرساخت renderer برداری مشترک موجود است | کنترل جهان و مجموعهٔ مرز معتبر و labels شناسایی نشد؛ طراحی باید با موتور ایران مشترک بماند |
| ۶ — Resize متن | هشت دستگیره و مسیر pointer موجود است | در پایان Resize، خطوط 9530–9531 برای متن `V.textFlow.schedule` فراخوانی می‌کنند؛ تغییر مشترک ابعاد/فونت نیز حوالی 8352 آن را صدا می‌زند. این نقطهٔ اتصال برای جداسازی flow باید بررسی شود؛ علت نهایی runtime تأیید نشده |
| ۷ — Our Website | متن، vector و transform موجود است | کنترل واحد با این نام و Properties خواسته‌شده شناسایی نشد |
| ۸ — Import SVG | `NSPIllustrator.vectorMarkup` و قرارداد vectorPath و positioned text موجودند | دکمهٔ Import SVG در Properties و مسیر parser/sanitizer فایل SVG در ورودی اجرایی شناسایی نشد؛ پشتیبانی vectorPath به‌تنهایی به‌معنی import امن SVG نیست |
| ۹ — Properties | CSS دو ستون عنوان/مقدار، fieldset/details، Properties گروهی با Mixed Value و commit مشترک موجود است | تطبیق دقیق با Room Designer انجام نشده؛ برابری همهٔ جزئیات خواسته‌شده نیازمند بررسی بعدی است |
| ۹ — فونت | `NspFontPicker` و `beginFontPreview`؛ ArrowUp/Down و پیش‌نمایش موقت DOM موجود است | بازنویسی کل picker لازم نیست؛ رفتار نهایی لغو، commit و Undo در runtime تأیید نشده |
| ۹ — Toolbox/Data Controls | General و NSP مستقل با حفظ open state، ردیف ابزار با آیکون، tray غیرچاپی و انتخاب در Properties موجود است | منوی `openTrayMenu` هنوز «تبدیل به…» دارد؛ حذف این منو و افزودن Refresh در زمان پیاده‌سازی لازم است؛ hotels هم مسیر انتخاب متفاوتی از collection دارد |
| ۱۰ — قالب‌ها | `deliverables/NSP-Portfolio-FA-04-Calibri-Merged.zip` و FA-03 و Editable Master روی هارد موجودند | محتوای فایل‌ها، ادغام معنایی، رنگ‌ها و تطبیق با اصل هنوز ممیزی نشده؛ از نام فایل نمی‌توان تکمیل را نتیجه گرفت |
| ۱۱ — پذیرش نهایی | زیرساخت Preview/Print/ذخیره/ZIP موجود است | تمام سناریوهای جدید NOT RUN؛ runtime با مالک است |
| ۱۲ — نسخه و Git | قرارداد نسخه و انتشار در گزارش نوبت اول مشخص است | در این نوبت نسخه عوض نشد؛ طبق دستور مالک Commit/Push/Build اجرا نمی‌شود |

## ۶. مواردی که نباید دوباره از صفر ساخته شوند

۱. هندسه، انتخاب، هشت دستگیره، transform، copy/delete و تاریخچهٔ Designer؛ کنترل‌های جدید باید در همان مسیر و validatorها ادغام شوند.

۲. renderer مشترک و snapshot چاپ؛ برای نقشه renderer جداگانهٔ مخصوص PDF ساخته نشود.

۳. Hotel View و Hotel Grid و slot/layout آن‌ها؛ اتصال Context به مدل موجود افزوده شود و `hotelIds` پروژه‌های قبلی بدون migration تخریبی حفظ شود.

۴. Properties مشترک و نمایش «مقادیر متفاوت»، انتخاب و پیش‌نمایش فونت، CSS فشردهٔ دو ستونی و disclosure مستقل Toolbox؛ فقط فاصله‌های اثبات‌شده اصلاح شوند.

۵. نوار کنترل‌های داده و inspector موجود؛ فقط مدل Context و عملیات لازم به آن متصل شوند. Convert To هنوز موجود است و نباید حذف آن انجام‌شده گزارش شود.

۶. زیرساخت vectorPath و Illustrator؛ برای Import SVG یک مرز ورودی اعتبارسنجی‌شده به آن افزوده شود، نه renderer برداری جدید.

۷. FA-04 موجود؛ پیش از هر اصلاح قالب، با اصل مقایسه شود تا ادغام‌ها و تغییر فونت دوباره اعمال نشوند.

## تحویل و توقف

تسک‌های ۴، ۵ و ۶ ممیزی انجام شدند. فقط این گزارش اضافه شد؛ سورس اجرایی، دیتابیس، تصاویر و نسخه تغییر نکردند. تست، Build، اجرای برنامه، Commit، Push و Deploy انجام نشدند.

نوبت بعد با دستور ادامهٔ مالک: تسک‌های ۷ و ۸ بخش صفر (ثبت وابستگی‌های اثبات‌شده و مرزهای تغییر/معیارهای پذیرش؛ بدون اجرای تست)، سپس آغاز مرحلهٔ ۱ در حد ظرفیت سه تسک بعدی. دادهٔ جغرافیایی معتبر و قرارداد سرویس خارجی هنوز تأیید نشده‌اند.
