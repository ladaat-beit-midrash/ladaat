// The site's service worker: it keeps the app's shell in this browser, so the site opens and shows what was saved even with no network
// (the content itself is kept by the page, in IndexedDB: site/db.js "offline copy"). It never touches the database, the live connection,
// uploaded files or anything that is not a plain GET.
//   the page, db.js, config.js: from the network first (so an upload is seen at once), the kept copy only when the network fails or hangs
//   the fonts, the database library from the CDN, the icons and the photos: the kept copy first, refreshed in the background
//   the site's style and script (app/kikar.<fingerprint>.css/.js): kept at install, then always the kept copy (a new site is a new name)
// VERSION is stamped by site\build.ps1 on every build; a new version is a new service worker, and its activation clears the old shell.
var VERSION = "__LADAAT_BUILD__";
var SHELL = "ladaat-shell-" + VERSION, STATIC = "ladaat-static-2", MEDIA = "ladaat-media-2";   // 2 (16.11.2026): the old store could hold a filter's blank stand-in for a photo; static 2 (23.11.2026): the same for the key guide's pictures
// the database library came from this CDN address until 15.12.2026; now it is one of the APP files (app/supabase.<fingerprint>.js,
// site/tools/page-split.js). The address stays routed below only for a page of an older version still open somewhere
var SUPA = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js";
// the PDF viewer (site/src/js/29 loadPdfJs), a fixed version: kept at install and from its first use, so a PDF kept on the computer opens
// also with no network (Yossi 9.12.2026: "הקובץ לא זמין" offline; the viewer itself was never kept)
var PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/", PDFJS_FILES = [PDFJS + "pdf.min.js", PDFJS + "pdf.worker.min.js"];
// the site's fonts, exactly as the page asks for them (site/src/shell/head.html; the same address, or the page would not find them)
var FONTS = "https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@400;500;600;700;900&family=Noto+Rashi+Hebrew:wght@400;600&family=Suez+One&family=Heebo:wght@400;500;600;700&family=Noto+Sans+Hebrew:wght@400;500;600;700&display=swap";
// the site's style and script, in their own files named by their content (site/tools/page-split.js stamps the names here on every build)
var APP = ["__LADAAT_APP__"].filter(function (u) { return u.indexOf("app/") === 0; });
var PRECACHE = ["./", "db.js", "config.js", "manifest.webmanifest", "favicon.svg", "offline-app", "offline-file.js", "offline.webmanifest"];   // icon-192.png: keepMore()
var MEDIA_MAX = 80;   // photos kept at most; the oldest go first

