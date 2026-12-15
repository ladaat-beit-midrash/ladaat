Below is the diff of the last 7 days for site/src/js/33-guard.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/33-guard.js b/site/src/js/33-guard.js
index fc6eeaf..be7ed94 100644
--- a/site/src/js/33-guard.js
+++ b/site/src/js/33-guard.js
@@ -15,16 +15,18 @@
     GUARD.me = false;
     // a committee member's side bar is drawn at once: guardCount draws only when the count changes, and with nothing waiting it stays 0 (QA 12.11.2026)
     guardRpc("is_guard").then(function (ok) { GUARD.me = ok === true; if (GUARD.me) { if (!isAdmin()) renderSide(); guardCount(); } }, function () {});
   }
   function guardCount() { guardRpc("guard_open_count").then(function (n) { var was = GUARD.count; GUARD.count = n || 0; if (was !== GUARD.count) render(); }, function () {}); }
   function guardLoad() {
-    GUARD.list = null;
+    // one request at a time; an answer for a tab no longer shown is dropped
+    var my = GUARD.req = (GUARD.req || 0) + 1;
+    GUARD.list = null; GUARD.loading = true;
     guardRpc("guard_queue", { p_status: GUARD.tab === "done" ? "done" : "open", p_lim: 150 })
-      .then(function (rows) { GUARD.list = rows || []; if (ui.space === "__guard") renderMain(); },
-        function (e) { GUARD.list = []; if (ui.space === "__guard") renderMain(); toast(calmErr(e, "guard queue", "לא הצלחנו לקרוא את התור. נסה שוב בעוד רגע.")); });
+      .then(function (rows) { if (my !== GUARD.req) return; GUARD.loading = false; GUARD.list = rows || []; if (ui.space === "__guard") renderMain(); },
+        function (e) { if (my !== GUARD.req) return; GUARD.loading = false; GUARD.list = []; if (ui.space === "__guard") renderMain(); toast(calmErr(e, "guard queue", "לא הצלחנו לקרוא את התור. נסה שוב בעוד רגע.")); });
     if (isAdmin()) guardRpc("guard_committee_list").then(function (rows) { GUARD.committee = rows || []; if (ui.space === "__guard") renderMain(); }, function () { GUARD.committee = []; });
   }
   // open the committee's screen, on a tab ("open" or "committee"), from the admin page, the side bar or a notice
   function guardOpen(tab) { GUARD.list = null; GUARD.tab = tab || "open"; go("__guard"); }
   function guardGo(x) {
     var s = space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; });
@@ -62,22 +64,22 @@
     var acts = null;
     if (open && (x.kind === "flag" || x.kind === "self") && x.level >= 2) {
       var ta = h("textarea", { class: "g-note", rows: 2, "aria-label": "ההערה לכותב", placeholder: "ההערה לכותב: קצרה, בלשון של חבר",
         oninput: function (e) { GUARD.notes[x.id] = e.target.value; } });
       ta.value = GUARD.notes[x.id] != null ? GUARD.notes[x.id] : x.note || "";
       acts = [ta, h("div", { class: "row g-acts" },
-        h("button", { class: "btn sm", type: "button", onclick: function () { guardDecide(x, "note_admin"); } }, "הערה בשם ההנהלה"),
-        h("button", { class: "btn quiet sm ai-ask", type: "button", onclick: function () { guardDecide(x, "note_ai"); } }, "✦ הערה בשם " + gName("tool")),
+        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "note_admin"); } }, icon("chat"), "הערה בשם ההנהלה"),
+        h("button", { class: "act ai-ask", type: "button", onclick: function () { guardDecide(x, "note_ai"); } }, "✦ הערה בשם " + gName("tool")),
         x.hidden ? null : GUARD.confirm === x.id
