'use strict';
// Run against the anonymous loopback HTTP smoke server; no operational database.
const assert=require('node:assert/strict');
const version=require('../../deployment.manifest.json').version;
assert.match(version,/^[1-9]\d*\.0\.0$/);
const browserVersion=Number(version.split('.')[0]);
(async()=>{
  const response=await fetch('http://127.0.0.1:5098/');
  assert.equal(response.status,200);
  const served=await response.text();
  assert.ok(Buffer.byteLength(served,'utf8')<1200*1024,'served editor shell exceeds initial payload budget');
  assert.match(response.headers.get('cache-control'),/no-store/);
  const base='http://127.0.0.1:5098/',crypto=require('node:crypto');
  async function asset(url,type){
    assert.match(url,/^\.\/editor-static-[a-f0-9]{64}\.(?:js|css|json)$/);
    const first=await fetch(new URL(url,base));
    assert.equal(first.status,200);assert.match(first.headers.get('content-type'),type);
    assert.equal(first.headers.get('cache-control'),'private, no-cache');
    const bytes=Buffer.from(await first.arrayBuffer()),digest=crypto.createHash('sha256').update(bytes).digest('hex');
    assert.ok(url.includes(digest));const tag=first.headers.get('etag');assert.ok(tag?.includes(digest));
    const second=await fetch(new URL(url,base),{headers:{'If-None-Match':tag}});
    assert.equal(second.status,304,'authorized static revalidation');
    assert.equal((await second.arrayBuffer()).byteLength,0);
    return bytes;
  }
  let html=served;
  for(const id of ['nsp-app-bootstrap','nsp-editor-engine']){
    const tag=served.match(new RegExp('<script id="'+id+'" src="([^"]+)"></script>'));
    assert.ok(tag,'external classic script '+id);
    const body=await asset(tag[1],/javascript/);
    html=html.replace(tag[0],()=>'<script id="'+id+'">'+body.toString('utf8')+'</script>');
  }
  const cssTag=served.match(/<link id="nsp-initial-css" rel="stylesheet" href="([^"]+)">/);
  assert.ok(cssTag);const css=await asset(cssTag[1],/text\/css/);
  assert.match(css.toString('utf8'),/url\("\.\/fonts\/source-sans-pro-bold\.woff2"\)/);
  html=html.replace(cssTag[0],()=>'<style>'+css.toString('utf8')+'</style>');
  for(const kind of ['world','iran']){
    const d=JSON.parse(served.match(new RegExp('<script id="nsp-'+kind+'-map-data" type="application/json">([^<]+)</script>'))[1]);
    assert.equal(d.external,true);assert.equal(d.kind,kind);
    const bytes=await asset('./editor-static-'+d.sha256+'.json',/application\/json/);
    assert.equal(bytes.length,d.bytes);assert.ok(JSON.parse(bytes.toString('utf8')).provinces.length>0);
    if(kind==='world'){
      const compressed=await fetch(new URL('./editor-static-'+d.sha256+'.json',base),{headers:{'Accept-Encoding':'gzip'}});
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
  const raw=await fetch(base+'workspace-client.js');const tag=raw.headers.get('etag');
  assert.ok(tag);await raw.arrayBuffer();
  assert.equal((await fetch(base+'workspace-client.js',{headers:{'If-None-Match':tag}})).status,304);
  assert.ok(html.includes('<meta name="application-version" content="'+browserVersion+'">'));
  assert.ok(html.includes('<title>NSP Portfolio Builder — Version '+browserVersion+'</title>'));
  assert.ok(html.includes('id="nsp-app-version">Version '+browserVersion+'</small>'));
  assert.ok(html.includes('<meta name="nsp-persistence-mode" content="sqlserver-mig003">'));
  assert.doesNotMatch(html,/NSP:provider-config|NSP:compose|SERVER_TRANSPORT_REQUIRED|@@NSP_BROWSER_VERSION@@/);
  const dependencyOrder=['id="nsp-sha256-http"','id="nsp-resume-map"','id="nsp-app-bootstrap"','src="./workspace-client.js"','id="nsp-server-storage"','id="v74-storage"'];
  const offsets=dependencyOrder.map(x=>html.indexOf(x));assert.ok(offsets.every((x,i)=>x>=0&&(!i||x>offsets[i-1])));
  const nav=html.match(/<script id="v222-navigation-print">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(nav,'final navigation script');
  const groups=nav.match(/const groups=\[([\s\S]*?)\];\s*menuGroups\.splice\(0,menuGroups\.length,\.\.\.groups\);/)?.[1];
  assert.ok(groups,'final menu replacement');
  assert.match(groups,/\['عملیات',\[/);
  assert.equal((groups.match(/\['v353components','کامپوننت‌های من'\]/g)||[]).length,1,'My Components in final Operations menu');
  const route=groups.indexOf("['v353components','کامپوننت‌های من']");
  assert.ok(route>groups.indexOf("['عملیات',["),'My Components belongs to Operations');
  assert.equal((html.match(/\btoolbox\(\);/g)||[]).length,0,'legacy Toolbox component panel must not mount');
  assert.match(html,/if\(tab==='v353components'\)\{/);
  assert.match(html,/function componentsPage\(\)/);
  assert.match(html,/group\('Data Context','data-nsp-data-tools','data'\)/);
  assert.match(html,/data-nsp-tray-resize/);
  assert.match(html,/data-nsp-control-type/);
  assert.match(html,/background:#eef7fc/);
  assert.match(html,/toolboxButton\('Component Editor'/);
  console.log('PASS V'+browserVersion+' served release labels, final Operations route, Toolbox removal and NSP style anchors.');
})().catch(error=>{console.error(error);process.exitCode=1;});
