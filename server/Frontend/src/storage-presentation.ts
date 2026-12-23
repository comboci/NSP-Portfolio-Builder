export type StorageReceiptState={
 startupReady?:unknown; workspaceRevision?:unknown; saveBlocked?:unknown;
 saveError?:unknown; persistencePending?:unknown; dirty?:unknown; inlineTextState?:unknown;
};

const surface='رابط این بخش کامل نشد. ';
const unconfirmed=surface+'ذخیرهٔ تغییرات فعلی تأیید نشده است؛ پیش از خروج وضعیت ذخیره را بررسی کنید.';

export function storagePresentation(storage:StorageReceiptState){
 if(storage.saveBlocked)return {state:'recovery',color:'error',label:'نیازمند بازیابی',surfaceMessage:unconfirmed} as const;
 if(storage.saveError)return {state:'failed',color:'error',label:'ذخیره ناموفق',surfaceMessage:unconfirmed} as const;
 if(storage.startupReady!==true)return {state:'checking',color:'processing',label:'در حال بررسی ذخیره',surfaceMessage:unconfirmed} as const;
 if(storage.inlineTextState==='composing')return {state:'composition',color:'warning',label:'ترکیب حروف کامل نشده',surfaceMessage:unconfirmed} as const;
 if(storage.persistencePending)return {state:'saving',color:'processing',label:'در حال ذخیره',surfaceMessage:unconfirmed} as const;
 const revision=storage.workspaceRevision;
 if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||storage.dirty||storage.inlineTextState==='draft')
  return {state:'unconfirmed',color:'warning',label:'ذخیره تأیید نشده',surfaceMessage:unconfirmed} as const;
 return {state:'saved',color:'success',label:'ذخیره‌شده',
  surfaceMessage:surface+'آخرین نسخهٔ ذخیره‌شده تأیید شده است.'} as const;
}

const storageDiagnostics:Readonly<Record<string,readonly [string,string]>>={
 WRITE_CONFLICT:['نسخهٔ فضای کاری در پنجره‌ای دیگر تغییر کرده است. پیش از بازخوانی، از تغییرات فعلی خروجی بگیرید.','The workspace revision changed in another session. Export your current changes before reloading.'],
 WRITE_UNCERTAIN:['تأیید ذخیره دریافت نشد. پیش از تلاش دوباره، آخرین نسخه را بررسی کنید.','The save receipt was not confirmed. Verify the latest revision before trying again.'],
 JOURNAL_PENDING:['عملیات ذخیرهٔ قبلی هنوز در انتظار بررسی است.','A prior save operation is still pending review.'],
 JOURNAL_REVISION_UNCERTAIN:['نسخهٔ ثبت‌شده برای عملیات ذخیره قابل تأیید نیست.','The revision recorded for the save operation could not be verified.'],
 BROWSER_STORAGE_UNAVAILABLE:['فضای کاری سرور قابل بارگیری نیست؛ حالت بازیابی فعال است.','The server workspace could not be loaded. Recovery mode is active.'],
 SERVER_REJECTED:['سرور درخواست ذخیره‌سازی را نپذیرفت.','The server rejected the storage request.'],
};
// These are legacy optimistic-mutation envelopes, not arbitrary document text.
const mutationEnvelopes:Readonly<Record<string,string>>={
 'ثبت یا مالکیت نامطمئن است؛ پیش از بازخوانی داده را حفاظت کنید.':'The save or its ownership is uncertain. Back up your work before reloading.',
 'نتیجهٔ ثبت قطعی نیست؛ بازگردانی حدسی انجام نشد.':'The save outcome is uncertain; no speculative rollback was performed.',
 'عملیات ثبت نشد؛ فقط تغییر همان عملیات بازگردانده شد.':'The operation was not saved; only its own change was rolled back.',
 'ثبت انجام شد؛ مالکیت یا تأیید رابط نامطمئن است. داده را حفاظت و بازخوانی کنید.':'The save was committed, but ownership or the UI acknowledgement is uncertain. Back up your work and reload.',
 'بازگردانی کامل نشد؛ داده را حفاظت کنید.':'Rollback was incomplete. Back up your work.',
};
export function storageMutationMessage(value:string,english:boolean):string|undefined{
 const first=value.split('\n',1)[0];
 return Object.hasOwn(mutationEnvelopes,first)?storageDiagnosticText(value,english):undefined;
}
export function storageDiagnosticText(value:string,english:boolean){
 // Localize known receipt states without modifying the receipt or the text
 // kept in the underlying diagnostics. Preserve explicit protocol identifiers.
 return value.split('\n').map(line=>{
  if(Object.hasOwn(mutationEnvelopes,line))return english?mutationEnvelopes[line]:line;
  if(line==='ثبت پروژه جایگزین رد شد؛ بازپخش همان Scope روی پروژه قبلی مجاز نیست.')
   return english?'Project replacement was rejected. The same save scope cannot be replayed against the previous project.':'ثبت پروژه جایگزین رد شد؛ اجرای مجدد همان دامنهٔ ذخیره روی پروژه قبلی مجاز نیست.';
  const codes=Array.from(line.matchAll(/(?:^|:\s+| · )([A-Z_]{5,48})(?=:| · |$)/g),m=>m[1]);
  const code=codes.find(c=>Object.hasOwn(storageDiagnostics,c));
  if(!code)return line;
  const status=/\bHTTP (\d{3})\b/.exec(line)?.[0];
  const revision=/\bexpected (\d+), actual (\d+)(?:\D|$)/i.exec(line);
  const summary=storageDiagnostics[code][english?1:0];
  const rev=revision?(english?'Expected revision: '+revision[1]+'; current revision: '+revision[2]+'.':'نسخهٔ مورد انتظار: '+revision[1]+'؛ نسخهٔ فعلی: '+revision[2]+'.'):'';
  return [summary,...new Set(codes),status,rev].filter(Boolean).join(' · ');
 }).join('\n');
}
