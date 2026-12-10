
(() => {
  'use strict';
  let discovered = new Map();
  const manual = new Map();
  let pendingLoad;

  function familyName(value) {
    if (typeof value !== 'string') return '';
    const name = value.trim().normalize('NFC');
    // One family, never a CSS list, rule or resource reference.
    if (!name || name.length > 120 || !/[\p{L}\p{N}]/u.test(name) ||
        !/^[\p{L}\p{M}\p{N}\p{Zs}\u200c\u200d_.+'’&()\-]+$/u.test(name)) return '';
    return name;
  }

  const key = name => name.toLowerCase();
  function families() {
    const names = new Map([...manual, ...discovered]);
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }
  function cssFamily(name) {
    const family = familyName(name);
    return family ? '"' + family + '"' : '';
  }
  async function discover() {
    if (typeof window.queryLocalFonts !== 'function')
      return {status: 'unsupported', families: families()};
    try {
      const faces = await window.queryLocalFonts();
      const next = new Map();
      for (const face of faces) {
        const name = familyName(face.family);
        if (name && !next.has(key(name))) next.set(key(name), name);
      }
      discovered = next;
      return {status: 'ok', families: families()};
    } catch (err) {
      const denied = ['NotAllowedError', 'SecurityError'].includes(err?.name);
      return {status: denied ? 'denied' : 'unavailable', families: families()};
    }
  }
  function load() {
    // Invoke the permission-sensitive API in the caller's user gesture.
    if (!pendingLoad) pendingLoad = discover().finally(() => { pendingLoad = null; });
    return pendingLoad;
  }
  async function add(value) {
    let family = familyName(value);
    const result = status => ({status, family, families: families()});
    if (!family) return result('invalid');
    const id = key(family);
    if (discovered.has(id)) {
      family = discovered.get(id);
      return result('ok');
    }
    let status = 'unverified';
    if (typeof window.FontFace === 'function') {
      try {
        // Temporary face is never registered or read. Some browsers restrict local lookups.
        await new window.FontFace('NSPLocalFontProbe', 'local(' + cssFamily(family) + ')').load();
        status = 'ok';
      } catch { /* The browser can still try the requested family when rendering. */ }
    }
    manual.set(id, family);
    return result(status);
  }
  function installedFamilies() {
    return [...discovered.values()].sort((a, b) => a.localeCompare(b));
  }
  window.NspSystemFonts = Object.freeze({families, installedFamilies, load, add, cssFamily, isFamily: name => !!familyName(name)});
})();