self.addEventListener("install", function (e) {
  // each file on its own: one that a filter blocks does not stop the rest
  e.waitUntil(caches.open(SHELL).then(function (c) {
    // ביצועים (20.12.2026, מהירות אצל מי שמשתמש בסינון): the page has just loaded these same files, so the browser's own copy is used and nothing
    // is downloaded twice (first visit before: ~745KB again, each scanned a second time by a filter). The app files are named by their content, so
    // the copy is always the right one (ownApp still checks it is the site's own answer); the page, db.js and config.js ask the server
    // "did this change?" (no-cache: a small answer when not, the whole file when yes) instead of always downloading again (was "reload")
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: "no-cache" })).catch(function () {}); }).concat(APP.map(function (u) {
      return fetch(new Request(u)).then(function (r) { if (ownApp(r, u)) return c.put(new URL(u, location.href).href, r); }).catch(function () {});
    })));
  }).then(function () { return self.skipWaiting(); }));
});
// ביצועים (20.12.2026): what is kept only for use without a network and is not needed to open the site (the fonts with every file their sheet names, the
// PDF viewer, the big icon: ~540KB) is no longer fetched at install, where it shared a slow line with the member's first sign-in (measured, slow
// 3G: a first small request right after the page opened took 7s, and 0.6s with nothing else on the line). The page asks for it once its own
// downloads are quiet (site/src/js/01-core-switches.js, "ladaat-keep-more"). What the page really uses is kept on its first use in any case (keptFirst)
function keepMore() {
  // fetched and put by hand: cache.add refuses an answer it cannot read, and the CDN answers openly (CORS), so the copy is a real one
  return caches.open(STATIC).then(function (c) {
    var keep = function (u) {
      return c.match(u).then(function (hit) { return hit || fetch(u, { mode: "cors", credentials: "omit" }).then(function (r) { if (r.ok) return c.put(u, r); }); }).catch(function () {});
    };
    // the fonts too, with every font file their stylesheet names, so even the first opening without a network looks like the site
    var fonts = fetch(FONTS, { mode: "cors", credentials: "omit" }).then(function (r) {
      if (!r.ok) return;
      return c.put(FONTS, r.clone()).then(function () { return r.text(); }).then(function (css) {
        var urls = [], re = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g, m;
        while ((m = re.exec(css))) urls.push(m[1]);
        return Promise.all(urls.map(keep));
      });
    }).catch(function () {});
    return Promise.all([fonts].concat(PDFJS_FILES.map(keep)));
  }).then(function () {
    return caches.open(SHELL).then(function (c) { return c.match("icon-192.png").then(function (hit) { return hit || c.add(new Request("icon-192.png", { cache: "no-cache" })); }); }).catch(function () {});
  });
}
var keptMore = false;
self.addEventListener("message", function (e) {
  if (!e.data || e.data.type !== "ladaat-keep-more" || keptMore) return;
  keptMore = true;
  e.waitUntil(keepMore().catch(function () { keptMore = false; }));
});
// a new version takes over the open pages at once, and tells them (the page reloads itself at a quiet moment: 01-core-switches);
// a page in the background (or not in focus) is simply loaded again, so even a page from before this code learned to listen gets the new version
self.addEventListener("activate", function (e) {
  var keep = [SHELL, STATIC, MEDIA], replaced = false;
  // an open page is loaded again only when an older version of the site really was here (not on the very first install), and only a hidden one:
  // a page the member sees (even one not focused) gets a quiet "רענון" button instead (site/src/js/01-core-switches.js, swOffer; Moshe 18.11.2026)
  e.waitUntil(caches.keys().then(function (ks) { replaced = ks.some(function (k) { return /^ladaat-shell-/.test(k) && k !== SHELL; }); return Promise.all(ks.filter(function (k) { return keep.indexOf(k) === -1; }).map(function (k) { return caches.delete(k); })); })
    .then(function () { return self.clients.claim(); })
    .then(function () { return self.clients.matchAll({ type: "window" }); })
    .then(function (list) {
      list.forEach(function (c) {
        try { c.postMessage({ type: "ladaat-version", v: VERSION }); } catch (x) {}
        if (replaced && c.visibilityState === "hidden" && c.navigate) c.navigate(c.url).catch(function () {});
      });
    }));
});

var OFFLINE = '<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>לדעת</title>' +
  '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f6f5;color:#14202b;font-family:"Assistant","Segoe UI",Arial,sans-serif}' +
  'main{max-width:420px;padding:32px;text-align:center;line-height:1.7}h1{margin:0 0 8px;font-size:1.4rem;color:#23405e}' +
  'button{margin-top:16px;padding:8px 20px;border:1px solid #23405e;border-radius:8px;background:#23405e;color:#fff;font:inherit;cursor:pointer}</style>' +
  '<main><h1>אין כרגע חיבור לרשת</h1><p>האתר עוד לא נשמר במחשב הזה. כשהחיבור יחזור, הוא ייפתח כרגיל.</p><button onclick="location.reload()">לנסות שוב</button></main>';

