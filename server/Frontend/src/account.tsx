import enUS from 'antd/locale/en_US';
import {t,LanguageButton,useLanguage} from './language';
import {useLayoutEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Alert,Button,ConfigProvider,Form,Input,Modal,Space,Typography} from 'antd';
import type {ButtonProps} from 'antd';
import faIR from 'antd/locale/fa_IR';
import {StyleProvider,createCache} from '@ant-design/cssinjs';
import {EyeInvisibleOutlined,EyeOutlined} from '@ant-design/icons';

const root=document.getElementById('portfolio-account-root');
if(!(root instanceof HTMLElement))throw Error('Missing account root.');
const login=root.dataset.screen==='login',base=new URL('./',location.href),shadow=root.attachShadow({mode:'open'});
const style=document.createElement('style');style.textContent=':host{display:block;font:14px Tahoma,Arial,sans-serif}*{box-sizing:border-box}.account{width:min(440px,100%);margin:8dvh auto;padding:24px;background:white;border:1px solid #e1e7ef;border-radius:12px}.ant-alert{margin-bottom:16px}@media(max-width:500px){.account{margin:0;min-height:100dvh;border:0;border-radius:0}}';
const mount=document.createElement('div'),portals=document.createElement('div');shadow.append(style,mount,portals);root.replaceChildren();
// Keep keyboard focus on the visibility control instead of refocusing the input affix.
function PasswordVisibilityButton({onClick,...props}:ButtonProps){
 return <Button {...props} onClick={event=>{event.stopPropagation();onClick?.(event);}}/>;
}
function passwordVisibilityIcon(visible:boolean){
 return <PasswordVisibilityButton type="text" size="small" htmlType="button" aria-label={t(visible?'پنهان کردن رمز عبور':'نمایش رمز عبور')} icon={visible?<EyeOutlined aria-hidden="true"/>:<EyeInvisibleOutlined aria-hidden="true"/>}/>;
}
function Account({en}:{en:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[form]=Form.useForm();
 // Ant Form retains the last rendered validation strings until a field is
 // validated again. Refresh only existing errors, without submitting or
 // changing draft values when the interface language changes.
 useLayoutEffect(()=>{
  const failed=form.getFieldsError().filter(field=>field.errors.length>0).map(field=>field.name);
  if(failed.length)void form.validateFields(failed).catch(()=>{});
 },[en,form]);
 const [signoutOpen,setSignoutOpen]=useState(false);
 const signoutTrigger=useRef<HTMLButtonElement|null>(null),returnSignoutFocus=useRef(false);
 const signoutCancel=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{
  if(!signoutOpen)return;
  // rc-dialog checks focus in the outer document, where shadow focus is
  // reported as the host. Cycle only this account modal's real tab stops.
  const cycle=(event:KeyboardEvent)=>{
   if(event.altKey||event.ctrlKey||event.metaKey||event.defaultPrevented)return;
   const dialog=portals.querySelector<HTMLElement>('[role="dialog"]');
   if(!dialog?.getClientRects().length)return;
   // The opener can still own focus as the new modal enters. Escape is
   // cancellation only, never logout; scope it to this open account dialog.
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismissSignout();return;}
   if(event.key!=='Tab')return;
   const stops=[...dialog.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]')].filter(el=>
    el.tabIndex>=0&&el.getClientRects().length>0&&!el.matches(':disabled,[aria-disabled="true"]')&&
    !el.closest('[hidden],[inert],[aria-hidden="true"]')&&getComputedStyle(el).visibility==='visible');
   if(!stops.length)return;
   const index=stops.findIndex(el=>el===shadow.activeElement);
   const next=index<0?(event.shiftKey?stops.length-1:0):(index+(event.shiftKey?-1:1)+stops.length)%stops.length;
   event.preventDefault();event.stopPropagation();stops[next].focus({preventScroll:true});
  };
  window.addEventListener('keydown',cycle,true);
  return ()=>window.removeEventListener('keydown',cycle,true);
 },[signoutOpen,busy]);

 function dismissSignout(){
  if(busy)return;
  returnSignoutFocus.current=true;
  setSignoutOpen(false);
 }
 function restoreSignoutFocus(open:boolean){
  if(open||!returnSignoutFocus.current)return;
  returnSignoutFocus.current=false;
  // Ant sees the shadow host as document.activeElement. Only reclaim focus
  // if it stayed in this dismissing dialog or there is no other target.
  const active=shadow.activeElement;
  const trigger=signoutTrigger.current;
  if(trigger?.isConnected&&!trigger.disabled&&(!active||portals.contains(active)))trigger.focus({preventScroll:true});
 }

 async function post(path:string,values:unknown){return fetch(new URL('./api/v1/auth/'+path,base),{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',referrerPolicy:'origin',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(values)});}
 async function submit(values:Record<string,string>){
  if(busy)return;setBusy(true);setError('');
  try{
   const response=await post(login?'login':'password',login?{userName:values.userName,password:values.password}:{currentPassword:values.currentPassword,newPassword:values.newPassword});
   if(!response.ok){setError(response.status===429?'تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.':login?'ورود تأیید نشد.':'تغییر رمز تأیید نشد؛ رمز فعلی و شرایط رمز جدید را بررسی کنید.');return;}
   location.replace(base.href);
  }catch{setError('ارتباط با سرور برقرار نشد؛ نتیجهٔ عملیات تأیید نشده است.');}
  finally{form.resetFields(login?['password']:['currentPassword','newPassword']);setBusy(false);}
 }
 async function logout(){if(busy)return;setBusy(true);setError('');try{const response=await post('logout',{});if(!response.ok)throw Error();location.replace(new URL('./login',base).href);}catch{setError('خروج تأیید نشد؛ دوباره تلاش کنید.');}finally{setBusy(false);}}
 return <main className="account"><LanguageButton/><Typography.Title level={2}>{login?<bdi dir="ltr">NSP Portfolio Builder V{document.getElementById('portfolio-account-root')?.dataset.version}</bdi>:t('حساب کاربری')}</Typography.Title>{error&&<Alert type="error" showIcon message={t(error)}/>}
  <Form form={form} layout="vertical" onFinish={submit} disabled={busy}>
   {login?<><Form.Item name="userName" label={t('نام کاربری')} rules={[{required:true,message:t('نام کاربری را وارد کنید.')},{max:128}]}><Input autoComplete="username" maxLength={128} autoFocus/></Form.Item><Form.Item name="password" label={t('رمز عبور')} rules={[{required:true,message:t('رمز عبور را وارد کنید.')},{max:256}]}><Input.Password iconRender={passwordVisibilityIcon} autoComplete="current-password" maxLength={256}/></Form.Item></>:<><Typography.Paragraph>{t('تغییر رمز اختیاری است. رمز جدید باید حداقل ۱۲ نویسه داشته باشد و با رمز فعلی متفاوت باشد.')}</Typography.Paragraph><Form.Item name="currentPassword" label={t('رمز فعلی')} rules={[{required:true,message:t('رمز فعلی را وارد کنید.')}]}><Input.Password iconRender={passwordVisibilityIcon} autoComplete="current-password" maxLength={256}/></Form.Item><Form.Item name="newPassword" label={t('رمز جدید')} dependencies={['currentPassword']} rules={[{required:true,message:t('رمز جدید را وارد کنید.')},{min:12,max:256,message:t('رمز باید بین ۱۲ تا ۲۵۶ نویسه باشد.')},({getFieldValue})=>({validator:(_rule,value)=>!value||value!==getFieldValue('currentPassword')?Promise.resolve():Promise.reject(Error(t('رمز جدید باید متفاوت باشد.')))})]}><Input.Password iconRender={passwordVisibilityIcon} autoComplete="new-password" maxLength={256}/></Form.Item></>}
   <Button type="primary" htmlType="submit" loading={busy} block>{login?t('ورود'):t('تغییر رمز')}</Button>
  </Form>
  {!login&&<Space style={{marginTop:16}}><Button href={base.href} disabled={busy}>{t('بازگشت')}</Button><Button danger disabled={busy} aria-haspopup="dialog" aria-expanded={signoutOpen} onClick={event=>{
   signoutTrigger.current=event.currentTarget instanceof HTMLButtonElement?event.currentTarget:null;returnSignoutFocus.current=false;setSignoutOpen(true);
  }}>{t('خروج')}</Button>
  <Modal open={signoutOpen} title={t('از حساب کاربری خارج شوید؟')} getContainer={()=>portals}
   maskClosable={false} closable={{'aria-label':en?'Close':'بستن'}} transitionName="" maskTransitionName=""
   focusTriggerAfterClose={false} afterOpenChange={open=>{if(open)signoutCancel.current?.focus({preventScroll:true});else restoreSignoutFocus(false);}}
   onCancel={dismissSignout} footer={[
    <Button key="cancel" ref={signoutCancel} autoFocus onClick={dismissSignout}>{t('انصراف')}</Button>,
    <Button key="signout" type="primary" danger disabled={busy} onClick={()=>{setSignoutOpen(false);void logout();}}>{t('خروج')}</Button>
   ]}/></Space>}
 </main>;
}
const styleCache=createCache();
function AccountRoot(){const en=useLanguage(mount,portals);
 useLayoutEffect(()=>{
  // This entry owns the standalone account document, not an embedded editor.
  document.documentElement.lang=en?'en':'fa';
  document.documentElement.dir=en?'ltr':'rtl';
  document.title='NSP Portfolio — '+t(login?'ورود':'حساب کاربری');
 },[en]);
 return (<StyleProvider container={shadow} cache={styleCache} autoClear><ConfigProvider direction={en?'ltr':'rtl'} locale={en?enUS:faIR} getPopupContainer={()=>portals} theme={{token:{fontFamily:'Tahoma, Arial, sans-serif',colorPrimary:'#315fce',controlHeight:40}}}><Account en={en}/></ConfigProvider></StyleProvider>);}
createRoot(mount).render(<AccountRoot/>);
