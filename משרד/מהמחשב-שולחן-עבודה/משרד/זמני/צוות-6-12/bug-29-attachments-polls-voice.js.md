Weekly bug hunt: the diff below is this week's change to site/src/js/29-attachments-polls-voice.js (one part of a single SPA script/stylesheet; other parts define helpers it calls).
Find REAL bugs in the changed (+) lines only: wrong behaviour, crashes (null/undefined), wrong selectors, events bound twice, leaked listeners, XSS (unescaped member text into innerHTML), Also Hebrew spelling mistakes in user-facing strings. Do not report style or missing helpers defined elsewhere. Max 6 items.

diff --git a/site/src/js/29-attachments-polls-voice.js b/site/src/js/29-attachments-polls-voice.js
index 57989ca..7933b9b 100644
--- a/site/src/js/29-attachments-polls-voice.js
+++ b/site/src/js/29-attachments-polls-voice.js
@@ -4,60 +4,62 @@
   var MAX_FILE = 20 * 1024 * 1024;
   function attSpace(key) {
     if (key.indexOf("new-") === 0) return key.slice(4);
     var t = state.threads.find(function (x) { return x.id === key; });
     return t ? t.spaceId : key;
   }
   function attBusy(key) {
     if (!(ui.att[key] || []).some(function (a) { return a.uploading; })) return false;
     toast("רגע, הקובץ עוד עולה…");
     return true;
   }
   function shrinkImage(file, max) {
     return new Promise(function (ok, no) {
       var img = new Image(), src = URL.createObjectURL(file);
       img.onload = function () {
         URL.revokeObjectURL(src);
         var k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
         c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
         c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
         // its size goes with it (b.w, b.h): the post keeps it, and the picture's place is held before it arrives (picBox)
         c.toBlob(function (b) { if (b) { b.w = c.width; b.h = c.height; ok(b); } else no(); }, "image/jpeg", .85);
       };
       img.onerror = function () { URL.revokeObjectURL(src); no({ unreadable: true }); };
       img.src = src;
     });
   }
   function uploadAtt(key, file, hide) {
     var list = ui.att[key] = ui.att[key] || [];
     if (!attType(file)) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx) או הקלטה."); return; }
     var a = { name: file.name, type: file.type, size: file.size, uploading: true };
