import {createPortal} from 'react-dom';
import {t,isEnglish,LanguageButton,LiveLocalizedMessage,projectPortfolioCount} from './language';
import {cloneElement,Component,isValidElement,useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {CSSProperties,KeyboardEvent,ReactNode,ReactElement} from 'react';
import {App,Alert,Button,Drawer,Input,Layout,Menu,Modal,Popconfirm,Space,Spin,Statistic,Table,Tag,Typography} from 'antd';
import {CloseOutlined,SearchOutlined,FolderOpenOutlined,PushpinOutlined,PushpinFilled,MenuOutlined,SettingOutlined} from '@ant-design/icons';
import type {PortfolioRuntime} from './runtime';
import {LegacyContextMenus,LegacyDialogs,LegacyScreen,Nodes,PrintHelp} from './legacy-surface';
import {QueryBuilder} from './QueryBuilder';
import {buildMainMenuRegistry, mainMenuItems} from './main-menu';
import {MainMenuAppearance,useMainMenuLayout} from './main-menu-layout';
import {storageDiagnosticText,storagePresentation} from './storage-presentation';

function InteractionDialog({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);const request=runtime.interaction,[value,setValue]=useState('');
 const renameInput=useRef<import('antd').InputRef>(null);
 const editedRequest=useRef<typeof request>(null);
 const destructiveCancel=useRef<HTMLButtonElement>(null);
 useEffect(()=>{setValue(request?.initial||'');},[request]);
 if(!request)return null;
 const finishPrompt=()=>request.finish(request.trackDefault?{value,usedDefault:editedRequest.current!==request&&value===request.initial}:value);
 const hotelContext=request.presentation==='delete-hotel-context';
 const layerDelete=request.presentation==='delete-layer';
 const imageReset=request.presentation==='reset-image-library';
 const imageBulkDelete=request.presentation==='delete-selected-images';
 const dataEntryDelete=request.presentation==='delete-data-entry';
 const dataControlDelete=request.presentation==='delete-data-control';
 const pageNumberDelete=request.presentation==='delete-page-number';
 if(request.kind==='confirm'&&(request.presentation==='delete-component-draft'||hotelContext||layerDelete||imageReset||imageBulkDelete||dataEntryDelete||dataControlDelete||pageNumberDelete))
  // Distinct consecutive confirmation requests must not reuse a focused Delete button. The raw title stays stable during locale switching.
  return <Modal key={request.presentation+":"+request.title} open centered closable={false} transitionName="" maskTransitionName="" focusTriggerAfterClose={false}
    afterOpenChange={opened=>{if(opened)destructiveCancel.current?.focus({preventScroll:true});}}
    title={pageNumberDelete?(isEnglish()?'Delete Page Number':'حذف شماره صفحه'):dataEntryDelete?(isEnglish()?'Delete data entry':'حذف ورودی داده'):dataControlDelete?(isEnglish()?'Delete data control':'حذف کنترل داده'):imageBulkDelete?(isEnglish()?'Delete selected images':'حذف تصاویر انتخاب‌شده'):imageReset?(isEnglish()?'Reset image library':'ریست کتابخانه تصاویر'):hotelContext?(isEnglish()?'Delete Hotel Context':'حذف زمینهٔ هتل'):layerDelete?(isEnglish()?'Delete layer':'حذف لایه'):(isEnglish()?'Delete component draft':'حذف پیش‌نویس کامپوننت')} getContainer={()=>runtime.portals} maskClosable={false}
    onCancel={()=>request.finish(false)} footer={[
    <Button key="cancel" ref={destructiveCancel} autoFocus onClick={()=>request.finish(false)}>{t('انصراف')}</Button>,
    <Button key="delete" danger type="primary" onClick={()=>request.finish(true)}>{imageReset?(isEnglish()?'Reset library':'ریست کتابخانه'):t('حذف')}</Button>,
   ]}><Typography.Paragraph style={{whiteSpace:'pre-line'}}>{request.localizedMessage?(isEnglish()?request.localizedMessage.en:request.localizedMessage.fa):t(request.title)}</Typography.Paragraph></Modal>;
 if(request.kind==='confirm'&&request.intent!=='normal'&&/حذف|delete/i.test(request.title)){
  const rect=runtime.lastActionRect;
  return <Popconfirm open title={request.localizedMessage?(isEnglish()?request.localizedMessage.en:request.localizedMessage.fa):t(request.title)} okText={t('حذف')} cancelText={t('انصراف')} onConfirm={()=>request.finish(true)} onCancel={()=>request.finish(false)} getPopupContainer={()=>runtime.portals}><span style={{position:'fixed',top:Math.min(innerHeight-80,rect?.bottom||innerHeight/2),left:Math.min(innerWidth-40,rect?.left||innerWidth/2),width:1,height:1}}/></Popconfirm>;
 }
 // An exact repository replacement can overwrite current private resources.
 // Keep Cancel focused immediately; a file chooser has no persistent focus target
 // and entry motion can swallow an immediate Escape before rc-dialog focuses.
 const projectReplace=request.kind==='confirm'&&request.title.startsWith('پروژه «')&&request.title.endsWith('» در برنامه وجود دارد. نسخه فایل جایگزین شود؟ تغییرات و منابع خصوصی پروژه فعلی جایگزین خواهند شد.');
 if(projectReplace)return <Modal key={request.title} open centered transitionName="" maskTransitionName="" closable={{'aria-label':isEnglish()?'Close':'بستن'}} closeIcon={<CloseOutlined aria-hidden="true"/>}
    afterOpenChange={opened=>{if(opened)destructiveCancel.current?.focus({preventScroll:true});}}
    title={t('تأیید عملیات')} getContainer={()=>runtime.portals} maskClosable={false}
    onCancel={()=>request.finish(false)} footer={[
      <Button key="cancel" ref={destructiveCancel} autoFocus onClick={()=>request.finish(false)}>{t('انصراف')}</Button>,
      <Button key="replace" type="primary" danger onClick={()=>request.finish(true)}>{t('تأیید')}</Button>,
    ]}><Typography.Paragraph style={{whiteSpace:'pre-line'}}>{request.localizedMessage?(isEnglish()?request.localizedMessage.en:request.localizedMessage.fa):t(request.title)}</Typography.Paragraph></Modal>;
 // The thumbnail menu disappears before page Cut opens. Focus this confirmation before the user can press Escape.
 const pageCut=request.kind==='confirm'&&request.title==='صفحه برای انتقال علامت‌گذاری شود؟ مبدأ تا ثبت قطعی چسباندن باقی می‌ماند.';
 // Keep text entered immediately after opening the group rename prompt from
 // losing focus to the dialog container when its entry motion completes.
 const immediateRename=request.kind==='prompt'&&request.title==='نام گروه:';
 return <Modal open centered transitionName={pageCut||immediateRename?'':undefined} afterOpenChange={immediateRename?visible=>{
  const field=renameInput.current?.input,active=runtime.shadow.activeElement;
  // rc-dialog focuses its content wrapper using document.activeElement,
  // which is the shadow host rather than the focused input.
  if(visible&&field?.isConnected&&active!==field&&active?.contains(field))field.focus({preventScroll:true});
 }:undefined} closable={{'aria-label':isEnglish()?'Close':'بستن'}} closeIcon={<CloseOutlined aria-hidden="true"/>} title={request.kind==='prompt'?t('ورود مقدار'):t('تأیید عملیات')} getContainer={()=>runtime.portals} maskClosable={false} onCancel={()=>request.finish(request.kind==='prompt'?null:false)} onOk={()=>{if(request.kind==='prompt')finishPrompt();else request.finish(true);}} okText={t('تأیید')} cancelText={t('انصراف')}><Typography.Paragraph style={{whiteSpace:'pre-line'}}>{request.localizedMessage?(isEnglish()?request.localizedMessage.en:request.localizedMessage.fa):t(request.title)}</Typography.Paragraph>{request.kind==='prompt'&&<Input ref={immediateRename?renameInput:undefined} autoFocus aria-label={request.localizedMessage?(isEnglish()?request.localizedMessage.en:request.localizedMessage.fa).split('\n',1)[0]:t(request.title)} value={value} onChange={event=>{editedRequest.current=request;setValue(event.target.value);}} onPressEnter={finishPrompt}/>}</Modal>;
}
function AccountLink({runtime}:{runtime:PortfolioRuntime}){
 return runtime.services.session?.localAccount?<Button onClick={()=>void (async()=>{if(await runtime.engine.close())location.assign(new URL('./account',runtime.services.baseUrl).href);})()}>{t('حساب کاربری')}</Button>:null;
}
export class SurfaceBoundary extends Component<{children:ReactNode;runtime:PortfolioRuntime;storageMessage:string},{error:string}>{
 state={error:''};static getDerivedStateFromError(error:Error){return {error:error.message};}
 render(){return this.state.error?<Alert type="error" showIcon message={t(this.props.storageMessage)} description={t(this.state.error)} action={<Button onClick={()=>{this.setState({error:''});this.props.runtime.engine.refresh();}}>{t('تلاش مجدد')}</Button>}/>:this.props.children;}
}
const enProjectDate=new Intl.DateTimeFormat('en-US-u-ca-gregory',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const faProjectDate=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
function projectDate(raw:string|null|undefined){
 if(raw==null||raw==='')return t('ثبت نشده');
 const timestamp=Number(raw);
 if(!Number.isSafeInteger(timestamp)||Number.isNaN(new Date(timestamp).getTime()))return t('ثبت نشده');
 return (isEnglish()?enProjectDate:faProjectDate).format(timestamp);
}
function Projects({runtime}:{runtime:PortfolioRuntime}){
 const [search,setSearch]=useState('');
 const screen=runtime.screen,projects=runtime.engine.bindings.v76ListProjects();
 const entries=[...screen.querySelectorAll<HTMLElement>('.v223-project-entry')];
 const rows=entries.map((node,index)=>({key:String(projects[index]?.id??index),node,name:(isEnglish()?node.querySelector('.v223-project-name > [data-pb-default-name-en]')?.getAttribute('data-pb-default-name-en'):null)??(node.querySelector('.v223-project-name')?.textContent?.trim()||''),
  creator:node.querySelector('[data-pb-project-creator]')?.textContent??'',
  creatorKind:node.querySelector('[data-pb-project-creator]')?.getAttribute('data-pb-project-creator'),
  createdOn:node.querySelector('[data-pb-project-date]')?.getAttribute('data-pb-project-date'),
  portfolioCount:node.querySelector('[data-pb-project-portfolio-count]')?.getAttribute('data-pb-project-portfolio-count'),expanded:node.querySelector('.v223-project-arrow')?.getAttribute('aria-expanded')==='true'}))
  .filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const actions=screen.querySelector('.v223-projects-bar .toolbar');
 return <><div className="pb-page-title"><Typography.Title level={2}>{t('پروژه‌ها و پورتفولیوها')}</Typography.Title>{actions&&<div className="pb-actions"><Nodes nodes={[...actions.childNodes]} runtime={runtime}/></div>}</div>
  <Input.Search allowClear enterButton={<Button aria-label={t('جست‌وجوی پروژه')} icon={<SearchOutlined aria-hidden="true"/>}/>} className="pb-search" placeholder={t('جست‌وجوی پروژه')} aria-label={t('جست‌وجوی پروژه')} value={search} onChange={event=>setSearch(event.target.value)}/>
  <Table className="pb-project-table" size="small" dataSource={rows} rowKey="key" scroll={{x:850}} pagination={{defaultPageSize:15,showSizeChanger:true,itemRender:(_page,kind,element)=>{
   if((kind!=='prev'&&kind!=='next')||!isValidElement(element))return element;
   const button=element as ReactElement<{children?:ReactNode;'aria-label'?:string}>;
   const label=kind==='prev'?(isEnglish()?'Previous Page':'صفحه قبلی'):(isEnglish()?'Next Page':'صفحه بعدی');
   return cloneElement(button,{'aria-label':label},<span aria-hidden="true">{button.props.children}</span>);
  }}} locale={{emptyText:search.trim()&&entries.length?t('پروژه‌ای مطابق جست‌وجو پیدا نشد.'):t('پروژه‌ای وجود ندارد.')}} columns={[
   {title:t('نام پروژه'),dataIndex:'name',width:'22%',render:(_value,row)=><Button type="link" className="pb-project-link" onClick={()=>{const trigger=row.node.querySelector<HTMLElement>('.v223-project-arrow');if(trigger)runtime.fire(trigger,'click');}}>{row.name}</Button>},
   {title:t('اطلاعات ثبت‌شده'),width:'28%',render:(_value,row)=><span>
    <span data-pb-project-created-by>{t('ایجادکننده')}: <bdi>{row.creatorKind==='missing'?t('ثبت نشده'):row.creatorKind==='local-default'?t('کاربر محلی'):row.creator}</bdi></span>{' · '}
    <span data-pb-project-created-on>{t('تاریخ ایجاد')}: <bdi>{projectDate(row.createdOn)}</bdi></span>{' · '}<span data-pb-visible-portfolio-count>{projectPortfolioCount(row.portfolioCount)}</span>
   </span>},
   {title:t('عملیات'),render:(_value,row)=><div className="pb-actions"><Nodes nodes={[...(row.node.querySelector('.v223-project-buttons')?.childNodes||[])]} runtime={runtime}/></div>}
  ]} expandable={{expandedRowKeys:rows.filter(r=>r.expanded).map(r=>r.key),onExpand:(_expanded,row)=>{const button=row.node.querySelector<HTMLElement>('.v223-project-arrow');if(button)runtime.fire(button,'click');},expandedRowRender:row=><Nodes nodes={[...row.node.childNodes].filter(node=>!(node instanceof Element&&node.classList.contains('v223-project-head')))} runtime={runtime}/>}}/>
 </>;
}
function Dashboard({runtime}:{runtime:PortfolioRuntime}){
 const workspace=runtime.engine.workspace,projects=runtime.engine.bindings.v76ListProjects();
 const portfolios=projects.flatMap((p:any)=>p.data?.portfolios||[]),pages=portfolios.flatMap((p:any)=>p.pages||[]);
 const numberFormat=new Intl.NumberFormat(isEnglish()?'en':'fa');
 return <><Typography.Title level={2}>{t('داشبورد پورتفولیو')}</Typography.Title><div className="pb-statistics">
  {[[t('پروژه‌ها'),projects.length],[t('پورتفولیوها'),portfolios.length],[t('صفحه‌ها'),pages.length],[t('قالب‌ها'),(workspace.templates||[]).length]].map(([label,value])=><Statistic key={String(label)} title={label} value={value} formatter={n=>numberFormat.format(Number(n))}/>)}</div>
  <Typography.Title level={4}>{t('ادامهٔ کار')}</Typography.Title><Space wrap><Button type="primary" icon={<FolderOpenOutlined aria-hidden="true"/>} onClick={()=>void runtime.navigate('v76projects')}>{t('پروژه‌ها و پورتفولیوها')}</Button><Button onClick={()=>void runtime.navigate('v137library')}>{t('کتابخانه قالب‌ها')}</Button><Button onClick={()=>void runtime.navigate('v355-data-profiles')}>{t('کوئری‌ها')}</Button></Space>
  <Typography.Paragraph className="pb-intro">{t('داده‌ها و طرح سند از فضای کاری جاری خوانده می‌شوند. مختصات سند، ابعاد چاپ و اتصال‌های داده با تغییر اندازهٔ نمایشگر تغییر نمی‌کنند.')}</Typography.Paragraph>
 </>;
}
// rc-menu looks up keyboard targets in document, outside this app's shadow root.
function onMainMenuKeyDown(event:KeyboardEvent<HTMLElement>){
 if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!(event.target instanceof HTMLElement))return;
 const root=event.currentTarget;
 const current=event.target.closest<HTMLElement>('[role=menuitem]');
 if(current&&!root.contains(current))return;
 const items=[...root.querySelectorAll<HTMLElement>('[role=menuitem]')].filter(item=>!item.closest('[aria-hidden="true"]')&&item.getAttribute('aria-disabled')!=='true'&&item.getClientRects().length>0);
 if(!items.length)return;
 const consumed=()=>{event.preventDefault();event.stopPropagation();};
 const key=event.key;
 if((key==='Enter'||key===' ')&&current&&items.includes(current)){
  consumed();
  if(!event.repeat)current.click();
  return;
 }
 if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return;
 consumed();
 const index=current?items.indexOf(current):-1;
 const next=key==='Home'?0:key==='End'?items.length-1:key==='ArrowDown'?(index+1)%items.length:index<=0?items.length-1:index-1;
 items[next]?.focus();
}
// rc-menu's document-level keyboard lookup cannot cross our shadow root.
// Keep all actions on the same Ant Menu click path and route guard.
function onTopMenuKeyDown(event:KeyboardEvent<HTMLElement>,shadow:ShadowRoot){
 if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.nativeEvent.isComposing||!(event.target instanceof HTMLElement))return;
 const item=event.target.closest<HTMLElement>('[role=menuitem]');
 if(!item)return;
 const root=event.currentTarget.querySelector<HTMLElement>('[role=menu]');
 const menu=item.closest<HTMLElement>('[role=menu]');
 if(!root||!menu)return;
 const visible=(node:HTMLElement)=>node.getClientRects().length>0&&!node.closest('[aria-hidden="true"]')&&node.getAttribute('aria-disabled')!=='true';
 const children=(parent:HTMLElement)=>[...parent.querySelectorAll<HTMLElement>('[role=menuitem]')].filter(n=>n.closest('[role=menu]')===parent&&visible(n));
 const top=children(root);
 const group=menu===root?item:top.find(n=>n.getAttribute('aria-controls')===menu.id);
 if(!group)return;
 const key=event.key;
 const consume=()=>{event.preventDefault();event.stopPropagation();};
 const focus=(node?:HTMLElement)=>node?.focus({preventScroll:true});
 const close=()=>{if(group.getAttribute('aria-expanded')==='true')group.click();};
 const open=(last:boolean)=>{
  const id=group.getAttribute('aria-controls');if(!id)return;
  if(group.getAttribute('aria-expanded')!=='true')group.click();
  let attempts=0;
  const wait=()=>{
   if(!group.isConnected||group.getAttribute('aria-expanded')!=='true')return;
   const popup=shadow.getElementById(id);
   const leaves=popup instanceof HTMLElement?children(popup):[];
   if(leaves.length){focus(last?leaves.at(-1):leaves[0]);return;}
   if(++attempts<20)requestAnimationFrame(wait);
  };
  requestAnimationFrame(wait);
 };
 if(key==='Escape'&&group.getAttribute('aria-expanded')==='true'){consume();close();focus(group);return;}
 if(key==='Enter'||key===' '){consume();if(event.repeat)return;
  if(menu===root&&group.hasAttribute('aria-controls')){
   if(group.getAttribute('aria-expanded')==='true'){close();focus(group);}else open(false);
  }else item.click();
  return;
 }
 if(menu===root){
  if(key==='ArrowDown'||key==='ArrowUp'){if(group.hasAttribute('aria-controls')){consume();open(key==='ArrowUp');}return;}
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(key)||!top.length)return;
  consume();close();const at=top.indexOf(item),forward=(key==='ArrowRight')===isEnglish();
  focus(key==='Home'?top[0]:key==='End'?top.at(-1):top[(at+(forward?1:top.length-1))%top.length]);return;
 }
 if(!['ArrowDown','ArrowUp','Home','End','ArrowLeft','ArrowRight'].includes(key))return;
 consume();
 if(key==='ArrowLeft'||key==='ArrowRight'){
  close();const at=top.indexOf(group),forward=(key==='ArrowRight')===isEnglish();
  focus(top[(at+(forward?1:top.length-1))%top.length]);return;
 }
 const leaves=children(menu);if(!leaves.length)return;
 const at=leaves.indexOf(item);focus(key==='Home'?leaves[0]:key==='End'?leaves.at(-1):leaves[(at+(key==='ArrowDown'?1:leaves.length-1))%leaves.length]);
}
export function PortfolioApp({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const {message}=App.useApp();
 const customNotifications=runtime.services.notifications;
 useEffect(()=>{
  runtime.setNotifications(customNotifications||{error:text=>void message.error(text),info:text=>void message.info(text),success:text=>void message.success(text)},
   customNotifications?undefined:source=>void message.success(<LiveLocalizedMessage source={source}/>),
   customNotifications?undefined:source=>void message.error(<LiveLocalizedMessage source={source}/>));
 },[runtime,customNotifications,message]);
 const [navPinned,setNavPinned]=useState(()=>{
  try{return localStorage.getItem('nsp-portfolio:menu-pinned')!=='false';}catch{return true;}
 });
 const [peek,setPeek]=useState(false),[mobileOpen,setMobileOpen]=useState(false);
 const {layout:menuLayout,setLayout:setMenuLayout}=useMainMenuLayout(runtime.services);
 const [appearanceOpen,setAppearanceOpen]=useState(false);
 const appearanceButton=useRef<HTMLButtonElement>(null);
 const appearanceLabel=isEnglish()?'Appearance':'ظاهر';
 const closeAppearance=()=>setAppearanceOpen(false);
 useEffect(()=>{setPeek(false);setMobileOpen(false);},[menuLayout]);
 const mobileOpener=useRef<HTMLElement|null>(null);
 const mobileFocusPending=useRef(false);
 const dismissMobileMenu=()=>{mobileFocusPending.current=true;setMobileOpen(false);};
 const restoreMobileMenuFocus=(open:boolean)=>{
  if(open||!mobileFocusPending.current)return;
  requestAnimationFrame(()=>{
   if(!mobileFocusPending.current)return;
   mobileFocusPending.current=false;
   const button=mobileOpener.current;
   if(button?.isConnected&&button.getClientRects().length)button.focus({preventScroll:true});
  });
 };
 const collapsed=!navPinned&&!peek;
 const sideWidth=230,collapsedSideWidth=60;
 const occupiedSideWidth=menuLayout==='side'?(collapsed?collapsedSideWidth:sideWidth):0;
 const pinLabel=navPinned?t('جمع‌شدن خودکار منو'):t('ثابت کردن منو');
 const toggleMenu=()=>{setPeek(false);setNavPinned(!navPinned);
  try{localStorage.setItem('nsp-portfolio:menu-pinned',String(!navPinned));}catch{/* Session only. */}
 };
 const engine=runtime.engine,storage=engine.storage,route=engine.route;
 const ready=storage.startupReady===true,loading=!ready&&!storage.saveBlocked;
 const receiptStatus=storagePresentation(storage);
 const items=mainMenuItems(buildMainMenuRegistry(engine.menu));
 const navigate=async(destination:string)=>{if(await runtime.navigate(destination)){setMobileOpen(false);setPeek(false);}};
 const navigation=<Menu mode="inline" onKeyDownCapture={onMainMenuKeyDown} selectedKeys={[route]} items={items} inlineCollapsed={collapsed} onClick={({key})=>void navigate(key)}/>;
 // The thumbnail popup already lives in the shadow host and owns native key/pointer handling.
 const auxiliary=runtime.auxiliary.filter(node=>!(node instanceof HTMLDialogElement)&&!node.matches('.v235-page-context,.v222-lightbox,.v222-context,[role=dialog],.v13-modal-overlay,.v13-review-overlay,.v13-dialog-backdrop,#v37-print-snapshot,#nsp-unchecked-print-notice,#v137-menu,.v211-context-menu,[data-pb-template-menu-items]'));
 return <Layout className="pb-app" data-pb-main-menu-layout={menuLayout} data-pb-embedded={runtime.services.standalone===true?undefined:"true"} style={{'--pb-side-menu-width':occupiedSideWidth+'px'} as CSSProperties}>
  {menuLayout==='side'&&<Layout.Sider width={sideWidth} collapsedWidth={collapsedSideWidth} collapsed={collapsed} collapsible trigger={null} className="pb-sidebar"
   onMouseEnter={()=>{if(!navPinned)setPeek(true);}}
   onMouseLeave={event=>{if(!event.currentTarget.querySelector(':focus-visible'))setPeek(false);}}
   onFocus={()=>{if(!navPinned)setPeek(true);}}
   onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setPeek(false);}}
   onKeyDown={event=>{if(event.key==='Escape')setPeek(false);}}>
   <div className="pb-menu-head">{!collapsed&&<strong>{t('منوی اصلی')}</strong>}<Button type="text" size="small" title={pinLabel} aria-label={pinLabel} aria-pressed={navPinned} onClick={toggleMenu} icon={navPinned?<PushpinFilled/>:<PushpinOutlined/>}/></div>
   {navigation}
  </Layout.Sider>}
  <Layout className="pb-workspace"><Layout.Header className="pb-header"><div className="pb-actions"><Button className="pb-mobile-trigger" icon={<MenuOutlined/>} onClick={event=>{mobileOpener.current=event.currentTarget;mobileFocusPending.current=false;setMobileOpen(true);}} aria-expanded={mobileOpen} aria-haspopup="dialog" aria-label={t('نمایش منو')}/><Typography.Text strong>Portfolio Builder</Typography.Text><Tag>V{storage.appVersion}</Tag></div><div className="pb-actions"><Tag color={receiptStatus.color} data-pb-storage-state={receiptStatus.state}>{t(receiptStatus.label)}</Tag>{runtime.services.session?.user&&<Typography.Text>{runtime.services.session.user}</Typography.Text>}<LanguageButton/><Button ref={appearanceButton} icon={<SettingOutlined aria-hidden="true"/>} aria-label={appearanceLabel} title={appearanceLabel} aria-expanded={appearanceOpen} aria-haspopup="dialog" onClick={()=>setAppearanceOpen(true)} onKeyDown={event=>{if(appearanceOpen&&event.key==='Escape'&&!event.nativeEvent.isComposing){event.preventDefault();event.stopPropagation();closeAppearance();}}}/><AccountLink runtime={runtime}/></div></Layout.Header>
   {menuLayout==='top'&&<nav className="pb-top-menu" aria-label={t('منوی اصلی')} onKeyDownCapture={event=>onTopMenuKeyDown(event,runtime.shadow)}><Menu mode="horizontal" triggerSubMenuAction="click" selectedKeys={[route]} items={items} onClick={({key})=>void navigate(key)}/></nav>}
   <Layout.Content className="pb-content">
    {route==='preview'&&ready&&<PrintHelp/>}
    {(storage.saveBlocked||storage.saveError)&&<Alert type="error" showIcon message={storage.saveBlocked?t('ذخیره مسدود است؛ دادهٔ فعلی را پیش از خروج حفاظت کنید.'):t('ذخیره تأیید نشد؛ تغییرات فعلی حفظ شده‌اند.')} description={storageDiagnosticText(String(storage.saveError||''),isEnglish())}/>}
    {storage.startupNotice&&<Alert type="warning" showIcon message={t(String(storage.startupNotice))}/>}
    {loading?<div className="pb-loading" role="status" aria-atomic="true"><Spin/><span>{t('در حال بازیابی فضای کاری…')}</span></div>:!ready?<Alert type="warning" showIcon message={t('فضای کاری معتبر هنوز آماده نشده است. ابزارهای بازیابی در پایین در دسترس‌اند؛ دادهٔ آزمایشی جایگزین نشده است.')}/>:<SurfaceBoundary runtime={runtime} storageMessage={receiptStatus.surfaceMessage} key={route}>{route==='v355-data-profiles'?<QueryBuilder runtime={runtime}/>:route==='dashboard'?<Dashboard runtime={runtime}/>:route==='v76projects'?<Projects runtime={runtime}/>:<LegacyScreen runtime={runtime} appearance={<MainMenuAppearance layout={menuLayout} setLayout={setMenuLayout}/>}/>}</SurfaceBoundary>}
    {auxiliary.map(node=><section className="pb-auxiliary" key={node.tagName+node.id}><Nodes nodes={[node]} runtime={runtime}/></section>)}
   </Layout.Content>
  </Layout>
  <Drawer title={t('پورتفولیو')} placement={isEnglish()?'left':'right'} open={mobileOpen} width={280} onClose={dismissMobileMenu} afterOpenChange={restoreMobileMenuFocus} getContainer={()=>runtime.portals} className="pb-navigation-drawer"><Menu mode="inline" onKeyDownCapture={onMainMenuKeyDown} selectedKeys={[route]} items={items} onClick={({key})=>void navigate(key)}/></Drawer>
  {runtime.services.standalone&&createPortal(<PrintHelp printOnly/>,runtime.printHost)}
  <Modal open={appearanceOpen} title={appearanceLabel} centered width={460} className="pb-appearance-modal" transitionName="" maskTransitionName="" closable={{'aria-label':isEnglish()?'Close':'بستن'}} closeIcon={<CloseOutlined aria-hidden="true"/>} getContainer={()=>runtime.portals} footer={null} onCancel={closeAppearance} focusTriggerAfterClose={false} afterOpenChange={open=>{if(open)runtime.portals.querySelector<HTMLInputElement>('.pb-appearance-modal input[type=radio]:checked')?.focus({preventScroll:true});else appearanceButton.current?.focus({preventScroll:true});}} destroyOnHidden><MainMenuAppearance layout={menuLayout} setLayout={setMenuLayout} showHeading={false}/></Modal>
  <LegacyDialogs runtime={runtime}/>
  <LegacyContextMenus runtime={runtime}/>
  <InteractionDialog runtime={runtime}/>
 </Layout>;
}
