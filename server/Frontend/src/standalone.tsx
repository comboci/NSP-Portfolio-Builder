import {t,isEnglish} from './language';
import {mountPortfolio} from './index';

// Apply the saved UI locale before the asynchronous session request or runtime mount.
document.documentElement.dir=isEnglish()?'ltr':'rtl';
document.documentElement.lang=isEnglish()?'en':'fa';
const container=document.getElementById('portfolio-root');
if(!(container instanceof HTMLElement))throw Error('Missing Portfolio mount container.');
const mode=document.querySelector<HTMLMetaElement>('meta[name=nsp-persistence-mode]')?.content;
if(mode!=='sqlite-mig006'&&mode!=='sqlserver-mig003')throw Error('Missing Portfolio persistence boundary.');
const baseUrl=new URL('./',location.href).href;
try{
 const response=await fetch(new URL('./api/v1/session',baseUrl),{credentials:'same-origin',cache:'no-store',mode:'same-origin',redirect:'error'});
 if(!response.ok)throw Error('نشست کاربری تأیید نشد؛ صفحه را پس از ورود دوباره بارگذاری کنید.');
 const session=await response.json();
 if(typeof session.user!=='string'||!['manager','reader'].includes(session.role))throw Error('پاسخ نشست معتبر نیست.');
 session.localAccount=!!document.querySelector('meta[name=nsp-local-account]');
 mountPortfolio(container,{baseUrl,databaseProvider:mode,session,permissions:{canWrite:()=>session.role==='manager'},standalone:true});
}catch(error){const message=document.createElement('p');message.setAttribute('role','alert');message.dir=isEnglish()?'ltr':'rtl';message.lang=isEnglish()?'en':'fa';message.textContent=t(error instanceof Error?error.message:'بارگذاری رابط انجام نشد.');(container.shadowRoot??container).replaceChildren(message);}
