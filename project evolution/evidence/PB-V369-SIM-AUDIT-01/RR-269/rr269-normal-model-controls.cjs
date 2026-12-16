const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const e=__dirname, root=path.join(e,'..','repo');
const model=fs.readFileSync(path.join(root,'server/Editor/parts/fragments/workspace-model.js'),'utf8');
const bootstrap=fs.readFileSync(path.join(root,'server/Editor/parts/scripts/app-bootstrap.js'),'utf8');
const primitives=fs.readFileSync(path.join(e,'exact-illustrator-primitives.js'),'utf8');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const c=vm.createContext({document:{getElementById:()=>({textContent:'{}'}),querySelector:s=>({content:s.includes('persistence-mode')?'sqlite-mig006':'435'})},TextEncoder,console});c.window=c;
vm.runInContext(primitives,c);vm.runInContext(model+'\nglobalThis.audit={v13NormalizeProject,initialProjectData};',c);
assert.equal(c.V13.storageBackend,'sqlite');assert.equal(c.V13.appVersion,435);
const out=[];
function record(name,expected,actual){assert.deepEqual(actual,expected,name);out.push({name,expected,actual});}
const plain=x=>JSON.parse(JSON.stringify(x));
const shape=(id,type,blockId)=>({id,type,x:1,y:2,w:50,h:30,name:id,visible:true,locked:false,color:'#152638',background:'transparent',...(blockId?{blockId}:{}),...(type==='text'?{text:'Ordinary nested label',fontFamily:'Arial',fontSize:16}:{})});
function fixture(){
 const p=plain(c.audit.initialProjectData());
 p.title='Normal independent Portfolio';
 p.customComponents=[{id:'common-a',name:'Independent Regions',width:151,height:110,geRevision:1,objects:[shape('label','text','inner'),shape('inner','block','outer'),shape('outer','block'),shape('second-root','block'),shape('second-label','text','second-root')]}];
 return p;
}
const expected=[['label','inner'],['inner','outer'],['outer',null],['second-root',null],['second-label','second-root']];
const links=items=>plain(items.map(x=>[x.id,x.blockId??null]));
function good(x){const snapshot=JSON.stringify(x), output=c.audit.v13NormalizeProject(x);assert.equal(JSON.stringify(x),snapshot);return output;}
function reject(x,re){const snapshot=JSON.stringify(x);assert.throws(()=>c.audit.v13NormalizeProject(x),re);assert.equal(JSON.stringify(x),snapshot);}
const f=fixture(), actual=good(f);
record('normalized independent two-root common component retains exact links',expected,links(actual.customComponents[0].objects));
record('native defaults select the actual stored portfolio and do not invent pages',['portfolio-original',0,2],[actual.activePortfolioId,actual.pages.length,actual.schemaVersion]);
const pinned=fixture(), pd=pinned.customComponents[0];pd.geRevision=2;
pd.geCommonRevisions=[{revision:1,capturedAt:'2025-01-01T00:00:00Z',pin:{root:'common-a',ownerId:'common-a',definitions:[{id:'common-a',name:pd.name,width:pd.width,height:pd.height,geRevision:1,objects:plain(pd.objects)}]}}];
record('pinned ordinary earlier version retains exact independent ancestry',expected,links(good(pinned).customComponents[0].geCommonRevisions[0].pin.definitions[0].objects));
const missing=fixture();missing.customComponents[0].objects[0].blockId='absent';reject(missing,/والد Region Block/);record('missing normal parent refused with detached input stable',true,true);
const nonBlock=fixture();nonBlock.customComponents[0].objects[0].blockId='second-label';reject(nonBlock,/والد Region Block/);record('ordinary non-Region parent refused with detached input stable',true,true);
const malformed=fixture();malformed.customComponents[0].objects={caption:'ordinary wrong shape'};reject(malformed,/فهرست/);record('unsupported non-list component shape rejected',true,true);
const pinnedMissing=plain(pinned);pinnedMissing.customComponents[0].geCommonRevisions[0].pin.definitions[0].objects[0].blockId='absent';reject(pinnedMissing,/Region نسخهٔ سنجاق‌شده/);record('pinned missing parent receives pinned validation error',true,true);
const invalidStyle=fixture();invalidStyle.styleLibrary=[{id:'bad-style',name:'',fontFamily:'Arial'}];reject(invalidStyle,/استایل/);record('empty ordinary central style name rejected',true,true);
const start=bootstrap.indexOf('async function v77Persist('),end=bootstrap.indexOf('async function v77AddPortfolio(',start);
const startCopy=bootstrap.indexOf('async function v77CopyProject('),endCopy=bootstrap.indexOf('async function v77DeleteProject(',startCopy);
assert(start>=0&&end>start&&startCopy>=0&&endCopy>startCopy);
const calls=[], actions=[],state={projectWorkspaces:[]},fixtureCopy={title:'Synthetic normal project',globalTemplates:['separate-catalog']};
const core=vm.createContext({state,v290OptimisticBusy:false,window:{V13:{persistWorkspaceMutation:async(...a)=>{calls.push(plain(a));return {state:'COMMITTED'};}}},v78SyncGlobal(){actions.push('reconcile');},render(){actions.push('render');},alert(m){throw Error('Unexpected alert '+m);},v77Data:()=>fixtureCopy,v76ListProjects:()=>[{id:'source',name:'Source',active:false}],v291RemapProjectPortfolios:p=>p,v13Copy:plain,uid:()=>'copy',v225CurrentAuthor:()=>'disposable',v77ExpandedProjects:new Set(),console});
vm.runInContext(bootstrap.slice(start,end)+'\n'+bootstrap.slice(startCopy,endCopy)+'\nglobalThis.audit={v77Persist,v77CopyProject};',core);
(async()=>{
 assert.equal(await core.audit.v77Persist(()=>{}),true);
 await core.audit.v77CopyProject('source');
 record('normal persist keeps zero-argument mode, copy forwards distinct source and target only',[[],[null,null,{sourceProjectId:'source',targetProjectId:'copy'}]],calls);
 record('normal copy local core does not duplicate global templates; original remains intact',[false,true],[Object.hasOwn(state.projectWorkspaces[0].data,'globalTemplates'),Object.hasOwn(fixtureCopy,'globalTemplates')]);
 record('UI rendering follows successful controlled copy receipt',['render'],actions);
 fs.writeFileSync(path.join(e,'normal-model-observed.json'),JSON.stringify({scope:'Actual exact full client model + Illustrator primitive source with supplied local document metadata, ordinary synthetic objects only; exact bootstrap copy functions with benign receipt double, no network/real transfer claim.',modelSha256:sha(model),bootstrapSha256:sha(bootstrap),primitiveSha256:sha(primitives),node:process.version,out},null,2)+'\n');
 console.log(out.length+' model and benign bootstrap observations');
})().catch(err=>{console.error(err);process.exitCode=1;});
