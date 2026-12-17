import {useLayoutEffect,useSyncExternalStore} from 'react';
import {Button,Dropdown} from 'antd';
const words:Record<string,string>={
 "مدیریت حذف فایل پروژه آماده نیست.": "Project file removal is not ready.",
 "ابتدا وضعیت ذخیره و ویرایشگر را مشخص کنید.": "Resolve save and editor state first.",
 "پروژه جایگزین پیدا نشد.": "Replacement project not found.",
 "آماده‌سازی حذف پروژه انجام نشد: ": "Cannot prepare project deletion: ",
 "حجم JSON بیش از سقف خواندن برنامه (۸۰ MiB) است. ابتدا از مسیر پروژه خروجی ZIP بگیرید؛ برای پیش‌نویس حجم تصاویر را کاهش دهید.": "JSON exceeds the 80 MiB limit. Export ZIP from Projects first. Reduce image sizes for a draft.",
 "حجم فایل پشتیبان بیش از ۸۰ مگابایت است.": "Backup exceeds 80 MB.",
 "ساختار فایل پشتیبان معتبر نیست.": "Invalid backup structure.",
 "فایل به نرم‌افزار دیگری تعلق دارد.": "This file belongs to another application.",
 "نسخهٔ ساختار فایل پشتیبانی نمی‌شود.": "Unsupported file format version.",
 "ساختار Tile تصاویر پورتفولیو باید متن باشد.": "Portfolio image tile data must be text.",
 "ساختار Tile تصاویر پورتفولیو معتبر نیست.": "Invalid portfolio image tile data.",
 "فهرست منابع مبدأ معتبر نیست: ": "Invalid source asset list: ",
 "شناسهٔ تصویر خصوصی و عمومی در بستهٔ مبدأ تکراری است.": "Duplicate private and public image ID in source package.",
 "تصویر وابسته در بستهٔ مبدأ موجود نیست: ": "Linked image missing from source package: ",
 "تصویر عمومی قالب در بستهٔ مبدأ موجود نیست: ": "Public template image missing from source package: ",
 "استایل وابسته در بستهٔ مبدأ موجود نیست: ": "Linked style missing from source package: ",
 "تصویر عمومی وابسته در کتابخانه موجود نیست.": "Linked public image missing from library.",
 "فهرست منابع مشترک در فایل معتبر نیست.": "Invalid shared asset list.",
 "اصل تصویر عمومی موردنیاز در فایل وجود ندارد.": "Required original public image missing from file.",
 "ساختار والد/فرزند گروه‌های قالب در فایل ورودی ناقص یا چرخه‌ای است.": "Template group hierarchy is incomplete or circular.",
 "گروه قالب در بستهٔ مبدأ موجود نیست؛ اتصال حدسی به گروه مقصد مجاز نیست.": "Template group missing from source. Automatic matching is unsafe.",
 "شناسهٔ قالب تاریخی در مبدأ موجود نیست ولی با قالب مقصد مشترک است؛ اتصال حدسی انجام نشد.": "Historical template ID missing from source and already used in destination. No automatic link created.",
 "خروجی کامل ZIP پروژه هنوز آماده نیست.": "Full project ZIP export is not ready.",
 "نوع تعریف داخلی کامپوننت هتل سازگار نیست.": "Incompatible hotel component definition type.",
 "تعریف یکتای کامپوننت پورتفولیو پیدا نشد.": "Unique portfolio component definition not found.",
 "نوع تعریف کامپوننت در فایل پورتفولیو سازگار نیست.": "Incompatible component definition type in portfolio file.",
 "هویت نسخهٔ سنجاق‌شده در انتقال پورتفولیو معتبر نیست.": "Invalid pinned version identity in portfolio transfer.",
 "پورتفولیوی انتخاب‌شده معتبر نیست.": "Invalid portfolio selection.",
 "خروجی متوقف شد؛ ": "Export stopped: ",
 "پروژهٔ موردنظر پیدا نشد.": "Project not found.",
 "افزودن صفحه ذخیره نشد؛ وضعیت قبلی بازگردانده شد.": "The page was not saved. Previous state restored.",
 "تغییر محتوای صفحه ذخیره نشد؛ مقدار قبلی بازگردانده شد.": "The page content was not saved. Previous value restored.",
 "نام آلبوم باید بین ۱ تا ۸۰ نویسه باشد.": "Album names must contain 1–80 characters.",
 "آلبومی با همین نام موجود است.": "An album with that name already exists.",
 "نام آلبوم جدید ": "New album name ",
 "برای تغییر نام ابتدا آلبوم را انتخاب کنید.": "Select an album before renaming it.",
 "نام جدید آلبوم:": "New album name:",
 "ابتدا آلبوم موردنظر را انتخاب کنید.": "Select an album first.",
 "ابتدا زیرپوشه‌ها را انتقال یا حذف کنید.": "Move or delete subfolders first.",
 "آلبوم مقصد را انتخاب کنید.": "Select the destination album.",
 "ابتدا چند تصویر را انتخاب کنید.": "Select some images first.",
 "موتور بررسی چاپ هنوز آماده نیست.": "Print preflight is not ready yet.",
 "تغییر عنوان سند ذخیره نشد؛ عنوان قبلی بازگردانده شد.": "Document title was not saved. Previous title restored.",
 "ذخیره JSON انجام نشد: ": "JSON save failed: ",
 "تمام داده‌های فعلی برنامه بازنشانی شوند؟": "Reset all current application data?",
 "نام استایل باید بین ۱ تا ۸۰ نویسه باشد.": "Style names must contain 1–80 characters.",
 "نام استایل تکراری است.": "This style name is already in use.",
 "فونت نامعتبر است.": "Invalid font.",
 "اندازه باید بین ۶ تا ۲۰۰ پیکسل باشد.": "Size must be between 6 and 200 pixels.",
 "رنگ نامعتبر است.": "Invalid color.",
 "ضخامت نامعتبر است.": "Invalid weight.",
 "ابتدا وضعیت ذخیره را تعیین تکلیف کنید.": "Resolve the pending save first.",
 "جریان متن نیازمند بازآرایی برای این استایل در پورتفولیوی فعال وجود ندارد.": "No text flows require reflow for this style in the active portfolio.",
 "نمایش فهرست پروژه‌ها کامل نشد.": "Could not display the full project list.",
 "نام پروژه جدید:": "New project name:",
 "نام جدید پروژه:": "Rename project:",
 "پروژه فعال را نمی‌توان حذف کرد؛ ابتدا پروژه دیگری را باز کنید.": "Open another project before deleting the active project.",
 "ابتدا وضعیت ذخیرهٔ پیشین را تعیین تکلیف کنید.": "Resolve the previous save first.",
 "این عملیات در پایگاه ثبت شد؛ ادامهٔ رابط متوقف شد.": "Saved to the database. The interface stopped processing.",
 "مالکیت یا وضعیت ذخیره تغییر کرده است.": "Ownership or save status changed.",
 "ادامه رابط یا مالکیت تأیید نشد.": "Interface state or ownership could not be confirmed.",
 "ابتدا نتیجه ذخیره پیشین مشخص شود؛ تغییر جدید اعمال نشد.": "Resolve the previous save first. No changes were applied.",
 "ثبت این عملیات انجام شد؛ وضعیت فعلی رابط یا مالک نیازمند بررسی است.": "Saved. Check interface state or ownership.",
 "نام پورتفولیوی جدید:": "New portfolio name:",
 "تغییر نام پورتفولیو:": "Rename portfolio:",
 "صفحهٔ منبع معتبر نیست.": "Invalid source page.",
 "شناسهٔ منبع کپی معتبر نیست.": "Invalid copy source ID.",
 "فهرست عناصر منبع کپی شناسهٔ معتبر و یکتا ندارد.": "Source elements must have valid unique IDs.",
 "شناسهٔ عنصر ادامه تکراری است.": "Duplicate continuation element ID.",
 "لایه‌های منبع کپی شناسهٔ معتبر و یکتا ندارند.": "Source layers must have valid unique IDs.",
 "شناسهٔ لایهٔ ادامه تکراری است.": "Duplicate continuation layer ID.",
 "شناسهٔ صفحهٔ منبع تکراری است.": "Duplicate source page ID.",
 "کپی پورتفولیو انجام نشد: ": "Could not copy portfolio: ",
 "باز کردن پورتفولیو انجام نشد: ": "Could not open portfolio: ",
 "پروژه، پورتفولیو یا صفحهٔ انتخاب‌شده پیدا نشد.": "Selected project, portfolio or page was not found.",
 "شناسه‌های پورتفولیو یکتا و معتبر نیستند.": "Portfolio IDs must be valid and unique.",
 "ذخیره توسط مرورگر انجام نشد.": "Browser save failed.",
 "دریافت فایل انجام نشد: ": "File download failed: ",
 "خواندن تصویر ناموفق بود.": "Could not read the image.",
 "فایل تصویر قابل رندر نیست.": "Cannot render this image.",
 "ورود ثبت شد؛ رابط باید بازخوانی شود.": "Import saved. Reload the interface.",
 "ورود ثبت شد، نمایش کامل نشد: ": "Import saved but display failed: ",
 "ورود پروژه انجام نشد: ": "Project import failed: ",
 "ذخیره پروژه انجام نشد: ": "Project save failed: ",
 "اتصال و فیلتر مرتبط در Office پشتیبانی نمی‌شود؛ تعریف ذخیره‌شده حفظ شده است.": "Office does not support related filters. Saved definition preserved.",
 "ساختار سیستم‌های اجراشده معتبر نیست.": "Invalid installed systems structure.",
 "نام سیستم نامعتبر است.": "Invalid system name.",
 "پروژهٔ جاری تغییر کرده است؛ تغییرات قبلی حفظ شدند.": "Active project changed. Previous changes retained.",
 "اتصال Office تغییر کرده است.": "Office connection changed.",
 "درخواست لغو شد.": "Request canceled.",
 "اتصال یا درخواست تغییر کرده است؛ پاسخ قبلی اعمال نشد.": "Connection or request changed. Earlier response ignored.",
 "پاسخ پیش‌نمایش با درخواست یکسان نیست.": "Preview response does not match the request.",
 "صفحهٔ پیش‌نمایش ناقص است.": "Incomplete preview page.",
 "فیلدهای پاسخ پیش‌نمایش با درخواست یکسان نیستند.": "Preview fields do not match the request.",
 "شناسهٔ پاسخ پیش‌نمایش معتبر یا یکتا نیست.": "Invalid or duplicate preview ID.",
 "پاسخ سیستم‌های اجراشده معتبر نیست.": "Invalid installed systems response.",
 "پاسخ موجودیت‌های مرتبط معتبر نیست.": "Invalid related entities response.",
 "کوئری در این فاصله تغییر کرده است؛ پیش‌نویس شما حفظ شد.": "Query changed. Draft retained.",
 "کوئری متصل به Hotel Context باید Projects را حفظ کند.": "Queries linked to Hotel Context must retain Projects.",
 "اتصال Office تغییر کرده است؛ ذخیره انجام نشد.": "Office connection changed. Save canceled.",
 "وضعیت ذخیره یا کوئری‌ها تغییر کرده است؛ پیش‌نویس حفظ شد.": "Save state or queries changed. Draft retained.",
 "ثبت کوئری تأیید نشد؛ پیش‌نویس حفظ شد.": "Query save unconfirmed. Draft retained.",
 "این کوئری به Hotel Context متصل است؛ ابتدا اتصال آن را صریحاً جدا کنید.": "Unlink this query from Hotel Context first.",
 "کوئری تغییر کرده است؛ حذف انجام نشد.": "Query changed. Deletion canceled.",
 "حذف کوئری تأیید نشد.": "Query deletion unconfirmed.",
 "تاریخچهٔ کتابخانه تغییر کرده است.": "Library history changed.",
 "شناسه کشور": "Country ID",
 "شناسه شهر": "City ID",
 "شناسه استان": "Province ID",
 "کد کشور": "Country code",
 "شرط قدیمی رزومه": "Legacy portfolio condition",
 "مخالف است با": "Does not equal",
 "یکی از": "One of",
 "شامل (Like)": "Contains (Like)",
 "شروع می‌شود با": "Starts with",
 "بزرگ‌تر از": "Greater than",
 "بزرگ‌تر یا مساوی": "Greater than or equal to",
 "کوچک‌تر از": "Less than",
 "کوچک‌تر یا مساوی": "Less than or equal to",
 "خالی است": "Is empty",
 "خالی نیست": "Is not empty",
 "در حال اتصال به Office…": "Connecting to Office…",
 "متصل به Office": "Connected to Office",
 "اتصال برقرار نشد": "Connection failed",
 "نشست کاربری تأیید نشد؛ صفحه را پس از ورود دوباره بارگذاری کنید.": "Session not verified. Sign in and reload the page.",
 "پاسخ نشست معتبر نیست.": "Invalid session response.",
 "بارگذاری رابط انجام نشد.": "Interface failed to load.",
 "نیازمند بازیابی": "Recovery required",
 "ذخیره ناموفق": "Save failed",
 "در حال بررسی ذخیره": "Checking save status",
 "ترکیب حروف کامل نشده": "Text composition pending",
 "ذخیره تأیید نشده": "Save unconfirmed",
 "رابط این بخش کامل نشد. ذخیرهٔ تغییرات فعلی تأیید نشده است؛ پیش از خروج وضعیت ذخیره را بررسی کنید.": "This view failed to load. Current changes may be unsaved. Check save status before leaving.",
 "رابط این بخش کامل نشد. آخرین نسخهٔ ذخیره‌شده تأیید شده است.": "This view failed to load. The latest save was confirmed.",
 "این دسترسی در آداپتور مجاز نیست.": "Access denied by the adapter.",
 "فرمان قابل اجرا نیست.": "Cannot execute command.",
 "فرمان شناخته نشد: ": "Unknown command: ",
 "انتخاب": "Select",
 "تایپ یا انتخاب کنید": "Type or select",
 "هر مقدار در یک خط": "One value per line",
 "ثبت ویرایش": "Apply changes",
 "گروه شرط‌ها": "Condition group",
 "حذف کوئری": "Delete query",
 "انتخاب مقدار": "Select a value",
 "کوئری‌های ذخیره‌شده": "Saved queries",
 "تنظیمات اتصال": "Connection settings",
 "Workspace معتبر هنوز آماده نشده است. ابزارهای بازیابی در پایین در دسترس‌اند؛ دادهٔ آزمایشی جایگزین نشده است.": "The workspace is not ready. Recovery tools are available below. No sample data has been substituted.",
 "این کوئری به اتصال مرتبط نیاز دارد؛ Office آن را پشتیبانی نمی‌کند. تعریف یا شروط حذف نشده‌اند.": "Office does not support the related records this query needs. The query definition and conditions were preserved.",
 "این تعریف ذخیره‌شده به ارتباط موجودیت‌ها نیاز دارد. Office این قابلیت را ارائه نمی‌کند؛ هیچ شرط یا ارتباطی حذف نشده است.": "This saved query requires relationships between entities that Office does not support. All conditions and relationships were preserved.",
 "فیلد نمایشی اختیاری موجود نیست: ": "Optional display field unavailable: ",
 "نام نمایشی از portfolioExportName سپس propertyName سپس projectName خوانده می‌شود؛ توضیح و وب‌سایت ناموجود خالی نمایش داده می‌شوند. تعریف اصلی حفظ می‌شود.": "The display name uses portfolioExportName, then propertyName, then projectName. Missing descriptions and websites appear blank. The original definition is preserved.",
 "بوم طراحی صفحه": "Page design canvas",
 "Snapshot بررسی‌شدهٔ چاپ موجود نیست.": "The verified print snapshot is unavailable.",
 "میزبان باید سرویس چاپ جداشدهٔ پورتفولیو را ارائه کند.": "The host must provide an isolated portfolio printing service.",
 "عناصر قالب فعلی صفحه جایگزین شوند؟ آبجکت‌های مستقل حفظ می‌شوند.": "Replace the current page template elements? Independent objects will be kept.",
 "ابتدا پنجرهٔ باز را تعیین تکلیف کنید.": "Finish or close the open dialog first.",
 "داده یا مالکیت هنگام باز بودن پنجره تغییر کرد؛ عملیات اجرا نشد.": "Data or ownership changed while the dialog was open. The operation was canceled.",
 "ابتدا تنظیم شمارهٔ صفحه را ذخیره یا لغو کنید.": "Save or cancel the page number settings first.",
 "مجوز نوشتن در پورتفولیو وجود ندارد.": "You do not have permission to edit this portfolio.",
 "ابتدا ویرایش یا پنجرهٔ باز را ذخیره یا با انصراف صریح ببندید.": "Save your changes or cancel the open editor or dialog first.",
 "ابتدا کوئری باز را ذخیره یا با انصراف صریح ببندید.": "Save or cancel the open query first.",
 "خروج تأیید نشد؛ پیش‌نویس و وضعیت بازیابی حفظ شدند.": "Sign-out was not confirmed. Your draft and recovery state were preserved.",
 "انتخاب فایل": "Choose file",
 "رکوردی وجود ندارد.": "No records found.",
 "جزئیات": "Details",
 "صفحات پیش‌نمایش؛ در صورت نیاز افقی پیمایش کنید": "Preview pages. Scroll horizontally if needed.",
 "پیش‌نمایش تصویر ": "Preview image ",
 "جستجو در قالب‌ها": "Search templates",
 "نام قالب یا دسته‌بندی": "Template or category name",
 "نام گروه یا قالب...": "Group or template name…",
 "جستجو در گروه‌ها و قالب‌ها:": "Search groups and templates:",
 "همهٔ قالب‌ها": "All templates",
 "از پیش‌فرض": "Use default",
 "حاشیهٔ افقی": "Horizontal margin",
 "حاشیهٔ عمودی": "Vertical margin",
 "اندازهٔ کاغذ": "Paper size",
 "فونت‌های سیستم...": "System fonts…",
 "انتخاب رنگ": "Choose color",
 "رنگ پایهٔ متن‌های این صفحه.": "Default text color for this page.",
 "تغییرات این صفحه خودکار ذخیره می‌شوند.": "Page changes are saved automatically.",
 "لایه خالی است؛ عنصر را اینجا رها کنید.": "Empty layer. Drop an element here.",
 "جابه‌جایی عناصر و لایه‌های محلی مجاز است. Ctrl / Shift: انتخاب چندتایی.": "Move local layers and elements. Hold Ctrl or Shift to select multiple items.",
 "تلاش مجدد ثبت پایگاه داده": "Retry database save",
 "پیش‌فرض": "Default",
 "مخفی در این صفحه": "Hide on this page",
 "نمایش در این صفحه": "Show on this page",
 "نام صفحه": "Page name",
 "تاریخ ایجاد": "Created on",
 "ایجادکننده": "Created by",
 "قالب صفحه": "Page template",
 "بدون قالب": "No template",
 "هنوز صفحه‌ای برای این پورتفولیو ساخته نشده است.": "This portfolio has no pages yet.",
 "نام تصویر": "Image name",
 "همهٔ تصاویر": "All images",
 "ریست کتابخانه تصاویر": "Reset image library",
 "جستجو:": "Search:",
 "انتخاب:": "Select:",
 "عنوان سند:": "Document title:",
 "دریافت فایل پروژه JSON": "Download project JSON",
 "بازنشانی نسخه آزمایشی": "Reset demo",
 "دربارهٔ آیکون‌ها": "About icons",
 "بازیابی پشتیبان": "Restore backup",
 "پشتیبان نام‌گذاری‌شده": "Named backup",
 "بازیابی کل Workspace از JSON": "Restore workspace from JSON",
 "Backup قابل‌انتقال JSON + تصاویر": "Portable backup (JSON + images)",
 "خروجی پیش‌نویس JSON (غیر Recovery)": "Export JSON draft (not for recovery)",
 "تعریف کوئری‌های مشترک رزومه": "Define shared portfolio queries",
 "چسباندن متن از کلیپ‌بورد": "Paste text from clipboard",
 "تبدیل انتخاب به کامپوننت": "Convert selection to component",
 "کپی آبجکت · Ctrl+C": "Copy object · Ctrl+C",
 "برش آبجکت · Ctrl+X": "Cut object · Ctrl+X",
 "چسباندن آبجکت · Ctrl+V": "Paste object · Ctrl+V",
 "واگرد": "Undo",
 "انجام دوباره": "Redo",
 "جمع کردن منو": "Collapse menu",
 "لغو": "Cancel",
 "ذخیره شد.": "Saved.",
 "پروژه ذخیره شد.": "Project saved.",
 "تغییرات ذخیره شد.": "Changes saved.",
 "حذف شود؟": "Delete this item?",
 "حذف": "Delete",
 "انصراف": "Cancel",
 "ورود مقدار": "Enter value",
 "تأیید عملیات": "Confirm action",
 "حساب کاربری": "Account",
 "تلاش مجدد": "Retry",
 "جست‌وجوی پروژه": "Search projects",
 "پروژه‌ای وجود ندارد.": "No projects yet.",
 "نام پروژه": "Project name",
 "اطلاعات ثبت‌شده": "Details",
 "عملیات": "Actions",
 "داشبورد پورتفولیو": "Portfolio dashboard",
 "پروژه‌ها": "Projects",
 "پورتفولیوها": "Portfolios",
 "صفحه‌ها": "Pages",
 "قالب‌ها": "Templates",
 "ادامهٔ کار": "Continue working",
 "کوئری‌ها": "Queries",
 "جمع‌شدن خودکار منو": "Auto-hide menu",
 "ثابت کردن منو": "Pin menu",
 "داشبورد": "Dashboard",
 "نمایش منو": "Show menu",
 "ذخیره مسدود است؛ دادهٔ فعلی را پیش از خروج حفاظت کنید.": "Saving is blocked. Back up your work before leaving.",
 "ذخیره تأیید نشد؛ تغییرات فعلی حفظ شده‌اند.": "Save unconfirmed. Your changes are retained.",
 "پورتفولیو": "Portfolio",
 "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.": "Too many attempts. Try again later.",
 "ورود تأیید نشد.": "Sign-in failed.",
 "تغییر رمز تأیید نشد؛ رمز فعلی و شرایط رمز جدید را بررسی کنید.": "Check your current password and the new password requirements.",
 "ارتباط با سرور برقرار نشد؛ نتیجهٔ عملیات تأیید نشده است.": "Connection failed. The operation has not been confirmed.",
 "خروج تأیید نشد؛ دوباره تلاش کنید.": "Sign-out failed. Try again.",
 "نام کاربری": "Username",
 "نام کاربری را وارد کنید.": "Enter your username.",
 "رمز عبور": "Password",
 "رمز عبور را وارد کنید.": "Enter your password.",
 "رمز فعلی": "Current password",
 "رمز فعلی را وارد کنید.": "Enter your current password.",
 "رمز جدید": "New password",
 "رمز جدید را وارد کنید.": "Enter a new password.",
 "رمز باید بین ۱۲ تا ۲۵۶ نویسه باشد.": "Use 12 to 256 characters.",
 "رمز جدید باید متفاوت باشد.": "Choose a different password.",
 "ورود": "Sign in",
 "تغییر رمز": "Change password",
 "بازگشت": "Back",
 "از حساب کاربری خارج شوید؟": "Sign out of your account?",
 "خروج": "Sign out",
 "اشخاص": "People",
 "شرکت‌ها": "Companies",
 "گروه شرط معتبر نیست.": "Invalid condition group.",
 "گروه شرط تغییر کرده است.": "Condition group changed.",
 "انتقال کوئری‌ها تأیید نشد.": "Query migration was not confirmed.",
 "کوئری جدید": "New query",
 "جست‌وجوی کوئری": "Search queries",
 "جست‌وجوی نام کوئری": "Search by query name",
 "کوئری ذخیره‌شده‌ای وجود ندارد.": "No saved queries.",
 "نام کوئری": "Query name",
 "تعداد شرط": "Conditions",
 "» حذف شود؟": "” ?",
 "کوئری متصل به Hotel Context حذف نخواهد شد.": "Queries linked to Hotel Context cannot be deleted.",
 "اتصال Office تغییر کرده است؛ دوباره متصل شوید.": "Office connection changed. Reconnect.",
 "متصل": "Connected",
 "در دسترس نیست": "Unavailable",
 "پروژه تغییر کرده است؛ پیش‌نویس این پنجره حفظ شد.": "Project changed. Your draft was preserved.",
 "نام کوئری را وارد کنید.": "Enter a query name.",
 "schema همهٔ موجودیت‌های مورد استفاده باید تأیید شود.": "Verify the schema for each source.",
 ": فیلد مرتب‌سازی موجود نیست: ": ": missing sort field: ",
 ": فیلد شرط موجود نیست: ": ": missing filter field: ",
 "عملگر ": "Operator ",
 " برای ": " for ",
 " در دسترس نیست.": " unavailable.",
 "وابستگی نمایشی کوئری در Office موجود نیست.": "Missing Office display dependency.",
 "ردیف شرط تغییر کرده است.": "Condition changed.",
 "ترکیب شروط": "Match",
 "همه (AND)": "All (AND)",
 "یکی (OR)": "Any (OR)",
 "افزودن شرط به این گروه": "Add condition to this group",
 "گروه جدید": "New group",
 "هنوز شرطی اضافه نشده است.": "No conditions yet.",
 "فیلد": "Field",
 "گروه شرط": "Condition group",
 "عملگر": "Operator",
 "مقدار": "Value",
 " شرط": " conditions",
 "، ": ", ",
 "تغییرات ذخیره‌نشده کنار گذاشته شوند؟": "Discard unsaved changes?",
 "بستن": "Close",
 "ادامه ویرایش": "Continue editing",
 "پیش‌نمایش": "Preview",
 "ذخیره کوئری": "Save query",
 "در حال اتصال": "Connecting",
 "اتصال مجدد": "Reconnect",
 "انتخاب فیلد": "Select field",
 "شناسه سیستم": "System ID",
 "مقدار شرط": "Condition value",
 "افزودن گروه با شرط": "Add group with condition",
 "افزودن شرط": "Add condition",
 "ثبت ویرایش شرط": "Update condition",
 "فقط شرط‌های ثبت‌شده در جدول اعمال می‌شوند.": "Only conditions in the table are applied.",
 "نتیجه پیش‌نمایش": "Preview results",
 "توضیحات": "Description",
 "سیستم‌های اجراشده": "Installed systems",
 "اشخاص مرتبط": "Related people",
 "شرکت‌های مرتبط": "Related companies",
 "بررسی پروژه‌های Office": "Check Office projects",
 "هیچ رکوردی در این صفحه یافت نشد.": "No records on this page.",
 "قبلی": "Previous",
 "بعدی": "Next",
 "تأیید": "Confirm",
 "منوی اصلی": "Main menu",
 "فایل": "File",
 "ساختار کاتالوگ": "Catalog structure",
 "طراحی قالب‌ها": "Template designer",
 "کتابخانه تصاویر": "Image library",
 "کتابخانه استایل مرکزی": "Central style library",
 "کامپوننت‌های من": "My components",
 "کتابخانه تحقیق Work": "Work research library",
 "تنظیمات و داده‌ها": "Settings and data",
 "ویرایشگر کامپوننت": "Component editor",
 "عیب‌یابی گرافیک": "Graphics diagnostics",
 "سکشن‌ها": "Sections",
 "پروژه‌ها و پورتفولیوها": "Projects and portfolios",
 "کتابخانه قالب‌ها": "Template library",
 "ویرایش": "Edit",
 "پیش‌نمایش کوئری ذخیره‌شده": "Saved query preview",
 "ویرایش کوئری": "Edit query",
 "صفحات": "Pages",
 "ویژگی‌ها": "Properties",
 "لایه‌ها": "Layers",
 "تاریخچه": "History",
 "جعبه‌ابزار": "Toolbox",
 "جمع‌شدن خودکار": "Auto-hide",
 "ثابت": "Pin",
 "لایه جدید": "New layer",
 "لایهٔ جدید": "New layer",
 "خط‌کش و راهنما": "Rulers and guides",
 "تراز": "Align",
 "گروه و قفل": "Group and lock",
 "ترتیب": "Arrange",
 "تبدیل": "Transform",
 "ذخیره‌شده": "Saved",
 "ذخیره شده": "Saved",
 "ذخیره": "Save",
 "در حال ذخیره": "Saving",
 "افزودن پروژه": "Add project",
 "باز کردن پروژه": "Open project",
 "ورود پروژه ZIP": "Import ZIP",
 "باز کردن": "Open",
 "بازکردن": "Open",
 "کپی": "Copy",
 "تغییر نام": "Rename",
 "نام": "Name",
 "سازنده": "Creator",
 "ذخیره پروژه": "Save project",
 "شماره صفحه": "Page Number",
 "پیش‌فرض پورتفولیو": "Portfolio default",
 "بدون شماره": "No number",
 "نمایش شماره در این صفحه": "Show number on this page",
 "طبق تنظیمات شماره صفحه": "Use number settings",
 "نمایش": "Show",
 "مخفی": "Hide",
 "فونت صفحه": "Page font",
 "رنگ متن": "Text color",
 "پس‌زمینه": "Background",
 "حاشیه افقی": "Horizontal margin",
 "حاشیه عمودی": "Vertical margin",
 "جهت صفحه": "Orientation",
 "عمودی": "Portrait",
 "افقی": "Landscape",
 "اندازه کاغذ": "Paper size",
 "عنوان سند": "Document title",
 "تنظیمات و پشتیبان‌گیری": "Settings and backup",
 "انتخاب همه": "Select all",
 "لغو انتخاب": "Clear selection",
 "کشور": "Country",
 "شهر": "City",
 "استان": "Province",
 "تعداد ستاره": "Stars",
 "سال رزومه": "Portfolio year",
 "کد پروژه": "Project code",
 "شناسه": "ID",
 "نام هتل / ملک": "Hotel / property",
 "نام خروجی رزومه": "Portfolio export name",
 "شامل": "Contains",
 "برابر است با": "Equals",
 "تغییر رمز اختیاری است. رمز جدید باید حداقل ۱۲ نویسه داشته باشد و با رمز فعلی متفاوت باشد.": "Changing your password is optional. Use at least 12 characters and choose a different password.",
 "داده‌ها و طرح سند از Workspace جاری خوانده می‌شوند. مختصات سند، ابعاد چاپ و اتصال‌های داده با تغییر اندازهٔ نمایشگر تغییر نمی‌کنند.": "The current workspace supplies the document and data. Resizing the window keeps the layout, print dimensions and data connections intact.",
 "در حال بازیابی Workspace…": "Restoring workspace…",
 "پروژه‌ای مطابق شرط‌های کوئری پیدا نشد.": "No projects matched these conditions.",
 "Office هیچ پروژه‌ای با تیک نمایش در رزومه برنگرداند.": "Office returned no projects marked for the portfolio.",
 "ذخیره شد": "Saved",
 "ذخیره‌نشده": "Unsaved",
 "اطلاعات": "Details",
 "پروژه جدید": "New project",
 "برگشت": "Back",
 "جست‌وجو": "Search",
 "صفحه": "Page",
 "خروجی پورتفولیو": "Export portfolio",
 "چاپ / PDF": "Print / PDF",
 "باز کردن کوئری‌ها": "Open queries",
 "گروه‌بندی قالب‌ها": "Template groups",
 "افزودن به این پروژه": "Add to project",
 "دریافت اصل تصویر": "Download original",
 "تغییر نام تصویر عمومی": "Rename public image",
 "کوئری‌های قدیمی هنوز به فهرست مشترک منتقل نشده‌اند؛ اطلاعات اصلی حفظ شده‌اند.": "Older queries have not yet been migrated. Original data is preserved.",
 "حذف آبجکت": "Delete object",
 "کپی آبجکت": "Copy object",
 "برش آبجکت": "Cut object",
 "چسباندن آبجکت": "Paste object",
 "پنهان‌کردن لایه": "Hide layer",
 "سیستم اجرایی": "Installed system",
 "شناسه پروژه": "Project ID",
 "جست‌وجو در گروه‌ها و قالب‌ها": "Search groups and templates",
 "بدون مقدار": "No value",
 "بله": "Yes",
 "خیر": "No",
 "این شرط حذف شود؟": "Delete this condition?",
 "تغییر اندازهٔ ویرایشگر": "Resize editor",
 "تایپ یا انتخاب مقدار": "Enter or select a value",
 "هر مقدار در یک خط؛ حداکثر ۲۰ مقدار": "One per line, up to 20 values",
 "افزودن پورتفولیو": "Add portfolio",
 "+ پورتفولیو": "+ Portfolio",
 "+ افزودن پروژه": "+ Add project",
 "فهرست کامل گزینه‌ها ارائه نشده است؛ برای فیلدهای بدون فهرست، مقدار معتبر را دستی وارد کنید.": "Some lists are incomplete. Enter a valid value manually where necessary.",
 "تغییرات ذخیره‌نشده کنار گذاشته شود؟": "Discard unsaved changes?",
 "شمارهٔ پیش‌فرض پورتفولیو": "Portfolio default page number",
 "با ذخیره، شماره به پروژه اضافه و به این صفحه متصل می‌شود.": "Saving adds this number to the project and assigns it to this page.",
 "تغییرات روی همهٔ صفحه‌های متصل به این شماره اعمال می‌شود.": "Changes apply to every page using this number.",
 "صفحه قفل است.": "This page is locked.",
 "نام یکتا برای Page Number وارد کنید.": "Enter a unique page number name.",
 "نمایش شماره در ویژگی‌های این صفحه مخفی است.": "The number is hidden in this page’s properties.",
 "Visible in portfolio را فعال کنید.": "Enable Visible in portfolio.",
 "Show on First Page را فعال کنید.": "Enable Show on First Page.",
 "ویژگی‌های شماره صفحه": "Page number properties"
};
const key='nsp-portfolio:ui-language';
let english=true;
try{english=localStorage.getItem(key)!=='fa';}catch{}
const listeners=new Set<()=>void>();
function syncLanguage(event:StorageEvent){
 if(event.key!==key&&event.key!==null)return;
 try{if(event.storageArea===localStorage)setLanguage(localStorage.getItem(key)!=='fa',false);}catch{}
}
function subscribe(fn:()=>void){
 if(!listeners.size)window.addEventListener('storage',syncLanguage);
 listeners.add(fn);
 return ()=>{listeners.delete(fn);if(!listeners.size)window.removeEventListener('storage',syncLanguage);};
}
function toggle(){setLanguage(!english);}
function setLanguage(next:boolean,persist=true){
 if(next===english)return;
 english=next;
 try{if(persist)localStorage.setItem(key,english?'en':'fa');}catch{}
 listeners.forEach(fn=>fn());
}
export function isEnglish(){return english;}
export function t(value:string){
 if(typeof value!=='string')return value;
 if(!english){
  if(value==='Remove default Page Number from this portfolio?')return 'شماره صفحه پیش‌فرض این پورتفولیو حذف شود؟';
  if(value.startsWith('Delete ')&&value.endsWith('?'))return '«'+value.slice(7,-1)+'» حذف شود؟';
  return value;
 }
 if(Object.hasOwn(words,value))return words[value];
 const warnings=/^(\d+) هشدار پیش‌بررسی چاپ شناسایی شد\. با این وضعیت چاپ ادامه پیدا کند؟$/.exec(value);
 if(warnings)return warnings[1]+' print preflight warning(s). Continue printing?';
 const integer=/^عدد صحیح وارد کنید برای (.+)\.$/.exec(value);
 if(integer)return 'Enter an integer for '+(Object.hasOwn(words,integer[1])?words[integer[1]]:integer[1])+'.';
 const length=/^بین ۱ تا ۳۰۰ نویسه وارد کنید\. (.+)\.$/.exec(value);
 if(length)return 'Enter 1–300 characters for '+length[1]+'.';
 const missing=/^فیلد شرط در Office موجود نیست: (.+)؛ شرط ذخیره‌شده حذف نشده است\.$/.exec(value);
 if(missing)return 'Office field unavailable: '+missing[1]+'. Saved condition retained.';
 const unsupported=/^عملگر (.+) برای فیلد (.+) پشتیبانی نمی‌شود\.$/.exec(value);
 if(unsupported)return 'Operator '+unsupported[1]+' is unsupported for '+unsupported[2]+'.';
 for(const prefix of messagePrefixes)if(value.startsWith(prefix))return words[prefix]+value.slice(prefix.length);
 for(const [start,end,before,after] of prompts){
  if(value.startsWith(start)&&value.endsWith(end))return before+value.slice(start.length,-end.length)+after;
 }
 return value;}
