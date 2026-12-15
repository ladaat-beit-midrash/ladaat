Below is the diff of the last 7 days for site/src/js/29-attachments-polls-voice.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/29-attachments-polls-voice.js b/site/src/js/29-attachments-polls-voice.js
index 85cd44b..d578414 100644
--- a/site/src/js/29-attachments-polls-voice.js
+++ b/site/src/js/29-attachments-polls-voice.js
@@ -17,35 +17,59 @@
       var img = new Image(), src = URL.createObjectURL(file);
       img.onload = function () {
         URL.revokeObjectURL(src);
         var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
         c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
         c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
-        c.toBlob(function (b) { if (b) ok(b); else no(); }, "image/jpeg", .85);
+        // its size goes with it (b.w, b.h): the post keeps it, and the picture's place is held before it arrives (picBox)
+        c.toBlob(function (b) { if (b) { b.w = c.width; b.h = c.height; ok(b); } else no(); }, "image/jpeg", .85);
       };
       img.onerror = function () { URL.revokeObjectURL(src); no({ unreadable: true }); };
       img.src = src;
     });
   }
-  function uploadAtt(key, file) {
+  function uploadAtt(key, file, hide) {
     var list = ui.att[key] = ui.att[key] || [];
     if (!attType(file)) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx) או הקלטה."); return; }
     var a = { name: file.name, type: file.type, size: file.size, uploading: true };
+    if (hide && /^image\//.test(file.type)) a.spoil = true;
     list.push(a); renderMain();
-    var ready = /^image\//.test(file.type) && !/gif/.test(file.type) ? shrinkImage(file, 2000) : Promise.resolve(file);
+    var ready = /^image\//.test(file.type) && !/gif/.test(file.type) ? shrinkImage(file, 2000) : Promise.resolve(file), sent = null;
     ready.then(function (blob) {
       if (blob.size > MAX_FILE) throw { big: true };
-      a.type = blob.type || a.type; a.size = blob.size;
+      a.type = blob.type || a.type; a.size = blob.size; sent = blob;
+      if (blob.w && blob.h) { a.w = blob.w; a.h = blob.h; }
       return window.LADAAT_DB.uploadFile(attSpace(key), blob, a.type);
-    }).then(function (path) { a.path = path; delete a.uploading; renderMain(); }, function (e) {
+    }).then(function (path) { a.path = path; delete a.uploading; renderMain(); fileTextPrime(path, sent, a.type); }, function (e) {
       var i = list.indexOf(a); if (i !== -1) list.splice(i, 1);
       renderMain();
       toast(e && e.big ? "הקובץ גדול מדי (עד 20MB)." : e && e.unreadable ? "לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG." : "העלאת הקובץ לא הצליחה. נסה שוב.");
     });
   }
   // where a file is opened from: inside the post (prototype), or a signed link to Storage (the real site)
+  // A picture that the top of the screen cuts through, changing its size as it arrives (its box before it loads is not its size), keeps
+  // its bottom where it was: what the member reads is under it. The browser's own anchoring holds the top of what is on the screen, so
+  // the messages under such a picture moved by the difference while the member scrolled (Moshe 22.11.2026; measured: 22 px in the chat
+  // side panel). A picture wholly above the screen or wholly in it is left to the browser, which keeps the place for those by itself
+  var picSize = window.ResizeObserver ? new ResizeObserver(function (es) {
+    es.forEach(function (e) {
+      var im = e.target, hNew = im.getBoundingClientRect().height, hOld = im.__h; im.__h = hNew;
+      if (hOld == null || Math.abs(hNew - hOld) < 1 || !im.isConnected) return;
+      var sc = scrollerOf(im); if (!sc || sc === document.scrollingElement) return;
+      var r = im.getBoundingClientRect(), top = sc.getBoundingClientRect().top;
+      if (r.top < top && r.top + hOld > top) sc.scrollTo({ top: sc.scrollTop + hNew - hOld, behavior: "instant" });   // instant: the scroller glides by its CSS
+    });
+  }) : null;
+  // The picture's place, held before it arrives when its size is known (a.w, a.h: kept with every picture since 23.11.2026, and added to
+  // the older ones once by site\tools\pic-sizes.js): the very width and height it will have (as .att-img img: at most the line's width and
+  // min(60vh, 520px) high). Without it the box was the name's one line until the address came, nothing while it loaded, then the whole
+  // picture, and what stood under it moved twice while the member read or scrolled (Moshe 22.11.2026)
+  function picBox(a) {
+    var w = +a.w, hh = +a.h; if (!(w > 0 && hh > 0)) return null;
+    return "width:min(100%," + w + "px,calc(min(60vh,520px)*" + (w / hh).toFixed(4) + "));aspect-ratio:" + w + "/" + hh;
+  }
   function fileSrc(el, a, asBlob, attr) {
     attr = attr || "src";
     // content inside the post exists only in the prototype and the demo; on the real site anything there was written by hand and is ignored (update-53.sql refuses it too)
     if (a.data && !LIVE) { el[attr] = asBlob ? dataToBlobUrl(a.data) : a.data; return el; }
     if (!a.path || !LIVE) return el;
     var ref = "files:" + a.path, now = window.LADAAT_DB.fileUrlNow(ref);
@@ -101,13 +125,15 @@
     got.forEach(function (f) { addFile(key, f); });
     if (!got.length && imgs.length) toast("התמונות שבטקסט לא עברו בהדבקה. אפשר להעתיק ולהדביק כל תמונה בנפרד.");
   }, true);
   document.addEventListener("drop", function (e) {
     var key = dropKey(e.target), dt = e.dataTransfer; if (!key || !dt || !dt.files || !dt.files.length) return;
     e.preventDefault(); e.stopPropagation();
-    [].slice.call(dt.files).forEach(function (f) { addFile(key, f); });
+    // on a spoiler in the rich box, behind it; on a plain box (the chat), where the caret stands in its text decides (addFile)
+    var onSpoil = e.target && e.target.closest && e.target.closest(".spoil, .spoil-b") ? true : e.target && e.target.tagName === "TEXTAREA" ? null : false;
+    [].slice.call(dt.files).forEach(function (f) { addFile(key, f, onSpoil); });
   }, true);
   // the page shows what was kept in this browser, with no connection (site/db.js "offline copy"); what needs the network hides while it lasts
   function offlineNow() { return LIVE && !!(window.LADAAT_DB && window.LADAAT_DB.offline && window.LADAAT_DB.offline()); }
   // without a connection a file cannot be uploaded: the button is not there at all, and comes back with the network (offlineNow, 35-top-bar-boot)
   function attachBtn(key) {
     if (offlineNow()) return null;
@@ -122,28 +148,44 @@
   function attType(file) {
     var n = String(file.name || "").toLowerCase();
     if (/\.(docm|dotm|doc|dot)$/.test(n)) return null;
     if (/\.docx$/.test(n) && (!file.type || file.type === DOCX || file.type === "application/octet-stream")) return DOCX;
     return /^(image\/|audio\/|application\/pdf$)/.test(file.type) && !/svg/i.test(file.type) ? file.type : null;
   }
-  function addFile(key, file) {
+  // A picture added while the writing is inside a spoiler (the caret in hidden words or in a hidden block of this box, or dropped on one) is
+  // hidden with it, behind its own spoiler button under the message, in the forum and in the chat (Moshe 22.11.2026; Yossi: "אי אפשר להוסיף
+  // בספוילר תמונות"). The eye on the picture's chip still turns it either way. spoil: true / false from the caller, else the caret decides
+  function caretInSpoil(key) {
+    try {
+      // a plain box (the chat): between || and ||, where the caret stood when the button was pressed (a box keeps it after losing focus)
+      var ta = [].slice.call(document.querySelectorAll("textarea[data-fk]")).find(function (x) { return x.getAttribute("data-fk") === String(key); });
+      if (ta) return ((ta.value.slice(0, ta.selectionStart || 0).match(/\|\|/g) || []).length % 2) === 1;
+      var s = getSelection(), n = s && s.rangeCount ? s.anchorNode : null, e = n && (n.nodeType === 1 ? n : n.parentElement);
+      var box = e && e.closest && e.closest("[data-fk]");
+      return !!(box && box.getAttribute("data-fk") === String(key) && e.closest(".spoil, .spoil-b"));
+    } catch (x) { return false; }
+  }
+  function addFile(key, file, spoil) {
+    var hide = (spoil == null ? caretInSpoil(key) : !!spoil) && /^image\//.test(file && file.type || "");
+    if (hide) toast("התמונה תוסתר כספוילר, כמו המילים סביבה. העין על התמונה מבטלת.");
     if (offlineNow()) { toast("אין חיבור כרגע. אפשר יהיה לצרף קבצים כשהחיבור יחזור."); return; }
     var ft = attType(file);
     if (!ft) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx) או הקלטה."); return; }
     if (ft !== file.type) { try { file = new File([file], file.name, { type: ft }); } catch (e) {} }
-    if (LIVE) { uploadAtt(key, file); return; }
+    if (LIVE) { uploadAtt(key, file, hide); return; }
     var list = ui.att[key] = ui.att[key] || [];
     if (/^image\//.test(file.type)) {
       var rd = new FileReader();
       rd.onload = function () {
         var img = new Image();
         img.onload = function () {
           var k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
           c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
           c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
-          list.push({ name: file.name, type: "image/jpeg", data: c.toDataURL("image/jpeg", .82) }); renderMain();
+          var a0 = { name: file.name, type: "image/jpeg", data: c.toDataURL("image/jpeg", .82), w: c.width, h: c.height }; if (hide) a0.spoil = true;
+          list.push(a0); renderMain();
         };
         img.onerror = function () { toast("לא הצלחתי לקרוא את התמונה"); };
         img.src = rd.result;
       };
       rd.readAsDataURL(file);
       return;
@@ -158,51 +200,53 @@
     if (!list.length) return null;
     return h("div", { class: "src-chips" }, list.map(function (a, i) {
       return h("span", { class: "src-chip" }, a.voice ? h("span", { class: "chip-voice" }, icon("mic"), fmtDur(a.dur) + (a.uploading ? " (עולה…)" : "")) : (/^image/.test(a.type) ? "תמונה: " : /pdf/.test(a.type) ? "PDF: " : "קובץ: ") + a.name + (a.uploading ? " (עולה…)" : ""),
         // a picture can go behind a spoiler too, like hidden words (Yossi 13.11.2026): it shows only to whoever opens it
         /^image\//.test(a.type) && !a.voice ? h("button", { type: "button", class: "chip-spoil", "aria-label": "הסתרת התמונה כספוילר", "aria-pressed": a.spoil ? "true" : "false", title: a.spoil ? "התמונה מוסתרת כספוילר. לחיצה מבטלת" : "הסתרת התמונה כספוילר",
           onclick: function () { if (a.spoil) delete a.spoil; else a.spoil = true; renderMain(); } }, icon(a.spoil ? "eyeOff" : "eye"), a.spoil ? "ספוילר" : "") : null,
-        h("button", { type: "button", "aria-label": "הסרה", onclick: function () { list.splice(i, 1); renderMain(); } }, "✕"));
+        // by the file itself: an upload that failed meanwhile may have moved the others in the list
+        h("button", { type: "button", "aria-label": "הסרה", onclick: function () { var j = list.indexOf(a); if (j !== -1) list.splice(j, 1); renderMain(); } }, "✕"));
     }));
   }
   function dataToBlobUrl(data) {
     var parts = data.split(","), mime = (parts[0].match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
     var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
     for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
     return URL.createObjectURL(new Blob([arr], { type: mime }));
   }
   function attachmentsEl(p) {
     if (!p.files || !p.files.length) return null;
     return h("div", { class: "atts" }, p.files.map(function (a) {
       if (/^image\//.test(a.type)) {
-        var im = h("button", { class: "att-img", type: "button", title: a.name, onclick: function () { openModal({ kind: "file", file: a }); } }, fileSrc(h("img", { alt: a.name, loading: a.spoil ? "eager" : "lazy" }), a));
+        var im = h("button", { class: "att-img", type: "button", title: a.name, onclick: function () { openModal({ kind: "file", file: a }); } }, fileSrc(h("img", { alt: a.name, loading: a.spoil ? "eager" : "lazy", style: picBox(a) }), a));
+        if (picSize) picSize.observe(im.firstChild);
         return a.spoil ? spoilerEl(h("div", { class: "spoil-txt att-spoil" }, im), true) : im;
       }
       if (a.voice && /^audio\//.test(a.type)) return voiceEl(a, p);
       if (/^audio\//.test(a.type)) return h("div", { class: "att-file" }, icon("clip"), h("span", { text: a.name }), fileSrc(h("audio", { controls: true, preload: "none" }), a));
       if (a.type === DOCX) return h("div", { class: "att-docx" }, docxCard(a), docxView(a, p.id));
       // a PDF is shown inside the post, in a frame of its own that scrolls
       if (/pdf/.test(a.type)) return h("div", { class: "att-pdf", style: "flex-basis:100%;width:100%;display:flex;flex-direction:column;gap:6px" },
-        h("div", { class: "att-file" }, icon("clip"), h("span", { text: a.name })), pdfView(a, p.id));
+        docxCard(a, "PDF", "מסמך PDF"), pdfView(a, p.id));   // the same card as a Word file, with "הורדה" (18.11.2026: a PDF had no way to download it)
       return h("button", { class: "att-file", type: "button", onclick: function () { openModal({ kind: "file", file: a }); } }, icon("clip"), h("span", { text: a.name }),
         h("span", { class: "where", text: !a.size ? "" : a.size < 1024 * 1024 ? Math.max(1, Math.round(a.size / 1024)) + " KB" : (a.size / 1024 / 1024).toFixed(1) + " MB" }));
     }));
   }
   // a Word file: a quiet card as wide as a PDF, with its name, its size and "הורדה"; it is only downloaded (Content-Disposition: attachment), never opened here
   function fileSize(n) { return !n ? "" : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"; }
-  function docxCard(a) {
+  function docxCard(a, mark, kindName) {
     var btn = h("button", { class: "btn quiet sm", type: "button", onclick: function () {
       if (a.data && !LIVE) { var x = h("a", { href: dataToBlobUrl(a.data), download: a.name }); document.body.appendChild(x); x.click(); x.remove(); return; }
       if (!a.path || !LIVE) return;
       btn.disabled = true;
       window.LADAAT_DB.fileDownloadUrl("files:" + a.path, a.name).then(function (u) { btn.disabled = false; var x = h("a", { href: u, download: a.name, rel: "noopener" }); document.body.appendChild(x); x.click(); x.remove(); },
         function () { btn.disabled = false; toast("הקובץ לא זמין כרגע."); });
     } }, icon("download"), "הורדה");
     return h("div", { class: "att-doc" },
-      h("span", { class: "att-doc-ic", "aria-hidden": "true" }, "W"),
-      h("span", { class: "att-doc-t" }, h("b", { text: a.name }), h("span", { class: "where", text: ["מסמך Word", fileSize(a.size)].filter(Boolean).join(" · ") })),
+      h("span", { class: "att-doc-ic", "aria-hidden": "true" }, mark || "W"),
+      h("span", { class: "att-doc-t" }, h("b", { text: a.name }), h("span", { class: "where", text: [kindName || "מסמך Word", fileSize(a.size)].filter(Boolean).join(" · ") })),
       btn);
   }
   // A Word file is read inside the message as well: mammoth.js (kept on this site, mammoth.browser.min.js, loaded only when a Word file is
   // on the page; no outside viewer, which would send the file away and which the members' filters block) turns it into plain HTML, which
   // is then cleaned to a short list of tags: no scripts, no styles, no frames, links only to http(s) and never opening by themselves,
   // pictures only as data URIs. The frame is kept between redraws, like the PDF's.
@@ -312,78 +356,113 @@
     if (/^image\//.test(a.type)) view = fileSrc(h("img", { alt: a.name, style: "max-width:100%;border-radius:8px" }), a);
     else view = fileSrc(h("iframe", { title: a.name, sandbox: "", style: "width:100%;height:70vh;border:1px solid var(--line);border-radius:8px" }), a, true);
     return h("div", { class: "modal wide", role: "dialog", "aria-modal": "true", "aria-label": a.name }, h("h3", { text: a.name }), view);
   }
 
   // ---------- polls ----------
+  // a poll being written is a lasting draft, like the reply's words (Moshe 18.11.2026): one draft per writing box, ui.drafts["poll-<key>"],
+  // a JSON line of what was typed ({ q, o, n }) or of the poll already added to the message ({ set: true, q, opts }). It survives a refresh
+  // and reaches the member's other computer with the other drafts; sending the message, or taking the poll off, ends it
+  function pollDraftKey(key) { return "poll-" + key; }
+  function pollDraftSave(key) {
+    var dk = pollDraftKey(key), pl = ui.poll[key], v = (ui.pollVals || {})[key];
+    if (pl) ui.drafts[dk] = JSON.stringify({ set: true, q: pl.q, opts: pl.opts });
+    else if (v && (String(v.q || "").trim() || (v.o || []).some(function (x) { return String(x || "").trim(); }))) ui.drafts[dk] = JSON.stringify({ q: v.q || "", o: v.o || [], n: (ui.pollN || {})[key] || 3 });
+    else delete ui.drafts[dk];
+    saveSoon();
+  }
+  function pollDraftEnd(key) { delete ui.drafts[pollDraftKey(key)]; saveSoon(); }
+  // after a refresh: the draft comes back into the box, as a poll already added or as the open form with what was typed
+  function pollRestore(key) {
+    var raw = ui.drafts && ui.drafts[pollDraftKey(key)];
+    if (!raw || ui.poll[key] || (ui.pollVals && ui.pollVals[key])) return;
+    var d; try { d = JSON.parse(raw); } catch (e) { return; }
+    if (!d || typeof d !== "object") return;
+    if (d.set && d.q && Array.isArray(d.opts) && d.opts.length >= 2) { ui.poll[key] = { q: String(d.q), opts: d.opts.map(String).slice(0, 8) }; return; }
+    ui.pollVals = ui.pollVals || {}; ui.pollN = ui.pollN || {};
+    ui.pollVals[key] = { q: String(d.q || ""), o: (Array.isArray(d.o) ? d.o : []).map(function (x) { return String(x == null ? "" : x); }).slice(0, 8) };
+    ui.pollN[key] = Math.min(8, Math.max(3, parseInt(d.n, 10) || 3, ui.pollVals[key].o.length));
+    ui.pollOpen[key] = true;
+  }
   function pollForm(key) {
-    var q = h("input", { id: "poll-q-" + key, type: "text", placeholder: "השאלה, למשל: באיזו שעה נוח לך?" });
+    // what was typed is kept (ui.pollVals, and the lasting draft above): the page is drawn again while the member writes (a file finished
+    // uploading, another button in the box, a live update), and the question and answers stay
+    ui.pollVals = ui.pollVals || {};
+    var vals = ui.pollVals[key] = ui.pollVals[key] || { q: "", o: [] };
+    var q = h("input", { id: "poll-q-" + key, type: "text", placeholder: "השאלה, למשל: באיזו שעה נוח לך?", oninput: function () { vals.q = q.value; pollDraftSave(key); } });
+    q.value = vals.q;
     // one field per answer: א, ב, ג to start, more on request
     var LETTERS = "אבגדהוזח";
     ui.pollN = ui.pollN || {};
     var n = ui.pollN[key] || 3;
     var fields = [];
-    for (var i = 0; i < n; i++) fields.push(h("input", { id: "poll-o-" + key + "-" + i, type: "text", class: "poll-opt", placeholder: "תשובה " + LETTERS.charAt(i) + "׳", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳" }));
+    for (var i = 0; i < n; i++) (function (i) {
+      var f = h("input", { id: "poll-o-" + key + "-" + i, type: "text", class: "poll-opt", placeholder: "תשובה " + LETTERS.charAt(i) + "׳", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳", oninput: function () { vals.o[i] = f.value; pollDraftSave(key); } });
+      f.value = vals.o[i] || ""; fields.push(f);
+    })(i);
     function addPoll() {
       var opts = fields.map(function (f) { return f.value.trim(); }).filter(Boolean);
       if (!q.value.trim() || opts.length < 2) { toast("צריך שאלה ולפחות שתי תשובות"); return; }
-      ui.poll[key] = { q: q.value.trim(), opts: opts }; ui.pollOpen[key] = false; delete ui.pollN[key]; renderMain();
+      ui.poll[key] = { q: q.value.trim(), opts: opts }; ui.pollOpen[key] = false; delete ui.pollN[key]; delete ui.pollVals[key]; pollDraftSave(key); renderMain();
     }
     return h("div", { class: "src-form poll-form" }, q, fields,
       h("div", { class: "row" },
         n < LETTERS.length ? h("button", { class: "act", type: "button", onclick: function () {
-          // keep what was already typed when another field is added
-          var vals = fields.map(function (f) { return f.value; }), qv = q.value;
-          ui.pollN[key] = n + 1; renderMain();
-          setTimeout(function () {
-            var qi = document.getElementById("poll-q-" + key); if (qi) qi.value = qv;
-            vals.forEach(function (v, j) { var f = document.getElementById("poll-o-" + key + "-" + j); if (f) f.value = v; });
-            var nf = document.getElementById("poll-o-" + key + "-" + n); if (nf) nf.focus();
-          }, 0);
+          ui.pollN[key] = n + 1; pollDraftSave(key); renderMain();
+          setTimeout(function () { var nf = document.getElementById("poll-o-" + key + "-" + n); if (nf) nf.focus(); }, 0);
         } }, "＋ תשובה נוספת") : null,
         h("span", { class: "spacer" }),
-        h("button", { class: "btn sm", type: "button", onclick: addPoll }, "הוספת הסקר")));
+        h("button", { class: "btn btn-main sm", type: "button", onclick: addPoll }, "הוספת הסקר")));
   }
   function pollChip(key) {
+    pollRestore(key);   // drawn before the form in both writing boxes, so a draft from before a refresh is back in time for both
     var pl = ui.poll[key]; if (!pl) return null;
     return h("div", { class: "src-chips" }, h("span", { class: "src-chip" }, "סקר: " + pl.q,
-      h("button", { type: "button", "aria-label": "הסרת הסקר", onclick: function () { delete ui.poll[key]; renderMain(); } }, "✕")));
+      h("button", { type: "button", "aria-label": "הסרת הסקר", onclick: function () { delete ui.poll[key]; pollDraftEnd(key); renderMain(); } }, "✕")));
   }
   // editing a message with a poll (Yossi 13.11.2026): as long as nobody voted, the writer may change the question and the answers, add an
   // answer or take the poll off. Once someone voted it stays as it is: the votes are kept by the answer's place, so a change would move them.
   // read() gives the new poll, null to take it off, or false when it is not complete (a question and two answers)
   function pollEditor(p) {
-    var LETTERS = "אבגדהוזח", off = false;
-    var q = h("input", { type: "text", "aria-label": "שאלת הסקר", placeholder: "השאלה" }); q.value = p.poll.q;
-    function optIn(v, i) { var f = h("input", { type: "text", class: "poll-opt", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳", placeholder: "תשובה " + LETTERS.charAt(i) + "׳" }); f.value = v || ""; return f; }
-    var fields = p.poll.opts.map(function (o, i) { return optIn(o.t, i); });
+    var LETTERS = "אבגדהוזח";
+    // the changes are kept while the edit form is drawn again (a live update, another button): ui.pollEd, for this message and this poll
+    var base = JSON.stringify([p.poll.q, p.poll.opts.map(function (o) { return o.t; })]);
+    var ed = ui.pollEd && ui.pollEd.pid === p.id && ui.pollEd.base === base ? ui.pollEd
+      : (ui.pollEd = { pid: p.id, base: base, q: p.poll.q, opts: p.poll.opts.map(function (o) { return o.t; }), off: false });
+    var q = h("input", { type: "text", "aria-label": "שאלת הסקר", placeholder: "השאלה", oninput: function () { ed.q = q.value; } }); q.value = ed.q;
+    function optIn(v, i) {
+      var f = h("input", { type: "text", class: "poll-opt", "aria-label": "תשובה " + LETTERS.charAt(i) + "׳", placeholder: "תשובה " + LETTERS.charAt(i) + "׳", oninput: function () { ed.opts[i] = f.value; } });
+      f.value = v || ""; return f;
+    }
+    var fields = ed.opts.map(function (t, i) { return optIn(t, i); });
     var list = h("div", { class: "poll-fields" }, fields);
     var more = h("button", { class: "act", type: "button", onclick: function () {
       if (fields.length >= LETTERS.length) return;
-      var f = optIn("", fields.length); fields.push(f); list.appendChild(f); f.focus();
+      ed.opts.push(""); var f = optIn("", fields.length); fields.push(f); list.appendChild(f); f.focus();
       if (fields.length >= LETTERS.length) more.remove();
     } }, "＋ תשובה נוספת");
+    function paintOff() { box.classList.toggle("poll-off", ed.off); [q].concat(fields).forEach(function (f) { f.disabled = ed.off; }); }
     var box = h("div", { class: "src-form poll-form poll-edit" }, h("b", { class: "poll-q", text: "הסקר (עוד לא הצביעו בו, אז אפשר לשנות)" }), q, list,
       h("div", { class: "row" }, fields.length < LETTERS.length ? more : null, h("span", { class: "spacer" }),
         h("button", { class: "act", type: "button", onclick: function (e) {
-          off = !off; box.classList.toggle("poll-off", off);
-          [q].concat(fields).forEach(function (f) { f.disabled = off; });
-          e.currentTarget.textContent = off ? "החזרת הסקר" : "הסרת הסקר";
-        } }, "הסרת הסקר")));
+          ed.off = !ed.off; paintOff();
+          e.currentTarget.textContent = ed.off ? "החזרת הסקר" : "הסרת הסקר";
+        } }, ed.off ? "החזרת הסקר" : "הסרת הסקר")));
+    paintOff();
     return { el: box, read: function () {
-      if (off) return null;
+      if (ed.off) return null;
       var opts = fields.map(function (f) { return f.value.trim(); }).filter(Boolean);
       if (!q.value.trim() || opts.length < 2) { toast("צריך שאלה ולפחות שתי תשובות"); return false; }
       return { q: q.value.trim(), opts: opts };
     } };
   }
   function pollVoted(p) { return !!(p.poll && pollStats(p).total); }
   function attachPoll(msg, key) {
     var pl = ui.poll[key]; if (!pl) return;
     msg.poll = { q: pl.q, opts: pl.opts.map(function (x) { return { t: x, votes: [] }; }) };
-    delete ui.poll[key];
+    delete ui.poll[key]; pollDraftEnd(key);
   }
   // Polls are private: nobody sees who voted for what. Before voting a member sees only how many members took part; after voting, the percentage of each answer.
   // On the real site (update-47.sql) the database holds back the other members' votes: p.poll.voters is the number who voted and o.n the count of an answer
   // (sent only to a member who voted); in the prototype the votes sit in the post and the same rules are applied when drawing.
   function pollStats(p) {
     var opts = p.poll.opts, mine = -1;
@@ -399,88 +478,177 @@
     if (!p.poll) return null;
     var st = pollStats(p), voted = st.mine !== -1, pct = function (n) { return st.total ? Math.round(100 * n / st.total) : 0; };
     function vote(i) {
       var was = st.mine === i, opt = was ? null : i;
       if (LIVE && state.pollPriv) {
         window.LADAAT_DB.pollVote(p.id, opt).then(function (r) {
-          p.poll.opts.forEach(function (x, j) { x.votes = j === opt ? [state.me] : []; x.n = r.counts ? r.counts[j] : undefined; });
+          p.poll.opts.forEach(function (x, j) { x.votes = j === opt ? [state.me] : []; x.n = r.counts ? r.counts[j] : undefined; x.who = r.who && Array.isArray(r.who[j]) ? r.who[j].map(String) : undefined; });
           p.poll.voters = r.voters; renderMain();
         }, function () { toast("ההצבעה לא נשמרה. נסה שוב בעוד רגע."); });
         return;
       }
       p.poll.opts.forEach(function (x, j) { x.votes = x.votes.filter(function (v) { return v !== state.me; }); if (j === opt) x.votes.push(state.me); });
       save(); renderMain();
     }
+    // who chose what (Moshe 15.11.2026, update-130.sql): shown under each answer once the member has voted; said plainly before the vote
+    var whoOf = function (o) { return o.who || (p.poll.voters == null ? o.votes : null) || []; };
     return h("div", { class: "poll" },
       h("b", { class: "poll-q", text: p.poll.q }),
+      voted || (LIVE && !state.pollWho) ? null : h("span", { class: "poll-note", text: "אחרי שתצביע תראה כמה בחרו בכל תשובה, ומי בחר מה." }),
       p.poll.opts.map(function (o, i) {
         var mine = st.mine === i;
         return h("button", { class: "poll-opt" + (mine ? " on" : ""), type: "button", onclick: function () { vote(i); } },
           voted ? h("span", { class: "poll-bar", style: "width:" + pct(st.counts[i]) + "%" }) : null,
           h("span", { class: "poll-t", text: (mine ? "✓ " : "") + o.t }),
-          voted ? h("span", { class: "poll-n", text: pct(st.counts[i]) + "%" }) : null);
+          voted ? h("span", { class: "poll-n", text: pct(st.counts[i]) + "%" }) : null,
+          voted && whoOf(o).length ? h("span", { class: "poll-who", text: whoOf(o).map(function (id) { return user(id).name; }).join(", ") }) : null);
       }),
       h("span", { class: "where", text: voted
         ? "הצביעו " + st.total + " מתוך " + st.members + " חברים · לחיצה על התשובה שלך מבטלת"
-        : st.total + " מתוך " + st.members + " חברים כבר הצביעו (" + Math.round(100 * st.total / st.members) + "%). התוצאות נחשפות אחרי ההצבעה, וההצבעה אישית." }));
+        : st.total + " מתוך " + st.members + " חברים כבר הצביעו (" + Math.round(100 * st.total / st.members) + "%). התוצאות נחשפות אחרי ההצבעה." }));
   }
   // ---------- asking the AI to write in the thread, under its own name ----------
   function aiAskBtn(key) {
     ui.aiReq = ui.aiReq || {};
-    return h("button", { class: "act ai-ask", type: "button", onclick: function () { ui.aiReq[key] = !ui.aiReq[key]; renderMain(); } }, "✦ בקשה מ" + aiCfg().name);
+    return h("button", { class: "act ai-ask", type: "button", onclick: function () { ui.aiReq[key] = !ui.aiReq[key]; ui.aiReqShown = null; renderMain(); } }, "✦ בקשה מ" + aiCfg().name);
   }
   function aiReqForm(s, t, key) {
     var rep = ui.reply[key];
-    var ta = h("textarea", { id: "aireq-" + key, rows: 2, placeholder: "מה לבקש? למשל: מה דעתך על המחלוקת? או: מה ידוע על תקופת הגאונים בבבל?" });
-    setTimeout(function () { ta.focus(); }, 0);
+    // the request stays while the page is drawn again (ui.aiReqText), and the cursor moves here only when the box opens, not on every drawing
+    ui.aiReqText = ui.aiReqText || {};
+    var ta = h("textarea", { id: "aireq-" + key, rows: 2, placeholder: "מה לבקש? למשל: מה דעתך על המחלוקת? או: מה ידוע על תקופת הגאונים בבבל?",
+      oninput: function () { ui.aiReqText[key] = ta.value; } });
+    ta.value = ui.aiReqText[key] || "";
+    if (ui.aiReqShown !== key) { ui.aiReqShown = key; setTimeout(function () { if (ta.isConnected) ta.focus(); }, 0); }
     function send() {
       var r = ta.value.trim(); if (!r) { ta.focus(); return; }
-      ui.aiReq[key] = false;
+      ui.aiReq[key] = false; delete ui.aiReqText[key]; ui.aiReqShown = null;
       askPublic(s, t, r, rep ? rep.to : null);
       delete ui.reply[key];
     }
     ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
     return h("div", { class: "ai-req" },
       h("b", { text: "בקשה מ" + aiCfg().name }),
-      h("span", { class: "where", text: "הנציג יכתוב הודעה בשרשור בשמו, וליד ההודעה יופיע שאתה ביקשת. עלות: " + (freeAI("post") ? "חינם, ב-Gemini." : "כ-" + price("post") + " קרדיטים, לפי האורך בפועל.") + (rep ? " ההודעה תהיה תגובה ל" + user(rep.author).name + "." : "") }),
-      ta, engineSeg(),
+      h("span", { class: "where", text: "הנציג יכתוב הודעה בשרשור בשמו, וליד ההודעה יופיע שאתה ביקשת. עלות: " + (triageOn("post") ? "חינם. אם הבקשה צריכה את המודל החזק, תישאל קודם." : freeAI("post") ? "חינם, ב-Gemini." : "כ-" + price("post") + " קרדיטים, לפי האורך בפועל.") + (rep ? " ההודעה תהיה תגובה ל" + user(rep.author).name + "." : "") }),
+      ta, triageOn("post") ? null : engineSeg(),
       h("div", { class: "row end" },
-        h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.aiReq[key] = false; renderMain(); } }, "ביטול"),
-        h("button", { class: "btn ai sm", type: "button", onclick: send }, "שליחה לנציג")));
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.aiReq[key] = false; ui.aiReqShown = null; renderMain(); } }, "ביטול"),
+        h("button", { class: "btn quiet sm", type: "button", onclick: send }, "שליחה לנציג")));
   }
   function askPublic(s, t, request, replyToId, ok) {
     if (!needSample()) return;
     if (!ok) return aiGate("post", [s], function (cs) { askPublic(s, t, request, replyToId, { consent: cs }); });
+    // the whole discussion first: on the real site only the recent days are read at sign-in (config.js recentDays), so an older discussion
+    // may hold only its last messages; the representative must know all of it (Yossi 19.11.2026)
+    if (t && LIVE && window.LADAAT_DB.loadThread && window.LADAAT_DB.loadThread(t.id)) {
+      window.LADAAT_DB.threadLoaded(t.id).then(function () { askPublic(s, thread(t.id) || t, request, replyToId, ok); });
+      return;
+    }
+    if (ok.strong && balance() < price("post")) { openModal({ kind: "credits", need: "post" }); return; }
     if (!charge("post")) return;
     var c = aiCfg();
     aiBegin();
     var prompt =
       // the voice and the ground rules come from the server (PROMPTS.base and .post in ai/index.ts); here only who asks and where (15.11.2026)
-      "שמך כאן: \"" + c.name + "\". " + aiName(state.me) + " ביקש ממך לכתוב הודעה שתתפרסם בשרשור, בשמך, לעיני כל המשתתפים.\n" +
+      "שמך כאן: \"" + c.name + "\". " + aiName(state.me) + " פנה אליך, ותשובתך תתפרסם " + (t ? "בשרשור" : "בצ'אט") + ", בשמך, לעיני כל המשתתפים.\n" +
       privateRule(s) + "\n\n" +
       guideText(s.id) +
       (c.answerRules ? "הוראות להשבה מאת הנהלת בית המדרש: " + c.answerRules + "\n" : "") +
       (c.publicRules ? "הוראות לכתיבה בשרשור מאת הנהלת בית המדרש: " + c.publicRules + "\n" : "") +
-      "\nהמקום: " + whereText(s) + "\nנושא השרשור: " + t.title + "\n\nהשיחה עד עכשיו:\n" + transcript(t.posts, 40) + "\n\n" +
-      "הבקשה של " + aiName(state.me) + ": " + aiText(request) + "\n\nכתוב רק את ההודעה עצמה.";
-    var post = { id: uid("p"), author: AI, text: "כותב…", ts: Date.now(), reactions: {}, pending: true, askedBy: state.me, request: request };
+      "\nהמקום: " + whereText(s) + (t ? "\nנושא השרשור: " + t.title : "") + "\n\nהשיחה עד עכשיו (אתה מכיר את כולה, ומותר לך להתייחס לכל הודעה בה; ענה על הבקשה של עכשיו):\n" + transcript(t ? t.posts : s.messages.slice(-40), 40) + "\n\n" +
+      "הבקשה של " + aiName(state.me) + ": " + aiText(request) + "\n\nבצע את הבקשה עצמה, ישר, וכתוב רק את ההודעה שתתפרסם: בלי להסביר את הבקשה, בלי להעיר עליה ובלי לחזור עליה.";
+    var post = { id: uid("p"), author: AI, text: "…", ts: Date.now(), reactions: {}, pending: true, askedBy: state.me, request: request };
     if (replyToId) post.replyTo = replyToId;
     // the server saves the post in the AI's name (update-14.sql); the browser only shows it
-    aiSend([s], ok.consent, { post: { id: post.id, space: s.id, thread: t.id, replyTo: replyToId || null } });
-    t.posts.push(post);
-    render();
-    setTimeout(function () { var el = document.getElementById("post-" + post.id); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 30);
-    function paint() { var el = document.querySelector('[data-post="' + post.id + '"] .body'); if (el) el.textContent = post.text; }
-    sample(prompt, { cache: false, onText: function (u) { if (u.text) { post.text = u.text; paint(); } } })
-      .then(function (res) { post.text = res.text; post.pending = false; save(); render(); toast("ההודעה של הנציג פורסמה בשרשור"); })
+    aiSend([s], ok.consent, { post: { id: post.id, space: s.id, thread: t ? t.id : null, replyTo: replyToId || null }, strong: ok.strong === true || undefined });
+    // while it writes (Moshe 23.11.2026): no bubble, only "נציג ה-AI מקליד…", the same quiet line a member has in a chat; it is kept alive
+    // until the answer comes. In a discussion, where there is no such line, one quiet word
+    var typing = null;
+    if (!t) {
+      var mark = function () { ((ui.typing = ui.typing || {})[s.id] = ui.typing[s.id] || {})[AI] = Date.now(); paintTyping(s.id); };
+      mark(); typing = setInterval(mark, 3000);
+    } else toast(c.name + " כותב תשובה…");
+    function done() { if (typing) { clearInterval(typing); typing = null; if (ui.typing && ui.typing[s.id]) delete ui.typing[s.id][AI]; paintTyping(s.id); } }
+    // the answer comes whole, as one bubble, as if it was sent at the end of the writing (the saved row may have come first: the same id)
+    sample(prompt, { cache: false })
+      .then(function (res) {
+        done(); post.text = txPlain(res.text); post.pending = false; post.ts = Date.now();
+        var list = t ? (thread(t.id) || t).posts : (space(s.id) || s).messages;
+        if (!list.some(function (x) { return x.id === post.id; })) list.push(post);
+        save(); render();
+        if (t) setTimeout(function () { var el = document.getElementById("post-" + post.id); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }, 30);
+      })
       .catch(function (e) {
-        t.posts = t.posts.filter(function (x) { return x.id !== post.id; });
-        refund("post"); save(); render(); toast(aiError(e));
+        done();
+        refund("post"); save(); render();
+        if (e && e.code === "needs_strong") askStrong(s, t, request, replyToId, ok); else toast(aiError(e));
       });
   }
 
+  // Gemini found that this request needs the strong model: one calm line with the price, and nothing is charged without "כן"
+  function askStrong(s, t, request, replyToId, ok) {
+    var old = document.querySelector(".toast"); if (old) old.remove();
+    clearTimeout(toastTimer);
+    var box = h("div", { class: "toast", role: "status" },
+      "הבקשה הזו צריכה את המודל החזק: כ-" + price("post") + " קרדיטים. לכתוב? ",
+      h("button", { class: "btn quiet sm", type: "button", onclick: function () { box.remove(); askPublic(s, t, request, replyToId, { consent: ok.consent, strong: true }); } }, "כן"),
+      " ",
+      h("button", { class: "btn quiet sm", type: "button", onclick: function () { box.remove(); } }, "לא"));
+    document.body.appendChild(box);
+    toastTimer = setTimeout(function () { box.classList.add("out"); setTimeout(function () { box.remove(); }, 320); }, 15000);
+  }
+
+  // ״עזור לי לנסח״ (משה 19.11.2026): הנציג מציע כותרת ברורה וניסוח חד יותר של השאלה הפותחת (הפסקה הראשונה), בלי לגעת בתוכן ובטענות.
+  // זו הצעה בלבד: החבר רואה אותה ולוחץ ״להחליף״ (הכותרת והפסקה הראשונה מתחלפות) או ״לא״. בחינם, ב-Gemini (המשימה title)
+  function phraseBox(s, titleId, bodyId, err) {
+    var P = ui.phrase = ui.phrase || {}, v = P[titleId];
+    var btn = h("button", { class: "btn quiet sm", type: "button", disabled: !!(v && v.busy), onclick: function () { helpPhrase(s, titleId, bodyId, err); } }, v && v.busy ? "מנסח…" : "עזור לי לנסח");
+    if (!v || !v.title) return h("div", { class: "row" }, btn);
+    return h("div", { class: "phrase-offer" },
+      h("div", { class: "legend", text: "הצעת ניסוח. התוכן והטענות שלך לא השתנו." }),
+      h("div", null, h("b", { text: "כותרת: " }), h("span", { text: v.title })),
+      v.open ? h("div", null, h("b", { text: "השאלה הפותחת: " }), h("span", { text: v.open })) : null,
+      h("div", { class: "row" },
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () {
+          var t = document.getElementById(titleId), bd = document.getElementById(bodyId);
+          if (t) { t.value = v.title; ui.drafts[titleId] = v.title; }
+          if (bd && v.open) {
+            var parts = bd.value.split(/(\n\s*\n)/);
+            parts[0] = v.open; bd.value = parts.join(""); ui.drafts[bodyId] = bd.value;
+          }
+          delete P[titleId]; renderMain();
+        } }, "להחליף"),
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () { delete P[titleId]; renderMain(); } }, "לא")));
+  }
+  function helpPhrase(s, titleId, bodyId, err, ok) {
+    var body = (document.getElementById(bodyId) || {}).value || "", P = ui.phrase = ui.phrase || {};
+    // the demonstration (kikar.html without login) shows how the offer looks, with a fixed example
+    if (!LIVE) { P[titleId] = { title: "לימוד בשעת הסעודה: מצווה או זלזול?", open: "האם מותר ללמוד בשעת הסעודה, או שיש בזה זלזול בברכה ובסעודה עצמה? אשמח לשמוע מקורות לכאן ולכאן." }; renderMain(); return; }
+    if ((P[titleId] && P[titleId].busy) || !needSample()) return;
+    if (body.trim().length < 20) { err.textContent = "כתוב קודם את מה שרצית לשאול, והנציג יציע לו ניסוח."; return; }
+    if (!ok) return aiGate("title", [s], function (c) { helpPhrase(s, titleId, bodyId, err, { consent: c }); });
+    if (!charge("title")) return;
+    aiBegin();
+    var first = body.trim().split(/\n\s*\n/)[0].slice(0, 1500);
+    var prompt = "חבר כותב דיון חדש בבית המדרש. הצע לו שני דברים, בלי לשנות את התוכן, את הטענות או את העמדה שלו, ובלי להוסיף דבר משלך:\n" +
+      "1. כותרת אחת ברורה וקצרה (עד 8 מילים), עניינית, בלי מירכאות ובלי נקודה בסוף.\n" +
+      "2. ניסוח חד וברור יותר של הפסקה הפותחת שלו, באותו אורך בערך ובאותה לשון שלו. אם היא כבר ברורה, החזר אותה כמו שהיא.\n" +
+      "כתוב בדיוק שתי שורות: ״כותרת: ...״ ואחריה ״פתיחה: ...״.\n\nהפסקה הפותחת:\n" + aiText(first) + "\n\nכל מה שכתב (לרקע בלבד):\n" + aiText(snippet(body, 3000));
+    P[titleId] = { busy: true }; renderMain();
+    aiSend([s], ok.consent);
+    sample(prompt, { cache: false })
+      .then(function (res) {
+        var txt = String(res && res.text || ""), t = (txt.match(/כותרת:\s*(.+)/) || [])[1] || "", o = (txt.match(/פתיחה:\s*([\s\S]+)/) || [])[1] || "";
+        t = t.replace(/["״]/g, "").trim().slice(0, 120); o = o.trim().slice(0, 1600);
+        P[titleId] = t ? { title: t, open: o && o !== first.trim() ? o : "" } : null;
+        if (!t) toast("לא הצלחתי להציע ניסוח כרגע. נסה שוב בעוד רגע.");
+      })
+      .catch(function (e) { refund("title"); P[titleId] = null; toast(aiError(e)); })
+      .then(function () { if (!P[titleId]) delete P[titleId]; renderMain(); });
+  }
+
   // a title for a new thread, from what the member already wrote; nothing is published until they press "פרסום"
   function suggestTitle(s, titleId, bodyId, err, ok) {
     var body = (document.getElementById(bodyId) || {}).value || "";
     if (ui.aiTitle || !needSample()) return;
     if (body.trim().length < 20) { err.textContent = "כתוב קודם את התוכן, והעוזר יציע לו כותרת."; return; }
     if (!ok) return aiGate("title", [s], function (c) { suggestTitle(s, titleId, bodyId, err, { consent: c }); });
@@ -497,13 +665,70 @@
         var el = document.getElementById(titleId); if (el && v) el.value = v;
       })
       .catch(function (e) { refund("title"); toast(aiError(e)); })
       .then(function () { ui.aiTitle = false; renderMain(); });
   }
   // a new post in an open space is read once, and one that may not suit the beit midrash is pointed out to the management
