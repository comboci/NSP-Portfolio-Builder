import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const editor=fs.readFileSync(process.env.PB_RR375_EDITOR_STORAGE,'utf8');
const a=editor.indexOf('function prepareWorkspaceReplacement('), z=editor.indexOf('async function restore(',a);
assert(a>=0&&z>a);
function harness({migration=true}={}){
 const memo={normalized:0,migrated:0,scenes:0};const workspace={styleLibrary:[{id:'owner-style-not-in-backup'}]};
 const ctx=vm.createContext({memo, state:workspace, normalizeRestoreWorkspace(t){memo.normalized++;return JSON.parse(t);},
  V:{nsp:{...migration?{prepareRestoredQueries(c){memo.migrated++;c.globalQueries=[...(c.legacyQueries??[])];return {message:'expected migration note'};}}:{}}},
  v78GlobalFields:['styleLibrary'],v13Copy:s=>JSON.parse(JSON.stringify(s)),
  backupScenes(portfolios,components,templates,only){memo.scenes++;assert.equal(only,true);return [...portfolios,...components,...templates];}
 });vm.runInContext(editor.slice(a,z)+'\nglobalThis.prepare=prepareWorkspaceReplacement;',ctx);return {prepare:ctx.prepare,memo,workspace};
}
test('good detached catalog and legacy query before serialization',()=>{
 const h=harness(),s=JSON.stringify({projectWorkspaces:[],portfolios:[{styleId:'own-style'}],styleLibrary:[{id:'own-style'}],legacyQueries:[{id:'q'}]});
 const x=h.prepare(s);assert.equal(JSON.parse(x.nextPayload).globalQueries[0].id,'q');assert.equal(x.migration.message,'expected migration note');assert.equal(h.workspace.styleLibrary[0].id,'owner-style-not-in-backup');assert.deepEqual(h.memo,{normalized:1,migrated:1,scenes:1});
});
test('detached path will not borrow missing style from currently loaded workspace',()=>{
 const h=harness(),s=JSON.stringify({projectWorkspaces:[],portfolios:[{styleId:'owner-style-not-in-backup'}],styleLibrary:[]});
 assert.throws(()=>h.prepare(s),/owner-style-not-in-backup/);
});
test('inactive project dependencies get the same archived check',()=>{
 const h=harness(),s=JSON.stringify({projectWorkspaces:[{data:{templates:[{styleId:'archived-inactive'}]}}],styleLibrary:[]});
 assert.throws(()=>h.prepare(s),/archived-inactive/);assert.equal(h.memo.scenes,2);
});
test('unavailable migration stops before any serialization',()=>{
 const h=harness({migration:false});assert.throws(()=>h.prepare('{"projectWorkspaces":[]}'),/Query migration is unavailable/);assert.equal(h.memo.migrated,0);
});
test('both write paths share detached preflight; recovery checks revision and keeps RAW before single CAS',()=>{
 const normal=editor.slice(z,editor.indexOf('V.restoreBackup=',z));const recovery=editor.slice(editor.indexOf("button('بازیابی این Workspace'"),editor.indexOf("if(!valid)paragraph",editor.indexOf("button('بازیابی این Workspace'")));
 assert(normal.indexOf('prepareWorkspaceReplacement(payload)')>=0&&normal.indexOf('prepareWorkspaceReplacement(payload)')<normal.indexOf('confirm('));
 assert(recovery.indexOf('prepareWorkspaceReplacement(candidate.payload)')>=0);
 assert(recovery.indexOf('prepareWorkspaceReplacement(candidate.payload)')<recovery.indexOf('confirm(summary)'));
 assert(recovery.indexOf('createBrowserBackup(')<recovery.indexOf('browserCompareAndWrite(prepared.nextPayload)'));
 assert.equal((recovery.match(/assertRevision\(\);/g)||[]).length,3);
});
