
(function () {
  'use strict';
  const V = window.V13 = window.V13 || {};
  for (const group of menuGroups) {
    for (const item of group[1]) {
      if (item[0] === 'visual') item[1] = 'طراحی صفحات';
    }
  }
  fileActions = function () {
    return `<h2>فایل پروژه و خروجی</h2>
      <section class="panel"><h3>ذخیره و بازکردن پروژه</h3>
        <p>فایل JSON شامل پورتفولیوها، قالب‌ها، متن‌ها و تصاویر واردشده از فایل است. ورود فایل پروژه، اطلاعات فعلی این برنامه را پس از تأیید جایگزین می‌کند.</p>
        <div class="toolbar"><button type="button" class="btn primary" onclick="download()">دریافت فایل پروژه JSON</button><button type="button" class="btn" onclick="document.getElementById('importFile').click()">بازکردن فایل پروژه</button></div>
        <p class="muted">برای انتقال اطلاعات نسخهٔ ۱۲، ابتدا در همان نسخه خروجی JSON بگیر و سپس اینجا وارد کن. تصاویر دارای آدرس اینترنتی همچنان به همان آدرس وابسته‌اند.</p>
      </section>
      <section class="panel"><h3>چاپ و PDF</h3>
        <p>پورتفولیوی فعال را پیش‌نمایش کن و در پنجرهٔ چاپ مرورگر، چاپگر یا ذخیره به‌صورت PDF را انتخاب کن.</p>
        <div class="toolbar"><button type="button" class="btn" onclick="go('preview')">پیش‌نمایش سند</button><button type="button" class="btn primary" onclick="printAll()">چاپ / PDF</button></div>
      </section>`;
  };
  const previousPages = pages;
  pages = function () {
    const p = page();
    const html = previousPages().replaceAll('قفل قالب و Snapshot', 'قفل طراحی صفحه').replaceAll('بازکردن قفل قالب', 'بازکردن قفل طراحی');
    if (!p) return html;
    return `<div class="toolbar no-print"><span class="muted">برای طراحی بصری، از «صفحات» پورتفولیوی موردنظر در فهرست پروژه‌ها وارد ادیتور شوید. قفل طراحی چیدمان را ثابت می‌کند و قفل محتوا ویرایش متن و تصویر را هم متوقف می‌کند.</span></div>` + html;
  };
  V.finishInitialization = function () {
    render();
    if (typeof V.refreshStatus === 'function') V.refreshStatus();
  };
})();

