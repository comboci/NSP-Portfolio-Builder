import {t,officeText,isEnglish} from './language';
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {Alert,AutoComplete,Button,Empty,Form,Input,Modal,Select,Segmented,Space,Table,Tag,Typography} from 'antd';
import {DeleteOutlined,EditOutlined,ExpandOutlined,PlusOutlined,ReloadOutlined,SearchOutlined} from '@ant-design/icons';
import type {Condition,Entity,Filter,Group,Query,Schema,ScopeToken,Selection} from './contracts';
import type {PortfolioRuntime} from './runtime';

const copy=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const isGroup=(filter:Filter):filter is Group=>'children' in filter;
const count=(filter:Filter|null):number=>filter?isGroup(filter)?filter.children.reduce((sum,n)=>sum+count(n),0):1:0;
const queryLogicLabel=(logic:'and'|'or')=>t(logic==='and'?'همه (AND)':'یکی (OR)');
const entities:Record<Entity,string>={projects:'پروژه‌ها',persons:'اشخاص',companies:'شرکت‌ها'};
const projectFields=['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','executedSystems'];
const fallbackFields=new Set(['portfolioExportName','description','website']);
function newQuery(existing:Query[]):Query{let i=1;const names=new Set(existing.map(q=>q.name.trim().toLocaleLowerCase()));while(names.has(('Profile '+i).toLocaleLowerCase()))i++;return {id:'',revision:'draft',name:'Profile '+i,entity:'projects',filter:null,sort:'id',descending:false,selections:[{entity:'projects',filter:null,sort:'id',descending:false,fields:null}],relationMode:'separate',relationLogic:'and'};}
function updatePart(query:Query,entity:Entity,change:(part:Selection)=>void):Query{
 const next=copy(query),parts=next.selections||[{entity:next.entity,filter:next.filter,sort:next.sort,descending:next.descending}];
 const part=parts.find(p=>p.entity===entity)!;change(part);if(next.selections)next.selections=parts;
 const primary=parts.find(p=>p.entity==='projects')||parts[0];Object.assign(next,{entity:primary.entity,filter:primary.filter,sort:primary.sort,descending:primary.descending});return next;
}
// The eligibility predicate is enforced by the server, not a user-visible
// condition. Hide only a redundant, positive top-level conjunct; retain all
// other legacy predicates exactly, including nested OR conditions.
const portfolioFlag=(f:Filter):boolean=>!isGroup(f)&&f.field==='useInPortfolio'&&f.operator==='eq'&&f.value===true;
function visibleFilter(filter:Filter|null):Filter|null{
 if(!filter||portfolioFlag(filter))return null;
 if(!isGroup(filter)||filter.logic!=='and')return filter;
 const children=filter.children.filter(f=>!portfolioFlag(f));
 if(children.length===filter.children.length)return filter;
 if(!children.length)return null;
 return children.length===1&&isGroup(children[0])?children[0]:{logic:'and',children};
}
function editableQuery(input:Query):Query{
 const q=copy(input);
 return (q.selections||[q]).some(p=>p.entity==='projects')?updatePart(q,'projects',p=>{p.filter=visibleFilter(p.filter);}):q;
}
const storedProjectFields=projectFields.map(f=>f==='executedSystems'?'systemId':f);
const technicalFields=new Set(['id','countryId','provinceId','cityId','countryCode','useInPortfolio']);
function executableQuery(input:Query):Query{
 const q=copy(input);
 const parts=q.selections||[{entity:q.entity,filter:q.filter,sort:q.sort,descending:q.descending}];
 for(const part of parts){
  if(part.filter&&isGroup(part.filter)&&!part.filter.children.length)part.filter=null;
  if(part.entity!=='projects')continue;
  const flag:Condition={field:'useInPortfolio',operator:'eq',value:true};
  const f=part.filter;
  if(!f)part.filter=flag;
  else if(isGroup(f)&&f.logic==='and'){
   if(!f.children.some(portfolioFlag))part.filter={logic:'and',children:[flag,...f.children]};
  }else if(!portfolioFlag(f))part.filter={logic:'and',children:[flag,f]};
  (part as Selection).fields=storedProjectFields.slice();
 }
 const primary=parts.find(p=>p.entity==='projects')||parts[0];
 Object.assign(q,{entity:primary.entity,filter:primary.filter,sort:primary.sort,descending:primary.descending});
 if(q.selections||parts.some(p=>p.entity==='projects')){
  q.selections=parts;q.relationMode=q.relationMode||'separate';q.relationLogic=q.relationLogic||'and';
 }
 return q;
}
function filterDraft(node:Filter):unknown{return isGroup(node)?{...node,children:node.children.map(filterDraft)}:{...node,value:node.operator==='in'?(node.value as unknown[]).map(String).join('\n'):node.value==null?'':String(node.value)};}
function groupAt(root:Filter|null,path:number[]):Group{
 if(!root||!isGroup(root))throw Error('گروه شرط معتبر نیست.');let group=root;
 for(const index of path){const node=group.children[index];if(!node||!isGroup(node))throw Error('گروه شرط تغییر کرده است.');group=node;}return group;
}
interface Composer {field:string;operator:string;value:string;path:number[];edit:number|null;newGroup?:boolean}
const blank=():Composer=>({field:'',operator:'eq',value:'',path:[],edit:null});

