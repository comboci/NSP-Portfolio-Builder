# NSP Portfolio — استقرار مستقل HTTP / اصلاح MIG-005

**نصب جدید SQLite:** مسیر عمومی GWD V391+ طبق [قرارداد جدید](GWD-GENERIC-SQLITE.md) در وضعیت کاندیدای سورس است. دستورهای SQL Server و مسیر اختصاصی قدیمی در ادامه فقط برای نصب صریح SQL Server و سابقه قرارداد نگه داشته شده‌اند؛ برای نصب جدید SQLite اجرا نشوند.

**تصمیم نهایی مالک: HTTP only. این راهنما جایگزین کامل راهنمای HTTPS قبلی است.**

- سایت NSPPortfolio، App Pool NSPPortfolioPool، یک Binding HTTP روی IPv4 مشخص و پورت 5088. آدرس http://SERVER-IP:5088، بدون HTTPS، گواهی وب، Redirect یا HSTS.
- NSPOffice و پورت 80، سایر سایت‌ها، App Poolها، سرویس‌های IIS و دیتابیس‌ها تغییر نمی‌کنند. هیچ iisreset، DROP DATABASE یا RESTORE WITH REPLACE در اسکریپت‌ها نیست.
- Server 0.4.3 / Browser V348 / SQL Schema 3. بسته NSPPortfolio-HTTP-Schema3 با manifest contract 2 و protocol=http؛ rollback به بسته HTTPS 0.4.1 مجاز نیست.
- HTTP رمزنگاری یا حفاظت شبکه‌ای داده ارائه نمی‌کند. فقط LAN مورد اعتماد، بدون Internet exposure/port forwarding؛ محدودسازی TCP 5088 به subnetهای مجاز توسط IT. Windows Authentication و role allowlist باقی می‌ماند. برای وب گواهی لازم نیست؛ رمزنگاری مستقل اتصال SQL و اعتبارسنجی آن حفظ می‌شود.
- مسیرهای پیشنهادی: D:\NSPPortfolio (نسخه‌های باینری)، D:\NSPPortfolioData (Asset)، D:\NSPPortfolioBackups (backup). مسیرها مستقل، محلی، بدون junction/symlink و خارج از پوشه تمام سایت‌های دیگر.
- پیش‌نیازها: .NET 10 Hosting Bundle، IIS Windows Authentication، SQL محلی. هیچ پیش‌نیاز سراسری خودکار نصب نمی‌شود.
- SQL database: NSPPortfolio. Integrated Security با هویت اختصاصی IIS AppPool\NSPPortfolioPool، grants محدود، Encrypt=True و TrustServerCertificate=False. این سیاست SQL جدا از HTTP وب است.

## بسته و اولین نصب

GitHub Actions — Portfolio Server .NET 10 Build، Artifact NSPPortfolio-HTTP-Schema3. پس از PASS، artifact همان SHA را Extract کنید. Manifest SHA-256 هویت و سلامت فایل را بررسی می‌کند، امضای رمزنگاری نیست.

    dotnet publish .\server\NSP.Portfolio.Server.csproj -c Release -o D:\NSPPortfolioBuild\publish
    $sha = (git rev-parse HEAD).Trim()
    $version = (Get-Content .\deployment.manifest.json -Raw | ConvertFrom-Json).version
    dotnet D:\NSPPortfolioBuild\publish\NSP.Portfolio.Server.dll --verify-artifact
    .\deployment\New-NSPPortfolioManifest.ps1 -PublishFolder D:\NSPPortfolioBuild\publish -SourceCommit $sha -ServerVersion $version
    .\deployment\Test-NSPPortfolioPackage.ps1 -PublishFolder D:\NSPPortfolioBuild\publish

در Windows PowerShell elevated و از پوشه deployment بسته:

    $params = @{
        PackageFolder = 'D:\NSPPortfolioBuild\publish'
        IPAddress = '<actual server IPv4>'
        HttpHost = '<actual server IPv4 or DNS name resolving to it>'
        SqlInstance = 'localhost'
        ManagerGroups = @('<DOMAIN\PortfolioManagers>')
        ReaderGroups = @('<DOMAIN\PortfolioReaders>')
    }
    .\Install-NSPPortfolioIis.ps1 @params
    .\Install-NSPPortfolioIis.ps1 @params -Apply
    .\Initialize-NSPPortfolioSql.ps1 -SqlInstance localhost
    .\Initialize-NSPPortfolioSql.ps1 -SqlInstance localhost -Apply
    .\Activate-NSPPortfolioRelease.ps1 -HttpHost $params.HttpHost
    .\Activate-NSPPortfolioRelease.ps1 -HttpHost $params.HttpHost -Apply

اجرای بدون Apply صرفاً plan است. IP و حساب‌های واقعی را مدیر IT مشخص کند. نصب‌کننده فقط سایت/Pool و مسیرهای جدید ایجاد می‌کند؛ در صورت وجود هدف یا اشغال پورت، متوقف می‌شود. هیچ binding دیگری حذف یا تغییر نمی‌کند. اگر نسخه HTTPS قبلاً روی سرور نصب شده، این اسکریپت آن را خودکار تصاحب یا تبدیل نمی‌کند؛ بازبینی اختصاصی همان سایت لازم است. در این نشست نصب واقعی انجام نشده است.