-          ? h("button", { class: "btn quiet sm danger", type: "button", onclick: function () { guardDecide(x, "delete"); } }, "ללחוץ שוב להסתרה")
-          : h("button", { class: "btn quiet sm", type: "button", onclick: function () { GUARD.confirm = x.id; renderMain(); } }, "מחיקה"),
+          ? h("button", { class: "act danger", type: "button", onclick: function () { guardDecide(x, "delete"); } }, icon("trash"), "ללחוץ שוב להסתרה")
+          : h("button", { class: "act", type: "button", onclick: function () { GUARD.confirm = x.id; renderMain(); } }, icon("trash"), "מחיקה"),
         h("span", { class: "spacer" }),
         h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "התעלמות"))];
     } else if (open && x.kind === "gem") {
       acts = h("div", { class: "row g-acts" },
-        h("button", { class: "btn sm", type: "button", onclick: function () { guardDecide(x, "approve"); } }, gName("quoteBtn")),
+        h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "approve"); } }, icon("star"), gName("quoteBtn")),
         h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "reject"); } }, "לא הפעם"));
     } else if (open) {
       acts = h("div", { class: "row g-acts" },
         h("button", { class: "btn quiet sm", type: "button", onclick: function () { guardDecide(x, "seen"); } }, "ראיתי"),
         x.kind === "flag" ? h("button", { class: "act", type: "button", onclick: function () { guardDecide(x, "ignore"); } }, "סימון שגוי") : null);
     } else {
@@ -99,18 +101,18 @@
     return h("div", { class: "panel" },
       h("p", { class: "legend", text: "חברי הוועדה רואים את התור הזה, מחליטים בו כמו ההנהלה, ויכולים להעביר הודעה לוועדה בעצמם מתפריט ״⋯״ שלה בפורום. תוכן ״לנשואים בלבד״ רואה רק חבר ועדה נשוי. המינוי אינו גלוי לחברים." }),
       list === null ? skel(2) : h("ul", { class: "inv-list" }, list.length ? list.map(function (c) {
         return h("li", null, h("b", { style: "flex:1", text: c.name }), h("button", { class: "act", type: "button", onclick: function () { set(c.member_id, false, c.name); } }, "הסרה מהוועדה"));
       }) : h("li", { class: "where", text: "עוד אין חברים בוועדה." })),
       h("div", { class: "row", style: "gap:10px;margin-top:10px" }, pick,
-        h("button", { class: "btn sm", type: "button", onclick: function () { var id = pick.value; if (id) set(id, true, user(id).name); } }, "הוספה")));
+        h("button", { class: "btn quiet sm", type: "button", onclick: function () { var id = pick.value; if (id) set(id, true, user(id).name); } }, "הוספה")));
   }
   function renderGuard() {
     if (!LIVE) return h("div", { class: "main adm" }, h("div", { class: "panel empty", text: gName("committee") + " פועלת באתר האמיתי." }));
     if (GUARD.tab === "committee" && !isAdmin()) GUARD.tab = "open";
-    if (GUARD.tab === "committee" ? GUARD.committee === null : GUARD.list === null) guardLoad();
+    if (GUARD.tab === "committee" ? GUARD.committee === null : GUARD.list === null && !GUARD.loading) guardLoad();
     var list = GUARD.list || [];
     var main = list.filter(function (x) { return x.status !== "open" || x.level >= 2 || x.kind !== "flag"; });
     var watch = list.filter(function (x) { return x.status === "open" && x.kind === "flag" && x.level < 2; });
     var tabs = [["open", "ממתין להחלטה"], ["done", "מה הוחלט"]].concat(isAdmin() ? [["committee", "חברי הוועדה"]] : []);
     return h("div", { class: "main adm guard-page" },
       h("div", { class: "head" },
@@ -143,20 +145,20 @@
     }, function () {}).then(function () { QUOTES.busy = false; QUOTES.at = Date.now(); });
   }
   function quoteThread(id) { if (!QUOTES) return false; quotesEnsure(); return !!QUOTES.threads[id]; }
   // ״ציטוט נבחר״ that rises now and then (Yossi Cohen's request; Moshe 15.11.2026: "make it elegant"): on the home page, after 20 seconds
   // without writing, at most once in 20 hours, one quote the member has not seen yet. Never on Shabbat and holidays, never in quiet display,
   // never the member's own; it stays 10 seconds (held while the pointer rests on it) and goes. "לא להציג" ends it for that member (prefs)
-  // the database names a fixed space (the general forum) by its id; the site knows it by a short name, so it is found by name too, as guardGo does
-  function quoteSpace(x) { return space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; }) || null; }
+  // the database names a fixed space (the general forum) by its id; the site knows it by a short name, so it is found by name too, as guardGo does
+  function quoteSpace(x) { return space(x.space_id) || state.spaces.find(function (sp) { return sp.name === x.space_name; }) || null; }
   var QPOP = window.LADAAT_QPOP = { since: 0, shown: false, why: "" };   // why: the last reason it waited (for a check from the console)
   function quotePopTick() {
     if (QPOP.shown || !LIVE || !state.me || ui.space !== "__home" || document.hidden) { QPOP.why = QPOP.shown ? "shown" : "place:" + ui.space; if (ui.space !== "__home") QPOP.since = 0; return; }
     var ae = document.activeElement;
     if (!QPOP.since || (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable))) { QPOP.since = Date.now(); return; }
