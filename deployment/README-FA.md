# NSP Portfolio — استقرار مستقل HTTPS / MIG-005

## قرارداد غیرقابل تغییر
- سایت: NSPPortfolio؛ App Pool: NSPPortfolioPool؛ پورت 5088 فقط HTTPS روی IPv4 مشخص.
- هیچ Binding HTTP برای این سایت ایجاد نمی‌شود. HTTPS معتبر الزامی است؛ نه Ignore TLS و نه اعتماد خودکار به گواهی ناشناخته.
- پورت 80، NSPOffice، سایر سایت‌ها، App Poolها، سرویس‌های IIS و دیتابیس‌های دیگر تغییر نمی‌کنند. هیچ iisreset و هیچ DROP DATABASE یا RESTORE WITH REPLACE در اسکریپت‌ها نیست.
- Server 0.4.1 (سخت‌سازی استقرار روی مبنای 0.4.0)، Browser V348، SQL Schema 3. پروژه‌ها و کد مستقل V348 بدون مهاجرت داده مرورگر حفظ می‌شوند.
- مقادیر مسیر پیش‌فرض پیشنهادی هستند: D:\NSPPortfolio (نسخه‌های باینری)، D:\NSPPortfolioData (Asset)، D:\NSPPortfolioBackups (نسخه‌های پشتیبان). مسیرها باید مستقل، محلی، بدون junction/symlink و خارج از پوشه تمام سایت‌های دیگر باشند.
- SQL محلی، دیتابیس NSPPortfolio، Windows Integrated Security با هویت اختصاصی IIS AppPool\NSPPortfolioPool، ارتباط SQL رمزنگاری‌شده و TrustServerCertificate=False. SQL Server remote و SQL login در این بسته اتوماتیک نشده‌اند.
- .NET 10 Hosting Bundle، IIS Windows Authentication و SSL باید از پیش نصب باشند. نصب پیش‌نیازهای سراسری سرور (که می‌تواند سایر سایت‌ها را تحت تأثیر قرار دهد) خودکار نیست.
- گواهی TLS واقعی از LocalMachine\My با private key و SAN مطابق IP یا DNS، زنجیره اعتماد معتبر در کلاینت‌ها؛ نام DNS باید به همان IP مشخص resolve شود. گواهی صادر یا Trust عمومی سیستم تغییر داده نمی‌شود.

## GWD — مانع HTTPS در نسخه فعلی
مبنای بررسی: comboci/GWD commit 6c51368a87e3d72434591a9f9dcdb3c1325df7d7. فایل src/DeploymentManager/Services/DeploymentService.cs: بررسی اجباری RequireSelectedHttpBindingAsync، HealthCheckAsync با http://، و صراحتاً HTTP-only protocol mismatch. مدل DeploymentProfile.cs فقط HttpPort و HostHeader دارد. در این نسخه، حتی Prepared IIS Publish یک مسیر فعال‌سازی مطمئن برای سایت HTTPS-only نیست. **GWD نباید برای فعال‌سازی یا Rollback این سایت اجرا شود تا قرارداد HTTPS در GWD اصلاح و تست شود.** از ساخت Binding HTTP برای سازگاری خودداری کنید. بسته Publish استاندارد .NET 10 (بدون Node) آماده است؛ برای فعال‌سازی فعلاً از اسکریپت اختصاصی پایین استفاده کنید. GWD source و سایر repositoryها تغییر نکرده‌اند. تنظیمات پیشنهادی آینده در GWD-HTTPS-PROFILE.md.

## ساخت بسته
GitHub Actions — Portfolio Server .NET 10 Build، Artifact: NSPPortfolio-HTTPS-Schema3. پس از PASS، artifact را از همان SHA دریافت و Extract کنید؛ مسیرهای publish و deployment و deployment/Sql در آن هستند. Manifest SHA-256 هویت و سلامت فایل‌ها را می‌سنجد، امضای رمزنگاری یا منشأ مستقل فایل نیست؛ فقط از Artifact مورد اعتماد استفاده شود.

ساخت دستی از checkout تمیز SHA تأییدشده با .NET 10 SDK:
    dotnet publish .\server\NSP.Portfolio.Server.csproj -c Release -o D:\NSPPortfolioBuild\publish
    $sha = (git rev-parse HEAD).Trim()
    .\deployment\New-NSPPortfolioManifest.ps1 -PublishFolder D:\NSPPortfolioBuild\publish -SourceCommit $sha -ServerVersion 0.4.1
    .\deployment\Test-NSPPortfolioPackage.ps1 -PublishFolder D:\NSPPortfolioBuild\publish

