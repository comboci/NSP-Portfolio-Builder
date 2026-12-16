import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const source=fs.readFileSync(process.env.PB_RR376_MODEL,'utf8');
const a=source.indexOf('function vGeValidateRegionParents(');const b=source.indexOf('let vGePinValidationDepth',a);
assert(a>=0&&b>a);const ctx=vm.createContext({});vm.runInContext(source.slice(a,b)+'\nglobalThis.region=vGeValidateRegionParents;',ctx);
const t=(id,type,blockId)=>({id,type,...blockId?{blockId}:{}});
const block=(id,parent)=>t(id,'block',parent);
const check=(x,e)=>{
 const bytes=JSON.stringify(x);
 if(e)assert.throws(()=>ctx.region(x,'missing ordinary parent','circular ordinary parent'),e);
 else assert.doesNotThrow(()=>ctx.region(x,'missing ordinary parent','circular ordinary parent'));
 assert.equal(JSON.stringify(x),bytes);
};
test('nested tree and attached ordinary text',()=>check([block('root'),block('branch','root'),t('label','text','branch')]));
test('forward parents and common ancestor across sibling trees',()=>check([t('leaf','text','b'),block('b','root'),block('other','root'),block('root')]));
test('empty definition and unrelated ordinary objects',()=>check([t('label','text'),block('other')]));
test('missing ordinary parent',()=>check([t('label','text','absent')],/missing/));
test('existing but non-Region parent fails',()=>check([t('label','text','x'),t('x','text')],/missing/));
test('ordinary cyclic pair even with unrelated correctly rooted structures',()=>check([block('proper'),t('good','shape','proper'),block('a','b'),block('b','a')],/circular/));
test('ordinary three-Region cycle with incoming leaf',()=>check([t('leaf','text','a'),block('a','b'),block('b','c'),block('c','a')],/circular/));
test('ordinary Region self-parent',()=>check([block('a','a')],/circular/));
test('both normalized common and archived pinned component call the same validator',()=>{
 const checkCall=source.match(/vGeValidateRegionParents\([dc]\.objects,/g);
 assert.equal(checkCall?.length,2);
});
