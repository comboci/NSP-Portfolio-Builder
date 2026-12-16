const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),React=require('react'),build=require('esbuild');
const dir=__dirname, root=path.join(dir,'..','repo'),src=path.join(root,'server/Frontend/src');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const lock=JSON.parse(fs.readFileSync(path.join(src,'../package-lock.json'),'utf8'));
assert.equal(build.version,lock.packages['node_modules/esbuild'].version);
const files=['storage-presentation.ts','PortfolioApp.tsx','account.tsx','portfolio.css'],read=f=>fs.readFileSync(path.join(src,f),'utf8');
const texts=Object.fromEntries(files.map(f=>[f,read(f)]));
const parsed={};
for(const f of files){const q=build.transformSync(texts[f],{loader:f.split('.').at(-1),format:'cjs',target:'node22',jsx:'automatic'});parsed[f]=q.code;}
function from(source,imports){const o={exports:{}};vm.runInNewContext(source,{module:o,exports:o.exports,require:n=>{assert(Object.hasOwn(imports,n),n);return imports[n];}});return o.exports;}
const storage=from(parsed['storage-presentation.ts'],{}), judge=storage.storagePresentation, records=[];
const verified={startupReady:true,workspaceRevision:1187}, pairs=[
 ['startup before receipt',{},'checking','processing'],['startup even with revision',{workspaceRevision:1187},'checking','processing'],
 ['ready missing receipt',{startupReady:true},'unconfirmed','warning'],['ready revision text is not receipt',{startupReady:true,workspaceRevision:'1187'},'unconfirmed','warning'],
 ['ordinary verified state',verified,'saved','success'],['zero initial revision',{...verified,workspaceRevision:0},'saved','success'],
 ['pending ordinary receipt',{...verified,persistencePending:true,dirty:true},'saving','processing'],['dirty without receipt',{...verified,dirty:true},'unconfirmed','warning'],
 ['known ordinary save failure',{...verified,saveError:'ordinary write failure'},'failed','error'],['normal recovery priority',{...verified,saveBlocked:true,saveError:'old',persistencePending:true},'recovery','error'],
 ['ordinary composing text',{...verified,inlineTextState:'composing'},'composition','warning'],['ordinary draft only',{...verified,inlineTextState:'draft'},'unconfirmed','warning'],
 ['recovery still owns composition',{...verified,saveBlocked:true,inlineTextState:'composing'},'recovery','error']
];
for(const [name,input,state,color] of pairs){const actual=judge(input);assert.equal(actual.state,state);assert.equal(actual.color,color);
 if(state==='saved'){assert.equal(actual.label,'ذخیره‌شده');assert.match(actual.surfaceMessage,/آخرین نسخهٔ ذخیره‌شده تأیید شده است/);}
 else{assert.notEqual(actual.label,'ذخیره‌شده');assert.match(actual.surfaceMessage,/ذخیرهٔ تغییرات فعلی تأیید نشده است/);}
 records.push({name,scope:'actual current helper',state:actual.state,color:actual.color,label:actual.label});}
const descriptor=()=>null;
const stubs=Object.fromEntries(['App','Alert','Button','Drawer','Input','Layout','Menu','Modal','Popconfirm','Space','Spin','Statistic','Table','Tag','Typography'].map(k=>[k,descriptor]));
const icons=Object.fromEntries(['DashboardOutlined','FileTextOutlined','FolderOpenOutlined','MenuOutlined','SettingOutlined','ToolOutlined'].map(k=>[k,descriptor]));
const {SurfaceBoundary}=from(parsed['PortfolioApp.tsx'],{'react/jsx-runtime':require('react/jsx-runtime'),'react':React,antd:stubs,'@ant-design/icons':icons,'./legacy-surface':{},'./QueryBuilder':{},'./storage-presentation':storage});
let retries=0;
const b=new SurfaceBoundary({children:'normal content',runtime:{engine:{refresh(){retries++;}}},storageMessage:judge({...verified,dirty:true}).surfaceMessage});
assert.equal(b.render(),'normal content');
b.state=SurfaceBoundary.getDerivedStateFromError(new Error('ordinary content warning'));
let a=b.render();assert.equal(a.props.message,judge({...verified,dirty:true}).surfaceMessage);assert.equal(a.props.description,'ordinary content warning');
b.setState=patch=>Object.assign(b.state,patch);a.props.action.props.onClick();assert.equal(retries,1);assert.equal(b.render(),'normal content');
records.push({name:'actual boundary uses supplied unconfirmed receipt, preserves warning and retries once',scope:'real React class, descriptive Ant controls; no browser'});
const shell=texts['PortfolioApp.tsx'],css=texts['portfolio.css'];
assert.match(shell,/const receiptStatus=storagePresentation\(storage\)/);assert(shell.includes('data-pb-storage-state={receiptStatus.state}>{receiptStatus.label}'));assert(shell.includes('storageMessage={receiptStatus.surfaceMessage}'));
assert(shell.includes("if(await runtime.navigate(destination))setMobileOpen(false)"));assert(shell.includes("if(await runtime.engine.close())location.assign"));
assert(css.includes('direction:rtl'));assert(css.includes('.pb-mobile-trigger'));assert(css.includes('[data-ge09-measure].ge09-measure.no-print.pb-imperative[aria-hidden=true][inert]'));assert(css.includes('pointer-events:none!important'));assert(css.includes('button[data-pb-original]{display:none!important}'));
records.push({name:'shell derives one receipt and uses it for tag and boundary; existing navigation and offscreen/RTL source contracts',scope:'exact source assertions, not a browser or auth test'});
fs.writeFileSync(path.join(dir,'normal-shell-observed.json'),JSON.stringify({records,node:process.version,esbuild:build.version,sourceAndTranspileHashes:Object.fromEntries(files.map(f=>[f,{source:sha(texts[f]),compiled:sha(parsed[f])}]))},null,2)+'\n');
console.log(records.length+' safe helper/shell controls; actual status classifier and class receipt, local TSX/CSS compilation only.');
