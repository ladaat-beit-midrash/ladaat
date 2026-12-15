Below is the diff of the last 7 days for site/src/js/31-live-mail-block.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/31-live-mail-block.js b/site/src/js/31-live-mail-block.js
index 0712cd0..29f693c 100644
--- a/site/src/js/31-live-mail-block.js
+++ b/site/src/js/31-live-mail-block.js
@@ -24,40 +24,77 @@
       : h("button", { class: "unsent", type: "button", onclick: function () { window.LADAAT_DB.retrySaves(); } }, "לא נשלחה · לנסות שוב"));
   }
   function paintSendMarks() {
     if (!window.LADAAT_DB || !window.LADAAT_DB.sendState) return;
     document.querySelectorAll(".send-mark").forEach(function (el) { paintMark(el, window.LADAAT_DB.sendState(el.dataset.pid)); });
   }
+  // A live redraw keeps the reader's place by the message at the top of what they see, not by a count of pixels (Moshe 22.11.2026: "הצ'אט
+  // הכללי עדיין קופץ מדי פעם בגלילה"). What changed above it (a mark, a picture, the "new messages" line, a bubble drawn again) moved the
+  // page: the browser's own anchoring kept the place, and the old restore by pixels then undid it. A reader at the end stays at the end
+  // (list: a chat's list, for the "N הודעות חדשות" label: only one right at the end follows it, atVeryEnd, 18-chat)
+  function keepReading(sc, fn, list) {
+    if (!sc) { fn(); return; }
+    var top = sc.getBoundingClientRect().top, near = atVeryEnd(sc), before = othersIn(list);
+    var a = near ? null : [].find.call(sc.querySelectorAll("[id^='post-']"), function (p) { return p.getBoundingClientRect().bottom > top + 1; });
+    var id = a && a.id, off = a ? a.getBoundingClientRect().top - top : 0;
+    fn();
+    if (near) { if (sc.scrollHeight - sc.scrollTop - sc.clientHeight > 1) sc.scrollTo({ top: sc.scrollHeight, behavior: "instant" }); return; }
+    var b = id && document.getElementById(id);
+    if (b) { var d = b.getBoundingClientRect().top - top - off; if (Math.abs(d) >= 1) sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); }
+    if (list) newCame(list, sc, before);
+  }
   // replaces only the messages of the open chat or discussion; false when this screen is something else
   function softLive() {
     var dockDone = softDock(), s = space(ui.space);
     if (!s) return dockDone;
     try {
-      var sc = document.getElementById("scroller"), y = sc ? sc.scrollTop : 0;
+      var sc = document.getElementById("scroller");
       var list = document.getElementById("bubbles"), t = s.kind === "forum" && ui.thread && thread(ui.thread);
       if (list && s.kind === "chat") {
-        var near = sc ? sc.scrollHeight - sc.scrollTop - sc.clientHeight < 140 : false, own = list.scrollHeight - list.scrollTop - list.clientHeight < 140;
-        var fresh = renderChat(s).querySelector("#bubbles"); list.replaceWith(fresh);
-        if (own) fresh.scrollTop = fresh.scrollHeight;
-        // the page keeps its place at once (no smooth glide), so a live redraw never shows as a movement
-        if (sc) sc.scrollTo({ top: near ? sc.scrollHeight : y, behavior: "instant" });
+        // the list on the screen stays, and only new or changed bubbles go into it (mergeList, 18-chat); the place is kept at once, by the
+        // message being read (keepReading), so a live redraw never shows as a movement
+        keepReading(sc, function () { mergeList(list, renderChat(s).querySelector("#bubbles")); }, list);
         return true;
       }
       var posts = document.querySelector(".main .posts");
-      if (posts && t) { posts.replaceWith(renderThread(s, t).querySelector(".posts")); if (sc) sc.scrollTo({ top: y, behavior: "instant" }); return true; }
+      if (posts && t) { keepReading(sc, function () { posts.replaceWith(renderThread(s, t).querySelector(".posts")); }); return true; }
     } catch (e) {}
     return false;
   }
   document.addEventListener("focusout", function () { if (refreshWaiting) setTimeout(refreshLive, 200); });
 
   // real landscape photos or a video for the entry page
   var BG_PHOTOS = FEATURES.photos ? ["media/landscape-1.webp?v=2", "media/landscape-2.webp?v=2", "media/landscape-3.webp?v=2", "media/landscape-4.jpg?v=2", "media/landscape-5.webp?v=2"] : ["media/landscape-1.webp?v=2"];
   // inside the site: the home banner takes one of the book photos, a different one on each visit
   // one fixed photo, no rotation (Moshe, 10.11.2026): the manuscript with the names removed
-  var BOOK_PHOTOS = ["media/gevilim.jpg"];
+  var BOOK_PHOTOS = [pageUrl("media/gevilim.jpg")];   // a full address: it goes into --hero-img (mediaUrl, 04)
   var bookPhoto = BOOK_PHOTOS[Math.floor(Math.random() * BOOK_PHOTOS.length)];