export function QueryBuilder({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const service=runtime.query,[search,setSearch]=useState(''),[editing,setEditing]=useState<{query:Query;readOnly:boolean;token:ScopeToken}|null>(null);
 const [error,setError]=useState(''),[migrationBusy,setMigrationBusy]=useState(false);
 const queryOpener=useRef<HTMLButtonElement|null>(null);
 const [deleteTarget,setDeleteTarget]=useState<{query:Query;token:ScopeToken}|null>(null),[deletePending,setDeletePending]=useState(false);
 const deleteOpener=useRef<HTMLButtonElement|null>(null),deleteCancel=useRef<HTMLButtonElement>(null),newQueryButton=useRef<HTMLButtonElement>(null),deleteBusy=useRef(false);
 useLayoutEffect(()=>{
  if(deleteTarget)return;
  const trigger=deleteOpener.current;deleteOpener.current=null;
  if(!trigger)return;
  requestAnimationFrame(()=>{
   const candidate=trigger.isConnected&&!trigger.disabled&&trigger.getClientRects().length?trigger:newQueryButton.current;
   if(!candidate?.isConnected||candidate.disabled||!candidate.getClientRects().length)return;
   const root=candidate.getRootNode();
   const active=root instanceof ShadowRoot?root.activeElement:candidate.ownerDocument.activeElement,outer=candidate.ownerDocument.activeElement;
   if((!active||active===candidate.ownerDocument.body)&&(!outer||outer===candidate.ownerDocument.body||root instanceof ShadowRoot&&outer===root.host))
    candidate.focus({preventScroll:true});
  });
 },[deleteTarget]);

 useLayoutEffect(()=>{
  if(editing)return;
  const trigger=queryOpener.current;queryOpener.current=null;
  if(!trigger?.isConnected||trigger.disabled||!trigger.getClientRects().length)return;
  const root=trigger.getRootNode();
  // The dialog lives in a ShadowRoot; the default Ant focus restoration
  // reads the outer document. Only reclaim focus if it was actually lost.
  const active=root instanceof ShadowRoot?root.activeElement:trigger.ownerDocument.activeElement;
  const outer=trigger.ownerDocument.activeElement;
  if((!active||active===trigger.ownerDocument.body)&&
     (!outer||outer===trigger.ownerDocument.body||root instanceof ShadowRoot&&outer===root.host))
   trigger.focus({preventScroll:true});
 },[editing]);
 const writable=runtime.services.permissions?.canWrite?.()!==false;
 const allQueries=service.list(),rows=allQueries.filter(q=>q.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const conditionCountFormat=new Intl.NumberFormat(isEnglish()?'en':'fa');
 async function retryMigration(){if(migrationBusy||!writable)return;setMigrationBusy(true);setError('');try{const result=await service.migrate();if(!result.ok)throw Error(result.message||'انتقال کوئری‌ها تأیید نشد.');runtime.changed();}catch(e){setError((e as Error).message);}finally{setMigrationBusy(false);}}
 const open=(query:Query,readOnly:boolean,trigger:HTMLElement)=>{queryOpener.current=trigger instanceof HTMLButtonElement?trigger:null;setError('');setEditing({query:copy(query),readOnly,token:service.token()});};
 function requestDelete(query:Query,trigger:HTMLElement){
  if(!writable||migrationBusy||deleteBusy.current||deleteTarget)return;
  deleteOpener.current=trigger instanceof HTMLButtonElement?trigger:null;setError('');setDeleteTarget({query:copy(query),token:service.token()});
 }
 function cancelDelete(){if(!deleteBusy.current)setDeleteTarget(null);}
 async function remove(){
  if(!deleteTarget||deleteBusy.current)return;
  const {query,token}=deleteTarget;
  if(runtime.services.permissions?.canWrite?.()===false||!service.current(token)){setError(t('کوئری تغییر کرده است؛ حذف انجام نشد.'));setDeleteTarget(null);return;}
  deleteBusy.current=true;setDeletePending(true);
  try{await service.remove(query,token);runtime.changed();}
  catch(e){setError((e as Error).message);}
  finally{deleteBusy.current=false;setDeletePending(false);setDeleteTarget(null);}
 }
 return <>
  <div className="pb-page-title"><Typography.Title level={2}>{t('کوئری‌ها')}</Typography.Title><Button ref={newQueryButton} type="primary" icon={<PlusOutlined aria-hidden="true"/>} aria-label={t('کوئری جدید')} disabled={!writable||migrationBusy} onClick={e=>open(newQuery(allQueries),false,e.currentTarget)}>{t('کوئری جدید')}</Button></div>
  <Input.Search aria-label={t('جست‌وجوی کوئری')} enterButton={<Button aria-label={t('جست‌وجوی کوئری')} icon={<SearchOutlined aria-hidden="true"/>}/>} allowClear placeholder={t('جست‌وجوی نام کوئری')} value={search} onChange={event=>setSearch(event.target.value)} className="pb-search"/>
  {error&&<Alert type="error" showIcon message={officeText(error)}/>}
  {service.legacyCount()>0&&<Alert type="warning" showIcon message={t('کوئری‌های قدیمی هنوز به فهرست مشترک منتقل نشده‌اند؛ اطلاعات اصلی حفظ شده‌اند.')} action={<Button size="small" disabled={!writable||!!editing} loading={migrationBusy} onClick={()=>void retryMigration()}>{t('تلاش مجدد')}</Button>}/>}
  <Table size="small" rowKey="id" dataSource={rows} scroll={{x:'max-content'}} pagination={{pageSize:15,showSizeChanger:true}} locale={{emptyText:<Empty description={t(allQueries.length&&search.trim()?'هیچ کوئری با جست‌وجو مطابقت ندارد.':'کوئری ذخیره‌شده‌ای وجود ندارد.')}/>}} columns={[
   {title:t('نام کوئری'),dataIndex:'name'},
   {title:t('تعداد شرط'),render:(_value,q)=>conditionCountFormat.format(service.parts(q).reduce((sum,p)=>sum+count(p.entity==='projects'?visibleFilter(p.filter):p.filter),0))},
   {title:t('عملیات'),key:'actions',render:(_value,q)=><Space wrap><Button icon={<SearchOutlined aria-hidden="true"/>} aria-label={t('پیش‌نمایش')} onClick={e=>open(q,true,e.currentTarget)}>{t('پیش‌نمایش')}</Button><Button disabled={!writable||migrationBusy} icon={<EditOutlined aria-hidden="true"/>} aria-label={t('ویرایش')} onClick={e=>open(q,false,e.currentTarget)}>{t('ویرایش')}</Button><Button disabled={!writable||migrationBusy||!!deleteTarget} danger icon={<DeleteOutlined aria-hidden="true"/>} aria-label={t('حذف')} onClick={e=>requestDelete(q,e.currentTarget)}>{t('حذف')}</Button></Space>}
  ]}/>
  {deleteTarget&&<Modal open centered closable={false} keyboard={!deletePending} maskClosable={false} transitionName="" maskTransitionName="" focusTriggerAfterClose={false}
    afterOpenChange={opened=>{if(opened)deleteCancel.current?.focus({preventScroll:true});}} getContainer={()=>runtime.portals}
    title={t('حذف کوئری')} onCancel={cancelDelete} footer={[
      <Button key="cancel" ref={deleteCancel} autoFocus disabled={deletePending} onClick={cancelDelete}>{t('انصراف')}</Button>,
      <Button key="delete" danger type="primary" loading={deletePending} disabled={!writable||deletePending} onClick={()=>void remove()}>{t('حذف')}</Button>,
    ]}><Typography.Paragraph>{isEnglish()?'Delete “'+deleteTarget.query.name+'”?':'کوئری «'+deleteTarget.query.name+'» حذف شود؟'}</Typography.Paragraph><Typography.Paragraph>{t('کوئری متصل به Hotel Context حذف نخواهد شد.')}</Typography.Paragraph></Modal>}
  {editing&&<QueryEditor key={editing.query.id||'new'} runtime={runtime} initial={editing.query} readOnly={editing.readOnly} token={editing.token} close={()=>{setEditing(null);runtime.navigationBlocked=false;runtime.changed();}}/>}
 </>;
}

function QueryEditor({runtime,initial,readOnly,token,close}:{runtime:PortfolioRuntime;initial:Query;readOnly:boolean;token:ScopeToken;close:()=>void}){
 const service=runtime.query,[query,setQuery]=useState(()=>editableQuery(initial)),[schemas,setSchemas]=useState<Partial<Record<Entity,Schema>>>({});
 const [connection,setConnection]=useState<string|null>(null),[statuses,setStatuses]=useState<Partial<Record<Entity,string>>>({});
 const [previewPending,setPreviewPending]=useState(false);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[maximized,setMaximized]=useState(false);
 const [composers,setComposers]=useState<Partial<Record<Entity,Composer>>>({}),[composerErrors,setComposerErrors]=useState<Partial<Record<Entity,string>>>({});
 const [results,setResults]=useState<Awaited<ReturnType<typeof service.preview>>|null>(null),[page,setPage]=useState(1);
 const serial=useRef(0),controller=useRef<AbortController|null>(null),saved=useRef(editableQuery(initial)),busyRef=useRef(false);
 const signature=JSON.stringify(query),pending=Object.values(composers).some(c=>c?.field||c?.value||c?.newGroup);
 const [conditionDelete,setConditionDelete]=useState<{entity:Entity;path:number[];index:number;group:boolean;signature:string}|null>(null);
 const [discardRequest,setDiscardRequest]=useState<string|null>(null);
 const discardCancel=useRef<HTMLButtonElement>(null),discardOpener=useRef<HTMLElement|null>(null);
 useLayoutEffect(()=>{
  if(discardRequest!==null)return;
  const trigger=discardOpener.current;discardOpener.current=null;
  if(!trigger?.isConnected||!trigger.getClientRects().length||trigger.matches(':disabled'))return;
  requestAnimationFrame(()=>{
   const root=trigger.getRootNode(),active=root instanceof ShadowRoot?root.activeElement:trigger.ownerDocument.activeElement,outer=trigger.ownerDocument.activeElement;
   if(trigger.isConnected&&(!active||active===trigger.ownerDocument.body)&&(!outer||outer===trigger.ownerDocument.body||root instanceof ShadowRoot&&outer===root.host))
    trigger.focus({preventScroll:true});
  });
 },[discardRequest]);

 const conditionCancel=useRef<HTMLButtonElement>(null),conditionOpener=useRef<HTMLElement|null>(null);
 useLayoutEffect(()=>{
  if(conditionDelete)return;
  const trigger=conditionOpener.current;conditionOpener.current=null;
  if(!trigger)return;
  requestAnimationFrame(()=>{
   const fallback=runtime.portals.querySelector<HTMLInputElement>('.pb-query-dialog input:not(:disabled)');
   const candidate=trigger.isConnected&&trigger.getClientRects().length&&!trigger.matches(':disabled')?trigger:fallback;
   if(!candidate?.isConnected||!candidate.getClientRects().length)return;
   const root=candidate.getRootNode(),active=root instanceof ShadowRoot?root.activeElement:candidate.ownerDocument.activeElement,outer=candidate.ownerDocument.activeElement;
   if((!active||active===candidate.ownerDocument.body)&&(!outer||outer===candidate.ownerDocument.body||root instanceof ShadowRoot&&outer===root.host))
    candidate.focus({preventScroll:true});
  });
 },[conditionDelete,runtime]);

 const dirty=!readOnly&&(signature!==JSON.stringify(saved.current)||pending);
 const valid=()=>service.current(token);
 useEffect(()=>{runtime.navigationBlocked=true;return()=>{runtime.navigationBlocked=false;};},[runtime]);
 useEffect(()=>()=>{serial.current++;controller.current?.abort();},[]);
 const parts=service.parts(query);
 const english=isEnglish(),groupCountFormat=new Intl.NumberFormat(english?'en':'fa');
 const starLabel=(value:unknown,label:string)=>label===String(value)&&/^[1-5]$/.test(label)?groupCountFormat.format(Number(value)):label;
 const known=parts.every(p=>schemas[p.entity]?.connectionId===connection);
 function change(next:Query){setQuery(next);setResults(null);setError('');}
 async function connect(){
  const epoch=++serial.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;setLoading(true);setError('');setResults(null);
  try{
   const source=await service.check();if(!valid()||epoch!==serial.current||abort.signal.aborted)return;
   const loaded=await Promise.allSettled(parts.map(p=>service.schema(p.entity,source,abort.signal)));
   if(await service.check()!==source)throw Error('اتصال Office تغییر کرده است؛ دوباره متصل شوید.');
   if(!valid()||epoch!==serial.current||abort.signal.aborted)return;
   const next:Partial<Record<Entity,Schema>>={},messages:Partial<Record<Entity,string>>={};
   loaded.forEach((result,index)=>{const entity=parts[index].entity;if(result.status==='fulfilled'){next[entity]=result.value;messages[entity]='متصل';}else messages[entity]=(result.reason as Error)?.message||'در دسترس نیست';});
   setSchemas(next);setStatuses(messages);setConnection(source);
  }catch(e){if(epoch===serial.current&&!abort.signal.aborted){setSchemas({});setConnection(null);setError((e as Error).message);}}
  finally{if(epoch===serial.current)setLoading(false);}
 }
 useEffect(()=>{void connect();},[]);
 function validate(){
  if(!valid())throw Error('پروژه تغییر کرده است؛ پیش‌نویس این پنجره حفظ شد.');
  if(!query.name.trim())throw Error('نام کوئری را وارد کنید.');
  if(!known||!connection)throw Error('schema همهٔ موجودیت‌های مورد استفاده باید تأیید شود.');
  if(query.relationMode==='related'&&schemas.projects?.supportsRelated!==true)throw Error('این کوئری به اتصال مرتبط نیاز دارد؛ Office آن را پشتیبانی نمی‌کند. تعریف یا شروط حذف نشده‌اند.');
  const prepared=executableQuery(query);
  for(const part of service.parts(prepared)){
   const schema=schemas[part.entity]!;
   if(!schema.fields.some(f=>f.name===part.sort&&f.sortable))throw Error(entities[part.entity]+': فیلد مرتب‌سازی موجود نیست: '+part.sort);
   const visit=(filter:Filter|null)=>{
    if(!filter)return;if(isGroup(filter)){filter.children.forEach(visit);return;}
    const field=schema.fields.find(f=>f.name===filter.field);
    if(!field)throw Error(entities[part.entity]+': فیلد شرط موجود نیست: '+filter.field);
    if(!field.operators.includes(filter.operator))throw Error('عملگر '+filter.operator+' برای '+filter.field+' در دسترس نیست.');
   };visit(part.filter);
   if(part.filter)service.compile(filterDraft(part.filter),schema.fields,true);
   if(part.fields?.some(field=>!schema.fields.some(f=>f.name===field)&&!fallbackFields.has(field)))throw Error('وابستگی نمایشی کوئری در Office موجود نیست.');
  }
  return prepared;
 }
 async function preview(nextPage=1){
  if(busyRef.current)return;busyRef.current=true;setBusy(true);setPreviewPending(true);setError('');setResults(null);
  const epoch=++serial.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;
  try{const prepared=validate();const response=await service.preview(prepared,nextPage,connection!,abort.signal,token);if(epoch===serial.current&&valid()&&!abort.signal.aborted){setPage(nextPage);setResults(response);}}
  catch(e){if(epoch===serial.current&&!abort.signal.aborted)setError((e as Error).message);}
  finally{busyRef.current=false;setPreviewPending(false);if(epoch===serial.current)setBusy(false);}
 }
 const autoPreview=useRef(false);
 useEffect(()=>{if(readOnly&&known&&connection&&!autoPreview.current&&!loading){autoPreview.current=true;void preview(1);}},[known,connection,loading]);
 async function save(){
  if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');
  try{const prepared=validate();const next=await service.save(prepared,connection!,initial.id?initial.revision:null,token);saved.current=next;setQuery(next);runtime.navigationBlocked=false;close();}
  catch(e){setError((e as Error).message);}
  finally{busyRef.current=false;setBusy(false);}
 }
 const setComposer=(entity:Entity,value:Composer)=>setComposers(before=>({...before,[entity]:value}));
 function commit(entity:Entity){
  if(busyRef.current||loading||!known||readOnly)return;
  const composer=composers[entity]||blank();
  try{
   const condition=service.compile({field:composer.field,operator:composer.operator,value:composer.value},schemas[entity]!.fields) as Condition;
   const next=updatePart(query,entity,part=>{
    if(!part.filter)part.filter={logic:'and',children:[]};else if(!isGroup(part.filter))part.filter={logic:'and',children:[part.filter]};
    const group=groupAt(part.filter,composer.path);
    if(composer.newGroup)group.children.push({logic:'and',children:[condition]});
    else if(composer.edit!==null){if(!group.children[composer.edit]||isGroup(group.children[composer.edit]))throw Error('ردیف شرط تغییر کرده است.');group.children[composer.edit]=condition;}
    else group.children.push(condition);
   });
   const effective=service.parts(executableQuery(next)).find(p=>p.entity===entity)?.filter;
   if(effective)service.compile(filterDraft(effective),schemas[entity]!.fields,true);
   change(next);setComposer(entity,blank());setComposerErrors(before=>({...before,[entity]:''}));
  }catch(e){setComposerErrors(before=>({...before,[entity]:(e as Error).message}));}
 }
 function remove(entity:Entity,path:number[],index:number){
  const next=updatePart(query,entity,part=>{
   if(part.filter&&!isGroup(part.filter))part.filter={logic:'and',children:[part.filter]};
   const group=groupAt(part.filter,path);group.children.splice(index,1);
   function clean(node:Filter|null):Filter|null{if(!node||!isGroup(node))return node;node.children=node.children.map(clean).filter((x):x is Filter=>x!==null);return node.children.length?node:null;}
   part.filter=clean(part.filter);
  });change(next);setComposer(entity,blank());
 }
 function requestConditionDelete(entity:Entity,path:number[],index:number,filter:Filter,trigger:HTMLElement){
  if(readOnly||busyRef.current||!valid()||conditionDelete)return;
  conditionOpener.current=trigger;setConditionDelete({entity,path:[...path],index,group:isGroup(filter),signature});
 }
 function confirmConditionDelete(){
  if(!conditionDelete)return;
  const target=conditionDelete;setConditionDelete(null);
  if(readOnly||busyRef.current||!valid()||target.signature!==signature){setError('ردیف شرط تغییر کرده است.');return;}
  try{remove(target.entity,target.path,target.index);}catch(e){setError((e as Error).message);}
 }
 function drawGroup(entity:Entity,root:Filter|null,path:number[]=[]):ReactNode{
  const group:Group=root&&isGroup(root)?root:{logic:'and',children:root?[root]:[]};
  return <section className="pb-condition-group" key={path.join('.')}>
   <Space wrap><Segmented aria-label={t('ترکیب شروط')} options={[{label:queryLogicLabel('and'),value:'and'},{label:queryLogicLabel('or'),value:'or'}]} disabled={readOnly||busy} value={group.logic} onChange={logic=>change(updatePart(query,entity,part=>{if(!part.filter||!isGroup(part.filter))part.filter={logic:logic as 'and'|'or',children:part.filter?[part.filter]:[]};else groupAt(part.filter,path).logic=logic as 'and'|'or';}))}/>
    {!readOnly&&path.length>0&&<Button size="small" disabled={busy||loading} onClick={()=>setComposer(entity,{...blank(),path})}>{t('افزودن شرط به این گروه')}</Button>}
    {!readOnly&&path.length<2&&<Button size="small" disabled={busy||loading} onClick={()=>setComposer(entity,{...blank(),path,newGroup:true})}>{t('گروه جدید')}</Button>}
   </Space>
   <Table size="small" pagination={false} rowKey="index" locale={{emptyText:t('هنوز شرطی اضافه نشده است.')}} dataSource={group.children.map((filter,index)=>({filter,index}))} columns={[
    {title:t('فیلد'),render:(_v,row)=>isGroup(row.filter)?t('گروه شرط'):t(service.labels[row.filter.field]||row.filter.field)},
    {title:t('عملگر'),render:(_v,row)=>isGroup(row.filter)?queryLogicLabel(row.filter.logic):t(service.operators[row.filter.operator]||row.filter.operator)},
    {title:t('مقدار'),render:(_v,row)=>{if(isGroup(row.filter)){const total=count(row.filter);return groupCountFormat.format(total)+(english?(total===1?' condition':' conditions'):' شرط');}const f=row.filter,data=schemas[entity];const label=(v:unknown)=>{const shown=data?.options?.[f.field]?.items.find(o=>String(o.value)===String(v))?.label||(f.field==='systemId'?data?.systemOptions?.find(o=>String(o.id)===String(v))?.name:undefined)||String(v??'—');return f.field==='hotelStars'?starLabel(v,shown):shown;};return Array.isArray(f.value)?f.value.map(label).join(t('، ')):label(f.value);}},
    ...(!readOnly?[{title:t('عملیات'),key:'actions',render:(_v:unknown,row:{filter:Filter;index:number})=><Space><Button size="small" disabled={busy||isGroup(row.filter)} icon={<EditOutlined aria-hidden="true"/>} onClick={()=>{if(isGroup(row.filter))return;const f=row.filter;setComposer(entity,{path,edit:row.index,field:f.field,operator:f.operator,value:Array.isArray(f.value)?f.value.map(String).join('\n'):f.value==null?'':String(f.value)});}}>{t('ویرایش')}</Button><Button size="small" disabled={busy||!!conditionDelete} danger aria-label={t(isGroup(row.filter)?'حذف گروه شرط':'حذف شرط')} icon={<DeleteOutlined aria-hidden="true"/>} onClick={e=>requestConditionDelete(entity,path,row.index,row.filter,e.currentTarget)}/></Space>}]:[])
   ]}/>
   {group.children.map((filter,index)=>isGroup(filter)?drawGroup(entity,filter,[...path,index]):null)}
  </section>;
 }
 function requestClose(trigger:HTMLElement){
  if(busyRef.current&&!readOnly)return;
  if(!dirty){close();return;}
  discardOpener.current=trigger;setDiscardRequest(JSON.stringify([query,composers]));
 }
 function confirmDiscard(){
  if(discardRequest===null||busyRef.current)return;
  if(discardRequest!==JSON.stringify([query,composers])){setDiscardRequest(null);return;}
  discardOpener.current=null;setDiscardRequest(null);close();
 }
 const cancel=<Button disabled={busy&&!readOnly} onClick={e=>requestClose(e.currentTarget)}>{t('انصراف')}</Button>;
 // rc-dialog checks outer document focus after its entrance animation.
 // In this shadow-hosted editor that can take focus from an active field.
 return <><Modal open centered transitionName="" width={maximized?'100vw':1280} getContainer={()=>runtime.portals} closable={false} keyboard={false} maskClosable={false} focusTriggerAfterClose={false} destroyOnClose className={'pb-query-dialog '+(maximized?'pb-maximized':'')}
  title={<div className="pb-page-title"><span>{readOnly?t('پیش‌نمایش کوئری ذخیره‌شده'):initial.id?t('ویرایش کوئری'):t('کوئری جدید')}</span><Button icon={<ExpandOutlined aria-hidden="true"/>} onClick={()=>setMaximized(!maximized)} aria-label={t('تغییر اندازهٔ ویرایشگر')}/></div>}
  styles={{body:{overflow:'auto',maxHeight:maximized?'calc(100dvh - 154px)':'calc(90dvh - 154px)'}}}
  footer={<Space wrap>{cancel}<Button loading={busy} disabled={loading||!known} onClick={()=>preview(1)}>{t('پیش‌نمایش')}</Button>{!readOnly&&<Button type="primary" loading={busy} disabled={loading||!known} onClick={()=>void save()}>{t('ذخیره کوئری')}</Button>}</Space>}>
  <div className="pb-query-heading"><Form.Item label={t('نام کوئری')} validateStatus={!query.name.trim()?'warning':undefined}><Input aria-label={t('نام کوئری')} value={query.name} maxLength={100} readOnly={readOnly} disabled={busy} onChange={e=>change({...query,name:e.target.value})}/></Form.Item><div className="pb-connection-state">{parts.map(p=><Tag key={p.entity} color={schemas[p.entity]?'success':'error'}>{t(entities[p.entity])}: {officeText(statuses[p.entity]||'در حال اتصال')}</Tag>)}</div><Button icon={<ReloadOutlined aria-hidden="true"/>} loading={loading} disabled={busy} onClick={()=>void connect()}>{t('اتصال مجدد')}</Button></div>
  {error&&<Alert type="error" showIcon message={officeText(error)}/>}
  {query.relationMode==='related'&&schemas.projects?.supportsRelated!==true&&<Alert type="warning" showIcon message={t('این تعریف ذخیره‌شده به ارتباط موجودیت‌ها نیاز دارد. Office این قابلیت را ارائه نمی‌کند؛ هیچ شرط یا ارتباطی حذف نشده است.')}/>}
  {parts.map(part=>{
   const schema=schemas[part.entity],composer=composers[part.entity]||blank(),field=schema?.fields.find(f=>f.name===composer.field);
   let options=schema?.options?.[composer.field]?.items;
   if(!options&&field?.type==='system'&&schema?.systemOptions?.length)options=schema.systemOptions.map(s=>({value:s.id,label:s.name||s.code||s.id}));
   if(!options&&composer.field==='hotelStars')options=[1,2,3,4,5].map(value=>({value,label:String(value)}));
   const partial=schema?.options?.[composer.field]?.complete===false||field?.type==='system'&&!schema?.options?.[composer.field];
   const geography=['country','province','city'].includes(composer.field);
   const choices=schema?.fields.filter(f=>!technicalFields.has(f.name)||composer.edit!==null&&f.name===composer.field).map(f=>({value:f.name,label:t(service.labels[f.name]||f.name)}));
   const sortFields=schema?.fields.filter(f=>f.sortable&&f.name!=='systemId'&&f.name!=='useInPortfolio').map(f=>({value:f.name,label:t(service.labels[f.name]||f.name)}))||[];
   const selectOptions=(options||[]).map(o=>({value:String(o.value),label:composer.field==='hotelStars'?starLabel(o.value,o.label):o.label}));
   for(const v of composer.value.split('\n').filter(Boolean))if(!selectOptions.some(o=>o.value===v))selectOptions.push({value:v,label:v});
   const set=(change:Partial<Composer>)=>{setComposer(part.entity,{...composer,...change});setComposerErrors(before=>({...before,[part.entity]:''}));};
   const nullOperator=['isNull','isNotNull'].includes(composer.operator),multiple=composer.operator==='in';
   // rc-select closes its suggestions on Escape but its native search input can
   // also clear the draft. Prevent only that default, not popup or IME handling.
   return <section className="pb-query-part" key={part.entity}>
    {parts.length>1&&<Typography.Title level={5}>{t(entities[part.entity])}</Typography.Title>}
    {schema?.missingOptionalFields?.length?<Alert type="info" showIcon message={t('فیلد نمایشی اختیاری موجود نیست: ')+schema.missingOptionalFields.join(t('، '))} description={t('نام نمایشی از portfolioExportName سپس propertyName سپس projectName خوانده می‌شود؛ توضیح و وب‌سایت ناموجود خالی نمایش داده می‌شوند. تعریف اصلی حفظ می‌شود.')}/>:null}
    {schema?.optionsWarning&&<Alert type="warning" showIcon message={t(schema.optionsWarning)}/>}
    {schema&&!Object.keys(schema.options||{}).length&&<Typography.Text type="secondary">{t('فهرست کامل گزینه‌ها ارائه نشده است؛ برای فیلدهای بدون فهرست، مقدار معتبر را دستی وارد کنید.')}</Typography.Text>}
    {!readOnly&&<div className="pb-condition-composer">
     <Form.Item label={t('فیلد')}><Select aria-label={t('فیلد')} showSearch optionFilterProp="label" placeholder={t('انتخاب فیلد')} disabled={busy||!schema} value={composer.field||undefined} options={choices} onChange={value=>{const f=schema?.fields.find(f=>f.name===value);set({field:value,operator:f?.operators.includes('contains')?'contains':f?.operators[0]||'eq',value:''});}}/></Form.Item>
     <Form.Item label={t('عملگر')}><Select aria-label={t('عملگر')} placeholder={t('عملگر')} disabled={busy||!field} value={field?composer.operator:undefined} options={field?.operators.map(op=>({value:op,label:t(service.operators[op]||op)}))} onChange={operator=>set({operator,value:''})}/></Form.Item>
     <Form.Item label={t('مقدار')} validateStatus={composerErrors[part.entity]?'error':undefined} help={officeText(composerErrors[part.entity]||'')}>
      {nullOperator?<Typography.Text type="secondary">{t('بدون مقدار')}</Typography.Text>:field?.type==='boolean'?<Select disabled={busy||loading} value={composer.value||undefined} options={[{value:'true',label:t('بله')},{value:'false',label:t('خیر')}]} onChange={value=>set({value})}/>:!multiple&&((geography&&(!options?.length||partial||['contains','startsWith'].includes(composer.operator)))||(partial&&options?.length))?<AutoComplete aria-label={t('مقدار شرط')} onInputKeyDown={event=>{if(event.key==='Escape'&&!event.nativeEvent.isComposing&&event.keyCode!==229)event.preventDefault();}} disabled={busy||loading} value={composer.value} options={selectOptions} filterOption={(term,option)=>String(option?.label??option?.value??'').toLocaleLowerCase().includes(term.toLocaleLowerCase())} onChange={value=>set({value})} placeholder={t('تایپ یا انتخاب مقدار')}/>:options?.length&&['eq','ne','in'].includes(composer.operator)?<Select aria-label={t('مقدار شرط')} showSearch optionFilterProp="label" mode={multiple?(partial?'tags':'multiple'):undefined} disabled={busy||loading} value={multiple?composer.value.split('\n').filter(Boolean):composer.value||undefined} options={selectOptions} onChange={value=>set({value:Array.isArray(value)?value.join('\n'):value})}/>:multiple?<Input.TextArea disabled={busy||loading||!field} value={composer.value} rows={2} placeholder={t('هر مقدار در یک خط؛ حداکثر ۲۰ مقدار')} onChange={e=>set({value:e.target.value})}/>:<Input disabled={busy||loading||!field} value={composer.value} inputMode={field?.type==='integer'||field?.type==='system'?'numeric':'text'} placeholder={field?.type==='system'?t('شناسه سیستم'):t('مقدار شرط')} maxLength={300} onChange={e=>set({value:e.target.value})}/>}
     </Form.Item><Space><Button type="primary" disabled={busy||loading||!field} icon={<PlusOutlined aria-hidden="true"/>} onClick={()=>commit(part.entity)}>{composer.newGroup?t('افزودن گروه با شرط'):composer.edit===null?t('افزودن شرط'):t('ثبت ویرایش شرط')}</Button>{(composer.edit!==null||composer.newGroup||composer.path.length>0)&&<Button disabled={busy||loading} onClick={()=>{setComposer(part.entity,blank());setComposerErrors(before=>({...before,[part.entity]:''}));}}>{t('انصراف')}</Button>}</Space>
    </div>}
    <Space wrap className="pb-query-sort">
     <Form.Item label={t('فیلد مرتب‌سازی')}><Select aria-label={t('فیلد مرتب‌سازی')} showSearch optionFilterProp="label" value={part.sort} options={sortFields} disabled={readOnly||busy||loading||!known} onChange={value=>change(updatePart(query,part.entity,p=>{p.sort=value;}))}/></Form.Item>
     <Form.Item label={t('جهت مرتب‌سازی')}><Select aria-label={t('جهت مرتب‌سازی')} value={part.descending?'desc':'asc'} options={[{value:'asc',label:t('صعودی')},{value:'desc',label:t('نزولی')}]} disabled={readOnly||busy||loading||!known} onChange={value=>change(updatePart(query,part.entity,p=>{p.descending=value==='desc';}))}/></Form.Item>
    </Space>
    {drawGroup(part.entity,part.filter)}
   </section>;
  })}
  {!readOnly&&<Typography.Paragraph type="secondary">{t('فقط شرط‌های ثبت‌شده در جدول اعمال می‌شوند.')}</Typography.Paragraph>}
  {previewPending&&<Alert type="info" showIcon role="status" message={t('در حال دریافت پیش‌نمایش…')}/>}
  {results&&<section aria-label={t('نتیجه پیش‌نمایش')}>{results.map(result=>{
   const fields=result.entity==='projects'?projectFields:(service.parts(query).find(p=>p.entity===result.entity)?.fields||Object.keys(result.items[0]||{}));
   const project=result.entity==='projects';
   const renderDetails=(row:Record<string,unknown>)=><Space direction="vertical" size={6} style={{width:'100%'}}>
    <Typography.Text strong>{t('توضیحات')}</Typography.Text><Typography.Paragraph className="pb-description">{String(row.description??'—')||'—'}</Typography.Paragraph>
    {project&&<><Typography.Text strong>{t('سیستم‌های اجراشده')}</Typography.Text><Space wrap>{Array.isArray(row.executedSystems)&&row.executedSystems.length?row.executedSystems.map((system:{id:number|null;name:string},i:number)=><Tag key={String(system.id)+'-'+i}>{system.name}</Tag>):<Typography.Text type="secondary">—</Typography.Text>}</Space>
     {(['relatedPersons','relatedCompanies'] as const).map(key=>Array.isArray(row[key])?<div key={key}><Typography.Text strong>{key==='relatedPersons'?t('اشخاص مرتبط'):t('شرکت‌های مرتبط')}</Typography.Text>{(row[key] as {party:Record<string,unknown>;roles:string[]}[]).map((link,i)=><div key={String(link.party.id??i)}>{Object.entries(link.party).map(([field,v])=><span key={field}>{t(service.labels[field]||field)}: {String(v??'—')} · </span>)}{link.roles.join(t('، '))}</div>)}</div>:null)}</>}
   </Space>;
   return <section key={result.entity}><Typography.Title level={5}>{t(entities[result.entity])}</Typography.Title><Table size="small" rowKey={(row,index)=>String(row.id??index)} dataSource={result.items} scroll={{x:'max-content',y:360}} sticky pagination={false} locale={{emptyText:project&&page===1?<Space direction="vertical"><span>{service.parts(query).some(p=>p.entity!=='projects'||count(visibleFilter(p.filter))>0)?t('پروژه‌ای مطابق شرط‌های کوئری پیدا نشد.'):t('Office هیچ پروژه‌ای با تیک نمایش در رزومه برنگرداند.')}</span><a href="api/v1/office-query/projects/diagnostics" target="_blank" rel="noopener noreferrer">{t('بررسی پروژه‌های Office')}</a></Space>:t('هیچ رکوردی در این صفحه یافت نشد.')}} columns={fields.filter(f=>!['description','executedSystems','relatedPersons','relatedCompanies'].includes(f)).map(key=>({key,title:t(service.labels[key]||key),dataIndex:key,render:(value:unknown)=>typeof value==='object'?Array.isArray(value)?value.map(String).join(t('، ')):'':String(value??'')}))} expandable={{rowExpandable:row=>project||!!row.description,expandedRowRender:renderDetails}}/></section>;
  })}<Space className="pb-pagination"><Button aria-label={t('صفحهٔ قبل')} disabled={page<=1||busy} onClick={()=>void preview(page-1)}>{t('قبلی')}</Button><span aria-live="polite">{t('صفحه')} {page.toLocaleString(isEnglish()?'en-US':'fa-IR')}</span><Button aria-label={t('صفحهٔ بعد')} disabled={busy||!results.some(r=>r.hasMore)} onClick={()=>void preview(page+1)}>{t('بعدی')}</Button></Space></section>}
 </Modal>
 {discardRequest!==null&&<Modal open centered closable={false} transitionName="" maskTransitionName="" focusTriggerAfterClose={false}
    afterOpenChange={opened=>{if(opened)discardCancel.current?.focus({preventScroll:true});}} getContainer={()=>runtime.portals} maskClosable={false}
    title={t('تغییرات ذخیره‌نشده کنار گذاشته شوند؟')} onCancel={()=>setDiscardRequest(null)} footer={[
    <Button key="continue" ref={discardCancel} autoFocus onClick={()=>setDiscardRequest(null)}>{t('ادامه ویرایش')}</Button>,
    <Button key="discard" danger type="primary" onClick={confirmDiscard}>{t('بستن')}</Button>,
   ]}/>}
 {conditionDelete&&<Modal open centered closable={false} transitionName="" maskTransitionName="" focusTriggerAfterClose={false}
    afterOpenChange={opened=>{if(opened)conditionCancel.current?.focus({preventScroll:true});}} getContainer={()=>runtime.portals} maskClosable={false}
    title={t(conditionDelete.group?'حذف گروه شرط':'حذف شرط')} onCancel={()=>setConditionDelete(null)} footer={[
    <Button key="cancel" ref={conditionCancel} autoFocus onClick={()=>setConditionDelete(null)}>{t('انصراف')}</Button>,
    <Button key="delete" danger type="primary" onClick={confirmConditionDelete}>{t('حذف')}</Button>,
   ]}><Typography.Paragraph>{t(conditionDelete.group?'این گروه و شرط‌هایش حذف شوند؟':'این شرط حذف شود؟')}</Typography.Paragraph></Modal>}
 </>;
}
