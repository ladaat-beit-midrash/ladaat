Below is the diff of the last 7 days for site/src/js/11-home-glance.js (part of one big SPA script; names used here may be defined in other parts — do NOT report undefined names). Find REAL bugs introduced by these changes only: wrong logic, crashes on null, races, wrong conditions, broken HTML/CSS, privacy leaks (married-only or private content shown to others), and TYPOS or wrong words in Hebrew user-facing strings (Hebrew must address one member in singular אתה). Only report what you are confident about (confidence>=3 of 5). Format each: file:approx-line | severity 1-5 | confidence 1-5 | what | fix.

diff --git a/site/src/js/11-home-glance.js b/site/src/js/11-home-glance.js
index 33c2731..f5df000 100644
--- a/site/src/js/11-home-glance.js
+++ b/site/src/js/11-home-glance.js
@@ -1,14 +1,13 @@
   // ---------- "בית המדרש במבט" (GLANCE): public activity only, through publicItems(); every ranking and map node passes rankable() ----------
   var GL_PERIODS = [["week", "השבוע"], ["month", "החודש"], ["all", "מאז ומעולם"]];
   function glSince(per) { return per === "week" ? Date.now() - 7 * DAY : per === "month" ? Date.now() - 30 * DAY : 0; }
-  function glItems(since) { return publicItems().filter(function (x) { return x.p.ts >= since; }); }
+  function glItems(since) { return publicItems().filter(function (x) { return x.p.ts >= since && !isBlocked(x.p.author) && !(x.t && blockLevel(x.t.author) === "full"); }); }   // a member the viewer blocked is not quoted or ranked here
   function glParent(x) { return x.p.replyTo ? (x.t ? x.t.posts : x.s.messages || []).find(function (q) { return q.id === x.p.replyTo; }) : null; }
   function glLikes(p) { var n = 0, r = p.reactions || {}; Object.keys(r).forEach(function (e) { (r[e] || []).forEach(function (who) { if (who !== p.author) n++; }); }); return n; }
   function glTagged(p) { var text = String(p.text || ""); return state.users.filter(function (u) { return u.id !== p.author && text.indexOf("@" + u.name) !== -1; }).map(function (u) { return u.id; }); }
-  function ilDay(ts) { return new Date(ts).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }); }
   // each ranking: { member: number } over the chosen period
   var GL_COUNT = {
     likes: function (xs) { var c = {}; xs.forEach(function (x) { var n = glLikes(x.p); if (n) c[x.p.author] = (c[x.p.author] || 0) + n; }); return c; },
     // who gave the most marks to others' messages: counted over the same open messages, never one's own message (update-56.sql does the same on the server)
     given: function (xs) {
       var c = {};
@@ -148,21 +147,24 @@
     if (best && hot && best.t && best.t.id === hot.x.t.id) best = null;
     var threadsNew = state.threads.filter(function (t) { var s = space(t.spaceId); return s && (LIVE ? s.public && !s.fixed : true) && t.ts >= since; }).length;
     var people = {}; (allWeek || xs).forEach(function (x) { people[x.p.author] = true; });
     var marks = (allWeek || xs).reduce(function (n, x) { return n + glLikes(x.p); }, 0);
     var figPosts = (allWeek || xs).length, writers = Object.keys(people).length;
     if (srvWeek && srvWeek.totals) { figPosts = srvWeek.totals.posts; threadsNew = srvWeek.totals.threads; marks = srvWeek.totals.marks; writers = srvWeek.totals.writers; }
-    function fig(n, label) { return h("div", { class: "wk-fig" }, h("b", { text: String(n) }), h("span", { text: label })); }
+    // the figures are the server's, for the last seven days (a member's report, 18.11.2026: "85 הודעות כבר חודש"): until it answers they wait ("…")
+    // instead of a count of the few days this page holds, and the words and the title say which days
+    var wait = glWaiting(), per = "בשבעת הימים האחרונים, בכל המרחבים";
+    function fig(n, label) { return h("div", { class: "wk-fig", title: per }, h("b", { text: wait ? "…" : String(n) }), h("span", { text: label })); }
     if (glCfg("week").hidden) return null;
     var wtx = glText("week", "השבוע בבית המדרש", "");
     return h("section", { class: "wk-card" },
       h("div", { class: "wk-head" }, h("span", { class: "wk-kicker", text: wtx.title }), wtx.sub ? h("p", { class: "wk-sub", text: wtx.sub }) : null, h("h3", { text: figPosts ? "שבוע של תורה" : "שבוע שקט" })),
-      h("div", { class: "wk-figs" }, fig(figPosts, "הודעות"), fig(threadsNew, "דיונים חדשים"), fig(writers, "חברים כתבו"), fig(marks, "סימונים")),
+      h("div", { class: "wk-figs" }, fig(figPosts, "הודעות השבוע"), fig(threadsNew, "דיונים חדשים"), fig(writers, "חברים כתבו"), fig(marks, "סימונים")),
       h("div", { class: "wk-row" },
         // the hot discussion is shown by its opening message, so it never repeats the chiddush beside it
-        hot ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "הדיון החם" }), glPost({ p: hot.x.t.posts[0] || hot.x.p, s: hot.x.s, t: hot.x.t }, hot.n + " הודעות השבוע")) : null,
+        hot ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "הדיון החם" }), glPost({ p: hot.x.t.posts.find(function (q) { return !q.deleted; }) || hot.x.p, s: hot.x.s, t: hot.x.t }, hot.n + " הודעות השבוע")) : null,
         best && !CHIDDUSH_WEEK ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "חידוש השבוע" }), glPost(best, glLikes(best.p) + " סימונים")) : null,
         fresh.length ? h("div", { class: "wk-part" }, h("span", { class: "wk-label", text: "הצטרפו השבוע" }),
           h("div", { class: "wk-faces" }, fresh.map(function (u) { return h("button", { type: "button", title: u.name, onclick: function () { openProfile(u.id); } }, avatar(u.id, "sm"), h("span", { text: first(u.id) })); }))) : null));
   }
 
   // ---------- the network map: who replied to or tagged whom in public; a light force layout in SVG ----------
