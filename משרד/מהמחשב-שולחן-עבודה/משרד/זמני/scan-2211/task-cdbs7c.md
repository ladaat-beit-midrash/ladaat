Below is the diff of the last 7 days for site/src/js/38-file-search.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/38-file-search.js b/site/src/js/38-file-search.js
new file mode 100644
index 0000000..5bb5061
--- /dev/null
+++ b/site/src/js/38-file-search.js
@@ -0,0 +1,95 @@
+  // ---------- search inside attached files (Moshe 19.11.2026; update-195.sql) ----------
+  // The words of a PDF or Word file attached to a message are found by the search, like the message's own words. Each file's text is
+  // taken out once, in the browser of the member who attached it (nothing reads files on the server), and kept beside its message
+  // (post_file_texts), readable by exactly who may read the message. At upload it is read from the file in hand (fileTextPrime, called
+  // by uploadAtt in 29); older files, and any that were missed, are caught up quietly a few at a time (fileIndexRun), only the member's own.
+  // A file whose text cannot be read (a scanned PDF, a broken file) is kept with an empty text, so it is not tried again.
+  var FILE_TEXT_MAX = 40000;          // letters kept from one file
+  var FILE_TEXT_PAGES = 80;           // PDF pages read at most
+  var FILE_TEXT_BYTES = 25 * 1048576; // a larger file is not downloaded for this
+  var FILE_INDEX_BATCH = 6;           // files caught up in one run
+  var fileTextPrimed = {};            // path → the text read at upload (a promise)
+  var fileIndexBusy = false, fileIndexTimer = null;
+  var FILE_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
+  function fileTextKind(a) {
+    var t = String(a && a.type || ""), n = String(a && a.name || "").toLowerCase();
+    return t === "application/pdf" || /\.pdf$/.test(n) ? "pdf" : t === FILE_DOCX || /\.docx$/.test(n) ? "docx" : null;
+  }
+  function fileTextClean(s) { return String(s || "").replace(/\u0000/g, "").replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, FILE_TEXT_MAX); }
+  // the text of one file, from its bytes (an ArrayBuffer)
+  function fileTextFrom(buf, kind) {
+    if (kind === "docx") return loadMammoth().then(function (m) { return m.extractRawText({ arrayBuffer: buf }); }).then(function (r) { return fileTextClean(r && r.value); });
+    if (kind !== "pdf") return Promise.resolve("");
+    return loadPdfJs().then(function (lib) { return lib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise; }).then(function (doc) {
+      var n = Math.min(doc.numPages, FILE_TEXT_PAGES), parts = [], i = 0;
+      function next() {
+        if (++i > n || parts.join("\n").length > FILE_TEXT_MAX) { try { doc.destroy(); } catch (e) {} return fileTextClean(parts.join("\n")); }
+        return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
+          parts.push((tc.items || []).map(function (x) { return x.str + (x.hasEOL ? "\n" : ""); }).join(" "));
+          return next();
+        });
+      }
+      return next();
+    });
+  }
+  // at upload: the file is in hand, so its text is read from it, not downloaded again; the catch-up stores it once the message is saved
+  function fileTextPrime(path, blob, type) {
+    var kind = fileTextKind({ type: type, name: blob && blob.name });
+    if (!LIVE || !path || !kind || !blob || blob.size > FILE_TEXT_BYTES) return;
+    fileTextPrimed[path] = blob.arrayBuffer().then(function (buf) { return fileTextFrom(buf, kind); });
+    fileTextPrimed[path].catch(function () { delete fileTextPrimed[path]; });
+    fileIndexSoon(15000);
+  }
+  function fileIndexSoon(ms) { clearTimeout(fileIndexTimer); fileIndexTimer = setTimeout(function () { fileIndexTimer = null; fileIndexRun(); }, ms); }
+  // the catch-up: the member's own messages with a PDF or Word file whose text is not kept yet, a few each time, when the page is quiet
+  function fileIndexRun() {
+    var db = window.LADAAT_DB, sb = db && db.client;
+    if (!LIVE || DEMO_SITE || !sb || !state || !state.me || fileIndexBusy || offlineNow() || document.hidden) return fileIndexSoon(10 * 60000);
+    fileIndexBusy = true;
+    var me = state.me;
+    Promise.all([
+      sb.from("posts").select("id, files, deleted").eq("author", me).neq("files", "[]").order("created_at", { ascending: false }).limit(1000),
+      sb.from("post_file_texts").select("post_id, path").eq("author", me).limit(5000)
+    ]).then(function (r) {
+      if (r[0].error || r[1].error) return;   // update-195 not on this database yet, or no connection: next time
+      var done = {}; (r[1].data || []).forEach(function (x) { done[x.post_id + "|" + x.path] = true; });
+      var todo = [];
+      (r[0].data || []).forEach(function (p) { if (p.deleted) return; (Array.isArray(p.files) ? p.files : []).forEach(function (a) {
+        if (a && a.path && fileTextKind(a) && !done[p.id + "|" + a.path] && !(a.size > FILE_TEXT_BYTES)) todo.push({ post: p.id, a: a });
+      }); });
+      // the files just uploaded first (their text is in hand), then the newest
+      todo.sort(function (x, y) { return (fileTextPrimed[y.a.path] ? 1 : 0) - (fileTextPrimed[x.a.path] ? 1 : 0); });
+      var batch = todo.slice(0, FILE_INDEX_BATCH);
+      return batch.reduce(function (chain, x) { return chain.then(function () { return fileIndexOne(sb, x); }); }, Promise.resolve()).then(function () {
+        if (todo.length > batch.length) fileIndexSoon(45000);
+      });
+    }).catch(function () {}).then(function () { fileIndexBusy = false; if (!fileIndexTimer) fileIndexSoon(10 * 60000); });
+  }
+  function fileIndexOne(sb, x) {
+    var a = x.a, kind = fileTextKind(a), net = false;
+    var text = fileTextPrimed[a.path] || window.LADAAT_DB.fileUrl("files:" + a.path).then(function (u) { return fetch(u); }, function (e) { net = true; throw e; }).then(function (r) {
+      if (!r.ok) { net = r.status >= 500 || r.status === 0; throw new Error("http " + r.status); }
+      var len = +r.headers.get("content-length"); if (len > FILE_TEXT_BYTES) return "";
+      return r.arrayBuffer().then(function (buf) { return fileTextFrom(buf, kind); });
+    }, function (e) { net = true; throw e; });
+    return text.then(function (t) { return t; }, function () { return net ? null : ""; }).then(function (t) {
+      if (t == null) return;   // the network failed: tried again next time
+      delete fileTextPrimed[a.path];
+      return sb.from("post_file_texts").upsert({ post_id: x.post, path: a.path, name: String(a.name || "").slice(0, 300), body: t }, { onConflict: "post_id,path" });
+    }).catch(function () {});
+  }
+  // the search's results found inside a file: which file, and a short piece around the words (file_snippets, under the same reading rules)
+  function fileSnippets(items, q) {
+    var sb = window.LADAAT_DB && window.LADAAT_DB.client, ws = searchWords(q);
+    var ids = items.filter(function (it) {
+      var p = it.post, hay = (plain(p.text) + " " + (p.sources || []).map(function (y) { return y.ref + " " + y.text; }).join(" ")).toLowerCase();
+      return (p.files || []).some(fileTextKind) && !ws.every(function (w) { return formIn(hay, w); });
+    }).map(function (it) { return it.post.id; });
+    if (!sb || !ids.length) return Promise.resolve();
+    return sb.rpc("file_snippets", { ids: ids.slice(0, 100), q: q }).then(function (r) {
+      if (r.error) return;
+      var by = {}; (r.data || []).forEach(function (x) { by[x.post_id] = x; });
+      items.forEach(function (it) { var x = by[it.post.id]; if (x) it.post.fileHit = { name: x.name, snippet: String(x.snippet || "").replace(/\s+/g, " ") }; });
+    }, function () {});
+  }
+  if (LIVE && !DEMO_SITE) fileIndexSoon(25000);