const messagePrefixes=Object.keys(words).filter(k=>k.endsWith(': '));
const prompts=[
 ['پروژه «','» و تمام پورتفولیوها، تصاویر و صفحات آن حذف شوند؟ این عمل قابل بازگشت نیست. ابتدا خروجی JSON بگیرید.','Delete project “','” and all its portfolios, images and pages? This cannot be undone. Export JSON first.'],
 ['پروژه «','» در برنامه وجود دارد. نسخه فایل جایگزین شود؟ تغییرات و منابع خصوصی پروژه فعلی جایگزین خواهند شد.','Project “','” already exists. Replace it with the file version? This will overwrite current changes and private resources.'],
 ['پورتفولیو «','» و صفحات آن حذف شوند؟','Delete portfolio “','” and its pages?'],
 ['آلبوم «','» حذف شود؟ هیچ تصویر یا مالکیتی حذف نمی‌شود.','Delete album “','”? Images and ownership will be preserved.'],
 ['آلبوم «','» حذف شود؟ تصاویر داخل آلبوم باقی می‌مانند.','Delete album “','”? Images will be preserved.']
];
const faControls:Record<string,string>={
 "General": "عمومی",
 "Data Context": "زمینه داده",
 "Text": "متن",
 "Image": "تصویر",
 "Line": "خط",
 "Vector Path": "مسیر برداری",
 "Text (Once)": "متن (یک‌بار)",
 "Image (Once)": "تصویر (یک‌بار)",
 "Region Block": "بلوک ناحیه",
 "Shape": "شکل",
 "Hotel Names": "نام هتل‌ها",
 "Hotel View": "نمای هتل",
 "Hotel Grid": "جدول هتل‌ها",
 "Our Website": "وب‌سایت ما",
 "Iran Resume": "رزومه ایران",
 "World Resume": "رزومه جهانی",
 "Component Editor": "ویرایشگر کامپوننت",
 "Hotel Context": "زمینه هتل",
 "Hotel Logos": "نشان هتل‌ها",
 "System Logos": "نشان سیستم‌ها",
 "Number Format": "قالب شماره",
 "Position": "موقعیت",
 "Edge margin (px)": "فاصله از لبه (پیکسل)",
 "Shape color": "رنگ شکل",
 "Name": "نام",
 "Width (px)": "عرض (پیکسل)",
 "Height (px)": "ارتفاع (پیکسل)",
 "Font size (px)": "اندازه قلم (پیکسل)",
 "Number Color": "رنگ شماره",
 "Page Number": "شماره صفحه",
 "Number color": "رنگ شماره",
 "Font family (empty = page font)": "قلم (خالی برای استفاده از قلم صفحه)",
 "Text color source": "منبع رنگ متن",
 "Page text color": "رنگ متن صفحه",
 "Custom": "سفارشی",
 "Horizontal alignment": "تراز افقی",
 "Vertical alignment": "تراز عمودی",
 "Rotation (deg)": "چرخش (درجه)",
 "Flip horizontally": "قرینه افقی",
 "Flip vertically": "قرینه عمودی",
 "Visible in portfolio": "نمایش در پورتفولیو",
 "Show on First Page": "نمایش در صفحه اول",
 "Lock shared number": "قفل شماره مشترک",
 "X (px)": "مختصات X (پیکسل)",
 "Y (px)": "مختصات Y (پیکسل)",
 "English — 123": "انگلیسی — 123",
 "Persian — ۱۲۳": "فارسی — ۱۲۳",
 "Free": "آزاد",
 "Plain": "ساده",
 "Circle": "دایره",
 "Square": "مربع",
 "Rectangle": "مستطیل",
 "Rounded": "گرد",
 "top-left": "بالا چپ",
 "top-center": "بالا وسط",
 "top-right": "بالا راست",
 "bottom-left": "پایین چپ",
 "bottom-center": "پایین وسط",
 "bottom-right": "پایین راست",
 "left": "چپ",
 "right": "راست",
 "center": "وسط",
 "justify": "دوطرفه",
 "middle": "وسط",
 "top": "بالا",
 "bottom": "پایین",
 "Save": "ذخیره",
 "Delete": "حذف",
 "Cancel": "انصراف",
 "Workspace changed or storage is busy. Close and reopen.": "فضای کاری تغییر کرده یا ذخیره‌سازی در جریان است. پنل را ببندید و دوباره باز کنید.",
 "Saving portfolio number…": "در حال ذخیره شماره صفحه…",
 "Save not confirmed. Close and check storage status.": "ذخیره تأیید نشد. پنل را ببندید و وضعیت ذخیره را بررسی کنید.",
 "No saved number or number locked.": "شماره‌ای ذخیره نشده یا شماره قفل است.",
 "Visible in portfolio را فعال کنید.": "«نمایش در پورتفولیو» را فعال کنید.",
 "Show on First Page را فعال کنید.": "«نمایش در صفحه اول» را فعال کنید.",
 "نام یکتا برای Page Number وارد کنید.": "برای شماره صفحه نامی غیرتکراری وارد کنید."
};
export function LanguageButton(){
 const en=useSyncExternalStore(subscribe,()=>english);
 const current=en?'en':'fa';
 return <Dropdown trigger={['click']} menu={{
  selectable:true,selectedKeys:[current],
  items:[{key:'en',label:<span lang="en">English</span>},{key:'fa',label:<span lang="fa">فارسی</span>}],
  onClick:({key})=>setLanguage(key==='en')
 }}>
  <Button htmlType="button" size="small" title="Alt + Shift + L" aria-haspopup="menu" aria-keyshortcuts="Alt+Shift+L">
   {en?'Language · EN':'زبان · فارسی'} ▾
  </Button>
 </Dropdown>;
}
export function LanguageSettings(){
 const en=useSyncExternalStore(subscribe,()=>english);
 return <label style={{display:'inline-flex',alignItems:'center',gap:12,marginBlock:12}}>
  {en?'Interface language':'زبان رابط کاربری'}
  <select value={en?'en':'fa'} onChange={event=>setLanguage(event.currentTarget.value==='en')}
   style={{padding:'6px 12px',border:'1px solid #cbd5e1',borderRadius:6,font:'inherit'}}>
   <option value="en" lang="en">English</option>
   <option value="fa" lang="fa">فارسی</option>
  </select>
 </label>;
}
export function useLanguage(host:HTMLElement,portals:HTMLElement){
 const en=useSyncExternalStore(subscribe,()=>english);
 useLayoutEffect(()=>{
  for(const node of [host,portals]){node.dir=en?'ltr':'rtl';node.lang=en?'en':'fa';}
  const shortcut=(e:KeyboardEvent)=>{
   if(host.classList.contains('pb-runtime-body')&&!e.composedPath().includes(host)&&!e.composedPath().includes(portals)&&e.target!==document.body)return;
   if(!e.defaultPrevented&&!e.isComposing&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&e.altKey&&e.shiftKey&&e.code==='KeyL'){
    e.preventDefault();e.stopPropagation();toggle();
   }
  };
  const root:EventTarget=host.ownerDocument.defaultView||host.getRootNode();
  root.addEventListener('keydown',shortcut as EventListener,true);
  const dispose=translateTools(host,en);
  return ()=>{dispose?.();root.removeEventListener('keydown',shortcut as EventListener,true);};
 },[host,portals,en]);
 return en;
}

