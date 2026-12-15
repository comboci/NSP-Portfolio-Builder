import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {Alert,Button,Empty,Form,Input,Modal,Popconfirm,Select,Segmented,Space,Table,Tag,Typography} from 'antd';
import {DeleteOutlined,EditOutlined,ExpandOutlined,PlusOutlined,ReloadOutlined,SearchOutlined} from '@ant-design/icons';
import type {Condition,Entity,Filter,Group,Query,Schema,ScopeToken,Selection} from './contracts';
import type {PortfolioRuntime} from './runtime';

const copy=<T,>(value:T):T=>JSON.parse(JSON.stringify(value));
const isGroup=(filter:Filter):filter is Group=>'children' in filter;
const count=(filter:Filter|null):number=>filter?isGroup(filter)?filter.children.reduce((sum,n)=>sum+count(n),0):1:0;
const entities:Record<Entity,string>={projects:'پروژه‌ها',persons:'اشخاص',companies:'شرکت‌ها'};
const projectFields=['id','projectCode','projectName','propertyName','portfolioExportName','description','country','province','city','hotelStars','portfolioYear','executedSystems'];
const fallbackFields=new Set(['portfolioExportName','description','website']);
function newQuery():Query{return {id:'',revision:'draft',name:'',entity:'projects',filter:null,sort:'id',descending:false,selections:[{entity:'projects',filter:null,sort:'id',descending:false,fields:null}],relationMode:'separate',relationLogic:'and'};}
function updatePart(query:Query,entity:Entity,change:(part:Selection)=>void):Query{
 const next=copy(query),parts=next.selections||[{entity:next.entity,filter:next.filter,sort:next.sort,descending:next.descending}];
 const part=parts.find(p=>p.entity===entity)!;change(part);if(next.selections)next.selections=parts;
 const primary=parts.find(p=>p.entity==='projects')||parts[0];Object.assign(next,{entity:primary.entity,filter:primary.filter,sort:primary.sort,descending:primary.descending});return next;
}
function groupAt(root:Filter|null,path:number[]):Group{
 if(!root||!isGroup(root))throw Error('گروه شرط معتبر نیست.');let group=root;
 for(const index of path){const node=group.children[index];if(!node||!isGroup(node))throw Error('گروه شرط تغییر کرده است.');group=node;}return group;
}
interface Composer {field:string;operator:string;value:string;path:number[];edit:number|null}
const blank=():Composer=>({field:'',operator:'eq',value:'',path:[],edit:null});

