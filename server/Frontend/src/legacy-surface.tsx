import {t,isEnglish,officeText,LanguageSettings,portfolioPageCount,systemChromeText,systemDataControlDisplay,bundledCatalogEnglish,diagnosticGeometryOrTextEn} from './language';
import React,{useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {Alert,AutoComplete,Button,Checkbox,Collapse,Form,Input,InputNumber,Menu,Modal,Radio,Select,Slider,Table,Tag,Typography} from 'antd';
import {CloseCircleFilled,ExclamationCircleFilled,EyeInvisibleOutlined,EyeOutlined,InfoCircleFilled,RightOutlined} from '@ant-design/icons';
import type {PortfolioRuntime} from './runtime';
import {storagePresentation} from './storage-presentation';

const ids=new WeakMap<Node,string>();let serial=0;
const nativeMarkers=new WeakMap<Node,HTMLElement>();
// A moved native surface and its inert source marker are the same React item.
export const nodeKey=(node:Node)=>{
 const identity=nativeMarkers.get(node)??node;
 let id=ids.get(identity);if(!id){id='node-'+ ++serial;ids.set(identity,id);}return id;
};
const chooserLabel=(node:HTMLElement)=>isEnglish()&&node.closest('[data-v235-template-overlay][data-v235-template-page]')?node.dataset.pbChooserEn:undefined;
const commandLabel=(node:HTMLElement)=>node.textContent?.trim()||node.getAttribute('aria-label')||node.title||'عملیات';
const isHidden=(node:HTMLElement)=>node.hidden||node.style.display==='none'&&!node.hasAttribute('data-pb-original');

// Work's authored catalog selectors carry layout and bidi meaning. Retain
// only these application-owned class tokens inside the Work root.
const diagnosticsLabels:Readonly<Record<string,string>>={error:'Error',warning:'Warning',info:'Info',geometry:'Geometry',text:'Text and font',images:'Image',components:'Component',structure:'Page structure'};
const workClasses=(node:HTMLElement)=>node.closest('.work-research')?
 [...node.classList].filter(c=>c==='work-research'||/^work-(?:feature-)?[a-z]+(?:-[a-z]+)*$/.test(c)||c==='active'&&node.matches('.work-feature-node')).join(' '):'';
const catalogClasses=(node:HTMLElement)=>node.closest('.nsp-es-panel')?
 [...node.classList].filter(c=>/^nsp-es-(panel|list|row|row-head|handle|number|name|controls|footer)$/.test(c)).map(c=>'pb-catalog-'+c.slice(7)).join(' '):'';
const retainedPresentation=(base:string,node:HTMLElement)=>[
 base,workClasses(node),catalogClasses(node),
 node.classList.contains('v355-office-fields')?'pb-office-fields':'',
 node.matches('[data-v355-office-settings]')?'pb-office-settings':'',
 node.classList.contains('panel')?'pb-settings-panel':'',
 node.closest('.v93-style-library')?[...node.classList].filter(c=>['v93-style-library','v93-style-grid','v93-style-card'].includes(c)).join(' '):''
].filter(Boolean).join(' ');

// Ant adds its own click handler to the rendered visibility control. Let it
// toggle first, then prevent the surrounding input from pulling focus back.
function LegacyPasswordVisibility({visible,onClick,...button}:React.ComponentPropsWithoutRef<'button'>&{visible:boolean}){
 return <button {...button} type="button" data-pb-password-visibility="true" onClick={event=>{onClick?.(event);event.stopPropagation();}}>{visible?<EyeOutlined aria-hidden="true"/>:<EyeInvisibleOutlined aria-hidden="true"/>}</button>;
}

export function LegacyControl({node,runtime}:{node:HTMLElement;runtime:PortfolioRuntime}){
 const epoch=useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const field=node as HTMLInputElement;
 const originalText=()=>node instanceof HTMLInputElement||node instanceof HTMLTextAreaElement?node.value:'';
 const visibleText=useRef<HTMLInputElement|HTMLTextAreaElement|null>(null);
 const mirroredText=useRef(originalText());
 const [credentialMirror,setCredentialMirror]=useState({value:originalText(),reset:0});
 const officeReloadField=node instanceof HTMLInputElement&&node.hasAttribute('data-pb-office-reload-value');
 const [officeText,setOfficeText]=useState(originalText);
 useLayoutEffect(()=>{
  if(!officeReloadField||!(node instanceof HTMLInputElement))return;
  const sync=()=>setOfficeText(node.value);
  sync();
  node.addEventListener('pb-office-value-reloaded',sync);
  return()=>node.removeEventListener('pb-office-value-reloaded',sync);
 },[node,officeReloadField]);
 // Let the browser own the live editor value, caret and undo stack. Mirror
 // explicit changes made by the legacy engine without replaying local input.
 useLayoutEffect(()=>{
  const value=originalText();
  if(value===mirroredText.current)return;
  mirroredText.current=value;
  if(node instanceof HTMLInputElement&&node.type==='password')setCredentialMirror(previous=>({...previous,value}));
  const control=visibleText.current;if(control&&control.value!==value)control.value=value;
 },[node,epoch]);
 // When a credential's identity changes, clear the actual mirrored input
 // synchronously as well as the engine's source value, before the next click.
 useLayoutEffect(()=>{
  if(!(node instanceof HTMLInputElement)||node.type!=='password')return;
  const clear=()=>{mirroredText.current='';if(visibleText.current)visibleText.current.value='';setCredentialMirror(previous=>({value:'',reset:previous.reset+1}));};
  node.addEventListener('pb-clear-credential',clear);
  return()=>node.removeEventListener('pb-clear-credential',clear);
 },[node]);
 const ref=(visible:any)=>{
  const control=visible?.input||visible?.resizableTextArea?.textArea||visible?.nativeElement||visible;
  visibleText.current=control instanceof HTMLInputElement||control instanceof HTMLTextAreaElement?control:null;
  runtime.bindFocus(node,control);
 };
 const disabled=(field.disabled||runtime.services.permissions?.canWrite?.()===false&&node.matches('button.danger,button.primary'));
 const title=t(node.hasAttribute('data-work-download-scope')?'منابع':node.getAttribute('aria-label')||node.title||node.closest('label')?.textContent?.trim()||'')||undefined;
 const visibleId='pb-'+runtime.id+'-'+nodeKey(node);
 const input=(v:unknown)=>runtime.fire(node,'input',v);
 const textInput=(value:string)=>{input(value);mirroredText.current=originalText();};
 const commit=(v:unknown)=>{runtime.fire(node,'input',v);runtime.fire(node,'change');};
 const keyboard=(event:React.KeyboardEvent)=>{
  // Escape must reach the containing Ant modal; the runtime still keeps it inside the shadow root.
  if(event.key!=='Escape')event.stopPropagation();
  if(!runtime.fire(node,event.type,undefined,event.nativeEvent))event.preventDefault();
 };
 if(node instanceof HTMLButtonElement){
  // Preserve the visible image in the library preview button instead of
  // presenting its textless legacy mirror as the generic "عملیات" command.
  const thumbnail=node.matches('[data-v222-view-image]')?node.querySelector(':scope > img[src]'):null;
  const previewImage=thumbnail instanceof HTMLImageElement?thumbnail:null;
  const portfolioName=node.matches('.v223-pf-open')?node.querySelector<HTMLElement>('.v272-pf-name'):null;
  const portfolioCount=portfolioName?node.querySelector<HTMLElement>('[data-pb-portfolio-page-count]'):null;
  const portfolioLabel=portfolioName?[(isEnglish()?portfolioName.dataset.pbDefaultNameEn:undefined)??portfolioName.textContent,portfolioPageCount(portfolioCount?.dataset.pbPortfolioPageCount)].filter(Boolean).join(' '):null;
  const label=portfolioLabel||(previewImage?.alt?t('پیش‌نمایش تصویر ')+previewImage.alt:title);
  const settingsQuery=node.hasAttribute('data-pb-settings-queries')?(isEnglish()?'Open Queries':commandLabel(node)):null;
  const catalogAction=node.closest('.nsp-es-panel')?node.dataset.nspEsAction:undefined;
  const moveCatalogFocus=(visible:HTMLButtonElement)=>{
   const row=visible.closest<HTMLElement>('[data-pb-editorial-row]');
   if(!row||runtime.shadow.activeElement!==visible)return;
   requestAnimationFrame(()=>{
    // Moving a keyed node can still clear native focus. Do not steal focus
    // from another control, modal, or a route the user has left.
    const active=runtime.shadow.activeElement;
    const owner=runtime.shadow.host.ownerDocument;
    if(active||!row.isConnected||runtime.engine.route!=='editorial-sections'||
       (owner.activeElement!==owner.body&&owner.activeElement!==runtime.shadow.host))return;
    if(visible.isConnected&&!visible.disabled){visible.focus({preventScroll:true});return;}
    row.querySelector<HTMLButtonElement>('.pb-catalog-controls button:not(:disabled)')?.focus({preventScroll:true});
   });
  };
  const catalogCommand=catalogAction==='import'||catalogAction==='export'?t(commandLabel(node)):
   catalogAction==='expand'?(node.getAttribute('aria-expanded')==='true'?(isEnglish()?'Close details':'بستن جزئیات'):(isEnglish()?'Details':'جزئیات')):null;
  const catalogLabel=catalogAction==='up'?(isEnglish()?'Move up':'انتقال به بالا'):catalogAction==='down'?(isEnglish()?'Move down':'انتقال به پایین'):catalogCommand;
  const trayControl=node.hasAttribute('data-nsp-control');
  const trayAction=node.closest('[data-nsp-tray-menu]')&&node.getAttribute('role')==='menuitem';
  const diagnosticJump=isEnglish()&&node.closest('[data-ge09-center]')&&commandLabel(node)==='رفتن به عنصر'?'Go to object':null;
  const contextCommand=trayControl||node.matches('.v206-tree-title,.v206-tree-leaf,.v206-tree-all');
  return <Button ref={ref} className={workClasses(node)||undefined} title={chooserLabel(node)??diagnosticJump??settingsQuery??catalogLabel??label} aria-label={chooserLabel(node)??diagnosticJump??settingsQuery??catalogLabel??label} aria-expanded={catalogAction==='expand'?node.getAttribute('aria-expanded')==='true':undefined} disabled={disabled} danger={node.classList.contains('danger')} type={node.classList.contains('primary')?'primary':'default'}
   style={previewImage?{height:'auto',minHeight:32,padding:4}:undefined}
   id={visibleId} role={trayAction?'menuitem':undefined} aria-haspopup={trayControl?'menu':undefined}
   onKeyDown={event=>{
    if(trayControl&&(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')){
     event.preventDefault();event.stopPropagation();const rect=event.currentTarget.getBoundingClientRect();
     runtime.fire(node,'contextmenu',undefined,new MouseEvent('contextmenu',{clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}));return;
    }
    keyboard(event);
   }} onKeyUp={keyboard} onClick={event=>{event.stopPropagation();if(catalogAction==='up'||catalogAction==='down')moveCatalogFocus(event.currentTarget as HTMLButtonElement);runtime.fire(node,'click',undefined,event.nativeEvent);}}
   onContextMenu={contextCommand?event=>{
    event.stopPropagation();if(!runtime.fire(node,'contextmenu',undefined,event.nativeEvent))event.preventDefault();
   }:undefined}>{previewImage?<img src={runtime.asset(previewImage.getAttribute('src')||'')} alt={previewImage.alt||''} loading="lazy" style={{display:'block',maxWidth:96,maxHeight:72,objectFit:'contain'}}/>:chooserLabel(node)??diagnosticJump??portfolioLabel??settingsQuery??catalogCommand??(node.closest('[data-v355-office-settings],.toolbar,.v13-page-editbar:has(input[data-catalog-title]),.v223-project-buttons,.v223-projects-bar,.v258-pf-actions > button,.v223-pf-menu > button,.v222-print-actions,dialog.work-download-modal,.actions,.buttons,[role=menu],.panel button.primary,.panel button.danger')?t(commandLabel(node)):commandLabel(node))}</Button>;
 }
 if(node instanceof HTMLSelectElement){
  return <Select ref={ref} id={visibleId} aria-label={title} disabled={node.disabled} showSearch optionFilterProp="label" mode={node.multiple?'multiple':undefined}
   value={node.multiple?[...node.selectedOptions].map(x=>x.value):node.value} style={{minWidth:100,width:'100%'}}
   options={[...node.options].map(o=>({value:o.value,label:node.dataset.nspEntryField==='assetId'&&o.value===''?t('— بدون تصویر —'):node.hasAttribute('data-nsp-image-control')&&o.hasAttribute('data-pb-system-image-logo')?systemDataControlDisplay(o.text):isEnglish()&&node.hasAttribute('data-ge04-component-version')&&/^\d+$/.test(o.value)&&(o.dataset.pbRevisionState==='current'||o.dataset.pbRevisionState==='archived')?
    'v'+o.value+(o.dataset.pbRevisionState==='archived'?' · Archived':' · Current'):isEnglish()&&node.hasAttribute('data-ge09-filter')&&Object.hasOwn(diagnosticsLabels,o.value)?diagnosticsLabels[o.value]:node.hasAttribute('data-ge09-scan-page')?(!o.value?t(o.text):isEnglish()?(o.dataset.ge09PageOptionEn??o.text):o.text):node.matches('[onchange*="v82SetPrintOption"],[onchange*="V13.media.adjust"],[onchange*="V13.media.fit"],[data-ge09-filter],[data-ge08-field="preset"],[data-nsp-page-number-visibility],[data-work-download-scope]')?t(o.text):o.text,disabled:o.disabled||o.hidden}))} onChange={commit}/>;
 }
 if(node instanceof HTMLTextAreaElement)return <Input.TextArea ref={ref} defaultValue={originalText()} disabled={node.disabled} readOnly={node.readOnly} rows={node.rows||3} maxLength={node.maxLength>0?node.maxLength:undefined} placeholder={t(node.placeholder)} aria-label={title} onChange={e=>textInput(e.target.value)} onBlur={()=>runtime.fire(node,'change')} onKeyDown={keyboard} onKeyUp={keyboard}/>;
 if(!(node instanceof HTMLInputElement))return null;
 // A real, original file input must receive the trusted click; replacing it
 // with an Ant text input would lose FileList, accept and multiple semantics.
 if(node.type==='file')return <Button ref={ref} id={visibleId} disabled={disabled||runtime.services.permissions?.canWrite?.()===false} onClick={event=>{event.stopPropagation();node.click();}}>{title||t('انتخاب فایل')}</Button>;
 const common={id:visibleId,disabled:node.disabled,readOnly:node.readOnly,placeholder:t(node.placeholder),'aria-label':title,onKeyDown:keyboard,onKeyUp:keyboard,onClick:(event:React.MouseEvent)=>{event.stopPropagation();runtime.fire(node,'click',undefined,event.nativeEvent);}};
 // The canvas inspector consumes the map checkbox's authoritative DOM change.
 // React's delegated checkbox change may be retargeted away in the embedded editor.
 if(node.type==='checkbox'&&node.dataset.v13Property?.startsWith('map.'))
  return <Checkbox ref={ref} checked={node.checked} disabled={node.disabled} aria-label={title} onClick={event=>{event.stopPropagation();runtime.fire(node,'change',!node.checked);}}/>;
 if(node.type==='checkbox')return <Checkbox ref={ref} checked={node.checked} disabled={node.disabled} aria-label={title} onChange={()=>runtime.fire(node,'click')}/>;
 // The visual and hidden original radio groups must not share an HTML name:
 // checking the mirror otherwise unchecks the authoritative original (and vice versa).
 if(node.type==='radio')return <Radio ref={ref} name={node.name?'pb-visible-'+runtime.id+'-'+node.name:undefined} value={node.value} checked={node.checked} disabled={node.disabled} aria-label={title} onChange={()=>runtime.fire(node,'click')}/>;
 if(node.type==='range')return <Slider min={Number(node.min)||0} max={Number(node.max)||100} step={node.step==='any'?0.1:Number(node.step)||1} value={Number(node.value)} disabled={node.disabled} onChange={input} onChangeComplete={()=>runtime.fire(node,'change')}/>;
 if(node.type==='number')return <InputNumber ref={ref} {...common} value={node.value===''?null:Number(node.value)} min={node.min?Number(node.min):undefined} max={node.max?Number(node.max):undefined} step={node.step==='any'?0.1:Number(node.step)||1} style={{width:'100%'}} onChange={input} onBlur={()=>runtime.fire(node,'change')}/>;
 if(node.type==='password')return <Input.Password iconRender={visible=><LegacyPasswordVisibility visible={visible} disabled={node.disabled} aria-label={visible?(isEnglish()?'Hide password':'پنهان کردن رمز عبور'):(isEnglish()?'Show password':'نمایش رمز عبور')}/>} key={credentialMirror.reset} ref={ref} {...common} autoComplete={node.autocomplete} value={credentialMirror.value} maxLength={node.maxLength>0?node.maxLength:undefined} onChange={e=>{textInput(e.target.value);setCredentialMirror(previous=>({...previous,value:originalText()}));}} onBlur={()=>runtime.fire(node,'change')}/>;
 // Only the two Office settings inputs are reset by the explicit Reload button.
 if(officeReloadField)return <Input ref={ref} {...common} value={officeText} maxLength={node.maxLength>0?node.maxLength:undefined} autoComplete={node.autocomplete}
  onChange={e=>{textInput(e.target.value);setOfficeText(node.value);}} onBlur={()=>runtime.fire(node,'change')}/>;
 const list=node.getAttribute('list'),datalist=list?runtime.shadow.getElementById(list):null;
 if(datalist)return <AutoComplete value={node.value} options={[...datalist.querySelectorAll('option')].map(o=>({value:o.value,label:o.label||o.value}))} onChange={input} onSelect={commit} filterOption={(term,option)=>String(option?.label).toLocaleLowerCase().includes(term.toLocaleLowerCase())}><Input {...common} onBlur={()=>runtime.fire(node,'change')}/></AutoComplete>;
 return <Input ref={ref} {...common} type={['color','date','time','email','url','search'].includes(node.type)?node.type:'text'} defaultValue={originalText()} maxLength={node.maxLength>0?node.maxLength:undefined} autoComplete={node.autocomplete} onChange={e=>textInput(e.target.value)} onBlur={()=>runtime.fire(node,'change')} onPressEnter={()=>{runtime.fire(node,'change');if(node.form)node.form.requestSubmit();}}/>;
}

// Canvas, document preview, rich text and crop geometry remain native objects.
// Every input/tool around them is a real Ant control connected to the SAME
// original node, so existing delegated events and revision guards remain valid.
// These layouts require one continuous DOM tree for direct-child selectors,
 // drag targets, file inputs, menus and delegated editor actions.
const libraryRoots='.v206-library,.v222-explorer,.v93-style-library,.v353-components-library,.work-research,.v223-pf-tree,[data-nsp-component-editor]';
export function ImperativeSurface({node,runtime}:{node:HTMLElement;runtime:PortfolioRuntime}){
 const mount=useRef<HTMLDivElement>(null),[controls,setControls]=useState<{node:HTMLElement;mount:HTMLElement}[]>([]);
 const english=isEnglish();
 useLayoutEffect(()=>{
  if(!node.matches('.v105-mask-stage'))return;
  node.querySelector('svg[data-pb-mask-vertices]')?.setAttribute('aria-label',english?'Mask vertices':'رئوس ماسک');
 },[node,english]);

 useLayoutEffect(()=>{
  const target=mount.current;if(!target)return;
  const marker=document.createComment('portfolio imperative surface');nativeMarkers.set(marker,node);
  const parent=node.parentNode;parent?.insertBefore(marker,node);
  // Chromium can clear the current canvas offset while the same editor is reparented.
  const route=runtime.engine.route;
  const editor=route==='visual'&&node.isConnected&&runtime.source.contains(node)&&runtime.reactHost.contains(target)
   ?(node.matches('[data-v13-editor]')?node:node.querySelector<HTMLElement>('[data-v13-editor]')):null;
  const canvas=editor?.querySelector<HTMLElement>('.v13-canvas-scroll.v287-continuous');
  const active=canvas?.querySelector('.v287-page-slot[data-v287-active="true"]');
  const scrollTop=canvas?.isConnected&&active&&canvas.closest('[data-v13-editor]')===editor?canvas.scrollTop:0;
  target.append(node);
  if(scrollTop>0&&canvas&&active&&canvas.isConnected&&target.contains(canvas)&&canvas.getRootNode()===runtime.shadow&&
     runtime.engine.route===route&&canvas.querySelector('.v287-page-slot[data-v287-active="true"]')===active&&
     canvas.scrollTop===0&&canvas.clientHeight>0&&canvas.scrollHeight-canvas.clientHeight>=scrollTop&&
     getComputedStyle(canvas).visibility==='visible')canvas.scrollTop=scrollTop;
  if(node.matches(libraryRoots)){
   // Keep the original controls and event targets, including hidden file pickers.
   const changes=new MutationObserver(records=>{
    if(records.some(r=>r.addedNodes.length))runtime.changed();
   });
   changes.observe(node,{childList:true,subtree:true});
   return ()=>{changes.disconnect();if(marker.parentNode)marker.replaceWith(node);else node.remove();};
  }
  const slots=new Map<HTMLElement,HTMLElement>();let scheduled=false;
  function enhance(){
   scheduled=false;
   for(const original of node.querySelectorAll<HTMLElement>('button,input:not([type=file]):not([type=hidden]),select,textarea')){
    if(original.closest('[data-number-properties],[data-nsp-page-number-visibility]'))continue;
    // Structural buttons carry their own SVG, drag handlers and ARIA state.
    // Replacing them with a portal also breaks direct-child and hidden rules.
    if(original instanceof HTMLButtonElement &&
       original.closest('.v16-dock-root,.v283-pages-slot,.v85-sidebar,.v284-toolbar,.nsp-tray') &&
       !(runtime.services.permissions?.canWrite?.()===false && original.matches('.danger,.primary')))continue;
    // These tiny authored palette buttons already own their visual, keyboard and pressed state.
    if(original.matches('.v18-color-presets > button.v18-color-swatch[data-v18-color]'))continue;
    if(original.closest('.pb-ant-island,[contenteditable],[data-v13-canvas-host],.paper,.print-zone')||isHidden(original)&&!slots.has(original))continue;
    if(!slots.has(original)){
     const slot=document.createElement('span');slot.className='pb-ant-island';original.after(slot);slots.set(original,slot);
     original.setAttribute('data-pb-original','');original.style.display='none';
    }
   }
   for(const [original,slot] of slots)if(!node.contains(original)){slot.remove();slots.delete(original);}
   setControls([...slots].map(([original,slot])=>({node:original,mount:slot})));
  }
  const observer=new MutationObserver(records=>{
   if(records.every(r=>(r.target as Element).closest?.('.pb-ant-island')))return;
   if(!scheduled){scheduled=true;queueMicrotask(()=>{enhance();runtime.changed();});}
  });
  enhance();observer.observe(node,{subtree:true,childList:true,attributes:true,characterData:true});
  const layout=requestAnimationFrame(()=>runtime.layout());
  return()=>{cancelAnimationFrame(layout);observer.disconnect();for(const [original,slot] of slots){original.style.removeProperty('display');original.removeAttribute('data-pb-original');slot.remove();}if(marker.parentNode){marker.replaceWith(node);}else node.remove();};
 },[node,runtime]);
 return <div ref={mount} className={'pb-imperative '+runtime.body.className} data-native-route={runtime.engine.route}>{controls.map(x=>createPortal(<LegacyControl node={x.node} runtime={runtime}/>,x.mount,nodeKey(x.node)))}</div>;
}

function LegacyTable({node,runtime}:{node:HTMLTableElement;runtime:PortfolioRuntime}){
 const rows=[...node.rows],head=rows.find(row=>[...row.cells].every(c=>c.tagName==='TH'));
 const data=rows.filter(row=>row!==head&&row.parentElement?.tagName!=='THEAD').map(row=>({key:nodeKey(row),cells:[...row.cells],source:row}));
 const count=Math.max(head?.cells.length||0,...data.map(r=>r.cells.length),0);
 const columns=Array.from({length:count},(_,index)=>({key:String(index),title:t(head?.cells[index]?.textContent||''),
  render:(_value:unknown,row:typeof data[number])=>({children:<Nodes nodes={[...(row.cells[index]?.childNodes||[])]} runtime={runtime}/>,props:{colSpan:row.cells[index]?.colSpan||1,rowSpan:row.cells[index]?.rowSpan||1}})}));
 return <div className="pb-table"><Table size="small" columns={columns} dataSource={data} rowKey="key" pagination={false} scroll={{x:'max-content'}} sticky locale={{emptyText:t('رکوردی وجود ندارد.')}}/></div>;
}
// The legacy catalog rebuilds its HTML for each notice. Keep the matching
// React region and its command path mounted so status updates are announced
// as changes, and so opening a file does not discard the focused button.
function mirroredNodeKey(node:Node){
 if(node instanceof HTMLElement){
  if(node.matches('#nsp-editorial-sections.nsp-es-panel'))return 'catalog-panel';
  if(node.closest('#nsp-editorial-sections.nsp-es-panel')){
   if(node.matches('.nsp-es-status,.nsp-es-top,.nsp-es-actions,.nsp-es-list'))return 'catalog:'+node.className;
   const row=node.closest<HTMLElement>('[data-nsp-es-row]');
   const rowId=row?.dataset.nspEsRow;
   if(rowId){
    if(node===row)return 'catalog-row:'+rowId;
    if(node.matches('.nsp-es-row-head'))return 'catalog-row-head:'+rowId;
    if(node.matches('.nsp-es-controls'))return 'catalog-row-controls:'+rowId;
    if(node.matches('button[data-nsp-es-action]')&&node.dataset.nspEsId===rowId)return 'catalog-row-action:'+rowId+':'+node.dataset.nspEsAction;
   }
   if(node.matches('button[data-nsp-es-action="import"],button[data-nsp-es-action="export"]'))return 'catalog-action:'+node.dataset.nspEsAction;
  }
 }
 return nodeKey(node);
}
export function Nodes({nodes,runtime}:{nodes:Node[];runtime:PortfolioRuntime}){return <>{nodes.map(node=><NodeView node={node} runtime={runtime} key={mirroredNodeKey(node)}/>)}</>;}
export function NodeView({node,runtime}:{node:Node;runtime:PortfolioRuntime}):React.ReactNode{
 const imperative=nativeMarkers.get(node);if(imperative)return <ImperativeSurface node={imperative} runtime={runtime}/>;
 if(node.nodeType===Node.TEXT_NODE){
  const value=node.textContent||'';
  const parent=node.parentElement;
  if(parent instanceof HTMLElement&&parent.closest('[data-nsp-def-toolbar]')){
   const frames:Readonly<Record<string,readonly [string,string]>>={
    hotelText:['Hotel Names','نام هتل‌ها'],hotelView:['Hotel View','نمای هتل'],hotelGrid:['Hotel Grid','جدول هتل‌ها']
   };
   const base=parent.dataset.pbComponentFrameBase??'';
   if(parent.tagName==='LEGEND'&&Object.hasOwn(frames,base))
    return isEnglish()?frames[base][0]+' · Design frame':frames[base][1]+' · کادر طرح';
   if(isEnglish()&&parent.hasAttribute('data-pb-component-frame-help'))
    return 'You can hide slots. When you save, layer visibility is applied to its elements. Use General tools to add fixed elements.';
  }
  const chooserText=parent instanceof HTMLElement?chooserLabel(parent):undefined;
  if(chooserText!==undefined)return chooserText;
  if(isEnglish()&&parent instanceof HTMLElement&&parent.hasAttribute('data-pb-catalog-bundle-field')&&
     parent.closest<HTMLElement>('.nsp-es-panel')?.dataset.pbCatalogSourceSha256===bundledCatalogEnglish.sourceSha256){
   const section=parent.dataset.pbCatalogBundleSection??'';
   const key=parent.dataset.pbCatalogBundleField??'';
   const sections:Readonly<Record<string,Readonly<Record<string,string|readonly string[]>>>>=bundledCatalogEnglish.sections;
   if(Object.hasOwn(sections,section)&&Object.hasOwn(sections[section],key)){
    const localized=sections[section][key], index=parent.dataset.pbCatalogBundleIndex;
    if(typeof localized==='string'&&index===undefined)return localized;
    if(Array.isArray(localized)&&typeof index==='string'&&/^\d+$/.test(index)&&Number(index)<localized.length)return localized[Number(index)];
   }
  }
  if(parent instanceof HTMLElement&&parent.closest('.nsp-es-panel')){
   if(isEnglish()&&parent.matches('.nsp-es-footer'))return 'Drag sections or use the move buttons to change the catalog order. Export the file to keep or share the new order. Actual catalog pages do not move automatically.';
   if(isEnglish()){
    // These markers are emitted only for authored fallback rows, not for imported records.
    const sections:Readonly<Record<string,{readonly title_fa:string}>>=bundledCatalogEnglish.sections;
    const fallbackTitle=parent.dataset.pbCatalogFallbackTitle??'';
    if(Object.hasOwn(sections,fallbackTitle))return sections[fallbackTitle].title_fa;
    const fallbackCopy:Readonly<Record<string,string>>={
     purpose:'These pages create visual pauses between sections. They may be blank or contain optional content.',
     examples:'Content examples',load:'To view all decisions and data, load ',
     order:'. The basic list and reordering are available now.'
    };
    const key=parent.dataset.pbCatalogFallbackCopy??'';
    if(Object.hasOwn(fallbackCopy,key))return fallbackCopy[key];
    const example=parent.dataset.pbCatalogFallbackExample;
    if(example!==undefined&&/^[0-5]$/.test(example))
     return ['Completely blank page','Simple image','Iranian flag','Invocation','Short tagline','Inspirational line'][Number(example)];
   }
   const meta=parent.dataset.pbCatalogMeta??'';
   const catalogMeta:Readonly<Record<string,string>>={'stable-key':'Stable ID:','current-pages':'Current pages:',unassigned:'No page assignment','page-separator':', '};
   if(isEnglish()&&Object.hasOwn(catalogMeta,meta))return catalogMeta[meta];
   const detail=parent.dataset.pbCatalogDetailCaption;
   if(isEnglish()&&detail==='role')return 'Role:';
   if(isEnglish()&&detail==='objective')return 'Objective:';
   if(isEnglish()&&parent.hasAttribute('data-pb-catalog-kind')){
    const kind=parent.dataset.pbCatalogKind;
    return kind==='physical_cover'?'Independent physical cover (no page number)':kind==='system_chapter'?'System chapter':'Catalog section';
   }
   if(parent.hasAttribute('data-pb-catalog-item-status')){
    const known:Readonly<Record<string,readonly [string,string]>>={open:['Open','باز'],approved:['Approved','تأییدشده'],proposed:['Proposed','پیشنهادی'],draft:['Draft','پیش‌نویس']};
    const code=value.trim().replace(/^·\s*/,'');
    if(Object.hasOwn(known,code))return ' · '+known[code][isEnglish()?0:1];
   }
  }
  if(isEnglish()&&parent instanceof HTMLElement){
   if(parent.hasAttribute('data-pb-settings-note'))return value.includes('پایگاه داده روی سرور')?
    'Project changes are saved in the server database. To transfer the project, export a ZIP or JSON file.':
    'Check the save status at the bottom. To transfer the project, export a ZIP or JSON file.';
   if(parent.matches('p[data-pb-settings-queries]'))return 'Define shared queries.';
   if(parent.matches('[data-pb-settings-icons] > span')){
    const credit:Readonly<Record<string,string>>={'آیکون‌های':'Icons from ', 'از Microsoft و مشارکت‌کنندگان، با مجوز':' by Microsoft and contributors, licensed under ', '. مسیرها از قلم اصلی به SVG تبدیل شده‌اند.':'. The paths were converted from the original font to SVG.'};
    return credit[value.trim()]??value;
   }
  }
  if(parent instanceof HTMLElement&&parent.matches('.nsp-es-panel [data-pb-catalog-intro]')){
   const part=parent.dataset.pbCatalogIntro;
   if(part==='title')return isEnglish()?'NSP Catalog Sections':value;
   if(part==='guide')return isEnglish()?'The row number shows the conceptual section order, not a page number. The binder cover is separate from the first catalog page.':value;
  }
  if(isEnglish()&&parent instanceof HTMLElement&&parent.matches('.v223-pf-tree :is(.v272-pf-name,.v225-page-link > span)[data-pb-default-name-en]'))return parent.dataset.pbDefaultNameEn??value;
  if(parent instanceof HTMLElement&&parent.matches('.v223-pf-tree .v243-pf-count[data-pb-portfolio-page-count]'))return portfolioPageCount(parent.dataset.pbPortfolioPageCount)??value;
  const printReport=parent?.closest<HTMLElement>('[data-ge10-print-report]');
  if(!isEnglish()&&parent instanceof HTMLElement&&printReport){
   const number=new Intl.NumberFormat('fa');
   if(parent.hasAttribute('data-ge10-count')){
    const errors=Number(printReport.dataset.ge10Errors),warnings=Number(printReport.dataset.ge10Warnings);
    if(Number.isSafeInteger(errors)&&Number.isSafeInteger(warnings))return number.format(errors)+' خطا، '+number.format(warnings)+' هشدار';
   }
   if((parent.dataset.ge10Severity==='error'||parent.dataset.ge10Severity==='warning')&&/^\d+$/.test(parent.dataset.ge10Page??''))
    return (parent.dataset.ge10Severity==='error'?'خطا':'هشدار')+'، صفحه '+number.format(Number(parent.dataset.ge10Page))+': ';
   if(parent.dataset.ge10Issue==='safeMargin'){
    const margin=/^(عنصر «.*» وارد حاشیهٔ امن )(\d+(?:\.\d+)?)( میلی‌متری شده است\.)$/.exec(value);
    if(margin)return margin[1]+margin[2].replace(/[0-9.]/g,digit=>digit==='.'?'٫':'۰۱۲۳۴۵۶۷۸۹'[Number(digit)])+margin[3];
   }
  }
  if(isEnglish()&&parent instanceof HTMLElement&&printReport){
   if(parent.hasAttribute('data-ge10-count')){
    const errors=Number(printReport.dataset.ge10Errors),warnings=Number(printReport.dataset.ge10Warnings);
    if(Number.isSafeInteger(errors)&&Number.isSafeInteger(warnings))return errors+(errors===1?' error, ':' errors, ')+warnings+(warnings===1?' warning':' warnings');
   }
   if(parent.hasAttribute('data-ge10-tip'))return 'Open Graphics diagnostics in this portfolio to locate or select an object.';
   if(parent.hasAttribute('data-ge10-cap'))return 'Showing up to 80 items. Open Graphics diagnostics for the full report.';
   if(parent.hasAttribute('data-ge10-readiness-prefix'))return 'Error: ';
   if(parent.dataset.ge10Severity&&/^\d+$/.test(parent.dataset.ge10Page??''))return (parent.dataset.ge10Severity==='error'?'Error':'Warning')+', page '+parent.dataset.ge10Page+': ';
   const issue=diagnosticGeometryOrTextEn(parent.dataset.ge10Issue,value);
   if(issue)return issue;
   if(parent.dataset.ge10Issue==='missingImage'){
    const missing=/^تصویر «(.*)» در کتابخانهٔ همین پروژه یا کتابخانهٔ عمومی پیدا نشد\.$/.exec(value);
    if(missing)return 'Image “'+missing[1]+'” was not found in the project or public library.';
   }
   if(value==='در حال بررسی خروجی…')return 'Checking print output…';
   if(value==='صفحات پیش‌نمایش تغییر کرده‌اند؛ دوباره باز کنید.')return 'The preview pages changed. Reopen the preview.';
   if(value==='پیش‌نمایش قدیمی یا ذخیره در حال انجام است؛ پیش‌نمایش را دوباره باز کنید.')return 'The preview is out of date or a save is in progress. Reopen the preview.';
  }
  if(!isEnglish()&&parent instanceof HTMLElement&&parent.hasAttribute('data-ge09-status')&&parent.closest('[data-ge09-center]')&&
     (parent.dataset.ge09Summary==='scanning'||parent.dataset.ge09Summary==='complete')){
   const number=new Intl.NumberFormat('fa');
   return value.replace(/[0-9]+/g,part=>number.format(Number(part)));
  }
  if(isEnglish()&&parent instanceof HTMLElement&&parent.closest('[data-ge09-center]')){
   const tips:Readonly<Record<string,string>>={geometry:'Check coordinates, scaling, regions, or the print boundary.',text:'Check the frame, style, and font of this text.',images:'Check the asset, mask, crop, and image quality.',components:'Check the definition, dependencies, or connected data for this instance.',structure:'Check page structure, links, or the version.'};
   const label=parent.dataset.ge09Label??'',tip=parent.dataset.ge09Tip??'';
   if(Object.hasOwn(diagnosticsLabels,label))return diagnosticsLabels[label];
   if(Object.hasOwn(tips,tip))return tips[tip];
   if(label==='page'&&/^\d+$/.test(parent.dataset.ge09Page??''))return 'Page '+parent.dataset.ge09Page;
   const issue=diagnosticGeometryOrTextEn(parent.dataset.ge09Issue,value);
   if(issue)return issue;
   if(parent.dataset.ge09Issue==='missingImage'){
    const missing=/^تصویر «(.*)» در کتابخانهٔ همین پروژه یا کتابخانهٔ عمومی پیدا نشد\.$/.exec(value);
    if(missing)return 'Image “'+missing[1]+'” was not found in the project or public library.';
   }
   if(parent.hasAttribute('data-ge09-scope-name')&&parent.dataset.pbDefaultNameEn)return parent.dataset.pbDefaultNameEn;
   if(parent.dataset.ge09Caption==='scope')return 'Scope: ';
   if(parent.dataset.ge09Caption==='no-portfolio')return 'No portfolio';
   if(parent.dataset.ge09Caption==='readonly')return '· This check does not modify the design or project file.';
   const numeric=(raw:string|undefined)=>raw&&/^\d+(,\d+)*$/.test(raw)?raw.split(',').map(Number):[];
   if(parent.hasAttribute('data-ge09-status')){
    const [page,error,warning,info,incomplete,skipped,omitted]=numeric(parent.dataset.ge09Counts);
    if(parent.dataset.ge09Summary==='scanning'&&warning!==undefined)return 'Checking page '+page+'; '+error+' of '+warning+' scanned.';
    if(parent.dataset.ge09Summary==='complete'&&omitted!==undefined){
     const tail=incomplete||skipped||omitted?' Incomplete: '+incomplete+' limited, '+skipped+' unscanned, '+omitted+' omitted.':' This report does not replace checking the exported PDF.';
     return 'Scanned '+page+(page===1?' page: ':' pages: ')+error+(error===1?' error, ':' errors, ')+warning+(warning===1?' warning, ':' warnings, ')+info+(info===1?' notice.':' notices.')+tail;
    }
    if(parent.dataset.ge09Summary==='cancelled')return 'Check cancelled. No changes or partial results were applied.';
    if(value==='بررسی هنوز آغاز نشده است.')return 'The check has not started.';
    if(value==='ابتدا پورتفولیویی با صفحه باز کنید.')return 'Open a portfolio with one or more pages first.';
   }
   const [matches,total]=numeric(parent.dataset.ge09ResultCounts);
   if(total!==undefined)return matches+' matching · '+total+' total';
  }
  if(parent?.matches('dialog.work-download-modal :is([data-work-download-status],p,a)'))return t(value.trim());
  return node.parentElement?.matches('h1,h2,h3,h4,legend,label,summary,.hint,[data-v355-office-settings] p.muted,.toolbar button,.v223-project-buttons button')?t(value.trim()):value;
 }
 if(node instanceof SVGElement)return <ImperativeSurface node={node as unknown as HTMLElement} runtime={runtime}/>;
 if(!(node instanceof HTMLElement))return null;
 if(isHidden(node)||['SCRIPT','STYLE','META','DATALIST','OPTION'].includes(node.tagName)||node.hasAttribute('data-pb-original'))return null;
 if(node.matches('dialog.v105-mask-dialog [data-v105-mask-count][data-pb-mask-vertex-count]')){
  const n=Number(node.dataset.pbMaskVertexCount);
  if(Number.isInteger(n)&&n>=0&&n<=24){
   const count=new Intl.NumberFormat(isEnglish()?'en':'fa').format(n);
   return <p data-v105-mask-count role="status">{isEnglish()
    ?count+(n===1?' vertex':' vertices')+' of 24. At least 3 required.'
    :count+' رأس از حداکثر ۲۴. دست‌کم ۳ رأس لازم است.'}</p>;
  }
 }
 if(node.matches('.nsp-storage-status')){
  const receipt=storagePresentation(runtime.engine.storage);
  const prefix=node.textContent?.split(':',1)[0].trim()||'SQLite';
  return <p role="status" data-pb-storage-receipt={receipt.state}>{prefix}: {t(receipt.label)}</p>;
 }
 if(node.matches('.v285-open-progress[role="status"]')){
  return <Alert className="pb-opening-portfolio" role="status" aria-live="polite" type="info" showIcon
   message={t('در حال باز کردن پورتفولیو…')} description={t('بارگذاری صفحات و آماده‌سازی محیط طراحی')}/>;
 }
 // Keep checked preview articles intact: recursively mirroring them as
 // generic sections discards the page sizing variables and object geometry.
 const previewPage=node.matches('article.v13-document[data-v13-page-id]')&&node.closest('dialog,#v222-print-root,#v225-portfolio-preview');
 // Page-stack virtualization measures the real frame and updates its own
 // inner transform. A React field-by-field mirror loses that clipping and
 // layout, even though the vector itself is valid. Keep its geometry, dock
 // and associated canvas in one native workspace; controls still use Ant.
 if((node.matches(libraryRoots)&&runtime.services.permissions?.canWrite?.()!==false)||previewPage||node.matches('.v85-portfolio-layout,[data-v13-editor],.v72-crop-stage,.v105-mask-stage,.ge08-editor,.print-zone,.paper,#v37-print-snapshot,[contenteditable],canvas,svg'))return <ImperativeSurface node={node} runtime={runtime}/>;
 if(node.matches('#v222-print-root .v222-print-header strong[data-pb-preview-count]')){
  const name=node.querySelector('[data-pb-preview-name]');
  const label=name?.hasAttribute('data-pb-preview-system-name')?t('صفحه طراحی'):name?.textContent;
  const count=portfolioPageCount(node.dataset.pbPreviewCount);
  return <strong>{t('پیش‌نمایش چاپ')}{label?' · '+label:''}{count?' ('+count+')':''}</strong>;
 }
 const children=<Nodes nodes={[...node.childNodes]} runtime={runtime}/>;
 const forward=(event:React.SyntheticEvent)=>{
  if((event.target as Element).closest?.('.pb-imperative,.pb-ant-island,[data-pb-visible-control]'))return;
  const authoredRow=event.type==='drop'?node.closest<HTMLElement>('[data-nsp-es-row]'):null;
  const visibleRow=authoredRow?(event.currentTarget as HTMLElement).closest<HTMLElement>('[data-pb-editorial-row]'):null;
  const rect=visibleRow&&visibleRow.dataset.pbEditorialRow===authoredRow?.dataset.nspEsRow?visibleRow.getBoundingClientRect():null;
  event.stopPropagation();if(!runtime.fire(node,event.type,undefined,event.nativeEvent,authoredRow?rect&&rect.height>0?rect.top+rect.height/2:null:undefined))event.preventDefault();
 };
 const events={onClick:forward,onDoubleClick:forward,onContextMenu:forward,onDragStart:forward,onDragOver:forward,onDrop:forward,onDragEnd:forward};
 if(node.matches('button,input,select,textarea')){
  if(node instanceof HTMLInputElement&&node.type==='hidden')return null;
  return <LegacyControl node={node} runtime={runtime}/>;
 }
 if(node.matches('.v222-print-content')){
  // Imperative pages move from the hidden source to React slots. Their
  // measured dimensions are not intrinsic to those slots under RTL layout.
  const widths=[...node.childNodes].map(child=>{
   const article=nativeMarkers.get(child)??child;
   if(!(article instanceof HTMLElement)||!article.matches('article.v13-document'))return 0;
   const width=article.style.getPropertyValue('--v13-width').trim();
   return /^\d+(?:\.\d+)?px$/.test(width)?parseFloat(width):0;
  });
  const widest=Math.max(0,...widths);
  return <section className="pb-print-preview-pages" tabIndex={0} aria-label={t('صفحات پیش‌نمایش؛ در صورت نیاز افقی پیمایش کنید')}><div className="pb-print-paper-track" style={{minWidth:widest?'max(100%, '+widest+'px)':undefined}}>{children}</div></section>;
 }
 if(node instanceof HTMLTableElement)return <LegacyTable node={node} runtime={runtime}/>;
 if(node instanceof HTMLDetailsElement){const summary=node.querySelector(':scope > summary');return <Collapse className={workClasses(node)||undefined} size="small" ghost expandIcon={({isActive})=><RightOutlined aria-hidden="true" rotate={isActive?(isEnglish()?90:-90):undefined}/>} activeKey={node.open?['open']:[]} onChange={keys=>{node.open=keys.includes('open');node.dispatchEvent(new Event('toggle'));runtime.changed();}} items={[{key:'open',label:t(summary?.textContent||'جزئیات'),children:<Nodes nodes={[...node.childNodes].filter(n=>n!==summary)} runtime={runtime}/>} ]}/>;}
 if(node.tagName==='SUMMARY')return null;
 if(node.tagName==='FORM')return <Form layout="vertical" onFinish={()=>{node.dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true}));runtime.changed();}}>{children}</Form>;
 if(node.tagName==='LABEL'){
  const officeLabel=node.closest('.v355-office-fields')?node.querySelector(':scope > span'):null;
  const label=officeLabel?.textContent?.trim()||[...node.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').trim();
  const control=node instanceof HTMLLabelElement?node.control||node.querySelector('input,select,textarea'):node.querySelector('input,select,textarea');
  if(control instanceof HTMLInputElement&&control.type==='file')return <Button type={node.classList.contains('primary')?'primary':'default'} disabled={control.disabled||runtime.services.permissions?.canWrite?.()===false} onClick={event=>{event.stopPropagation();control.click();}}>{t(label||commandLabel(node)||'انتخاب فایل')}</Button>;
  return <Form.Item label={t(label)||undefined} htmlFor={control?'pb-'+runtime.id+'-'+nodeKey(control):undefined} className={retainedPresentation("pb-field",node)}><Nodes nodes={[...node.childNodes].filter(n=>n!==officeLabel&&n.nodeType!==Node.TEXT_NODE)} runtime={runtime}/></Form.Item>;
 }
 if(/^H[1-6]$/.test(node.tagName))return <Typography.Title level={Math.max(2,Math.min(5,Number(node.tagName[1]))) as 2|3|4|5}>{children}</Typography.Title>;
 if(node.tagName==='A'){
  const link=node as HTMLAnchorElement;const href=link.getAttribute('href')||'';
  if(/^(?:javascript|vbscript|data):/i.test(href))return <span>{children}</span>;
  return <Typography.Link href={runtime.asset(href)} rel="noopener noreferrer" target={link.target} onClick={event=>{event.preventDefault();event.stopPropagation();runtime.fire(node,'click',undefined,event.nativeEvent);}}>{children}</Typography.Link>;
 }
 if(node instanceof HTMLImageElement)return <img {...events} draggable={node.draggable} src={runtime.asset(node.getAttribute('src')||'')} alt={node.alt||''} className={retainedPresentation("pb-media",node)} loading="lazy"/>;
 if(node.classList.contains('tag')||node.classList.contains('pb-tag'))return <Tag>{children}</Tag>;
 if(node.matches('.nsp-es-status')){
  const label=node.textContent?.trim()||'';
  const prefix='خطا: فایل قابل بارگذاری نیست: ';
  if(label.startsWith(prefix)){
   const detail=label.slice(prefix.length);
   const pages=/^شناسه‌های صفحه در سکشن ([A-Z_]+) باید فهرست متن‌های غیرخالی باشند\.$/.exec(detail);
   const message=pages?'Page IDs in section '+pages[1]+' must be a list of nonempty strings.':t(detail);
   return <div role="status" aria-atomic="true"><Alert type="error" role="presentation" showIcon message={isEnglish()?'Could not load the file: '+message:label}/></div>;
  }
  return <div role="status" aria-atomic="true"><Typography.Paragraph className={retainedPresentation('pb-section',node)}>{t(label)}</Typography.Paragraph></div>;
 }
 if(node.hasAttribute('data-ge10-print-report')){
  const errors=Number(node.dataset.ge10Errors),warnings=Number(node.dataset.ge10Warnings);
  const tone=errors>0?'error':warnings>0?'warning':errors===0&&warnings===0?'success':'info';
  return <Alert type={tone} role="status" showIcon message={children}/>;
 }
 if(node.hasAttribute('data-ge09-status')){
  const [,errors,warnings,,incomplete,skipped,omitted]=(node.dataset.ge09Counts??'').split(',').map(Number);
  const complete=node.dataset.ge09Summary==='complete';
  const tone=complete&&errors>0?'error':complete&&(warnings>0||incomplete>0||skipped>0||omitted>0)?'warning':'info';
  const Icon=tone==='error'?CloseCircleFilled:tone==='warning'?ExclamationCircleFilled:InfoCircleFilled;
  return <Alert type={tone} role="status" showIcon icon={<Icon aria-hidden="true"/>} message={children}/>;
 }
 if(node.matches('[data-work-download-summary]')&&node.textContent?.trim()){
  const summary=node.textContent.trim(),hasFailures=/\| خطا: [1-9]\d*/.test(summary);
  return <Alert type={hasFailures?'error':'info'} role="status" showIcon message={t(summary)}/>;
 }
 if(node.getAttribute('role')==='status'&&node.textContent?.trim()){
  const tone=/خطا|نامعتبر|Failed|Error|نشد/i.test(node.textContent)?'error':'info';
  const Icon=tone==='error'?CloseCircleFilled:InfoCircleFilled;
  return <Alert type={tone} showIcon icon={<Icon aria-hidden="true"/>} message={node.childElementCount?children:node.closest('[data-v355-office-settings]')?officeText(node.textContent.trim()):t(node.textContent.trim())}/>;
 }
 if(node.tagName==='FIELDSET')return <section className="pb-section">{children}</section>;
 if(node.tagName==='LEGEND')return <Typography.Title level={5}>{children}</Typography.Title>;
 if(node.tagName==='HR')return <hr className="pb-divider"/>;
 if(node.tagName==='BR')return <br/>;
 if(['B','STRONG','SMALL','EM','CODE','PRE','P','UL','OL','LI','SPAN'].includes(node.tagName))return React.createElement(node.tagName.toLowerCase(),{...events,draggable:node.draggable,className:retainedPresentation(node.classList.contains('muted')?'pb-muted':'',node)||undefined},children);
 if(node.matches('.nsp-es-list'))return <section {...events} role="list" aria-label={isEnglish()?'Catalog sections in editable order':'فهرست سکشن‌ها با ترتیب قابل تغییر'} className="pb-catalog-list">{children}</section>;
 const toolbar=node.classList.contains('toolbar')||/toolbar|actions|tools|buttons/.test(node.className);
 const grid=node.classList.contains('grid')||node.classList.contains('columns');
 return <section {...events} draggable={node.draggable} dir={node.matches('.nsp-es-panel')?(isEnglish()?'ltr':'rtl'):undefined} role={node.matches('.nsp-es-row')?'listitem':undefined} data-pb-editorial-row={node.dataset.nspEsRow} className={retainedPresentation(toolbar?'pb-actions':grid?'pb-grid':'pb-section',node)}>{children}</section>;
}

