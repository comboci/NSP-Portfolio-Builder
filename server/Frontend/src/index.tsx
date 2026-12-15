import {createRoot} from 'react-dom/client';
import {App,ConfigProvider} from 'antd';
import faIR from 'antd/locale/fa_IR';
import {createCache,StyleProvider} from '@ant-design/cssinjs';
import {PortfolioApp} from './PortfolioApp';
import {PortfolioRuntime} from './runtime';
import type {PortfolioHandle,PortfolioServices} from './contracts';
import styles from './portfolio.css?inline';
export type {PortfolioHandle,PortfolioServices} from './contracts';

const mounts=new WeakMap<HTMLElement,PortfolioHandle>();
export function mountPortfolio(container:HTMLElement,services:PortfolioServices):PortfolioHandle{
 if(mounts.has(container))throw Error('Portfolio is already mounted in this container.');
 const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
 if(shadow.childNodes.length)throw Error('Portfolio requires an empty module container.');
 const css=document.createElement('style');css.textContent=styles;shadow.append(css);
 const runtime=new PortfolioRuntime(shadow,services);let root:ReturnType<typeof createRoot>;
 try{
  runtime.start();root=createRoot(runtime.reactHost);
  root.render(<StyleProvider container={shadow} cache={createCache()} autoClear><ConfigProvider direction="rtl" locale={faIR} componentSize="middle" getPopupContainer={()=>runtime.portals} theme={{token:{fontFamily:'Tahoma, Arial, sans-serif',colorPrimary:'#315fce',colorBgLayout:'#f3f6fa',controlHeight:36,borderRadius:8},components:{Table:{headerBg:'#edf3fb'},Menu:{itemBorderRadius:10}}}}><App message={{getContainer:()=>runtime.portals}} notification={{getContainer:()=>runtime.portals}}><PortfolioApp runtime={runtime}/></App></ConfigProvider></StyleProvider>);
 }catch(error){runtime.dispose();css.remove();throw error;}
 let unmounting=false;
 const handle:PortfolioHandle={navigate:destination=>runtime.navigate(destination),async unmount(){
  if(unmounting)return false;unmounting=true;
  try{
   if(runtime.navigationBlocked){runtime.notify('ابتدا کوئری باز را ذخیره یا با انصراف صریح ببندید.');return false;}
   if(!await runtime.engine.close()){runtime.notify('خروج تأیید نشد؛ پیش‌نویس و وضعیت بازیابی حفظ شدند.');return false;}
   root.unmount();runtime.dispose();css.remove();mounts.delete(container);return true;
  }catch(error){runtime.notify(error);return false;}finally{unmounting=false;}
 }};
 mounts.set(container,handle);return handle;
}