+  // the assistant answers when it is addressed (Moshe 18.11.2026): "@<its name>" anywhere in a message, or its name at the start
+  // ("נציג ה-AI, ..."), in a discussion and in a chat (the open chat and a group chat; a group chat with consent). It never steps into a
+  // conversation by itself. In a discussion: free for the member, written at once as a reply; with credits, the request form opens with the
+  // words in it, so the price is seen first. In a chat it answers at once. A chat between two is never sent: a calm line says why.
+  // Off until the management turns it on (aiCfg().answerTag)
+  function aiAddressed(s, t, p) {
+    var c = aiCfg();
+    if (!s || !FEATURES.ai || c.answerTag !== true || !c.enabled || p.author !== state.me || !sample) return false;
+    var name = nameNorm(c.name), text = nameNorm(p.text);
+    if (!name) return false;
+    // the tag: the full name, or the short ones (Moshe 18.11.2026), each standing alone (not the start of a longer word); the longest first
+    var tags = [name, "נציג", "AI"].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(function (x, y) { return y.length - x.length; });
+    var tagRe = new RegExp("@(" + tags.map(escRe).join("|") + ")(?![A-Za-z\u05D0-\u05EA])", "gi");
+    var tagged = tagRe.test(text), called = text.indexOf(name) === 0 && /^[\s,:׃.!?]/.test(text.slice(name.length) || " ");
+    tagRe.lastIndex = 0;
+    // a reply to one of its own messages addresses it too (Moshe 18.11.2026), in a discussion and in a chat
+    var mine = p.replyTo ? ((t ? t.posts : s.messages) || []).find(function (x) { return x.id === p.replyTo && x.author === AI && !x.deleted; }) : null;
+    var room = !t && isAiChat(s);   // his own chat with the representative: every message is to it, no tag needed
+    if (!tagged && !called && !mine && !room) return false;
+    if (!room && (!c.allowPublic || !aiUse("post", s))) return false;
+    if (room && !aiOn(s)) return false;
+    // a voice message (Moshe 18.11.2026): written out by Gemini first; the text is used only for the answer
+    var voice = (p.files || []).find(function (f) { return f && f.voice && /^audio\//.test(f.type || "") && f.path; });
+    if (voice && LIVE) { aiVoiceAsk(s, t, p, voice, VOICE_MARK.test(text) ? "" : text.replace(tagRe, " ").trim()); return true; }
+    var request = text.replace(tagRe, " ");
+    if (!tagged && called) request = request.slice(name.length);
+    request = request.replace(/^[\s,:׃.!?]+/, "").trim() || "(החבר רק קרא לך בשמך, בלי בקשה. ענה בשורה אחת חמה, למשל ״כאן. במה אפשר לעזור?״, ואל תענה על הודעות קודמות.)";
+    if (mine) request += "\n(זו תגובה להודעה שלך: «" + snippet(plain(mine.text), 400) + "»)";
+    if (typeof directNet === "function") directNet();
+    if (!t || freeAI("post")) { askPublic(s, t, request, p.id); return true; }   // with the per-request routing, always (triageOn)
+    ui.aiReq = ui.aiReq || {}; ui.aiReqText = ui.aiReqText || {};
+    ui.aiReq[t.id] = true; ui.aiReqText[t.id] = request; ui.aiReqShown = null;
+    renderMain();
+    return true;
+  }
+  // the recording is read once it is saved (the server reads it from the post), then the answer goes as with a written message
+  function aiVoiceAsk(s, t, p, f, typed) {
+    if (typeof directNet === "function") directNet();   // the message is sent now, so the server finds it
+    var tries = 0;
+    (function go() {
+      tries++;
+      window.LADAAT_DB.ai({ action: "transcribe", post: p.id, file: f.path }).then(function (r) {
+        voiceSaved[f.path] = r.text;
+        // what was said is the request itself (Moshe 20.11.2026: the answer spoke about the recording instead of answering it)
+        var said = String(r.text || "").trim().slice(0, 4000);
+        // a text that is only a note (״(לא נשמע דיבור)״, ״[שקט]״) is no speech too (Moshe 23.11.2026: the answer said it could not hear)
+        if (/^\s*$|^\s*[(\[]\s*(אין (בהקלטה )?דיבור|לא נשמע|לא ברור|שקט|רעש|מוזיקה|inaudible|silence|no speech)[^)\]]*[)\]]\s*[.]?\s*$|^\s*(אין (בהקלטה )?דיבור|לא נשמע( דיבור)?|שקט|רעש|מוזיקה|inaudible|silence|no speech)\s*[.]?\s*$/i.test(said)
+          || !said.replace(/\[(לא ברור|\?)\]/g, "").replace(/[\s.,…\-–]/g, "")) said = "";
+        if (!said) { toast("לא נשמע בהקלטה דיבור שאפשר לענות עליו. אפשר לנסות שוב או לכתוב במילים."); return; }
+        askPublic(s, t, (typed ? typed + "\n" : "") + said + "\n(החבר אמר את זה בהקלטה קולית, וזה התמלול. ענה על הדברים עצמם, כאילו כתב אותם, ואל תזכיר את ההקלטה או את התמלול. במקומות שסומנו [לא ברור] או [?] התמלול לא בטוח. אם יש סימון כזה, או שהתמלול קצר מדי, קטוע או משובש, אל תנחש ואל תענה בביטחון על מה שלא נשמע: שאל קודם, בכנות ובקצרה, למשל ״לא שמעתי טוב את סוף ההקלטה. האם אמרת…?״ או ״לא הייתי בטוח במילה הזו, הבנתי כך: … נכון?״. על מה שנשמע ברור אפשר לענות. אל תכתוב את הסימונים עצמם.)", p.id);
+      }, function (e) {
+        if (tries < 4 && !(e && e.code === "off")) { setTimeout(go, 3000); return; }
+        toast(calmErr(e, "voice to ai", "לא הצלחתי לשמוע את ההקלטה כרגע. אפשר לכתוב לי במילים."));
+      });
+    })();
+  }
   function aiCheckPost(s, t, p) {
+    aiAddressed(s, t, p);
     if (!FEATURES.ai || !aiCfg().enabled || !aiAuto("flag") || !s || !s.public || !sample || String(p.text || "").length < 40) return;
     if (!freeAI("flag") && balance() < price("flag")) return;
     meterKind = "flag";
     aiBegin();
     var text = aiText(snippet(p.text, 4000));
     aiSend([s], false, { post: { id: p.id, space: s.id, thread: t ? t.id : null } });
@@ -514,12 +739,14 @@
 
   // ---------- voice messages: record, send as a file in Storage (Opus, about 24 kbit/s), play with a waveform ----------
   // The recording is an ordinary attachment { type: audio/…, voice: true, dur: seconds, peaks: [0..100] } on the post, so storage, access rules,
   // mail and deletion are the ones files already have. The post's text is "הקלטה קולית (0:42)" unless the member wrote something.
   var VOICE_MAX = 300, VOICE_BARS = 40, VOICE_MARK = /^הקלטה קולית \(\d+:\d\d\)$/;
   var rec = null, voiceAud = {}, voiceTx = {};
+  // the transcription's own marks (Moshe 23.11.2026): [לא ברור] is shown as "…", and [?] after an unsure word is not shown at all
+  function txPlain(x) { return String(x || "").replace(/\s*\[\?\]/g, "").replace(/\[לא ברור\]/g, "…"); }
   // the texts already made for recordings on the page (by anyone who may read them): asked for once per message, in small batches,
   // so a recording that has its text shows it and opens it at once, with no request to Gemini (Moshe 13.11.2026)
   var voiceSaved = {}, voiceAsked = {}, voiceQueue = [];
   function voiceLookup(pid) {
     if (!LIVE || !window.LADAAT_DB.voiceTexts || voiceAsked[pid]) return;
     voiceAsked[pid] = 1; voiceQueue.push(pid);
@@ -538,14 +765,18 @@
     var n = err && err.name;
     if (n === "NotAllowedError" || n === "SecurityError") return "הגישה למיקרופון נחסמה. כדי להקליט, יש להתיר את המיקרופון לאתר הזה (בסמל שליד כתובת האתר) ולנסות שוב.";
     if (n === "NotFoundError" || n === "OverconstrainedError") return "לא נמצא מיקרופון במחשב.";
     if (n === "NotReadableError") return "המיקרופון תפוס בתוכנה אחרת. סגור אותה ונסה שוב.";
     return "לא הצלחנו להפעיל את המיקרופון.";
   }
+  // While recording, the writing bar holds only a place for the recording (vrec-slot), and the one recording panel is moved into the place
+  // that is on the page (recHome). A live redraw builds a fresh copy of the chat to compare (a new message, "כותב…" of the AI helper):
+  // handing the panel itself to that copy took it off the page, and a second later the recording was taken as left and was cancelled
+  // (Moshe 22.11.2026). display: contents keeps the panel laid out as a direct part of the writing row, exactly as before
   function voiceBtn(key) {
-    if (rec && rec.key === key) return rec.panel;
+    if (rec && rec.key === key) return h("span", { class: "vrec-slot", "data-k": String(key), style: "display:contents" });
     if (offlineNow()) return null;
     return h("button", { class: "act tool-voice", type: "button", disabled: !!rec, title: "הקלטה קולית, עד חמש דקות", "aria-label": "הקלטה קולית", onclick: function () { recStart(key); } }, icon("mic"));
   }
   function recStart(key) {
     if (rec) return;
     if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { toast("הדפדפן הזה לא מאפשר הקלטה. נסה דפדפן עדכני, ובאתר המאובטח בלבד."); return; }
@@ -554,52 +785,66 @@
       var mt = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); }) || "";
       var mr;
       try { mr = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
       catch (e) { stream.getTracks().forEach(function (t) { t.stop(); }); toast("לא הצלחנו להתחיל הקלטה בדפדפן הזה."); return; }
       var r = rec = { key: key, mr: mr, stream: stream, chunks: [], levels: [], t0: Date.now(), cancel: false, away: 0, ticks: 0 };
       try { var AC = window.AudioContext || window.webkitAudioContext; r.ctx = new AC(); var src = r.ctx.createMediaStreamSource(stream); r.an = r.ctx.createAnalyser(); r.an.fftSize = 512; src.connect(r.an); r.buf = new Uint8Array(r.an.fftSize); } catch (e) { r.an = null; }
-      var cv = h("canvas", { class: "vrec-wave", width: 240, height: 30, "aria-hidden": "true" }), tm = h("span", { class: "vrec-time", text: "0:00" });
+      var cv = h("canvas", { class: "vrec-wave", width: 360, height: 52, "aria-hidden": "true" }), tm = h("span", { class: "vrec-time", text: "0:00" });
       r.cv = cv; r.tm = tm;
       r.panel = h("span", { class: "vrec", role: "group", "aria-label": "הקלטה בעיצומה" },
         h("i", { class: "vrec-dot", "aria-hidden": "true" }), cv, tm,
-        h("button", { class: "act", type: "button", onclick: function () { recStop(false); } }, "סיום והוספה"),
-        h("button", { class: "act", type: "button", onclick: function () { recStop(true); } }, "ביטול"));
+        h("button", { class: "vrec-btn vrec-ok", type: "button", onclick: function () { recStop(false); } }, "סיום והוספה"),
+        h("button", { class: "vrec-btn vrec-cancel", type: "button", onclick: function () { recStop(true); } }, "ביטול"));
       mr.ondataavailable = function (e) { if (e.data && e.data.size) r.chunks.push(e.data); };
       mr.onstop = function () {
-        clearInterval(r.timer);
+        clearInterval(r.timer); if (r.mo) r.mo.disconnect();
         r.stream.getTracks().forEach(function (t) { t.stop(); });
         try { if (r.ctx) r.ctx.close(); } catch (e) {}
         var dur = (Date.now() - r.t0) / 1000;
         if (rec === r) rec = null;
         if (!r.cancel && r.chunks.length) {
           if (dur < 1) toast("ההקלטה קצרה מדי.");
           else addVoice(r.key, new Blob(r.chunks, { type: r.mr.mimeType || mt || "audio/webm" }), dur, voicePeaks(r.levels));
         }
         renderMain();
       };
       mr.start(1000);
       r.timer = setInterval(recTick, 80);