function translateTools(host:HTMLElement,en:boolean){
 const tools='[data-number-properties] input,[data-number-properties] select,[data-number-properties] label > span,[data-number-properties] select option[value],[data-number-properties] button,[data-number-properties] p,[data-number-properties] h3,[data-v220-toolbox-slot] button,[data-v220-toolbox-slot] button span,[data-v220-toolbox-slot] summary,.nsp-tool-item,.nsp-tool-item span,.nsp-tool-item bdi,.v18-field-caption span,.v18-field-caption label';
 const dictionary=en?words:faControls;
 const selectors=en?[tools,'.v284-toolbar button span','[data-v16-panel] button','[data-v16-panel] small','[data-v16-panel] p','[data-v16-panel] h3','[role="menuitem"]','[role="menuitem"] span','.v18-field-caption span','.v16-tool-tab','.v16-edge-tab','[data-v218-drag-pane]','.v16-tool-title strong','.v16-tool-title span','.v284-toolbar button','.v85-pages-bar strong','.v18-field-caption label','[data-v16-panel] label[for]','[data-number-source] option:not([value^="id:"])','[data-nsp-page-number-visibility] option','.v223-project-buttons button','.v223-projects-bar button','.pb-imperative h2','.pb-imperative h3'].join(','):tools;
 const skip='.v13-page-surface,.v13-document,.paper,.print-zone,[contenteditable=true],[data-nsp-tray],.pb-source';
 const attributes=new Map<Element,Map<string,[string,string]>>();
 const usedPrefix='ابتدا شمارهٔ این صفحه‌ها را تغییر دهید — ';
 const lookup=(label:string)=>Object.hasOwn(dictionary,label)?dictionary[label]:en&&label.startsWith(usedPrefix)?'Reassign these pages first — '+label.slice(usedPrefix.length):label;
 const originals=new Map<Text,[string,string]>();
 function translate(el:Element){
  if(el.closest(skip))return;
  if(el.matches('[data-number-properties] input,[data-number-properties] select,.nsp-tool-item')){
   for(const attr of ['aria-label','title']){
    const value=el.getAttribute(attr);
    if(!value)continue;
    const translated=lookup(value);
    if(value===translated)continue;
    let saved=attributes.get(el);
    if(!saved){saved=new Map();attributes.set(el,saved);}
    saved.set(attr,[value,translated]);el.setAttribute(attr,translated);
   }
  }
  for(const node of el.childNodes){
   if(!(node instanceof Text))continue;
   const source=node.data,label=source.trim();
   if(!label||lookup(label)===label)continue;
   const result=source.replace(label,()=>lookup(label));
   originals.set(node,[source,result]);node.data=result;
  }
 }
 function update(el:Element){
  if(el.closest(skip))return;
  if(el.matches(selectors))translate(el);
  el.querySelectorAll(selectors).forEach(translate);
 }
 update(host);
 const observer=new MutationObserver(records=>{
  for(const rec of records){
   if(rec.target instanceof Element&&rec.target.matches(selectors))translate(rec.target);
   for(const node of rec.addedNodes)if(node instanceof Element)update(node);
   if(rec.type==='characterData'&&rec.target.parentElement?.matches(selectors))translate(rec.target.parentElement);
  }
  for(const [node,[before,after]] of originals)if(!host.contains(node)){
   if(node.data===after)node.data=before;
   originals.delete(node);
  }
  for(const [el,saved] of attributes)if(!host.contains(el)){
   for(const [attr,[before,after]] of saved)if(el.getAttribute(attr)===after)el.setAttribute(attr,before);
   attributes.delete(el);
  }
 });
 observer.observe(host,{childList:true,subtree:true,characterData:true});
 return ()=>{observer.disconnect();for(const [el,saved] of attributes)for(const [attr,[before,after]] of saved)if(el.getAttribute(attr)===after)el.setAttribute(attr,before);for(const [node,[before,after]] of originals)if(node.data===after)node.data=before;};
}
