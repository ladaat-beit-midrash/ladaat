Below is the diff of the last 7 days for site/src/js/08-shared-drafts-main.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/08-shared-drafts-main.js b/site/src/js/08-shared-drafts-main.js
index 256f844..8a4b422 100644
--- a/site/src/js/08-shared-drafts-main.js
+++ b/site/src/js/08-shared-drafts-main.js
@@ -3,14 +3,14 @@
   var SD = { list: null, notes: {}, busy: false };
   function sdAll() {
     if (!LIVE) return state.sharedDrafts || (state.sharedDrafts = []);
     if (!SD.list && !SD.busy) {
       SD.busy = true;
       window.LADAAT_DB.client.from("shared_drafts").select("*").order("updated_at", { ascending: false }).then(function (r) {
-        SD.busy = false; SD.list = (r && !r.error && r.data) || []; if (ui.space === "__sdrafts" || ui.space === "__drafts") renderMain();
-      }, function () { SD.busy = false; SD.list = []; });
+        SD.busy = false; SD.list = (r && !r.error && r.data) || []; if (ui.space === "__sdrafts" || ui.space === "__drafts") renderMain(); if (ui.modal && ui.modal.kind === "sdShare") renderModal();
+      }, function () { SD.busy = false; SD.list = []; if (ui.modal && ui.modal.kind === "sdShare") renderModal(); });
     }
     return SD.list || [];
   }
   function sdNotes(d) {
     if (!LIVE) return d.notes || (d.notes = []);
     if (!SD.notes[d.id]) {
@@ -21,31 +21,33 @@
     }
     return SD.notes[d.id];
   }
   function sdShareModal(m) {
     var err = h("div", { class: "err", "aria-live": "polite" });
     var cur = m.sd ? sdAll().find(function (x) { return x.id === m.sd; }) : null;
+    var loading = !!(m.sd && LIVE && !cur && !SD.list);   // the list is still on its way: an update must not turn into a second copy
+    if (loading) return h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "שיתוף הטיוטה" }, h("p", { class: "legend", text: "טוען…" }));
     m.pick = m.pick || (cur ? cur.share_with.slice() : []);
     var q = h("input", { type: "search", placeholder: "חיפוש חבר", "aria-label": "חיפוש חבר", value: m.q || "", oninput: function () { m.q = this.value; renderModal(); var i = document.querySelector(".modal input[type=search]"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } });
     var people = state.users.filter(function (u) { return u.id !== state.me && !u.removed && (!m.q || u.name.indexOf(m.q) !== -1); }).slice(0, 60);
     function submit(e) {
       e.preventDefault();
       if (!m.pick.length) { err.textContent = "צריך לבחור חבר אחד או שניים."; return; }
       if (!m.title && !m.body) { err.textContent = "הטיוטה ריקה. כדאי לכתוב משהו לפני השיתוף."; return; }
       var row = { title: (m.title || "").slice(0, 200), body: (m.body || "").slice(0, 20000), share_with: m.pick.slice(0, 2) };
-      function done(id) { if (m.onDone) m.onDone(id); closeModal(); renderMain(); toast(cur ? "הטיוטה המשותפת עודכנה" : "הטיוטה שותפה. " + m.pick.map(first).join(" ו") + " יקבלו התראה"); }
+      function done(id) { if (m.onDone) m.onDone(id); closeModal(); renderMain(); toast(cur ? "הטיוטה המשותפת עודכנה" : "הטיוטה שותפה. " + m.pick.map(first).join(" ו") + (m.pick.length === 1 ? " יקבל" : " יקבלו") + " התראה"); }
       if (!LIVE) {
         if (cur) { Object.assign(cur, row, { updated_at: new Date().toISOString() }); save(); done(cur.id); return; }
         var d = Object.assign({ id: uid("sd"), owner: state.me, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), notes: [] }, row);
         sdAll().unshift(d); save(); done(d.id); return;
       }
       err.textContent = "שומר…";
       var db = window.LADAAT_DB.client, req = cur ? db.from("shared_drafts").update(row).eq("id", cur.id).select().single() : db.from("shared_drafts").insert(row).select().single();
       req.then(function (r) {
         if (r.error || !r.data) throw r.error || new Error("no row");
-        if (cur) Object.assign(cur, r.data); else (SD.list = SD.list || []).unshift(r.data);
+        if (cur) Object.assign(cur, r.data); else if (SD.list) SD.list.unshift(r.data);   // a list not loaded yet stays unloaded, so it later loads whole
         done(r.data.id);
       }).catch(function () { err.textContent = "לא נשמר. נסה שוב."; });
     }
     return h("form", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "שיתוף הטיוטה", onsubmit: submit },
       h("h3", { text: cur ? "עדכון הטיוטה המשותפת" : "שיתוף הטיוטה" }),
       h("p", { class: "legend", text: "חבר אחד או שניים יראו את הטיוטה ויוכלו לכתוב עליה הערות, לפני שתפרסם. איש מלבדם לא יראה אותה." }),