@@ -353,23 +355,71 @@
         h("button", { class: "btn", type: "button", onclick: closeModal }, "תודה")));
   }
   function mazalModal(m) {
     var s = (state.simchas || []).find(function (x) { return x.id === m.id; });
     if (!s) return h("div", { class: "modal" }, h("p", { text: "הבשורה כבר אינה כאן." }));
     var done = (s.wishes || []).indexOf(state.me) !== -1, n = (s.wishes || []).length;
+    // a new member (update-131, Moshe 16.11.2026): the same quiet window, and the button sends him "ברוך הבא"
+    if (s.kind === "welcome") return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "חבר חדש בבית המדרש" },
+      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
+      h("span", { class: "mazal-kicker", text: "חבר חדש בבית המדרש" }),
+      h("h3", { class: "mazal-title", text: "ברוך הבא" }),
+      h("p", { class: "mazal-line", text: "ר׳ " + user(s.member).name + " הצטרף לבית המדרש." }),
+      h("p", { class: "mazal-sub", text: n ? "כבר בירכו אותו " + n + " מחברי בית המדרש." : "אפשר להיות הראשון לברך אותו." }),
+      h("div", { class: "row end" },
+        h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
+        done ? h("button", { class: "btn", type: "button", disabled: true }, "בירכת") :
+        h("button", { class: "btn mazal-btn", type: "button", onclick: function () { wish(s); closeModal(); toast("הברכה נשלחה ל" + user(s.member).name); } }, "ברוך הבא!")));
     return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "מזל טוב" },
       h("span", { class: "mazal-rule", "aria-hidden": "true" }),
       h("span", { class: "mazal-kicker", text: "בשורה טובה בבית המדרש" }),
       h("h3", { class: "mazal-title", text: "מזל טוב" }),
       h("p", { class: "mazal-line", text: simchaLine(s) }),
-      h("p", { class: "mazal-sub", text: n ? "כבר איחלו " + n + " מחברי בית המדרש." : "היו הראשונים לאחל." }),
+      h("p", { class: "mazal-sub", text: n ? "כבר איחלו " + n + " מחברי בית המדרש." : "אפשר להיות הראשון לאחל." }),
       h("div", { class: "row end" },
         h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "סגירה"),
         done ? h("button", { class: "btn", type: "button", disabled: true }, "איחלת") :
         h("button", { class: "btn mazal-btn", type: "button", onclick: function () { wish(s); closeModal(); toast("האיחול נשלח ל" + user(s.member).name); if (ui.space === "__glance") renderMain(); } }, "מזל טוב!")));
   }
