import {useEffect,useId,useState} from 'react';
import {Radio} from 'antd';
import type {PortfolioServices} from './contracts';
import {isEnglish} from './language';

export type MainMenuLayout='side'|'top';
export function normalizeMainMenuLayout(raw:unknown):MainMenuLayout{return raw==='top'?'top':'side';}
/** This is a browser UI preference, not workspace/document data. The API
 * has no account appearance setting. Namespace by backend and host user. */
function preferenceKey(services:PortfolioServices):string{
 const backend=new URL(services.baseUrl,location.href);
 const identity=services.session?[services.session.role,services.session.user]:['embedded','anonymous'];
 return 'nsp-portfolio:main-menu-layout:v1:'+encodeURIComponent(JSON.stringify([backend.origin,backend.pathname,...identity]));
}
function read(key:string):MainMenuLayout{
 try{return normalizeMainMenuLayout(localStorage.getItem(key));}catch{return 'side';}
}
export function useMainMenuLayout(services:PortfolioServices){
 const key=preferenceKey(services);
 const [state,setState]=useState(()=>({key,value:read(key)}));
 const layout=state.key===key?state.value:read(key);
 useEffect(()=>{
  setState({key,value:read(key)});
  const sync=(e:StorageEvent)=>{
   try{if(e.storageArea===localStorage&&(e.key===key||e.key===null))setState({key,value:read(key)});}catch{/* session only */}
  };
  window.addEventListener('storage',sync);
  return ()=>window.removeEventListener('storage',sync);
 },[key]);
 return {layout,setLayout:(value:MainMenuLayout)=>{
  const normalized=normalizeMainMenuLayout(value);
  setState({key,value:normalized});
  try{localStorage.setItem(key,normalized);}catch{/* session only */}
 }};
}
export function MainMenuAppearance({layout,setLayout,showHeading=true}:{layout:MainMenuLayout;setLayout:(value:MainMenuLayout)=>void;showHeading?:boolean}){
 const en=isEnglish(),headingId=useId(),labelId=useId();
 const label=en?'Main Menu Layout':'چیدمان منوی اصلی';
 return <section className="pb-menu-appearance" aria-labelledby={showHeading?headingId:labelId}>
  {showHeading&&<h3 id={headingId}>{en?'Appearance':'ظاهر'}</h3>}
  <label id={labelId}>{label}</label>
  <Radio.Group aria-labelledby={labelId} value={layout} onChange={e=>setLayout(normalizeMainMenuLayout(e.target.value))}>
   <Radio value="side">{en?'Side Menu':'منوی کناری'}</Radio>
   <Radio value="top">{en?'Top Menu':'منوی بالایی'}</Radio>
  </Radio.Group>
  <p className="pb-muted">{en?'Choose a side navigation or a horizontal menu to free the sidebar space. This preference does not change your document.':'منوی کناری یا منوی افقی را انتخاب کنید تا فضای کناری آزاد شود. این تنظیم محتوای سند شما را تغییر نمی‌دهد.'}</p>
 </section>;
}
