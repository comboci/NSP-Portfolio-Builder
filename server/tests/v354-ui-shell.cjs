'use strict';
// Run only against the anonymous loopback HTTP smoke server; no operational database.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const version=require('../../deployment.manifest.json').version;
assert.match(version,/^[1-9]\d*\.0\.0$/);
const browserVersion=Number(version.split('.')[0]);
const base='http://127.0.0.1:5098/';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function asset(url,type,exact){
  assert.match(url,/^\.\/(?:editor-static-[a-f0-9]{64}\.json|workspace-client\.js|portfolio-ui\/portfolio-app\.js)$/);
  const target=new URL(url,base);
  const first=await fetch(target);
  assert.equal(first.status,200);assert.match(first.headers.get('content-type'),type);
  assert.equal(first.headers.get('cache-control'),'private, no-cache');
  const bytes=Buffer.from(await first.arrayBuffer()),digest=sha(bytes),tag=first.headers.get('etag');
  assert.ok(tag?.includes(digest),'strong asset content identity');
  if(url.includes('editor-static-'))assert.ok(url.includes(digest),'hashed route matches actual bytes');
  if(exact)assert.deepEqual(bytes,exact);
  const second=await fetch(target,{headers:{'If-None-Match':tag}});
  assert.equal(second.status,304,'authorized static revalidation');
  assert.equal((await second.arrayBuffer()).byteLength,0);
  return bytes;
}
(async()=>{
  const response=await fetch(base);
  assert.equal(response.status,200);
  const served=await response.text();
  assert.ok(Buffer.byteLength(served,'utf8')<1200*1024,'served editor shell exceeds initial payload budget');
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.ok(served.includes('<meta name="application-version" content="'+browserVersion+'">'));
  assert.ok(served.includes('<meta name="nsp-persistence-mode" content="sqlserver-mig003">'));
  assert.ok(served.includes('<title>NSP Portfolio Builder</title>'));
  assert.match(served,/<div id="portfolio-root">/);
  assert.doesNotMatch(served,/NSP:provider-config|NSP:compose|SERVER_TRANSPORT_REQUIRED|@@NSP_BROWSER_VERSION@@/);
  const entries=[...served.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/gi)].map(m=>m[1]);
  assert.deepEqual(entries,['./portfolio-ui/portfolio-app.js'],'one actual browser entry; no classic dual boot');
  assert.match(served,/<script type="module" src="\.\/portfolio-ui\/portfolio-app\.js"><\/script>/);
  const publish=process.env.NSP_PORTFOLIO_SMOKE_PUBLISH_DIR;
  if(publish)assert.ok(path.isAbsolute(publish),'smoke publish directory must be absolute');
  const bundle=await asset(entries[0],/javascript/,publish?fs.readFileSync(path.join(publish,'EditorSource','frontend','portfolio-app.js')):undefined);
  assert.ok(bundle.length>10000,'served app is not a placeholder');
  await asset('./workspace-client.js',/javascript/,fs.readFileSync(path.join(root,'server','Editor','workspace-client.js')));
  for(const [kind,file] of [['world','world-countries.vector.json'],['iran','iran-provinces.vector.json']]){
    const exact=fs.readFileSync(path.join(root,'docs','map-sources',file));
    const hash=sha(exact),url='./editor-static-'+hash+'.json';
    const bytes=await asset(url,/application\/json/,exact);
    assert.ok(JSON.parse(bytes.toString('utf8')).provinces.length>0,kind+' map features');
    if(kind==='world'){
      const compressed=await fetch(new URL(url,base),{headers:{'Accept-Encoding':'gzip'}});
      assert.equal(compressed.status,200);assert.equal(compressed.headers.get('content-encoding'),'gzip');
      assert.match(compressed.headers.get('vary'),/Accept-Encoding/i);
      assert.deepEqual(Buffer.from(await compressed.arrayBuffer()),bytes);
    }
  }
  const unavailable=await fetch(base+'api/v1/workspace',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(unavailable.status,503);assert.match(unavailable.headers.get('cache-control'),/no-store/);
  assert.equal(unavailable.headers.get('content-encoding'),null);
  const bogus=await fetch(base+'editor-static-'+'0'.repeat(64)+'.json');
  assert.equal(bogus.status,404);assert.match(bogus.headers.get('cache-control'),/no-store/);
  const read=relative=>fs.readFileSync(path.join(root,relative),'utf8').replace(/\r\n/g,'\n');
  const nav=read('server/Editor/parts/scripts/v222-navigation-print.js');
  const groups=nav.match(/const groups=\[([\s\S]*?)\];\s*menuGroups\.splice\(0,menuGroups\.length,\.\.\.groups\);/)?.[1];
  assert.ok(groups,'final legacy route registry');
  assert.equal((groups.match(/\['v353components','کامپوننت‌های من'\]/g)||[]).length,1);
  assert.ok(groups.indexOf("['v353components','کامپوننت‌های من']")>groups.indexOf("['عملیات',["));
  const app=read('server/Frontend/src/PortfolioApp.tsx');
  // The actual shared menu registry now owns the mapping. Execute its TypeScript
  // implementation, rather than looking for the obsolete map expression in JSX.
  const registryPath=path.join(root,'server','Frontend','src','main-menu.tsx');
  const frontendRequire=require('node:module').createRequire(registryPath);
  const ts=frontendRequire('typescript');
  const compiled=ts.transpileModule(fs.readFileSync(registryPath,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}
  }).outputText;
  let locale='en';
  const moduleExports={};
  // Isolate only the locale presentation function; real registry and JSX/icon
  // constructors execute. No test fixture calls or modifies product storage.
  const localRequire=name=>name==='./language'?{t:key=>locale+':'+key}:frontendRequire(name);
  new Function('require','exports',compiled)(localRequire,moduleExports);
  const {buildMainMenuRegistry,mainMenuItems}=moduleExports;
  // Actual base grouped routes in the legacy source plus later runtime routes.
  const effective=JSON.parse(JSON.stringify(require('node:vm').runInNewContext('['+groups+']')));
  effective[1][1].push(['nsp-component-editor','ویرایشگر کامپوننت'],['graphics-diagnostics','عیب‌یابی گرافیک'],['v355-data-profiles','کوئری‌ها']);
  effective.push(['ساختار کاتالوگ',[['editorial-sections','سکشن‌ها']]]);
  const inputBefore=JSON.stringify(effective);
  const registry=buildMainMenuRegistry(effective);
  assert.deepEqual(registry.map(e=>e.id),['dashboard','group-file','group-actions','group-catalog-structure']);
  const flatten=items=>items.flatMap(item=>item.children?flatten(item.children):[item.key]);
  const expected=['dashboard',...effective.flatMap(([,children])=>children.map(([id])=>id))];
  for(const lang of ['en','fa']){
    locale=lang;
    const items=mainMenuItems(registry);
    assert.deepEqual(flatten(items),expected,'all source routes preserved exactly once and in order');
    assert.equal(new Set(flatten(items)).size,expected.length);
    assert.ok(items.every(item=>item.icon&&item.label.startsWith(lang+':')));
    assert.ok(items.slice(1).every(item=>item.children.every(child=>child.icon&&child.label.startsWith(lang+':'))));
  }
  assert.equal(JSON.stringify(effective),inputBefore,'translation and registry never mutate the supplied engine data');
  const reduced=buildMainMenuRegistry([['فایل',[['v76projects','پروژه‌ها']]],['گروه آزمایشی',[['test-route','عنوان']]]]);
  assert.deepEqual(flatten(mainMenuItems(reduced)),['dashboard','v76projects','test-route'],'registry does not invent omitted/unauthorized engine routes');
  assert.equal(reduced[2].id,'group-legacy-'+encodeURIComponent('گروه آزمایشی'));
  // Static wiring is a separate assertion: all three rendered menus use the same
  // items and the guarded navigate handler. Full real clicks remain browser tests.
  assert.match(app,/const items=mainMenuItems\(buildMainMenuRegistry\(engine\.menu\)\)/);
  assert.equal((app.match(/<Menu (?:mode="inline"|mode="horizontal")[^>]*items=\{items\}[^>]*onClick=\{\(\{key\}\)=>void navigate\(key\)\}/g)||[]).length,3);
  assert.match(app,/const navigate=async\(destination:string\)=>\{if\(await runtime\.navigate\(destination\)\)/);
  const pageModel=read('server/Editor/parts/scripts/v137-page-first-model.js');
  assert.match(pageModel,/if\(tab==='v353components'\)\{/);
  assert.match(pageModel,/function componentsPage\(\)/);
  const tray=read('server/Editor/parts/scripts/nsp-tray.js');
  assert.doesNotMatch(tray,/\btoolbox\(\);/);
  assert.match(tray,/group\('Data Context','data-nsp-data-tools','data'\)/);
  assert.match(tray,/data-nsp-tray-resize/);
  assert.match(tray,/data-nsp-control-type/);
  assert.match(read('server/Editor/parts/styles/nsp-tray.css'),/background:#eef7fc/);
  assert.match(tray,/toolboxButton\('Component Editor'/);
  console.log('PASS V'+browserVersion+' actual React shell, single boot, exact asset identity, compression, fail-closed storage and source navigation contracts.');
})().catch(error=>{console.error(error);process.exitCode=1;});
