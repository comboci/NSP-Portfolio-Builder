import {useLayoutEffect,useSyncExternalStore} from 'react';
import {Button,Dropdown} from 'antd';
const words:Record<string,string>={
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
 "فهرست کامل گزینه‌ها ارائه نشده است؛ برای فیلدهای بدون فهرست، مقدار معتبر را دستی وارد کنید.": "Some lists are incomplete. Enter a valid value manually where necessary."
};
const key='nsp-portfolio:ui-language';
let english=true;
try{english=localStorage.getItem(key)!=='fa';}catch{}
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
function toggle(){setLanguage(!english);}
function setLanguage(next:boolean){
 if(next===english)return;
 english=next;
 try{localStorage.setItem(key,english?'en':'fa');}catch{}
 listeners.forEach(fn=>fn());
}
export function isEnglish(){return english;}
export function t(value:string){return english&&Object.hasOwn(words,value)?words[value]:value;}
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
   if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&e.altKey&&e.shiftKey&&e.code==='KeyL'){
    e.preventDefault();e.stopPropagation();toggle();
   }
  };
  const root:EventTarget=host.ownerDocument.defaultView||host.getRootNode();
  root.addEventListener('keydown',shortcut as EventListener,true);
  const dispose=en?translateTools(host):undefined;
  return ()=>{dispose?.();root.removeEventListener('keydown',shortcut as EventListener,true);};
 },[host,portals,en]);
 return en;
}

function translateTools(host:HTMLElement){
 const selectors=['.v16-tool-tab','.v16-edge-tab','[data-v218-drag-pane]','.v16-tool-title strong','.v16-tool-title span','.v284-toolbar button','.v85-pages-bar strong','.v18-field-caption label','[data-v16-panel] label[for]','[data-number-source] option:not([value^="id:"])','[data-nsp-page-number-visibility] option','.v223-project-buttons button','.v223-projects-bar button','.pb-imperative h2','.pb-imperative h3'].join(',');
 const skip='.v13-page-surface,.v13-document,.paper,.print-zone,[contenteditable=true],[data-nsp-tray],.pb-source';
 const originals=new Map<Text,[string,string]>();
 function translate(el:Element){
  if(el.closest(skip))return;
  for(const node of el.childNodes){
   if(!(node instanceof Text))continue;
   const source=node.data,label=source.trim();
   if(!label||!Object.hasOwn(words,label))continue;
   const result=source.replace(label,words[label]);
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
  for(const node of originals.keys())if(!host.contains(node))originals.delete(node);
 });
 observer.observe(host,{childList:true,subtree:true,characterData:true});
 return ()=>{observer.disconnect();for(const [node,[before,after]] of originals)if(node.data===after)node.data=before;};
}