+    // the chip's small picture, from the file in this browser; not saved with the message (not enumerable)
+    if (/^image\//.test(file.type)) try { Object.defineProperty(a, "thumb", { value: URL.createObjectURL(file) }); } catch (e) {}
     if (hide && /^image\//.test(file.type)) a.spoil = true;
     list.push(a); renderMain();
     var ready = /^image\//.test(file.type) && !/gif/.test(file.type) ? shrinkImage(file, 2000) : Promise.resolve(file), sent = null;
     ready.then(function (blob) {
       if (blob.size > MAX_FILE) throw { big: true };
       a.type = blob.type || a.type; a.size = blob.size; sent = blob;
       if (blob.w && blob.h) { a.w = blob.w; a.h = blob.h; }
       return window.LADAAT_DB.uploadFile(attSpace(key), blob, a.type);
     }).then(function (path) { a.path = path; delete a.uploading; renderMain(); fileTextPrime(path, sent, a.type); }, function (e) {
       var i = list.indexOf(a); if (i !== -1) list.splice(i, 1);
       renderMain();
       toast(e && e.big ? "הקובץ גדול מדי (עד 20MB)." : e && e.unreadable ? "לא הצלחתי לקרוא את התמונה. נסה קובץ JPG או PNG." : "העלאת הקובץ לא הצליחה. נסה שוב.");
     });
   }
   // where a file is opened from: inside the post (prototype), or a signed link to Storage (the real site)
   // A picture that the top of the screen cuts through, changing its size as it arrives (its box before it loads is not its size), keeps
   // its bottom where it was: what the member reads is under it. The browser's own anchoring holds the top of what is on the screen, so
   // the messages under such a picture moved by the difference while the member scrolled (Moshe 22.11.2026; measured: 22 px in the chat
   // side panel). A picture wholly above the screen or wholly in it is left to the browser, which keeps the place for those by itself
   var picSize = window.ResizeObserver ? new ResizeObserver(function (es) {
     es.forEach(function (e) {
       var im = e.target, hNew = im.getBoundingClientRect().height, hOld = im.__h; im.__h = hNew;
       if (hOld == null || Math.abs(hNew - hOld) < 1 || !im.isConnected) return;
       var sc = scrollerOf(im); if (!sc || sc === document.scrollingElement) return;
       var r = im.getBoundingClientRect(), top = sc.getBoundingClientRect().top;
       if (r.top < top && r.top + hOld > top) sc.scrollTo({ top: sc.scrollTop + hNew - hOld, behavior: "instant" });   // instant: the scroller glides by its CSS
     });
   }) : null;
   // The picture's place, held before it arrives when its size is known (a.w, a.h: kept with every picture since 23.11.2026, and added to
   // the older ones once by site\tools\pic-sizes.js): the very width and height it will have (as .att-img img: at most the line's width and
@@ -181,66 +183,70 @@
     if (!ft) { toast("אפשר לצרף תמונה, PDF, קובץ Word (docx) או הקלטה."); return; }
     if (ft !== file.type) { try { file = new File([file], file.name, { type: ft }); } catch (e) {} }
     if (LIVE) { uploadAtt(key, file, hide); return; }
     var list = ui.att[key] = ui.att[key] || [];
     if (/^image\//.test(file.type)) {
       var rd = new FileReader();
       rd.onload = function () {
         var img = new Image();
         img.onload = function () {
           var k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
           c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
           c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
           var a0 = { name: file.name, type: "image/jpeg", data: c.toDataURL("image/jpeg", .82), w: c.width, h: c.height }; if (hide) a0.spoil = true;
           list.push(a0); renderMain();
         };
         img.onerror = function () { toast("לא הצלחתי לקרוא את התמונה"); };
         img.src = rd.result;
       };
       rd.readAsDataURL(file);
       return;
     }
     if (file.size > 1.5 * 1024 * 1024) { toast("הקובץ גדול מדי (עד 1.5MB)."); return; }
     var r2 = new FileReader();
     r2.onload = function () { list.push({ name: file.name, type: file.type || "application/octet-stream", size: file.size, data: r2.result }); renderMain(); };
     r2.readAsDataURL(file);
   }
   function attChips(key) {
     var list = ui.att[key] || [];
     if (!list.length) return null;
     return h("div", { class: "src-chips" }, list.map(function (a, i) {
-      return h("span", { class: "src-chip" }, a.voice ? h("span", { class: "chip-voice" }, icon("mic"), fmtDur(a.dur) + (a.uploading ? " (עולה…)" : "")) : (/^image/.test(a.type) ? "תמונה: " : /pdf/.test(a.type) ? "PDF: " : "קובץ: ") + a.name + (a.uploading ? " (עולה…)" : ""),
+      // a picture shows itself, small, with the word "תמונה": its file name ("unnamed.jpg") said nothing (Moshe 29.11.2026)
+      var pic = /^image\//.test(a.type) && !a.voice, src = pic && (a.thumb || a.data);
+      return h("span", { class: "src-chip" + (pic ? " pic-chip" : "") }, a.voice ? h("span", { class: "chip-voice" }, icon("mic"), fmtDur(a.dur) + (a.uploading ? " (עולה…)" : ""))
+        : pic ? h("span", { class: "chip-pic" }, src ? h("img", { src: src, alt: "" }) : null, "תמונה" + (a.uploading ? " (עולה…)" : ""))
+        : (/pdf/.test(a.type) ? "PDF: " : "קובץ: ") + a.name + (a.uploading ? " (עולה…)" : ""),
         // a picture can go behind a spoiler too, like hidden words (Yossi 13.11.2026): it shows only to whoever opens it
         /^image\//.test(a.type) && !a.voice ? h("button", { type: "button", class: "chip-spoil", "aria-label": "הסתרת התמונה כספוילר", "aria-pressed": a.spoil ? "true" : "false", title: a.spoil ? "התמונה מוסתרת כספוילר. לחיצה מבטלת" : "הסתרת התמונה כספוילר",
-          onclick: function () { if (a.spoil) delete a.spoil; else a.spoil = true; renderMain(); } }, icon(a.spoil ? "eyeOff" : "eye"), a.spoil ? "ספוילר" : "") : null,
+          onclick: function () { if (a.spoil) delete a.spoil; else a.spoil = true; renderMain(); } }, icon(a.spoil ? "eyeOff" : "eye"), a.spoil ? "מוסתרת" : "הסתרה") : null,
         // by the file itself: an upload that failed meanwhile may have moved the others in the list
-        h("button", { type: "button", "aria-label": "הסרה", onclick: function () { var j = list.indexOf(a); if (j !== -1) list.splice(j, 1); renderMain(); } }, "✕"));
+        h("button", { type: "button", class: "chip-x", "aria-label": pic ? "הסרת התמונה" : "הסרה", title: pic ? "הסרת התמונה" : "הסרה", onclick: function () { var j = list.indexOf(a); if (j !== -1) list.splice(j, 1); renderMain(); } }, "✕"));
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
         var im = h("button", { class: "att-img", type: "button", title: a.name, onclick: function () { openModal({ kind: "file", file: a }); } }, fileSrc(h("img", { alt: a.name, loading: a.spoil ? "eager" : "lazy", style: picBox(a) }), a));
         if (picSize) picSize.observe(im.firstChild);
         return a.spoil ? spoilerEl(h("div", { class: "spoil-txt att-spoil" }, im), true) : im;
       }
       if (a.voice && /^audio\//.test(a.type)) return voiceEl(a, p);
       if (a.video || /^video\//.test(a.type || "")) return videoEl(a);
       if (/^audio\//.test(a.type)) return h("div", { class: "att-file" }, icon("clip"), h("span", { text: a.name }), fileSrc(h("audio", { controls: true, preload: "none" }), a));
       if (a.type === DOCX) return h("div", { class: "att-docx" }, docxCard(a), docxView(a, p.id));
       // a PDF is shown inside the post, in a frame of its own that scrolls
       if (/pdf/.test(a.type)) return h("div", { class: "att-pdf", style: "flex-basis:100%;width:100%;display:flex;flex-direction:column;gap:6px" },
         docxCard(a, "PDF", "מסמך PDF"), pdfView(a, p.id));   // the same card as a Word file, with "הורדה" (18.11.2026: a PDF had no way to download it)
       return h("button", { class: "att-file", type: "button", onclick: function () { openModal({ kind: "file", file: a }); } }, icon("clip"), h("span", { text: a.name }),
         h("span", { class: "where", text: !a.size ? "" : a.size < 1024 * 1024 ? Math.max(1, Math.round(a.size / 1024)) + " KB" : (a.size / 1024 / 1024).toFixed(1) + " MB" }));
     }));
   }
   // a Word file: a quiet card as wide as a PDF, with its name, its size and "הורדה"; it is only downloaded (Content-Disposition: attachment), never opened here
   function fileSize(n) { return !n ? "" : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"; }
   function docxCard(a, mark, kindName) {
