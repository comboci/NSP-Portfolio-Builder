'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {hex,fallback}=require('./sha256-http.js');
test('HTTP SHA-256 matches Node reference on padding boundaries, UTF8, random and large inputs',async()=>{
 for(const data of [Buffer.alloc(0),Buffer.from('abc'),Buffer.from('آزمون فارسی'),...([1,55,56,63,64,65,127,128,129,4096,1048576].map(n=>crypto.randomBytes(n)))]){
  const expected=crypto.createHash('sha256').update(data).digest('hex');
  assert.equal(fallback(data),expected);assert.equal(await hex(data),expected);
 }
});
