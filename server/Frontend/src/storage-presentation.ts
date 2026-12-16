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