export function LegacyScreen({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const content=<Nodes nodes={[...(runtime.screen?.childNodes||[])]} runtime={runtime}/>;
 return runtime.engine.route==='settings'?<div className="pb-settings"><LanguageSettings/>{content}</div>:content;
}

// Ant 5 sentinel handling reads the outer document. In this one shadow-hosted
// chooser, enforce the visible modal boundaries using the local active element.
function TemplateChooserFocus({runtime,source,children}:{runtime:PortfolioRuntime;source:HTMLElement;children:React.ReactNode}){
 const frame=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const panel=frame.current;if(!panel)return;
  const workspaceId=runtime.engine.workspace.activeWorkspaceId;
  const portfolioId=runtime.engine.workspace.activePortfolioId;
  const page=source.dataset.v235TemplatePage;
  const old=runtime.shadow.activeElement;
  const available=(e:HTMLElement)=>e.isConnected&&e.tabIndex>=0&&e.getClientRects().length>0&&
   !e.matches(':disabled,[aria-disabled="true"]')&&!e.closest('[hidden],[inert],[aria-hidden="true"]')&&getComputedStyle(e).visibility==='visible';
  const stops=()=>[...panel.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex],[contenteditable="true"]')].filter(available);
  let initial=0, attempts=0;
  const enter=()=>{
   if(!source.isConnected||runtime.interaction)return;
   const nodes=stops(),search=nodes.find(x=>x instanceof HTMLInputElement&&
    (x.type==='search'||x.getAttribute('aria-label')==='جستجو در قالب‌ها'||x.placeholder==='نام قالب یا دسته‌بندی'));
   if(search){search.focus({preventScroll:true});if(runtime.shadow.activeElement===search)return;}
   if(++attempts<30){initial=requestAnimationFrame(enter);return;}
   (nodes[0]||panel).focus({preventScroll:true});
  };
  initial=requestAnimationFrame(enter);
  const key=(event:KeyboardEvent)=>{
   if(event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey||!source.isConnected||runtime.interaction)return;
   const nodes=stops(),first=nodes[0]||panel,last=nodes.at(-1)||panel,active=runtime.shadow.activeElement;
   if(!active||!panel.contains(active)||(event.shiftKey?active===first:active===last)){
    event.preventDefault();event.stopPropagation();(event.shiftKey?last:first).focus({preventScroll:true});
   }
  };
  let lastInside:HTMLElement|null=null;
  let duringInteraction=!!runtime.interaction, resume=0;
  const remember=(event:FocusEvent)=>{const e=event.target;if(e instanceof HTMLElement&&available(e))lastInside=e;};
  panel.addEventListener('keydown',key,true);panel.addEventListener('focusin',remember);
  const unsubscribe=runtime.subscribe(()=>{
   const nested=!!runtime.interaction;
   if(duringInteraction&&!nested){
    cancelAnimationFrame(resume);
    resume=requestAnimationFrame(()=>{
     if(!source.isConnected||runtime.interaction||panel.contains(runtime.shadow.activeElement))return;
     if(lastInside&&available(lastInside))lastInside.focus({preventScroll:true});else enter();
    });
   }
   duringInteraction=nested;
  });
  return ()=>{
   unsubscribe();cancelAnimationFrame(resume);
   cancelAnimationFrame(initial);panel.removeEventListener('keydown',key,true);panel.removeEventListener('focusin',remember);
   requestAnimationFrame(()=>{
    if(source.isConnected||runtime.interaction||runtime.engine.workspace.activeWorkspaceId!==workspaceId||
     runtime.engine.workspace.activePortfolioId!==portfolioId||!page)return;
    if(document.activeElement!==document.body&&document.activeElement!==runtime.shadow.host)return;
    if(runtime.auxiliary.some(x=>x!==source&&x.matches('[role=dialog],.v13-modal-overlay,.v13-review-overlay,.v13-dialog-backdrop')))return;
    const card=[...runtime.shadow.querySelectorAll<HTMLElement>('[data-v85-page]')].find(x=>x.dataset.v85Page===page&&available(x));
    const opener=old instanceof HTMLElement&&!panel.contains(old)&&available(old)&&old.closest('[data-v85-page]')?.getAttribute('data-v85-page')===page?old:null;
    (opener||card)?.focus({preventScroll:true});
   });
  };
 },[runtime,source]);
 return <div ref={frame} tabIndex={-1} data-pb-template-focus>{children}</div>;
}
// The Page Number form uses a shadow portal; Ant's sentinels see the
// outer shadow host instead of the locally focused control.
function PageNumberFocus({runtime,source,children}:{runtime:PortfolioRuntime;source:HTMLDialogElement;children:React.ReactNode}){
 const frame=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const panel=frame.current;if(!panel)return;
  const {activeWorkspaceId,activePortfolioId}=runtime.engine.workspace,route=runtime.engine.route;
  const trigger='button[aria-label="Configure Page Number"]';
  const available=(el:HTMLElement)=>el.isConnected&&el.tabIndex>=0&&el.getClientRects().length>0&&
   !el.matches(':disabled,[aria-disabled="true"]')&&!el.closest('[hidden],[inert],[aria-hidden="true"]')&&getComputedStyle(el).visibility==='visible';
  const context=()=>runtime.engine.storage.editor?.currentPage?.() as {projectId:string;portfolioId:string;pageId:string}|null|undefined;
  const openedOn=context();
  const ownedTrigger=(el:HTMLElement)=>el.matches(trigger)&&(runtime.originalFor(el)??el).hasAttribute('data-nsp-page-number')&&available(el);
  const activeAtOpen=runtime.shadow.activeElement;
  const opener=activeAtOpen instanceof HTMLElement&&ownedTrigger(activeAtOpen)?activeAtOpen:null;
  const key=(event:Event)=>{
   if(!(event instanceof KeyboardEvent)||event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey||!source.open||!source.isConnected||runtime.interaction)return;
   const dialog=panel.closest('.ant-modal');if(!dialog?.contains(runtime.shadow.activeElement))return;
   const stops=[...panel.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex],[contenteditable="true"]')].filter(available);
   const first=stops[0]||panel,last=stops.at(-1)||panel,active=runtime.shadow.activeElement;
   if(!active||!stops.includes(active as HTMLElement)||(event.shiftKey?active===first:active===last)){
    event.preventDefault();event.stopPropagation();(event.shiftKey?last:first).focus({preventScroll:true});
   }
  };
  runtime.shadow.addEventListener('keydown',key,true);
  return ()=>{
   runtime.shadow.removeEventListener('keydown',key,true);
   requestAnimationFrame(()=>{
    if(!opener||!openedOn?.pageId||(source.open&&source.isConnected)||runtime.interaction||runtime.engine.route!==route||
      runtime.engine.workspace.activeWorkspaceId!==activeWorkspaceId||runtime.engine.workspace.activePortfolioId!==activePortfolioId)return;
    const now=context();
    if(now?.projectId!==openedOn.projectId||now?.portfolioId!==openedOn.portfolioId||now?.pageId!==openedOn.pageId)return;
    if(document.activeElement!==document.body&&document.activeElement!==runtime.shadow.host)return;
    if(runtime.shadow.activeElement||runtime.auxiliary.some(node=>node!==source&&(node instanceof HTMLDialogElement?node.open:node.matches('[role=dialog],.v13-modal-overlay,.v13-review-overlay,.v13-dialog-backdrop'))))return;
    if(ownedTrigger(opener)){opener.focus({preventScroll:true});return;}
    // A repaint may replace the DOM mirror, but there must be one canonical
    // control for the same editor page and a known opener to restore.
    const matches=[...runtime.shadow.querySelectorAll<HTMLElement>(trigger)].filter(ownedTrigger);
    if(matches.length===1)matches[0].focus({preventScroll:true});
   });
  };
 },[runtime,source]);
 return <div ref={frame} tabIndex={-1}>{children}</div>;
}
// The editable preview is mirrored into a shadow portal, so native legacy
// focus handlers cannot use the hidden source dialog's controls for tabbing.
function PrintPreviewFocus({runtime,source,children}:{runtime:PortfolioRuntime;source:Element;children:React.ReactNode}){
 const frame=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const panel=frame.current;if(!panel)return;
  const key=(event:KeyboardEvent)=>{
   if(event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey||!source.isConnected||runtime.interaction)return;
   const active=runtime.shadow.activeElement;
   if(!active||!panel.contains(active)||!event.composedPath().includes(panel))return;
   const stops=[...panel.querySelectorAll<HTMLElement>('button,a[href],input,select,textarea,[tabindex],[contenteditable="true"]')].filter(el=>
    el.tabIndex>=0&&el.getClientRects().length>0&&!el.matches(':disabled,[aria-disabled="true"]')&&
    !el.closest('[hidden],[inert],[aria-hidden="true"]')&&getComputedStyle(el).visibility==='visible');
   if(!stops.length)return;
   const current=stops.indexOf(active as HTMLElement);
   const next=current<0?(event.shiftKey?stops.length-1:0):(current+(event.shiftKey?-1:1)+stops.length)%stops.length;
   event.preventDefault();event.stopPropagation();stops[next].focus({preventScroll:true});
  };
  window.addEventListener('keydown',key,true);
  return ()=>window.removeEventListener('keydown',key,true);
 },[runtime,source]);
 return <div ref={frame} data-pb-print-preview-focus>{children}</div>;
}
export function PrintHelp({printOnly=false}:{printOnly?:boolean}){
 const en='For printing or saving a PDF, use Print / PDF in Portfolio Builder so that preflight can finish.';
 const fa='برای چاپ یا ذخیره PDF، ابتدا از دکمه چاپ / PDF داخل Portfolio Builder استفاده کنید تا پیش‌بررسی کامل شود.';
 return <p data-pb-print-help={printOnly?undefined:''} data-pb-unchecked-print-guard={printOnly?'':undefined}>{systemChromeText('print.unchecked-notice',{en,fa},en)}</p>;
}
export function LegacyDialogs({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const dialogs=runtime.auxiliary.filter(node=>node instanceof HTMLDialogElement?node.open:node.matches('[role=dialog],.v13-modal-overlay,.v13-review-overlay,.v13-dialog-backdrop'));
 const top=dialogs.at(-1);
 const printSource=top?.id==='v222-print-root'?top:null;
 useLayoutEffect(()=>{
  if(!printSource)return;
  const route=runtime.engine.route;
  return ()=>{
   requestAnimationFrame(()=>{
    // The legacy close restores focus before React unmounts its portal.
    // Reconcile against the current visible trigger after that render.
    if(!runtime.body.isConnected||runtime.engine.route!==route||runtime.interaction)return;
    if(runtime.auxiliary.some(node=>node instanceof HTMLDialogElement?node.open:node.matches('[role=dialog],.v13-modal-overlay,.v13-review-overlay,.v13-dialog-backdrop')))return;
    const available=(element:HTMLElement)=>{
     if(element.matches(':disabled')||!element.getClientRects().length||getComputedStyle(element).visibility!=='visible'||element.closest('[inert]'))return false;
     for(let parent=element.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement&&!parent.open&&!parent.querySelector(':scope > summary')?.contains(element))return false;
     return true;
    };
    const commands=[...runtime.shadow.querySelectorAll<HTMLElement>('button[data-v222-print-preview]')];
    let target=commands.find(available);
    // A compact Designer can nest the action in two disclosures. If the
    // action is hidden, focus the nearest visible disclosure, not its contents.
    for(const command of commands){
     for(let parent=command.parentElement;!target&&parent;parent=parent.parentElement){
      const summary=parent instanceof HTMLDetailsElement?parent.querySelector<HTMLElement>(':scope > summary'):null;
      if(summary&&available(summary))target=summary;
     }
     if(target)break;
    }
    if(target&&runtime.shadow.activeElement!==target)target.focus({preventScroll:true});
   });
  };
 },[runtime,printSource]);
 if(!top)return null;
 const close=()=>{
  if(top instanceof HTMLDialogElement){const cancel=new Event('cancel',{cancelable:true});if(top.dispatchEvent(cancel))top.close('cancel');}
  else{const button=[...top.querySelectorAll<HTMLElement>('button')].find(x=>/انصراف|بستن|لغو|Cancel|Close/.test(commandLabel(x)));if(button)runtime.fire(button,'click');}
 };
 const printPreview=top.id==='v222-print-root';
 const templateChooser=top.matches('[data-v235-template-overlay][data-v235-template-page]');
 const focusTemplateAfterAnt=(opened:boolean)=>{
  // rc-dialog moves focus just before this notification; target the visible
  // search again after that panel focus, within this chooser's own portal.
  if(!opened||!templateChooser)return;
  requestAnimationFrame(()=>{
   if(!top.isConnected||runtime.interaction)return;
   runtime.portals.querySelector<HTMLInputElement>('[data-pb-template-focus] input[type=search]')?.focus({preventScroll:true});
  });
 };
 // rc-dialog's delayed entry focus checks the outer document, which sees the
 // shadow host, not an actively edited Name field. Do not animate this form
 // into an editable state followed by a second automatic focus move.
 const pageNumber=top instanceof HTMLDialogElement&&top.getAttribute('aria-label')==='Portfolio Page Number';
 // Crop and component reports already expose their leading heading as the Ant title.
 // Keep the legacy source and event targets; omit only its duplicate visual heading.
 const heading=top.querySelector('h2,h3');
 const isCropDialog=top.matches('dialog.v72-crop');
 const isCustomMask=top.matches('dialog.v105-mask-dialog');
 const repeatedBodyHeading=(isCropDialog||top.matches('dialog.nsp-g05-dialog'))&&heading===top.firstElementChild&&heading?.matches('h3')?heading:null;
 return <Modal open centered closable={{'aria-label':isEnglish()?'Close':'بستن'}} transitionName={pageNumber||templateChooser?'':undefined} focusTriggerAfterClose={!templateChooser&&!pageNumber&&!printPreview} afterOpenChange={templateChooser?focusTemplateAfterAnt:undefined} modalRender={templateChooser?node=><TemplateChooserFocus runtime={runtime} source={top}>{node}</TemplateChooserFocus>:pageNumber?node=><PageNumberFocus runtime={runtime} source={top}>{node}</PageNumberFocus>:printPreview?node=><PrintPreviewFocus runtime={runtime} source={top}>{node}</PrintPreviewFocus>:undefined} width={printPreview?'min(1800px, 96vw)':'min(1000px, 96vw)'} getContainer={()=>runtime.portals} title={isCustomMask?t('ماسک چندضلعی دلخواه'):isCropDialog&&repeatedBodyHeading?systemChromeText('media.crop.dialog.title',{en:'Crop',fa:'برش تصویر'},'Crop'):templateChooser?(isEnglish()?'Choose page template':'انتخاب قالب صفحه'):t(printPreview?'پیش‌نمایش چاپ':heading?.textContent||'جزئیات')} footer={null} onCancel={close} maskClosable={false} destroyOnClose className={printPreview?'pb-dialog pb-print-preview-dialog':'pb-dialog'}>{printPreview&&<PrintHelp/>}<Nodes nodes={[...top.childNodes].filter(node=>node!==repeatedBodyHeading)} runtime={runtime}/></Modal>;
}
export function LegacyContextMenus({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const menu=runtime.auxiliary.find(node=>node.matches('#v137-menu,.v211-context-menu,[data-pb-template-menu-items]'));
 const panel=useRef<HTMLDivElement>(null);
 const overflow=menu?.hasAttribute('data-pb-template-menu-items');
 const templateMenu=menu?.matches('.v211-context-menu,[data-pb-template-menu-items]');
 const x=(overflow&&menu?Number.parseFloat(menu.style.left):Number(menu?.dataset.v236X))||runtime.lastPointer.x;
 const y=(overflow&&menu?Number.parseFloat(menu.style.top):Number(menu?.dataset.v236Y))||runtime.lastPointer.y;
 useLayoutEffect(()=>{
  const el=panel.current;if(!el||!templateMenu)return;
  const place=()=>{el.style.top=Math.max(8,Math.min(innerHeight-el.getBoundingClientRect().height-8,y))+'px';};
  place();
  const observer=new ResizeObserver(place);observer.observe(el);
  window.addEventListener('resize',place);
  return ()=>{observer.disconnect();window.removeEventListener('resize',place);};
 },[menu,templateMenu,y]);
 if(!menu)return null;
 const buttons=[...menu.querySelectorAll<HTMLButtonElement>('button')].filter(button=>!button.hidden);
 const objectShortcuts:Readonly<Record<string,{en:string;fa:string;keys:string}>>={
  'clipboard-copy':{en:'Copy',fa:'کپی',keys:'Ctrl+C'},
  'clipboard-cut':{en:'Cut',fa:'برش',keys:'Ctrl+X'},
  'clipboard-paste':{en:'Paste',fa:'چسباندن',keys:'Ctrl+V'},
 };
 const label=(button:HTMLButtonElement)=>{
  const shortcut=menu.id==='v137-menu'?objectShortcuts[button.dataset.v13Action||'']:undefined;
  if(!shortcut)return t(commandLabel(button));
  return <span style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
   <span>{isEnglish()?shortcut.en:shortcut.fa}</span>
   <kbd dir="ltr" aria-hidden="true" style={{fontSize:'0.83em',whiteSpace:'nowrap'}}>{shortcut.keys}</kbd>
  </span>;
 };

 return <div ref={panel} data-pb-visible-control="" className="pb-context-menu" data-pb-template-overflow={overflow||undefined} style={{left:Math.max(8,Math.min(innerWidth-272,x)),top:Math.max(8,Math.min(innerHeight-80,y))}}><Menu selectable={false} items={buttons.map((button,index)=>({key:String(index),label:label(button),disabled:button.disabled,danger:/danger/.test(button.className)}))} onClick={({key})=>runtime.fire(buttons[Number(key)],'click')}/></div>;
}