-    QPOP.why = Date.now() - QPOP.since < 20000 ? "wait" : ui.modal ? "modal:" + ui.modal.kind : ui.tour != null ? "tour" : quietNow() ? "quiet" : document.documentElement.classList.contains("sw-quiet") ? "still" : "";
+    QPOP.why = Date.now() - QPOP.since < 20000 ? "wait" : ui.modal ? "modal:" + ui.modal.kind : ui.tour != null ? "tour" : quietNow() ? "quiet" : document.documentElement.classList.contains("sw-quiet") ? "still" : "";
     if (QPOP.why) return;
     var pr = prefsOf(state.me);
     if (pr.quotePopOff || (pr.quotePopAt && Date.now() - pr.quotePopAt < 20 * 3600000)) { QPOP.why = "pref"; return; }
     quotesEnsure();
     var mine = QUOTES.list.filter(function (x) { return x.author !== state.me && x.author !== TEST_ACCOUNT && x.excerpt && x.thread_id && quoteSpace(x) && canSee(quoteSpace(x)); });
     var seen = pr.quotePopSeen || [], pool = mine.filter(function (x) { return seen.indexOf(x.post_id) === -1; });
@@ -180,13 +182,13 @@
         h("span", { class: "qp-mark", "aria-hidden": "true", text: "❦" }),
         h("span", { class: "qp-kicker", text: gName("quote") }),
         h("button", { class: "qp-x", type: "button", "aria-label": "סגירה", title: "סגירה", onclick: close }, "✕")),
       h("p", { class: "qp-text", text: "״" + text + "״" }),
       h("div", { class: "qp-foot" },
         h("span", { class: "qp-who", text: x.author_name || "" }),
-        h("button", { class: "qp-go", type: "button", onclick: function () { close(); guardGo(x); } }, "לדיון ←")),
+        h("button", { class: "qp-go", type: "button", onclick: function () { close(); guardGo(x); } }, "לדיון")),
       h("button", { class: "qp-off", type: "button", onclick: function () { prefsOf(state.me).quotePopOff = true; save(); close(); } }, "לא להציג"));
     document.body.appendChild(card);
     requestAnimationFrame(function () { requestAnimationFrame(function () { card.classList.add("in"); }); });
     wait();
   }
   setInterval(quotePopTick, 4000);
@@ -203,13 +205,13 @@
     QUOTES.list.forEach(function (x) { if (x.author && x.author !== TEST_ACCOUNT && rankable(x.author)) (by[x.author] = by[x.author] || []).push(x); });
     var who = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length || user(a).name.localeCompare(user(b).name, "he"); });
     if (!who.length) return h("p", { class: "gl-empty", text: "עוד לא נבחרו ציטוטים." });
     var open = ui.quotesOf && by[ui.quotesOf] ? ui.quotesOf : null;
     if (open) return h("div", { class: "gl-quotes-of" },
       h("div", { class: "row", style: "gap:10px;align-items:center" },
-        h("button", { class: "act", type: "button", onclick: function () { ui.quotesOf = null; renderMain(); } }, "→ לכל הרשימה"),
+        h("button", { class: "act", type: "button", onclick: function () { ui.quotesOf = null; renderMain(); } }, "לכל הרשימה"),
         h("b", { text: user(open).name }), h("span", { class: "gl-fig", text: by[open].length === 1 ? "ציטוט נבחר אחד" : by[open].length + " ציטוטים נבחרים" })),
       h("ul", { class: "gl-quotes" }, by[open].map(function (x) {
         var t = String(x.excerpt || "").replace(/\{\{([^|{}\n]+)\|[^{}\n]+\}\}/g, "$1").replace(/\|\||\*\*|__/g, "").replace(/\s+/g, " ").trim();
         if (t.length > 160) t = t.slice(0, 160).replace(/\s\S*$/, "") + "…";
         return h("li", null, h("button", { type: "button", class: "gl-quote", onclick: function () { guardGo(x); } },
           h("span", { class: "gl-quote-t", text: t }), x.title ? h("span", { class: "gl-quote-w", text: x.title }) : null));
