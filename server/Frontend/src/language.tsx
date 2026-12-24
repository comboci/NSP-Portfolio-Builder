import {workResearchSectionEnglish} from './work-research-section-en';
import {editorEnglish,editorPersian} from './editor-messages';
import {useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Button,Dropdown} from 'antd';
import {storageDiagnosticText,storageMutationMessage} from './storage-presentation';
const words:Record<string,string>={
 "پشتیبان نام‌دار از وضعیت تأییدشدهٔ پایگاه داده ساخته شد.": "Named backup created from the verified database state.",
 "حداقل عرض": "Minimum width",
 "حداکثر عرض": "Maximum width",
 "حداقل ارتفاع": "Minimum height",
 "حداکثر ارتفاع": "Maximum height",
 "ثبت قیود": "Apply constraints",
 "آغاز": "Start",
 "پایان": "End",
 "کشش": "Stretch",
 "چیدمان واکنشی همین Region": "Responsive layout for this Region",
 "حالت": "Mode",
 "ردیف": "Row",
 "ستون": "Column",
 "شبکه": "Grid",
 "حاشیهٔ": "Margin",
 "فاصلهٔ ردیف/ستون": "Row / column gap",
 "فاصلهٔ ردیف شبکه": "Row gap",
 "فاصلهٔ ستون شبکه": "Column gap",
 "تعداد ستون شبکه": "Grid columns",
 "چینش عرضی": "Cross-axis alignment",
 "چینش اصلی": "Main-axis alignment",
 "اعمال یکجا": "Apply all",
 "کپی سرریز به صفحهٔ ادامه": "Copy overflow to continuation page",
 "ارتفاع لازم از حداکثر مجاز بیشتر است:": "Required height exceeds maximum:",
 "بازآرایی ارتفاع متن با استایل مرکزی": "Reflow text height using central style",
 "— کپی ادامه": "— Continuation copy",
 "کپی صریح سرریز Auto Layout": "Copy Auto Layout overflow",
 "قیود عضو Auto Layout": "Auto Layout member constraints",
 "عضو ·": "Member ·",
 "سرریز ·": "Overflow ·",
 "عضو قفل، چرخیده یا گروهی": "Locked, rotated or grouped member",
 "اعمال Auto Layout": "Apply Auto Layout",
 "عمومی": "General",
 "اختصاصی": "Specific",
 "صفحه یا یک عنصر را انتخاب کنید.": "Select a page or an element.",
 "نام عنصر": "Element name",
 "ویژگی‌های عنصر": "Object properties",
 "بستن پنل ویژگی‌ها": "Close Properties panel",
 "بستن پنل لایه‌ها": "Close Layers panel",
 "بستن پنل تاریخچه": "Close History panel",
 "بستن پنل جعبه‌ابزار": "Close Toolbox panel",
 "بستن پنل صفحات": "Close Pages panel",
 "چپ (px)": "Left (px)",
 "بالا (px)": "Top (px)",
 "عرض (px)": "Width (px)",
 "ارتفاع (px)": "Height (px)",
 "مکان و اندازه": "Position and size",
 "مرکز": "Center",
 "بالا چپ": "Top left",
 "بالا وسط": "Top center",
 "بالا راست": "Top right",
 "میانه چپ": "Middle left",
 "میانه راست": "Middle right",
 "پایین چپ": "Bottom left",
 "پایین وسط": "Bottom center",
 "پایین راست": "Bottom right",
 "قفل تناسب عرض/ارتفاع": "Lock aspect ratio",
 "قرینهٔ افقی": "Flip horizontally",
 "قرینهٔ عمودی": "Flip vertically",
 "حفظ برش برداری اصل طراحی": "Preserve original vector clipping",
 "استایل پیدا نشد؛ ظاهر مستقل عنصر محفوظ است.": "Style missing. Local appearance retained.",
 "متن روی بوم": "Canvas text",
 "منبع رنگ متن": "Text color source",
 "نمایش کامل — Fit": "Fit",
 "کشیده — Stretch": "Stretch",
 "مقیاس اصلی — Center": "Center",
 "پرکردن کادر — Fill": "Fill",
 "رنگ خط": "Line color",
 "پیوسته": "Solid",
 "خط‌چین": "Dashed",
 "نقطه‌چین": "Dotted",
 "رنگ سطح": "Fill color",
 "ضخامت خط": "Stroke width",
 "سطح رنگی": "Fill",
 "خط دور": "Outline",
 "تعریف ناموجود": "Missing definition",
 "· جاری": "· Current",
 "رنگ شکل": "Shape color",
 "رنگ پس‌زمینهٔ عنصر": "Element background",
 "پس‌زمینهٔ شفاف": "Transparent background",
 "شفافیت (%)": "Opacity (%)",
 "گردی گوشه‌ها (px)": "Corner radius (px)",
 "شکل دایره همیشه گرد است.": "Circles always have round edges.",
 "شماره در دسترس نیست": "Number unavailable",
 "عنصر انتخاب‌شده": "Selected element",
 "لایه ·": "Layer ·",
 "خط": "Line",
 "مستطیل": "Rectangle",
 "دایره": "Circle",
 "بلوک": "Block",
 "مسیر برداری": "Vector path",
 "عنصر": "Element",
 "بدون نام": "Untitled",
 "فیلتر نام، شهر یا سال": "Filter by name, city or year",
 "مرتب‌سازی": "Sort",
 "فیلد مرتب‌سازی": "Sort field",
 "جهت مرتب‌سازی": "Sort direction",
 "صعودی": "Ascending",
 "نزولی": "Descending",
 "ترتیب پایدار": "Stable order",
 "صفحه‌بندی خودکار": "Automatic pagination",
 "فهرست متنی هتل‌ها (هر هتل یک سطر)": "Hotel list (one per line)",
 "افزودن هتل": "Add hotel",
 "ترکیب": "Composition",
 "ترتیب name,city,stars,year,systems": "Order: name, city, stars, year, systems",
 "چینش": "Alignment",
 "دوطرفه": "Justify",
 "جهت متن": "Text direction",
 "زبان نام سامانه": "System name language",
 "طبق جهت متن": "Follow text direction",
 "فارسی": "Persian",
 "نام عمومی": "Public name",
 "فاصلهٔ خطوط": "Line spacing",
 "جریان رکوردها": "Record flow",
 "هر هتل خط جدید": "One hotel per line",
 "پشت سر هم": "Continuous",
 "جداکننده رکورد": "Record separator",
 "فاصله رکوردها": "Record spacing",
 "نمایش عکس": "Show photo",
 "نقش تصویر": "Image role",
 "سیستم‌ها": "Systems",
 "متن مکان": "Location label",
 "فقط شهر": "City only",
 "شهر و کشور": "City and country",
 "فاصله بین ستاره‌ها": "Star spacing",
 "جلوگیری از شکستن نام هتل وسط کلمه": "Keep hotel names from breaking mid-word",
 "عنوان خودکار سیستم‌ها": "Automatic systems heading",
 "گردی گوشهٔ کارت (px)": "Card corner radius (px)",
 "اندازه آیکون": "Icon size",
 "چیدمان آیکون": "Icon layout",
 "فاصله": "Gap",
 "رنگ کادر": "Border color",
 "ضخامت کادر": "Border width",
 "بزرگنمایی": "Zoom",
 "جابجایی X": "X offset",
 "جابجایی Y": "Y offset",
 "سقف رکورد": "Record limit",
 "فاصله کارت": "Card spacing",
 "عرض کارت (۰ خودکار)": "Card width (0 = automatic)",
 "ارتفاع کارت (۰ خودکار)": "Card height (0 = automatic)",
 "ترتیب ستون": "Column order",
 "ردیف سرریز رسم نمی‌شود؛ داده‌ها محفوظ می‌مانند.": "Overflow rows hidden. Data preserved.",
 "صفحات": "Pages",
 "فهرست صفحات پورتفولیو": "Portfolio pages",
 "جابه‌جایی صفحه به بالا": "Move page up",
 "جابه‌جایی صفحه به پایین": "Move page down",
 "جمع‌شدن خودکار": "Auto-hide",
 "ثابت کردن پنل": "Pin panel",
 "نمایش صفحات": "Show pages",
 "نمایش منوها": "Show menus",
 "ویرایش متن": "Edit text",
 "انتخاب همهٔ متن · Ctrl+A": "Select all text · Ctrl+A",
 "چسباندن متن · Ctrl+V": "Paste text · Ctrl+V",
 "صفحه · فضای خالی": "Page · Blank area",
 "ابزارهای طراحی": "Design tools",
 "افزودن عنصر": "Add element",
 "عملیات عنصر انتخاب‌شده": "Selected element actions",
 "واگرد و انجام دوباره": "Undo and redo",
 "افزودن خط": "Add line",
 "افزودن کادر تصویر": "Add image frame",
 "افزودن شماره صفحه پویا": "Add dynamic page number",
 "افزودن مسیر برداری": "Add vector path",
 "کپی عنصر": "Copy element",
 "حذف عنصر": "Delete element",
 "بازکردن قفل عنصر": "Unlock element",
 "واگرد — Undo (Ctrl+Z)": "Undo (Ctrl+Z)",
 "انجام دوباره — Redo (Ctrl+Y)": "Redo (Ctrl+Y)",
 "نمایش و جابه‌جایی بوم": "Canvas view and navigation",
 "پیش‌نمایش چاپ": "Print preview",
 "نام نمایشی": "Display name",
 "نام فارسی": "Persian name",
 "نام انگلیسی": "English name",
 "تصویر کتابخانه": "Library image",
 "— بدون تصویر —": "— No image —",
 "— انتخاب —": "— Select —",
 "— دادهٔ محلی / بدون اتصال —": "— Local data / disconnected —",
 "این شیء فقط عنوان و پیوند را در PDF قرار می‌دهد. بازکردن خودکار، عکس‌برداری و به‌روزرسانی محتوای وب پشتیبانی نمی‌شود.": "Only the title and link are included in the PDF. Automatic opening, screenshots and web updates are unsupported.",
 "Bring to Front — انتقال به جلوترین": "Bring to front",
 "Send to Back — انتقال به عقب‌ترین": "Send to back",
 "گروه‌کردن عناصر (Ctrl+G)": "Group elements (Ctrl+G)",
 "بازکردن گروه (Ctrl+Shift+G)": "Ungroup (Ctrl+Shift+G)",
 "پنهان‌کردن عنصر فقط در این طرح": "Hide element in this design only",
 "تورفتگی جزئیات": "Details indentation",
 "در حال بارگذاری نقشه…": "Loading map…",
 "بارگذاری نقشه انجام نشد.": "Map load failed.",
 "نمایش تمام صفحه در فضای موجود": "Fit page to available space",
 "جا دادن عرض صفحه در فضای موجود": "Fit width to available space",
 "بازگرداندن مقیاس به ۱۰۰٪": "Reset zoom to 100%",
 "پنل‌های سنجاق‌شده": "Pinned panels",
 "جمع کردن نوار پایین": "Collapse bottom panel",
 "باز کردن و ثابت نگه داشتن نوار پایین": "Open and pin bottom panel",
 "شدت": "Severity",
 "دسته": "Category",
 "پیش‌تنظیم": "Preset",
 "شکل ماسک": "Mask shape",
 "شکل قاب": "Frame shape",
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
 "+ ایجاد استایل": "+ Create style",
 "تکثیر استایل": "Duplicate style",
 "نام استایل جدید برای تکثیر:": "New name for the duplicate style:",
 "ابتدا اتصال متن‌ها را بردارید": "Unlink the text objects first",
 "نام استایل تکراری است.": "This style name is already in use.",
 "فونت نامعتبر است.": "Invalid font.",
 "اندازه باید بین ۶ تا ۲۰۰ پیکسل باشد.": "Size must be between 6 and 200 pixels.",
 "رنگ نامعتبر است.": "Invalid color.",
 "ضخامت نامعتبر است.": "Invalid weight.",
 "ابتدا وضعیت ذخیره را تعیین تکلیف کنید.": "Resolve the pending save first.",
 "بازآرایی Auto Layout همهٔ پورتفولیوهای پروژهٔ باز": "Reflow Auto Layout across the open project",
 "کادر Auto Layout واکنشی متصل به این استایل یافت نشد.": "No reactive Auto Layout block is linked to this style.",
 "بازآرایی Auto Layout در این محیط در دسترس نیست.": "Auto Layout reflow is unavailable in this workspace.",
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
 "ورود پروژه انجام نشد: محتوای JSON معتبر نیست.": "Project import failed: The file is not valid JSON.",
 "ورود پروژه انجام نشد: چند پروژه با شناسه یکسان وجود دارد؛ ورود متوقف شد.": "Project import failed: More than one project has the same ID. Import was stopped.",
 "ورود پروژه انجام نشد: چند پروژه هم‌نام وجود دارد؛ ابتدا نام پروژه‌های موجود را از هم متمایز کنید.": "Project import failed: Several projects have the same name. First rename the existing projects so their names are distinct.",
 "ورود پروژه انجام نشد: پروژه در زمان ورود تغییر کرده است؛ دوباره اقدام کنید.": "Project import failed: The project changed during import. Try again.",
 "ورود پروژه انجام نشد: نام پروژه یکسان ولی شناسه متفاوت است؛ پروژه موجود جایگزین نشد.": "Project import failed: A project with the same name but a different ID already exists. The existing project was not replaced.",
 "ورود پروژه انجام نشد: نام پروژه یکسان ولی شناسه متفاوت است. برای حفاظت از پروژه موجود، ابتدا نام آن را تغییر دهید.": "Project import failed: A project with the same name but a different ID already exists. Rename the existing project first to protect it.",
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
 "فضای کاری معتبر هنوز آماده نشده است. ابزارهای بازیابی در پایین در دسترس‌اند؛ دادهٔ آزمایشی جایگزین نشده است.": "The workspace is not ready. Recovery tools are available below. No sample data has been substituted.",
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
 "کتابخانه قالب‌های صفحه": "Page template library",
 "درخت گروه‌بندی قالب‌ها": "Template group tree",
 "قالب‌های گروه انتخاب‌شده": "Templates in selected group",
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
 "ثبت نشده": "Not recorded",
 "کاربر محلی": "Local user",
 "قالب صفحه": "Page template",
 "بدون قالب": "No template",
 "قالب ناموجود": "Unavailable template",
 "دوبار کلیک برای بازکردن همین صفحه": "Double-click to open this page",
 "بازکردن صفحه": "Open page",
 "هنوز صفحه‌ای برای این پورتفولیو ساخته نشده است.": "This portfolio has no pages yet.",
 "نام تصویر": "Image name",
 "انتخاب تصویر از کتابخانه": "Choose an image from the library",
 "در این آلبوم تصویری وجود ندارد.": "This album has no images.",
 "تصویری مطابق جست‌وجو نیست.": "No images match your search.",
 "این پوشه تصویری ندارد. از ⋮ پوشه گزینهٔ «افزودن تصویر» را انتخاب کنید.": "This folder is empty. Choose Add image from the folder’s ⋮ menu.",
 "تصاویر افزوده شدند، اما ثبت عضویت پوشه تأیید نشد: ": "Images were added, but folder membership could not be confirmed: ",
 "همهٔ تصاویر": "All images",
 "افزودن عکس و مدیریت پوشه از منوی ⋮ کنار پوشه یا کلیک راست انجام می‌شود.": "Use the folder’s ⋮ menu or context menu to add images and manage folders.",
 "ریست کتابخانه تصاویر": "Reset image library",
 "ریست کتابخانه عمومی و تصاویر خصوصی پروژه فعلی": "Reset the public library and this project’s private images",
 "جستجو:": "Search:",
 "انتخاب:": "Select:",
 "عنوان سند:": "Document title:",
 "دریافت فایل پروژه JSON": "Download project JSON",
 "بازنشانی نسخه آزمایشی": "Reset demo",
 "بازنشانی فضای کاری به داده‌های نمونه": "Reset workspace to demo data",
 "دربارهٔ آیکون‌ها": "About icons",
 "بازیابی پشتیبان": "Restore backup",
 "پشتیبان نام‌گذاری‌شده": "Named backup",
 "بازیابی کل Workspace از JSON": "Restore workspace from JSON",
 "بازیابی کل فضای کاری از JSON": "Restore workspace from JSON",
 "Backup قابل‌انتقال JSON + تصاویر": "Portable backup (JSON + images)",
 "پشتیبان قابل‌انتقال (JSON و تصاویر)": "Portable backup (JSON + images)",
 "خروجی پیش‌نویس JSON (غیر Recovery)": "Export JSON draft (not for recovery)",
 "خروجی پیش‌نویس JSON (برای بازیابی نیست)": "Export JSON draft (not for recovery)",
 "تعریف کوئری‌های مشترک رزومه": "Define shared portfolio queries",
 "چسباندن متن از کلیپ‌بورد": "Paste clipboard text",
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
 "پروژه‌ای مطابق جست‌وجو پیدا نشد.": "No projects match your search.",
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
 "نمایش رمز عبور": "Show password",
 "پنهان کردن رمز عبور": "Hide password",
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
 "هیچ کوئری با جست‌وجو مطابقت ندارد.": "No queries match your search.",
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
 "در حال دریافت پیش‌نمایش…": "Loading preview…",
 "صفحهٔ قبل": "Previous page",
 "صفحهٔ بعد": "Next page",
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
 "برای ساخت گروه یا قالب از منوی ⋮ کنار گروه یا کلیک راست استفاده کنید. جابه‌جایی درخت با کشیدن و رهاکردن انجام می‌شود.": "To create a group or template, use the group’s ⋮ menu or right-click. Drag and drop to rearrange the tree.",
 "کتابخانه تصاویر": "Image library",
 "کتابخانه استایل مرکزی": "Central style library",
 "کامپوننت‌های من": "My components",
 "کتابخانه تحقیق Work": "Work research library",
 "کتابخانهٔ پژوهش": "Work research library",
 "تنظیمات و داده‌ها": "Settings and data",
 "ویرایشگر کامپوننت": "Component editor",
 "عیب‌یابی گرافیک": "Graphics diagnostics",
 "سکشن‌ها": "Sections",
 "پروژه‌ها و پورتفولیوها": "Projects and portfolios",
 "کتابخانه قالب‌ها": "Template library",
 "ویرایش": "Edit",
 "پیش‌نمایش کوئری ذخیره‌شده": "Saved query preview",
 "ویرایش کوئری": "Edit query",
 "ویژگی‌ها": "Properties",
 "لایه‌ها": "Layers",
 "تاریخچه": "History",
 "جعبه‌ابزار": "Toolbox",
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
 "ورود فایل پروژه JSON یا ZIP به سرور": "Open a JSON or ZIP project file",
 "ورود پروژه ZIP": "Import ZIP",
 "ورود project.json و تصاویر نسبی از فایل ZIP بدون ساخت دستی لایه‌ها": "Import project.json and its linked images from a ZIP file without creating layers manually",
 "باز کردن": "Open",
 "باز کردن پورتفولیو در طراح صفحات": "Open portfolio in Page Designer",
 "یک کلیک: باز / بسته کردن فهرست صفحات؛ دوبار کلیک: ورود به طراح پورتفولیو": "Click to expand or collapse pages; double-click to open the designer",
 "این پروژه هنوز پورتفولیو ندارد.": "This project has no portfolios yet.",
 "بازکردن": "Open",
 "کپی": "Copy",
 "تغییر نام": "Rename",
 "نام": "Name",
 "سازنده": "Creator",
 "ذخیره پروژه": "Save project",
 "خروجی JSON پروژه": "Export project JSON",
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
 "جهت نوشتار صفحه": "Page direction",
 "بازگشت جهت نوشتار صفحه به پیش‌فرض": "Reset page direction to default",
 "جهت پیش‌فرض متن جدید؛ مختصات و جهت متن‌های موجود تغییر نمی‌کند.": "Default direction for new text; existing text direction and coordinates stay unchanged.",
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
 "داده‌ها و طرح سند از فضای کاری جاری خوانده می‌شوند. مختصات سند، ابعاد چاپ و اتصال‌های داده با تغییر اندازهٔ نمایشگر تغییر نمی‌کنند.": "The current workspace supplies the document and data. Resizing the window keeps the layout, print dimensions and data connections intact.",
 "در حال بازیابی فضای کاری…": "Restoring workspace…",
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
 "این گروه و شرط‌هایش حذف شوند؟": "Delete this group and its conditions?",
 "حذف گروه شرط": "Delete condition group",
 "حذف شرط": "Delete condition",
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
 "ویژگی‌های شماره صفحه": "Page number properties",
 "متن": "Text",
 "پورتفولیوی NSP": "NSP Portfolio",
 "صفحه جدید": "New page",
 "متن جدید": "New text",
 "+ افزودن": "+ Add",
 "حذف ورودی": "Delete entry",
 "حذف کنترل": "Delete control",
 "کنترل حذف شود؟": "Delete this control?",
 "این ورودی حذف شود؟": "Delete this entry?",
 "متن و فونت": "Text and font",
 "اطلاعات محلی هتل‌ها": "Local hotel data",
 "+ رکورد": "+ Record",
 "قطع پیوند سامانهٔ تعریف‌نشده: ": "Unlink undefined system: ",
 "حذف رکورد": "Delete record",
 "تولید / بازآرایی صفحات": "Generate / reflow pages",
 "مستقل‌سازی صفحات ادامه": "Detach continuation pages",
 "هر هتل یک سطر": "One row per hotel",
 "＋ کوئری جدید": "＋ New query",
 "کوئری مستقل قدیمی": "Legacy standalone query",
 "مقدار دستی": "Manual value",
 "سیستم‌های اجراشده (": "Installed systems (",
 "پیش‌نمایش نتایج · ": "Results preview · ",
 "صفحه ": "Page ",
 "نام سازندهٔ صفحه‌های جدید (در همین مرورگر، بدون احراز هویت):": "Default creator for new pages (this browser only, unauthenticated):",
 "نام ایجادکنندهٔ پروژه:": "Project creator:",
 "نام عنصر را وارد کنید:": "Enter element name:",
 "نام جدید صفحه:": "New page name:",
 "تغییر نام صفحه…": "Rename page…",
 "برش صفحه": "Cut page",
 "حذف صفحه": "Delete page",
 "نام نسخهٔ تکثیرشده:": "Duplicate name:",
 "نام Variant جدید:": "New variant name:",
 "نام گونهٔ جدید:": "New variant name:",
 "نام کامپوننت تازه:": "New component name:",
 "نام قالب جدید:": "New template name:",
 "نام گروه:": "Group name:",
 "هیچ قالبی با جست‌وجو مطابقت ندارد.": "No templates match your search.",
 "در این گروه هنوز قالبی نیست.": "No templates in this group.",
 "هنوز قالبی در کتابخانه نیست.": "No templates in the library.",
 "عبارت جست‌وجو را تغییر دهید یا پاک کنید.": "Change or clear your search.",
 "از ⋮ گروه یا کلیک راست، «قالب جدید» را انتخاب کنید.": "Choose New template from the group’s ⋮ menu or context menu.",
 "نام کپی قالب:": "Template copy name:",
 "نام قالب:": "Template name:",
 "نام قالب": "Template name",
 "نام کامپوننت": "Component name",
 "ذخیره با نام جدید": "Save with a new name",
 "برای Paste در Firefox متن را با Ctrl+V در این کادر بچسبانید و تأیید کنید:": "In Firefox paste text here with Ctrl+V and confirm:",
 "نام جدید پوشه:": "New folder name:",
 "تغییر نام پوشه:": "Rename folder:",
 "در Firefox متن را با Ctrl+V اینجا Paste و سپس تأیید کنید:": "In Firefox use Ctrl+V here and confirm:",
 "نام تصویر:": "Image name:",
 "نام جدید تصویر عمومی:": "New public image name:",
 "نام نسخهٔ پشتیبان:": "Backup name:",
 "۱: دریافت دادهٔ خام (بدون تغییر Workspace)\n۲: بازیابی Workspace (با تأیید و کنترل ذخیره)": "1: Download raw data (leave workspace unchanged)\n2: Restore workspace (confirmation and save checks required)",
 "قیود Auto Layout عضو": "Member Auto Layout constraints",
 "Gradient عنصر": "Element gradient",
 "نوع": "Type",
 "مسیر": "Path",
 "رنگ اول": "First color",
 "رنگ دوم": "Second color",
 "زاویه": "Angle",
 "اعمال": "Apply",
 "حذف Gradient": "Remove gradient",
 "حفاظت صفحات ادامه": "Protect continuation pages",
 "این صفحه رابطه یا نشانگر ادامه دارد. بازیابی فقط رابطه را جدا می‌کند؛ هیچ متن یا تصویری حذف نمی‌شود.": "This page has a continuation link or marker. Recovery only detaches the link; no text or image is deleted.",
 "والد Region تودرتو فقط با فرمان صریح تغییر می‌کند؛ عضو عادی هنگام خروج از کادر ممکن است مستقل شود.": "A nested region's parent changes only through an explicit command. An ordinary member may become independent when moved outside the region.",
 "متن کامل بدون ادامهٔ متصل است. برای جلوگیری از تکرار ناخواسته، تقسیم تازه فقط با فرمان صریح بالا انجام می‌شود.": "The full text has no linked continuation. To prevent unintended duplication, split it again only using the explicit command above.",
 "فونت متن": "Text font",
 "اندازهٔ فونت؛ انتخاب از فهرست یا ورود عدد": "Font size: choose from the list or enter a number",
 "حفظ مستقل صفحات مرتبط / بازیابی صفحه یتیم": "Detach linked pages / recover orphan page",
 "تبدیل (Transform)": "Transform",
 "چرخش (درجه؛ ۳۶۰- تا ۳۶۰)": "Rotation (−360° to 360°)",
 "مبدأ چرخش و قرینه‌سازی": "Rotation and flip origin",
 "فقط همین صفحه: این عنصر در همین صفحه ذخیره می‌شود و با حذف صفحه حذف می‌شود.": "This page only: This object is saved on the current page and is deleted with it.",
 "دستگیره‌ها در محور محلی عنصر عمل می‌کنند؛ ضلع مقابل ثابت است. Ctrl/Cmd تغییر اندازه را نسبت به مرکز انجام می‌دهد.": "Resize handles follow the object’s local axes and keep the opposite edge fixed. Hold Ctrl or Cmd to resize from the center.",
 "بلوک والد": "Parent block",
 "بدون بلوک": "No block",
 "مقدار خالی یعنی حد پیش‌فرض. هنگام ثبت این گزینه، هندسه تغییر نمی‌کند.": "Leave blank to use the default limit. Saving this setting does not change the geometry.",
 "خروج از Region Block": "Leave Region Block",
 "تقسیم / بازآرایی متن بین صفحات": "Split / reflow text across pages",
 "حفظ صفحات ادامه به‌صورت مستقل": "Keep continuation pages independent",
 "استایل مرکزی متن": "Central text style",
 "بدون استایل (ویژگی‌های مستقل)": "No style (independent properties)",
 "رنگ متنِ صفحه": "Page text color",
 "رنگ همین متن": "Local text color",
 "چینش افقی": "Horizontal alignment",
 "پاک‌کردن تصویر": "Clear image",
 "تغییر اندازهٔ بلوک": "Resize block",
 "فقط کادر": "Frame only",
 "کادر و اعضا به‌تناسب": "Scale frame and members",
 "مسیر واردشده از Illustrator مستقل است؛ رنگ، اندازه و جایگاه را می‌توانید تغییر دهید.": "The imported path is independent of Illustrator; its color, size and position can be changed.",
 "رنگ و گروه‌های فایل حفظ شده‌اند.": "The file colors and groups are preserved.",
 "SVG برداری · ViewBox:": "SVG vector · ViewBox:",
 "مسیر برداری (SVG path)": "Vector path (SVG)",
 "نسخهٔ کامپوننت": "Component version",
 "سنجاق نسخهٔ انتخابی و وابستگی‌ها": "Pin selected version and dependencies",
 "اتصال به نسخه جاری": "Link to current version",
 "ظاهر و افکت‌ها": "Appearance and effects",
 "تکثیر": "Duplicate",
 "یک لایه جلو": "Bring forward",
 "یک لایه عقب": "Send backward",
 "داشبورد پروژه": "Project dashboard",
 "معماری سند": "Document architecture",
 "شروع ویرایش صفحات": "Start editing pages",
 "مدیریت قالب‌ها": "Manage templates",
 "ترتیب صفحات": "Page order",
 "افزودن صفحه": "Add page",
 "انتخاب آلبوم…": "Choose album…",
 "نمایش آلبوم": "View album",
 "تغییر نام آلبوم": "Rename album",
 "حذف آلبوم (بدون حذف تصویر)": "Delete album (keep images)",
 "عضویت تصاویر انتخاب‌شده": "Selected image membership",
 "افزودن منتخب‌ها به آلبوم": "Add selection to album",
 "برداشتن منتخب‌ها": "Remove selection",
 "انتخاب همهٔ تصاویر نمایان": "Select all visible images",
 "حذف (مسدود)": "Delete (blocked)",
 "اشتراک با پروژه دیگر": "Share with another project",
 "انتشار عمومی": "Publish publicly",
 "ورود نسخهٔ مستقل": "Import independent copy",
 "حذف تصاویر انتخاب‌شده": "Delete selected images",
 "جست‌وجوی تصویر": "Search images",
 "بررسی و دانلود": "Check and download",
 "↻ تلاش مجدد": "↻ Retry",
 "بدون انتخاب پوشه: لینک‌ها بررسی می‌شوند، فایل‌های PDF واقعی دانلود و به سیستم دانلود مرورگر تحویل داده می‌شوند. مسیر ذخیره معمولاً Downloads است و از تنظیمات مرورگر پیروی می‌کند.": "No folder is needed to check links and hand actual PDF files to the browser. Your browser settings determine where files are saved, usually Downloads.",
 "آبی: PDF به مرورگر تحویل شد، ذخیره روی هارد تأیید نشده. سبز: فایل PDF را واقعاً از پوشه انتخاب‌شده بررسی کردیم. زرد: دسترسی مرورگر به‌دلیل CORS/شبکه مسدود است؛ این الزاماً خرابی لینک نیست. قرمز: خطای واقعی دریافت یا اعتبارسنجی. خاکستری: صفحه ناشر/لینک غیرمستقیم. باز کردن لینک در تب جدید فایل را خودکار در پوشه ذخیره نمی‌کند. برای دانلود مستقیم در ویندوز از ابزار محلی و برای تأیید از دکمه «بررسی پوشه PDFهای محلی» استفاده کنید.": "Blue: handed to the browser; a disk save is not confirmed. Green: the PDF was verified in the selected folder. Yellow: browser access was restricted by CORS or the network; this does not prove the link is broken. Red: download or validation failed. Gray: a publisher page or indirect link. Opening a link in a new tab does not save it to a folder. Use the Windows downloader for direct retrieval and Check local PDF folder to verify saved files.",
 "دانلود منابع تحقیق Work": "Download Work research materials",
 "منابع": "Sources",
 "صفحه رسمی": "Official page",
 "کاتالوگ‌های منتخب": "Selected catalogs",
 "همه منابع تحقیق Work": "All Work research materials",
 "بررسی و دانلود گروهی": "Batch check and download",
 "توقف": "Stop",
 "بررسی پوشه PDFهای محلی": "Check local PDF folder",
 "دریافت گزارش": "Download report",
 "خروجی فهرست برای دانلودر ویندوز": "Export list for Windows downloader",
 "شرکت / سند": "Company / document",
 "منبع": "Source",
 "وضعیت لینک و دانلود": "Link and download status",
 "پیشرفت": "Progress",
 "اقدام / تلاش مجدد": "Action / Retry",
 "نوع سیستم / Honeywell": "System type / Honeywell",
 "ساختار": "Structure",
 "کاهش زمان کارکرد HVAC": "HVAC runtime reduction",
 "اعداد مربوط به Honeywell است؛ درصد صرفه‌جویی برق یا عملکرد اثبات‌شدهٔ NSP نیست.": "These figures are from Honeywell. They are not percentages of electricity savings or evidence of NSP performance.",
 "از شرکت، کاتالوگ و دسته‌بندی وارد هر قابلیت شوید. متن اصلی، ترجمه، جدول یا تصویر مستند و محل استفادهٔ احتمالی در NSP در پنل مقابل نمایش داده می‌شود.": "Browse features by company, catalogue and category. The detail pane shows the original text, its translation, supporting tables or images, and possible uses for NSP.",
 "یکی از نکته‌ها را از درخت انتخاب کنید.": "Select an item from the tree.",
 "متن انگلیسی کاتالوگ": "Original English catalogue text",
 "ترجمه و توضیح فارسی": "Persian translation and notes",
 "تصویر استخراج‌شده از PDF": "Image from the PDF",
 "تصمیم و یادداشت بررسی من": "My decision and review notes",
 "وضعیت مرور": "Review status",
 "بررسی نشده": "Not reviewed",
 "برای طراحی NSP مناسب است": "Suitable for NSP design",
 "نیازمند بررسی فنی": "Needs technical review",
 "فعلاً استفاده نشود": "Do not use for now",
 "برای مثال: مناسب برای صفحه انرژی؛ ارقام NSP نیاز به آزمون دارند": "Example: suitable for the energy page; NSP figures need verification.",
 "هنوز نظری ثبت نشده است": "No feedback submitted yet.",
 "در همین مرورگر ثبت شد": "Saved in this browser.",
 "feature.js (آفلاین)": "feature.js (offline)",
 "feature.json (نسخهٔ اصلی)": "feature.json (original)",
 "بارگذاری نشده": "Not loaded",
 "JSON انتخاب‌شده از دستگاه": "JSON selected from this device",
 "یادداشت / نتیجه‌گیری": "Notes / conclusions",
 "ثبت نظر این مورد": "Save feedback",
 "ورود فایل feature.json": "Import feature.json",
 "دریافت جمع‌بندی تصمیم‌ها": "Download decision summary",
 "جست‌وجو در عنوان و محتوای دسته‌ها": "Search category titles and content",
 "دریافت داخلی": "Internal retrieval",
 "نام کاتالوگ": "Catalog name",
 "سکشن‌های مرتبط:": "Related sections:",
 "کاتالوگ‌ها و منابع تکمیلی": "Catalogs and additional sources",
 "دریافت آنلاین ↗": "Download online ↗",
 "صفحه ناشر ↗": "Publisher page ↗",
 "موجود نیست": "Not available",
 "منبع تکمیلی هنوز بررسی نشده؛ منابع تحقیق اصلی را باز کنید.": "No additional source has been reviewed yet. Open the primary research sources.",
 "سال": "Year",
 "دانلود آنلاین": "Online download",
 "دانلود داخلی": "Internal download",
 "شرکت‌ها و کاتالوگ‌ها": "Companies and catalogs",
 "سکشن‌ها و منابع تحقیق": "Sections and research sources",
 "ایده‌های طراحی صفحات": "Page design ideas",
 "نمای کتابخانه تحقیق": "Research library views",
 "همان دادهٔ پژوهشی داخل فایل HTML؛ تمام سکشن‌ها و شرکت‌های مرجع بدون حذف منابع اصلی. منابع زیر صرفاً برای تحلیل و طراحی تمپلیت اختصاصی NSP هستند؛ PDF شرکت‌ها در مخزن کپی نشده‌اند.": "The research includes all original sections and reference companies. These sources inform NSP template design; company PDFs are not copied into the repository.",
 "بازکردن PDF فهرست منابع": "Open the reference index PDF",
 "بدون انتخاب پوشه؛ دریافت PDF با نوار پیشرفت، گزارش خطا و امکان تلاش دوباره. ذخیرهٔ نهایی تابع تنظیمات مرورگر است.": "Download PDFs without selecting a folder. Progress, errors, and retries are shown here; your browser settings determine where files are saved.",
 "موارد باز": "Open items",
 "نمونه‌های احتمالی محتوا": "Possible content examples",
 "نام شرکت یا موضوع": "Company name or topic",
 "برداشت پیشنهادی برای NSP": "Suggested use for NSP",
 "جایگاه پیشنهادی:": "Suggested location:",
 "نامشخص": "Not specified",
 "منبع:": "Source:",
 "مشاهدهٔ صفحه در PDF رسمی": "View page in official PDF",
 "فقط منبع Honeywell؛ قابل انتساب به NSP نیست": "Honeywell source only; not attributable to NSP",
 "جهت محتوایی بررسی شده؛ قابلیت فنی نیازمند تأیید": "Content direction reviewed; technical capability still needs confirmation",
 "ایدهٔ پیشنهادی؛ پشتیبانی NSP تأیید نشده": "Proposed idea; NSP support is not confirmed",
 "شعار، انرژی، PMS، نرم‌افزار...": "Slogan, energy, PMS, software…",
 "دریافت منابع PDF پژوهشی": "Research PDF downloads",
 "منبع رسمی": "Official source",
 "صفحه ناشر": "Publisher page",
 "آمادهٔ بررسی و دریافت": "Ready to check and download",
 "PDF موجود در پوشه محلی تأیید شد": "PDF verified in the local folder",
 "این نشانی صفحهٔ ناشر / لینک غیرمستقیم است، نه PDF تأییدشده": "Publisher page or indirect link, not a verified PDF",
 "بازکردن در مرورگر": "Open in browser",
 "بررسی لینک‌ها و دانلود گروهی PDF": "Check links and download PDFs in bulk",
 "جست‌وجوی شرکت یا سکشن": "Search company or section",
 "پیش‌نمایش کل سند": "Preview entire document",
 "چاپ A4 / ذخیره PDF": "Print A4 / Save PDF",
 "ضخامت": "Weight",
 "مقادیر متفاوت": "Mixed values",
 "معمولی": "Regular",
 "ضخیم": "Bold",
 "استایل جدید": "New style",
 "فونت": "Font",
 "اندازه": "Size",
 "مکان": "Position",
 "مکان (px)": "Position (px)",
 "اندازه (px)": "Size (px)",
 "رنگ": "Color",
 "بارگذاری صفحات و آماده‌سازی محیط طراحی": "Loading pages and preparing designer",
 "در حال باز کردن پورتفولیو…": "Opening portfolio…",
 "لیست پروژه‌ها": "Projects",
 "یک پله جلو": "Bring forward",
 "یک پله عقب": "Send backward",
 "حذف انتخاب": "Delete selection",
 "بازکردن گروه": "Ungroup",
 "تکثیر هوشمند": "Smart duplicate",
 "جابه‌جایی افقی (mm؛ مقدار منفی به چپ)": "Horizontal offset (mm, negative moves left)",
 "جابه‌جایی عمودی (mm؛ مقدار منفی به بالا)": "Vertical offset (mm, negative moves up)",
 "چینش و فاصله‌گذاری": "Alignment and spacing",
 "مبنای چینش": "Align relative to",
 "فاصلهٔ دلخواه (mm؛ خالی = توزیع خودکار)": "Custom spacing (mm, blank for automatic distribution)",
 "انتقال انتخاب به لایه": "Move selection to layer",
 "چند لایه": "Multiple layers",
 "Smart Guides و Grid": "Smart Guides and Grid",
 "گام شبکه (mm)": "Grid spacing (mm)",
 "نام لایه": "Layer name",
 "نمایش لایه": "Show layer",
 "عناصر جدید به این لایه افزوده می‌شوند. پنهان‌کردن لایه، وضعیت نمایش مستقل عناصرش را تغییر نمی‌دهد.": "New objects are added to this layer. Hiding the layer does not change the individual visibility of its objects.",
 "ذخیره و بازگشت": "Save and return",
 "واگرد تغییر صفحه": "Undo page change",
 "انجام مجدد": "Redo",
 "ذخیره تغییرات صفحه": "Save page changes",
 "بازگشت بدون ذخیره، این صفحه و صفحات ادامه خودکار آن را به آخرین وضعیت تأییدشده بازمی‌گرداند.": "Returning without saving restores this page and its automatically generated continuation pages to their last confirmed state.",
 "بازگشت بدون ذخیره": "Return without saving",
 "آماده‌سازی، ذخیره و نمایش صفحهٔ جدید": "Prepare, save and display new page",
 "بازگشت به پروژه‌ها": "Back to projects",
 "انتخاب رنگ پس‌زمینهٔ عنصر": "Choose object background color",
 "انتخاب رنگ متن": "Choose text color",
 "برای ویرایش متن، روی نوشتهٔ بوم دوبار کلیک کنید.": "Double-click the text on the canvas to edit it.",
 "متن کامل پس از ثبت در مبدأ محفوظ است. برای ساخت صفحات ادامه، فرمان تقسیم / بازآرایی متن بین صفحات را اجرا کنید.": "The full text stays in the source after saving. To create continuation pages, use Split / reflow text across pages.",
 "متن در کادر جا نمی‌شود. پس از ثبت، برای ساخت صفحات ادامه فرمان تقسیم / بازآرایی متن را اجرا کنید.": "Text does not fit the frame. After saving, use Split / reflow text to create continuation pages.",
 "Tracking فقط روی دنباله‌های لاتین است و اتصال حروف فارسی تغییر نمی‌کند.": "Tracking only affects Latin text. Persian letter joining is unchanged.",
 "گام Baseline در همین کادر (۰ خاموش)": "Baseline step in this text box (0 = off)",
 "فاصلهٔ حروف لاتین (px)": "Latin letter spacing (px)",
 "فاصلهٔ واژه (px)": "Word spacing (px)",
 "افکت‌ها در پیش‌نمایش و مسیر چاپ نیز اعمال می‌شوند؛ PDF باید در ران‌تایم بررسی شود.": "Effects are applied in previews and printing. Check the rendered PDF in the running app.",
 "انتخاب رنگ حاشیه": "Choose border color",
 "رنگ حاشیه": "Border color",
 "ضخامت حاشیه (px)": "Border width (px)",
 "قدرت سایه (%)": "Shadow strength (%)",
 "محو سایه (px)": "Shadow blur (px)",
 "سایه عمودی (px)": "Vertical shadow (px)",
 "سایه افقی (px)": "Horizontal shadow (px)",
 "رنگ پس‌زمینه در قسمت‌های شفاف تصویر و فضای خالی کادر دیده می‌شود.": "The background color shows through transparent areas and empty frame space.",
 "نمایش تصویر در کادر": "Image fit in frame",
 "تعویض از کتابخانه فقط مرجع فایل تصویر را تغییر می‌دهد؛ کادر، Crop، ماسک، سایه، حاشیه و افکت‌ها حفظ می‌شوند. نسبت متفاوت به‌صورت پیش‌فرض کادر را با Fill پر می‌کند.": "Replacing from the library changes only the image file reference. The frame, crop, mask, shadow, border and effects are preserved. An image with a different aspect ratio fills the frame by default.",
 "تعویض تصویر": "Replace image",
 "انتخاب رنگ خط": "Choose line color",
 "ضخامت (px)": "Stroke width (px)",
 "نوع خط": "Line style",
 "استایل پاراگراف · Typography": "Paragraph style · Typography",
 "الگو": "Preset",
 "بدون تغییر الگو": "Keep current preset",
 "زیرنویس": "Caption",
 "تیتر": "Heading",
 "اعمال پاراگراف": "Apply paragraph",
 "فایل پروژه و خروجی": "Files and export",
 "ذخیره و بازکردن پروژه": "Save and open project",
 "بازکردن فایل پروژه": "Open project file",
 "چاپ و PDF": "Print and PDF",
 "پیش‌نمایش سند": "Preview document",
 "ویرایشگر کامپوننت · Component Editor": "Component Editor",
 "نوع پایه": "Base type",
 "نسخه": "Version",
 "وضعیت": "Status",
 "عرض": "Width",
 "ارتفاع": "Height",
 "همه": "All",
 "مرکز عیب‌یابی گرافیک": "Graphics diagnostics",
 "همه (تا ۵۰۰ صفحه)": "All (up to 500 pages)",
 "بررسی": "Check",
 "خروجی گزارش JSON": "Export JSON report",
 "چاپ / ذخیره PDF": "Print / Save PDF",
 "فونت‌های سیستم…": "System fonts…",
 "انتخاب فونت سیستم": "Choose system font",
 "نام خانوادهٔ فونت": "Font family",
 "خواندن فهرست ویندوز در شبکهٔ داخلی": "Read Windows font list on local network",
 "خواندن نام‌ها": "Read names",
 "اعمال فونت": "Apply font",
 "بازخوانی فهرست": "Reload list",
 "انصراف ×": "Cancel ×",
 "عملیات گروه": "Group actions",
 "عملیات گروه‌بندی": "Template group actions",
 "عملیات قالب": "Template actions",
 "＋ زیرگروه جدید": "＋ New subgroup",
 "＋ قالب جدید": "＋ New template",
 "انتقال گروه": "Move group",
 "حذف گروه خالی": "Delete empty group",
 "ویرایش در طراح": "Edit in designer",
 "کپی قالب": "Copy template",
 "انتقال به گروه دیگر": "Move to another group",
 "حذف قالب": "Delete template",
 "صفحهٔ جدید از قالب": "New page from template",
 "اعمال به صفحهٔ فعلی": "Apply to current page",
 "طراحی / ویرایش": "Design / Edit",
 "قالب را بکشید و روی گروه دلخواه یا قالب دیگر رها کنید": "Drag the template onto a group or another template",
 "گروه را برای بازگشت به ریشه روی این سربرگ رها کنید": "Drop a group here to move it to the top level",
 "برای جابه‌جایی گروه و تمام زیرشاخه‌هایش بکشید": "Drag to move this group and all its subgroups",
 "ویرایش قالب؛ برای انتقال بکشید": "Edit template; drag to move it",
 "ورود به صفحه طراحی قالب": "Open template designer",
 "صفحه طراحی": "Design page",
 "قالب خالی — آمادهٔ طراحی": "Blank template — ready to design",
 "جستجو در گروه‌ها و قالب‌ها": "Search groups and templates",
 "＋ گروه اصلی جدید": "＋ New top-level group",
 "ساخت صفحه و ویرایش": "Create and edit page",
 "افزودن به کتابخانه": "Add to library",
 "دریافت JSON": "Download JSON",
 "بارگذاری فایل JSON": "Upload JSON file",
 "درج در صفحه": "Insert on page",
 "وابستگی": "Dependency",
 "کامپوننت کپی شد. در صفحهٔ همین پروژه Ctrl+V بزنید.": "Component copied. Press Ctrl+V on a page in this project.",
 "ابتدا پروژه‌ای را باز کنید و وضعیت انتشار را بررسی کنید.": "Open a project first and check the publish status.",
 "ویرایش تعریف کامپوننت": "Edit component definition",
 "قطع ارتباط کامپوننت": "Detach component",
 "تکثیر کامپوننت": "Duplicate component",
 "حذف کامپوننت": "Delete component",
 "طیف رنگ": "Color gradient",
 "کد رنگ": "Color code",
 "فایل و خروجی ▾": "File and export ▾",
 "فایل و خروجی": "File and export",
 "عملیات پروژه را از منوی زیر انتخاب کنید.": "Choose a project action from the menu below.",
 "ورود ZIP تأیید نشد": "ZIP import failed",
 "خروجی ZIP تأیید نشد": "ZIP export failed",
 "افزودن به پروژه": "Add to project",
 "حذف پوشه": "Delete folder",
 "عملیات پوشه": "Folder actions",
 "عملیات کتابخانه تصاویر": "Image library actions",
 "افزودن زیرپوشه": "Add subfolder",
 "پوشه جدید": "New folder",
 "افزودن تصویر": "Add image",
 "تغییر نام پوشه": "Rename folder",
 "شماره پروژه نامعتبر است.": "Invalid project number.",
 "افزودن تصاویر انتخاب‌شده به این پوشه": "Add selected images to this folder",
 "انتقال تصاویر انتخاب‌شده به این پوشه": "Move selected images to this folder",
 "آلبوم مقصد": "Destination album",
 "انتخاب پوشه...": "Select folder…",
 "افزودن به آلبوم": "Add to album",
 "برداشتن از آلبوم": "Remove from album",
 "بستن ×": "Close ×",
 "لوگوهای هتل‌ها": "Hotel logos",
 "پیش‌بررسی": "Preflight",
 "واگرد کتابخانه خصوصی": "Undo private library change",
 "انجام دوباره کتابخانه خصوصی": "Redo private library change",
 "انصراف و بازگشت به پروژه‌ها": "Cancel and return to projects",
 "سکشن‌های کاتالوگ NSP": "NSP catalog sections",
 "داده‌های مورد نیاز": "Required Data",
 "تصمیم‌های شما": "Your Decisions",
 "پیشنهادهای تحلیلی": "Analytical Suggestions",
 "بارگذاری SECTIONS_STRUCTURE.json": "Load SECTIONS_STRUCTURE.json",
 "خروجی SECTIONS_STRUCTURE.json": "Export SECTIONS_STRUCTURE.json",
 "اطلاعات کامل از SECTIONS_STRUCTURE.json بارگذاری شده است.": "The complete catalog structure was loaded from SECTIONS_STRUCTURE.json.",
 "فهرست پایه آماده است؛ جزئیات از SECTIONS_STRUCTURE.json دریافت می‌شوند.": "The basic list is ready. Loading details from SECTIONS_STRUCTURE.json…",
 "فهرست پایه آماده است. برای دیدن تمام جزئیات، SECTIONS_STRUCTURE.json را وارد کنید.": "The basic list is ready. Import SECTIONS_STRUCTURE.json to see all details.",
 "SECTIONS_STRUCTURE.json از پوشهٔ پروژه بارگذاری شد؛ نمایش جزئیات و خروجی فعال است.": "SECTIONS_STRUCTURE.json was loaded from the project folder. Details and export are available.",
 "بارگذاری خودکار انجام نشد؛ از «بارگذاری SECTIONS_STRUCTURE.json» استفاده کنید.": "Automatic loading failed. Use Load SECTIONS_STRUCTURE.json to select the file.",
 "SECTIONS_STRUCTURE.json از فایل انتخابی بارگذاری شد؛ شناسه‌ها و داده‌ها حفظ شدند.": "The selected SECTIONS_STRUCTURE.json was loaded. Section IDs and data were preserved.",
 "ترتیب جدید در پروژهٔ محلی ثبت و در صف ذخیره قرار گرفت.": "The new catalog order was queued for saving in the local project.",
 "خروجی SECTIONS_STRUCTURE.json با ترتیب جدید آماده شد؛ برای تغییر مخزن، فایل را در GitHub جایگزین کنید.": "SECTIONS_STRUCTURE.json was exported with the current order. Replace the file on GitHub to update the repository.",
 "محتوای JSON معتبر نیست.": "The file is not valid JSON.",
 "تعداد سکشن‌های فایل با استاندارد فعلی تطابق ندارد.": "Section count differs from current standard.",
 "شناسه‌های سکشن تکراری یا ناشناخته‌اند.": "Duplicate or unknown section IDs.",
 "پس از بارگذاری فایل اصلی فعال می‌شود": "Available after loading the original file",
 "در حال ورود پروژه ZIP": "Importing project ZIP",
 "مراحل تکمیل‌شده ورود پروژه": "Completed import stages",
 "پیشرفت مرحله جاری": "Current stage progress",
 "ارسال فایل ZIP به سرور": "Uploading the ZIP to the server",
 "دریافت نتیجه استخراج و CRC سرور": "Receiving the server extraction and CRC results",
 "آماده‌سازی تصاویر": "Preparing images",
 "اعتبارسنجی پروژه و وابستگی‌ها": "Validating the project and its dependencies",
 "آماده‌سازی و تأیید جایگزینی": "Preparing and confirming replacement",
 "کنترل Revision پیش از ثبت": "Checking the revision before saving",
 "ثبت تراکنشی پایگاه داده و بازگشت به فهرست": "Saving in a transaction and returning to the project list",
 "پروژه با موفقیت اضافه شد.": "Project added.",
 "در حال نمایش لیست پروژه‌ها": "Opening the project list",
 "لطفاً تا ثبت نهایی پروژه پنجره برنامه را نبندید.": "Keep this window open until the project is saved.",
 "ردیف‌های اضافه": "Extra rows",
 "تعداد ستون": "Column count",
 "فاصلهٔ عکس‌ها (px)": "Image spacing (px)",
 "ویرایش عکس/Tile شماره": "Edit image / tile number",
 "انتخاب ناحیه Crop": "Choose crop area",
 "ترسیم ماسک دلخواه": "Draw custom mask",
 "حذف برش Crop": "Remove crop",
 "بازنشانی همه ویرایش‌های تصویر": "Reset all image edits",
 "بازنشانی فقط فیلترها": "Reset filters only",
 "برش و ماسک تصویر": "Image crop and mask",
 "فیلترهای غیرمخرب تصویر": "Non-destructive image filters",
 "بزرگ‌نمایی (۱ تا ۸)": "Zoom (1–8)",
 "موقعیت افقی (%)": "Horizontal position (%)",
 "موقعیت عمودی (%)": "Vertical position (%)",
 "Crop و ماسک روی کادر اعمال می‌شوند؛ فایل اصلی کتابخانه تغییر نمی‌کند. برای ویرایش رئوس ماسک، «ترسیم ماسک دلخواه» را باز کنید.": "Crop and mask apply to the frame. The library original stays unchanged. Open Draw custom mask to edit vertices.",
 "روشنایی (%)": "Brightness (%)",
 "کنتراست (%)": "Contrast (%)",
 "اشباع (%)": "Saturation (%)",
 "سیاه و سفید (%)": "Grayscale (%)",
 "سپیا (%)": "Sepia (%)",
 "محو تصویر (px)": "Blur (px)",
 "شارپ‌سازی (%)": "Sharpen (%)",
 "فیلتر هر تصویر و Tile جداگانه ذخیره می‌شود و فایل اصلی تغییر نمی‌کند. PDF را در اجرای واقعی بررسی کنید.": "Filters are saved separately for each image and tile. They don’t alter the original file. Check the final PDF.",
 "چرخش فام (°)": "Hue rotation (°)",
 "Crop X %": "Crop X (%)",
 "Crop Y %": "Crop Y (%)",
 "عرض Crop %": "Crop width (%)",
 "ارتفاع Crop %": "Crop height (%)",
 "لایهٔ Gradient": "Gradient overlay",
 "زاویه (°)": "Angle (°)",
 "+ ایستگاه": "+ Stop",
 "Gradient در محدودهٔ آلفای تصویر و Crop اعمال می‌شود.": "The gradient applies within the image alpha and crop.",
 "ابعاد منبع ثبت نشده؛ Gradient برای این تصویر پیش‌نمایش نمی‌شود.": "Source dimensions are unavailable; the gradient preview is disabled.",
 "اصل (Fit، بدون افکت)": "Original (fit, no effects)",
 "پیشنهاد در کادر": "Proposed result in frame",
 "روی تصویر بکشید تا ناحیهٔ برش تعیین شود؛ دستگیره‌ها اندازه را تغییر می‌دهند.": "Drag on the image to choose the crop area, or resize it with the handles.",
 "رئوس را بکشید یا برای افزودن رأس روی تصویر کلیک کنید. برای رسم شکل جدید «پاک‌کردن نقاط» را بزنید.": "Drag vertices or click the image to add one. Choose Clear points to draw a new shape.",
 "موقعیت %": "Position %",
 "آلفا": "Alpha",
 "Image Editor · رنگ / Gradient و Crop دقیق": "Image editor · Color / gradient and precise crop",
 "دستی": "Manual",
 "خنثی": "Neutral",
 "تک‌رنگ": "Monochrome",
 "گرم": "Warm",
 "واضح": "Sharp",
 "قبل / بعد بدون ذخیره": "Before / after without saving",
 "اعمال غیرمخرب": "Apply non-destructively",
 "محدودهٔ برش باید کاملاً داخل تصویر باشد.": "The crop area must fit entirely inside the image.",
 "زاویهٔ فام باید بین منفی ۱۸۰ و مثبت ۱۸۰ درجه باشد.": "Hue rotation must be between −180° and +180°.",
 "ویرایش ذخیره نشد؛ وضعیت پروژه را بررسی کنید.": "The edit was not saved. Check the project status.",
 "حذف فقط ماسک": "Remove mask only",
 "مقایسهٔ تصویر، بدون ذخیره": "Compare image without saving",
 "افزودن تصاویر": "Add images",
 "Undo کتابخانه": "Undo library change",
 "Redo کتابخانه": "Redo library change",
 "درج جدید": "Insert new",
 "اصل فایل": "Original file",
 "Tile مقصد (از بالا چپ)": "Target tile (from top left)",
 "Crop — انتخاب ناحیه": "Crop — select area",
 "بازنشانی Crop و فیلترها": "Reset crop and filters",
 "تصاویر عمومی": "Public images",
 "افزودن به کتابخانه پروژه": "Add to project library",
 "جست‌وجوی تصاویر": "Search images",
 "ماسک چندضلعی دلخواه": "Custom polygon mask",
 "حذف آخرین رأس": "Remove last vertex",
 "پاک‌کردن نقاط": "Clear points",
 "اعمال ماسک": "Apply mask",
 "کل تصویر": "Entire image",
 "پیش‌بررسی چاپ حرفه‌ای و PDF مرورگر": "Professional print and browser PDF preflight",
 "هدف کیفیت تصویر": "Image quality target",
 "جهت فیزیکی پانچ (داخل خط برش)": "Physical punch side (inside trim)",
 "فاصلهٔ پانچ (میلی‌متر)": "Punch clearance (mm)",
 "بزرگ‌تر کردن برگه با امتداد رنگ تخت": "Extend solid background beyond trim",
 "اضافه‌برش از هر لبه (میلی‌متر)": "Bleed per edge (mm)",
 "خاموش": "Off",
 "پانچ فقط هشدار داخل کادر برش است و پس‌زمینه را سفید نمی‌کند. اضافه‌برش اختیاری فقط رنگ تخت را امتداد می‌دهد و اندازهٔ برگه را بزرگ‌تر می‌کند. چاپ روی ۱۰۰٪ و بدون سربرگ/پابرگ؛ خروجی مرورگر PDF/X و TrimBox/BleedBox تأییدشده نیست.": "Punch clearance only warns inside the trim area; it does not whiten the background. Optional bleed extends only the solid background and enlarges the sheet. Print at 100% with browser headers and footers off; browser output is not certified PDF/X or TrimBox/BleedBox.",
 "خطای قابل‌تشخیصی در این بررسی پیدا نشد. بررسی نتیجه چاپ در نرم‌افزار مقصد همچنان لازم است.": "No detectable issues were found. Check the printed result in the destination application.",
 "چیدمان، اندازه و عناصر صفحه از همان موتور طراح نمایش داده می‌شوند. برای خروجی PDF، مقیاس چاپ را روی ۱۰۰٪ بگذارید و سربرگ و پابرگ مرورگر را خاموش کنید.": "Layout, dimensions and page elements use the same designer engine. For PDF output, print at 100% with browser headers and footers off.",

 "حاشیهٔ امن چاپ (میلی‌متر)": "Safe print margin (mm)",
 "بررسی خطاهای چاپ": "Check print errors",
 "ورود دوباره برای ذخیره": "Sign in again to save",
 "ورود و ادامهٔ ذخیره": "Sign in and resume saving",
 "Show on First Page — نمایش در صفحه اول": "Show on First Page",
 "چینش عمودی": "Vertical alignment",
 "جهت نوشتار": "Text direction",
 "راست": "Right",
 "چپ": "Left",
 "میانه": "Middle",
 "وسط": "Center",
 "بالا": "Top",
 "پایین": "Bottom",
 "تراز دوطرفه": "Justify",
 "چپ به راست": "Left to right",
 "راست به چپ": "Right to left",
 "اندازه فونت (px)": "Font size (px)",
 "رنگ شماره صفحه": "Page number color",
 "شمارهٔ صفحه از ترتیب واقعی صفحات همین پورتفولیو محاسبه می‌شود و در پیش‌نمایش و PDF یکسان است.": "The page number follows portfolio page order and matches preview and PDF.",
 "بازکردن قفل": "Unlock",
 "پنهان": "Hidden",
 "پنهان‌کردن عنصر در این طرح": "Hide element in this design",
 "خط‌کش": "Ruler",
 "منوها": "Menus",
 "پیش‌نمایش PDF همهٔ صفحات": "Preview all pages as PDF",
 "پیش‌نمایش PDF / چاپ": "PDF preview / Print",
 "نمایش نام آبجکت‌ها": "Show object names",
 "تنظیمات بزرگ‌نمایی": "Zoom settings",
 "کپی (Ctrl+C)": "Copy (Ctrl+C)",
 "برش (Ctrl+X)": "Cut (Ctrl+X)",
 "چسباندن (Ctrl+V)": "Paste (Ctrl+V)",
 "حذف (Delete)": "Delete (Delete)",
 "تکثیر (Duplicate)": "Duplicate",
 "چرخش ۹۰ درجه به چپ": "Rotate 90° left",
 "چرخش ۹۰ درجه به راست": "Rotate 90° right",
 "قرینه افقی (Mirror H)": "Mirror horizontally",
 "قرینه عمودی (Mirror V)": "Mirror vertically",
 "انتقال به بالاترین سطح": "Bring to front",
 "انتقال به پایین‌ترین سطح": "Send to back",
 "گروه کردن (Ctrl+G)": "Group (Ctrl+G)",
 "قفل کردن": "Lock",
 "فایل تصویر": "Image file",
 "تصویر انتخاب شده است.": "Image selected.",
 "هنوز تصویری انتخاب نشده است.": "No image selected yet.",
 "انتخاب تصویر": "Choose image",
 "+ متن": "+ Text",
 "+ تصویر": "+ Image",
 "+ مستطیل": "+ Rectangle",
 "+ Region فرزند": "+ Child Region",
 "قفل عنصر": "Lock element",
 "عنوان": "Title",
 "متن صفحه": "Page text",
 "تصویر": "Image",
 "برچسب نمودار": "Chart label",
 "داده نمودار": "Chart data",
 "عنوان پروژه": "Project title",
 "قفل انتخاب": "Lock selection",
 "گروه‌بندی": "Group",
 "جمع‌کردن بلوک": "Collapse block",
 "جمع‌کردن گروه": "Collapse group",
 "قرینهٔ افقی (Mirror H)": "Mirror horizontally",
 "قرینهٔ عمودی (Mirror V)": "Mirror vertically",
 "این پورتفولیو هنوز صفحه‌ای ندارد.": "This portfolio has no pages yet.",
 "برای تغییر ارتفاع بکشید یا دوبار کلیک کنید": "Drag or double-click to resize",
 "+ صفحه": "+ Page",
 "برداشتن سنجاق و جمع‌شدن خودکار": "Unpin and auto-hide",
 "سنجاق‌کردن و بازماندن پنل": "Pin panel",
 "برای جابه‌جایی پنل بکشید — ": "Drag to move panel — ",
 "برای جابه‌جایی پنل بکشید": "Drag to move panel",
 "افزودن Region Block": "Add Region Block",
 "افزودن متن": "Add text",
 "تکثیر نمونه": "Duplicate instance",
 "حذف نمونه": "Delete instance",
 "حذف Region و محتوا": "Delete Region and contents",
 "نام جدید پروژهٔ ورودی": "New name for imported project",
 "ورود با نام جدید": "Import with new name",
 "انصراف ورود ZIP": "Cancel ZIP import",
 "نام معتبر و غیرخالی وارد کنید (حداکثر ۱۶۰ نویسه).": "Enter a valid, non-empty name (up to 160 characters).",
 "این نام قبلاً استفاده شده است؛ نام دیگری برای فایل ورودی بنویسید.": "This name is already in use. Enter a different name for the imported file.",
 "انتقال ویرایشگر به صفحه‌ای که اکنون در دید است": "Move editor to the page in view",
 "پنل‌ها": "Panels",
 "کتابخانه پژوهش": "Research library",
 "حاشیهٔ بالا": "Top margin",
 "حاشیهٔ راست": "Right margin",
 "حاشیهٔ پایین": "Bottom margin",
 "حاشیهٔ چپ": "Left margin",
 "این صفحه قفل است و مقادیر ذخیره‌شدهٔ آن ثابت می‌مانند.": "This page is locked. Saved values remain fixed.",
 "مقادیر «از پیش‌فرض» با منبع به‌روز می‌شوند. تغییر هر گزینه فقط همان ویژگی را اختصاصی می‌کند.": "Inherited values follow the defaults. Editing a setting overrides only that property.",
 "این منبع شناسهٔ هتل ندارد؛ برای شمارش از Count Mode: Projects استفاده کنید.": "This source has no hotel IDs. Select Projects under Count Mode."
};
// These shared editor messages previously had a second, different translation
// in the chrome dictionary. Keep exactly the existing chrome key allowlist,
// but use the canonical editorEnglish wording already used by t().
const sharedEditorControlKeys=[
 "در حال بررسی فونت‌ها و طرح چاپ…",
 "ابتدا ذخیرهٔ پروژه و پیش‌نمایش را تأیید کنید.",
 "گروه معتبر نیست.",
 "نام قالب را وارد کنید.",
 "صفحه یا قالب انتخاب نشده است.",
 "عناصر قالب قبلی جایگزین شوند؟ آبجکت‌های مستقلی که اضافه کرده‌اید حفظ می‌شوند.",
 "برای اشتراک تصویر ابتدا یک پروژه دیگر بسازید.",
 "پروژه مقصد قبلاً مالک مستقل این تصویر است.",
 "نام پوشه باید بین ۱ و ۸۰ کاراکتر باشد.",
 "پوشه‌ای با این نام وجود دارد.",
 "پوشهٔ مبدأ یا مقصد دیگر در محدودهٔ جاری وجود ندارد.",
] as const;
const englishControlDictionary:Record<string,string>={...words,
 ...Object.fromEntries(sharedEditorControlKeys.map(key=>[key,editorEnglish[key]]))
};