@@ -85,13 +87,19 @@
       window.LADAAT_DB.client.from("shared_draft_notes").insert({ draft_id: open.id, text: text }).select().single().then(function (r) {
         if (r.error || !r.data) throw r.error || new Error("no row");
         notes.push(r.data); renderMain();
       }).catch(function () { toast("ההערה לא נשמרה. נסה שוב."); });
     }
     function edit() {
-      var key = "general", m = {}; try { m = JSON.parse(ui.drafts["nt-meta-" + key] || "{}") || {}; } catch (e0) { m = {}; }
+      var key = "general", m = {}, oldT = String(ui.drafts["nt-title-" + key] || "").trim(), oldB = String(ui.drafts["nt-body-" + key] || "").trim();
+      // a different text already waiting in the general forum is not replaced silently: the first click warns, a second one replaces it
+      if ((oldT || oldB) && (oldT !== String(open.title || "").trim() || oldB !== String(open.body || "").trim()) && ui.sdEditArm !== open.id) {
+        ui.sdEditArm = open.id; setTimeout(function () { if (ui.sdEditArm === open.id) ui.sdEditArm = null; }, 6000);
+        toast("יש לך טיוטה אחרת בכתיבה בפורום הכללי. לחיצה נוספת תחליף אותה בטיוטה הזו."); return;
+      }
+      ui.sdEditArm = null; try { m = JSON.parse(ui.drafts["nt-meta-" + key] || "{}") || {}; } catch (e0) { m = {}; }
       ui.drafts["nt-title-" + key] = open.title; ui.drafts["nt-body-" + key] = open.body; m.sd = open.id; ui.drafts["nt-meta-" + key] = JSON.stringify(m); saveSoon();
       openPublish("general", "thread");
     }
     function remove() {
       if (ui.sdDel !== open.id) { ui.sdDel = open.id; renderMain(); return; }
       function local() { if (LIVE) SD.list = SD.list.filter(function (x) { return x !== open; }); else state.sharedDrafts = list.filter(function (x) { return x !== open; }); ui.sdOpen = null; save(); renderMain(); toast("הטיוטה המשותפת נמחקה"); }
@@ -99,13 +107,13 @@
       window.LADAAT_DB.client.from("shared_drafts").delete().eq("id", open.id).then(function (r) { if (r.error) throw r.error; local(); }).catch(function () { toast("המחיקה לא הצליחה."); });
     }
     return h("div", { class: "main" }, head,
       h("p", { class: "legend", text: (mine ? "שיתפת עם " + open.share_with.map(function (x) { return user(x).name; }).join(" ו") : "טיוטה של " + user(open.owner).name + ", ששותפה איתך") + ". עודכנה " + ago(new Date(open.updated_at).getTime()) + "." }),
       h("pre", { class: "sd-body", text: open.body || "(ריקה)" }),
       mine ? h("div", { class: "row", style: "gap:8px" },
-        h("button", { class: "btn sm", type: "button", onclick: edit }, "המשך כתיבה ופרסום"),
+        h("button", { class: "btn btn-main sm", type: "button", onclick: edit }, "המשך כתיבה ופרסום"),
         h("button", { class: "btn quiet sm danger" + (ui.sdDel === open.id ? " armed" : ""), type: "button", onclick: remove }, ui.sdDel === open.id ? "ללחוץ שוב למחיקה" : "מחיקה")) : null,
       h("div", { class: "panel" }, h("h4", null, "הערות" + (notes.length ? " · " + notes.length : "")),
         h("div", { class: "main", style: "gap:12px;padding:0 16px 16px" },
           notes.length ? h("ul", { class: "sd-notes" }, notes.map(function (n) {
             return h("li", null, avatar(n.author, "sm"), h("div", { class: "t" }, h("b", { text: user(n.author).name + " · " + ago(new Date(n.created_at).getTime()) }), h("span", { text: n.text })));
           })) : h("p", { class: "where", text: "עוד אין הערות." }),
@@ -169,23 +177,23 @@
     function row(x) {
       return h("li", null,
         h("div", { style: "flex:1;min-width:0" },
           h("b", { class: "ml-admin-text", text: x.text }),
           h("div", { class: "where", text: x.source + " · הוסיף " + user(x.created_by).name + (x.created_at ? " · " + ago(new Date(x.created_at).getTime()) : "") })),
         x.status === "rejected"
-          ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { adminLog("החזיר לסבב משפט: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "approved" }, "המשפט חזר לסבב"); } }, "החזרה לסבב")
-          : h("button", { class: "btn quiet sm", type: "button", onclick: function () { adminLog("הסתיר משפט מהסבב: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "rejected" }, "המשפט הוסתר"); } }, "הסתרה"),
-        h("button", { class: "btn quiet sm danger" + (ui.lineDel === x.id ? " armed" : ""), type: "button", onclick: function () {
+          ? h("button", { class: "act", type: "button", onclick: function () { adminLog("החזיר לסבב משפט: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "approved" }, "המשפט חזר לסבב"); } }, icon("reply"), "החזרה לסבב")
+          : h("button", { class: "act", type: "button", onclick: function () { adminLog("הסתיר משפט מהסבב: ״" + snippet(x.text, 60) + "״"); linesSet(x, { status: "rejected" }, "המשפט הוסתר"); } }, icon("eye"), "הסתרה"),
+        h("button", { class: "act danger" + (ui.lineDel === x.id ? " armed" : ""), type: "button", onclick: function () {
           if (ui.lineDel !== x.id) { ui.lineDel = x.id; renderMain(); return; }
           ui.lineDel = null; adminLog("מחק משפט: ״" + snippet(x.text, 60) + "״"); linesRemove(x);
         } }, ui.lineDel === x.id ? "ללחוץ שוב למחיקה" : "מחיקה"));
     }
     function part(title, list, empty) { return h("div", { class: "panel" }, h("h4", null, title + (list.length ? " · " + list.length : "")), list.length ? h("ul", { class: "inv-list" }, list.map(row)) : h("div", { class: "empty", text: empty })); }
     return h("div", { class: "main" },
       h("div", { class: "head" },
-        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "→ לניהול"),
+        h("button", { class: "back", type: "button", onclick: function () { go("__admin"); } }, "לניהול"),
         h("h2", { text: "משפטים לראש דף הבית" }), h("span", { class: "chip lock", text: "גלוי רק להנהלת בית המדרש" })),
       h("p", { class: "legend", text: "בראש ״השראות״ מתחלף בכל ביקור משפט מתוך מאגר קבוע של " + LINES_GENERAL.length + " משפטים, המשפט של החודש, והמשפטים שהוסיפו החברים. משפט של חבר נכנס לסבב מיד; כאן אפשר להסתיר אותו או למחוק אותו." }),
       LIVE && LINES.list === null ? h("div", { class: "panel" }, skel(3)) : null,
       part("משפטים שהוסיפו החברים", ok, "עוד לא נוספו משפטים."),
       hid.length ? part("מוסתרים", hid, "") : null);
   }
@@ -242,27 +250,47 @@
   var olderSeen = window.IntersectionObserver ? new IntersectionObserver(function (es) {
     es.forEach(function (e) {
       if (!e.isIntersecting) return;
       olderSeen.unobserve(e.target);
       var b = e.target.querySelector("button"); if (!b || b.disabled) return;
       var below = e.target.parentNode && e.target.parentNode.querySelector("[data-post]");
-      var anchor = below ? { id: below.id, top: below.getBoundingClientRect().top } : null;
+      // by its bottom: the first message may change at its top when the older ones come above it (in a chat it joins the sender's run of
+      // messages before it and loses its top space, 22 px), and holding its top moved everything under it (Moshe 22.11.2026)
+      var anchor = below ? { id: below.id, bottom: below.getBoundingClientRect().bottom } : null;
       b.click();
-      if (anchor) keepPlace(anchor);
+      if (anchor) keepAnchor(anchor);
     });
   }, { rootMargin: "200px 0px" }) : null;
   function scrollerOf(el) {
     for (var p = el.parentElement; p; p = p.parentElement) { var o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p; }
     return document.scrollingElement;
   }
   // for three seconds, the anchor message is put back where it was each time the list is drawn again above it
-  function keepPlace(anchor) {
-    var until = Date.now() + 3000;
+  // its own name: 18-chat.js has a keepPlace(sc, fn) of its own, and the later one replaced this one in the joined page, so an older-messages
+  // load got the chat's version with this anchor as its "scroller" (sc.getBoundingClientRect is not a function, Moshe's report 18.11.2026)
+  // It never fights the member's own scrolling (Moshe 22.11.2026: "עיקר הבעיה הייתה בקפיצות שקורים בגלילה מהירה"): it used to put the
+  // message back every frame for three seconds, also while the member went on scrolling (and by setting scrollTop, which the scroller's
+  // smooth CSS turned into a glide), so a fast scroll stuck and sprang back. Now, while the message is the same element, the browser's
+  // own anchoring keeps it in place through what changes above it, and the scrolling is the member's: nothing is done. Only when the
+  // message is drawn anew (the list built again above it, which the anchoring cannot follow) is it put back where it stood a frame before
+  function keepAnchor(anchor, ms) {
+    // anchor.bottom: held by its bottom edge (what changes in it when the list is drawn again is at its top), else by its top
+    var edge = function (el) { var r = el.getBoundingClientRect(); return anchor.bottom != null ? r.bottom : r.top; };
+    var until = Date.now() + (ms || 3000), node = null, prevTop = anchor.bottom != null ? anchor.bottom : anchor.top;
     (function frame() {
       var el = document.getElementById(anchor.id);
-      if (el) { var d = el.getBoundingClientRect().top - anchor.top; if (Math.abs(d) > 1) scrollerOf(el).scrollTop += d; }
+      if (el) {
+        var top = edge(el);
+        if (el !== node) {
+          var d = top - prevTop, sc = scrollerOf(el);
+          // instant: the scroller glides by its CSS (scroll-behavior), and a glide is a move of its own
+          if (Math.abs(d) > 1) { sc.scrollTo({ top: sc.scrollTop + d, behavior: "instant" }); top = edge(el); }
+          node = el;
+        }
+        prevTop = top;
+      }
       if (Date.now() < until) requestAnimationFrame(frame);
     })();
   }
   function olderLine(label, load) {
     var b = h("button", { class: "btn quiet sm", type: "button", onclick: function () { b.disabled = true; b.replaceWith(skel(2)); load(); } }, label);
     var line = h("div", { class: "older-line" }, b);
@@ -273,26 +301,60 @@
   function olderThreadsLine(s) { return olderLine("דיונים ישנים יותר", function () { window.LADAAT_DB.loadOlderThreads(s.id); }); }
   // a message slides in only the first time it is shown, not again on every redraw of the page
   var shownPosts = {};
   // a message eases in only when it arrives while its list is already on the screen. The first drawing of a chat or a discussion (opening it,
   // switching the side panel to it) shows its messages still: otherwise every one of them would rise at once and the whole list would jump
   var listDrawn = {}, freshQuiet = false;
-  function freshPost(id) { if (shownPosts[id]) return ""; shownPosts[id] = 1; return freshQuiet ? "" : " fresh"; }
+  // ...and only when it really arrives: newer than every message shown before. An older one that comes into view (the earlier messages
+  // of a discussion opening above, the side panel laying earlier ones, older ones read from the server) appears in its place, still:
+  // rising 8 px as it eased in, the messages on the screen moved under the member's eyes while scrolling (Moshe 22.11.2026)
+  var newestShown = 0;
+  function freshPost(id, ts) {
+    if (shownPosts[id]) return ""; shownPosts[id] = 1;
+    var arrived = ts == null || ts > newestShown; if (ts > newestShown) newestShown = ts;
+    return freshQuiet || !arrived ? "" : " fresh";
+  }
   function quietFirst(key, draw) {
     var was = freshQuiet; freshQuiet = !listDrawn[key]; listDrawn[key] = 1;
     try { return draw(); } finally { freshQuiet = was; }
   }
-  function renderMain() { renderMainCore(); airView(); renderDock(); natureScene(); glideNow(); applyPops(); balanceHome(); }
+  function renderMain() { var keep = listPlace(); renderMainCore(); airView(); renderDock(); natureScene(); glideNow(); applyPops(); balanceHome(); if (keep) keep(); }
+  // A list page drawn again as it is (a reply arriving puts its discussion first in the forum's list, a row read, a count) keeps the member on
+  // the rows they were reading: the whole page is built anew, so the browser's own anchoring cannot follow it, and the rows moved under
+  // the member's eyes by as many rows as moved above them (Moshe 22.11.2026; measured: 521 px in the forum's list while replies came). The
+  // page is put back by the middle shift of the rows that were on the screen, so one row moving (the one that went first) does not carry it.
+  // Not at the very top (what is new appears there, in view), not a discussion or a chat (they keep their place by the message: keepReading,
+  // keepPlace), and only the same page with the same filters: a page change lands as it always did (place, preLand)
+  var drawnPage = null;
+  function pageSig() { return [ui.space, ui.thread, ui.forumTab, ui.tag, ui.flavorFilter, ui.forumRecent].join("|"); }
+  function rowKey(e) { return e.getAttribute("data-t") || e.getAttribute("data-post") || e.className + "|" + e.textContent.slice(0, 60); }
+  function listPlace() {
+    var sig = pageSig(), same = drawnPage === sig; drawnPage = sig;
+    if (!same || ui.thread || go.drawing) return null;
+    var s = ui.space && ui.space.charAt(0) !== "_" ? space(ui.space) : null; if (s && s.kind === "chat") return null;
+    var sc = document.getElementById("scroller"); if (!sc || sc.scrollTop < 2) return null;
+    var top = sc.getBoundingClientRect().top, bottom = top + sc.clientHeight, before = {}, rows = "#main [data-t], #main [data-post], #main .feed-row";
+    [].forEach.call(sc.querySelectorAll(rows), function (e) { var r = e.getBoundingClientRect(); if (r.height && r.bottom > top && r.top < bottom) before[rowKey(e)] = r.top; });
+    return function () {
+      if (pageSig() !== sig || !sc.isConnected) return;
+      var d = [];
+      [].forEach.call(sc.querySelectorAll(rows), function (e) { var k = rowKey(e); if (k in before) d.push(e.getBoundingClientRect().top - before[k]); });
+      if (!d.length) return;
+      d.sort(function (a, b) { return a - b; });
+      var m = d[d.length >> 1];
+      if (Math.abs(m) >= 1) sc.scrollTo({ top: sc.scrollTop + m, behavior: "instant" });   // instant: the scroller glides by its CSS
+    };
+  }
   // "יותר אוויר" (Moshe 12.11.2026): the home page, a forum and a discussion are marked on #main, and the airy layer applies to them only
   function airView() {
     var m = document.getElementById("main"); if (!m) return;
     var sp = ui.space && ui.space.charAt(0) !== "_" ? space(ui.space) : null;
     // Moshe 12.11.2026: the same air on every page of reading and of the member, not only home, forum and discussion.
     // Not the chats (their own look) and not the management's pages (work tools); the writing page keeps its form as it is
     var PAGES = { __events: 1, __glance: 1, __members: 1, __profile: 1, __insp: 1, __topics: 1, __search: 1, __saved: 1, __drafts: 1, __sdrafts: 1,
-      __unread: 1, __notes: 1, __chavruta: 1, __settings: 1, __guide: 1, __articles: 1 };
+      __unread: 1, __notes: 1, __path: 1, __chavruta: 1, __settings: 1, __guide: 1, __articles: 1, __booklets: 1 };
     var v = ui.space === "__home" ? "home" : sp && sp.kind === "forum" ? (ui.thread ? "thread" : "forum") : PAGES[ui.space] ? "page" : "";
     if (v) { if (m.getAttribute("data-air") !== v) m.setAttribute("data-air", v); } else if (m.hasAttribute("data-air")) m.removeAttribute("data-air");
   }
   // the home page's two columns end together: the recent discussions (drawn up to 16) keep only as many rows as reach the other column's end,
   // never fewer than 6. Measured after drawing, rows only shown or hidden, nothing moves by itself
   window.addEventListener("resize", function () { clearTimeout(balanceHome.rt); balanceHome.rt = setTimeout(balanceHome, 150); });