export function QueryBuilder({runtime}:{runtime:PortfolioRuntime}){
 useSyncExternalStore(runtime.subscribe,runtime.snapshot);
 const service=runtime.query,[search,setSearch]=useState(''),[editing,setEditing]=useState<{query:Query;readOnly:boolean;token:ScopeToken}|null>(null);
 const [error,setError]=useState('');
 const rows=service.list().filter(q=>q.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const open=(query:Query,readOnly=false)=>{setError('');setEditing({query:copy(query),readOnly,token:service.token()});};
 async function remove(query:Query){try{await service.remove(query,service.token());runtime.changed();}catch(e){setError((e as Error).message);}}
 return <>
  <div className="pb-page-title"><Typography.Title level={2}>کوئری‌های رزومه</Typography.Title><Button type="primary" icon={<PlusOutlined/>} onClick={()=>open(newQuery())}>کوئری جدید</Button></div>
  <Input.Search aria-label="جست‌وجوی کوئری" allowClear placeholder="جست‌وجوی نام کوئری" value={search} onChange={event=>setSearch(event.target.value)} className="pb-search"/>
  {error&&<Alert type="error" showIcon message={error}/>}
  <Table size="small" rowKey="id" dataSource={rows} scroll={{x:'max-content'}} pagination={{pageSize:15,showSizeChanger:true}} locale={{emptyText:<Empty description="کوئری ذخیره‌شده‌ای وجود ندارد."/>}} columns={[
   {title:'نام کوئری',dataIndex:'name'},
   {title:'تعداد شرط',render:(_value,q)=>service.parts(q).reduce((sum,p)=>sum+count(p.filter),0)},
   {title:'عملیات',key:'actions',render:(_value,q)=><Space wrap><Button icon={<SearchOutlined/>} onClick={()=>open(q,true)}>پیش‌نمایش</Button><Button icon={<EditOutlined/>} onClick={()=>open(q)}>ویرایش</Button><Popconfirm title={'کوئری «'+q.name+'» حذف شود؟'} description="کوئری متصل به Hotel Context حذف نخواهد شد." okText="حذف" cancelText="انصراف" onConfirm={()=>remove(q)}><Button danger icon={<DeleteOutlined/>}>حذف</Button></Popconfirm></Space>}
  ]}/>
  {editing&&<QueryEditor key={editing.query.id||'new'} runtime={runtime} initial={editing.query} readOnly={editing.readOnly} token={editing.token} close={()=>{setEditing(null);runtime.navigationBlocked=false;runtime.changed();}}/>}
 </>;
}

function QueryEditor({runtime,initial,readOnly,token,close}:{runtime:PortfolioRuntime;initial:Query;readOnly:boolean;token:ScopeToken;close:()=>void}){
 const service=runtime.query,[query,setQuery]=useState(copy(initial)),[schemas,setSchemas]=useState<Partial<Record<Entity,Schema>>>({});
 const [connection,setConnection]=useState<string|null>(null),[statuses,setStatuses]=useState<Partial<Record<Entity,string>>>({});
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[maximized,setMaximized]=useState(false);
 const [composers,setComposers]=useState<Partial<Record<Entity,Composer>>>({}),[composerErrors,setComposerErrors]=useState<Partial<Record<Entity,string>>>({});
 const [results,setResults]=useState<Awaited<ReturnType<typeof service.preview>>|null>(null),[page,setPage]=useState(1);
 const serial=useRef(0),controller=useRef<AbortController|null>(null),saved=useRef(copy(initial)),busyRef=useRef(false);
 const signature=JSON.stringify(query),pending=Object.values(composers).some(c=>c?.field||c?.value);
 const dirty=!readOnly&&(signature!==JSON.stringify(saved.current)||pending);
 const valid=()=>service.current(token);
 useEffect(()=>{runtime.navigationBlocked=dirty;return()=>{runtime.navigationBlocked=false;};},[dirty,runtime]);
 useEffect(()=>()=>{serial.current++;controller.current?.abort();},[]);
 const parts=service.parts(query);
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
  for(const part of parts){
   const schema=schemas[part.entity]!;
   if(!schema.fields.some(f=>f.name===part.sort&&f.sortable))throw Error(entities[part.entity]+': فیلد مرتب‌سازی موجود نیست: '+part.sort);
   const visit=(filter:Filter|null)=>{
    if(!filter)return;if(isGroup(filter)){filter.children.forEach(visit);return;}
    const field=schema.fields.find(f=>f.name===filter.field);
    if(!field)throw Error(entities[part.entity]+': فیلد شرط موجود نیست: '+filter.field);
    if(!field.operators.includes(filter.operator))throw Error('عملگر '+filter.operator+' برای '+filter.field+' در دسترس نیست.');
   };visit(part.filter);
   if(part.fields?.some(field=>!schema.fields.some(f=>f.name===field)&&!fallbackFields.has(field)))throw Error('وابستگی نمایشی کوئری در Office موجود نیست.');
  }
 }
 async function preview(nextPage=1,selected=query){
  if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');setResults(null);
  const epoch=++serial.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;
  try{validate();const response=await service.preview(selected,nextPage,connection!,abort.signal,token);if(epoch===serial.current&&valid()&&!abort.signal.aborted){setPage(nextPage);setResults(response);}}
  catch(e){if(epoch===serial.current&&!abort.signal.aborted)setError((e as Error).message);}
  finally{busyRef.current=false;if(epoch===serial.current)setBusy(false);}
 }
 const autoPreview=useRef(false);
 useEffect(()=>{if(readOnly&&known&&connection&&!autoPreview.current&&!loading){autoPreview.current=true;void preview(1,initial);}},[known,connection,loading]);
 async function save(){
  if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');
  try{validate();const next=await service.save(query,connection!,initial.id?initial.revision:null,token);saved.current=next;setQuery(next);runtime.navigationBlocked=false;close();}
  catch(e){setError((e as Error).message);}
  finally{busyRef.current=false;setBusy(false);}
 }
 const setComposer=(entity:Entity,value:Composer)=>setComposers(before=>({...before,[entity]:value}));
 function commit(entity:Entity){
  const composer=composers[entity]||blank();
  try{
   const condition=service.compile({field:composer.field,operator:composer.operator,value:composer.value},schemas[entity]!.fields) as Condition;
   const next=updatePart(query,entity,part=>{
    if(!part.filter)part.filter={logic:'and',children:[]};else if(!isGroup(part.filter))part.filter={logic:'and',children:[part.filter]};
    const group=groupAt(part.filter,composer.path);
    if(composer.edit!==null)group.children[composer.edit]=condition;else group.children.push(condition);
    // Domain compilation enforces depth, node/value limits without touching pending input.
    const draft=(node:Filter):unknown=>isGroup(node)?{...node,children:node.children.map(draft)}:{...node,value:node.operator==='in'?(node.value as unknown[]).map(String).join('\n'):node.value==null?'':String(node.value)};
    service.compile(draft(part.filter),schemas[entity]!.fields,true);
   });change(next);setComposer(entity,blank());setComposerErrors(before=>({...before,[entity]:''}));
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
 function drawGroup(entity:Entity,root:Filter|null,path:number[]=[]):ReactNode{
  const group:Group=root&&isGroup(root)?root:{logic:'and',children:root?[root]:[]};
  return <section className="pb-condition-group" key={path.join('.')}>
   <Space wrap><Segmented aria-label="ترکیب شروط" options={[{label:'همه (AND)',value:'and'},{label:'یکی (OR)',value:'or'}]} disabled={readOnly||busy} value={group.logic} onChange={logic=>change(updatePart(query,entity,part=>{if(!part.filter||!isGroup(part.filter))part.filter={logic:logic as 'and'|'or',children:part.filter?[part.filter]:[]};else groupAt(part.filter,path).logic=logic as 'and'|'or';}))}/>
    {!readOnly&&<Button size="small" onClick={()=>setComposer(entity,{...blank(),path})}>افزودن شرط به این گروه</Button>}
    {!readOnly&&path.length<2&&<Button size="small" onClick={()=>{const next=updatePart(query,entity,part=>{if(!part.filter||!isGroup(part.filter))part.filter={logic:'and',children:part.filter?[part.filter]:[]};groupAt(part.filter,path).children.push({logic:'and',children:[]});});change(next);setComposer(entity,{...blank(),path:[...path,group.children.length]});}}>گروه جدید</Button>}
   </Space>
   <Table size="small" pagination={false} rowKey="index" locale={{emptyText:'هنوز شرطی اضافه نشده است؛ فقط محدودیت اجباری رزومه اعمال می‌شود.'}} dataSource={group.children.map((filter,index)=>({filter,index}))} columns={[
    {title:'فیلد',render:(_v,row)=>isGroup(row.filter)?'گروه شرط':service.labels[row.filter.field]||row.filter.field},
    {title:'عملگر',render:(_v,row)=>isGroup(row.filter)?row.filter.logic.toUpperCase():service.operators[row.filter.operator]||row.filter.operator},
    {title:'مقدار',render:(_v,row)=>isGroup(row.filter)?count(row.filter)+' شرط':Array.isArray(row.filter.value)?row.filter.value.join('، '):String(row.filter.value??'—')},
    ...(!readOnly?[{title:'عملیات',key:'actions',render:(_v:unknown,row:{filter:Filter;index:number})=><Space><Button size="small" disabled={busy||isGroup(row.filter)} icon={<EditOutlined/>} onClick={()=>{if(isGroup(row.filter))return;const f=row.filter;setComposer(entity,{path,edit:row.index,field:f.field,operator:f.operator,value:Array.isArray(f.value)?f.value.map(String).join('\n'):f.value==null?'':String(f.value)});}}>ویرایش</Button><Popconfirm title="این شرط حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={()=>remove(entity,path,row.index)}><Button size="small" disabled={busy} danger icon={<DeleteOutlined/>}/></Popconfirm></Space>}]:[])
   ]}/>
   {group.children.map((filter,index)=>isGroup(filter)?drawGroup(entity,filter,[...path,index]):null)}
  </section>;
 }
 const cancel=<Button disabled={busy} onClick={close}>انصراف</Button>;
 return <Modal open centered width={maximized?'100vw':1280} getContainer={()=>runtime.portals} closable={false} keyboard={false} maskClosable={false} destroyOnClose className={'pb-query-dialog '+(maximized?'pb-maximized':'')}
  title={<div className="pb-page-title"><span>{readOnly?'پیش‌نمایش کوئری ذخیره‌شده':initial.id?'ویرایش کوئری':'کوئری جدید'}</span><Button icon={<ExpandOutlined/>} onClick={()=>setMaximized(!maximized)} aria-label="تغییر اندازهٔ ویرایشگر"/></div>}
  styles={{body:{overflow:'auto',maxHeight:maximized?'calc(100dvh - 154px)':'calc(90dvh - 154px)'}}}
  footer={<Space wrap>{dirty?<Popconfirm title="تغییرات ذخیره‌نشده کنار گذاشته شوند؟" okText="بستن" cancelText="ادامه ویرایش" onConfirm={close}><Button disabled={busy}>انصراف</Button></Popconfirm>:cancel}<Button loading={busy} disabled={loading||!known} onClick={()=>preview(1)}>پیش‌نمایش</Button>{!readOnly&&<Button type="primary" loading={busy} disabled={loading||!known} onClick={()=>void save()}>ذخیره کوئری</Button>}</Space>}>
  <div className="pb-query-heading"><Form.Item label="نام کوئری" validateStatus={!query.name.trim()?'warning':undefined}><Input value={query.name} maxLength={100} readOnly={readOnly} disabled={busy} onChange={e=>change({...query,name:e.target.value})}/></Form.Item><div className="pb-connection-state">{parts.map(p=><Tag key={p.entity} color={schemas[p.entity]?'success':'error'}>{entities[p.entity]}: {statuses[p.entity]||'در حال اتصال'}</Tag>)}</div><Button icon={<ReloadOutlined/>} loading={loading} disabled={busy} onClick={()=>void connect()}>اتصال مجدد</Button></div>
  {error&&<Alert type="error" showIcon message={error}/>}
  {query.relationMode==='related'&&schemas.projects?.supportsRelated!==true&&<Alert type="warning" showIcon message="این تعریف ذخیره‌شده به ارتباط موجودیت‌ها نیاز دارد. Office این قابلیت را ارائه نمی‌کند؛ هیچ شرط یا ارتباطی حذف نشده است."/>}
  {parts.map(part=>{
   const schema=schemas[part.entity],composer=composers[part.entity]||blank(),field=schema?.fields.find(f=>f.name===composer.field);
   let options=schema?.options?.[composer.field]?.items;
   if(!options&&field?.type==='system'&&schema?.systemOptions?.length)options=schema.systemOptions.map(s=>({value:s.id,label:s.name||s.code||s.id}));
   if(!options&&composer.field==='hotelStars')options=[1,2,3,4,5].map(value=>({value,label:String(value)}));
   const set=(change:Partial<Composer>)=>setComposer(part.entity,{...composer,...change});
   const nullOperator=['isNull','isNotNull'].includes(composer.operator),multiple=composer.operator==='in';
   return <section className="pb-query-part" key={part.entity}>
    {parts.length>1&&<Typography.Title level={5}>{entities[part.entity]}</Typography.Title>}
    {schema?.missingOptionalFields?.length?<Alert type="info" showIcon message={'فیلد نمایشی اختیاری موجود نیست: '+schema.missingOptionalFields.join('، ')} description="نام نمایشی از portfolioExportName سپس propertyName سپس projectName خوانده می‌شود؛ توضیح و وب‌سایت ناموجود خالی نمایش داده می‌شوند. تعریف اصلی حفظ می‌شود."/>:null}
    {schema?.optionsWarning&&<Alert type="warning" showIcon message={schema.optionsWarning}/>}
    {schema&&!Object.keys(schema.options||{}).length&&<Typography.Text type="secondary">فهرست کامل گزینه‌ها ارائه نشده است؛ برای فیلدهای بدون فهرست، مقدار معتبر را دستی وارد کنید.</Typography.Text>}
    {!readOnly&&<div className="pb-condition-composer">
     <Form.Item label="فیلد"><Select showSearch optionFilterProp="label" placeholder="انتخاب فیلد" disabled={busy||!schema} value={composer.field||undefined} options={schema?.fields.filter(f=>f.name!=='useInPortfolio').map(f=>({value:f.name,label:service.labels[f.name]||f.name}))} onChange={value=>set({field:value,operator:schema?.fields.find(f=>f.name===value)?.operators[0]||'eq',value:''})}/></Form.Item>
     <Form.Item label="عملگر"><Select disabled={busy||!field} value={composer.operator} options={field?.operators.map(op=>({value:op,label:service.operators[op]||op}))} onChange={operator=>set({operator,value:''})}/></Form.Item>
     <Form.Item label="مقدار" validateStatus={composerErrors[part.entity]?'error':undefined} help={composerErrors[part.entity]}>
      {nullOperator?<Typography.Text type="secondary">بدون مقدار</Typography.Text>:field?.type==='boolean'?<Select disabled={busy} value={composer.value||undefined} options={[{value:'true',label:'بله'},{value:'false',label:'خیر'}]} onChange={value=>set({value})}/>:options&&['eq','ne','in'].includes(composer.operator)?<Select showSearch optionFilterProp="label" mode={multiple?'multiple':undefined} disabled={busy} value={multiple?composer.value.split('\n').filter(Boolean):composer.value||undefined} options={options.map(o=>({value:String(o.value),label:o.label}))} onChange={value=>set({value:Array.isArray(value)?value.join('\n'):value})}/>:multiple?<Input.TextArea value={composer.value} rows={2} placeholder="هر مقدار در یک خط؛ حداکثر ۲۰ مقدار" onChange={e=>set({value:e.target.value})}/>:<Input disabled={busy||!field} value={composer.value} inputMode={field?.type==='integer'||field?.type==='system'?'numeric':'text'} placeholder={field?.type==='system'?'شناسه سیستم':'مقدار شرط'} maxLength={300} onChange={e=>set({value:e.target.value})}/>}
     </Form.Item><Button type="primary" disabled={busy||!field} icon={<PlusOutlined/>} onClick={()=>commit(part.entity)}>{composer.edit===null?'افزودن شرط':'ثبت ویرایش شرط'}</Button>
    </div>}
    {drawGroup(part.entity,part.filter)}
   </section>;
  })}
  {!readOnly&&<Typography.Paragraph type="secondary">فقط شرط‌های ثبت‌شده در جدول اعمال می‌شوند. ورودی تکمیل‌نشده روی پیش‌نمایش یا ذخیره اثر ندارد. محدودیت useInPortfolio=true روی سرور و بیرون OR اعمال می‌شود.</Typography.Paragraph>}
  {results&&<section aria-label="نتیجه پیش‌نمایش">{results.map(result=>{
   const fields=result.entity==='projects'?projectFields:(service.parts(query).find(p=>p.entity===result.entity)?.fields||Object.keys(result.items[0]||{}));
   return <section key={result.entity}><Typography.Title level={5}>{entities[result.entity]}</Typography.Title><Table size="small" rowKey={(row,index)=>String(row.id??index)} dataSource={result.items} scroll={{x:'max-content',y:360}} sticky pagination={false} locale={{emptyText:'هیچ رکوردی مطابق شروط یافت نشد.'}} columns={fields.filter(f=>f!=='description').map(key=>({key,title:service.labels[key==='executedSystems'?'systemId':key]||key,dataIndex:key,render:(value:unknown)=>key==='executedSystems'?Array.isArray(value)?value.map((system:any)=><Tag key={String(system.id)} title={'شناسه: '+String(system.id)}>{String(system.name??'')}</Tag>):'':typeof value==='object'?Array.isArray(value)?value.map(String).join('، '):'':String(value??'')}))} expandable={{rowExpandable:row=>!!row.description,expandedRowRender:row=><Typography.Paragraph className="pb-description">{String(row.description??'')}</Typography.Paragraph>}}/></section>;
  })}<Space className="pb-pagination"><Button disabled={page<=1||busy} onClick={()=>void preview(page-1)}>قبلی</Button><span>صفحه {page.toLocaleString('fa-IR')}</span><Button disabled={busy||!results.some(r=>r.hasMore)} onClick={()=>void preview(page+1)}>بعدی</Button></Space></section>}
 </Modal>;
}
