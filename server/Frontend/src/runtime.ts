import {t,isEnglish,projectFormText,templateWorkflowText,printHardErrorText} from './language';
import {boot,legacyCss,markup,version} from 'virtual:portfolio-engine';
import {authoredHandler} from './inline-actions';
import {acquirePortfolioBundledFonts} from './portfolio-bundled-fonts';
import type {Engine,PortfolioServices,QueryService} from './contracts';

export class PortfolioRuntime {
 readonly body=document.createElement('div');
 readonly source=document.createElement('div');
 readonly head=document.createElement('div');
 readonly reactHost=document.createElement('div');
 readonly portals=document.createElement('div');
 readonly printHost=document.createElement('div');
 readonly id=crypto.randomUUID?.()||'portfolio-'+Date.now();
 engine!:Engine;
 navigationBlocked=false;
 interaction:null|{kind:'prompt'|'confirm';title:string;initial:string;intent?:'normal';presentation?:'delete-component-draft'|'delete-hotel-context'|'delete-layer'|'reset-image-library'|'delete-selected-images'|'delete-data-entry'|'delete-data-control'|'delete-page-number';localizedMessage?:Readonly<{en:string;fa:string}>;trackDefault:boolean;finish:(value:string|boolean|null|{value:string;usedDefault:boolean})=>void}=null;
 lastActionRect:DOMRect|null=null;
 private interactionSerial=0;
 lastPointer={x:8,y:8};
 private listeners=new Set<()=>void>();private epoch=0;private scheduled=false;private disposed=false;
 private cleanups:(()=>void)[]=[];private bindings:Record<string,any>={};
 private handlers=new WeakMap<Element,Map<string,string>>();
 // A still-live legacy original must not own a detached React mirror.
 private focusTargets=new WeakMap<Element,WeakRef<HTMLElement>>();
 private visibleFocusTarget(original:Element){const target=this.focusTargets.get(original)?.deref();return target?.isConnected?target:null;}
 private originals=new WeakMap<HTMLElement,()=>void>();
 private requests=new Set<AbortController>();private objectUrls=new Set<string>();
 private eventWrappers=new Map<EventTarget,Map<EventListenerOrEventListenerObject,Map<string,EventListener>>>();
 private rawStyles=new Map<HTMLStyleElement,string>();private scopedStyles=new WeakMap<HTMLStyleElement,string>();
 private notifications:NonNullable<PortfolioServices['notifications']>;
 private startupNotifications:Array<{kind:'error'|'info'|'success';text:string}>=[];
 private renderLocalizedSuccess?:(source:string)=>void;
 private renderLocalizedError?:(source:string)=>void;
 private prefix:URL;
 constructor(readonly shadow:ShadowRoot,readonly services:PortfolioServices){
  this.prefix=new URL(services.baseUrl,location.href);
  if(this.prefix.origin!==location.origin||!this.prefix.pathname.endsWith('/'))throw Error('Portfolio requires a same-origin backend base ending in /.');
  // Engine startup precedes the React/Ant Design message provider. Queue those
  // messages until the provider mounts rather than opening native alerts.
  this.notifications=services.notifications||{
   error:text=>this.startupNotifications.push({kind:'error',text}),
   info:text=>this.startupNotifications.push({kind:'info',text}),
   success:text=>this.startupNotifications.push({kind:'success',text})};
  this.body.className='pb-runtime-body';this.body.dataset.pbRuntimeHost='';this.body.dir=isEnglish()?'ltr':'rtl';this.body.lang=isEnglish()?'en':'fa';this.body.tabIndex=-1;
  this.source.className='pb-source pb-engine-source pb-imperative';this.head.className='pb-source';
  this.reactHost.dataset.pbReactRoot='';this.portals.dataset.pbReactRoot='';this.portals.className='pb-portals';this.portals.dir=this.body.dir;this.portals.lang=this.body.lang;
  this.printHost.className='pb-print-host';this.body.append(this.head,this.source,this.reactHost,this.portals,this.printHost);shadow.append(this.body);
  const template=document.createElement('template');template.innerHTML=markup; // Release-owned static skeleton only.
  this.source.append(template.content.cloneNode(true));
  const provider=document.createElement('meta');provider.name='nsp-persistence-mode';provider.content=services.databaseProvider;this.head.append(provider);
  const account=services.session?.localAccount?services.session.user:null;
  if(account){const link=document.createElement('a');link.dataset.nspLocalAccount=account;link.href=new URL('./account',this.prefix).href;link.textContent=account;this.source.querySelector('header')?.append(link);}
  const styles=document.createElement('style');
  // Old geometry rules are confined to imperative surfaces and stop at every
  // real Ant control. They never reach the host or ordinary React screens.
  styles.textContent='@scope (.pb-imperative, .v223-page-context, .v222-context, .v222-lightbox) to (.pb-ant-island) {\n'+this.rebaseCss(legacyCss).replace(/:root/g,':scope').replace(/(?<![\w.#-])body(?=[\s.>:{,#])/g,':scope')+'\n}';
  shadow.append(styles);this.cleanups.push(()=>styles.remove());

  // Legacy pointer selection can replace the editor node while handling the
  // gesture. Keep the embedding application's previous input out of the
  // shortcut path, then reattach focus to the same canvas after that render.
  let canvasFocusGesture=0;
  const isInteractive='input,textarea,select,button,a,[contenteditable],[data-v18-inline-editor]';
  this.listen(shadow,'pointerdown',event=>{
   const gesture=++canvasFocusGesture;
   if(!(event instanceof PointerEvent)||event.button!==0||!event.isPrimary)return;
   const target=event.composedPath()[0];
   if(!(target instanceof Element)||target.closest(isInteractive))return;
   const surface=target.closest('[data-v13-canvas-host] [data-v13-surface]');
   const original=surface?.closest('.v13-canvas-scroll');
   if(!(original instanceof HTMLElement)||!original.isConnected)return;
   const route=this.engine.route;
   function focus(canvas:HTMLElement){
    if(!canvas.hasAttribute('tabindex'))canvas.tabIndex=-1;
    if(!canvas.hasAttribute('aria-label'))canvas.setAttribute('aria-label',t('بوم طراحی صفحه'));
    if(!canvas.hasAttribute('role'))canvas.setAttribute('role','region');
    canvas.focus({preventScroll:true});
   }
   focus(original);
   const restore=()=>{
    if(gesture!==canvasFocusGesture||this.disposed||route!==this.engine.route||this.interaction)return;
    if(document.activeElement!==document.body&&document.activeElement!==shadow.host)return;
    const focused=shadow.activeElement;
    if(focused?.closest(isInteractive)||focused?.closest('[role=dialog]'))return;
    const current=original.isConnected&&original.getClientRects().length?original:
      [...shadow.querySelectorAll<HTMLElement>('.pb-content [data-v13-editor] .v13-canvas-scroll')].find(el=>el.getClientRects().length>0);
    if(!current)return;
    // The second pointer-down of a text double-click can queue a canvas
    // restore while the inline textarea is still being mounted/reparented.
    // Prefer the live editor of this same canvas; never steal real field focus.
    const inline=current.querySelector<HTMLTextAreaElement>('[data-v18-inline-editor]');
    if(inline?.isConnected&&inline.getClientRects().length&&!inline.disabled&&!inline.closest('[hidden],[inert]')){
     inline.focus({preventScroll:true});return;
    }
    if(current!==focused)focus(current);
   };
   queueMicrotask(restore);
   requestAnimationFrame(restore);
  },{capture:true});

 }
 private restoreEditorKeyboardFocus(preferred?:string,stillCurrent?:()=>boolean){
  const route=this.engine.route,workspace=this.engine.workspace,serial=this.interactionSerial;
  const restore=()=>{
   if(this.disposed||this.interaction||serial!==this.interactionSerial||route!==this.engine.route||workspace!==this.engine.workspace)return;
   if(stillCurrent&&!stillCurrent())return;
   if(document.activeElement!==document.body&&document.activeElement!==this.shadow.host||this.shadow.activeElement)return;
   if(this.auxiliary.some(el=>el instanceof HTMLDialogElement?el.open:el.matches('.v13-dialog-backdrop,[role=dialog]')))return;
   const canvases=[...this.shadow.querySelectorAll<HTMLElement>('.pb-content [data-v13-editor] .v13-canvas-scroll')].filter(el=>el.getClientRects().length&&!el.closest('[inert],[hidden]'));
   if(canvases.length!==1)return;
   const canvas=canvases[0];
   if(preferred){
    const handles=[...canvas.querySelectorAll<HTMLElement>(preferred)].filter(el=>el.getClientRects().length&&!el.closest('[inert],[hidden]'));
    if(handles.length===1){handles[0].focus({preventScroll:true});return;}
   }
   if(!canvas.hasAttribute('tabindex'))canvas.tabIndex=-1;
   if(!canvas.hasAttribute('aria-label'))canvas.setAttribute('aria-label',t('بوم طراحی صفحه'));
   if(!canvas.hasAttribute('role'))canvas.setAttribute('role','region');
   canvas.focus({preventScroll:true});
  };
  queueMicrotask(restore);
  requestAnimationFrame(()=>{restore();if(preferred)requestAnimationFrame(restore);});
 }
 setNotifications(value:typeof this.notifications,renderLocalizedSuccess?:(source:string)=>void,renderLocalizedError?:(source:string)=>void){
  this.notifications=value;this.renderLocalizedSuccess=renderLocalizedSuccess;this.renderLocalizedError=renderLocalizedError;
  // Called after the React notification provider commits; never emit messages
  // during render. A disposed runtime must not publish old startup messages.
  if(this.disposed){this.startupNotifications=[];return;}
  const queued=this.startupNotifications.splice(0);
  for(const entry of queued){
   if(entry.kind==='success'){if(value.success)value.success(entry.text);else value.info(entry.text);}
   else value[entry.kind](entry.text);
  }
 }
 private rebaseCss(css:string){return css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/g,(_match,quote:string,url:string)=>/^#|^(?:data|blob|https?):/i.test(url)?'url('+quote+url+quote+')':'url("'+new URL(url,this.prefix).href+'")');}
 private print(){
  const snapshot=this.shadow.getElementById('v37-print-snapshot');
  if(!(snapshot instanceof HTMLElement))throw Error('Snapshot بررسی‌شدهٔ چاپ موجود نیست.');
  // Physical page placement must be independent of the surrounding UI,
  // including host-owned print documents. Apply direction only in print
  // media with a checked snapshot present; authored descendants retain
  // their own direction. Both print paths receive the same stylesheet.
  const physicalPrintDirection='@media print{html:has(#v37-print-snapshot),body:has(#v37-print-snapshot),#v37-print-snapshot{direction:ltr!important}}';
  const css=this.rebaseCss([legacyCss,...[...this.rawStyles].filter(([node])=>node.isConnected).map(([,text])=>text),physicalPrintDirection].join('\n'));
  if(this.services.print){
   let settled=false;
   this.services.print(snapshot.cloneNode(true) as HTMLElement,css,()=>{
    if(settled||this.disposed)return;settled=true;
    for(const events of this.eventWrappers.get(window)?.values()||[])for(const [key,listener] of [...events])if(key.startsWith('afterprint:'))listener(new Event('afterprint'));
   });return;
  }
  if(!this.services.standalone)throw Error('میزبان باید سرویس چاپ جداشدهٔ پورتفولیو را ارائه کند.');
  // Only the standalone page owns the document. Print an exact native clone
  // outside Shadow DOM so @page and physical dimensions retain their original
  // document semantics. Screen scaling and Ant styles never enter this copy.
  const host=snapshot.cloneNode(true) as HTMLElement,sheet=document.createElement('style');
  // The print isolation styles allow only this exact direct-child snapshot.
  // An extra wrapper is hidden by the guarded body print rules.
  host.classList.add('pb-standalone-print');
  sheet.textContent='.pb-standalone-print{display:none}@media print{'+css+'\nbody>*{display:none!important}body>#v37-print-snapshot.pb-standalone-print{display:block!important} }';
  document.head.append(sheet);document.body.append(host);
  const previouslyActive=document.body.classList.contains('v37-print-active');document.body.classList.add('v37-print-active');
  let active=true;
  const cleanup=()=>{if(!active)return;active=false;host.remove();sheet.remove();if(!previouslyActive)document.body.classList.remove('v37-print-active');window.removeEventListener('afterprint',cleanup);observer.disconnect();};
  const observer=new MutationObserver(()=>{if(!snapshot.isConnected)cleanup();});observer.observe(this.body,{subtree:true,childList:true});
  window.addEventListener('afterprint',cleanup,{once:true});this.cleanups.push(cleanup);
  try{window.print();}catch(error){cleanup();throw error;}
 }
 notify(error:unknown){
  const source=error instanceof Error?error.message:String(error);
  if(this.renderLocalizedError){this.renderLocalizedError(source);return;}
  this.notifications.error(t(source));
 }
 requestInteraction(kind:'prompt'|'confirm',title:string,initial='',intent?:'normal',trackDefault=false,localizedMessage?:Readonly<{en:string;fa:string}>,templateParentId?:string|null,portfolioExportFocusKey?:string,presentation?:'delete-component-draft'|'delete-hotel-context'|'delete-layer'|'reset-image-library'|'delete-selected-images'|'delete-data-entry'|'delete-data-control'|'delete-page-number',dataControlFocusId?:string):Promise<any>{
  // A checked print can prompt once from its own frozen preview. No other
  // operation or pre-existing dialog gets the nested-confirmation exception.
  const printWarning=kind==='confirm'&&/^\d+ هشدار پیش‌بررسی چاپ شناسایی شد\. با این وضعیت چاپ ادامه پیدا کند؟$/.test(title)&&
    this.body.querySelector(':scope > #v37-print-snapshot')!==null;
  const replaceTemplate=kind==='confirm'&&title==='عناصر قالب فعلی صفحه جایگزین شوند؟ آبجکت‌های مستقل حفظ می‌شوند.';
  if(this.interaction||this.auxiliary.some(n=>n instanceof HTMLDialogElement?n.open:
    n.matches('.v13-dialog-backdrop,[role=dialog]')&&!(printWarning&&n.id==='v222-print-root')&&
    !(replaceTemplate&&n.matches('.v235-template-overlay[data-v235-template-overlay]')))){this.notify('ابتدا پنجرهٔ باز را تعیین تکلیف کنید.');return Promise.resolve(kind==='prompt'?null:false);}
  const owner=this.engine.workspace,revision=this.engine.storage.workspaceRevision,stamp=JSON.stringify(owner);
  const serial=++this.interactionSerial,route=this.engine.route;
  const active=this.shadow.activeElement;
  const activeButton=active instanceof HTMLButtonElement&&this.reactHost.contains(active)?active:null;
  const original=this.originalFor(activeButton);
  // Only the workspace reset confirmation opts into the prompt focus-return
  // path. Other confirmations and their popup focus policies are unchanged.
  const workspaceReset=kind==='confirm'&&original?.hasAttribute('data-pb-workspace-demo-reset');
  const componentDraftDelete=kind==='confirm'&&presentation==='delete-component-draft';
  const layerDelete=kind==='confirm'&&presentation==='delete-layer';
  const dataDelete=kind==='confirm'&&(presentation==='delete-data-entry'||presentation==='delete-data-control'||presentation==='delete-page-number');
  const trigger=kind==='prompt'||workspaceReset||componentDraftDelete||layerDelete||dataDelete?activeButton:null;
  this.engine.storage.uiBusy=true;
  return new Promise(resolve=>{this.interaction={kind,title:String(title),initial:String(initial),intent,presentation,localizedMessage,trackDefault,finish:value=>{
   this.interaction=null;this.engine.storage.uiBusy=false;
   const valid=this.engine.workspace===owner&&this.engine.storage.workspaceRevision===revision&&!this.engine.storage.persistencePending&&JSON.stringify(owner)===stamp;
   if(!valid){this.notify('داده یا مالکیت هنگام باز بودن پنجره تغییر کرد؛ عملیات اجرا نشد.');value=kind==='prompt'?null:false;}
   this.changed();resolve(value);
   // Template menu actions disappear when their prompt opens. On subgroup
   // cancellation, reacquire the visible group-menu trigger by domain ID.
   if(kind==='prompt'&&templateParentId&&valid&&value===null){
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(this.disposed||serial!==this.interactionSerial||this.interaction||route!==this.engine.route||this.engine.workspace!==owner)return;
     if(this.shadow.activeElement||document.activeElement!==document.body&&document.activeElement!==this.shadow.host)return;
     const row=[...this.shadow.querySelectorAll<HTMLElement>('.v206-library [data-v210-drop-kind="group"]')]
      .find(node=>node.dataset.v210DropId===templateParentId&&node.getClientRects().length);
     const originalTrigger=row?.querySelector<HTMLElement>('[data-pb-template-menu-trigger]');
     const target=originalTrigger&&(this.visibleFocusTarget(originalTrigger)||originalTrigger);
     if(target?.isConnected&&target.getClientRects().length&&!target.matches(':disabled,[aria-disabled=true]')&&!target.closest('[inert],[hidden]'))
      target.focus({preventScroll:true});
    }));
   }else if(kind==='confirm'&&portfolioExportFocusKey&&valid&&typeof value==='boolean'){
    // If the project card was rebuilt during a live language switch,
    // find its visible disclosure by stable project/portfolio identity.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(this.disposed||serial!==this.interactionSerial||this.interaction||route!==this.engine.route||this.engine.workspace!==owner)return;
     if(this.shadow.activeElement||document.activeElement!==document.body&&document.activeElement!==this.shadow.host)return;
     if(this.auxiliary.some(node=>node instanceof HTMLDialogElement?node.open:node.matches('[role=dialog],.v13-modal-overlay,.v13-dialog-backdrop')))return;
     const target=[...this.reactHost.querySelectorAll<HTMLElement>('[data-pb-portfolio-export-focus-key]')]
      .find(node=>node.dataset.pbPortfolioExportFocusKey===portfolioExportFocusKey&&node.getClientRects().length&&
       !node.matches(':disabled,[aria-disabled=true]')&&!node.closest('[inert],[hidden]'));
     target?.focus({preventScroll:true});
    }));
   }else if(kind==='confirm'&&presentation==='delete-hotel-context'&&dataControlFocusId&&valid&&value===false){
    // The originating tray menu is transient; return to its surviving control.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(this.disposed||serial!==this.interactionSerial||this.interaction||route!==this.engine.route||this.engine.workspace!==owner)return;
     if(this.shadow.activeElement||document.activeElement!==document.body&&document.activeElement!==this.shadow.host)return;
     const controls=[...this.shadow.querySelectorAll<HTMLElement>('[data-nsp-tray] [data-nsp-control]')];
     const control=controls.find(node=>node.dataset.nspControl===dataControlFocusId&&node.getClientRects().length);
     const target=control&&(this.visibleFocusTarget(control)||control);
     if(target?.isConnected&&target.getClientRects().length&&!target.matches(':disabled,[aria-disabled=true]')&&!target.closest('[inert],[hidden]'))
      target.focus({preventScroll:true});
    }));
   }else if(kind==='confirm'&&(presentation==='reset-image-library'||presentation==='delete-selected-images')&&valid&&value===false){
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
     if(this.disposed||serial!==this.interactionSerial||this.interaction||route!==this.engine.route||this.engine.workspace!==owner)return;
     if(this.shadow.activeElement||document.activeElement!==document.body&&document.activeElement!==this.shadow.host)return;
     const action=presentation==='reset-image-library'?'reset':'delete';
     const original=this.shadow.querySelector<HTMLElement>('[data-v222-explorer] [data-v222-action="'+action+'"]');
     const target=original&&(this.visibleFocusTarget(original)||original);
     if(target?.isConnected&&target.getClientRects().length&&!target.matches(':disabled,[aria-disabled=true]')&&!target.closest('[inert],[hidden]'))target.focus({preventScroll:true});
    }));
   }else if(trigger&&(value===null||(workspaceReset||componentDraftDelete||layerDelete||dataDelete&&valid)&&value===false))requestAnimationFrame(()=>{
    if(this.disposed||serial!==this.interactionSerial||this.interaction||route!==this.engine.route)return;
    // Modal focus is retargeted to the outer shadow host. Restore only after
    // teardown and only if no intervening user or host action owns focus.
    if(this.shadow.activeElement||document.activeElement!==document.body&&document.activeElement!==this.shadow.host)return;
    const target=original?this.visibleFocusTarget(original)||trigger:trigger;
    if(this.reactHost.contains(target)&&target.getClientRects().length&&!target.matches(':disabled,[aria-disabled=true]')&&!target.closest('[inert],[hidden]'))
      target.focus({preventScroll:true});
   });
  }};this.changed();});
 }
 layout(){for(const events of this.eventWrappers.get(window)?.values()||[])for(const [key,listener] of events)if(key.startsWith('resize:'))listener(new Event('resize'));}
 get query():QueryService{return this.engine.storage.nsp.queryUi;}
 async navigate(destination:string){
  // Page Number owns an authored draft until the user saves or cancels.
  // Both the shell menu and the embedded host go through this entry point.
  if(this.auxiliary.some(node=>node instanceof HTMLDialogElement&&node.open&&node.getAttribute('aria-label')==='Portfolio Page Number')){
   this.notify('ابتدا تنظیم شمارهٔ صفحه را ذخیره یا لغو کنید.');return false;
  }
  try{return await this.engine.navigate(destination)!==false;}catch(error){this.notify(error);return false;}
 }
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
 snapshot=()=>this.epoch;
 changed=()=>{
  if(this.disposed||this.scheduled)return;this.scheduled=true;
  queueMicrotask(()=>{this.scheduled=false;if(this.disposed)return;this.bindActions();this.epoch++;for(const listener of this.listeners)listener();});
 };
 private listen(target:EventTarget,type:string,listener:EventListenerOrEventListenerObject,options?:boolean|AddEventListenerOptions){
  const key=type+':'+(typeof options==='boolean'?options:!!options?.capture);
  let byListener=this.eventWrappers.get(target);if(!byListener){byListener=new Map();this.eventWrappers.set(target,byListener);}
  let byType=byListener.get(listener);if(!byType){byType=new Map();byListener.set(listener,byType);}
  const wrapper:EventListener=event=>{
   if(this.disposed)return;
   if(type==='contextmenu'&&event instanceof MouseEvent)this.lastPointer={x:event.clientX,y:event.clientY};
   if(this.interaction&&/^key/.test(type))return;
   if(target===this.shadow&&(event.target as Element)?.closest?.('[data-pb-visible-control]'))return;
   if(typeof listener==='function')listener.call(target,event);else listener.handleEvent(event);
  };
  const existing=byType.get(key);if(existing)target.removeEventListener(type,existing,options);
  byType.set(key,wrapper);target.addEventListener(type,wrapper,options);this.cleanups.push(()=>target.removeEventListener(type,wrapper,options));
 }
 private unlisten(target:EventTarget,type:string,listener:EventListenerOrEventListenerObject,options?:boolean|EventListenerOptions){const key=type+':'+(typeof options==='boolean'?options:!!options?.capture),wrapper=this.eventWrappers.get(target)?.get(listener)?.get(key);if(wrapper){target.removeEventListener(type,wrapper,options);this.eventWrappers.get(target)?.get(listener)?.delete(key);}}
 apiFetch=async(input:RequestInfo|URL,init:RequestInit={})=>{
  if(this.disposed)throw Error('Portfolio module is unmounted.');
  const raw=input instanceof Request?input.url:String(input);
  const resource=raw.startsWith('/api/')?'.'+raw:raw;
  const url=new URL(resource,this.prefix);
  const method=String(init.method||(input instanceof Request?input.method:'GET')).toUpperCase();
  const external=url.origin!==this.prefix.origin;
  if(external&&(!['http:','https:'].includes(url.protocol)||url.username||url.password||!['GET','HEAD'].includes(method)))throw Error('Invalid public resource request.');
  if(!external&&!url.pathname.startsWith(this.prefix.pathname))throw Error('Portfolio request escaped its backend boundary.');
  if(!['GET','HEAD','OPTIONS'].includes(method)&&this.services.permissions?.canWrite?.()===false)throw Error('مجوز نوشتن در پورتفولیو وجود ندارد.');
  const controller=new AbortController(),signal=init.signal;
  const abort=()=>controller.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  this.requests.add(controller);
  const done=()=>{this.requests.delete(controller);signal?.removeEventListener('abort',abort);};
  try{
   const headers=new Headers(init.headers);if(external){headers.delete('Authorization');headers.delete('Cookie');headers.delete('X-NSP-Write');}
   // Firefox/WebKit serialize Origin as null on unsafe requests with no-referrer.
   // Same-origin writes retain the browser-generated exact Origin; disclose only
   // the origin (no path), never a referrer on external/read requests. The server
   // still rejects null, foreign origins and missing anti-CSRF markers.
   const writing=!['GET','HEAD','OPTIONS'].includes(method);
   const options:RequestInit={...init,headers,credentials:external?'omit':'same-origin',mode:external?'cors':'same-origin',redirect:external?'follow':'error',referrerPolicy:!external&&writing?'origin':'no-referrer',signal:controller.signal};
   const response=await (external?fetch:(this.services.api?.fetch||fetch))(url,options);
   if(!response.body){done();return response;}
   const reader=response.body.getReader();
   // Keep cancellation attached through body consumption, not just headers.
   const body=new ReadableStream<Uint8Array>({async pull(stream){try{const next=await reader.read();if(next.done){done();stream.close();}else stream.enqueue(next.value);}catch(error){done();stream.error(error);}},async cancel(reason){try{await reader.cancel(reason);}finally{done();}}});
   return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers});
  }catch(error){done();throw error;}
 };
 asset(value:string){if(this.services.assets)return this.services.assets.resolve(value);return value.startsWith('/api/')?new URL('.'+value,this.prefix).href:value;}
 start(){
  const runtime=this,own:Record<string,any>=Object.create(null);own.V13={ui:{reactQuery:true},hostServices:{workCatalogueImageHref:(value:string)=>/^\.\/Portfolio%20Instruction\/assets\/[a-z0-9-]+\.webp$/.test(value)?new URL(value,runtime.prefix).href:'',listenDockMediaChange:(media:MediaQueryList,listener:EventListener)=>runtime.listen(media,'change',listener),hasReauthentication:!!runtime.services.session?.reauthenticate,reauthenticate:async()=>{
   if(await runtime.services.session?.reauthenticate?.()!==true)return false;
   const response=await runtime.apiFetch('./api/v1/session');if(!response.ok)return false;
   const session=await response.json();return session.user===runtime.services.session?.user&&session.role==='manager';
  }}};
  const timers=new Set<ReturnType<typeof setTimeout>>(),intervals=new Set<ReturnType<typeof setInterval>>(),frames=new Set<number>();
  const observers:{disconnect:()=>void}[]=[];
  const schedule=(callback:TimerHandler,delay?:number,...args:any[])=>{if(typeof callback!=='function')throw Error('String timers are unsupported.');const id=setTimeout(()=>{timers.delete(id);if(!runtime.disposed)callback(...args);},delay);timers.add(id);return id;};
  const storage=(store:Storage)=>new Proxy(store,{get(target,key){if(key==='getItem')return(name:string)=>target.getItem(runtime.services.standalone?name:'portfolio:'+name);if(key==='setItem')return(name:string,value:string)=>target.setItem(runtime.services.standalone?name:'portfolio:'+name,value);if(key==='removeItem')return(name:string)=>target.removeItem(runtime.services.standalone?name:'portfolio:'+name);const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;}});
  const fontFaces=new Set<FontFace>();
  const fonts=new Proxy(document.fonts,{get(target,key){if(key==='addEventListener')return(type:string,listener:EventListener,options?:AddEventListenerOptions)=>runtime.listen(target,type,listener,options);if(key==='add')return(face:FontFace)=>{fontFaces.add(face);target.add(face);return target;};const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;}});
  const doc=new Proxy(document,{get(target,key){
   if(key==='body'||key==='documentElement')return runtime.body;
   if(key==='head')return runtime.head;
   if(key==='fonts')return fonts;
   if(key==='styleSheets')return runtime.shadow.styleSheets;
   if(key==='defaultView')return win;
   if(key==='readyState')return 'complete';
   if(key==='activeElement')return runtime.originalFor(runtime.shadow.activeElement as HTMLElement)||runtime.shadow.activeElement;
   // Full-screen state is scoped to this module's shadow tree. Document's
   // retargeted value is the host element, which is not the editor canvas.
   if(key==='fullscreenElement')return runtime.shadow.fullscreenElement;
   if(key==='querySelector')return(selector:string)=>runtime.shadow.querySelector(selector);
   if(key==='querySelectorAll')return(selector:string)=>runtime.shadow.querySelectorAll(selector);
   if(key==='getElementById')return(id:string)=>runtime.shadow.getElementById(id);
   if(key==='elementFromPoint')return(x:number,y:number)=>runtime.shadow.elementFromPoint(x,y);
   if(key==='elementsFromPoint')return(x:number,y:number)=>runtime.shadow.elementsFromPoint(x,y);
   if(key==='addEventListener')return(type:string,listener:EventListener,options?:AddEventListenerOptions)=>runtime.listen(runtime.shadow,type,listener,options);
   if(key==='removeEventListener')return(type:string,listener:EventListener,options?:EventListenerOptions)=>runtime.unlisten(runtime.shadow,type,listener,options);
   if(key==='createElement')return(name:string,options?:ElementCreationOptions)=>{
    const node=target.createElement(name,options);
    if(name.toLowerCase()==='dialog'){
     const dialog=node as HTMLDialogElement;
     dialog.showModal=()=>{dialog.setAttribute('open','');runtime.changed();};dialog.show=dialog.showModal;
     dialog.close=(value='')=>{dialog.returnValue=value;dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'));runtime.changed();};
    }return node;
   };
   const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;
  }});
  let routeState=runtime.services.routing?.read()??(history.state?.portfolio??null);
  const scopedHistory={get state(){return routeState;},pushState(value:unknown,_title:string,url?:string){routeState=value;runtime.services.routing?.write(value,false);if(runtime.services.standalone)history.pushState({...history.state,portfolio:value},'',url);},replaceState(value:unknown,_title:string,url?:string){routeState=value;runtime.services.routing?.write(value,true);if(runtime.services.standalone)history.replaceState({...history.state,portfolio:value},'',url);}};
  const scopedUrl=new Proxy(URL,{get(target,key){if(key==='createObjectURL')return(blob:Blob)=>{const u=URL.createObjectURL(blob);runtime.objectUrls.add(u);return u;};if(key==='revokeObjectURL')return(u:string)=>{runtime.objectUrls.delete(u);URL.revokeObjectURL(u);};return Reflect.get(target,key);}});
  const win:typeof window=new Proxy(window,{get(target,key){
   if(Object.hasOwn(own,key))return own[key as string];
   if(typeof key==='string'&&Object.hasOwn(runtime.bindings,key))return runtime.bindings[key];
   if(key==='window'||key==='globalThis'||key==='self')return win;
   if(key==='document')return doc;
   if(key==='fetch')return runtime.apiFetch;
   if(key==='URL')return scopedUrl;
   if(key==='history')return scopedHistory;
   if(key==='addEventListener')return(type:string,listener:EventListener,options?:AddEventListenerOptions)=>runtime.listen(['keydown','keyup','keypress','pointerdown','pointermove','pointerup','click','popstate'].includes(type)?runtime.shadow:target,type,listener,options);
   if(key==='removeEventListener')return(type:string,listener:EventListener,options?:EventListenerOptions)=>{runtime.unlisten(runtime.shadow,type,listener,options);runtime.unlisten(target,type,listener,options);};
   if(key==='print')return()=>runtime.print();
   if(key==='setTimeout')return schedule;
   const v=Reflect.get(target,key,target);return typeof v==='function'&&!/^[A-Z]/.test(String(key))?v.bind(target):v;
  },set(_target,key,value){if(typeof key==='string'&&Object.getOwnPropertyDescriptor(runtime.bindings,key)?.set)runtime.bindings[key]=value;else own[key as string]=value;return true;},has(target,key){return Object.hasOwn(own,key)||Object.hasOwn(runtime.bindings,key)||key in target;}});
  const notifySuccess=(text:string)=>{
   if(runtime.renderLocalizedSuccess){runtime.renderLocalizedSuccess(text);return;}
   const notifications=runtime.notifications;if(notifications.success)notifications.success(t(text));else notifications.info(t(text));
  };
  const globals={window:win,document:doc,V13:own.V13,Math,Number,String,JSON,Array,Object,Boolean,Date,parseInt,parseFloat,isFinite,location,history:scopedHistory,alert:(text:unknown)=>runtime.notify(String(text)),confirm:(text:string)=>window.confirm(t(text)),prompt:(text:string,initial?:string)=>window.prompt(t(text),initial)};
  const environment={...globals,fetch:runtime.apiFetch,localStorage:storage(localStorage),sessionStorage:storage(sessionStorage),
   setTimeout:schedule,clearTimeout:(id:ReturnType<typeof setTimeout>)=>{timers.delete(id);clearTimeout(id);},
   setInterval:(callback:()=>void,delay:number)=>{const id=setInterval(()=>{if(!runtime.disposed)callback();},delay);intervals.add(id);return id;},clearInterval:(id:ReturnType<typeof setInterval>)=>{intervals.delete(id);clearInterval(id);},
   requestAnimationFrame:(callback:FrameRequestCallback)=>{const id=requestAnimationFrame(time=>{frames.delete(id);if(!runtime.disposed)callback(time);});frames.add(id);return id;},cancelAnimationFrame:(id:number)=>{frames.delete(id);cancelAnimationFrame(id);},
   MutationObserver:class extends MutationObserver{constructor(callback:MutationCallback){super(callback);observers.push(this);}},
   ResizeObserver:class extends ResizeObserver{constructor(callback:ResizeObserverCallback){super(callback);observers.push(this);}},
   bind:(bindings:Record<string,any>)=>{runtime.bindings=bindings;runtime.bindActions(globals);},changed:runtime.changed,
   ui:{reactQuery:true,printHardError:(count:number,kind:string|undefined,detail:string)=>runtime.notifications.error(printHardErrorText(count,kind,detail)),restoreEditorKeyboardFocus:(preferred?:string,stillCurrent?:()=>boolean)=>runtime.restoreEditorKeyboardFocus(preferred,stillCurrent),info:(text:string)=>runtime.notifications.info(t(text)),recoveryText:(fa:string,en:string)=>isEnglish()?en:fa,alert:globals.alert,success:notifySuccess,confirm:globals.confirm,prompt:globals.prompt,promptAsync:(title:string,value?:string,options?:{localizedMessage?:Readonly<{en:string;fa:string}>})=>runtime.requestInteraction('prompt',title,value,undefined,false,options?.localizedMessage),promptDefaultName:(title:string,value:string,templateParentId?:string|null)=>runtime.requestInteraction('prompt',title,value,undefined,true,undefined,templateParentId),projectFormText,templateWorkflowText,confirmAsync:(title:string,options?:{intent?:'normal';presentation?:'delete-component-draft'|'delete-hotel-context'|'delete-layer'|'reset-image-library'|'delete-selected-images'|'delete-data-entry'|'delete-data-control'|'delete-page-number';localizedMessage?:Readonly<{en:string;fa:string}>;portfolioExportFocusKey?:string;dataControlFocusId?:string})=>runtime.requestInteraction('confirm',title,'',options?.intent,false,options?.localizedMessage,undefined,options?.portfolioExportFocusKey,options?.presentation,options?.dataControlFocusId)},window:win,document:doc,location,
   canNavigate:(_destination:string)=>{if(runtime.navigationBlocked||runtime.interaction){runtime.notify('ابتدا ویرایش یا پنجرهٔ باز را ذخیره یا با انصراف صریح ببندید.');return false;}return true;},
  };
  for(const key of ['setTimeout','clearTimeout','setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','MutationObserver','ResizeObserver','localStorage','sessionStorage'])own[key]=(environment as any)[key];
  const observer=new MutationObserver(records=>{
   if(records.every(r=>(r.target as Element).closest?.('[data-pb-react-root]')||r.target===runtime.reactHost||r.target===runtime.portals))return;
   for(const style of runtime.head.querySelectorAll('style')){
    const text=style.textContent||'';if(runtime.scopedStyles.get(style)===text)continue;
    runtime.rawStyles.set(style,text);
    const scoped='@scope (.pb-imperative, .v223-page-context, .v222-context, .v222-lightbox) to (.pb-ant-island) {'+runtime.rebaseCss(text).replace(/(?<![\w.#-])(?:html|body)(?=[\s.>:{,#])/g,':scope')+'}';
    runtime.scopedStyles.set(style,scoped);style.textContent=scoped;
   }
   runtime.bindActions(globals);runtime.changed();
  });
  // Register cleanup before legacy initialization, which can fail after
  // installing timers, observers or fonts.
  this.cleanups.push(()=>{observer.disconnect();timers.forEach(clearTimeout);intervals.forEach(clearInterval);frames.forEach(cancelAnimationFrame);observers.forEach(o=>o.disconnect());fontFaces.forEach(f=>document.fonts.delete(f));});
  this.cleanups.push(acquirePortfolioBundledFonts(document.fonts,this.prefix,typeof FontFace==='function'?FontFace:undefined));
  this.engine=boot(environment);
  observer.observe(this.body,{subtree:true,childList:true,attributes:true,characterData:true});
  const unroute=runtime.services.routing?.subscribe?.(()=>{routeState=runtime.services.routing?.read();runtime.shadow.dispatchEvent(new PopStateEvent('popstate',{state:routeState}));});if(unroute)this.cleanups.push(unroute);
  if(runtime.services.standalone)this.listen(window,'popstate',()=>{routeState=history.state?.portfolio??null;runtime.shadow.dispatchEvent(new PopStateEvent('popstate',{state:routeState}));});
  const stopHostShortcut=(event:Event)=>event.stopPropagation();
  for(const name of ['keydown','keyup','keypress']){runtime.shadow.addEventListener(name,stopHostShortcut);runtime.cleanups.push(()=>runtime.shadow.removeEventListener(name,stopHostShortcut));}
  this.bindActions(globals);this.engine.refresh();
 }
 private commandGlobals:Record<string,any>={};
 private bindActions(globals=this.commandGlobals){
  this.commandGlobals=globals;
  const authoredAttribute=/^on[a-z]+$/;
  for(const node of this.body.querySelectorAll<HTMLElement>('*')){
   const needsPrintClass=node.id==='v37-print-snapshot'&&!node.classList.contains('pb-imperative');
   const needsImageBase=node instanceof HTMLImageElement&&node.getAttribute('src')?.startsWith('/api/');
   if(!needsPrintClass&&!needsImageBase&&!node.getAttributeNames().some(name=>authoredAttribute.test(name)))continue;
   if(node.closest('.pb-ant-island')||node.closest('[data-pb-react-root]')&&!node.closest('.pb-imperative'))continue;
   if(node.id==='v37-print-snapshot'&&!node.classList.contains('pb-imperative'))node.classList.add('pb-imperative');
   for(const attribute of [...node.attributes]){
    if(!/^on[a-z]+$/.test(attribute.name))continue;
    const name=attribute.name,source=attribute.value;
    const seen=this.handlers.get(node)||new Map<string,string>();if(seen.get(name)===source)continue;
    node.removeAttribute(name);seen.set(name,source);this.handlers.set(node,seen);
    const handler=authoredHandler(source,this.bindings,globals);
    (node as any)[name]=function(event:Event){try{const result=handler.call(this,event);if(result instanceof Promise)void result.catch((e:unknown)=>runtimeError(node,e));return result;}catch(e){runtimeError(node,e);return false;}};
   }
   if(node instanceof HTMLImageElement&&node.getAttribute('src')?.startsWith('/api/'))node.src=this.asset(node.getAttribute('src')!);
  }
  const runtimeError=(_node:HTMLElement,error:unknown)=>this.notify(error);
 }
 bindFocus(original:HTMLElement,visible:HTMLElement|null){if(!(visible instanceof HTMLElement))return;visible.dataset.pbVisibleControl='';this.focusTargets.set(original,new WeakRef(visible));(visible as any).__portfolioOriginal=original;if(!this.originals.has(original)){const native=original.focus.bind(original);this.originals.set(original,native);original.focus=options=>{const target=this.visibleFocusTarget(original);target?target.focus(options):native(options);};}}
 originalFor(visible:HTMLElement|null):HTMLElement|null{for(let node=visible;node;node=node.parentElement)if((node as any).__portfolioOriginal)return (node as any).__portfolioOriginal;return null;}
 fire(original:HTMLElement,type:string,value?:unknown,native?:Event,editorialDropMidpoint?:number|null){
  if(type==='click')this.lastActionRect=this.visibleFocusTarget(original)?.getBoundingClientRect()||null;
  if(type==='contextmenu'&&native instanceof MouseEvent)this.lastPointer={x:native.clientX,y:native.clientY};
  if(value!==undefined){if(original instanceof HTMLInputElement&&(original.type==='checkbox'||original.type==='radio'))original.checked=!!value;else if(original instanceof HTMLSelectElement&&original.multiple){for(const option of original.options)option.selected=(value as string[]).includes(option.value);}else (original as HTMLInputElement).value=String(value??'');}
  let accepted=true;
  if(native instanceof DragEvent){const drag=new DragEvent(type,{dataTransfer:native.dataTransfer,clientX:native.clientX,clientY:native.clientY,ctrlKey:native.ctrlKey,shiftKey:native.shiftKey,altKey:native.altKey,metaKey:native.metaKey,bubbles:true,cancelable:true,composed:true});
   if(type==='drop'&&editorialDropMidpoint!==undefined)Object.defineProperty(drag,'pbEditorialDropMidpoint',{value:editorialDropMidpoint});
   accepted=original.dispatchEvent(drag);
  }
  else if(native instanceof KeyboardEvent)accepted=original.dispatchEvent(new KeyboardEvent(type,{key:native.key,code:native.code,ctrlKey:native.ctrlKey,shiftKey:native.shiftKey,altKey:native.altKey,metaKey:native.metaKey,repeat:native.repeat,bubbles:true,cancelable:true,composed:true}));
  else if(native instanceof MouseEvent)accepted=original.dispatchEvent(new MouseEvent(type,{clientX:native.clientX,clientY:native.clientY,button:native.button,buttons:native.buttons,ctrlKey:native.ctrlKey,shiftKey:native.shiftKey,altKey:native.altKey,metaKey:native.metaKey,bubbles:true,cancelable:true,composed:true}));
  else if(type==='click')original.click();else accepted=original.dispatchEvent(new Event(type,{bubbles:true,cancelable:true,composed:true}));
  this.changed();
  return accepted;
 }
 get screen(){return this.shadow.getElementById('app') as HTMLElement;}
 get auxiliary(){return [...this.body.children].filter((el):el is HTMLElement=>el instanceof HTMLElement&&[this.head,this.source,this.reactHost,this.portals,this.printHost].every(host=>host!==el)) as HTMLElement[];}
 dispose(){if(this.disposed)return;this.disposed=true;this.startupNotifications=[];const clean=(fn:()=>void)=>{try{fn();}catch{console.error('Portfolio module cleanup step failed.');}};clean(()=>this.engine?.dispose());for(const request of this.requests)clean(()=>request.abort());this.requests.clear();this.cleanups.reverse().forEach(clean);this.cleanups=[];this.objectUrls.forEach(u=>clean(()=>URL.revokeObjectURL(u)));this.objectUrls.clear();this.listeners.clear();this.eventWrappers.clear();this.rawStyles.clear();if(this.shadow.fullscreenElement===this.body)void document.exitFullscreen().catch(()=>{});this.body.remove();}
}
