'use strict';
// Run against the anonymous loopback HTTP smoke server; no operational database.
const assert=require('node:assert/strict');
(async()=>{
  const response=await fetch('http://127.0.0.1:5098/');
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/<meta name="application-version" content="358">/);
  assert.match(html,/<title>NSP Portfolio Builder — Version 358<\/title>/);
  assert.match(html,/id="nsp-app-version">Version 358<\/small>/);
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
  console.log('PASS V358 served release labels, final Operations route, Toolbox removal and NSP style anchors.');
})().catch(error=>{console.error(error);process.exitCode=1;});
