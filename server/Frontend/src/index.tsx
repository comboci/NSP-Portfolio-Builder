import enUS from 'antd/locale/en_US';
import {useLanguage} from './language';
import {createRoot} from 'react-dom/client';
import {App,ConfigProvider} from 'antd';
import faIR from 'antd/locale/fa_IR';
import {createCache,StyleProvider} from '@ant-design/cssinjs';
import {PortfolioApp} from './PortfolioApp';
import {PortfolioRuntime} from './runtime';
import type {PortfolioHandle,PortfolioServices} from './contracts';
import styles from './portfolio.css?inline';
import centralStyleStyles from '../../Editor/parts/styles/v93-central-style.css?inline';
import workFeatureStyles from '../../Editor/parts/styles/work-feature.css?inline';
export type {PortfolioHandle,PortfolioServices} from './contracts';

const mounts=new WeakMap<HTMLElement,PortfolioHandle>();
export function mountPortfolio(container:HTMLElement,services:PortfolioServices):PortfolioHandle{
 if(mounts.has(container))throw Error('Portfolio is already mounted in this container.');
 const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
 if(shadow.childNodes.length)throw Error('Portfolio requires an empty module container.');
 const css=document.createElement('style');css.textContent=styles+"\n"+workFeatureStyles+"\n"+centralStyleStyles;shadow.append(css);
 let runtime:PortfolioRuntime;
 try{runtime=new PortfolioRuntime(shadow,services);}catch(error){shadow.replaceChildren();throw error;}
 let root:ReturnType<typeof createRoot>|undefined;
 try{
  runtime.start();root=createRoot(runtime.reactHost);
  const styleCache=createCache();
function LocalizedApp(){const en=useLanguage(runtime.body,runtime.portals,services.standalone===true);return (<StyleProvider container={shadow} cache={styleCache} autoClear><ConfigProvider direction={en?'ltr':'rtl'} locale={en?enUS:faIR} componentSize="middle" getPopupContainer={()=>runtime.portals} theme={{token:{fontFamily:'Tahoma, Arial, sans-serif',colorPrimary:'#315fce',colorBgLayout:'#f3f6fa',controlHeight:36,borderRadius:8},components:{Table:{headerBg:'#edf3fb'},Menu:{itemBorderRadius:10}}}}><App message={{getContainer:()=>runtime.portals}} notification={{getContainer:()=>runtime.portals}}><PortfolioApp runtime={runtime}/></App></ConfigProvider></StyleProvider>);}
  root.render(<LocalizedApp/>);
 }catch(error){try{root?.unmount();}finally{try{runtime.dispose();}finally{shadow.replaceChildren();}}throw error;}
 const handle=portfolioHandle(container,shadow,runtime,root!);
 mounts.set(container,handle);return handle;
}

// A host may legitimately keep its opaque handle after teardown. Do not let
// that closed handle hold the disposed runtime or React root alive, or let it
// route a later mount that happens to reuse the same host element.
function portfolioHandle(container:HTMLElement,shadow:ShadowRoot,initialRuntime:PortfolioRuntime,initialRoot:ReturnType<typeof createRoot>):PortfolioHandle{
 let liveRuntime:PortfolioRuntime|undefined=initialRuntime, liveRoot:ReturnType<typeof createRoot>|undefined=initialRoot;
 let unmounting=false;
 return {navigate:destination=>liveRuntime?.navigate(destination)??Promise.resolve(false),async unmount(){
  const runtime=liveRuntime,root=liveRoot;
  if(unmounting||!runtime||!root)return false;
  unmounting=true;
  try{
   if(runtime.navigationBlocked){runtime.notify('ابتدا کوئری باز را ذخیره یا با انصراف صریح ببندید.');return false;}
   if(!await runtime.engine.close()){runtime.notify('خروج تأیید نشد؛ پیش‌نویس و وضعیت بازیابی حفظ شدند.');return false;}
   root.unmount();runtime.dispose();shadow.replaceChildren();mounts.delete(container);
   liveRuntime=undefined;liveRoot=undefined;
   return true;
  }catch(error){runtime.notify(error);return false;}finally{unmounting=false;}
 }};
}
