const fs=require('node:fs'),assert=require('node:assert/strict');
const file='server/Editor/parts/scripts/v355-data-query.js';
function load(root){const q=fs.readFileSync(root+'/'+file,'utf8');return new Function('V','state',q.slice(q.indexOf(" 'use strict';"),q.indexOf(' async function api('))+'\nreturn validateGlobalQueries;')({nsp:{}},{});}
const before=load('old'),now=load('repo');
const a={field:'hotelStars',operator:'eq',value:5},b={field:'portfolioYear',operator:'eq',value:2025};
const p={entity:'projects',filter:{logic:'and',children:[a,b]},sort:'id',descending:false};
const x={id:'query-1',revision:'r1',name:'Hotels',...p,selections:[p],relationMode:'separate',relationLogic:'and'};
const same={...x,filter:{children:[{value:5,field:'hotelStars',operator:'eq'},{operator:'eq',value:2025,field:'portfolioYear'}],logic:'and'}};
assert.throws(()=>before({globalQueries:[same]}),/Invalid query relationship/); assert.doesNotThrow(()=>now({globalQueries:[same]}));
assert.throws(()=>now({globalQueries:[{...x,filter:{logic:'and',children:[b,a]}}]}),/Invalid query relationship/);
console.log('3 exact ordinary checks: old object ordering negative, current nested property-order positive, actual array order distinct');