+  // the monthly question (Moshe 18.11.2026): one small window, once a month, asking for an efficiency suggestion; the answer goes to the
+  // management as a contact of type "idea" (the manager's site check reads them)
+  function askIdea() {}
+  function askIdeaMonth() { return new Date().toISOString().slice(0, 7); }
+  function askIdeaDue() {
+    if (!state || !state.me || DEMO_SITE || quietNow() || !me().joined || Date.now() - me().joined < 2 * DAY) return false;
+    return prefsOf(state.me).ideaAsk !== askIdeaMonth();
+  }
+  function askIdeaModal(m) {
+    var ta = h("textarea", { id: "idea-text", rows: 3, maxlength: "1500", placeholder: "במשפט או שניים" });
+    ta.value = m.text || ""; ta.oninput = function () { m.text = ta.value; };
+    setTimeout(function () { ta.focus(); }, 0);
+    function send(e) {
+      e.preventDefault(); var t = cleanPaste(ta.value).trim(); if (!t) { ta.focus(); return; }
+      (state.contacts = state.contacts || []).push({ id: uid("ct"), by: state.me, type: "idea", subject: "הצעת ייעול (השאלה החודשית)", text: t, ts: Date.now(), status: "new" });
+      save(); closeModal(); toast("תודה. ההצעה הגיעה להנהלה.");
+    }
+    return h("form", { class: "modal idea-modal", role: "dialog", "aria-modal": "true", "aria-label": "הצעת ייעול", onsubmit: send },
+      h("h3", { class: "idea-q", text: "איזו הצעת ייעול יש לך לאתר?" }),
+      h("p", { class: "legend", text: "משהו שיכול לעבוד פשוט יותר, מהר יותר או נוח יותר. ההצעה מגיעה להנהלה בלבד." }),
+      ta,
+      h("div", { class: "row end" },
+        h("button", { class: "btn quiet sm", type: "button", onclick: closeModal }, "לא עכשיו"),
+        h("button", { class: "btn sm", type: "submit" }, "שליחה")));
+  }
+  // the new member's side of "ברוך הבא": who welcomed him, shown again only when more have
+  function welcomedModal(m) {
+    var s = (state.simchas || []).find(function (x) { return x.id === m.id; }), ids = s ? (s.wishes || []) : [];
+    var names = ids.filter(function (id) { return state.users.some(function (u) { return u.id === id; }); }).map(function (id) { return user(id).name; }), line = !names.length ? "חברי בית המדרש בירכו אותך" : names.length === 1 ? names[0] + " בירך אותך" :
+      names.slice(0, -1).join(", ") + " ו" + names[names.length - 1] + " בירכו אותך";
+    return h("div", { class: "modal mazal-modal", role: "dialog", "aria-modal": "true", "aria-label": "ברוך הבא" },
+      h("span", { class: "mazal-rule", "aria-hidden": "true" }),
+      h("span", { class: "mazal-kicker", text: "מחברי בית המדרש" }),
+      h("h3", { class: "mazal-title", text: "ברוך הבא, " + first(state.me) }),
+      h("p", { class: "mazal-line", text: line + " בכניסתך לבית המדרש." }),
+      h("div", { class: "row end" }, h("button", { class: "btn", type: "button", onclick: closeModal }, "תודה")));
+  }
   function simchaModal() {
     // any member may announce a simcha for any member (update 71); the member themself is chosen to begin with
     var who = h("select", { id: "sim-who" }, state.users.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "he"); }).map(function (u) {
       return h("option", { value: u.id, selected: u.id === state.me }, u.name + (u.id === state.me ? " (אני)" : ""));
     }));
     var kind = h("select", { id: "sim-kind" }, SIMCHA_KINDS.map(function (k) { return h("option", { value: k[0] }, k[1]); }));