// the network, but not for ever: a filtered connection can hang for a long time before it fails
function timed(req, ms) {
  return new Promise(function (ok, no) {
    var t = setTimeout(function () { no(new Error("slow")); }, ms);
    fetch(req).then(function (r) { clearTimeout(t); ok(r); }, function (x) { clearTimeout(t); no(x); });
  });
}
function put(cacheName, key, res) {
  if (!res || (!res.ok && res.type !== "opaque")) return;
  var copy = res.clone();
  caches.open(cacheName).then(function (c) { return c.put(key, copy); }).catch(function () {});
}
// network first, always asking the server whether the page changed (no-cache); the kept copy ONLY when the network fails. A slow
// answer (a filter scanning the page) is waited for: falling back on time showed an old version to a member who was online (13.11.2026).
// network first; the kept copy when the network fails, under the key the page is kept by (no address extras such as ?li= or #t-…)
function networkFirst(e, key, fallback) {
  var fresh = e.request.mode === "navigate" ? new Request(e.request.url, { cache: "no-cache", credentials: "same-origin", redirect: "follow" }) : new Request(e.request, { cache: "no-cache" });
  e.respondWith(timed(fresh, 60000).then(function (r) {
    // a filter's page (NetFree, Etrog) answers a page with its own: kept only when it is the site's own answer
    if (r.ok && !r.redirected) put(SHELL, key, r);
    // a redirected answer cannot serve a navigation (the browser shows ERR_FAILED, 20.12.2026: mark.html -> /mark): send the browser to the final address
    if (r.redirected && e.request.mode === "navigate") return Response.redirect(r.url, 302);
    return r;
  }).catch(function () {
    return caches.open(SHELL).then(function (c) { return c.match(key).then(function (hit) { return hit || (fallback ? c.match(fallback) : null); }); })
      .then(function (hit) { return hit || new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }); });
  }));
}
// the kept copy first, and a fresh one fetched behind it for next time
// Sturdy (15.11.2026): the font sheet failed once while a new version was taking over. The kept copy is found whatever the answer's
// Vary says and in any of the caches; with none, the network is tried a second time after a short pause; and if the caches themselves
// stumble (a version switching), the request simply goes to the network
// A photo is kept only when it is really the site's own file: an image, not redirected, with the ETag the site's server puts on every file.
// A filter or a broken connection may answer a photo it has not approved yet with a blank picture of its own; kept, that blank was shown again and
// again instead of the photo (16.11.2026: the home banner white; Moshe is NOT on NetFree, so the cause is not certain). Such an answer is shown this once and never kept
function ownPhoto(r) { return r.ok && !r.redirected && /^image\//.test(r.headers.get("content-type") || "") && !!r.headers.get("etag"); }
function keptFirst(e, cacheName, trim) {
  var req = e.request;
  var net = function () {
    return fetch(req).catch(function () { return new Promise(function (ok) { setTimeout(ok, 800); }).then(function () { return fetch(req); }); });
  };
  e.respondWith(caches.open(cacheName).then(function (c) {
    return c.match(req, { ignoreVary: true }).then(function (hit) { return hit || caches.match(req, { ignoreVary: true }); }).then(function (hit) {
      var fresh = net().then(function (r) {
        if (cacheName === MEDIA ? ownPhoto(r) : (r.ok || r.type === "opaque")) { c.put(req, r.clone()).then(function () { if (trim) trimCache(c, trim); }).catch(function () {}); }
        return r;
      });
      if (hit) { fresh.catch(function () {}); return hit; }
      return fresh;
    });
  }).catch(function () { return fetch(req); }));
}
// kept only when it is really the site's file: whole, not redirected, and a script or a style sheet (a filter may answer with a page of its own)
function ownApp(r, u) { return r.ok && !r.redirected && r.type === "basic" && (/\.js$/.test(u) ? /javascript/ : /text\/css/).test(r.headers.get("content-type") || ""); }
// the kept copy (this version's shell, or any cache that has it), else the network
function appFile(e) {
  var req = e.request, key = new URL(req.url).origin + new URL(req.url).pathname;
  e.respondWith(caches.match(key, { ignoreVary: true }).then(function (hit) {
    return hit || fetch(req).then(function (r) { if (ownApp(r, key)) put(SHELL, key, r); return r; });
  }).catch(function () { return fetch(req); }));
}
function trimCache(c, max) { c.keys().then(function (ks) { if (ks.length > max) return Promise.all(ks.slice(0, ks.length - max).map(function (k) { return c.delete(k); })); }).catch(function () {}); }

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (req.mode === "navigate") {
    if (url.origin !== location.origin) return;
    var page = url.pathname.replace(/\/index\.html$/, "/");
    return networkFirst(e, new URL(page, location.origin).href, page === "/" ? null : new URL("./", location.origin).href);
  }
  // a member's file through the site's address (worker.js, 14.12.2026): never kept here, its link holds a sign-in that runs out
  if (url.origin === location.origin && url.pathname.indexOf("/storage/") === 0) return;
  if (url.origin === location.origin) {
    var name = url.pathname.split("/").pop();
    if (name === "db.js" || name === "config.js" || name === "manifest.webmanifest" || name === "offline-file.js" || name === "offline.webmanifest") return networkFirst(e, url.origin + url.pathname);
    // the style and the script: a name is one content for ever, so the kept copy is always right and is never fetched again
    if (/^\/app\/kikar\.[0-9a-f]+\.(js|css)$/.test(url.pathname)) return appFile(e);
    if (/^\/media\//.test(url.pathname)) return keptFirst(e, MEDIA, MEDIA_MAX);
    // a site picture is kept only when it is really the site's own (ownPhoto, as for the photos): a filter's blank answer is shown this once and
    // never kept (23.11.2026: the key guide's pictures came as an empty white frame)
    if (/\.(png|webp)$/.test(name)) return keptFirst(e, MEDIA, MEDIA_MAX);
    if (/\.(svg|ico|woff2?)$/.test(name) || name === "mammoth.browser.min.js" || name === "otzaria-catalog.json") return keptFirst(e, STATIC);
    return;
  }
  // the fonts, and the database library (a fixed version, so the kept copy is always right)
  if (url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com" || req.url === SUPA || req.url.indexOf(PDFJS) === 0) return keptFirst(e, STATIC);
  // everything else (the database, the live connection, files, PayPal) goes straight to the network, untouched
});
