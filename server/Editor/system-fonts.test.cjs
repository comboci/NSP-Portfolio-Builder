'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const template = fs.readFileSync(path.join(__dirname, 'portfolio-editor.html.in'), 'utf8');
const script = template.match(/<script id="system-fonts">([\s\S]*?)<\/script>/)[1];
function setup(browser = {}) {
  vm.runInNewContext(script, {window: browser});
  return browser.NspSystemFonts;
}

test('discovery starts during the gesture, shares a pending request and refreshes installed families', async () => {
  let finish, calls = 0;
  const browser = {queryLocalFonts() {
    calls++;
    return new Promise(resolve => { finish = resolve; });
  }};
  const fonts = setup(browser);
  assert.equal(calls, 0);
  const first = fonts.load();
  assert.equal(calls, 1);
  assert.equal(fonts.load(), first);
  finish([{family: 'Segoe UI'}, {family: 'Arial'}, {family: 'segoe ui'}]);
  assert.equal((await first).status, 'ok');
  assert.deepEqual([...fonts.installedFamilies()], ['Arial', 'Segoe UI']);
  assert.equal((await fonts.add('SEGOE UI')).family, 'Segoe UI');

  await fonts.add('B Nazanin');
  const second = fonts.load();
  finish([{family: 'Vazirmatn'}]);
  await second;
  assert.deepEqual([...fonts.installedFamilies()], ['Vazirmatn']);
  assert.deepEqual([...fonts.families()], ['B Nazanin', 'Vazirmatn']);
});

test('permission refusal allows manual entry and the next gesture can retry', async () => {
  const browser = {queryLocalFonts: async () => {
    throw Object.assign(new Error('Permission dismissed'), {name: 'NotAllowedError'});
  }};
  const fonts = setup(browser);
  assert.equal((await fonts.load()).status, 'denied');
  assert.equal((await fonts.add('وزیرمتن')).status, 'unverified');
  browser.queryLocalFonts = async () => [{family: 'وزیرمتن'}];
  assert.equal((await fonts.load()).status, 'ok');
  assert.deepEqual([...fonts.families()], ['وزیرمتن']);
});

test('HTTP and restricted browsers accept a single named family without persisting the inventory', async () => {
  const accesses = [];
  const browser = {};
  for (const name of ['localStorage', 'sessionStorage', 'indexedDB', 'fetch']) {
    Object.defineProperty(browser, name, {get() { accesses.push(name); }});
  }
  const fonts = setup(browser);
  assert.equal((await fonts.load()).status, 'unsupported');
  assert.equal((await fonts.add(' B Yekan ')).family, 'B Yekan');
  const sources = [];
  browser.FontFace = class {
    constructor(alias, source) { sources.push(source); }
    async load() { throw new Error('Local font lookup blocked'); }
  };
  assert.equal((await fonts.add('B Titr')).status, 'unverified');
  assert.deepEqual(sources, ['local("B Titr")']);
  assert.deepEqual([...fonts.installedFamilies()], []);
  assert.deepEqual([...fonts.families()], ['B Titr', 'B Yekan']);
  assert.deepEqual([...setup(browser).families()], []);
  assert.deepEqual(accesses, []);
});

test('manual input rejects CSS, markup, lists and overlong names before a local lookup', async () => {
  let probes = 0;
  const fonts = setup({FontFace: class {
    constructor() { probes++; }
    async load() {}
  }});
  for (const input of ['', null, 'a'.repeat(121), 'Arial, serif', 'a; color:red',
    'url(https://example.test/x)', '</style>', 'A"B', 'A\nB']) {
    assert.equal((await fonts.add(input)).status, 'invalid');
    assert.equal(fonts.cssFamily(input), '');
  }
  assert.equal(probes, 0);
  assert.deepEqual([...fonts.families()], []);
  assert.equal((await fonts.add('IranSans (FaNum)')).status, 'ok');
  assert.equal(fonts.cssFamily('IranSans (FaNum)'), '"IranSans (FaNum)"');
  assert.equal(probes, 1);
});
