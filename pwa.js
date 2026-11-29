/* Shared PWA controls for additional tools. Registration stays at the app root. */
(() => {
  'use strict';
  const workerURL = new URL('./sw.js', document.currentScript.src);
  const $ = id => document.getElementById(id);
  let prompt, registration, ready = false, reload = false;
  function status() { $('offline-status').textContent = ready ? (navigator.onLine ? '準備完了。HPwr・GPの両方をオフラインで使えます。' : 'オフラインで利用中。計算と端末内保存を使えます。') : 'オフラインの準備中です。初回はインターネット接続が必要です。'; }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('install').hidden = false; });
  $('install').addEventListener('click', async () => { if (prompt) { const p = prompt; prompt = null; $('install').hidden = true; await p.prompt(); } });
  window.addEventListener('appinstalled', () => { prompt = null; $('install').hidden = true; });
  if (!('serviceWorker' in navigator) || !window.isSecureContext || location.protocol === 'file:') { $('offline-status').textContent = 'オフライン利用にはHTTPS（開発時はlocalhost）が必要です。'; return; }
  window.addEventListener('online', status); window.addEventListener('offline', status);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reload) location.reload(); });
  $('update').addEventListener('click', () => { if (registration?.waiting) { reload = true; registration.waiting.postMessage({ type: 'SKIP_WAITING' }); } });
  navigator.serviceWorker.register(workerURL, { updateViaCache: 'none' }).then(reg => {
    registration = reg;
    const update = () => { $('update-box').hidden = !(reg.waiting && navigator.serviceWorker.controller); };
    const watch = () => reg.installing?.addEventListener('statechange', update);
    update(); watch(); reg.addEventListener('updatefound', watch);
    return navigator.serviceWorker.ready;
  }).then(() => { ready = true; status(); }).catch(() => { $('offline-status').textContent = 'オフラインの準備ができませんでした。接続・ブラウザ設定を確認して再読込してください。'; });
})();