+  // the home banner's photo is checked once (16.11.2026: Moshe saw the banner white, without the photo, more than once; cause not found):
+  // when it fails, or arrives as something that is not the photo (tiny, or all white), it is fetched once more past every cache, and what
+  // happened goes to the error log, so the next time says why
+  (function heroCheck(tries) {
+    if (!FEATURES.photos || typeof Image === "undefined") return;
+    var im = new Image(), src = bookPhoto;
+    function bad(why) {
+      try { if (LIVE && window.LADAAT_DB && window.LADAAT_DB.logError) window.LADAAT_DB.logError("[hero] " + why + " · " + src + " · try " + tries, "home"); } catch (x) {}
+      if (tries) return;
+      bookPhoto = BOOK_PHOTOS[0] + "?r=" + Date.now();
+      var el = document.querySelector(".home-hero"); if (el) el.style.setProperty("--hero-img", "url('" + bookPhoto + "')");
+      heroCheck(1);
+    }
+    im.onerror = function () { bad("error"); };
+    im.onload = function () {
+      if (im.naturalWidth < 200) return bad("small " + im.naturalWidth + "x" + im.naturalHeight);
+      try {
+        var c = document.createElement("canvas"); c.width = c.height = 8; var x = c.getContext("2d"); x.drawImage(im, 0, 0, 8, 8);
+        var d = x.getImageData(0, 0, 8, 8).data, sum = 0; for (var i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
+        if (sum / 192 > 246) bad("white");
+      } catch (e) {}
+    };
+    im.src = src;
+  })(0);
   var BG_VIDEO = "";    // a looping landscape video can replace the photos, e.g. "media/landscape.mp4"
   function gateBackground() {
     if (BG_VIDEO) {
       var v = h("video", { id: "gate-bg", class: "photo-bg", src: BG_VIDEO, autoplay: true, muted: true, loop: true, playsinline: true, "aria-hidden": "true" });
       v.muted = true;
       return v;
@@ -154,16 +191,18 @@
       if (LIVE) {
         // the real site: the recommenders are found by name on the server, and the application is sent there
         var lnames = invite ? [] : [rec1.value, rec2.value].map(function (x) { return x.trim().replace(/\s+/g, " "); }).filter(Boolean);
         if (!invite && !lnames.length) { err.textContent = "צריך לפחות ממליץ אחד מחברי בית המדרש."; rec1.focus(); return; }
         err.textContent = "שולח…";
         // the server answers a visitor's lookups up to a limit an hour (update-89); past it, it says so, and it is not "not found"
-        Promise.all(lnames.map(function (n) { return window.LADAAT_DB.client.rpc("member_by_name", { member_name: n }).then(function (r) { return { n: n, id: r.data, busy: r.error && r.error.code === "P0001" ? r.error.message : "" }; }); }))
+        Promise.all(lnames.map(function (n) { return window.LADAAT_DB.client.rpc("member_by_name", { member_name: n }).then(function (r) { return { n: n, id: r.data, busy: r.error && r.error.code === "P0001" ? r.error.message : "", net: !!r.error && r.error.code !== "P0001" }; }); }))
           .then(function (found) {
             var busy = found.find(function (x) { return x.busy; });
             if (busy) { err.textContent = busy.busy; return; }
+            // the lookup itself failed (no network, the server did not answer): that is not "not found"
+            if (found.some(function (x) { return x.net; })) { err.textContent = "אין חיבור. בדוק את האינטרנט ונסה שוב."; return; }
             var missing = found.find(function (x) { return !x.id; });
             if (missing) { err.textContent = "לא מצאנו חבר בשם ״" + missing.n + "״. כתוב את השם המלא כפי שהוא רשום בבית המדרש."; return; }
             var ids = found.map(function (x) { return x.id; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
             return window.LADAAT_DB.apply({ name: name, email: em, title: titleIn.value.trim(), bio: bioIn.value.trim(), background: bgIn.value.trim(), photo: photo || null,
               prefs: { tagMail: tagIn.checked, weekly: weekIn.checked }, marital: marital, inviteId: invite ? invite.id : null, recommenders: ids.map(function (id) { return { id: id }; }) })
               .then(function (r) {
@@ -575,13 +614,13 @@
     } else if (m.tab === "box" && !LIVE) {
       var box = state.outbox.filter(function (x) { return x.to === state.me; }).sort(function (a, b) { return b.ts - a.ts; });
       content = box.length ? h("ul", { class: "outbox" }, box.map(function (x) {
         if (x.kind === "recommend") return h("li", { class: "mail-rec" }, h("b", { text: x.subject }), h("small", { text: "אל " + (u.email || "") + " · " + ago(x.ts) }),
           h("div", { class: "body", text: x.body }),
           h("div", { class: "row" },
-            h("button", { class: "btn sm", type: "button", onclick: function () { openModal({ kind: "recommend", appId: x.appId, step: 2 }); } }, "לטופס ההמלצה באתר"),
+            h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "recommend", appId: x.appId, step: 2 }); } }, "לטופס ההמלצה באתר"),
             h("span", { class: "where", dir: "ltr", style: "font-size:.75rem;color:var(--muted);overflow-wrap:anywhere", text: x.link })));
         return h("li", null, h("b", { text: x.subject }), h("small", { text: "אל " + (u.email || "") + " · " + ago(x.ts) }), bodyEl(snippet(x.body, 220)));
       })) : h("div", { class: "empty", text: "עוד לא נשלחו אליך מיילים." });
     } else {
       var d = digest(state.me);
       var weekNotes = myNotes(Date.now() - 7 * DAY);
