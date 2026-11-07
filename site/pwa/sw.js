// A small service worker: it lets the browser offer to install the site as an app, and shows a calm page instead of the browser's error when there is no network.
// It keeps NOTHING: no files, no members' data and no answers from the database. Only opening a page passes through here, straight to the network.
// Chrome ignores a fetch handler that does nothing, and without a real one it does not offer the install in the address bar (Chrome 112 and later).
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  // clears anything an earlier version of this file may have stored, then takes over the open pages
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});

var OFFLINE = '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>לדעת</title>' +
  '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f6f5;color:#14202b;font-family:"Assistant","Segoe UI",Arial,sans-serif}' +
  'main{max-width:420px;padding:32px;text-align:center;line-height:1.7}h1{margin:0 0 8px;font-size:1.4rem;color:#23405e}' +
  'button{margin-top:16px;padding:8px 20px;border:1px solid #23405e;border-radius:8px;background:#23405e;color:#fff;font:inherit;cursor:pointer}</style>' +
  '<main><h1>אין כרגע חיבור לרשת</h1><p>מה שכתבתם לפני הניתוק שמור בדפדפן, ויישלח כשהחיבור יחזור.</p><button onclick="location.reload()">לנסות שוב</button></main>';

// pages only: everything else (the database, files, the live connection) never comes here
self.addEventListener("fetch", function (e) {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(function () {
    return new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }));
});