const officePersian:Record<string,string>={
 "Display Name": "نام نمایشی",
 "Legal Name": "نام حقوقی",
 "Website": "وب‌سایت",
 "Resize Data Context panel": "تغییر اندازه پنل داده‌ها",
 "Data Contexts": "منابع داده",
 "NSPOffice Connection": "اتصال به آفیس",
 "Office application URL (for example http://localhost:8085 or http://localhost:8085/NSPOffice). Use a dedicated read-only Office account.": "نشانی آفیس را وارد کنید، مانند http://localhost:8085 یا http://localhost:8085/NSPOffice. از حساب اختصاصی با دسترسی فقط خواندنی استفاده کنید.",
 "Server URL": "نشانی سرور",
 "User Name": "نام کاربری",
 "Password": "رمز عبور",
 "Test Connection": "آزمایش اتصال",
 "Reload Settings": "بازخوانی تنظیمات",
 "Save": "ذخیره",
 "Enter password": "رمز عبور را وارد کنید",
 "Saved securely — leave blank to retain": "رمز ذخیره شده است. برای حفظ آن این قسمت را خالی بگذارید",
 "Enter the password for this server and user.": "رمز عبور این سرور و کاربر را وارد کنید.",
 "Enter the password for the new server or user.": "رمز عبور سرور یا کاربر جدید را وارد کنید.",
 "Loading connection settings…": "در حال بارگذاری تنظیمات اتصال…",
 "Connection details changed. Test or save again.": "مشخصات اتصال تغییر کرده است. دوباره آزمایش یا ذخیره کنید.",
 "Testing and saving…": "در حال آزمایش و ذخیره…",
 "Testing…": "در حال آزمایش…",
 "Connected": "متصل",
 "Saved": "ذخیره شد",
 "Test only (not saved)": "فقط آزمایش شد (ذخیره نشده)",
 "Configured": "تنظیم شده",
 "Not Connected": "قطع",
 "Not tested": "آزمایش نشده",
 "OK": "موفق",
 "Unavailable": "در دسترس نیست",
 "Related query API: available": "رابط کوئری مرتبط در دسترس است",
 "Related query API: update or verify Office": "برای کوئری مرتبط، آفیس را بررسی یا به‌روز کنید",
 "Schema and read query verified": "ساختار و خواندن داده تأیید شد",
 "Reload Settings before another save.": "پیش از ذخیره مجدد، تنظیمات را بازخوانی کنید.",
 "Backup / Restore": "پشتیبان‌گیری و بازیابی",
 "Data Query Builder": "کوئری‌ها",
 "Open Data Query Builder": "باز کردن کوئری‌ها",
 "Refresh": "به‌روزرسانی",
 "Set Data Source": "تنظیم منبع داده",
 "Data Context actions": "عملیات منبع داده",
 "Delete": "حذف",
 "Yes": "بله",
 "No": "خیر",
 "Cancel": "انصراف",
 "Export ZIP": "خروجی ZIP",
 "Import": "ورود فایل",
 "Preview": "پیش‌نمایش",
 "Name": "نام",
 "Print": "چاپ",
 "Close": "بستن",
 "Default": "پیش‌فرض",
 "Select": "انتخاب",
 "None": "هیچ‌کدام",
 "All": "همه",
 "clipboard": "کلیپ‌بورد",
 "grapheme": "نویسه",
 "drag target changed": "مقصد کشیدن تغییر کرد",
 "LOCAL_DISK_OPERATION_DISABLED": "LOCAL_DISK_OPERATION_DISABLED عملیات دیسک محلی غیرفعال است",
 "RAW_ONLY": "RAW_ONLY فقط داده خام",
 "bounds": "محدوده",
 "Missing account root.": "محل نمایش حساب پیدا نشد.",
 "Portfolio is already mounted in this container.": "پورتفولیو قبلاً در این محل بارگذاری شده است.",
 "Portfolio requires an empty module container.": "محل بارگذاری پورتفولیو باید خالی باشد.",
 "Invalid assignment.": "انتساب نامعتبر است.",
 "Unknown command variable.": "متغیر فرمان ناشناخته است.",
 "Invalid command.": "فرمان نامعتبر است.",
 "Invalid property.": "ویژگی نامعتبر است.",
 "Unsupported command operator.": "عملگر فرمان پشتیبانی نمی‌شود.",
 "Unsupported unary command.": "فرمان تک‌عملوندی پشتیبانی نمی‌شود.",
 "Unsupported authored assignment operator.": "عملگر انتساب پشتیبانی نمی‌شود.",
 "Unsupported callback parameter.": "پارامتر تابع بازگشتی پشتیبانی نمی‌شود.",
 "Unsupported local binding.": "اتصال محلی پشتیبانی نمی‌شود.",
 "Portfolio requires a same-origin backend base ending in /.": "نشانی پایه سرور باید هم‌مبدأ باشد و با / پایان یابد.",
 "Portfolio module is unmounted.": "ماژول پورتفولیو بسته شده است.",
 "Invalid public resource request.": "درخواست منبع عمومی نامعتبر است.",
 "Portfolio request escaped its backend boundary.": "درخواست پورتفولیو خارج از محدوده سرور است.",
 "String timers are unsupported.": "زمان‌سنج رشته‌ای پشتیبانی نمی‌شود.",
 "Missing Portfolio mount container.": "محل نمایش پورتفولیو یافت نشد.",
 "Missing Portfolio persistence boundary.": "محدوده ذخیره‌سازی پورتفولیو مشخص نیست."
};
const officeDiagnosticLabels:Readonly<Record<string,string>>={
 'Office connection changed; reload the schema or refresh the data snapshot.':'اتصال آفیس تغییر کرده است؛ ساختار را دوباره بارگیری کنید یا نمای داده را تازه کنید.',
 'Office operation exceeded its deadline.':'مهلت عملیات آفیس تمام شد.',
 'Office request cancelled or timed out.':'درخواست آفیس لغو شد یا مهلت آن تمام شد.',
 'Office request queue is full; retry manually.':'صف درخواست‌های آفیس پر است؛ دوباره تلاش کنید.',
 'Office server unreachable; check host, port and IIS':'دسترسی به سرور آفیس ممکن نیست؛ میزبان، پورت و IIS را بررسی کنید',
 'HTTP 401: credentials or session rejected':'HTTP 401: اطلاعات ورود یا نشست پذیرفته نشد',
 'HTTP 403: permission or account access denied':'HTTP 403: دسترسی این حساب مجاز نیست',
 'HTTP 404: check the application URL and Office API version':'HTTP 404: نشانی برنامه و نسخهٔ API آفیس را بررسی کنید',
 'HTTP 429: login rate limit':'HTTP 429: محدودیت تعداد تلاش‌های ورود',
 'Office login timed out; check the server and port.':'مهلت ورود به آفیس تمام شد؛ سرور و پورت را بررسی کنید.',
 'Office connection or response is unavailable.':'اتصال به آفیس یا پاسخ آن در دسترس نیست.',
 'Office connection is not configured.':'اتصال به آفیس تنظیم نشده است.',
 'An Office login was recently rejected. Retry shortly.':'ورود قبلی به آفیس رد شد. کمی صبر کنید و دوباره تلاش کنید.',
 'Unsupported NSPOffice query schema.':'ساختار کوئری NSPOffice پشتیبانی نمی‌شود.',
 'Missing mandatory Office query field.':'فیلد الزامی کوئری آفیس موجود نیست.',
 'Invalid Office filter options.':'گزینه‌های فیلتر آفیس معتبر نیستند.',
 'Invalid Office capabilities.':'اطلاعات ویژگی‌های آفیس معتبر نیست.',
 'schema: invalid or incompatible Office response':'ساختار: پاسخ آفیس نامعتبر یا ناسازگار است',
 'read query: invalid or incompatible Office response':'کوئری خواندن: پاسخ آفیس نامعتبر یا ناسازگار است',
 'schema: timed out':'ساختار: مهلت دریافت پاسخ تمام شد',
 'read query: timed out':'کوئری خواندن: مهلت دریافت پاسخ تمام شد',
};
function officePart(part:string):string{
 if(Object.hasOwn(officeDiagnosticLabels,part))return officeDiagnosticLabels[part];
 const login='Office login: ';
 if(part.startsWith(login))return 'ورود به آفیس: '+officePart(part.slice(login.length));
 const unavailable='Office login and session verified. Query API unavailable: ';
 if(part.startsWith(unavailable))return 'ورود و نشست آفیس تأیید شد، اما API کوئری در دسترس نیست: '+part.slice(unavailable.length).split('; ').map(officePart).join('؛ ');
 const transport=/^Office request failed(?: \(HTTP (\d{3})\))?\.?$/.exec(part);
 if(transport)return 'درخواست آفیس ناموفق بود'+(transport[1]?' (HTTP '+transport[1]+')':'.');
 const probeHttp=/^(schema|read query): HTTP (\d{3})$/.exec(part);
 if(probeHttp)return (probeHttp[1]==='schema'?'ساختار':'کوئری خواندن')+': HTTP '+probeHttp[2];
 const match=/^(projects|persons|companies|Projects|Persons\/Companies): (.*)$/.exec(part);
 if(match){
  const entity:Record<string,string>={projects:'پروژه‌ها',persons:'اشخاص',companies:'شرکت‌ها',Projects:'پروژه‌ها','Persons/Companies':'اشخاص و شرکت‌ها'};
  return entity[match[1]]+': '+officePart(match[2]);
 }
 if(Object.hasOwn(officePersian,part))return officePersian[part];
 return Object.hasOwn(editorPersian,part)?editorPersian[part]:part;
}
export function officeText(value:string){
 return english?t(value):value.split(' · ').map(officePart).join(' · ');
}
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
const dataControlNamesFa:Readonly<Record<string,string>>={'Hotel Logos':'نشان هتل‌ها','System Logos':'نشان سیستم‌ها','Hotel Context':'زمینهٔ هتل'};
export function systemDataControlDisplay(name:string,en=english){
 return en||!Object.hasOwn(dataControlNamesFa,name)?name:dataControlNamesFa[name];
}
// These formatters accept user names as literal parameters, never dictionary keys.
export function projectFormText(kind:'portfolio-export'|'portfolio-import',data:{projectName:string;portfolioName:string;pageCount?:number;privateImageCount?:number;publicImageCount?:number;componentCount?:number},en=english):string|undefined{
 if(!en)return undefined;
 if(kind==='portfolio-import')return 'Add portfolio “'+(data.portfolioName||'Unnamed portfolio')+'” to project “'+data.projectName+'”?';
 if(kind!=='portfolio-export')return undefined;
 return [
  'Portfolio export preview','',
  'Project: '+data.projectName,'Portfolio: '+data.portfolioName,
  'Pages: '+data.pageCount,'Required private images: '+data.privateImageCount,
  'Required public images: '+data.publicImageCount,'Required components: '+data.componentCount,'',
  'Only this portfolio and its referenced images, with their original data, will be included.',
  'Other projects, portfolios, unrelated libraries and backups will not be included.','',
  'Create the JSON file with this scope?'
 ].join('\n');
}
// Keep authored copy and template targets separate from user-provided text.
export function templateWorkflowText(kind:'new-name'|'copy-name'|'apply'|'choose-group'|'move-group'|'delete'|'new-folder'|'move-folder'|'delete-folder'|'folder-root'|'group-default-name',data:{ordinal?:number;name?:string;page?:string;portfolio?:string;groups?:readonly string[]}):string|undefined{
 if(!english)return undefined;
 switch(kind){
  case 'new-name':return 'New template '+data.ordinal;
  case 'copy-name':return (data.name??'')+' (copy)';
  case 'apply':return 'Apply template “'+(data.name??'')+'” to page “'+(data.page||'Untitled')+'” in portfolio “'+(data.portfolio||'Unknown')+'”?\nIndependent objects on the page will be kept.';
  case 'delete':return 'Delete template “'+(data.name??'')+'”?';
  case 'new-folder':return data.name!==undefined?'Name of the new subgroup under “'+data.name+'”:':'Name of the new top-level group:';
  case 'folder-root':return 'Template groups (root)';
  case 'group-default-name':return 'New group '+data.ordinal;
  case 'move-folder':return 'Move group “'+(data.name??'')+'” under which group?\n'+(data.groups??[]).map((name,i)=>(i+1)+' — '+name).join('\n');
  case 'delete-folder':return 'Delete empty group “'+(data.name??'')+'”?';
  case 'move-group':
  case 'choose-group':return (kind==='move-group'?'Move the template to which group?':'Which group should contain the template?')+'\n'+(data.groups??[]).map((name,i)=>(i+1)+' — '+name).join('\n');
 }
}
const systemMessageNotices=new Set<string>();
// For fixed application messages only. The ID is authored, never user text.
export function systemChromeText(id:string,translation:{en?:string;fa?:string},englishFallback:string){
 const locale=english?'en':'fa';
 const label=translation[locale];
 if(label?.trim())return label;
 const diagnostic=locale+':'+id;
 if(!systemMessageNotices.has(diagnostic)){
  systemMessageNotices.add(diagnostic);
  console.warn('[Portfolio i18n] Missing system message',diagnostic);
 }
 return englishFallback;
}
// The count is authored from the portfolio model, not parsed from visible text.
function projectUnitCount(raw:string|null|undefined,unit:'page'|'portfolio'){
 if(raw==null||!/^(0|[1-9]\d*)$/.test(raw))return undefined;
 const count=Number(raw);
 if(!Number.isSafeInteger(count))return undefined;
 if(!english)return `${count} ${unit==='page'?'صفحه':'پورتفولیو'}`;
 const label=unit==='page'?(count===1?'page':'pages'):(count===1?'portfolio':'portfolios');
 return `${count} ${label}`;
}
export function portfolioPageCount(raw:string|undefined){return projectUnitCount(raw,'page');}
export function projectPortfolioCount(raw:string|null|undefined){return projectUnitCount(raw,'portfolio');}
// Legacy SVG import reports a fixed operation and a parser reason in one
// toast. Localize that envelope and its known reasons, never arbitrary payloads.
const svgImportErrorPrefix='Import SVG انجام نشد: ';
const svgImportReasons:Readonly<Record<string,string>>={
 'ساختار فایل SVG معتبر نیست.':'The SVG file is not well-formed.',
 'فایل SVG بیش از حد بزرگ یا دارای declaration ناامن است.':'The SVG file is too large or contains an unsafe declaration.',
 'پیچیدگی SVG از سقف پشتیبانی عبور کرده است.':'The SVG exceeds the supported complexity.',
 'هیچ شکل برداری پشتیبانی‌شده در فایل وجود ندارد.':'The file contains no supported vector shapes.',
};
const svgReasonPrefixes:ReadonlyArray<readonly [string,string]>=[
 ['SVG شامل قابلیت‌های پشتیبانی‌نشده است: ','The SVG contains unsupported features: '],
 ['عدد SVG پشتیبانی نمی‌شود: ','Unsupported SVG number: '],
 ['رنگ یا paint SVG پشتیبانی نمی‌شود: ','Unsupported SVG color or paint: '],
 ['ویژگی SVG پشتیبانی نمی‌شود: ','Unsupported SVG attribute: '],
];
// Explicit inspector captions are system-owned; option labels, IDs and document content are not.
export function hotelPropertyCaption(value:string,en=isEnglish()){
 if(value==='Hotel Context')return en?'Hotel Context':'زمینه هتل';
 if(value==='Bullet')return en?'Bullet':'نشانهٔ فهرست';
 if(value==='نمایش ستاره')return en?'Star display':value;
 return t(value);
}
// Group inspector captions/options are system chrome. Keep values and user
// authored style/font names untouched, including text that resembles a label.
const multiFieldEnglish:Readonly<Record<string,string>>={
 name:'Element name',x:'Left (px)',y:'Top (px)',w:'Width (px)',h:'Height (px)',aspectRatioLocked:'Lock aspect ratio',
 rotation:'Rotation (degrees)',flipH:'Flip horizontally',flipV:'Flip vertically',transformPivot:'Rotation origin',
 styleId:'Central text style',fontFamily:'Font',fontWeight:'Text weight',fontStyle:'Text style',colorSource:'Text color source',
 direction:'Text direction',verticalAlign:'Vertical alignment',wordSpacing:'Word spacing (px)',latinTracking:'Latin tracking (px)',baselineStep:'Baseline step (px)',
 fontSize:'Font size (px)',color:'Text color',textAlign:'Horizontal alignment',background:'Element background',
 transparentBackground:'Transparent background',opacity:'Opacity (%)',shadowX:'Horizontal shadow (px)',shadowY:'Vertical shadow (px)',
 shadowBlur:'Shadow blur (px)',shadowStrength:'Shadow strength (%)',borderWidth:'Border width (px)',borderColor:'Border color',cornerRadius:'Corner radius (px)',
 strokeColor:'Stroke color',strokeWidth:'Stroke width (px)',strokeStyle:'Stroke style',objectFit:'Image fit',showOnFirstPage:'Show on first page',
 blockResizeMode:'Region Block resize',pathFill:'Fill',pathStroke:'Stroke',vectorClipEnabled:'Preserve vector clip'
};
export function multiPropertyCaption(key:string,source:string,en=isEnglish()){
 return en&&Object.hasOwn(multiFieldEnglish,key)?multiFieldEnglish[key]:source;
}
const multiOptionEnglish:Readonly<Record<string,Readonly<Record<string,string>>>>={
 fontWeight:{normal:'Regular',bold:'Bold'},fontStyle:{normal:'Regular',italic:'Italic'},
 colorSource:{template:'Page text color',custom:'Local text color'},direction:{ltr:'Left to right',rtl:'Right to left'},
 verticalAlign:{top:'Top',middle:'Middle',bottom:'Bottom'},textAlign:{left:'Left',right:'Right',center:'Center',justify:'Justify'},
 transformPivot:{center:'Center','top-left':'Top left','top-center':'Top center','top-right':'Top right','middle-left':'Middle left','middle-right':'Middle right','bottom-left':'Bottom left','bottom-center':'Bottom center','bottom-right':'Bottom right'},
 strokeStyle:{solid:'Solid',dashed:'Dashed',dotted:'Dotted'},objectFit:{contain:'Fit',cover:'Fill frame',fill:'Stretch',none:'Original size'},
 blockResizeMode:{frame:'Frame only',proportional:'Scale frame and members'}
};
const multiBooleanKeys=new Set(['aspectRatioLocked','flipH','flipV','transparentBackground','showOnFirstPage','pathFill','pathStroke','vectorClipEnabled']);
export function multiPropertyOptionLabel(key:string,value:string,source:string,en=isEnglish()){
 if(!en)return source;
 if(value==='__mixed__')return 'Mixed values';
 if(key==='fontFamily'){
  if(value!=='')return source;
  const pageFont=/^از صفحه \((.+)\)$/.exec(source);
  return pageFont?'From page ('+pageFont[1]+')':source;
 }
 if(key==='styleId')return value===''?'No style':source;
 if(multiBooleanKeys.has(key))return value==='true'?'Yes':value==='false'?'No':source;
 const labels=multiOptionEnglish[key];
 return labels&&Object.hasOwn(labels,value)?labels[value]:source;
}
export function t(value:string){
 if(typeof value!=='string')return value;
 const mutationMessage=storageMutationMessage(value,english);
 if(mutationMessage!==undefined)return mutationMessage;
 // The import rollback and deferred storage alert wrap a structured receipt.
 // Localize only the exact known presentation prefix, never arbitrary project
 // data or the raw receipt used by the storage journal.
 const rejectedImport='ورود پروژه انجام نشد: ورود ثبت نشد؛ وضعیت قبلی بازگردانده شد. ';
 const unconfirmedSave='ذخیره تأیید نشد؛ حتی با موفقیت ذخیره‌های دیگر، این تغییر هنوز ثبت نشده است. در صورت تعارض نسخه، داده فعلی را به صورت JSON ذخیره و دوباره بارگذاری کنید.\n';
 if(value.startsWith(rejectedImport)){
  return (english?'Project import failed: the import was not saved; the previous state was restored. ':rejectedImport)+storageDiagnosticText(value.slice(rejectedImport.length),english);
 }
 if(value.startsWith(unconfirmedSave)){
  return (english?'Save unconfirmed. Other successful saves do not confirm this change. If the revision conflicts, export your current data as JSON and reload.\n':unconfirmedSave)+storageDiagnosticText(value.slice(unconfirmedSave.length),english);
 }
 // Scene-order import diagnostics are composed from a fixed validator label
 // and a fixed reason. Translate the whole known diagnostic before generic
 // prefix handling; leave unknown diagnostics and authored data untouched.
 const sceneOrderError=/^(ورود پروژه انجام نشد: )?(صفحه|قالب صفحه)؛ (ترتیب|ترتیب ثابت) (شناسهٔ ترکیبی معتبر ندارد\.|مبدأ معتبر ندارد\.|شناسه معتبر ندارد\.|باید فهرست باشد\.|شناسهٔ تکراری دارد\.)$/.exec(value);
 if(english&&sceneOrderError){
  const [,prefix,scope,order,reason]=sceneOrderError;
  const reasons:Readonly<Record<string,string>>={
   'شناسهٔ ترکیبی معتبر ندارد.':'contains an invalid composite identifier.',
   'مبدأ معتبر ندارد.':'contains an invalid origin.',
   'شناسه معتبر ندارد.':'contains an invalid identifier.',
   'باید فهرست باشد.':'must be a list.',
   'شناسهٔ تکراری دارد.':'contains a duplicate identifier.',
  };
  return (prefix?'Project import failed: ':'')+(scope==='صفحه'?'Page':'Page template')+' '+(order==='ترتیب ثابت'?'frozen order':'order')+' '+reasons[reason];
 }
 const portfolioImportFailure='ورود یا نمایش پورتفولیو کامل نشد؛ وضعیت ذخیره و مقصد را بررسی کنید.\n';
 if(english&&value.startsWith(portfolioImportFailure)){
  const detail=value.slice(portfolioImportFailure.length);
  const known=Object.hasOwn(editorEnglish,detail)?editorEnglish[detail as keyof typeof editorEnglish]:detail;
  return 'Could not import or display the portfolio. Check the save status and destination.\n'+known;
 }
 const warnings=/^(\d+) هشدار پیش‌بررسی چاپ شناسایی شد\. با این وضعیت چاپ ادامه پیدا کند؟$/.exec(value);
 if(warnings){
  const count=warnings[1];
  if(!english)return new Intl.NumberFormat('fa').format(Number(count))+' هشدار پیش‌بررسی چاپ شناسایی شد. با این وضعیت چاپ ادامه پیدا کند؟';
  return count+(count==='1'?' print preflight warning.':' print preflight warnings.')+' Continue printing?';
 }
 if(value.startsWith(svgImportErrorPrefix)){
  const reason=value.slice(svgImportErrorPrefix.length);
  if(!english)return 'ورود فایل SVG انجام نشد: '+reason;
  const prefix=svgReasonPrefixes.find(([source])=>reason.startsWith(source));
  const detail=Object.hasOwn(svgImportReasons,reason)?svgImportReasons[reason]:
    Object.hasOwn(editorEnglish,reason)?editorEnglish[reason as keyof typeof editorEnglish]:
    prefix?prefix[1]+reason.slice(prefix[0].length):reason;
  return 'Could not import SVG: '+detail;
 }
 const deleteImages=/^(\d+) تصویر انتخاب‌شده حذف شود\؟ تصاویر در حال استفاده حفظ می‌شوند\.$/.exec(value);
 if(deleteImages){
  const count=deleteImages[1];
  if(!english)return new Intl.NumberFormat('fa').format(Number(count))+' تصویر انتخاب‌شده حذف شود؟ تصاویر در حال استفاده حفظ می‌شوند.';
  return 'Delete '+count+(count==='1'?' selected image?':' selected images?')+' Images in use will be kept.';
 }
 const resetImageCounts=/^کتابخانه تصاویر عمومی و خصوصی پروژه فعلی و همه آلبوم‌های آنها ریست شوند\؟\n(\d+) تصویر خصوصی بدون وابستگی حذف و (\d+) تصویر \(تمام تصاویر عمومی و تصاویر خصوصی وابسته\) به‌صورت مخفی نگهداری می‌شوند\. فایل‌های اصلی روی دیسک و تصاویر خصوصی سایر پروژه‌ها حذف نمی‌شوند\.$/.exec(value);
 if(resetImageCounts){
  const [,removed,hidden]=resetImageCounts;
  if(!english){
   const count=new Intl.NumberFormat('fa');
   return 'کتابخانه تصاویر عمومی و خصوصی پروژه فعلی و همه آلبوم‌های آنها ریست شوند؟\n'+count.format(Number(removed))+' تصویر خصوصی بدون وابستگی حذف و '+count.format(Number(hidden))+' تصویر (تمام تصاویر عمومی و تصاویر خصوصی وابسته) به‌صورت مخفی نگهداری می‌شوند. فایل‌های اصلی روی دیسک و تصاویر خصوصی سایر پروژه‌ها حذف نمی‌شوند.';
  }
  return 'Reset the public library, the current project’s private images, and their albums?\n'+removed+' unreferenced private '+(removed==='1'?'image':'images')+' will be removed. '+hidden+' public or referenced private '+(hidden==='1'?'image':'images')+' will be kept but hidden. Original files and other projects’ private images won’t be deleted.';
 }
 const styleMetric=/^این استایل در (\d+) صفحهٔ دارای جریان در پروژهٔ باز استفاده می‌شود\. صفحات ادامه خودکار تغییر نمی‌کنند؛ پس از ذخیره فقط موارد قابل‌ویرایش را از طراح بازآرایی کنید\. تغییر استایل ثبت شود؟$/.exec(value);
 if(styleMetric){
  if(!english)return value.replace(styleMetric[1],new Intl.NumberFormat('fa').format(Number(styleMetric[1])));
  return 'This style is used on '+styleMetric[1]+(styleMetric[1]==='1'?' page':' pages')+' with flowing text in the open project. Continuation pages will not update automatically. After saving, reflow only the editable pages in Designer. Save this change?';
 }
 if(!english){
  if(value==='کتابخانه تحقیق Work')return 'کتابخانه پژوهش';
  if(value==='حذف Region و محتوا')return 'حذف ناحیه و محتوا';
  if(Object.hasOwn(editorPersian,value))return editorPersian[value];
  if(Object.hasOwn(officePersian,value))return officePersian[value];
  if(value==='Remove default Page Number from this portfolio?')return 'شماره صفحه پیش‌فرض این پورتفولیو حذف شود؟';
  if(value.startsWith('Delete ')&&value.endsWith('?'))return '«'+value.slice(7,-1)+'» حذف شود؟';
  return value;
 }
 if(Object.hasOwn(editorEnglish,value))return editorEnglish[value];
 if(Object.hasOwn(words,value))return words[value];
 const componentDelete=/^کامپوننت «([\s\S]*)»(?: و (\d+) نسخهٔ آرشیوی آن)? حذف شود؟ قبل از حذف نسخه‌های آرشیو خروجی پروژه بگیرید\.$/.exec(value);
 if(componentDelete){
  const [ , name, archived]=componentDelete;
  return 'Delete component “'+name+'”'+(archived?' and '+archived+(archived==='1'?' archived version':' archived versions'):'')+'? Export the project before deleting archived versions.';
 }

 const localPdfScan=/^(\d+) فایل PDF معتبر از پوشهٔ انتخاب‌شده به منابع تحقیق متصل شد\. فایل‌ها کپی یا آپلود نشدند\.$/.exec(value);
 if(localPdfScan)return localPdfScan[1]+(localPdfScan[1]==='1'?' valid PDF was':' valid PDFs were')+' linked from the selected folder to research materials. Files were not copied or uploaded.';
 const localPdfRow=/^PDF معتبر در پوشه انتخاب‌شده \(([\s\S]*)\)$/.exec(value);
 if(localPdfRow)return 'Verified PDF in selected folder ('+localPdfRow[1]+')';
 const workDownloads=/^PDF تأییدشده در پوشه: (\d+) \| تحویل مرورگر \(تأییدنشده\): (\d+) \| محدودیت CORS: (\d+) \| خطا: (\d+) \| بررسی‌نشده: (\d+) \| صفحات ناشر: (\d+)(?: \| در حال دریافت: (\d+))?(?: \| متوقف: (\d+))?(?: \| بازشده در مرورگر: (\d+))?$/.exec(value);
 if(workDownloads){
  const labels=['Verified in folder','Handed to browser (unverified)','Blocked by CORS','Errors','Pending','Publisher pages','Downloading','Stopped','Opened in browser'];
  return labels.flatMap((label,i)=>workDownloads[i+1]===undefined?[]:[label+': '+workDownloads[i+1]]).join(' · ');
 }
 const styleRef=/^این استایل هنوز به (\d+) متن متصل است\.$/.exec(value);
 if(styleRef)return 'This style is still linked to '+styleRef[1]+(styleRef[1]==='1'?' text object.':' text objects.');
 const styleReflow=/^بازآرایی (\d+) جریان متن فقط در پورتفولیوی «([\s\S]*)» انجام شود؟ در اولین تعارض یا قفل، عملیات متوقف می‌شود\. هر جریان تاریخچهٔ مستقل خود را دارد\.$/.exec(value);
 if(styleReflow)return 'Reflow '+styleReflow[1]+' text '+(styleReflow[1]==='1'?'flow':'flows')+' only in portfolio “'+styleReflow[2]+'”? The first conflict or lock stops the operation. Each flow has its own history.';
 const stylePages=/^بازآرایی (\d+) صفحه در همهٔ پورتفولیوهای پروژهٔ باز؟ صفحات قفل‌شده، نامطمئن یا دارای سرریز ثبت نمی‌شوند\.$/.exec(value);
 if(stylePages)return 'Reflow '+stylePages[1]+(stylePages[1]==='1'?' page':' pages')+' across the open project? Locked pages, pages with uncertain results, and pages with overflow will not be saved.';
 const styleSaved=/^تأیید ذخیره: (\d+)؛ بدون تغییر: (\d+)؛ مسدود: (\d+)؛ ذخیره نامطمئن: (\d+)؛ بررسی‌نشده: (\d+)$/.exec(value);
 if(styleSaved)return 'Saved: '+styleSaved[1]+' · Unchanged: '+styleSaved[2]+' · Blocked: '+styleSaved[3]+' · Save unconfirmed: '+styleSaved[4]+' · Not checked: '+styleSaved[5];
 const styleFlowReport=/^بازآرایی تأییدشده: (\d+)؛ تغییرکرده یا رفع‌شده از قبل: (\d+)(?:؛ موارد هنوز نیازمند بررسی: (\d+))?؛ (عملیات متوقف شد|پایان عملیات)\.$/.exec(value);
 if(styleFlowReport)return 'Reflow confirmed: '+styleFlowReport[1]+' · Changed or already resolved: '+styleFlowReport[2]+(styleFlowReport[3]===undefined?'':' · Needs review: '+styleFlowReport[3])+'. '+(styleFlowReport[4]==='عملیات متوقف شد'?'Operation stopped.':'Operation complete.');
 const shareDestination='شماره پروژه مقصد را انتخاب کنید:\n';
 if(value.startsWith(shareDestination))return 'Choose the destination project number:\n'+value.slice(shareDestination.length);
 const field=/^(پروژه‌ها|اشخاص|شرکت‌ها)(: فیلد (?:مرتب‌سازی|شرط) موجود نیست: )(.+)$/.exec(value);
 if(field)return words[field[1]]+words[field[2]]+field[3];
 const op=/^عملگر (.+) برای (.+) در دسترس نیست\.$/.exec(value);
 if(op)return 'Operator '+op[1]+' is unavailable for '+op[2]+'.';

 const integer=/^عدد صحیح وارد کنید برای (.+)\.$/.exec(value);
 if(integer)return 'Enter an integer for '+(Object.hasOwn(englishControlDictionary,integer[1])?englishControlDictionary[integer[1]]:integer[1])+'.';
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
const pickerEnglish:Readonly<Record<string,string>>={
 'انتخاب فونت سیستم':'Choose a system font',
 'نام خانوادهٔ فونت':'Font family name',
 'مثلاً Vazirmatn':'e.g. Vazirmatn',
 'فهرست خانواده‌های فونت':'Font families',
 'فناوری هتلداری · نمونه‌کارها ۱۲۳ · NSP':'Hospitality technology · Portfolio 123 · NSP',
 'خواندن فهرست ویندوز در شبکهٔ داخلی':'Import a Windows font list on the local network',
 'این دستور را در Windows PowerShell روی همان کامپیوتر اجرا کنید. نام فونت‌ها کپی می‌شود. فهرست را اینجا بچسبانید.':'Run the command in Windows PowerShell on that computer. It copies the font names; paste the list here.',
 'دستور PowerShell برای کپی نام فونت‌ها':'PowerShell command to copy font names',
 'نام فونت‌ها، هر خانواده در یک سطر':'Font names, one family per line',
 'خواندن نام‌ها':'Import names',
 'اعمال فونت':'Apply font',
 'بازخوانی فهرست':'Refresh font list',
 'مرورگر فهرست کامل را در اختیار نگذاشت. نام فونت نصب‌شده را وارد کنید یا فهرست ویندوز را بخوانید.':'The browser did not provide the full list. Type an installed font name or import your Windows font list.',
 'در فهرست واردشده نام فونتی پیدا نشد.':'No font names were found in the pasted list.',
 'نام یک خانوادهٔ فونت را وارد کنید.':'Enter a font family name.',
};
const messagePrefixes=Object.keys(words).filter(k=>k.endsWith(': '));
const prompts=[
 ['پروژه «','» و صفحات آن از پایگاه داده حذف شوند؟ بکاپ‌ها و فایل‌های Asset مشترک حفظ می‌شوند.','Delete project “','” and its pages from the database? Shared asset files and backups will be kept.'],
 ['استایل «','» حذف شود؟','Delete style “','”?'],
 ['پروژه «','» و تمام پورتفولیوها، تصاویر و صفحات آن حذف شوند؟ این عمل قابل بازگشت نیست. ابتدا خروجی JSON بگیرید.','Delete project “','” and all its portfolios, images and pages? This cannot be undone. Export JSON first.'],
 ['پروژه «','» در برنامه وجود دارد. نسخه فایل جایگزین شود؟ تغییرات و منابع خصوصی پروژه فعلی جایگزین خواهند شد.','Project “','” already exists. Replace it with the file version? This will overwrite current changes and private resources.'],
 ['پورتفولیو «','» و صفحات آن حذف شوند؟','Delete portfolio “','” and its pages?'],
 ['آلبوم «','» حذف شود؟ هیچ تصویر یا مالکیتی حذف نمی‌شود.','Delete album “','”? Images and ownership will be preserved.'],
 ['آلبوم «','» حذف شود؟ تصاویر داخل آلبوم باقی می‌مانند.','Delete album “','”? Images will be preserved.'],
 ['پوشه «','» حذف شود؟ تصاویر داخل آن حذف نمی‌شوند.','Delete folder “','”? Its images will be preserved.']
];
const faControls:Record<string,string>={
 "Map": "نقشه",
 "Map Background Color": "رنگ پس‌زمینه نقشه",
 "Region Fill Color": "رنگ ناحیه",
 "Province Border Color": "رنگ مرز استان",
 "Province Border Width": "ضخامت مرز استان",
 "Selected Region Color": "رنگ ناحیه انتخابی",
 "Show Province Borders": "نمایش مرز استان‌ها",
 "Show Province Names": "نمایش نام استان‌ها",
 "Show City Names": "نمایش نام شهرها",
 "Show Legend": "نمایش راهنما",
 "Legend Style": "سبک راهنما",
 "Legend Position": "موقعیت راهنما",
 "Legend Font Size": "اندازه قلم راهنما",
 "Legend Background": "پس‌زمینه راهنما",
 "Legend Text Color": "رنگ متن راهنما",
 "Fit Map": "نمایش کل نقشه",
 "Map Padding": "حاشیه نقشه",
 "Labels": "برچسب‌ها",
 "Label Language": "زبان برچسب",
 "Label Font Family": "قلم برچسب",
 "Label Font Size": "اندازه قلم برچسب",
 "Label Color": "رنگ برچسب",
 "Province Label Font Size": "اندازه قلم استان",
 "City Label Font Size": "اندازه قلم شهر",
 "Label Offset X": "جابجایی افقی برچسب",
 "Label Offset Y": "جابجایی عمودی برچسب",
 "Avoid Label Overlap": "جلوگیری از هم‌پوشانی برچسب‌ها",
 "Markers": "نشانگرها",
 "Show Markers": "نمایش نشانگرها",
 "Marker Style": "سبک نشانگر",
 "Marker Color": "رنگ نشانگر",
 "Marker Border Color": "رنگ حاشیه نشانگر",
 "Marker Size": "اندازه نشانگر",
 "Marker Opacity": "شفافیت نشانگر",
 "Show Hotel Count": "نمایش تعداد هتل‌ها",
 "Count Position": "موقعیت تعداد",
 "Count Font Size": "اندازه قلم تعداد",
 "Count Text Color": "رنگ متن تعداد",
 "Data": "داده‌ها",
 "Group By": "گروه‌بندی بر اساس",
 "Count Mode": "روش شمارش",
 "Show Empty Regions": "نمایش نواحی خالی",
 "Province": "استان",
 "Country": "کشور",
 "Persian": "فارسی",
 "English": "انگلیسی",
 "Cluster Markers": "گروه‌بندی نشانگرها",
 "Cluster Radius": "شعاع گروه‌بندی",
 "Refresh": "به‌روزرسانی",
 "Last Loaded: ": "آخرین بارگذاری: ",
 "Website URL": "نشانی وب‌سایت",
 "Display Text": "متن نمایشی",
 "Show Globe Icon": "نمایش نماد کره زمین",
 "Show WWW": "نمایش WWW",
 "Globe Icon Position": "محل نماد کره زمین",
 "Font Family": "قلم",
 "Font Size": "اندازه قلم",
 "Font Color": "رنگ قلم",
 "Icon Color": "رنگ نماد",
 "Icon Size": "اندازه نماد",
 "Icon/Text Spacing": "فاصله نماد و متن",
 "Text Alignment": "تراز متن",
 "Opacity": "شفافیت",
 "Color": "رنگ",
 "Hotel name": "نام هتل",
 "Stars": "ستاره‌ها",
 "Year": "سال",
 "City": "شهر",
 "Coordinates": "مختصات",
 "Description": "توضیحات",
 "Implemented systems": "سیستم‌های اجراشده",
 "Photo not available in snapshot": "تصویر در نسخه ذخیره‌شده موجود نیست",
 "Records with missing fields: ": "رکوردهای دارای فیلد ناقص: ",
 "Snapshot record field gaps": "فیلدهای ناقص نسخه ذخیره‌شده",
 "Show more records": "نمایش رکوردهای بیشتر",
 "Record ": "رکورد ",
 "Saved Query": "کوئری ذخیره‌شده",
 "Legacy Resume Profile": "پروفایل رزومه قدیمی",
 "Source": "منبع",
 "Resume Profile": "پروفایل رزومه",
 "Mode": "حالت",
 "Data Query Builder": "کوئری‌ها",
 "Reload Legacy Profiles": "بازخوانی پروفایل‌های قدیمی",
 "Load Data": "بارگذاری داده‌ها",
 "Load Images": "بارگذاری تصاویر",
 "Cancel Image Load": "لغو بارگذاری تصاویر",
 "Cancel Refresh": "لغو به‌روزرسانی",
 "Not Connected": "قطع",
 "Status": "وضعیت",
 "Last Successful Sync": "آخرین همگام‌سازی موفق",
 "Record Count": "تعداد رکوردها",
 "Images: ": "تصاویر: ",
 "Data Source: Image Library (local)": "منبع داده: کتابخانه تصاویر محلی",
 "Image Source": "منبع تصویر",
 "Image Library": "کتابخانه تصاویر",
 "Data Control": "کنترل داده",
 "Logo": "نشان",
 "Variant": "گونه",
 "واگرد — Undo (Ctrl+Z)": "واگرد (Ctrl+Z)",
 "انجام دوباره — Redo (Ctrl+Y)": "انجام دوباره (Ctrl+Y)",
 "نمایش کامل — Fit": "نمایش کامل",
 "کشیده — Stretch": "کشیده",
 "مقیاس اصلی — Center": "مقیاس اصلی",
 "پرکردن کادر — Fill": "پرکردن کادر",
 "Import SVG": "ورود فایل SVG",
 "Auto Layout · Region": "چیدمان خودکار ناحیه",
 "Static — saved snapshot": "ثابت — نسخه ذخیره‌شده",
 "Live — refresh on open/source change": "زنده — به‌روزرسانی هنگام باز کردن یا تغییر منبع",
 "— Not Connected —": "— بدون اتصال —",
 "Bullet": "نشانه فهرست",
 "Icon": "نماد",
 "Icon + Text": "نماد و متن",
 "RTL": "راست به چپ",
 "LTR": "چپ به راست",
 "Crop X": "مختصات افقی برش",
 "Crop Y": "مختصات عمودی برش",
 "Crop Width": "عرض برش",
 "Crop Height": "ارتفاع برش",
 "large": "بزرگ",
 "small": "کوچک",
 "square": "مربع",
 "rectangle": "مستطیل",
 "compact": "فشرده",
 "boxed": "کادردار",
 "pin": "سنجاق",
 "dot": "نقطه",
 "circle": "دایره",
 "inside": "داخل",
 "beside": "کنار",
 "city": "شهر",
 "province": "استان",
 "country": "کشور",
 "hotels": "هتل‌ها",
 "projects": "پروژه‌ها",
 "Country Border Color": "رنگ مرز کشور",
 "Country Border Width": "ضخامت مرز کشور",
 "Show Country Borders": "نمایش مرز کشور‌ها",
 "Show Country Names": "نمایش نام کشور‌ها",
 "Country Label Font Size": "اندازه قلم کشور",
 "Loading": "در حال بارگذاری",
 "Loaded": "بارگذاری شد",
 "Failed": "ناموفق",
 "Cached — source changed": "نسخه قبلی — منبع تغییر کرد",
 "Cached — refresh failed": "نسخه قبلی — به‌روزرسانی ناموفق بود",
 "Image load cancelled · saved changes retained": "بارگذاری تصاویر لغو شد؛ تغییرات ذخیره‌شده حفظ شد",
 "Images partially updated · saved changes retained": "بخشی از تصاویر به‌روز شد؛ تغییرات ذخیره‌شده حفظ شد",
 "Image load failed · no project image entries updated": "بارگذاری تصویر ناموفق بود؛ تصاویر پروژه تغییری نکرد",
 "Bring to Front — انتقال به جلوترین": "انتقال به جلوترین سطح",
 "Send to Back — انتقال به عقب‌ترین": "انتقال به عقب‌ترین سطح",
 "چیدمان واکنشی همین Region": "چیدمان واکنشی همین ناحیه",
 "قیود Auto Layout عضو": "قیود چیدمان خودکار عضو",
 "اعمال Auto Layout": "اعمال چیدمان خودکار",
 "کپی صریح سرریز Auto Layout": "کپی سرریز چیدمان خودکار",
 "قیود عضو Auto Layout": "قیود عضو چیدمان خودکار",
 "Gradient عنصر": "طیف رنگ عنصر",
 "حذف Gradient": "حذف طیف رنگ",
 "تبدیل (Transform)": "تبدیل",
 "خروج از Region Block": "خروج از بلوک ناحیه",
 "Show on First Page — نمایش در صفحه اول": "نمایش در صفحه اول",
 "Shape Color": "رنگ شکل",
 "Edge Margin (px)": "فاصله از لبه (پیکسل)",
 "Free / existing": "آزاد / فعلی",
 "Top Left": "بالا چپ",
 "Top Center": "بالا وسط",
 "Top Right": "بالا راست",
 "Bottom Left": "پایین چپ",
 "Bottom Center": "پایین وسط",
 "Bottom Right": "پایین راست",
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
 "نام یکتا برای Page Number وارد کنید.": "برای شماره صفحه نامی غیرتکراری وارد کنید.",
 "کتابخانه تحقیق Work": "کتابخانه پژوهش",
 "Fit Page": "نمایش کل صفحه",
 "Fit Width": "تنظیم به عرض صفحه",
 "Reset 100%": "بازنشانی به ۱۰۰٪",
 "تکثیر (Duplicate)": "تکثیر",
 "قرینه افقی (Mirror H)": "قرینه افقی",
 "قرینه عمودی (Mirror V)": "قرینه عمودی",
 "قرینهٔ افقی (Mirror H)": "قرینه افقی",
 "قرینهٔ عمودی (Mirror V)": "قرینه عمودی",
 "افزودن Region Block": "افزودن بلوک ناحیه",
 "حذف Region و محتوا": "حذف ناحیه و محتوا",
 "Object": "آبجکت",
 "Undo": "واگرد",
 "Redo": "انجام دوباره",
 "City markers indicate city totals, not hotel coordinates.": "نشانگرها مجموع هر شهر را نمایش می‌دهند و محل دقیق هتل‌ها نیستند.",
 "این منبع شناسهٔ هتل ندارد؛ برای شمارش از Count Mode: Projects استفاده کنید.": "این منبع شناسه هتل ندارد. در روش شمارش، پروژه‌ها را انتخاب کنید.",
 "Cached": "نسخه قبلی"
};
export function LanguageButton(){
 const en=useSyncExternalStore(subscribe,()=>english);
 const current=en?'en':'fa';
 const [open,setOpen]=useState(false);
 const opener=useRef<HTMLButtonElement|HTMLAnchorElement>(null);
 useLayoutEffect(()=>{
  if(!open)return;
  const dismiss=(event:KeyboardEvent)=>{
   if(event.key!=='Escape')return;
   event.preventDefault();
   event.stopPropagation();
   setOpen(false);
   opener.current?.focus();
  };
  window.addEventListener('keydown',dismiss,true);
  return ()=>window.removeEventListener('keydown',dismiss,true);
 },[open]);
 return <Dropdown trigger={['click']} open={open} onOpenChange={setOpen} menu={{
  selectable:true,selectedKeys:[current],
  items:[{key:'en',label:<span lang="en" data-pb-locale-autonym>English</span>},{key:'fa',label:<span lang="fa" data-pb-locale-autonym>فارسی</span>}],
  onClick:({key})=>{setOpen(false);setLanguage(key==='en');}
 }}>
  <Button ref={opener} htmlType="button" size="small" title="Alt + Shift + L" aria-haspopup="menu" aria-expanded={open} aria-keyshortcuts="Alt+Shift+L">
   {en?'Language · EN':'زبان · فارسی'} ▾
  </Button>
 </Dropdown>;
}
// Ant message content can remain mounted when the rest of the interface
// changes language. Resolve the original source again without recreating it.
export function LiveLocalizedMessage({source}:{source:string}){
 const value=useSyncExternalStore(subscribe,()=>t(source));
 return <>{value}</>;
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
export function useLanguage(host:HTMLElement,portals:HTMLElement,standalone=false){
 const en=useSyncExternalStore(subscribe,()=>english);
 useLayoutEffect(()=>{
  for(const node of [host,portals]){node.dir=en?'ltr':'rtl';node.lang=en?'en':'fa';}
  // Do not alter the embedding application's document locale.
  if(standalone){host.ownerDocument.documentElement.dir=en?'ltr':'rtl';host.ownerDocument.documentElement.lang=en?'en':'fa';}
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
 },[host,portals,en,standalone]);
 return en;
}

function translateTools(host:HTMLElement,en:boolean){
 const tray='[data-tray-pin],[data-nsp-tray-resize],[data-nsp-tray]';
 const controlType='[data-v16-panel="properties"] [data-nsp-control-type]';
 const contextGapLabel='[data-nsp-control-properties] [data-nsp-record-gaps] :is(li[data-record-id],ul[aria-label])';
 const syncTimeEn=new Intl.DateTimeFormat('en-GB',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Tehran'});
 const syncTimeFa=new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Tehran'});
 const systemControlName='[data-nsp-tray] button[data-pb-system-control-name],[data-nsp-tray] button[data-pb-system-control-name] > bdi,[data-nsp-control-properties] > strong[data-pb-system-control-name]';
 const toolbarFields='.v284-toolbar .v219-guide-entry > span,.v284-toolbar .v241-word-group > small,.v284-toolbar input[aria-label],.v284-toolbar input[data-v96-align-gap],.v284-toolbar [data-v96-align-reference] option,.v284-toolbar .v96-align-popup p,.v284-toolbar .v83-guide-panel p,.v284-toolbar .v83-guide-panel .ge04-options > legend,.v284-toolbar .v83-guide-row > span,.v284-toolbar .v288-edit-visible';
 const toolbarEnglish:Readonly<Record<string,string>>={
  'خروجی پیش‌نویس و بازخوانی':'Export draft and reload',
  'پنهان‌کردن خط‌کش‌ها':'Hide rulers','نمایش خط‌کش‌ها':'Show rulers',
  'عمودی (mm)':'Vertical (mm)','افقی (mm)':'Horizontal (mm)',
  'محل راهنمای عمودی بر حسب میلی‌متر':'Vertical guide position (mm)',
  'محل راهنمای افقی بر حسب میلی‌متر':'Horizontal guide position (mm)',
  '+ راهنمای عمودی':'+ Vertical guide','+ راهنمای افقی':'+ Horizontal guide',
  'نمایش/پنهان‌سازی خطوط راهنما روی بوم':'Show or hide canvas guides',
  'تراز هوشمند و فاصله':'Smart alignment and spacing','چسبیدن به شبکه':'Snap to grid',
  'نمایش شبکه در بوم':'Show grid on canvas','گام شبکه به میلی‌متر':'Grid spacing (mm)',
  'گزینه‌ها برای نمای این جلسه‌اند و چاپ یا پروژه را تغییر نمی‌دهند. Alt هنگام حرکت، چسبیدن را موقتاً خاموش می‌کند.':'These view settings apply only to this session and do not change the printout or project. Hold Alt while moving to temporarily turn off snapping.',
  'انتقال ویرایشگر به صفحه‌ای که اکنون در دید است':'Move editor to the page in view',
  'تراز افقی':'Horizontal alignment','تراز عمودی':'Vertical alignment','جهت متن':'Text direction',
  'راست‌چین':'Align text right','وسط‌چین':'Center text','چپ‌چین':'Align text left','تراز دوطرفه (Justify)':'Justify text',
  'تراز بالا':'Align top','تراز وسط عمودی':'Align vertically centered','تراز پایین':'Align bottom',
  'راست به چپ RTL':'Right to left (RTL)','چپ به راست LTR':'Left to right (LTR)',
  'تراز و توزیع عناصر انتخاب‌شده':'Align and distribute selected objects','تراز و فاصله‌گذاری عناصر':'Object alignment and spacing',
  'محدودهٔ عناصر انتخاب‌شده':'Selection bounds','آخرین عنصر انتخاب‌شده':'Last selected object','تمام صفحهٔ طراحی':'Entire design page',
  'وسط افقی':'Horizontal center','وسط عمودی':'Vertical center',
  'فاصله مساوی افقی':'Distribute horizontally','فاصله مساوی عمودی':'Distribute vertically',
  'موقعیت میلی‌متری':'Position (mm)','تمام‌صفحه':'Full screen',
  'کوچک‌نمایی بوم':'Zoom canvas out','کوچک‌نمایی':'Zoom out',
  'بزرگ‌نمایی بوم':'Zoom canvas in','بزرگ‌نمایی':'Zoom in','خودکار':'Automatic',
  'موقعیت میلی‌متری و قابل جابه‌جایی؛ این خطوط چاپ نمی‌شوند و مستقل از قالب صفحه هستند.':'Guides use movable positions in millimeters. They do not print and are independent of the page template.',
  'تراز: چپ، راست یا وسطِ عناصر انتخاب‌شده را یکسان می‌کند. فاصله‌گذاری: فاصلهٔ چند عنصر را برابر می‌کند.':'Align sets a common edge or center for the selected objects. Distribute gives them equal spacing.',
  'فاصلهٔ دلخواه (mm؛ خالی = توزیع خودکار)':'Spacing (mm; leave blank for automatic distribution)',
  'عناصر قفل‌شده یا ارثی جابه‌جا نمی‌شوند؛ عناصر قابل‌ویرایش انتخاب کنید.':'Select editable objects. Locked or inherited objects cannot move.',
  'برای ترازبندی نسبت به صفحه یک عنصر، و برای سایر عملیات چند عنصر انتخاب کنید.':'Select one object for page alignment or multiple objects for other alignment actions.',
  'مرجع کلیدی، عنصر آخر انتخاب‌شده را ثابت نگه می‌دارد. توزیع خودکار در محدودهٔ انتخاب، دو عنصر انتهایی را ثابت نگه می‌دارد؛ در حالت صفحه، حاشیه‌های دو طرف نیز برابر می‌شوند.':'Last selected object keeps that object fixed. Automatic distribution within the selection keeps the first and last objects fixed. Page distribution also equalizes the side margins.'
 };
 const chromeControls=[toolbarFields,'.v16-dock-tabs','.v16-pin-button','.v16-dock-tabs button','[data-v92-action]','.v284-toolbar summary','.v284-toolbar button','.v284-toolbar .v284-summary-label','.v284-toolbar .v284-action-label','.v284-menu-body label','.v284-menu-body strong','.v284-menu-body button span','[data-v220-toolbox-slot] [data-v13-action]','.v16-tool-tab','.v16-edge-tab','[data-v218-drag-pane]','.v16-tool-title button','.v85-pages-bar button'].join(',');
 const defaultNameLabels='.v85-thumb-meta b > span[data-pb-default-name-en],.v223-pf-tree .v272-pf-name[data-pb-default-name-en],.v223-pf-tree .v225-page-link > span[data-pb-default-name-en],.v206-library [data-pb-template-group-name-en]';
 const thumbnailError='[data-v134-thumb-frame][data-v134-thumb-state="error"] > [data-v134-thumb-inner]';
 const pageUI=[defaultNameLabels,thumbnailError,'.v283-pinbar > span','.v284-toolbar','.v284-toolbar [role="group"]','.v85-sidebar','.v85-sidebar-head > strong','.v85-sidebar-head > small','.v85-pages-bar > span','[data-v85-move]','[data-v85-page]','[data-v244-format]','.v283-dock-pin','.v283-edge-tab','.v287-current-page > span','.v288-edit-visible'].join(',');
 const paletteSwatch='.v18-color-presets > button.v18-color-swatch[data-v18-color]';
 const paletteNames:Readonly<Record<string,string>>={
  '#ffffff':'White','#152638':'Navy','#000000':'Black','#647683':'Gray',
  '#087b80':'Dark Teal','#0ea5e9':'Light Blue','#2563eb':'Blue','#7c3aed':'Purple',
  '#db2777':'Pink','#dc2626':'Red','#ea580c':'Orange','#f59e0b':'Gold',
  '#65a30d':'Olive Green','#16a34a':'Green','#99f6e4':'Mint','#b8cce2':'Blue Gray',
  '#dbeafe':'Soft Blue','#ede9fe':'Soft Purple','#fce7f3':'Soft Pink','#ffedd5':'Soft Orange',
  '#fef3c7':'Soft Yellow','#dcfce7':'Soft Green','#f1f5f9':'Light Gray','#cbd5e1':'Silver'
 };
 const paletteControl='.v18-color-field :is(.v18-color-toggle,.v18-color-presets,.v18-color-sv,.v18-color-hue,.v18-color-error,.v18-color-panel label)';
 const paletteEnglish:Readonly<Record<string,string>>={
  'رنگ‌های آماده':'Preset colors','اشباع و روشنایی رنگ؛ با کلیدهای جهت تغییر دهید':'Color saturation and brightness; use the arrow keys',
  'طیف رنگ':'Hue','کد رنگ':'Hex color code',
  'کد رنگ معتبر وارد کنید؛ مانند ‎#087B80 یا ‎#FFF.':'Enter a valid hex color, such as #087B80 or #FFF.'
 };
 const propertyUI=[
  paletteSwatch,paletteControl,
  '.object-property-tabs[aria-label],strong[data-v18-inspector-target] :is([data-pb-inspector-kind],[data-pb-inspector-name-en]),.object-inspector .v18-property-label > span,[data-v219-close=properties]',
  '[data-nsp-control-properties] select[data-nsp-context-profile] option[value=""],[data-nsp-control-properties] [data-nsp-record-gaps] summary,[data-nsp-control-properties] [data-nsp-record-gaps] ul[aria-label]',
  '.nsp-map-section select:is([data-v13-property="map.legendStyle"],[data-v13-property="map.legendPosition"],[data-v13-property="map.markerStyle"],[data-v13-property="map.countPosition"],[data-v13-property="map.groupBy"],[data-v13-property="map.countMode"]) + .pb-ant-island .ant-select-selection-item',
  'select:is([data-v13-property="website.iconPosition"],[data-v13-property="website.alignment"]) + .pb-ant-island .ant-select-selection-item',
  '[data-nsp-hotel-props] select[data-nsp-hprop=imageRole] + .pb-ant-island .ant-select-selection-item',
  '[data-nsp-hotel-props] p.muted,[data-nsp-hotel-props] details > summary',
  '[data-number-properties][aria-label]',
  '.v98-transform-panel > p.muted',
  '[data-pb-once-page-hint]',
  '[data-ge06-panel] p,[data-ge06-panel] [data-ge06-result],[data-ge06-panel] button[data-ge06-action]',
  'select[data-v89-parent] option[value=""]','select[data-v89-parent] + .pb-ant-island .ant-select-selection-item',
  '[data-pb-svg-import-status] > span','[data-nsp-import-svg]','label:has([data-v13-property=pathFill]),label:has([data-v13-property=pathStroke])',
  '[data-ge-paint] label','[data-ge-paint] select option[value]',
  '[data-ge-paint] [data-ge-paint-action]',
  '[data-ge-paint] select + .pb-ant-island .ant-select-selection-item',
  '.object-inspector [data-pb-image-logo-hint]',
  '.object-inspector select[data-nsp-image-source] option[value]',
  '.object-inspector select[data-nsp-image-source] + .pb-ant-island .ant-select-selection-item',
  '.ge07-paragraph label','.ge07-paragraph select option','.v20-segment > span','.v20-segmented[aria-label]',
  '.object-inspector :is(select[data-v13-property=fontFamily],select[data-v13-property=styleId],select[data-v93-link]) option[value=""]',
  '.object-inspector .v18-color-toggle','.object-inspector .v18-color-caption','.object-inspector .v18-color-current',
  '.ge07-paragraph select + .pb-ant-island .ant-select-selection-item',
  '.object-inspector select[data-v13-property=fontFamily] + .pb-ant-island .ant-select-selection-item',
  '.object-inspector :is(select[data-v13-property=styleId],select[data-v93-link]) + .pb-ant-island .ant-select-selection-item',
  '.object-property-pair','.object-property-pair > span',
  '[data-v18-reset-style]','.v20-orientation span','.nsp-map-section p.muted','[data-nsp-map-refresh]','label > span:first-child','h4','.nsp-map-section > summary','.nsp-property > button','button[data-v13-action]',
  'button[data-v137-action]','[data-nsp-control-properties] button','[data-nsp-control-properties] p.muted',
  '[data-nsp-control-properties] select[data-nsp-entry-field="assetId"]',
  '[data-pb-multi-group-count]','[data-pb-multi-color-state]','label[for^=multi-prop-]',
  '[data-v13-property]','[data-nsp-hprop]','[data-nsp-website-capture-policy]',
  'select[data-v13-property^="map."]:not([data-v13-property="map.hotelContext"]) option[value]',
  'select[data-v13-property="map.hotelContext"] option[value=""]',
  'select[data-v13-property^="website."] option[value]',
  'select:is([data-v13-property="objectFit"],[data-v13-property="blockResizeMode"],[data-v13-property="strokeStyle"],[data-v13-property="transformPivot"],[data-v13-property="colorSource"],[data-ge06-field],[data-ge-paint-field]) option[value]',
  'select[data-nsp-hprop]:not([data-nsp-hprop="hotelContextId"],[data-nsp-hprop="hotelSelect"],[data-nsp-hprop="fontFamily"]) option[value]',
  'select[data-nsp-hprop] option[value=""]','select[data-nsp-data-source] option[value]','[data-nsp-control-properties] select option:is([value="static"],[value="live"])'
 ].map(selector=>'[data-v16-panel="properties"] '+selector).join(',');
 // Only generated Designer accessibility names: never translate the
 // value of the zoom output or any authored object or panel content.
 const designerA11y='output[data-v92-zoom][aria-label],.v16-dock-root[aria-label],.v16-dock-tabs[aria-label],.v16-auto-tabs[aria-label],[data-v218-drop-side][aria-label]';
 const designerA11yEn=new Map([
  ['مقیاس بوم','Canvas zoom'],['پنل‌های سمت چپ','Left dock panels'],['پنل‌های سمت راست','Right dock panels'],
  ['پنل‌های سنجاق‌شده','Pinned panels'],['پنل‌های جمع‌شونده','Auto-hide panels'],
  ['رهاکردن پنل در سمت چپ','Drop panel on the left'],['رهاکردن پنل در سمت راست','Drop panel on the right']
 ]);
 const tools=pageUI+','+designerA11y+','+propertyUI+','+chromeControls+','+tray+',[data-v16-panel] label,[data-v16-panel] legend,[data-v16-panel] summary,[data-v16-panel] select:is([data-v13-property="pageNumberDigits"],[data-v13-property="pageNumberShape"],[data-v13-property="pageNumberPosition"],[data-v13-property="textAlign"],[data-v13-property="verticalAlign"],[data-v13-property="direction"]) option[value],[data-nsp-tray-menu],[data-nsp-tray-menu] button,[data-nsp-tray-menu] bdi,[data-number-properties] input,[data-number-properties] select,[data-number-properties] label > span,[data-number-properties] select option[value],[data-number-properties] button,[data-number-properties] p,[data-number-properties] h3,[data-v220-toolbox-slot] button,[data-v220-toolbox-slot] button span,[data-v220-toolbox-slot] summary,.nsp-tool-item,.nsp-tool-item span,.nsp-tool-item bdi,.v18-field-caption span,.v18-field-caption label';
 const templateSearch='.v206-library[aria-label],.v206-library .v206-sidebar[aria-label],.v206-library .v206-gallery[aria-label],.v206-library .v206-searchrow label,.v206-library input[data-v137-search],.v206-library [data-pb-template-instructions],.v206-library [data-pb-template-group-chrome],.v206-library [data-pb-template-visible-count],.v206-library [data-pb-template-empty-state],[data-pb-template-menu-items] > button,.v206-library [data-pb-template-menu-trigger],.v206-library :is(.v206-sidebar-heading,.v210-drag-grip,.v206-tree-leaf)[title],.v206-library .v206-template-card[title],.v206-library .v206-card-symbol[title],.v206-library .v206-thumb[title],.v206-library .v206-blank-tip,.v206-library .v206-card-foot > button,dialog[data-pb-template-preview] > form > button,.v13-page-editbar label:has(input[data-catalog-title]),.v13-page-editbar:has(input[data-catalog-title]) > button,.v222-explorer [data-pb-image-library-chrome],.v222-context [data-pb-image-library-chrome],.v222-lightbox [data-pb-image-library-chrome]';
 const imageEditor=':is(.v105-image-tiles,.v105-image-edit,.v113-image-filters,[data-ge08-panel]) :is(label,legend,button,summary,p,option,[data-ge08-status]),:is(.v72-crop,.ge08-dialog) :is(h3,p,button,figcaption)';
 const imageEditorFa:Readonly<Record<string,string>>={
  'Image Tiles':'شبکه تصاویر','ویرایش عکس/Tile شماره':'ویرایش شمارهٔ کاشی تصویر',
  'Image Editor · رنگ / Gradient و Crop دقیق':'ویرایشگر تصویر · رنگ، گرادیان و برش دقیق',
  'Crop X %':'موقعیت افقی برش (%)','Crop Y %':'موقعیت عمودی برش (%)','عرض Crop %':'عرض برش (%)','ارتفاع Crop %':'ارتفاع برش (%)',
  'لایهٔ Gradient':'لایهٔ گرادیان','Crop':'برش تصویر','انتخاب ناحیه Crop':'انتخاب ناحیهٔ برش','حذف برش Crop':'حذف برش تصویر',
  'اصل (Fit، بدون افکت)':'اصل تصویر (جای‌گیری کامل، بدون افکت)',
  'Gradient در محدودهٔ آلفای تصویر و Crop اعمال می‌شود.':'گرادیان در محدودهٔ شفافیت و برش تصویر اعمال می‌شود.',
  'ابعاد منبع ثبت نشده؛ Gradient برای این تصویر پیش‌نمایش نمی‌شود.':'ابعاد منبع ثبت نشده؛ پیش‌نمایش گرادیان برای این تصویر غیرفعال است.',
  'Crop و ماسک روی کادر اعمال می‌شوند؛ فایل اصلی کتابخانه تغییر نمی‌کند. برای ویرایش رئوس ماسک، «ترسیم ماسک دلخواه» را باز کنید.':'برش و ماسک روی کادر اعمال می‌شوند؛ فایل اصلی کتابخانه تغییر نمی‌کند. برای ویرایش رئوس ماسک، «ترسیم ماسک دلخواه» را باز کنید.',
  'فیلتر هر تصویر و Tile جداگانه ذخیره می‌شود و فایل اصلی تغییر نمی‌کند. PDF را در اجرای واقعی بررسی کنید.':'فیلتر هر تصویر و کاشی جداگانه ذخیره می‌شود و فایل اصلی تغییر نمی‌کند. خروجی PDF را بررسی کنید.'
 };
 const imageCount='.v222-explorer :is([data-v222-results-count],[data-v222-selection-count],[data-v222-delete-count])';
 const imageLibraryPicker='.v222-picker[aria-label],.v222-picker .v81-picker-heading > strong,.v222-picker [data-v222-pick-close],.v222-picker .v222-picker-sidebar [data-pb-image-library-chrome],.v222-picker .v222-picker-results > label,.v222-picker [data-v222-pick-search],.v222-picker .v222-picker-results > p.muted';
 const imageCountFormat=new Intl.NumberFormat(en?'en':'fa');
 const styleLibraryGuide='.v93-style-library [data-pb-style-library-guide]';
 const styleLibraryUses='.v93-style-library [data-pb-style-library-uses]';
 const styleEmpty='.v93-style-library [data-pb-empty-style-library]';
 const styleNameExample='.v93-style-library input#v93-new-name';
 const styleLibraryField='.v93-style-library label[data-pb-style-library-field]';
 const styleLibraryFieldLabels:Readonly<Record<string,string>>={name:'Name',fontFamily:'Font',newSize:'Size',fontSize:'Size (px)',color:'Color',fontWeight:'Weight'};
 const styleWeightOptions='.v93-style-library :is(select#v93-new-weight,select[data-v93-field=fontWeight]) option:is([value=normal],[value=bold])';
 const styleLibraryActions='.v93-style-library :is([data-v93-create],[data-v93-duplicate],[data-v93-delete],[data-ge13-layout-style],[data-ge27-reflow-style])';
 const fontPicker='[data-nsp-font-picker],dialog[data-font-dialog] :is(h3,label,input,textarea,select,p,summary,button)';
 const componentLifecycle='section[data-nsp-component-editor] button:is([data-nsp-def-action="toggle"],[data-nsp-def-action="dependencies"]),.nsp-g05-tools button[data-nsp-upgrade-action=link],#v137-menu button[data-v137-action=detach-component]';
 const nspEditorLabel='section[data-nsp-component-editor] [data-pb-nsp-editor-label]';
 const nspEditorBase='section[data-nsp-component-editor] :is([data-pb-nsp-base-type],select[data-nsp-def-base] option)';
 const nspEditorEnglish:Readonly<Record<string,string>>={title:'Component Editor',intro:'Edit the appearance in the Page Designer. Hotel data and connection logic do not change. The standalone version does not provide server-side administrator authentication.',base:'Base Type',name:'Name',actions:'Actions',variant:'Variant:',tip:'Double-click a row to edit. Appearance changes do not automatically update older instances. An in-use definition can be deactivated, not deleted.'};
 const builtinComponentName='.v353-components-library bdi[data-pb-builtin-component],[data-nsp-component-editor] bdi[data-pb-builtin-component]';
 const builtinComponentPersian:Readonly<Record<string,string>>={hotelText:'نام هتل‌ها',hotelView:'نمای هتل',hotelGrid:'جدول هتل‌ها'};
 const componentCardTooltip='.v353-components-library button[data-v137-action=insert-component]';
 const componentHelp='.v353-components-library [data-pb-component-help]';
 const componentHelpEnglish:Readonly<Record<string,string>>={guide:'To create a component, select objects on the page and choose Convert Selection to Component from the selection menu. To insert a saved component, click its name.',empty:'No personal components yet.'};
 const componentCompare='section[data-nsp-component-editor] select[data-nsp-compare-version]';
 const componentActions='.v353-components-library button:is([data-v137-action="copy-library-component"],[data-v137-action="insert-nsp-library"],[data-v137-action="edit-component"],[data-v137-action="component-dependencies"],[data-v137-action="delete-component"],[data-nsp-def-action="edit"],[data-nsp-def-action="duplicate"]),[data-nsp-component-editor] button:is([data-nsp-def-action="new"],[data-nsp-def-action="edit"],[data-nsp-def-action="duplicate"],[data-nsp-def-action="saveas"],[data-nsp-def-action="variant"],[data-nsp-def-action="compare"],[data-nsp-def-action="delete"])';
 const componentActionEnglish:Readonly<Record<string,string>>={'copy-library-component':'Copy','insert-nsp-library':'Insert on Page','edit-component':'Edit','component-dependencies':'Dependency','delete-component':'Delete',edit:'Edit',duplicate:'Duplicate',new:'＋ New',saveas:'Save as',variant:'Create variant',compare:'Compare revisions',delete:'Delete'};
 const componentStatuses='.v353-components-library [data-pb-component-status],[data-nsp-component-editor] [data-pb-component-status]';
 const componentStatusEnglish:Readonly<Record<string,string>>={published:'Published',draft:'Draft',default:'Default','modified-default':'Modified default','version-label':'Version','status-label':'Status'};
 const componentsCount='.v353-components-library h3[data-pb-component-count][data-pb-count]';
 const portfolioCommands='.v223-pf-tree .v258-pf-actions > button,.v223-pf-tree .v223-pf-menu > button';
 const portfolioCardChrome='.v223-pf-tree .v223-pf-open,.v223-pf-tree [data-pb-portfolio-more],.v223-pf-tree [data-pb-portfolio-empty]';
 const portfolioPageHeadings='.v223-pf-tree .v225-page-grid > thead th[scope=col]';
 const portfolioPageMeta='.v223-pf-tree .v225-page-grid :is([data-pb-page-creator=missing],[data-pb-page-creator=local-default],[data-pb-page-created-date])';
 const pageCreatedFormat=new Intl.DateTimeFormat(en?'en-US-u-ca-gregory':'fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
 const portfolioPageControls='.v223-pf-tree .v225-no-pages,.v223-pf-tree .v232-page-row,.v223-pf-tree .v232-open-page,.v223-pf-tree [data-pb-page-template-status]';
 const portfolioCounts='.v223-pf-tree .v243-pf-count[data-pb-portfolio-page-count]';
 const dictionary=en?englishControlDictionary:faControls;
 // Allow only application chrome; catalog excerpts and review content stay untouched.
 const workChrome='.work-research .work-tabs,.work-research .work-tabs button,.work-research .toolbar button,.work-research label:has(>input[type=search]),.work-research input[type=search],.work-research .work-catalog-grid th,.work-research .work-catalog-grid td:nth-child(4) a,.work-research .work-catalog-grid td:last-child > :is(button[data-work-local-download],span.muted),.work-research [data-work-firm] > .work-firm-inner > :is(h4,p.muted),.work-research [data-work-firm] > .work-firm-inner > p > strong,.work-research :is([data-pb-work-count],[data-pb-work-primary-count],[data-pb-work-source-kind],[data-pb-work-section-copy],[data-pb-work-feature-ui],[data-pb-work-firm-counts],[data-pb-work-ui-note],.work-note,.work-note > a)';
 const historyChrome='[data-v91-history] :is([data-pb-history-label],[data-pb-history-action],[data-pb-history-scope],[data-pb-history-applied],.v91-history-index)';
 const layerEye='[data-v20-layer-header] [data-pb-layer-caption]';
 const layerChrome='[data-v13-layer-list] :is([data-pb-layer-root],[data-pb-layer-count],span[data-pb-layer-system-default],span[data-pb-layer-generated-en],.v20-layer-tools button span,.v20-layer-hint,.v20-layer-heading button.danger)';
 const layerObjectControl='[data-v20-object-row] [data-pb-layer-object-name]';
 const selectors=en?[contextGapLabel,controlType,systemControlName,tools,workChrome,historyChrome,layerChrome,layerEye,layerObjectControl,templateSearch,imageEditor,imageLibraryPicker,imageCount,styleLibraryGuide,styleLibraryUses,styleLibraryField,styleWeightOptions,styleLibraryActions,styleEmpty,styleNameExample,fontPicker,componentLifecycle,nspEditorLabel,componentCardTooltip,componentHelp,componentCompare,componentActions,componentStatuses,'.v353-components-library [data-library-copy-status]',componentsCount,portfolioCommands,portfolioCounts,portfolioCardChrome,portfolioPageHeadings,portfolioPageMeta,portfolioPageControls,'button[data-v268-import-zip]', '.v275-leave-dialog :is([data-v275-leave-message][data-pb-leave-name-en],p.muted)', '.v88-empty-pages > p,.v88-empty-pages > button[data-v13-action=project-pages-back],.v88-empty-pages > button[data-v16-empty-restore]','.v284-toolbar button span','[data-v16-panel] button','[data-v16-panel] small','[data-v16-panel] p','[data-v16-panel] h3','[role="menuitem"]','[role="menuitem"] span','.v18-field-caption span','.v16-tool-tab','.v16-edge-tab','[data-v218-drag-pane]','.v16-tool-title strong','.v16-tool-title span','.v284-toolbar button','.v85-pages-bar strong','.v18-field-caption label','[data-v16-panel] label[for]','[data-number-source] option:not([value^="id:"])','[data-nsp-page-number-visibility] option','.v223-project-buttons button','.v223-projects-bar button','.pb-imperative h2','.pb-imperative h3'].join(','):contextGapLabel+','+controlType+','+systemControlName+','+tools+','+imageCount+','+imageEditor+','+styleLibraryUses+','+builtinComponentName+','+nspEditorBase+','+historyChrome+','+portfolioPageMeta+',[data-v13-layer-list] [data-pb-layer-count]';
 // Treat every authored editing subtree as content, including empty and
 // plaintext-only contenteditable. Inherited editing can start at the host.
 const protectedContent='.v13-page-surface,.v13-document,.paper,.print-zone,[contenteditable],.pb-source';
 const ownsContent=(el:Element|null)=>!!el&&(!!el.closest(protectedContent)||el instanceof HTMLElement&&el.isContentEditable);
 const skip=protectedContent+',[data-nsp-tray]';
 const attributes=new Map<Element,Map<string,[string,string]>>();
 const usedPrefix='ابتدا شمارهٔ این صفحه‌ها را تغییر دهید — ';
 // Translate page-number shape labels by persisted enum, never by rewriting the option value.
 const pageNumberShapeLabels:Readonly<Record<string,string>>={
  plain:'ساده',circle:'دایره',rounded:'گرد',corner:'زبانهٔ گوشه',
  capsule:'کپسولی',outline:'دورخط',underline:'خط زیرین','resume-tab':'پابرگ رزومه'
 };
 const lookup=(label:string):string=>{
  if(en){
   const pin=/^(برداشتن سنجاق و جمع‌شدن خودکار|سنجاق‌کردن و بازماندن پنل) — (.+)$/.exec(label);
   if(pin)return t(pin[1])+' — '+t(pin[2]);
   const move=/^انتقال (.+) به سمت (راست|چپ)$/.exec(label);
   if(move)return 'Move '+t(move[1])+(move[2]==='راست'?' to the right':' to the left');
  }
  const prefix='برای جابه‌جایی پنل بکشید — ';
  if(en&&label.startsWith(prefix))return 'Drag to move panel — '+t(label.slice(prefix.length));
  return Object.hasOwn(dictionary,label)?dictionary[label]:!en&&Object.hasOwn(officePersian,label)?officePersian[label]:en&&label.startsWith(usedPrefix)?'Reassign these pages first — '+label.slice(usedPrefix.length):label;
 };
 const pageNumberEnglishDisplay:Readonly<Record<string,string>>={
  'top-left':'Top left','top-center':'Top center','top-right':'Top right',
  'bottom-left':'Bottom left','bottom-center':'Bottom center','bottom-right':'Bottom right',
  left:'Left',center:'Center',right:'Right',justify:'Justify',top:'Top',middle:'Middle',bottom:'Bottom',
 };
 const hotelInspectorEnglish:Readonly<Record<string,string>>={
  'اینجا هتل‌ها را تایپ یا از فهرست کپی کنید. نمونه زرد فقط راهنماست و با انتخاب کنترل پنهان می‌شود. در صورت اتصال به رکوردهای هتل، رکوردها به‌جای این متن نمایش داده می‌شوند.':'Type or paste one hotel per line. The yellow sample is a guide and hides when you select the control. Linked hotel records replace this text in the output.',
  'نام هتل':'Hotel name','ستاره‌ها':'Stars','سال اجرا':'Project year','توضیح':'Description','متن رزومه':'Portfolio text',
  'سفارشی':'Custom','نام و ستاره':'Name and stars','نام و شهر':'Name and city','نام، شهر و ستاره':'Name, city and stars',
  'نام و سال':'Name and year','نام، شهر و سال':'Name, city and year','بدون':'None',
  'جداکننده':'Separator','نمایش ستاره':'Star display','تعداد در پرانتز':'Count in parentheses','نماد ستاره':'Star symbols','چندخطی':'Multiline',
  'Variant / نسخه و Override نمونه':'Variant, revision and instance overrides',
 };
 const hotelImageRoleEnglish:Readonly<Record<string,string>>={large:'Large',small:'Small',square:'Square',rectangle:'Rectangle'};
 const mapChoiceEnglish:Readonly<Record<string,string>>={
  compact:'Compact',boxed:'Boxed','bottom-left':'Bottom left','bottom-right':'Bottom right',
  pin:'Pin',dot:'Dot',circle:'Circle',inside:'Inside',beside:'Beside',city:'City',province:'Province',country:'Country',hotels:'Hotels',projects:'Projects',
 };
 function uiText(el:Element,label:string){
  if(el.matches('label[for^="multi-prop-"]'))return multiPropertyCaption((el.getAttribute('for')||'').slice(11),label,en);
  if(el.matches('[data-pb-multi-group-count]')){
   const count=Number(el.getAttribute('data-pb-multi-group-count'));
   if(Number.isSafeInteger(count)&&count>1)return en?count+' objects selected':count+' عنصر انتخاب‌شده';
  }
  if(el.matches('[data-pb-multi-color-state]')){
   const state=el.getAttribute('data-pb-multi-color-state');
   if(state==='mixed')return en?'Mixed values':'مقادیر متفاوت';
   if(state==='transparent')return en?'Transparent':'شفاف';
  }
  const hotelCaption=el.getAttribute('data-pb-hotel-caption');
  if(hotelCaption!==null&&el.matches('select[data-nsp-hprop]'))return hotelPropertyCaption(hotelCaption,en);

  if(el.matches(thumbnailError)&&el.childElementCount===0&&(label==='پیش‌نمایش در دسترس نیست'||label==='Preview unavailable'))return en?'Preview unavailable':'پیش‌نمایش در دسترس نیست';
  if(el.matches(systemControlName))return systemDataControlDisplay(label,en);
  if(!en&&el.matches(controlType)){
   const kind=/^Type: (Hotel Context|Hotel Logos|System Logos)$/.exec(label);
   if(kind)return 'نوع: '+systemDataControlDisplay(kind[1],false);
   if(label==='Control type')return 'نوع کنترل';
  }
  if(en&&el.matches(paletteControl)){
   const values=/^اشباع (\d+) درصد، روشنایی (\d+) درصد$/.exec(label);
   if(values)return 'Saturation '+values[1]+'%, brightness '+values[2]+'%';
   const shape=/^انتخاب رنگ شکل؛ (#[a-f0-9]{6})$/i.exec(label);
   if(shape)return 'Choose shape color; '+shape[1];
   if(paletteEnglish[label])return paletteEnglish[label];
  }

  if(el.matches('.object-property-tabs[aria-label],[data-v219-close=properties]'))return en?t(label):label;
  if(en&&el.matches('[data-pb-image-logo-hint]')&&label==='ابتدا یک Logo و نسخهٔ لوگو به سینی اضافه کنید.')return 'First add a Logo and a logo variant to the data tray.';
  if(en&&el.matches('[data-pb-inspector-name-en]'))return el.getAttribute('data-pb-inspector-name-en')||label;
  if(en&&el.matches('[data-pb-inspector-kind]')){
   const types:Readonly<Record<string,string>>={'متن':'Text','تصویر':'Image','شماره صفحه':'Page number','خط':'Line','مستطیل':'Rectangle','دایره':'Circle','بلوک':'Block','مسیر برداری':'Vector path','عنصر':'Object','لایه':'Layer'};
   if(Object.hasOwn(types,label))return types[label];
  }
  if(en&&el instanceof HTMLElement&&el.matches(workChrome)){
   const count=(n:number,one:string,many:string)=>n+' '+(n===1?one:many);
   const units:Readonly<Record<string,readonly [string,string]>>={
    sections:['section','sections'],firms:['reference company','reference companies'],
    links:['unique link','unique links'],selected:['item selected for review','items selected for review'],
   };
   const kind=el.dataset.pbWorkCount??'',raw=el.dataset.pbWorkN??'',firm=el.dataset.pbWorkFirmCounts??'';
   if(Object.hasOwn(units,kind)&&/^\d+$/.test(raw))return count(Number(raw),...units[kind]);
   const emptyQuery=el.dataset.pbWorkFeatureEmptyQuery, catalogueCount=el.dataset.pbWorkCatalogueCount;
   if(emptyQuery!==undefined)return 'No items found for “'+emptyQuery+'”.';
   if(catalogueCount!==undefined&&/^\d+$/.test(catalogueCount))return count(Number(catalogueCount),'item','items');
   const page=el.dataset.pbWorkFeaturePage,total=el.dataset.pbWorkFeaturePageCount,refPage=el.dataset.pbWorkFeatureRefPage;
   if(page!==undefined&&total!==undefined)return 'Page '+page+' of '+total;
   if(refPage!==undefined)return ', page '+refPage;
   const imagePage=el.dataset.pbWorkFeatureImagePage;
   if(imagePage!==undefined&&/^\d+$/.test(imagePage))return 'Page '+imagePage;
   const featureKind=el.dataset.pbWorkFeatureKind;
   if(featureKind!==undefined){
    const labels:Readonly<Record<string,string>>={'':'Item',slogan:'Slogan',feature:'Feature',design_idea:'Design idea',quantitative_evidence:'Table / metric',evidence:'Evidence',architecture:'Architecture',integration:'Integration'};
    return Object.hasOwn(labels,featureKind)?labels[featureKind]:label;
   }
   const reviewCount=el.dataset.pbWorkFeatureCount,reviewOrigin=el.dataset.pbWorkFeatureOrigin;
   if(reviewCount!==undefined&&reviewOrigin!==undefined&&/^\d+$/.test(reviewCount))
    return 'Source: '+lookup(reviewOrigin)+' · '+count(Number(reviewCount),'item','items');
   if(el.id==='work-feature-review-feedback'&&label.startsWith('آخرین ثبت: '))
    return 'Last saved: '+label.slice('آخرین ثبت: '.length);
   const section=el.closest<HTMLElement>('[data-pb-work-seed-section]')?.dataset.pbWorkSeedSection??'';
   const field=el.dataset.pbWorkSectionCopy;
   if(field&&Object.hasOwn(workResearchSectionEnglish,section)){
    const [goal,layout,required]=workResearchSectionEnglish[section];
    if(field==='title')return el.dataset.pbWorkSectionTitleEn||label;
    if(field==='goal')return goal;
    if(field==='layout')return layout;
    if(field==='required')return required;
    if(field==='layout-label')return 'Research layout idea:';
    if(field==='required-label')return 'NSP information needed:';
    const n=el.dataset.pbWorkSectionN??'',priority=el.dataset.pbWorkSectionPriority??'';
    if(field==='count'&&/^\d+$/.test(n)&&/^P\d+$/.test(priority))return priority+' · '+count(Number(n),'company','companies');
   }
   const primary=el.dataset.pbWorkPrimaryCount;
   if(primary!==undefined&&/^\d+$/.test(primary))return 'Primary Work research sources ('+count(Number(primary),'link','links')+')';
   if(/^\d+,\d+,\d+$/.test(firm)){
    const [sections,recorded,extra]=firm.split(',').map(Number);
    return count(sections,'section','sections')+' · '+count(recorded,'recorded source','recorded sources')+
      (extra?' · '+count(extra,'additional source','additional sources'):'');
   }
  }

  if(!en&&el.matches('[data-nsp-control-properties] select[data-nsp-context-profile] option[value=""]')&&label==='— Select Source —')
   return '— منبع را انتخاب کنید —';
  if(!en&&el.matches(contextGapLabel)){
   if(el.tagName==='UL'&&label==='Snapshot record field gaps')return lookup(label);
   const fields=/^Record (\S+)(?: \(project (\S+)\))? — (.+)$/.exec(label);
   const allowed=new Set(['Hotel name','Stars','Year','City','Province','Country','Coordinates','Description','Implemented systems','Photo not available in snapshot']);
   if(fields){
    const labels=fields[3].split(', ');
    if(labels.every(x=>allowed.has(x)))
     return 'رکورد '+fields[1]+(fields[2]?' (پروژه '+fields[2]+')':'')+' — '+labels.map(lookup).join('، ');
   }
  }
  if(!en&&el.matches('[data-nsp-control-properties] [data-nsp-record-gaps] summary')){
   const counts=/^Records with missing fields: (\d+) \/ (\d+)$/.exec(label);
   if(counts){const fmt=new Intl.NumberFormat('fa-IR',{useGrouping:false});return 'رکوردهای دارای فیلد ناقص: '+fmt.format(Number(counts[1]))+' / '+fmt.format(Number(counts[2]));}
  }

  if(en&&el.matches('.nsp-map-section select:is([data-v13-property="map.legendStyle"],[data-v13-property="map.legendPosition"],[data-v13-property="map.markerStyle"],[data-v13-property="map.countPosition"],[data-v13-property="map.groupBy"],[data-v13-property="map.countMode"]) option,.nsp-map-section select:is([data-v13-property="map.legendStyle"],[data-v13-property="map.legendPosition"],[data-v13-property="map.markerStyle"],[data-v13-property="map.countPosition"],[data-v13-property="map.groupBy"],[data-v13-property="map.countMode"]) + .pb-ant-island .ant-select-selection-item')&&
     Object.hasOwn(mapChoiceEnglish,label))return mapChoiceEnglish[label];

  if(en&&el.matches('[data-v16-panel=properties] select:is([data-v13-property="website.iconPosition"],[data-v13-property="website.alignment"]) option,[data-v16-panel=properties] select:is([data-v13-property="website.iconPosition"],[data-v13-property="website.alignment"]) + .pb-ant-island .ant-select-selection-item')){
   const captions:Readonly<Record<string,string>>={left:'Left',center:'Center',right:'Right',top:'Top',bottom:'Bottom'};
   if(Object.hasOwn(captions,label))return captions[label];
  }

  if(en&&el.matches('[data-nsp-hotel-props] select[data-nsp-hprop=imageRole] option,[data-nsp-hotel-props] select[data-nsp-hprop=imageRole] + .pb-ant-island .ant-select-selection-item')&&
     Object.hasOwn(hotelImageRoleEnglish,label))return hotelImageRoleEnglish[label];
  if(el.closest('[data-v16-panel=properties] [data-nsp-hotel-props]')){
   if(en&&el.matches('p.muted,label,label > span,details > summary,select[data-nsp-hprop]:is([data-nsp-hprop=preset],[data-nsp-hprop=bullet],[data-nsp-hprop=starsFormat]) option,select[data-nsp-hprop]:is([data-nsp-hprop=preset],[data-nsp-hprop=bullet],[data-nsp-hprop=starsFormat]) + .pb-ant-island .ant-select-selection-item')&&
      Object.hasOwn(hotelInspectorEnglish,label))return hotelInspectorEnglish[label];
   if(!en&&el.matches('label,label > span')&&label==='Bullet')return 'نشانهٔ فهرست';
   if(!en&&el.matches('details > summary')&&label==='Variant / نسخه و Override نمونه')return 'گونه، نسخه و تنظیمات اختصاصی نمونه';
  }
  if(en&&el instanceof HTMLOptionElement&&el.matches('[data-number-properties] select:is([name=pageNumberPosition],[name=textAlign],[name=verticalAlign]) option')&&
     label===el.value&&Object.hasOwn(pageNumberEnglishDisplay,el.value))return pageNumberEnglishDisplay[el.value];
  if(en&&el.matches('[data-number-properties]')&&label==='ویژگی‌های شماره صفحه')return 'Page number properties';
  if(en&&el.matches('[data-number-properties] p[role=status]')){
   const dependentNames=el.getAttribute('data-pb-number-dependent-names-en');
   if(dependentNames!==null&&label.startsWith(usedPrefix))return 'Reassign these pages first — '+dependentNames;
   if(label==='Visible in portfolio را فعال کنید.')return 'Turn on “Visible in portfolio” to show this number.';
   if(label==='Show on First Page را فعال کنید.')return 'Turn on “Show on First Page” to show this number on page one.';
  }
  if(el.closest('[data-v16-panel=properties] [data-ge06-panel]')){
   const fixed:Record<string,readonly [string,string]>={
    'Auto Layout · Region':['Region Auto Layout','چیدمان خودکار ناحیه'],
    'پیش‌فرض دستی است. چیدمان واکنشی فقط پس از اعمال گزینهٔ زیر فعال می‌شود.':['Manual layout is the default. Responsive layout is enabled only after applying the option below.','چیدمان دستی پیش‌فرض است. چیدمان واکنشی فقط پس از اعمال گزینهٔ زیر فعال می‌شود.'],
    'Region فرزند موجود، با ابعاد ثابت و تمام اعضای آن':['Include existing child regions at fixed dimensions, with all their members','ناحیه‌های فرزند موجود با ابعاد ثابت و همهٔ اعضایشان'],
    'تنظیم ارتفاع متن عادی پس از تعیین عرض (حداکثر ۱۰۰ کادر)':['Fit plain text height after width is set (up to 100 boxes)','تنظیم ارتفاع متن عادی پس از تعیین عرض (حداکثر ۱۰۰ کادر)'],
    'گزینه‌های تازه اختیاری‌اند. کپی سرریز Region تودرتو و تغییر نامطمئن جریان متن مجاز نیست.':['New options are optional. Copying overflow from nested regions and unsafe text-flow changes are not supported.','گزینه‌های تازه اختیاری‌اند. کپی سرریز ناحیه‌های تودرتو و تغییر نامطمئن جریان متن مجاز نیست.'],
    'واحد px سند است. اعمالِ ناقص انجام نمی‌شود. کپی سرریز اصل را نگه می‌دارد و خروجی صفحهٔ تازه را به شما واگذار می‌کند.':['Values are in document pixels. Changes apply as a whole. Copying overflow keeps the original and creates a separate continuation page.','واحد پیکسل سند است. اعمال ناقص انجام نمی‌شود. کپی سرریز اصل را نگه می‌دارد و صفحهٔ ادامه را جداگانه می‌سازد.'],
    'حاشیهٔ بالا':['Top padding','حاشیهٔ بالا'],'حاشیهٔ راست':['Right padding','حاشیهٔ راست'],
    'حاشیهٔ پایین':['Bottom padding','حاشیهٔ پایین'],'حاشیهٔ چپ':['Left padding','حاشیهٔ چپ'],
   };
   if(Object.hasOwn(fixed,label))return fixed[label][en?0:1];
   // A result may have been created directly in either locale by the legacy
   // command while these nodes survive live language switching. Re-map only
   // this system-owned status surface via the bidirectional message catalog.
   if(el.matches('[data-ge06-result]')){
    if(en&&Object.hasOwn(editorEnglish,label))return editorEnglish[label];
    if(!en&&Object.hasOwn(editorPersian,label))return editorPersian[label];
   }
   if(el.matches('[data-ge06-result]')){
    const raw=el.getAttribute('data-pb-ge06-counts')||'';
    const counts=/^(\d+),(\d+),(\d+)$/.exec(raw);
    if(counts&&counts.slice(1).every(n=>Number.isSafeInteger(Number(n)))){
     const [members,overflow,blocked]=counts.slice(1).map(Number);
     if(en)return `${members} ${members===1?'member':'members'} · ${overflow} overflow · ${blocked} locked, rotated or grouped`;
     const fmt=new Intl.NumberFormat('fa-IR',{useGrouping:false});
     return `${fmt.format(members)} عضو · ${fmt.format(overflow)} سرریز · ${fmt.format(blocked)} عضو قفل، چرخیده یا گروهی`;
    }
   }
  }

  if(!en&&el.matches('[data-v16-panel=properties] [data-v13-action=block-add-child][data-v13-type=block]')&&label==='+ Region فرزند')return '+ ناحیهٔ فرزند';
  if(en&&el.matches('[data-v16-panel=properties] select[data-v89-parent] + .pb-ant-island .ant-select-selection-item')){
   const original=el.closest('.pb-ant-island')?.previousElementSibling;
   if(original instanceof HTMLSelectElement&&original.value)return label;
  }

  if(!en&&el.closest('[data-v16-panel=properties] .object-inspector')){
   if(el.matches('select[data-nsp-image-source] option,select[data-nsp-image-source] + .pb-ant-island .ant-select-selection-item')){
    if(label==='Image Library')return 'کتابخانهٔ تصاویر';
    if(label==='Data Control')return 'کنترل داده';
   }
   if(label==='تعویض از کتابخانه فقط مرجع فایل تصویر را تغییر می‌دهد؛ کادر، Crop، ماسک، سایه، حاشیه و افکت‌ها حفظ می‌شوند. نسبت متفاوت به‌صورت پیش‌فرض کادر را با Fill پر می‌کند.')
    return 'تعویض از کتابخانه فقط مرجع فایل تصویر را عوض می‌کند. کادر، برش، ماسک، سایه، حاشیه و جلوه‌ها حفظ می‌شوند. تصویر با نسبت متفاوت، به‌طور پیش‌فرض کادر را پر می‌کند.';
  }
  if(el.closest('[data-v16-panel=properties] [data-ge-paint]')){
   const gradientOptions:Readonly<Record<string,readonly [string,string]>>={linear:['Linear','خطی'],radial:['Radial','شعاعی'],fill:['Fill','پرشدگی'],stroke:['Stroke','خط دور']};
   if(el.matches('select[data-ge-paint-field] option[value],select[data-ge-paint-field] + .pb-ant-island .ant-select-selection-item')&&Object.hasOwn(gradientOptions,label))
    return gradientOptions[label][en?0:1];
   if(!en&&label==='Gradient عنصر')return 'طیف رنگ عنصر';
  }
  if(!en&&el.closest('[data-v16-panel=properties] .ge07-paragraph')){
   if(label==='استایل پاراگراف · Typography')return 'سبک پاراگراف';
   if(label==='گام Baseline در همین کادر (۰ خاموش)')return 'گام خط پایه در همین کادر (۰ یعنی خاموش)';
   if(label==='Tracking فقط روی دنباله‌های لاتین است و اتصال حروف فارسی تغییر نمی‌کند.')return 'فاصله‌گذاری فقط برای دنباله‌های لاتین است و اتصال حروف فارسی تغییر نمی‌کند.';
  }
  if(el.matches('.v18-color-toggle')&&el.closest('[data-v16-panel=properties]')){
   const website=el.closest<HTMLElement>('[data-v18-for^="property:website."]')?.dataset.v18For;
   const value=/(#[a-fA-F0-9]{6})$/.exec(label)?.[1];
   if(value&&website==='property:website.fontColor')return (en?'Choose font color; ':'انتخاب رنگ قلم؛ ')+value;
   if(value&&website==='property:website.iconColor')return (en?'Choose icon color; ':'انتخاب رنگ نماد؛ ')+value;
   const mapLabel=el.closest('[data-v18-for^="property:map."]')?.querySelector('[data-pb-map-label]')?.getAttribute('data-pb-map-label');
   if(value&&mapLabel)return (en?'Choose ':'انتخاب ')+lookup(mapLabel)+(en?'; ':'؛ ')+value;
  }
  if(en&&el.closest('[data-v16-panel=properties]')){
   if(el.matches('p[data-pb-linked-style-name]')){
    const name=el.getAttribute('data-pb-linked-style-name')??'';
    return 'Font, size, weight and color come from the shared style “'+name+'”. Detach the style before making manual changes.';
   }
   if(el.matches('.object-inspector .v18-color-current')&&label==='شفاف')return 'Transparent';
   if(el.matches('.ant-select-selection-item')){
    const original=el.closest('.pb-ant-island')?.previousElementSibling;
    if(original instanceof HTMLSelectElement){
     if(original.matches('[data-v13-property=fontFamily],[data-v13-property=styleId],[data-v93-link]')&&original.value!=='')return label;
     if(original.matches('[data-ge07-paragraph=preset]'))return lookup(label);
    }
   }
   if(el.matches('.object-inspector select[data-v13-property=fontFamily] option[value=""],.object-inspector select[data-v13-property=fontFamily] + .pb-ant-island .ant-select-selection-item')){
    const pageFont=/^از صفحه \((.+)\)$/.exec(label);
    if(pageFont)return 'From page ('+pageFont[1]+')';
   }
   if(el.matches('.object-inspector .v18-color-toggle')){
    const color=/^(انتخاب رنگ(?: متن| پس‌زمینهٔ عنصر| حاشیه| خط)?)[؛;] (#[a-fA-F0-9]{3,8}|شفاف)$/.exec(label);
    if(color)return lookup(color[1])+'; '+(color[2]==='شفاف'?'Transparent':color[2]);
   }
  }

  if(el.matches('.v284-toolbar .v83-guide-panel .ge04-options > legend')&&label==='Smart Guides و Grid'){
   return en?'Smart guides and grid':'راهنماهای هوشمند و شبکه';
  }
  if(en&&el.matches('.v284-toolbar .v83-guide-row > span:first-child')){
   if(label==='عمودی')return 'Vertical';
   if(label==='افقی')return 'Horizontal';
  }
  if(en&&el.closest('.v284-toolbar')){
   if(Object.hasOwn(toolbarEnglish,label))return toolbarEnglish[label];
   const guide=/^(نمایش راهنماها|پنهان‌کردن راهنماها|راهنماهای این صفحه) \((\d+)\)$/.exec(label);
   if(guide)return (guide[1]==='نمایش راهنماها'?'Show guides':guide[1]==='پنهان‌کردن راهنماها'?'Hide guides':'Guides on this page')+' ('+guide[2]+')';
   const units=/^تعداد واحدهای انتخاب‌شده: (\d+) — گروه و Region Block هرکدام یک واحد هستند\.$/.exec(label);
   if(units)return 'Selected units: '+units[1]+' — groups and region blocks each count as one unit.';
   if(el.matches('input[data-v96-align-gap]')&&label.includes('فاصلهٔ دلخواه'))return 'Spacing (mm; leave blank for automatic distribution)';
   if(el.matches('.v284-toolbar .ant-select-selection-search-input')&&label.startsWith('Align relative to'))return 'Align relative to';
  }

  if(en&&el.matches('.v275-leave-dialog [data-v275-leave-message][data-pb-leave-name-en]'))return 'You changed “'+el.getAttribute('data-pb-leave-name-en')+'”. Save your changes?';
  if(en&&el.matches(componentLifecycle)){
   if(el.matches('[data-nsp-def-action=dependencies]'))return 'Dependencies';
   if(el.matches('[data-nsp-def-action=toggle]'))return el.closest('tr')?.querySelector('[data-pb-component-status]')?.getAttribute('data-pb-component-status')==='draft'?'Publish':'Deactivate';
   if(el.matches('[data-v137-action=detach-component]'))return 'Detach Component';
   if(el instanceof HTMLButtonElement&&el.matches('[data-nsp-upgrade-action=link]'))return el.value==='pinned'?'Pin Displayed Revision':'Link This Instance Live';
  }
  if(en&&el.matches(nspEditorLabel)){
   const item=el.getAttribute('data-pb-nsp-editor-label')??'';
   if(Object.hasOwn(nspEditorEnglish,item))return nspEditorEnglish[item];
  }
  if(!en&&el.matches(nspEditorBase)){
   const item=el instanceof HTMLOptionElement?el.value:el.getAttribute('data-pb-nsp-base-type')??'';
   if(Object.hasOwn(builtinComponentPersian,item))return builtinComponentPersian[item];
  }
  if(!en&&el.matches(builtinComponentName)){
   const kind=el.getAttribute('data-pb-builtin-component')??'';
   if(Object.hasOwn(builtinComponentPersian,kind))return builtinComponentPersian[kind];
  }
  if(en&&el.matches(componentHelp)){
   const item=el.getAttribute('data-pb-component-help')??'';
   if(Object.hasOwn(componentHelpEnglish,item))return componentHelpEnglish[item];
  }
  if(en&&el.matches(componentCompare)&&label==='نسخهٔ قدیمی برای مقایسه')return 'Older revision to compare';
  if(en&&el.matches(componentActions)){
   const action=el.getAttribute('data-v137-action')??el.getAttribute('data-nsp-def-action')??'';
   if(Object.hasOwn(componentActionEnglish,action))return componentActionEnglish[action];
  }
  if(en&&el.matches(componentStatuses)){
   const status=el.getAttribute('data-pb-component-status')??'';
   if(Object.hasOwn(componentStatusEnglish,status))return componentStatusEnglish[status];
  }
  if(en&&el.matches(componentsCount)){
   const type=el.getAttribute('data-pb-component-count'),raw=el.getAttribute('data-pb-count')??'';
   if((type==='builtin'||type==='personal')&&/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw)))
    return (type==='builtin'?'NSP Components':'Personal Components')+' ('+imageCountFormat.format(Number(raw))+')';
  }
  if(en&&el.matches(styleEmpty)&&label==='هنوز استایلی وجود ندارد.')return 'No styles yet.';
  if(en&&el.matches('.v93-style-library [data-ge27-reflow-style]')){
   const current=/^بازآرایی پورتفولیوی فعال \((\d+)\)$/.exec(label);
   if(current)return 'Reflow active portfolio ('+current[1]+')';
  }
  if(en&&el.matches(styleNameExample)&&label==='عنوان اصلی')return 'Main Title';
  if(en&&el.matches(fontPicker)){
   if(Object.hasOwn(pickerEnglish,label))return pickerEnglish[label];
   if(el.matches('[data-font-dialog] [role=status]')){
    const found=/^(\d+) خانوادهٔ فونت از این کامپیوتر خوانده شد\.$/.exec(label);
    if(found)return found[1]+(found[1]==='1'?' font family was':' font families were')+' read from this computer.';
    const imported=/^(\d+) نام از فهرست ویندوز خوانده شد\.$/.exec(label);
    if(imported)return imported[1]+(imported[1]==='1'?' name was':' names were')+' imported from the Windows list.';
   }
  }
  if(en&&el instanceof HTMLOptionElement&&el.matches(styleWeightOptions))return el.value==='normal'?'Regular':'Bold';
  if(en&&el.matches(styleLibraryField)){
   const key=el.getAttribute('data-pb-style-library-field')??'';
   if(Object.hasOwn(styleLibraryFieldLabels,key))return styleLibraryFieldLabels[key];
  }
  if(en&&el.matches(styleLibraryGuide))return 'Styles are shared across projects and templates. Linked text gets its color, font, size, and weight from this library. Object size and position stay independent.';
   if(el.matches(styleLibraryUses)){
   const count=el.getAttribute('data-pb-style-library-uses')??'';
   if(/^\d+$/.test(count)&&Number.isSafeInteger(Number(count)))return en?'Linked text objects: '+imageCountFormat.format(Number(count))+' · Changes apply across projects.':'متن‌های متصل: '+imageCountFormat.format(Number(count))+' · تغییرات در همه پروژه‌ها جاری می‌شود.';
  }
  if(el.matches(imageEditor)){
   const tile=/^(برش و ماسک تصویر|فیلترهای غیرمخرب تصویر) — Tile (\d+)$/.exec(label);
   if(tile)return (en?t(tile[1]):tile[1])+' — '+(en?'Tile ':'کاشی ')+tile[2];
   const removeStop=/^حذف ایستگاه (\d+)$/.exec(label);
   if(en&&removeStop)return 'Remove gradient stop '+removeStop[1];
   return en?t(label):imageEditorFa[label]??label;
  }
  if(el.matches(imageCount)){
   const deleting=el.hasAttribute('data-v222-delete-count');
   const selected=el.hasAttribute('data-v222-selection-count');
   const raw=el.getAttribute(deleting?'data-v222-delete-count':selected?'data-v222-selection-count':'data-v222-results-count')??'';
   const n=/^\d+$/.test(raw)?Number(raw):NaN;
   if(deleting&&Number.isSafeInteger(n))return (en?'Delete selected':'حذف انتخاب‌شده')+' ('+imageCountFormat.format(n)+')';
   if(Number.isSafeInteger(n))return imageCountFormat.format(n)+(en?(n===1?' image':' images'):' تصویر')+(selected?(en?' selected':' انتخاب‌شده'):'');
  }
  if(el instanceof HTMLElement&&el.matches(historyChrome)){
   const {pbHistoryScope:scope,pbHistoryApplied:applied,pbHistoryRedo:redo,pbHistoryAction:action,pbHistoryItems:items,pbHistoryName:name,pbHistoryNameEn:nameEn,pbHistoryField:fieldKey,pbHistoryFieldLabel:fieldLabel}=el.dataset;
   const numberFormat=new Intl.NumberFormat(en?'en':'fa-IR',{useGrouping:false});
   if(el.matches('.v91-history-index')&&/^\d+$/.test(label))return numberFormat.format(Number(label));
   if(action==='multi-property'&&fieldKey&&fieldLabel&&Object.hasOwn(multiFieldEnglish,fieldKey))
    return (en?'Group edit · ':'ویرایش گروهی · ')+multiPropertyCaption(fieldKey,fieldLabel,en);
   const countedActions:Readonly<Record<string,readonly [string,string]>>={'smart-duplicate':['Smart duplicate','تکثیر هوشمند'],align:['Align','تراز'],distribute:['Distribute','فاصله‌گذاری']};
   if(action&&Object.hasOwn(countedActions,action)&&items&&/^\d+$/.test(items)&&Number.isSafeInteger(Number(items))){
    const n=Number(items),count=numberFormat.format(n),[enTitle,faTitle]=countedActions[action];
    return en?enTitle+' · '+count+(n===1?' object':' objects'):faTitle+' '+count+' عنصر';
   }
   if(!en){
    if(el.hasAttribute('data-pb-history-label')&&label==='تغییر جهت صفحه (Portrait / Landscape)')return 'تغییر حالت کاغذ (عمودی / افقی)';
    if(el.hasAttribute('data-pb-history-label')&&label==='اعمال Auto Layout')return 'اعمال چیدمان خودکار';
    if(el.hasAttribute('data-pb-history-label')&&label==='قیود عضو Auto Layout')return 'قیود عضو چیدمان خودکار';
    if(applied!==undefined&&redo!==undefined&&/^\d+$/.test(applied)&&/^\d+$/.test(redo))return numberFormat.format(Number(applied))+' مرحله انجام‌شده · '+numberFormat.format(Number(redo))+' مرحله قابل انجام دوباره';
    return label;
   }
   if(scope==='page'||scope==='template')return 'History for this '+scope+' is kept for this session only. The last 100 edits are recorded; zoom and pan are not.';
   if(applied!==undefined&&redo!==undefined&&/^\d+$/.test(applied)&&/^\d+$/.test(redo))return applied+(applied==='1'?' step applied':' steps applied')+' · '+redo+' available to redo';
   const verbs:Readonly<Record<string,string>>={add:'Add',remove:'Delete',edit:'Edit'};
   if(action&&Object.hasOwn(verbs,action)&&items&&/^\d+$/.test(items))
    return verbs[action]+' '+(items==='1'?(action==='add'&&el.dataset.pbHistoryGeneratedText==='1'?'text':
      action==='add'&&el.dataset.pbHistoryGeneratedBuiltin==='shape'?'rectangle':
      action==='add'&&el.dataset.pbHistoryGeneratedBuiltin==='line'?'line':nameEn||name||'object'):items+' objects');
   const labels:Readonly<Record<string,string>>={'آغاز تاریخچه':'Start of history','تغییر اندازهٔ گروه':'Resize group','چرخش انتخاب':'Rotate selection','اعمال Auto Layout':'Apply Auto Layout','قیود عضو Auto Layout':'Auto Layout member constraints','چسباندن با حفظ هندسه':'Paste preserving geometry','تغییر لایه‌ها':'Change layers','تغییر ترتیب عناصر':'Reorder objects','تغییر جهت صفحه (Portrait / Landscape)':'Change paper orientation','تغییر اندازه کاغذ':'Change paper size','تغییر جهت نوشتار صفحه':'Change page direction','تغییر پس‌زمینه صفحه':'Change page background','تغییر تنظیمات صفحه':'Change page settings','تغییر عنوان صفحه':'Rename page','تغییر خطوط راهنمای صفحه':'Change page guides','ویرایش ویژگی‌ها یا ارث‌بری':'Edit properties or inheritance'};
   if(Object.hasOwn(labels,label))return labels[label];
   const fallback=/^تغییر (آینده )?(\d+)$/.exec(label);
   if(fallback)return (fallback[1]?'Future change ':'Change ')+fallback[2];
   return label;
  }
  if(!en&&el instanceof HTMLElement&&el.matches(layerChrome)){
   const {pbLayerCount:count,pbLayerSelection:selection}=el.dataset;
   if(count!==undefined&&/^\d+$/.test(count)&&selection!==undefined&&/^\d+$/.test(selection)){
    const digits=new Intl.NumberFormat('fa');
    return digits.format(Number(count))+' لایه'+(selection==='0'?'':' · '+digits.format(Number(selection))+' انتخاب');
   }
  }
  if(en&&el instanceof HTMLElement&&el.matches(layerChrome)){
   if(el.matches('span[data-pb-layer-system-default]'))return 'Default layer';
   if(el.matches('span[data-pb-layer-generated-en]'))return el.dataset.pbLayerGeneratedEn??label;
   const {pbLayerRoot:scope,pbLayerOwner:owner,pbLayerCount:count,pbLayerSelection:selection}=el.dataset;
   const scopes:Readonly<Record<string,string>>={page:'Page',template:'Template',component:'Component'};
   if(scope&&Object.hasOwn(scopes,scope))return scopes[scope]+' · '+(el.dataset.pbLayerOwnerEn||owner||'Unnamed');
   if(count!==undefined&&/^\d+$/.test(count)&&selection!==undefined&&/^\d+$/.test(selection))
    return count+(count==='1'?' layer':' layers')+(selection==='0'?'':' · '+selection+' selected');
   if(label==='لایهٔ جدید')return 'New layer';
   if(label==='جابجایی عناصر و لایه‌های محلی مجاز است. Ctrl / Shift: انتخاب چندتایی.')return 'Move local objects and layers. Use Ctrl or Shift to select multiple items.';
   if(label==='حذف')return 'Delete';
  }
  if(en&&el.matches(defaultNameLabels))return el.getAttribute('data-pb-default-name-en')??el.getAttribute('data-pb-template-group-name-en')??label;
  if(en&&el.matches('.v206-library [data-pb-template-visible-count]')){
   const raw=el.getAttribute('data-pb-template-visible-count')??'';
   const n=/^\d+$/.test(raw)?Number(raw):NaN;
   if(Number.isSafeInteger(n))return new Intl.NumberFormat('en').format(n)+(n===1?' template':' templates')+
    (el.getAttribute('data-pb-template-count-scope')==='group'?' in this group and its subgroups':' in the library');
  }
  if(!en&&el instanceof HTMLOptionElement&&
     el.matches('[data-number-properties] select[name="pageNumberShape"] option,[data-v16-panel] select[data-v13-property="pageNumberShape"] option')&&
     Object.hasOwn(pageNumberShapeLabels,el.value))return pageNumberShapeLabels[el.value];
  if(el.matches(portfolioCounts)&&el instanceof HTMLElement)return portfolioPageCount(el.dataset.pbPortfolioPageCount)??label;
  if(el.matches(portfolioPageMeta)){
   const creator=el.getAttribute('data-pb-page-creator');
   if(creator==='missing')return en?'Not recorded':'ثبت نشده';
   if(creator==='local-default')return en?'Local user':'کاربر محلی';
   const raw=el.getAttribute('data-pb-page-created-date')??'';
   const ms=raw?Number(raw):NaN;
   return Number.isSafeInteger(ms)&&Number.isFinite(new Date(ms).getTime())?pageCreatedFormat.format(ms):(en?'Not recorded':'ثبت نشده');
  }
  if(en&&el.matches('[data-v18-reset-style]')){
   const reset=/^بازگشت (.+) به پیش‌فرض$/.exec(label);
   if(reset)return 'Reset '+t(reset[1])+' to default';
  }
  if(!en&&el.matches('[data-nsp-map-last-loaded]'))return label.replace(/^Last Loaded: /,'آخرین بارگذاری: ');
  if(el.matches('[data-v244-format]'))return label.replace(/ · (Landscape \/ افقی|Portrait \/ عمودی)$/,(_,pair:string)=>' · '+pair.split(' / ')[en?0:1]);
  if(en&&el.matches('.v85-sidebar-head > strong'))return el.getAttribute('data-pb-pages-heading-en')??label.replace(/^صفحات «(.+)»$/, 'Pages “$1”');
  if(en&&el.matches('.v85-sidebar-head > small'))return label.replace(/^(\d+) صفحه · جابه‌جایی با کشیدن یا فلش‌ها$/,(_,n:string)=>n+(n==='1'?' page':' pages')+' · Drag or use arrows to reorder');
  if(en&&el.matches('[data-v85-page]')&&el.hasAttribute('data-pb-v85-row-label-en'))return el.getAttribute('data-pb-v85-row-label-en')??label;
  if(en&&el.matches('[data-v85-page],.v288-edit-visible'))return label.replace(/^ویرایش صفحه (\d+)(?:، (.*))?$/,(_,n:string,name?:string)=>'Edit page '+n+(name?', '+name:''));
  if(en&&el.matches('.v287-current-page > span'))return label.replace(/^نمایش: (\d+) از (\d+)(?: \| ویرایش: (\d+))?$/,(_,n:string,total:string,active?:string)=>'Viewing '+n+' of '+total+(active?' | Editing '+active:''));
  if(el.matches('[data-nsp-control-properties] p.muted')){
   const status=/^(Status|Last Successful Sync|Record Count): (.+)$/.exec(label);
   if(status){
    const value=status[2];
    if(status[1]==='Last Successful Sync'&&/^\d{4}-\d{2}-\d{2}T/.test(value)){
     const time=new Date(value);
     if(!Number.isNaN(time.getTime()))return lookup(status[1])+': '+(en?syncTimeEn:syncTimeFa).format(time)+(en?' (Tehran)':' (تهران)');
    }
    if(!en){
     const display=status[1]==='Record Count'&&/^\d+$/.test(value)?new Intl.NumberFormat('fa-IR',{useGrouping:false}).format(Number(value)):status[1]==='Status'?lookup(value):value;
     return lookup(status[1])+': '+display;
    }
   }
   if(!en){
    const progress=/^Images: (\d+) \/ (\d+)(?: · Failed: (\d+))?$/.exec(label);
    if(progress){
     const fmt=new Intl.NumberFormat('fa-IR',{useGrouping:false});
     return 'تصاویر: '+fmt.format(Number(progress[1]))+' / '+fmt.format(Number(progress[2]))+
      (progress[3]===undefined?'':' · ناموفق: '+fmt.format(Number(progress[3])));
    }
   }
   // Reuse known Office diagnostics at this system-owned status boundary.
   if(!en&&(Object.hasOwn(officeDiagnosticLabels,label)||/^Office request failed(?: \(HTTP \d{3}\))?\.?$/.test(label)))return officeText(label);
  }
  return lookup(label);
 }
 const originals=new Map<Text,[string,string]>();
 function translate(el:Element){
  if(el.matches('[data-nsp-control-properties] option:is([value="static"],[value="live"])')&&
     !(el.parentElement?.querySelector('option[value="static"]')&&el.parentElement.querySelector('option[value="live"]')))return;
  const definition=el.closest('[data-nsp-insert]');
  if(definition&&!definition.matches('[data-nsp-insert="nsp-hotel-text"],[data-nsp-insert="nsp-hotel-view"],[data-nsp-insert="nsp-hotel-grid"]'))return;
  if(ownsContent(el)||el.closest('[data-pb-locale-autonym]'))return;
  if(!el.matches(tray)&&!(el.matches(systemControlName)&&!el.closest(protectedContent))&&el.closest(skip))return;
  if(el.matches(contextGapLabel)||el.matches(controlType)||el.matches(systemControlName)||el.matches(designerA11y)||el.matches(imageEditor)||el.matches(imageLibraryPicker)||el.matches(styleNameExample)||el.matches(fontPicker)||el.matches(styleLibraryActions)||el.matches(workChrome)||el.matches(layerEye)||el.matches(layerObjectControl)||el.matches(templateSearch)||el.matches(portfolioCommands)||el.matches(portfolioCardChrome)||el.matches(portfolioPageControls)||el.matches(componentCardTooltip)||el.matches(componentCompare)||el.matches('button[data-v268-import-zip]')||el.matches(pageUI)||el.matches(propertyUI)||el.matches(chromeControls)||el.matches(tray)||el.matches('[data-nsp-tray-menu],[data-nsp-tray-menu] button,[data-number-properties] input,[data-number-properties] select,.nsp-tool-item')){
   const attrs=el.matches('.v18-color-sv')?['aria-label','title','aria-valuetext']:el.matches('.work-research input[type=search],.work-feature-review textarea[data-pb-work-feature-ui]')||el.matches('input[data-v96-align-gap]')||el.matches(styleNameExample)||el.matches('.v206-library input[data-v137-search],.v222-explorer input[data-v222-search],.v222-picker input[data-v222-pick-search],dialog[data-font-dialog] input[name=family]')?['aria-label','title','placeholder']:['aria-label','title'];
   for(const attr of attrs){
    const value=el.getAttribute(attr);
    if(!value)continue;
    const swatch=en&&el instanceof HTMLElement&&el.matches(paletteSwatch)?el.dataset.v18Color:undefined;
    const translated=swatch&&paletteNames[swatch]
     ?paletteNames[swatch]+(attr==='title'?' · '+swatch.toUpperCase():' '+swatch)
     :en&&el instanceof HTMLElement&&el.matches(layerObjectControl)
     ?(el.dataset.v13Action==='rename-object'?'Rename':el.getAttribute('aria-pressed')==='true'?'Unlock':'Lock')+(attr==='title'?' object':' '+(el.dataset.pbObjectNameEn||el.dataset.pbLayerObjectName||'object'))
     :en&&el instanceof HTMLElement&&el.matches(layerEye)
     ?(el.getAttribute('aria-pressed')==='true'?'Hide ':'Show ')+(attr==='title'?'layer':el.hasAttribute('data-pb-layer-system-default')?'default layer':el.dataset.pbLayerGeneratedEn??el.dataset.pbLayerCaption??'layer')
     :en&&attr==='aria-label'&&el instanceof HTMLElement&&el.hasAttribute('data-pb-portfolio-more')
     ?'More portfolio actions: '+(el.dataset.pbPortfolioMoreEn??el.dataset.pbPortfolioMore??'')
     :en&&attr==='aria-label'&&el.matches(designerA11y)?designerA11yEn.get(value)??value
     :en&&attr==='aria-label'&&el.matches('.v222-explorer [data-pb-v222-folder-label]')
      ?t('عملیات پوشه')+' — '+(el.getAttribute('data-pb-v222-folder-label')??'')
     :en&&attr==='aria-label'&&el.matches('.v206-library [data-pb-template-menu-trigger][data-pb-menu-aria-en]')
      ?el.getAttribute('data-pb-menu-aria-en')??value
      :en&&attr==='title'&&el.matches(componentCardTooltip)&&value==='درج کامپوننت در صفحه'?'Insert component on page'
      :el.matches(templateSearch)||el.matches(portfolioCommands)||el.matches(portfolioCardChrome)||el.matches(portfolioPageControls)?t(value):uiText(el,value);
    if(value===translated)continue;
    let saved=attributes.get(el);
    if(!saved){saved=new Map();attributes.set(el,saved);}
    saved.set(attr,[value,translated]);el.setAttribute(attr,translated);
   }
  }
  if(el.matches(tray)||el.matches('[data-v85-page],input,textarea,select'))return;
  for(const node of el.childNodes){
   if(!(node instanceof Text))continue;
   const source=node.data,label=source.trim();
   if(!label)continue;
   const translation=en&&el.matches('[data-v218-drop-side]')?designerA11yEn.get(label)??label:el.matches(imageEditor)||el.matches('[data-pb-template-visible-count]')?uiText(el,label):el.matches(templateSearch)||el.matches(portfolioCommands)||el.matches('[data-pb-portfolio-empty]')||el.matches(portfolioPageHeadings)||el.matches('.v225-no-pages,.v232-open-page,[data-pb-page-template-status]')?t(label):uiText(el,label);
   if(translation===label)continue;
   const result=source.replace(label,()=>translation);
   originals.set(node,[source,result]);node.data=result;
  }
 }
 // The rotate handle is generated, non-printing editor chrome, even though
 // its overlay is mounted within the protected paper. Touch only these exact
 // system-owned attributes and leave authored document text/attributes alone.
 const rotationHandle='[data-ge03-tools].no-print > button.ge03-rotate[data-ge03-mode="rotate"]';
 const rotationLabels=[
  ['aria-label','چرخش انتخاب؛ Shift گام ۱۵ درجه','Rotate selection; Shift: 15° steps'],
  ['title','چرخش؛ Shift گام ۱۵ درجه، کلید چپ/راست گام ۱ درجه','Rotate; Shift: 15° steps, Left/Right: 1° steps']
 ] as const;
 function translateRotationHandle(el:Element){
  for(const [attr,fa,english] of rotationLabels){
   const current=el.getAttribute(attr),desired=en?english:fa;
   if((current===fa||current===english)&&current!==desired)el.setAttribute(attr,desired);
  }
 }
 // Non-printing frame handles are generated editor chrome, not document text.
 const resizeHandle='.v13-editor-document .v13-object.v13-editable.v13-is-selected[data-v13-object-id] > span.v13-resize-handle[data-v13-resize][data-resize="1"]';
 const resizeHandleLabels:Readonly<Record<string,readonly [string,string]>>={
  nw:['بالا چپ','top left'],n:['بالا','top'],ne:['بالا راست','top right'],e:['راست','right'],
  se:['پایین راست','bottom right'],s:['پایین','bottom'],sw:['پایین چپ','bottom left'],w:['چپ','left']
 };
 function translateResizeHandle(el:Element){
  const direction=el.getAttribute('data-v13-resize')??'';
  if(!Object.hasOwn(resizeHandleLabels,direction))return;
  const [fa,english]=resizeHandleLabels[direction];
  const source='تغییر اندازه از '+fa,translated='Resize from '+english;
  const current=el.getAttribute('title'),desired=en?translated:source;
  if((current===source||current===translated)&&current!==desired)el.setAttribute('title',desired);
 }
 // Group handles also live within protected document content. Translate
 // only exact generated chrome attributes, including physical corner labels.
 const groupResizeHandle='[data-ge03-tools].no-print > [data-ge03-group-box] > button.ge03-group-handle[data-ge03-mode="group-resize"][data-ge03-corner]';
 function translateGroupResizeHandle(el:Element){
  const corner=el.getAttribute('data-ge03-corner')??'';
  if(!['nw','ne','se','sw'].includes(corner))return;
  const [fa,english]=resizeHandleLabels[corner];
  const oldAria='تغییر اندازهٔ گروه از '+corner,faAria='تغییر اندازهٔ گروه از '+fa,enAria='Resize group from '+english;
  const aria=el.getAttribute('aria-label'),desired=en?enAria:faAria;
  if((aria===oldAria||aria===faAria||aria===enAria)&&aria!==desired)el.setAttribute('aria-label',desired);
  const faTitle='تغییر اندازهٔ متناسب گروه؛ Ctrl/Cmd از مرکز',enTitle='Resize group proportionally; Ctrl/Cmd from center';
  const title=el.getAttribute('title'),desiredTitle=en?enTitle:faTitle;
  if((title===faTitle||title===enTitle)&&title!==desiredTitle)el.setAttribute('title',desiredTitle);
 }
 // Localize only the renderer's generated non-printing tile controls.
 const tileAdd='.v13-editor-document .v13-object.v13-editable.v13-is-selected[data-v13-object-id] > button.v72-tile-plus.no-print[data-v72-add]:is([data-v72-add="cols"],[data-v72-add="rows"])';
 function translateTileAdd(el:Element){
  const kind=el.getAttribute('data-v72-add');
  const labels=kind==='cols'?[['aria-label','افزودن عکس به سمت راست','Add image to the right'],['title','افزودن عکس به راست','Add image to the right']]:
   kind==='rows'?[['aria-label','افزودن ردیف پایین','Add row below'],['title','افزودن ردیف پایین','Add row below']]:[];
  for(const [attr,fa,english] of labels){
   const current=el.getAttribute(attr),desired=en?english:fa;
   if((current===fa||current===english)&&current!==desired)el.setAttribute(attr,desired);
  }
 }
 // Only the engine's own non-printing guide overlays carry these labels.
 const canvasGuide='.v83-guides.no-print > button.v83-guide[data-v83-guide],.v208-ruler.no-print > button.v208-ruler-handle[data-v83-guide]';
 function translateCanvasGuide(el:Element){
  const axis=el.matches('.v83-guide-x,.v208-ruler-x')?'x':el.matches('.v83-guide-y,.v208-ruler-y')?'y':null;
  if(!axis)return;
  const faAxis=axis==='x'?'عمودی':'افقی',enAxis=axis==='x'?'vertical':'horizontal';
  const handle=el.matches('.v208-ruler-handle');
  const faTitle=handle?'جابجایی راهنمای '+faAxis:'راهنمای '+faAxis;
  const enTitle=handle?'Move '+enAxis+' guide':(axis==='x'?'Vertical':'Horizontal')+' guide';
  function translateAttribute(attr:string,fa:string,english:string,faSuffix:string){
   const current=el.getAttribute(attr);
   if(!current)return;
   for(const [prefix,suffix] of [[fa,faSuffix],[english,' mm']]){
    if(!current.startsWith(prefix)||!current.endsWith(suffix))continue;
    const value=current.slice(prefix.length,current.length-suffix.length);
    if(!/^\d+\.\d$/.test(value))continue;
    const desired=en?english+value+' mm':fa+value+faSuffix;
    if(current!==desired)el.setAttribute(attr,desired);
    return;
   }
  }
  translateAttribute('title',faTitle+' — ',enTitle+' — ',' mm');
  if(handle)translateAttribute('aria-label',faTitle+': ',enTitle+': ',' میلی‌متر');
 }
 const inlineTextChrome='[data-ge07-inline-tools].no-print > :is(button,input,[role=status])';
 const inlineTextLabels=[
  ['Bold','Bold','پررنگ'],['Italic','Italic','مورب'],['RTL','RTL','RTL'],['LTR','LTR','LTR'],
  ['اعمال رنگ','Apply color','اعمال رنگ'],['استایل تأکید','Emphasis style','سبک تأکیدی'],['استایل عادی','Normal style','سبک عادی']
 ] as const;
 function translateInlineTextChrome(el:Element){
  const pair=(current:string|null,source:string,english:string,persian:string)=>
   current===source||current===english||current===persian?(en?english:persian):null;
  if(el.tagName==='INPUT'){
   const current=el.getAttribute('aria-label'),desired=pair(current,'رنگ آزاد نویسه','Custom character color','رنگ آزاد نویسه');
   if(desired&&desired!==current)el.setAttribute('aria-label',desired);
  }
  if(el.tagName==='BUTTON'){
   for(const [source,english,persian] of inlineTextLabels){
    const value=el.textContent, desired=pair(value,source,english,persian);
    if(!desired)continue;
    if(value!==desired)el.textContent=desired;
    const label='استایل انتخاب: '+source, nameEn='Selection style: '+english, nameFa='سبک انتخاب: '+persian;
    const current=el.getAttribute('aria-label'),name=pair(current,label,nameEn,nameFa);
    if(name&&name!==current)el.setAttribute('aria-label',name);
    return;
   }
  }
  if(el.getAttribute('role')==='status'){
   const value=el.textContent;
   const messages=[
    ['ابتدا بخشی از متن را انتخاب کنید.','Select part of the text first.'],
    ['استایل ثبت موقت شد؛ Ctrl+Enter برای اعمال.','Style staged. Press Ctrl+Enter to apply.'],
    ['متن در کادر جا نمی‌شود. پس از ثبت، برای ساخت صفحات ادامه فرمان تقسیم / بازآرایی متن را اجرا کنید.','Text does not fit the frame. After saving, use Split / reflow text to create continuation pages.']
   ] as const;
   for(const [fa,english] of messages){
    const desired=pair(value,fa,english,fa);
    if(desired&&desired!==value)el.textContent=desired;
   }
  }
 }
 const canvasTextEditor='textarea[data-v18-inline-editor]';
 function translateCanvasTextEditor(el:Element){
  const fa='ویرایش متن روی بوم',english='Edit canvas text',current=el.getAttribute('aria-label');
  const desired=en?english:fa;
  if((current===fa||current===english)&&current!==desired)el.setAttribute('aria-label',desired);
 }
 const canvasPageRegion='.v287-page-stack > .v287-page-slot[data-v287-page][data-pb-v287-page-label-en]';
 function translateCanvasPageRegion(el:Element){
  const fa=el.getAttribute('data-pb-v287-page-label-fa'),english=el.getAttribute('data-pb-v287-page-label-en'),current=el.getAttribute('aria-label');
  const desired=en?english:fa;
  if(desired&&(current===fa||current===english)&&current!==desired)el.setAttribute('aria-label',desired);
 }
 // The renderer marks only its own editor-only status spans. The map SVG,
 // document label language, imported labels and print output remain untouched.
 const canvasImageEmpty='[data-v13-canvas-host] [data-v13-object-token] .v13-image-placeholder[data-pb-editor-image-empty]';
 function translateCanvasImageEmpty(el:Element){
  const fa='تصویر انتخاب نشده',english='No image selected',current=el.textContent;
  const desired=en?english:fa;
  if((current===fa||current===english)&&current!==desired)el.textContent=desired;
 }
 const canvasMapBadge='[data-v13-canvas-host] [data-v13-object-token] span.no-print[data-pb-map-badge-en][data-pb-map-badge-fa]';
 function translateCanvasMapBadge(el:Element){
  const fa=el.getAttribute('data-pb-map-badge-fa'),english=el.getAttribute('data-pb-map-badge-en'),current=el.textContent;
  const desired=en?english:fa;
  if(desired&&(current===fa||current===english)&&current!==desired)el.textContent=desired;
 }
 // This warning is generated only for the editor. Preserve the canonical issue
 // attribute used by diagnostics and never translate the underlying artwork.
 const canvasHotelWarning='[data-v13-canvas-host] [data-v13-object-token] .nsp-layout-warning[data-pb-hotel-warning]';
 const hotelWarnings:Readonly<Record<string,string>>={
  'یک سیستم انتخاب‌شده در System Logos تعریف نشده است.':'A selected system is not defined in System Logos.',
  'کادر Hotel Names برای نمایش متن کافی نیست.':'The Hotel Names frame is too small to display the text.',
  'تمام متن Hotel Names در کادر جا نمی‌شود؛ ارتفاع یا عرض را افزایش دهید.':'Not all Hotel Names text fits in the frame; increase its height or width.',
  'اندازهٔ واقعی Hotel Names قابل تأیید نیست؛ کادر و فونت را بررسی کنید.':'The actual Hotel Names text size could not be verified; check the frame and font.',
  'بخشی از Hotel Names در کادر جا نمی‌شود؛ کادر را بزرگ یا متن را تنظیم کنید.':'Part of the Hotel Names text does not fit; enlarge the frame or adjust the text.',
  'متن یکی از فیلدهای کارت هتل در کادر نهایی با حداقل اندازهٔ فونت جا نمی‌شود یا قابل اندازه‌گیری نیست؛ کادر را بزرگ کنید.':'A hotel card field does not fit at the minimum font size or cannot be measured; enlarge the frame.',
  'فضای نمایش یک فیلد هتل کافی نیست؛ داده حذف نشده است.':'There is not enough space for a hotel field; no data was deleted.',
  'فضای نمایش سیستم‌های هتل کافی نیست.':'There is not enough space to display the hotel systems.',
  'همهٔ سیستم‌های اجراشده در کارت جا نمی‌شوند؛ اندازه یا چیدمان را تغییر دهید.':'Not all installed systems fit on the card; change its size or layout.',
  'آیکون یک سیستم موجود نیست یا در کادر جا نمی‌شود.':'A system icon is missing or does not fit in the frame.',
  'کادر Hotel Grid برای کارت‌ها کافی نیست.':'The Hotel Grid frame is too small for the cards.',
  'همهٔ هتل‌های انتخاب‌شده در Grid جا نمی‌شوند یا سقف رکورد کم است.':'Not all selected hotels fit in the grid, or the record limit is too low.',
  'تعریف منتشرشده در دسترس نیست؛ نسخهٔ سنجاق‌شده نمایش داده شد.':'The published definition is unavailable; the pinned revision is displayed.',
  'Override با نسخهٔ جاری سازگار نیست؛ نسخهٔ سنجاق‌شده نمایش داده شد.':'An override is incompatible with the current revision; the pinned revision is displayed.'
 };
 function translateCanvasHotelWarning(el:Element){
  const raw=el.getAttribute('data-pb-hotel-warning');
  if(raw===null)return;
  let desired=raw;
  if(en)for(const [fa,english] of Object.entries(hotelWarnings))desired=desired.split(fa).join(english);
  if(el.textContent!==desired)el.textContent=desired;
 }
 // Translate only authored UI controls of the NSP instance toolbar. Revision
 // names, slot names, option IDs and entered override values are user data.
 const instanceChrome='.nsp-g05-tools :is(button[data-nsp-upgrade-action],select[data-nsp-upgrade-target],select[data-nsp-override-slot],select[data-nsp-override-key],select[data-nsp-override-key] option,input[data-nsp-override-value],small)';
 const instancePairs=[
  ['مقایسه با انتخاب','Compare with selected revision'],['ارتقای همین نمونه','Upgrade this instance'],
  ['ثبت تنظیم اختصاصی جایگاه','Apply slot override'],['پاک‌کردن تنظیم اختصاصی جایگاه','Clear slot override'],
  ['نسخهٔ منتشرشده برای ارتقای انتخاب','Published revision for upgrade'],
  ['جایگاه تنظیم اختصاصی نمونه','Slot to override'],['ویژگی تنظیم اختصاصی نمونه','Override property'],
  ['مقدار تنظیم اختصاصی نمونه','Override value'],['مقدار، مثال: #087b80','Value, e.g. #087b80'],
  ['نمایش (true/false)','Visibility (true/false)'],['رنگ متن (#RRGGBB)','Text color (#RRGGBB)'],
  ['اندازهٔ متن (۶–۳۰۰)','Text size (6–300)'],['ضخامت (normal/bold)','Weight (normal/bold)'],
  ['رنگ پس‌زمینه (#RRGGBB)','Background color (#RRGGBB)']
 ] as const;
 function translateInstanceChrome(el:Element){
  if(el.closest(protectedContent))return;
  const pair=(current:string|null)=>{
   const found=instancePairs.find(([fa,english])=>current===fa||current===english);
   return found?(en?found[1]:found[0]):null;
  };
  if(el.matches('button[data-nsp-upgrade-action],select[data-nsp-override-key] option')){
   const current=el.textContent,desired=pair(current);
   if(desired&&current!==desired)el.textContent=desired;
  }
  if(el.matches('select[data-nsp-upgrade-target],select[data-nsp-override-slot],select[data-nsp-override-key],input[data-nsp-override-value]')){
   for(const attr of ['aria-label','placeholder']){
    const current=el.getAttribute(attr),desired=pair(current);
    if(desired&&current!==desired)el.setAttribute(attr,desired);
   }
  }
  if(el.matches('small')){
   const current=el.textContent||'',fa=/^([0-9۰-۹]+) جایگاه دارای تنظیم اختصاصی است\.$/.exec(current),english=/^(\d+) (?:slot has|slots have) overrides\.$/.exec(current);
   const raw=fa?.[1]??english?.[1];if(!raw)return;
   const n=Number(raw.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)));
   if(!Number.isSafeInteger(n))return;
   const desired=en?n+(n===1?' slot has':' slots have')+' overrides.':new Intl.NumberFormat('fa-IR',{useGrouping:false}).format(n)+' جایگاه دارای تنظیم اختصاصی است.';
   if(desired!==current)el.textContent=desired;
  }
 }
 const pageLockReason='button[data-pb-page-lock-reason][disabled]';
 function translatePageLockReason(el:Element){
  const fa='صفحه قفل است.',english='This page is locked.',current=el.getAttribute('aria-description');
  const desired=en?english:fa;
  if((current===fa||current===english)&&current!==desired)el.setAttribute('aria-description',desired);
 }
 function update(el:Element){
  if(el.matches(pageLockReason))translatePageLockReason(el);
  el.querySelectorAll(pageLockReason).forEach(translatePageLockReason);
  if(el.matches(instanceChrome))translateInstanceChrome(el);
  el.querySelectorAll(instanceChrome).forEach(translateInstanceChrome);
  if(el.matches(canvasHotelWarning))translateCanvasHotelWarning(el);
  el.querySelectorAll(canvasHotelWarning).forEach(translateCanvasHotelWarning);
  if(el.matches(canvasImageEmpty))translateCanvasImageEmpty(el);
  el.querySelectorAll(canvasImageEmpty).forEach(translateCanvasImageEmpty);
  if(el.matches(canvasMapBadge))translateCanvasMapBadge(el);
  el.querySelectorAll(canvasMapBadge).forEach(translateCanvasMapBadge);
  if(el.matches(inlineTextChrome))translateInlineTextChrome(el);
  el.querySelectorAll(inlineTextChrome).forEach(translateInlineTextChrome);
  if(el.matches(canvasGuide))translateCanvasGuide(el);
  el.querySelectorAll(canvasGuide).forEach(translateCanvasGuide);
  if(el.matches(canvasPageRegion))translateCanvasPageRegion(el);
  el.querySelectorAll(canvasPageRegion).forEach(translateCanvasPageRegion);
  if(el.matches(canvasTextEditor))translateCanvasTextEditor(el);
  el.querySelectorAll(canvasTextEditor).forEach(translateCanvasTextEditor);
  if(el.matches(rotationHandle))translateRotationHandle(el);
  el.querySelectorAll(rotationHandle).forEach(translateRotationHandle);
  if(el.matches(resizeHandle))translateResizeHandle(el);
  el.querySelectorAll(resizeHandle).forEach(translateResizeHandle);
  if(el.matches(groupResizeHandle))translateGroupResizeHandle(el);
  el.querySelectorAll(groupResizeHandle).forEach(translateGroupResizeHandle);
  if(el.matches(tileAdd))translateTileAdd(el);
  el.querySelectorAll(tileAdd).forEach(translateTileAdd);
  if(el.closest(skip)&&!el.closest("[data-nsp-tray]"))return;
  if(el.matches(selectors))translate(el);
  el.querySelectorAll(selectors).forEach(translate);
 }
 update(host);
 const observer=new MutationObserver(records=>{
  for(const rec of records){
   if(rec.target instanceof Element&&rec.target.matches(instanceChrome))translateInstanceChrome(rec.target);
   if(rec.type==='characterData'&&rec.target.parentElement?.matches(instanceChrome))translateInstanceChrome(rec.target.parentElement);
   if(rec.target instanceof Element&&rec.target.matches(inlineTextChrome))translateInlineTextChrome(rec.target);
   if(rec.type==='characterData'&&rec.target.parentElement?.matches(inlineTextChrome))translateInlineTextChrome(rec.target.parentElement);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(canvasGuide))translateCanvasGuide(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(rotationHandle))translateRotationHandle(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(resizeHandle))translateResizeHandle(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(groupResizeHandle))translateGroupResizeHandle(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(tileAdd))translateTileAdd(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(canvasTextEditor))translateCanvasTextEditor(rec.target);
   if(rec.type==='attributes'&&rec.target instanceof Element&&rec.target.matches(canvasPageRegion))translateCanvasPageRegion(rec.target);
   if(rec.target instanceof Element&&rec.target.matches(selectors))translate(rec.target);
   for(const node of rec.addedNodes)if(node instanceof Element)update(node);
   if(rec.type==='characterData'&&rec.target.parentElement?.matches(selectors))translate(rec.target.parentElement);
  }
  for(const [node,[before,after]] of originals)if(!host.contains(node)){
   if(!ownsContent(node.parentElement)&&node.data===after)node.data=before;
   originals.delete(node);
  }
  for(const [el,saved] of attributes)if(!host.contains(el)){
   for(const [attr,[before,after]] of saved)if(!ownsContent(el)&&el.getAttribute(attr)===after)el.setAttribute(attr,before);
   attributes.delete(el);
  }
 });
 observer.observe(host,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-label','aria-valuetext','title','placeholder','data-v222-results-count','data-v222-selection-count','data-v222-delete-count']});
 return ()=>{observer.disconnect();for(const [el,saved] of attributes)for(const [attr,[before,after]] of saved)if(!ownsContent(el)&&el.getAttribute(attr)===after)el.setAttribute(attr,before);for(const [node,[before,after]] of originals)if(!ownsContent(node.parentElement)&&node.data===after)node.data=before;};
}

// English display copy for the shipped catalog only. Consumers must validate the bundled source, never translate imported content by section ID alone.
export const bundledCatalogEnglish = {
 "sourceSha256": "fed053f87d3c67d29ec1d18b4e1e174da6ff338dd79c935f4944b490144b9caa",
 "sections": {
  "BINDER_COVER": {
   "title_fa": "Outer Binder Cover",
   "purpose_fa": "Design a physical cover separate from the catalog pages, including the front cover, spine, and back cover.",
   "required_data": [
    "Official NSP logo in vector or image format to replace the temporary wordmark.",
    "Physical binder model, front and back dimensions, and actual spine width.",
    "Safe area, bleed, and printing, punch, and binding constraints.",
    "Front-cover title and main message, language, and text hierarchy.",
    "Short spine text that remains legible on a shelf.",
    "Minimum back-cover content and whether to include contact or website information.",
    "Primary colors and approved visual identity rules."
   ],
   "user_decisions_fa": [
    "The physical binder is for a detailed collection of about 60 pages. The outer cover must be a separate section.",
    "Do not finalize the cover yet. Record ideas and inputs, and decide on the print version later.",
    "Keep the outer binder cover separate from the inner catalog cover."
   ],
   "analyst_proposals_fa": [
    "Keep the cover clean and professional. In the concept version, emphasize NSP’s identity and its three areas: GRMS, IPTV, and public-area control.",
    "Review the print narrative, divider tabs, and section navigation against the binder’s practical needs."
   ],
   "unresolved_fa": [
    "Exact dimensions, binder type, final color, and print approval have not been established.",
    "The existing SVG concept is a proposed mockup and does not have validated print dimensions."
   ]
  },
  "COVER": {
   "title_fa": "First Catalog Page",
   "purpose_fa": "Provide the first page inside the binder, establish the catalog’s visual identity, and introduce it at a high level.",
   "required_data": [
    "Official NSP logo.",
    "Final Persian and English catalog titles.",
    "Original or licensed hero image relevant to hotels.",
    "Opening tagline, if one is selected.",
    "Visual style selected using documented references."
   ],
   "user_decisions_fa": [
    "The first catalog page follows the outer binder cover and is separate from it.",
    "Use several real competitor catalogs to inform the cover exploration. No final design has been chosen."
   ],
   "analyst_proposals_fa": [
    "Rather than introducing technical details on the cover, consider highlighting guest comfort and the integrated hotel solution."
   ],
   "unresolved_fa": [
    "The tagline, imagery, title arrangement, color, and typography remain open."
   ]
  },
  "IDENTITY_PAGES": {
   "title_fa": "Visual Pause Pages",
   "purpose_fa": "Create breathing room between catalog sections. These may be one or more blank or low-density pages, optionally containing an image, symbol, invocation, Iranian flag, tagline, or inspirational line. Content is not required, and page count and placement have not been finalized.",
   "required_data": [
    "Choose whether each page is fully blank or contains optional content such as an image, symbol, phrase, or tagline.",
    "If content is used, provide final approved text or properly licensed imagery.",
    "Decide visual rhythm, whitespace, and composition. Typography is needed only if text is present.",
    "Decide the number and placement of visual pause pages, including repeats between chapters.",
    "Background color or image style, if needed."
   ],
   "user_decisions_fa": [
    "The third section is called Visual Pause Pages. Its purpose is to create breathing room between pieces of content, not to restrict the pages to identity themes or slogans.",
    "A visual pause page may be completely blank. An invocation, Iranian flag, tagline, image, or inspirational line is an option rather than a requirement.",
    "The section currently occupies the third position. It can span more than one page and recur elsewhere. Renaming the section does not automatically move actual pages."
   ],
   "analyst_proposals_fa": [
    "Use few elements and generous whitespace to balance the rhythm of the chapters. A single image or short phrase may be used if helpful. This is not the final design decision."
   ],
   "unresolved_fa": [
    "The number, placement, and blank or content-bearing state of each page remain undecided.",
    "If text or an image is used, the final choice and approval are still outstanding."
   ],
   "content_examples_fa": [
    "A completely blank page with no text or image.",
    "A single image or a simple graphic element.",
    "An invocation or a cultural or spiritual message.",
    "The Iranian flag or a national identity symbol.",
    "A short brand tagline or inspirational line."
   ]
  },
  "COMPANY_INTRO": {
   "title_fa": "About NSP",
   "purpose_fa": "Explain what NSP is, including its identity, design and manufacturing capabilities, and documented experience and credibility.",
   "required_data": [
    "Approved legal name and brand name.",
    "Brief introduction to what the company does and its position.",
    "Real evidence of design, engineering, manufacturing, and quality control.",
    "Publishable certificates, track record, photographs, services, or statistics.",
    "Authorized images of the company, production lines, team, or brand identity."
   ],
   "user_decisions_fa": [
    "Introducing the company is distinct from introducing the solution or products.",
    "This section is about the company, not the features of a specific system."
   ],
   "analyst_proposals_fa": [
    "Keep the introduction brief, relevant to hotel readers, and grounded in documented credentials. A long company history is not necessary."
   ],
   "unresolved_fa": [
    "Claims about domestic manufacturing, track record, capacity, standards, or warranty cannot be published without evidence."
   ]
  },
  "CHALLENGES_VALUE": {
   "title_fa": "Needs, Challenges, and Value Proposition",
   "purpose_fa": "Describe the problems and benefits of NSP’s integrated solution for guests, managers, and staff.",
   "required_data": [
    "Key audiences: guests, management, and operators or staff.",
    "Real needs and problems for each audience.",
    "High-level benefits that NSP solutions can support.",
    "Actual NSP documentation for specific or quantitative claims.",
    "An original image or emotional narrative, if selected."
   ],
   "user_decisions_fa": [
    "This section addresses the overall solution, not specific products or equipment models.",
    "Guest comfort and a positive experience should be central to the value proposition."
   ],
   "analyst_proposals_fa": [
    "Lead with the experience and outcome, then move quickly to the map of the three systems.",
    "An image of a guest touching an NSP panel, with the working headline “Guest experiences beyond expectations,” is only a proposal."
   ],
   "unresolved_fa": [
    "Advertising copy and specific claims have not yet been approved."
   ]
  },
  "HOTEL_OVERVIEW": {
   "title_fa": "Integrated Hotel Solutions Map",
   "purpose_fa": "Show the hotel as a whole and where the three systems are used, without turning the overview into a product-model list.",
   "required_data": [
    "List of actual or representative hotel spaces and application points.",
    "Mapping from each space to its system based on confirmed NSP capabilities.",
    "An original hotel diagram or image, not copied from another catalog.",
    "Legend for numbering, symbols, and colors.",
    "Confirmation of the capabilities available in each area."
   ],
   "user_decisions_fa": [
    "Place the hotel map before the individual system chapters.",
    "Show all three areas on the map: GRMS, IPTV, and public-area control."
   ],
   "analyst_proposals_fa": [
    "A three-dimensional view with markers and a location legend is suitable for an original NSP illustration."
   ],
   "unresolved_fa": [
    "The graphic layout and space descriptions have not yet been designed."
   ]
  },
  "GRMS": {
   "title_fa": "Guest Room Management System (GRMS)",
   "purpose_fa": "Introduce GRMS, its benefits, scenarios, software, and confirmed products.",
   "required_data": [
    "Definition of GRMS and what NSP actually provides.",
    "Benefits for guests, managers, staff, and operations.",
    "Actual NSP product families and approved models.",
    "Original product photographs and their publication status.",
    "Arrival, occupancy and absence, sleep, housekeeping, DND/MUR, and departure scenarios with actual triggers and behaviors.",
    "Screenshots and confirmed features of the GRMS monitoring software.",
    "Verified communications topology and online connectivity.",
    "Summary icons for each product family.",
    "Documentation of compatibility, models, and precise behavior."
   ],
   "user_decisions_fa": [
    "GRMS requires a substantial standalone chapter.",
    "Its management software, online communications, scenarios, and equipment belong in the same chapter. Do not create a separate software or scenarios chapter ahead of it.",
    "Product families under discussion include hotel doorbells, power switches, thermostats, hotel panels, lighting controls, and actuators."
   ],
   "analyst_proposals_fa": [
    "Use a photograph and feature icons for each family. Decide the final style after choosing visual references.",
    "Present the welcome scenario after verifying its triggers and device behaviors."
   ],
   "unresolved_fa": [
    "Curtain and temperature control, occupancy triggers, specific connections, and the model list still need confirmation.",
    "Chapter length remains open."
   ]
  },
  "IPTV": {
   "title_fa": "Hotel Television and Interactive Services (IPTV)",
   "purpose_fa": "Introduce the IPTV system and the hotel guest’s digital services experience.",
   "required_data": [
    "Definition of the IPTV solution provided by NSP.",
    "Interactive service scenarios and user experience.",
    "Operational value for the hotel.",
    "Actual user interface and software operation images.",
    "Actual components, equipment, models, and installation architecture.",
    "List of proven capabilities."
   ],
   "user_decisions_fa": [
    "IPTV is a standalone chapter and must not be folded into GRMS."
   ],
   "analyst_proposals_fa": [
    "The icon style can share a visual family with GRMS."
   ],
   "unresolved_fa": [
    "Software details, equipment, capabilities, and chapter length remain open."
   ]
  },
  "PUBLIC_AREAS": {
   "title_fa": "Hotel Public-Area Control",
   "purpose_fa": "Introduce control solutions for shared and public spaces in hotels.",
   "required_data": [
    "Lobbies, corridors, halls, and other spaces that NSP actually covers.",
    "Suitable scenarios and control limits for each space.",
    "Actual NSP controllers and components.",
    "Value for managers, maintenance staff, and users.",
    "Evidence of capabilities and relevant photos or diagrams."
   ],
   "user_decisions_fa": [
    "Public-area control is the third independent main area of the hotel catalog."
   ],
   "analyst_proposals_fa": [
    "Use a structure that explains the solution, its benefits, applications by space, and the actual equipment."
   ],
   "unresolved_fa": [
    "The range of spaces and this section’s position relative to the case studies are not final."
   ]
  },
  "CASE_STUDIES": {
   "title_fa": "Selected Projects and Case Studies",
   "purpose_fa": "Build confidence by presenting real NSP projects cleared for publication.",
   "required_data": [
    "Project names authorized for publication.",
    "Solution type and implementation scope.",
    "Room counts, equipment counts, or results if documented.",
    "Real photographs cleared for publication.",
    "Consent or permission to use project names and images.",
    "Documented outcomes and limits on generalization."
   ],
   "user_decisions_fa": [
    "A chapter on NSP’s track record and completed projects is confirmed.",
    "Its exact position relative to the public-area chapter remains open."
   ],
   "analyst_proposals_fa": [
    "Use concise case studies with the challenge, solution, evidence, and outcome for each project."
   ],
   "unresolved_fa": [
    "Final order, project list, statistics, and publishing permissions are not complete."
   ]
  }
 }
} as const;

export function diagnosticGeometryOrTextEn(kind:string|undefined,value:string):string|undefined{
  // Print preflight and Graphics diagnostics both render the same font issue kinds.
   if(kind==='fontLoadFailed'){
    const issue=/^بارگیری فونت «(.*)» ناموفق بود؛ پیش‌نمایش ممکن است از فونت جایگزین استفاده کند\.$/.exec(value);
    if(issue)return 'Font “'+issue[1]+'” could not be loaded. The preview may use a fallback font.';
   }
   if(kind==='fontFallback'){
    const issue=/^فونت «(.*)» از فونت جایگزین قابل تشخیص نبود؛ احتمال جایگزینی وجود دارد\.$/.exec(value);
    if(issue)return 'Font “'+issue[1]+'” could not be distinguished from its fallback. Font substitution is possible.';
   }
   if(kind==='fontUnverified'){
    const issue=/^آماده‌بودن فونت «(.*)» تأیید نشد؛ ظاهر و شکست خطوط را در خروجی بررسی کنید\.$/.exec(value);
    if(issue)return 'Font “'+issue[1]+'” could not be verified. Check its appearance and line breaks in the output.';
   }
  if(kind==='sourceBounds'&&value==='هندسهٔ ذخیره‌شده خارج از کادر طراحی است و نمایش چاپی آن محدود شده است.')
   return 'The saved geometry is outside the design area, so it is clipped in print.';
  if(kind==='safeMargin'){
   const warning=/^عنصر «(.*)» وارد حاشیهٔ امن (\d+(?:\.\d+)?) میلی‌متری شده است\.$/.exec(value);
   if(warning)return 'Object “'+warning[1]+'” extends into the '+warning[2]+' mm safe margin.';
  }
  if(kind==='websiteOverflow'){
   const issue=/^وب‌سایت «(.*)»: (نماد کره|عنوان|نماد کره و عنوان) از کادر چاپ بیرون است؛ کادر را بزرگ‌تر کنید\.$/.exec(value);
   if(issue){
    const part=issue[2]==='نماد کره'?'the globe icon':issue[2]==='عنوان'?'the caption':'the globe icon and caption';
    return 'Website “'+issue[1]+'”: '+part+(issue[2]==='نماد کره و عنوان'?' extend':' extends')+' beyond the print frame. Enlarge the frame.';
   }
  }
  if(kind==='textOverflowX'||kind==='textOverflowY'){
   const overflow=/^متن عنصر «(.*)» از (عرض|ارتفاع) کادر محلی عبور کرده است\.$/.exec(value);
   const horizontal=kind==='textOverflowX';
   if(overflow&&overflow[2]===(horizontal?'عرض':'ارتفاع'))
    return 'Text in object “'+overflow[1]+'” exceeds its frame '+(horizontal?'width.':'height.');
  }
}

export function printHardErrorText(count:number,kind:string|undefined,detail:string){
 if(isEnglish()){
  const summary=count===1?'1 error was found during preflight.':count+' errors were found during preflight.';
  return 'Printing stopped: '+summary+' '+(diagnosticGeometryOrTextEn(kind,detail)??t(detail));
 }
 return 'چاپ متوقف شد: '+new Intl.NumberFormat('fa').format(count)+' خطا در پیش‌بررسی وجود دارد. '+detail;
}
