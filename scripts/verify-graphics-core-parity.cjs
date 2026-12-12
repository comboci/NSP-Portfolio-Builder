// Source-only check for the current server editor. No app, build or native UI.
'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const root=join(__dirname,'..');
const {assembleEditor}=require('../server/Editor/assemble-editor.cjs');
const expected=['affine','scene','selection-geometry','smart-guides','component-revisions',
 'auto-layout','rich-text','image-treatment','diagnostics','print-policy','print-sampling'];
const html=assembleEditor(root);
const entries=[...html.matchAll(/<script\b[^>]*\bid=["']nsp-graphics-core-([\w-]+)["'][^>]*>([\s\S]*?)<\/script>/g)];
if(JSON.stringify(entries.map(m=>m[1]))!==JSON.stringify(expected))throw Error('Unexpected, duplicate or misordered core scripts');
for(const [,name,body] of entries){
 const authored=readFileSync(join(root,'server','Editor','parts','scripts','nsp-graphics-core-'+name+'.js'));
 const mirror=readFileSync(join(root,'graphics-core',name+'.js'));
 // The authored server part includes the historical opening-tag LF.
 if(!authored.equals(Buffer.from(body))||!authored.equals(Buffer.concat([Buffer.from('\n'),mirror])))
  throw Error('Graphics core parity mismatch: '+name);
 console.log(name,createHash('sha256').update(authored).digest('hex'));
}
