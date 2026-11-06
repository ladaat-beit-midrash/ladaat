// A minimal service worker: it only lets the browser offer to install the site as an app.
// It keeps NOTHING: no files, no members' data and no answers from the database. Every request goes to the network as if it were not here.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  // clears anything an earlier version of this file may have stored, then takes over the open pages
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
// no respondWith(): the browser handles the request itself, over the network
self.addEventListener("fetch", function () {});
