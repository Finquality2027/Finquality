/* FinQuality - service worker: arranque sin conexión y avisos. */
var V = 'fq-ce8f8601d1', API = "https://script.google.com/macros/s/AKfycbxWFsee3bWsDnZTezFyKX6ps5LJhza6J42_nziz2ZzfO-DHLjwco6lzrBpMvmLwgMrc/exec";
var SHELL = ['./', 'manifest.webmanifest', 'icons/logo.png', 'icons/logo-noche.png', 'icons/icon-192.png', 'icons/badge-96.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  if (!/^https?:/.test(r.url)) return;   // archivos temporales (blob:) y datos: los maneja el navegador
  var u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    var raiz = new URL('./', location.href).pathname;
    if (u.pathname !== raiz && u.pathname !== raiz + 'index.html') {   // otra página del sitio (el lector de resúmenes): no pisa la portada guardada
      e.respondWith(fetch(r).then(function (x) {
        if (x.ok) { var cl = x.clone(); caches.open(V).then(function (c) { c.put(r, cl); }); }
        return x;
      }).catch(function () { return caches.match(r); }));
      return;
    }
    // la app: primero la red (para tomar versiones nuevas), si no hay conexión la guardada
    e.respondWith(fetch(r).then(function (x) {
      if (x.ok) { var cp = x.clone(); caches.open(V).then(function (c) { c.put('./', cp); }); }
      return x;
    }).catch(function () { return caches.match('./'); }));
    return;
  }
  e.respondWith(caches.match(r).then(function (m) {
    return m || fetch(r).then(function (x) {
      if (x.ok) { var cp = x.clone(); caches.open(V).then(function (c) { c.put(r, cp); }); }
      return x;
    });
  }));
});

function idbGet(k) {
  return new Promise(function (ok) {
    try {
      var r = indexedDB.open('fq', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('t'); };
      r.onerror = function () { ok(null); };
      r.onsuccess = function () {
        try { var q = r.result.transaction('t').objectStore('t').get(k); q.onsuccess = function () { ok(q.result || null); }; q.onerror = function () { ok(null); }; }
        catch (err) { ok(null); }
      };
    } catch (err) { ok(null); }
  });
}

/* El aviso llega vacío (por los servidores de Google o Apple no pasa ningún dato del cliente).
   El texto se pide a FinQuality con la sesión guardada en el dispositivo. */
self.addEventListener('push', function (e) {
  e.waitUntil((function () {
    var d = null;
    try { d = e.data ? e.data.json() : null; } catch (err) { d = null; }
    var p = d ? Promise.resolve(d) : idbGet('_ses').then(function (s) {
      if (!s || !s.ms || !s.ms.length) return null;
      return Promise.all(s.ms.map(function (m) {
        return fetch(API, { method: 'POST', body: JSON.stringify({ app: 'aviso', mail: m.mail, tk: m.tk }), cache: 'no-store' })
          .then(function (x) { return x.json(); }).then(function (j) { return j && j.ok ? j.aviso : null; }).catch(function () { return null; });
      })).then(function (as) {
        as = as.filter(Boolean).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
        return as[0] || null;
      });
    }).catch(function () { return null; });
    return p.then(function (a) {
      a = a || { t: 'FinQuality', b: 'Hay novedades en tu tablero.' };
      return self.registration.showNotification(String(a.t || 'FinQuality').slice(0, 80), {
        body: String(a.b || '').slice(0, 240), icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
        tag: a.k ? 'fq-' + a.k : 'fq', data: { k: a.k || '' }
      });
    });
  })());
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var k = (e.notification.data && e.notification.data.k) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) {
      if ('focus' in cs[i]) { cs[i].postMessage({ fq: 'abrir', k: k }); return cs[i].focus(); }
    }
    return self.clients.openWindow(k ? './?k=' + k : './');
  }));
});
