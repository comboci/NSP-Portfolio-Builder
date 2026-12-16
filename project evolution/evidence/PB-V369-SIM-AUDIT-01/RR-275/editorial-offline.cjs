const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('new-v261-editorial-sections.js','utf8'),fixture=JSON.parse(fs.readFileSync('fixture.json','utf8'));
const a=s.indexOf(' function validate('),b=s.indexOf(' function rows(',a),c=s.indexOf(' async function importFile('),d=s.indexOf(' async function exportFile(',c);
assert(a>=0&&b>a&&c>=0&&d>c);
const good=structuredClone(fixture), state={order:fixture.sections.map(x=>x.section_id)};
let renders=0,fail=false;
const ctx=vm.createContext({fallback:fixture.sections,canonicalIds:new Set(state.order),tab:'editorial-sections',doc:good,message:'original',render(){renders++;if(fail){fail=false;throw Error('test render failure');}}});
vm.runInContext(s.slice(a,b)+s.slice(c,d),ctx);
const submit=async f=>ctx.importFile({text:async()=>JSON.stringify(f)});
(async()=>{
 for(const malformed of ['ordinary-text',null,{},[21],['  ']]){const x=structuredClone(good);x.sections[0].page_ids=malformed;await submit(x);assert.equal(ctx.doc,good);assert.match(ctx.message,/خطا:/);}
 const allowed=structuredClone(good);delete allowed.sections[0].page_ids;await submit(allowed);assert.equal(JSON.stringify(ctx.doc),JSON.stringify(allowed));
 const last=ctx.doc;fail=true;const next=structuredClone(allowed);next.sections[0].title_fa+=' A';await submit(next);assert.equal(ctx.doc,last);assert.match(ctx.message,/test render failure/);
 console.log({controls:7,renders,scope:'exact extracted import, validation and rollback with ordinary JSON and render double only'});
})().catch(e=>{console.error(e);process.exitCode=1});