-      renderMain();
+      renderMain(); recHome(r);
+      if (window.MutationObserver) { r.mo = new MutationObserver(function () { if (rec === r) recHome(r); }); r.mo.observe(document.body, { childList: true, subtree: true }); }
     }, function (err) { toast(micMsg(err)); });
   }
+  // the panel goes into the place for its writing bar that is on the page; with no such place, it stays where it is (recTick decides)
+  function recHome(r) {
+    if (!r || !r.panel) return;
+    var here = r.panel.parentNode && r.panel.parentNode.classList && r.panel.parentNode.classList.contains("vrec-slot") && r.panel.isConnected;
+    if (here) return;
+    var slot = [].find.call(document.querySelectorAll(".vrec-slot"), function (x) { return x.getAttribute("data-k") === String(r.key); });
+    if (slot) slot.appendChild(r.panel);
+  }
   function recTick() {
     var r = rec; if (!r) return;
+    recHome(r);
     r.ticks++;
     var lv = 0;
     if (r.an) { r.an.getByteTimeDomainData(r.buf); var s = 0; for (var i = 0; i < r.buf.length; i++) { var v = (r.buf[i] - 128) / 128; s += v * v; } lv = Math.min(1, Math.sqrt(s / r.buf.length) * 3.2); }
     r.levels.push(lv);
     var el = (Date.now() - r.t0) / 1000;
     r.tm.textContent = fmtDur(el);
-    var c = r.cv.getContext("2d"), W = r.cv.width, H = r.cv.height, n = 40, bw = W / n;
+    // fine rounded bars in the site's blue (Moshe 18.11.2026), the older ones a little fainter; the canvas is drawn at twice its size, so they stay sharp
+    var c = r.cv.getContext("2d"), W = r.cv.width, H = r.cv.height, n = 45, bw = W / n;
     c.clearRect(0, 0, W, H); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#23405e";
     var last = r.levels.slice(-n);
     for (var k = 0; k < last.length; k++) {   // the newest bar on the right, the older ones move to the left
-      var h2 = Math.max(3, last[last.length - 1 - k] * (H - 4)), x = W - (k + 1) * bw;
-      c.fillRect(x + 1, (H - h2) / 2, Math.max(2, bw - 3), h2);
+      var h2 = Math.max(9, last[last.length - 1 - k] * (H - 4)), x = W - (k + 1) * bw;   // a quiet moment is a small rounded pill, not a dot
+      var w2 = Math.max(3, bw * .42); c.globalAlpha = Math.max(.35, 1 - k / n * .7);
+      c.beginPath(); if (c.roundRect) c.roundRect(x + (bw - w2) / 2, (H - h2) / 2, w2, h2, w2 / 2); else c.rect(x + (bw - w2) / 2, (H - h2) / 2, w2, h2); c.fill();
     }
-    // the recording belongs to the composer it started in: if that is gone (the member went elsewhere), it ends rather than listen on
+    c.globalAlpha = 1;
+    // the recording belongs to the composer it started in: if no place for it is on the page (the member went to another discussion or
+    // chat, or closed the panel), it ends rather than listen on. A redraw of the same place never ends it (recHome puts it back first)
     if (!r.panel.isConnected) { if (++r.away > 12) { toast("ההקלטה בוטלה כי עזבת את מקום הכתיבה."); recStop(true); } } else r.away = 0;
     if (el >= VOICE_MAX) { toast("הגעת לחמש דקות, ההקלטה נעצרה והתווספה."); recStop(false); }
   }
   function recStop(cancel) {
     var r = rec; if (!r) return;
     r.cancel = !!cancel; clearInterval(r.timer);
@@ -666,13 +911,13 @@
     paint();
     if (a.path) voiceLookup(p.id);
     var tx = voiceTx[id], box = null;
     if (tx && (tx.text || tx.err || tx.busy)) box = h("div", { class: "vp-tx" },
       h("div", { class: "vp-tx-top" }, h("span", { class: "vp-tx-h", text: "טקסט ההקלטה" }),
         tx.busy ? null : h("button", { class: "act vp-tx-x", type: "button", onclick: function () { delete voiceTx[id]; renderMain(); } }, "סגירה")),
-      tx.busy ? h("div", { class: "where", text: "מתמלל…" }) : tx.err ? h("div", { class: "err", text: tx.err }) : h("div", { class: "vp-tx-t", text: tx.text }),
+      tx.busy ? h("div", { class: "where", text: "מתמלל…" }) : tx.err ? h("div", { class: "err", text: tx.err }) : h("div", { class: "vp-tx-t", text: txPlain(tx.text) }),
       tx.text ? aiNote() : null);
     var txBtn = !a.path && LIVE ? null : h("button", { class: "act vp-txbtn" + (a.path && voiceSaved[a.path] ? " has-tx" : ""), "data-file": a.path || null, style: a.path && voiceSaved[a.path] ? "color:var(--accent)" : null, type: "button", title: tx && tx.text ? "הסתרת הטקסט" : "טקסט ההקלטה", "aria-label": tx && tx.text ? "הסתרת הטקסט" : "טקסט ההקלטה", disabled: !!(tx && tx.busy), onclick: function () {
       if (tx && tx.text) { delete voiceTx[id]; renderMain(); return; }
       // already written (by this member or another): shown at once, from the saved text
       if (a.path && voiceSaved[a.path]) { voiceTx[id] = { text: voiceSaved[a.path] }; renderMain(); return; }
       if (!LIVE) { voiceTx[id] = { err: "התמלול פועל באתר עצמו, לא בגרסת ההדגמה." }; renderMain(); return; }