@@ -409,13 +459,13 @@
       extraBox,
       h("label", { class: "field", for: "sim-text" }, "הברכה (מוכנה, ואפשר לשנות ולהאריך)", words),
       preview,
       h("div", { class: "row end" }, h("button", { class: "btn quiet", type: "button", onclick: closeModal }, "ביטול"), h("button", { class: "btn", type: "submit" }, "פרסום הבשורה")));
   }
   function simchasCard() {
-    var list = (state.simchas || []).filter(function (s) { return Date.now() - s.ts < 30 * DAY && state.users.some(function (u) { return u.id === s.member; }); });
+    var list = (state.simchas || []).filter(function (s) { return s.kind !== "welcome" && Date.now() - s.ts < 30 * DAY && state.users.some(function (u) { return u.id === s.member; }); });
     if (glCfg("sim").hidden) return null;
     var stx = glText("sim", "שמחות בבית המדרש", "הבשורות הטובות של החודש האחרון");
     return h("section", { class: "gl-card sim-card" },
       h("div", { class: "gl-card-head" }, h("div", null, h("h3", { text: stx.title }), h("p", { text: stx.sub })),
         h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "simcha" }); } }, icon("plus"), "מזל טוב!")),
       list.length ? h("ul", { class: "sim-list" }, list.map(function (s) {
@@ -468,13 +518,18 @@
         state.glanceOn !== true ? h("span", { class: "chip", title: "אפשר להציג לחברים מתוך ניהול", text: "טיוטה · גלוי רק להנהלה" }) : null,
         h("span", { class: "spacer" }),
         !glCfg("quotes").hidden ? h("button", { class: "btn quiet sm gl-quotes-jump", type: "button", onclick: function () {
           var el = document.getElementById("gl-quotes"); if (!el) return; el.scrollIntoView({ behavior: STILL ? "auto" : "smooth", block: "center" });
           el.classList.remove("gl-flash"); void el.offsetWidth; el.classList.add("gl-flash");
         } }, "❦ ציטוטים נבחרים") : null,
-        MAZAL_TOV ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "simcha" }); } }, "מזל טוב!") : null),
+        // "קיר בית המדרש" (Moshe 15.11.2026): the live wall of words, shown on request (36-openbook-wall.js)
+        h("button", { class: "btn quiet sm gl-wall-btn", type: "button", "aria-pressed": ui.glanceWall ? "true" : "false", onclick: function () { ui.glanceWall = !ui.glanceWall; renderMain(); } }, ui.glanceWall ? "הסתרת הקיר" : "קיר בית המדרש"),
+        MAZAL_TOV ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { openModal({ kind: "simcha" }); } }, "מזל טוב!") : null,
+        // ״החוברות החודשיות״ (39-booklets.js), like its neighbours in this row; while the newest booklet is a trial, it says so
+        (bookletsLoad(), h("button", { class: "btn quiet sm gl-booklets-btn", type: "button", onclick: function () { go("__booklets"); } }, bookletsTrial() ? "החוברות החודשיות · ניסיון" : "החוברות החודשיות"))),
+      ui.glanceWall ? glanceWallEl() : null,
       h("p", { class: "legend", text: "הדירוגים, הדיון החם והחידוש נלקחים מהדיונים הפתוחים בלבד, אלה שכל חבר יכול לקרוא. מרחבים פרטיים ושיחות פרטיות אינם נספרים כאן." + (hidden ? " ביקשת לא להופיע בדירוגים, ולכן שמך לא מופיע בעמוד." : "") }),
       WEEK_CARD ? weekCard() : null,
       CHIDDUSH_WEEK ? chiddushCard() : null,
       h("div", { class: "gl-grid" },
         // ״ציטוטים נבחרים״ (33-guard.js, update-114): the members by how many of their messages the committee chose; a click shows them
         glCard("quotes", "ציטוטים נבחרים", "מי שהכי הרבה מהודעותיו נבחרו. לחיצה על המספר מראה את הציטוטים", quotesCardBody, { noPeriod: true, id: "gl-quotes" }),
@@ -494,13 +549,13 @@
   // "לומד כעת" on the profile: one line, set or cleared in place
   function learningEditor() {
     if (!LEARNING_STATUS) return null;
     var u = me();
     if (!ui.learnEdit) return h("div", { class: "learn-edit" },
       u.learningNow ? learningLine(u, "learning-now big") : h("span", { class: "learning-none", text: "עוד לא כתבת מה אתה לומד כעת." }),
-      h("button", { class: "btn quiet sm", type: "button", onclick: function () { ui.learnEdit = true; renderMain(); setTimeout(function () { var i = document.getElementById("learn-in"); if (i) i.focus(); }, 0); } }, "עדכון ״לומד כעת״"));
+      h("button", { class: "act learn-upd", type: "button", onclick: function () { ui.learnEdit = true; renderMain(); setTimeout(function () { var i = document.getElementById("learn-in"); if (i) i.focus(); }, 0); } }, "עדכון"));
     var inp = h("input", { id: "learn-in", type: "text", maxlength: "60", value: u.learningNow || "", placeholder: "למשל: מסכת שבת, פרק כלל גדול", "aria-label": "לומד כעת" });
     function done(v) { u.learningNow = v; ui.learnEdit = false; save(); render(); toast(v ? "עודכן" : "נוקה"); }
     return h("form", { class: "learn-edit", onsubmit: function (e) { e.preventDefault(); done(inp.value.trim().slice(0, 60)); } },
       icon("book"), inp,
       h("button", { class: "btn sm", type: "submit" }, "שמירה"),
       u.learningNow ? h("button", { class: "btn quiet sm", type: "button", onclick: function () { done(""); } }, "ניקוי") : null,
@@ -512,38 +567,57 @@
     var groups = {}, order = [];
     allItems().forEach(function (x) {
       if (!isNew(x.p, x.key) || x.p.deleted) return;
       if (!groups[x.key]) { groups[x.key] = { s: x.s, t: x.t, list: [] }; order.push(x.key); }
       groups[x.key].list.push(x);
     });
-    order.sort(function (a, b) { return groups[b].list.reduce(function (m, x) { return Math.max(m, x.p.ts); }, 0) - groups[a].list.reduce(function (m, x) { return Math.max(m, x.p.ts); }, 0); });
-    var total = order.reduce(function (n, k) { return n + groups[k].list.length; }, 0);
+    // the same count as the sidebar's "לא נקראו" (spaceNew/countNew): with the small sign-in the page holds only the last days, and the
+    // server counts older unread messages too. A place counted above what the page holds is listed with "ועוד…", so the number always
+    // leads somewhere, and "סימון הכול כנקרא" reaches it too (a member's report, 18.11.2026: a badge of 1 and an empty page)
+    var places = [];
+    state.spaces.filter(canSee).forEach(function (s) {
+      if (s.kind === "chat") places.push({ s: s, t: null, key: "s:" + s.id, n: countNew(s.messages || [], "s:" + s.id) });
+      else threadsOf(s.id).forEach(function (t) { places.push({ s: s, t: t, key: "t:" + t.id, n: threadNew(t) }); });
+    });
+    places.forEach(function (pl) {
+      var have = groups[pl.key] ? groups[pl.key].list.length : 0;
+      if (pl.n <= have) return;
+      if (!groups[pl.key]) { groups[pl.key] = { s: pl.s, t: pl.t, list: [] }; order.push(pl.key); }
+      groups[pl.key].more = pl.n - have;
+    });
+    function lastOf(g) { return g.list.reduce(function (m, x) { return Math.max(m, x.p.ts); }, g.t ? lastTs(g.t) || 0 : 0); }
+    order.sort(function (a, b) { return lastOf(groups[b]) - lastOf(groups[a]); });
+    var total = order.reduce(function (n, k) { return n + groups[k].list.length + (groups[k].more || 0); }, 0);
     return h("div", { class: "main" },
       h("div", { class: "head" },
         h("button", { class: "back", type: "button", onclick: function () { go("__home"); } }, "לבית המדרש"),
         h("h2", { text: "הודעות שלא קראת" }), h("span", { class: "chip pub", text: total + " הודעות" }),
         h("span", { class: "spacer" }),
         total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
-          allItems().forEach(function (x) { (state.reads[state.me] = state.reads[state.me] || {})[x.key] = Date.now(); });
+          var at = Date.now(); places.forEach(function (pl) { (state.reads[state.me] = state.reads[state.me] || {})[pl.key] = at; });
           save(); go("__home"); toast("הכול סומן כנקרא");
         } }, "סימון הכול כנקרא") : null),
       order.length ? order.map(function (k) {
-        var g = groups[k];
+        var g = groups[k], more = g.more || 0;
         g.list.sort(function (a, b) { return a.p.ts - b.p.ts; });
+        var open = function () { go(g.s.id, g.t ? g.t.id : null, g.list.length ? g.list[0].p.id : null); };
         return h("div", { class: "panel" },
-          h("h4", null, h("button", { class: "unread-place", type: "button", onclick: function () { go(g.s.id, g.t ? g.t.id : null, g.list[0].p.id); } },
-            g.t ? g.t.title : spaceTitle(g.s), h("span", { class: "new-pill", text: g.list.length + " חדשות" }),
+          h("h4", null, h("button", { class: "unread-place", type: "button", onclick: open },
+            g.t ? g.t.title : spaceTitle(g.s), h("span", { class: "new-pill", text: (g.list.length + more) + " חדשות" }),
             h("span", { class: "where", text: g.t ? spaceTitle(g.s) : "צ'אט" }))),
-          h("ul", { class: "feed" }, g.list.map(function (x) { return feedRow(x); })));
+          g.list.length ? h("ul", { class: "feed" }, g.list.map(function (x) { return feedRow(x); })) : null,
+          more ? h("p", { style: "margin:0;padding:4px 16px 12px" }, h("button", { class: "act", type: "button", onclick: function () { go(g.s.id, g.t ? g.t.id : null); } },
+            (g.list.length ? "ועוד " : "") + (more === 1 ? "הודעה אחת" : more + " הודעות") + " מלפני כמה ימים · לפתיחה")) : null);
       }) : emptyAct("קראת הכול. כשתגיע הודעה חדשה, היא תחכה לך כאן.", "לבית המדרש", function () { go("__home"); }));
   }
 
   // a short thought from the home page, without opening a full thread: it becomes a thread of its own in the open forum
   // (marked "שיח פתוח", its title the first words of the thought), so it is read, answered, tagged and mailed like any other
   function quickTitle(text) {
-    var first = text.split(/\n/)[0].trim(), m = /^(.{12,}?[.?!:])(\s|$)/.exec(first), t = m ? m[1] : first;
+    // the words only: a link inside the line (an otzaria:// source, 16.11.2026) gave the title its address
+    var first = plain(text.split(/\n/)[0]).trim(), m = /^(.{12,}?[.?!:])(\s|$)/.exec(first), t = m ? m[1] : first;
     if (t.length > 70) { var sp = t.lastIndexOf(" ", 70); t = t.slice(0, sp > 35 ? sp : 70) + "…"; }
     return t;
   }
   function quickShare() {
     var s = space("general"); if (!s || !canSee(s)) return null;
     var ta = draftInput("textarea", "qs-home", "מה על לבך? מחשבה קצרה, חידוש בשורה או שתיים, שאלה.", { rows: 2, maxlength: "500", rich: true });
@@ -556,13 +630,13 @@
       state.threads.push(t); tagMails(state, p, s, t); autoFollow(t); newThreadNotes(state, s, t, p);
       delete ui.drafts["qs-home"]; save(); render(); toast("פורסם בפורום");
       aiCheckPost(s, t, p);
     }
     ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) send(e); });
     // the simplification scan (12.11.2026): "פרסום" comes only once there are words in the box, and goes again when it is emptied
