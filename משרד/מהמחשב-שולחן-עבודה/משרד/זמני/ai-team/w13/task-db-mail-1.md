Weekly bug hunt (site "ladaat", a Hebrew RTL forum; plain ES5 JS parts in site/src/js assembled into one page, a Supabase backend, Deno edge functions).
Below is a git diff of this week's changes. Find REAL bugs only, introduced by the + lines: wrong logic, null/undefined crash, wrong variable, broken selector, privacy leak (private chat or married-only content shown or sent to someone not allowed), XSS (HTML built from member text without escaping; note h(tag,attrs,text) writes text via textContent and is safe), race, unbounded loop, and Hebrew spelling mistakes in user-facing strings.
Do NOT report style, naming, missing comments, or "consider". For each finding: file + the + line quoted, what breaks, concrete scenario. At most 8 findings, most severe first. If nothing real: say "none".


```diff
diff --git a/site/db.js b/site/db.js
index b25a508..864f2c5 100644
--- a/site/db.js
+++ b/site/db.js
@@ -26,5 +26,35 @@
   // instead, the sign-in is kept and renewed on the next try. What happened is noted, and told after the next sign-in (sessionNote).
   var authOddity = null;
+  // A request that went out with a sign-in that had just expired (the computer woke from a long pause: the library's renewal timer came
+  // late, or its renewal met no network yet) is answered 401 "JWT expired". It renews the sign-in once (one renewal shared by every request
+  // that meets it at the same moment) and goes once more with the new sign-in (the bug helper, 6.12.2026: four such at one member in one
+  // second, the changes, the chat, the offline copy and a file upload). A request that is not about an expired sign-in is left as it was
+  var renewP = null;
+  function renewOnce() {
+    if (!renewP) {
+      renewP = Promise.resolve().then(function () { return sb.auth.refreshSession(); })
+        .then(function (x) { var s = x && x.data && x.data.session; return s && s.access_token || null; }, function () { return null; });
+      renewP.then(function () { setTimeout(function () { renewP = null; }, 5000); });
+    }
+    return renewP;
+  }
+  function expiredAnswer(r) {
+    if (r.status !== 401 && r.status !== 403 && r.status !== 400) return Promise.resolve(false);
+    return r.clone().text().then(function (t) { return /jwt expired|token is expired|"exp" claim|PGRST301|InvalidJWT/i.test(t || ""); }, function () { return false; });
+  }
   function guardedFetch(url, init) {
+    var u0 = String(url);
+    if (u0.indexOf("/auth/v1/") === -1 && !(init && init.__again)) {
+      return fetch(url, init).then(function (r) {
+        return expiredAnswer(r).then(function (exp) {
+          if (!exp) return r;
+          return renewOnce().then(function (tok) {
+            if (!tok) return r;
+            var h = new Headers((init && init.headers) || {}); h.set("Authorization", "Bearer " + tok);
+            return fetch(url, Object.assign({}, init, { headers: h, __again: true }));
+          });
+        });
+      });
+    }
     return fetch(url, init).then(function (r) {
       var u = String(url);
@@ -166,4 +196,5 @@
     margin_note_likes: { key: ["note_id", "member_id", "emoji"], read: "member", optional: true, live: true, deletable: true },   // emoji: update-215
     margin_note_replies: { key: ["id"], read: "member", optional: true, live: true, deletable: true },   // replies on a margin note: update-231
+    margin_reply_likes: { key: ["reply_id", "member_id", "emoji"], read: "member", optional: true, live: true, deletable: true },   // marks on a reply: update-261
   };
   var defNames = function (test) { return Object.keys(TABLE_DEFS).filter(function (t) { return test(TABLE_DEFS[t]); }); };
@@ -867,5 +898,8 @@
     if (L("margin_notes").some(function (n) { return "edited_at" in n; }) || L("margin_note_replies").length) st.v231 = true;   // update-231 is in
     // and the replies on them, one flat thread each, oldest first (update-231); a note written over carries when (edited)
-    var mnReplies = {}; L("margin_note_replies").forEach(function (x) { (mnReplies[x.note_id] = mnReplies[x.note_id] || []).push({ id: x.id, by: x.author, text: x.text, ts: T(x.created_at) }); });
+    // a reply edited (its writer only) and the marks on it, as on a note (update-261, Yossi 10.12.2026)
+    var rlMarks = {}; L("margin_reply_likes").forEach(function (x) { var r = rlMarks[x.reply_id] = rlMarks[x.reply_id] || {}, e = x.emoji || "👍"; (r[e] = r[e] || []).push(x.member_id); });
+    if (L("margin_note_replies").some(function (x) { return "edited_at" in x; }) || L("margin_reply_likes").length) st.v261 = true;   // update-261 is in
+    var mnReplies = {}; L("margin_note_replies").forEach(function (x) { (mnReplies[x.note_id] = mnReplies[x.note_id] || []).push({ id: x.id, by: x.author, text: x.text, ts: T(x.created_at), edited: x.edited_at ? T(x.edited_at) : undefined, reactions: rlMarks[x.id] || {} }); });
     Object.keys(mnReplies).forEach(function (k) { mnReplies[k].sort(function (a, b) { return a.ts - b.ts; }); });
     st.margins = L("margin_notes").map(function (n) { return { id: n.id, post: n.post_id, by: n.author, quote: n.quote, text: n.text, ts: T(n.created_at), edited: n.edited_at ? T(n.edited_at) : undefined, reactions: mnMarks[n.id] || {}, replies: mnReplies[n.id] || [] }; })
@@ -1186,6 +1220,10 @@
       // the replies: each member writes his own once, and may take it back; the management may remove any
       if (st.v231) (n.replies || []).forEach(function (r) {
-        if (r.by === me) add("margin_note_replies", r.id, { id: r.id, note_id: n.id, author: me, text: String(r.text || "").slice(0, 500), created_at: ISO(r.ts) }, "insertOnly");
+        if (r.by === me) add("margin_note_replies", r.id, { id: r.id, note_id: n.id, author: me, text: String(r.text || "").slice(0, 500), created_at: ISO(r.ts) }, st.v261 ? "upsert" : "insertOnly");
         else if (isAdmin) add("margin_note_replies", r.id, { id: r.id }, "skip");
+        // the member's own marks on another's reply (update-261), as on a note: one row for each kind, taken back by leaving it out
+        if (st.v261 && r.by !== me) Object.keys(r.reactions || {}).forEach(function (e) {
+          if ((r.reactions[e] || []).indexOf(me) !== -1) add("margin_reply_likes", r.id + "|" + me + "|" + e, { reply_id: r.id, member_id: me, emoji: e }, "insertOnly");
+        });
       });
     });
@@ -1293,5 +1331,11 @@
   var OFF_DB = "ladaat-offline", OFF_STORE = "copy", OFF_DAYS = 30, OFF_MAX_POSTS = 20000, OFF_FLAG = "ladaat-offline-off";
   var offlineNow = false, offT = null, offDirty = false, backT = null;
-  function offOn() { return storeGet(OFF_FLAG) !== "1" && typeof indexedDB !== "undefined"; }
+  // the three ways of this browser (Moshe 6.12.2026): "off" (לא לשמור כאן: nothing of the content stays here), "light" (קל: the copy and
+  // the archive of the last months, text only; the default, as before) and "full" (מלא: everything the member may read, of every time, with
+  // its files and pictures). Kept per browser (OFF_MODE); the older switch (OFF_FLAG "1") still reads as "off"
+  var OFF_MODE = "ladaat-offline-mode";
+  function offMode() { var m = storeGet(OFF_MODE); return m === "off" || m === "light" || m === "full" ? m : storeGet(OFF_FLAG) === "1" ? "off" : "light"; }
+  function offOn() { return offMode() !== "off" && typeof indexedDB !== "undefined"; }
+  function offFull() { return offMode() === "full" && typeof indexedDB !== "undefined"; }
   // opened at whatever version it is; a database that lacks its store (an interrupted first opening) is opened once more, one version up
   function offDb(up) {
@@ -1359,4 +1403,107 @@
     clearTimeout(offT); offT = null; offDirty = false;
     try { indexedDB.deleteDatabase(OFF_DB); } catch (e) {}
+    filesClear(true);
+  }
+  // ---------- the kept files of "מלא", and the bug flag's waiting pictures (6.12.2026) ----------
+  // One more IndexedDB ("ladaat-offline-files"): "f" holds the files of the messages, by their ref ("files:<path>"), "s" the pictures of
+  // bug reports not sent yet, by their place. Each is kept as bytes, sealed with the code lock's key when the lock is on (and not kept at
+  // all while the lock is closed). Only "מלא" keeps files; "קל" keeps only the waiting pictures; "לא לשמור כאן" keeps nothing.
+  var FILES_DB = "ladaat-offline-files", FILES_MAX = 1e9, keptUrls = {}, filesT = null, filesBusy = false;
+  function filesDb() {
+    return new Promise(function (ok, no) {
+      var r = indexedDB.open(FILES_DB, 1);
+      r.onupgradeneeded = function () { ["f", "s"].forEach(function (n) { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); }); };
+      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; r.onblocked = function () { no(new Error("blocked")); };
+    });
+  }
+  function filesDo(store, mode, fn) {
+    return filesDb().then(function (db) {
+      return new Promise(function (ok, no) {
+        var tx = db.transaction(store, mode), out = fn(tx.objectStore(store));
+        tx.oncomplete = function () { db.close(); ok(out && "result" in out ? out.result : undefined); };
+        tx.onerror = tx.onabort = function () { db.close(); no(tx.error); };
+      });
+    });
+  }
+  async function bytesSeal(blob) {
+    var buf = await blob.arrayBuffer();
+    if (!lockConf) return { t: blob.type, b: buf };
+    if (!vaultKey) return null;
+    var iv = crypto.getRandomValues(new Uint8Array(12));
+    return { t: blob.type, iv: iv, c: await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, vaultKey, buf) };
+  }
+  async function bytesOpen(rec) {
+    if (!rec) return null;
+    if (rec.b) return new Blob([rec.b], { type: rec.t || "" });
+    if (!rec.c || !vaultKey) return null;
+    return new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: rec.iv }, vaultKey, rec.c)], { type: rec.t || "" });
+  }
+  // "off": everything goes (the database itself); "light": the files go, the waiting pictures stay
+  function filesClear(all) {
+    Object.keys(keptUrls).forEach(function (k) { try { URL.revokeObjectURL(keptUrls[k]); } catch (e) {} }); keptUrls = {};
+    if (typeof indexedDB === "undefined") return;
+    if (all) { try { indexedDB.deleteDatabase(FILES_DB); } catch (e) {} return; }
+    filesDo("f", "readwrite", function (st) { st.clear(); }).catch(function () {});
+  }
+  // a kept file, as an address of this page (or null)
+  function keptFile(ref) {
+    if (keptUrls[ref]) return Promise.resolve(keptUrls[ref]);
+    if (!offFull()) return Promise.resolve(null);
+    return filesDo("f", "readonly", function (st) { return st.get(ref); }).then(bytesOpen).then(function (b) {
+      if (!b) return null;
+      return (keptUrls[ref] = URL.createObjectURL(b));
+    }, function () { return null; });
+  }
+  async function keepFile(ref, url) {
+    if (!offFull() || keptUrls[ref]) return;
+    try {
+      var have = await filesDo("f", "readonly", function (st) { return st.count(ref); });
+      if (have) return;
+      var r = await fetch(url); if (!r.ok) return;
+      var rec = await bytesSeal(await r.blob());
+      if (rec && offFull()) await filesDo("f", "readwrite", function (st) { st.put(rec, ref); });
+    } catch (e) { if (/quota/i.test(String(e && (e.name + e.message)))) logFail("offline files full", e); }
+  }
+  // "מלא": every file of every message the page or its archive holds is kept, one by one, at an idle moment, up to 1GB
+  function filesSoon() {
+    if (!offFull() || filesT || filesBusy) return;
+    filesT = setTimeout(function () { filesT = null; var run = function () { filesSync().catch(function () { filesBusy = false; }); }; if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 30000 }); else run(); }, 20000);
+  }
+  async function filesSync() {
+    if (!offFull() || offlineNow || !raw || !meNow) return;
+    filesBusy = true;
+    var refs = {}, total = 0, add = function (p) { (p && p.files || []).forEach(function (a) { if (a && a.path) refs["files:" + a.path] = a.size || 0; }); };
+    raw.posts.forEach(add);
+    var a = await archRead(String(meNow)).catch(function () { return null; });
+    if (a && a.tables && a.tables.posts) a.tables.posts.forEach(add);
+    var have = await filesDo("f", "readonly", function (st) { return st.getAllKeys(); }).catch(function () { return []; }), had = {};
+    (have || []).forEach(function (k) { had[k] = 1; });
+    for (var ref in refs) {
+      if (!offFull() || offlineNow) break;
+      total += refs[ref]; if (total > FILES_MAX) break;
+      if (had[ref]) continue;
+      try { await keepFile(ref, await fileUrl(ref)); } catch (e) {}
+      await new Promise(function (ok) { setTimeout(ok, 300); });   // gently: one file at a time, the site itself first
+    }
+    filesBusy = false;
+  }
+  // the bug flag's picture that did not go: kept here (not in "לא לשמור כאן") until it is sent, then removed
+  async function shotKeep(place, blob) {
+    if (!offOn()) return false;
+    var rec = await bytesSeal(blob); if (!rec) return false;
+    await filesDo("s", "readwrite", function (st) { st.put(rec, place); });
+    return true;
+  }
+  function shotDrop(place) { if (typeof indexedDB === "undefined") return Promise.resolve(); return filesDo("s", "readwrite", function (st) { st.delete(place); }).catch(function () {}); }
+  async function shotsRetry() {
+    if (!offOn() || offlineNow || typeof indexedDB === "undefined") return 0;
+    var keys = await filesDo("s", "readonly", function (st) { return st.getAllKeys(); }).catch(function () { return []; }), sent = 0;
+    for (var i = 0; i < (keys || []).length; i++) {
+      var place = keys[i], b = await filesDo("s", "readonly", function (st) { return st.get(place); }).then(bytesOpen).catch(function () { return null; });
+      if (!b) continue;
+      try { await uploadBugShot(b, place); } catch (e) { if (!/exist|duplicate|409/i.test(String(e && (e.message || e.error)) + (e && e.statusCode || ""))) continue; }
+      await filesDo("s", "readwrite", function (st) { st.delete(place); }).catch(function () {}); sent++;
+    }
+    return sent;
   }
   function fromCopy(c, meId) {
@@ -1430,8 +1577,23 @@
   function offlineCopy(on) {
     if (on === undefined) return offOn();
-    if (on) { storeSet(OFF_FLAG, null); offSoon(500); }
-    else { storeSet(OFF_FLAG, "1"); offClear(); }
+    offlineMode(on ? (offMode() === "off" ? "light" : offMode()) : "off");
     return offOn();
   }
+  // the way of this browser: read, or set. "off" deletes at once everything the site kept here of the content (the copy, its archive,
+  // the files, the bug flag's waiting pictures); "light" deletes the files and keeps the rest; "full" begins keeping everything
+  function offlineMode(m) {
+    if (m === undefined) return offMode();
+    if (m !== "off" && m !== "light" && m !== "full") return offMode();
+    storeSet(OFF_MODE, m); storeSet(OFF_FLAG, m === "off" ? "1" : null);
+    if (m === "off") offClear();
+    else {
+      if (m === "light") filesClear(false);
+      archLast = 0; offSoon(500); archSoon();
+      if (m === "full") filesSoon();
+    }
+    // the page keeps its own things too (the drafts: 03a-state draftsToKeep): it hears the new way and writes them again
+    try { window.dispatchEvent(new CustomEvent("ladaat-offline-mode", { detail: m })); } catch (e) {}
+    return offMode();
+  }
 
   // ---------- the offline archive (13.11.2026, Moshe) ----------
@@ -1462,9 +1624,15 @@
     try {
       if (!archAsked && navigator.storage && navigator.storage.persist) { archAsked = true; await navigator.storage.persist(); }
-      if (navigator.storage && navigator.storage.estimate) { var e = await navigator.storage.estimate(); archDays = e.quota && e.quota - e.usage < 150e6 ? 30 : 90; }
+      if (navigator.storage && navigator.storage.estimate) {
+        var e = await navigator.storage.estimate(), room = e.quota ? e.quota - e.usage : Infinity;
+        // "מלא": every time there is (36,500 days), while 500MB are free; otherwise as "קל"
+        archDays = room < 150e6 ? 30 : offFull() && room > 500e6 ? 36500 : 90;
+        ARCH_MAX_POSTS = archDays > 90 ? 300000 : 60000;
+      }
     } catch (x) {}
   }
   async function archSync() {
     if (!meNow || offlineNow || !offOn()) return;
+    filesSoon();
     archBusy = true; archLast = Date.now();
     var who = String(meNow), a = await archRead(who).catch(function () { return null; });
@@ -2308,7 +2476,8 @@
   // to show a file the browser gets a signed link that works for an hour; links are asked for together
   var urls = {}, refused = {}, waiting = {}, flushT = null;
-  function fileUrlNow(ref) { var c = urls[ref]; return c && c.until > Date.now() ? c.url : null; }
+  function fileUrlNow(ref) { if (keptUrls[ref]) return keptUrls[ref]; var c = urls[ref]; return c && c.until > Date.now() ? c.url : null; }
   function fileDownloadUrl(ref, name) {
-    return fileUrl(ref).then(function (u) { return u + (u.indexOf("?") === -1 ? "?" : "&") + "download=" + encodeURIComponent(name || "file.docx"); });
+    // a file kept on this computer ("מלא") is its own address: "?download=" would break it, and the link's download attribute names it
+    return fileUrl(ref).then(function (u) { return /^blob:/.test(u) ? u : u + (u.indexOf("?") === -1 ? "?" : "&") + "download=" + encodeURIComponent(name || "file.docx"); });
   }
   // the saved texts of recordings in these messages (update-45: read by whoever may read the message); nothing is sent to Gemini here
@@ -2322,4 +2491,9 @@
     var now = fileUrlNow(ref);
     if (now) return Promise.resolve(now);
+    // "מלא": the kept copy first (it is there also with no network), and a file shown for the first time is kept behind
+    if (offFull() && /^files:/.test(ref)) return keptFile(ref).then(function (k) { return k || signedUrl(ref).then(function (u) { keepFile(ref, u); return u; }); });
+    return signedUrl(ref);
+  }
+  function signedUrl(ref) {
     // a refusal is remembered for a minute only: a member just added to a space can see its files without reloading the page
     if (refused[ref] && Date.now() - refused[ref] < 60000) return Promise.reject(new Error("no access"));
@@ -2610,5 +2784,5 @@
     try { await Promise.race([sb.auth.signOut({ scope: "local" }), new Promise(function (ok) { setTimeout(ok, 3000); })]); } catch (e) {}
   }
-  window.LADAAT_DB = { corpus: corpus, client: sb, load: load, build: build, sync: sync, busy: function () { return !!syncing || !!flushing; }, remember: remember, session: session, threadViewed: threadViewed, loadChanged: function () { return lastLoadChanged; }, recentDays: RECENT_DAYS, loadGen: function () { return loadGen; }, loadThread: loadThread, threadLoaded: function (id) { return Promise.resolve(pending["thread " + id]); }, threadFailed: function (id) { return !!threadFailed[id]; }, loadOlderChat: loadOlderChat, loadPost: loadPost, loadChatUntil: loadChatUntil, loadOlderThreads: loadOlderThreads, loadTopicThreads: loadTopicThreads, saveState: saveState, write: write, current: current, searchPosts: searchPosts, unreadCounts: unreadCounts, beforeJoinThreads: beforeJoinThreads, serverSearch: SERVER_SEARCH, rows: directRows, retrySaves: retrySaves, dropRefused: dropRefused, dropSave: dropSave, lastChanges: function () { return lastChanges; }, sendState: sendState, linkSignIn: linkSignIn, offline: function () { return offlineNow; }, offlineCopy: offlineCopy, onOffline: null, onReturned: null, memberDecision: memberDecision, onSaveState: null,
+  window.LADAAT_DB = { corpus: corpus, client: sb, load: load, build: build, sync: sync, busy: function () { return !!syncing || !!flushing; }, remember: remember, session: session, threadViewed: threadViewed, loadChanged: function () { return lastLoadChanged; }, recentDays: RECENT_DAYS, loadGen: function () { return loadGen; }, loadThread: loadThread, threadLoaded: function (id) { return Promise.resolve(pending["thread " + id]); }, threadFailed: function (id) { return !!threadFailed[id]; }, loadOlderChat: loadOlderChat, loadPost: loadPost, loadChatUntil: loadChatUntil, loadOlderThreads: loadOlderThreads, loadTopicThreads: loadTopicThreads, saveState: saveState, write: write, current: current, searchPosts: searchPosts, unreadCounts: unreadCounts, beforeJoinThreads: beforeJoinThreads, serverSearch: SERVER_SEARCH, rows: directRows, retrySaves: retrySaves, dropRefused: dropRefused, dropSave: dropSave, lastChanges: function () { return lastChanges; }, sendState: sendState, linkSignIn: linkSignIn, offline: function () { return offlineNow; }, offlineCopy: offlineCopy, offlineMode: offlineMode, shotKeep: shotKeep, shotsRetry: shotsRetry, shotDrop: shotDrop, onOffline: null, onReturned: null, memberDecision: memberDecision, onSaveState: null,
     draftsPull: draftsPull, draftsPush: draftsPush,
     // the code lock (Moshe 24.11.2026): lockOn (turned on in this browser), lockOpen (the code was given), lockTry, lockSet, lockOff,

```
