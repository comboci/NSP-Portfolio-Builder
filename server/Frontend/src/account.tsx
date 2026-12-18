import enUS from 'antd/locale/en_US';
import {t,LanguageButton,useLanguage} from './language';
import {useLayoutEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Alert,Button,ConfigProvider,Form,Input,Popconfirm,Space,Typography} from 'antd';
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
function Account(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[form]=Form.useForm();
 async function post(path:string,values:unknown){return fetch(new URL('./api/v1/auth/'+path,base),{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',headers:{'Content-Type':'application/json','X-NSP-Write':'1'},body:JSON.stringify(values)});}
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
  {!login&&<Space style={{marginTop:16}}><Button href={base.href} disabled={busy}>{t('بازگشت')}</Button><Popconfirm title={t('از حساب کاربری خارج شوید؟')} okText={t('خروج')} cancelText={t('انصراف')} onConfirm={logout}><Button danger disabled={busy}>{t('خروج')}</Button></Popconfirm></Space>}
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
 return (<StyleProvider container={shadow} cache={styleCache} autoClear><ConfigProvider direction={en?'ltr':'rtl'} locale={en?enUS:faIR} getPopupContainer={()=>portals} theme={{token:{fontFamily:'Tahoma, Arial, sans-serif',colorPrimary:'#315fce',controlHeight:40}}}><Account/></ConfigProvider></StyleProvider>);}
createRoot(mount).render(<AccountRoot/>);