## اجرای نخست روی سرور
در Windows PowerShell elevated و از پوشه deployment بسته، ابتدا هر فرمان را بدون Apply اجرا کنید. پارامتر IPAddress، HttpsHost، CertificateThumbprint و گروه/کاربر واقعی را مالک یا مدیر IT باید تأیید کند. هیچ نام کاربر یا IP فرضی، حساب sa یا bypass certificate در Production استفاده نشود.

    $params = @{
        PackageFolder = 'D:\NSPPortfolioBuild\publish'
        IPAddress = '<actual server IPv4>'
        HttpsHost = '<actual certificate DNS or IPv4>'
        CertificateThumbprint = '<actual 40 hex certificate thumbprint>'
        SqlInstance = 'localhost'
        ManagerGroups = @('<DOMAIN\PortfolioManagers>')
        ReaderGroups = @('<DOMAIN\PortfolioReaders>')
    }
    .\Install-NSPPortfolioIis.ps1 @params
    .\Install-NSPPortfolioIis.ps1 @params -Apply
    .\Initialize-NSPPortfolioSql.ps1 -SqlInstance localhost
    .\Initialize-NSPPortfolioSql.ps1 -SqlInstance localhost -Apply
    .\Activate-NSPPortfolioRelease.ps1 -HttpsHost $params.HttpsHost
    .\Activate-NSPPortfolioRelease.ps1 -HttpsHost $params.HttpsHost -Apply

Install فقط سایت و Pool جدید ایجاد می‌کند؛ اگر از قبل وجود داشته باشند یا پورت اشغال باشد متوقف می‌شود. در صورت شکست میانی، هیچ پاک‌سازی مخرب خودکار انجام نمی‌شود؛ خروجی/وضعیت واقعی را بررسی کنید. سایت قبل از SQL provisioning به‌صورت خودکار فعال نمی‌شود. اگر default disk D موجود نیست یا مسیرها تداخل دارند، هر سه Root را صریحاً تغییر دهید و همان مقادیر را برای Activate و Backup حفظ کنید. فایروال به‌صورت خودکار باز نمی‌شود؛ فقط در صورت نیاز IT قانون Inbound TCP 5088 از subnetهای LAN تأییدشده ایجاد کند.

## کاربران و سطح دسترسی
Manager: ویرایش، حذف، ZIP، مدیریت و Restore بکاپ در یک Workspace مشترک. Reader: فقط فهرست پروژه/تعداد صفحات و پورتفولیو در صفحه جداگانه؛ snapshot، فایل تصویر و بکاپ دریافت نمی‌کند. سایر Windows userها 403 و anonymous 401 دریافت می‌کنند. Windows/AD گروه‌ها را مدیریت می‌کند؛ اضافه/حذف عضو گروه مستقل از Deploy است (توکن نشست ممکن است نیاز به ورود مجدد داشته باشد). نقش Manager عمداً کامل است چون V348 full snapshot write دارد و نمی‌توان روی همین API محدودیت حذف یا جداسازی محرمانگی پروژه‌به‌پروژه را تضمین کرد. مدیریت درون‌برنامه‌ای کاربران، Editor محدود و multi-tenant isolation فعلاً پیاده‌سازی نشده است. در صورت تغییر لیست گروه‌ها، مدیر IT فقط Environment Variables همان App Pool را با سایت متوقف‌شده تغییر دهد، سپس Activate و تست دسترسی انجام دهد. Anonymous تنها برای GET/HEAD health روی HTTPS مجاز است. HSTS تنظیم نشده چون دامنه/IP مشترک و HSTS مستقل از port است؛ HTTPS با binding و سیاست IIS/app الزام شده است.