## دسترسی و امکانات مرورگر
Manager: ویرایش و مدیریت Workspace مشترک؛ Reader: فقط فهرست پروژه/تعداد صفحات و پورتفولیو. Windows/AD عضویت گروه‌ها را مدیریت می‌کند. API و فایل‌های editor نیازمند مجوز هستند؛ GET health در /api/health و /api/v1/health عمومی و حداقلی است. بازنویسی داده و Restore با CAS و ضد-CSRF کنترل می‌شوند.
HTTP غیرlocalhost Secure Context نیست: Web Crypto subtle و File System Access API ممکن است در دسترس نباشند. سرور برای SHA-256 صحنه و ZIP جایگزین سازگار با HTTP دارد؛ ذخیره SQL و ZIP server-side باقی می‌ماند. انتخاب مستقیم پوشه/نوشتن فیزیکی محلی و بعضی Clipboard APIها تابع محدودیت مرورگرند؛ از Import/Export و دانلود معمولی استفاده شود. این محدودیت پلتفرم است، نه مجوز حذف قابلیت. آزمون واقعی مرورگر با نام میزبان HTTP غیرsecure در CI تعریف شده.

## GWD
در GWD V304 فقط از مسیر اختصاصی File > NSP Portfolio HTTP (5088) برای این پروژه استفاده کنید؛ نه مسیر عمومی New Project/Auto Deploy. این مسیر برای حفظ SQL کم‌اختیار و Release identity تعریف شده است. پروفایل NSPOffice تغییر نکرده.

## بکاپ و بازیابی

برای نصب SQLite، از [ابزار Native بکاپ و بازیابی آزمایشی SQLite](SQLITE-RECOVERY.md) استفاده کنید؛ دستورهای PowerShell SQL Server زیر برای SQLite نیستند. بسته جدید شامل DB و Asset ثبت‌شده است و تنظیمات محرمانه اتصال Office و کلیدها جداگانه مدیریت می‌شوند. بازیابی فقط در DataRoot جدید انجام می‌شود.
- POST /api/v1/backups/{id}/restore با expectedRevision و confirm:true برای Manager؛ raw-only رد می‌شود، snapshot قبل از Restore در همان تراکنش ثبت می‌شود.
- بکاپ فیزیکی SQL COPY_ONLY WITH CHECKSUM و RESTORE VERIFYONLY، سپس کپی Asset و SHA-256. هیچ عامل خارجی نباید هم‌زمان Asset را حذف/تغییر دهد.
- .\Backup-NSPPortfolio.ps1 -SqlInstance localhost -Apply
- .\Test-NSPPortfolioRestore.ps1 -BackupFolder <verified backup> -RestoreRoot <new isolated folder> -SqlInstance localhost -Apply
- Restore drill فقط دیتابیس جدید NSPPortfolio_Restore_<random>؛ CHECKDB و asset hash. هیچ overwrite یا حذف دیتابیس Production. RPO/RTO مالک پس از تست واقعی مشخص شود.

## به‌روزرسانی و Rollback باینری
    .\Activate-NSPPortfolioRelease.ps1 -PackageFolder <verified publish> -HttpHost <actual host>
    .\Activate-NSPPortfolioRelease.ps1 -PackageFolder <verified publish> -HttpHost <actual host> -Apply
فقط سایت/Pool اختصاصی متوقف، مسیر release تغییر و Health HTTP (بدون redirect) بررسی می‌شود؛ در صورت شکست، بازگشت به release قبلی سازگار و حفظ journal. Rollback دستی تنها به release HTTP سازگار (0.4.3+ و manifest contract 2) با -ReleaseId. داده SQL/Asset بازنویسی نمی‌شود.

## Acceptance واقعی
قبل/بعد inventory IIS/Binding/Pool و NSPOffice:80، آزمون HTTP 5088 از LAN، عدم redirect و HTTPS listener، firewall، Windows manager/reader/denial، SQL readiness، مرورگر غیرsecure، PDF/ZIP/Undo/Redo، بکاپ/restore drill، و rollback واقعی. CI به معنی نصب روی سرور مالک نیست.

## GWD V304 — dedicated HTTP workflow

از مسیر File > NSP Portfolio HTTP (5088) استفاده کنید؛ این مسیر مستقل از پروفایل عمومی NSPOffice و SQL db_owner است. بسته 0.4.3+ دارای manifest انتخاب شود. ابتدا Validate، سپس Install، InitializeSql، Activate؛ هر عملیات با Check / Plan و سپس Apply. Update و Rollback هم در همان پنجره هستند. Health باید شناسه releaseId و commit دقیق بسته را برگرداند و مسیر IIS مجدداً بررسی می‌شود. بسته‌های قبل از 0.4.3 برای این workflow پذیرفته نمی‌شوند. اگر journal عملیات قبلی ناتمام مانده باشد، retry مسدود است. اجرای واقعی IIS/SQL سرور مالک هنوز باید تأیید شود.