-    var pubBtn = h("button", { class: "btn sm qs-pub", type: "submit" }, "פרסום");
+    var pubBtn = h("button", { class: "btn btn-main sm qs-pub", type: "submit" }, "פרסום");
     function pubSync() { pubBtn.hidden = !String(ta.value || "").trim(); }
     pubSync(); ta.addEventListener("input", pubSync); ta.addEventListener("keyup", pubSync);
     return h("form", { class: "qshare", onsubmit: send, "aria-label": "מחשבה קצרה" },
       h("div", { class: "row", style: "gap:6px;align-items:center" }, h("span", { class: "qs-kicker", text: "מחשבה קצרה" }), h("span", { class: "spacer" }),
         ta.rich ? h("button", { class: "act", type: "button", title: "סרגל העיצוב", "aria-label": "סרגל העיצוב", "aria-expanded": ui.qsBar ? "true" : "false", style: "padding:0 8px;font-size:1.05rem;line-height:1.3;color:var(--muted)", onclick: function (ev) {
           ui.qsBar = !ui.qsBar; var f = ev.currentTarget.closest("form"), bar = f && f.querySelector(".fmt-bar");
@@ -699,41 +773,43 @@
         "עוד " + (items.length - n), h("span", { class: "home-more-chev", "aria-hidden": "true" })) };
     }
     var fl = capped("follows", follows().map(thread).filter(function (t) { return t && canSee(space(t.spaceId)); }), 4);
     var events = visibleEvents().filter(function (e) { return e.ts >= Date.now() - 3 * 3600000; }).sort(function (a, b) { return a.ts - b.ts; }).slice(0, 2);
     var pref = prefsOf(state.me);
     var myMail = state.outbox.filter(function (m) { return m.to === state.me; }).length;
-    var total = state.spaces.filter(canSee).reduce(function (a, s) { return a + spaceNew(s); }, 0);
+    var total = unreadAll();   // unread messages, the same number as "לא נקראו" in the side bar (the numbers rule, Moshe 22.11.2026)
 
     return h("div", { class: "main" },
       h("div", { class: "home-hero", style: FEATURES.photos ? "--hero-img:url('" + bookPhoto + "')" : null },
         h("div", null,
           h("h2", { text: FEATURES.kollelBrand ? T("site.brand") : "בית המדרש" }),
           h("p", null, "שלום " + first(state.me) + ". ",
-            total ? h("button", { class: "unread-link", type: "button", title: "להצגת כל ההודעות שלא קראת", onclick: function () { go("__unread"); } }, "יש " + total + " הודעות שלא קראת") : "קראת הכול.")),
+            total ? h("button", { class: "unread-link", type: "button", title: "להצגת כל ההודעות שלא קראת", onclick: function () { go("__unread"); } }, total === 1 ? "יש הודעה אחת שלא קראת" : "יש " + total + " הודעות שלא קראת") : "קראת הכול."), hanukkahLine()),
         h("span", { class: "spacer" }),
         total ? h("button", { class: "btn quiet sm", type: "button", onclick: function () {
           allItems().forEach(function (x) { (state.reads[state.me] = state.reads[state.me] || {})[x.key] = Date.now(); });
           save(); render(); toast("הכול סומן כנקרא");
         } }, "סימון הכול כנקרא") : null),
       weekQuestion(),
       homeNotice(),
       issueCard(),
       inspirationStrip(),
       monthlyCard(),
       h("div", { class: "home-grid" + homeIn() },
         h("div", { class: "main" },
-          awaitPanel(capped),
-          sinceVisitPanel(),
+          // Moshe 19.11.2026: the right column opens with the latest discussions, with a quiet "כל ההודעות האחרונות" at the left of their heading
+          // (the forum's "אחרונות" view); "ממתין לתשובתך" and "מה חדש מאז ביקורך" follow below. No frame or box is added
           h("div", { class: "panel" },
-            h("h4", null, W("דיונים ומאמרים אחרונים", "חידושים ומאמרים אחרונים")),
+            h("h4", { class: "has-all" }, W("דיונים ומאמרים אחרונים", "חידושים ומאמרים אחרונים"),
+              FORUM_RECENT && space("general") ? h("button", { class: "home-all-recent", type: "button", onclick: function () { ui.forumRecent = "general"; go("general"); } }, "כל ההודעות האחרונות") : null),
             recent.length ? h("ul", { class: "feed home-excerpts" }, (function () { var mark = rowMarker("recent"); return recent.map(function (x) {
               var r = feedRow({ p: x.p, s: space(x.t.spaceId), t: x.t, key: "t:" + x.t.id }, false, true), c = mark(x.t.id); if (c && r && r.classList) r.classList.add(c); return r;
             }); })()) : h("div", { class: "empty", text: W("עוד אין דיונים.", "עוד אין חידושים.") }),
             h("div", { style: "padding:10px 16px" }, h("button", { class: "act", type: "button", onclick: function () { go("general"); } }, W(H("לכל הדיונים בפורום", "לכל הדיונים בבית המדרש"), "לכל החידושים בבית המדרש")))),
-          ),
+          awaitPanel(capped),
+          sinceVisitPanel()),
         h("div", { class: "main" },
           learnPanel(),
           quickShare(),
           openQuestionsPanel(capped),
           // the member's own lists live here, not in the sidebar (Moshe, 6.11.2026)
           h("div", { class: "panel" }, h("h4", null, "הרשימות שלך"),