## بکاپ و بازیابی
- بکاپ نام‌دار برنامه در SQL: مسیر قبلی حفظ شده. API جدید POST /api/v1/backups/{id}/restore با expectedRevision و confirm:true برای Manager، raw-only رد می‌شود، و snapshot کامل قبل از Restore در همان تراکنش ثبت می‌شود. ابزار UI موجود دست‌نخورده است؛ مسیر API جدید فعلاً API عملیاتی است.
- بکاپ فیزیکی: SQL COPY_ONLY WITH CHECKSUM و RESTORE VERIFYONLY، سپس کپی فایل‌های تغییرناپذیر Asset و SHA-256 و manifest مشترک. Asset قبل از SQL commit نوشته می‌شود و GC ندارد؛ هیچ عامل خارجی نباید هم‌زمان فایل حذف یا تغییر دهد.
- اجرا: .\Backup-NSPPortfolio.ps1 -SqlInstance localhost -Apply . پوشه مجزا با نام یکتا؛ نگهداری دوره‌ای و انتقال امن به مقصد مستقل وظیفه IT. NT SERVICE هویت SQL فقط در پوشه اختصاصی جدید مجوز لازم می‌گیرد. VerifyOnly جایگزین Restore واقعی نیست.
- آزمون بازیابی: .\Test-NSPPortfolioRestore.ps1 -BackupFolder <verified backup> -RestoreRoot <new isolated folder> -SqlInstance localhost -Apply . فقط دیتابیس جدید NSPPortfolio_Restore_<random>؛ CHECKDB و صحت Asset نسبت به رکوردهای SQL بررسی می‌شوند؛ دیتابیس فعلی، IIS و فایل‌های فعال تغییر نمی‌کنند. دیتابیس آزمایشی برای بررسی نگه داشته می‌شود. هیچ حذف یا overwrite خودکار ندارد.
- بازیابی بحران روی Production: ابتدا restore drill موفق، تهیه بکاپ فعلی، توقف فقط Portfolio، بررسی و تأیید مدیر SQL برای cutover. اسکریپت destructive restore روی نام Production در این بسته عمداً وجود ندارد. RPO/RTO مالک باید با بکاپ واقعی اندازه‌گیری شود.

## به‌روزرسانی و Rollback باینری
از بسته جدید تأییدشده:
    .\Activate-NSPPortfolioRelease.ps1 -PackageFolder <verified publish> -HttpsHost <actual host>
    .\Activate-NSPPortfolioRelease.ps1 -PackageFolder <verified publish> -HttpsHost <actual host> -Apply
سایت و Pool اختصاصی متوقف، مسیر نسخه جدید در همان HostingRoot فعال، Health HTTPS معتبر بررسی می‌شود؛ در صورت شکست به مسیر نسخه قبلی سازگار بازمی‌گردد و نتیجه صریح گزارش می‌شود. journal و نسخه‌ها حفظ می‌شوند. اگر مسیر/Pool/Binding با تغییرات خارجی ناسازگار شد، عملیات مسدود است. Rollback دستی تنها با ReleaseId تأییدشده و نسخه 0.4.1+ سازگار با Schema 3:
    .\Activate-NSPPortfolioRelease.ps1 -ReleaseId <retained release id> -HttpsHost <actual host> -Apply
بازگشت باینری هیچ داده‌ای را برنمی‌گرداند. بازگشت به MIG-001/002 یا سرور بدون access gate مجاز نیست. اسکریپت پیش از هر توقف/شروع مالکیت هدف را بررسی می‌کند. در صورت journal ناتمام، قبل از هر retry وضعیت واقعی و مسیر IIS بررسی شود؛ journal recovery خودکار پس از قطع برق هنوز تأیید نشده است.

## Acceptance واقعی قبل از بهره‌برداری
1. فهرست read-only سایت/Pool/Binding قبل و بعد؛ NSPOffice و پورت 80 عیناً بدون تغییر.
2. HTTPS :5088 از LAN با گواهی معتبر؛ HTTP در همان پورت قابل استفاده نیست؛ firewall و name resolution صحیح.
3. Health schema 3 و مسیر Asset قابل نوشتن؛ anonymous/unauthorized/reader/manager Windows واقعی و آزمون منفی direct API.
4. ویرایش و ذخیره صفحه، Undo/Redo، reload، RTL، PDF، ZIP، بکاپ نام‌دار/Restore، حذف پروژه در محیط پذیرش با داده مصنوعی.
5. بکاپ فیزیکی و Restore drill روی همین SQL Server، تطابق Asset و CHECKDB؛ سپس آزمون Rollback باینری و خطای Health فقط با release ایزوله/تأیید مدیر. 
6. آزمون کامل V348 باقی‌مانده، latency navigation p95 و hardware واقعی؛ مجوز و مسیرهای واقعی GWD بعد از رفع مانع HTTPS.
7. ثبت PASS/FAIL/BLOCKED/NOT_RUN جداگانه با شواهد. صرف Build یا Publish یا CI به معنی استقرار روی سرور مالک نیست.
