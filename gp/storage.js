(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'));
  else root.GPStorage = factory(root.GPModel);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (model) {
  'use strict';
  const KEY = 'livly-tools:gp:v1';
  function load(storage, fallback) {
    try {
      const raw = storage.getItem(KEY);
      if (raw === null) return { settings: fallback, status: 'empty' };
      if (raw.length > 150000) throw new Error('Too large');
      const data = JSON.parse(raw);
      if (data.version !== 1) throw new Error('Unknown version');
      return { settings: model.normalize(data.settings), status: 'restored' };
    } catch { return { settings: fallback, status: 'unavailable' }; }
  }
  function save(storage, settings) {
    try { storage.setItem(KEY, JSON.stringify({ version: 1, settings: model.normalize(settings) })); return true; }
    catch { return false; }
  }
  function clear(storage) { try { storage.removeItem(KEY); return true; } catch { return false; } }
  return { KEY, load, save, clear };
});
