'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const read=f=>fs.readFileSync(path.resolve(__dirname,'../..',f),'utf8').replace(/\r\n/g,'\n');
test('INT-01 retained activation has a single intact parameter block and versioned ReleaseId',()=>{
 const script=read('deployment/Activate-NSPPortfolioRelease.ps1');
 const expected=String.raw`    [Parameter(ParameterSetName='Retained',Mandatory)][ValidatePattern('^(?:0\.4\.[0-9]+|[1-9][0-9]*\.0\.0)-[a-f0-9]{12}$')][string]$ReleaseId,`;
 assert.equal(script.split(expected).length,2);
 for(const anchor of ['[CmdletBinding(', '[switch]$Apply', '$lock=[Threading.Mutex]::new(', '# Durable evidence before a path switch.']){
  assert.equal(script.split(anchor).length,2,'duplicated/missing activation anchor '+anchor);
 }
 const regex=new RegExp(script.match(/\[ValidatePattern\('([^']+)'\)\]\[string\]\$ReleaseId/)[1]);
 for(const ok of ['0.4.10-0123456789ab','363.0.0-abcdef012345'])assert.ok(regex.test(ok));
 for(const bad of ['363.1.0-abcdef012345','../363.0.0-abcdef012345','363.0.0-abcdef012345/extra'])assert.ok(!regex.test(bad));
});
